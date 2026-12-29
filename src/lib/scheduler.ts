export type Machine = {
  id: string
  name: string
  slots: number
  speed: number
  available: number
  loaded: string[]
}

export type Spool = { id: string; color: string; grams: number }
export type Plate = {
  name: string
  minutes: number
  materials: Record<string, number>
  parts: string[]
  yield: number
  machines?: string[]
}

type Shift = { start: number; end: number }
export type ScheduleInput = {
  machines: Machine[]
  spools: Spool[]
  recipes: { model: number; quantity: number; plates: Plate[] }[]
  reserve: number
  setup: number
  shifts?: Shift[]
  singleOperator?: boolean
  colorNames?: Record<string, string>
}

type Load = { slot: number; spool: string; color: string; grams: number; changed: boolean }
export type Job = {
  model: number
  plate: string
  parts: string[]
  machine: string
  start: number
  end: number
  run: number
  yield: number
  loads: Load[]
}

type Pending = { model: number; plate: string; count: number; reason: string }
export type Schedule = {
  jobs: Job[]
  pending: Pending[]
  finish: number
  remaining: Record<string, number>
}

type Roll = { id: string; color: string; cg: number; available: number }
type Requirement = { color: string; cg: number; rolls: Roll[] }
type Task = {
  model: number
  plate: Plate
  machines: Machine[]
  materials: Requirement[]
  count: number
  completed: number
}
type Assignment = { task: Task; machine: Machine; start: number; end: number; rolls: Roll[]; changes: number }

// Keep the UI responsive for very large orders. Outstanding runs always appear as pending.
const maxJobs = 20_000
const maxEvaluations = 3_000_000

// [start, end): loading, moving rolls and starting the printer require an operator.
// The print itself can finish overnight, including outside the last listed shift.
function firstStart(shifts: Shift[] | undefined, ready: number, setup: number) {
  if (!shifts) return ready
  let low = 0
  let high = shifts.length
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    if (shifts[mid].end <= ready + setup) low = mid + 1
    else high = mid
  }
  for (let index = low; index < shifts.length; index++) {
    const start = Math.max(ready, shifts[index].start)
    if (start + setup < shifts[index].end) return start
  }
  return Infinity
}

function chooseRoll(material: Requirement, machine: Machine, start: number) {
  // One uninterrupted feed per color. Preserve loaded rolls, then use the smallest that fits.
  let best: Roll | undefined
  let loaded = false
  for (const roll of material.rolls) {
    if (roll.cg < material.cg || roll.available > start) continue
    const inSlot = machine.loaded.includes(roll.id)
    if (!best || (inSlot && !loaded) || (inSlot === loaded && roll.cg < best.cg)) {
      best = roll
      loaded = inSlot
    }
  }
  // The start is bounded by the earliest qualifying roll for every color.
  return best!
}

function bestMachine(task: Task, available: number, setup: number, shifts?: Shift[]) {
  let best: Assignment | undefined
  for (const machine of task.machines) {
    const minutes = setup + Math.ceil(task.plate.minutes / machine.speed)
    const start = firstStart(shifts, Math.max(machine.available, available), setup)
    const end = start + minutes
    if (!Number.isSafeInteger(end) || (best && end > best.end)) continue
    const rolls = task.materials.map(material => chooseRoll(material, machine, start))
    const changes = rolls.filter(roll => !machine.loaded.includes(roll.id)).length
    if (!best || end < best.end || changes < best.changes ||
        (changes === best.changes && start < best.start)) {
      best = { task, machine, start, end, rolls, changes }
    }
  }
  return best
}

function comesFirst(a: Assignment, b: Assignment) {
  // Earliest start first. Within that window protect restricted plates and long jobs.
  if (a.start !== b.start) return a.start < b.start
  if (a.task.machines.length !== b.task.machines.length) {
    return a.task.machines.length < b.task.machines.length
  }
  if (a.task.plate.minutes !== b.task.plate.minutes) return a.task.plate.minutes > b.task.plate.minutes
  return a.changes < b.changes
}

function assign(choice: Assignment, machines: Machine[]): Job {
  const { task, machine, rolls, start, end } = choice
  const selected = new Set(rolls.map(roll => roll.id))
  const loads = rolls.map((roll, index) => {
    const cg = task.materials[index].cg
    roll.available = end
    roll.cg -= cg
    let slot = machine.loaded.indexOf(roll.id)
    const changed = slot < 0
    if (changed) {
      for (const previous of machines) {
        const oldSlot = previous.loaded.indexOf(roll.id)
        if (oldSlot >= 0) previous.loaded[oldSlot] = ""
      }
      slot = machine.loaded.indexOf("")
      if (slot < 0 && machine.loaded.length < machine.slots) slot = machine.loaded.length
      if (slot < 0) slot = machine.loaded.findIndex(id => !selected.has(id))
      machine.loaded[slot] = roll.id
    }
    return { slot: slot + 1, spool: roll.id, color: roll.color, grams: cg / 100, changed }
  })
  machine.available = end
  task.completed++
  return {
    model: task.model, plate: task.plate.name, parts: task.plate.parts, machine: machine.id,
    start, end, run: task.completed, yield: task.plate.yield, loads: loads.sort((a,b) => a.slot - b.slot),
  }
}

export function schedule(input: ScheduleInput): Schedule {
  const jobs: Job[] = []
  const pending: Pending[] = []
  const tasks = new Set<Task>()
  const shifts = input.shifts?.map(s => ({ start: Math.max(0, Math.ceil(s.start)), end: Math.floor(s.end) }))
    .filter(s => s.end > s.start).sort((a, b) => a.end - b.end)
  const rolls = new Map<string, Roll>()
  const byColor = new Map<string, Roll[]>()
  for (const spool of input.spools) {
    if (!spool.id || rolls.has(spool.id) || !Number.isFinite(spool.grams) || spool.grams < 0) continue
    // Track stock in centigrams. Tolerance removes binary floating point noise only.
    const cg = Math.floor(spool.grams * 100 + 1e-8)
    const roll = { id: spool.id, color: spool.color, cg, available: 0 }
    rolls.set(roll.id, roll)
    const group = byColor.get(roll.color) ?? []
    group.push(roll)
    byColor.set(roll.color, group)
  }
  const machines: Machine[] = []
  const mounted = new Set<string>()
  for (const machine of input.machines) {
    if (!machine.id || machines.some(m => m.id === machine.id) || !Number.isSafeInteger(machine.slots) ||
        machine.slots < 1 || !Number.isFinite(machine.speed) || machine.speed <= 0 ||
        !Number.isFinite(machine.available) || machine.available < 0) continue
    const available = Math.ceil(machine.available)
    const loaded = machine.loaded.slice(0, machine.slots).map(id => {
      const roll = rolls.get(id)
      if (!roll || mounted.has(id)) return ""
      mounted.add(id)
      roll.available = available
      return id
    })
    machines.push({ ...machine, loaded, available })
  }

  for (const { model, quantity, plates } of input.recipes) {
    if (!quantity) continue
    if (!plates.length) {
      pending.push({ model, plate: "", count: quantity, reason: "Falta definir las placas del modelo." })
    }
    for (const plate of plates) {
      const validYield = Number.isSafeInteger(plate.yield) && plate.yield > 0
      const count = validYield ? Math.ceil(quantity / plate.yield) : quantity
      const missing = { model, plate: plate.name, count }
      const materials = Object.entries(plate.materials).map(([color, grams]) => ({
        color,
        cg: Math.ceil(grams * (100 + input.reserve) - 1e-8),
        rolls: byColor.get(color) ?? [],
      }))
      if (!validYield || !Number.isFinite(plate.minutes) || plate.minutes <= 0 ||
          !materials.length || materials.some(m => !m.color || !Number.isSafeInteger(m.cg) || m.cg <= 0)) {
        pending.push({ ...missing, reason: "Completa el rendimiento, la duración y los gramos de cada color." })
        continue
      }
      const allowed = machines.filter(machine => !plate.machines?.length || plate.machines.includes(machine.id))
      const compatible = allowed.filter(machine => machine.slots >= materials.length)
      if (!compatible.length) {
        const reason = allowed.length ? `Se necesitan ${materials.length} ranuras AMS en una misma máquina.`
          : "Falta una máquina compatible disponible."
        pending.push({ ...missing, reason })
        continue
      }
      tasks.add({ model, plate, machines: compatible, materials, count, completed: 0 })
    }
  }

  let evaluations = 0
  let finish = 0
  let operatorAvailable = 0
  const setup = Math.ceil(input.setup)
  while (tasks.size && jobs.length < maxJobs && evaluations < maxEvaluations) {
    let next: Assignment | undefined
    for (const task of tasks) {
      evaluations += task.machines.length
      const missing = { model: task.model, plate: task.plate.name, count: task.count - task.completed }
      let available = operatorAvailable
      for (const material of task.materials) {
        let ready = Infinity
        for (const roll of material.rolls) {
          if (roll.cg >= material.cg) ready = Math.min(ready, roll.available)
        }
        if (ready === Infinity) {
          const name = input.colorNames?.[material.color] ?? "color " + material.color
          pending.push({ ...missing, reason: `Falta un rollo de ${name} con al menos ${material.cg / 100} g por placa.` })
          tasks.delete(task)
          break
        }
        available = Math.max(available, ready)
      }
      if (!tasks.has(task)) continue
      const choice = bestMachine(task, available, setup, shifts)
      if (!choice) {
        pending.push({ ...missing, reason: "No hay un turno disponible para preparar e iniciar esta placa." })
        tasks.delete(task)
      } else if (!next || comesFirst(choice, next)) {
        next = choice
      }
    }
    if (!next) break
    jobs.push(assign(next, machines))
    if (input.singleOperator) operatorAvailable = next.start + setup
    finish = Math.max(finish, next.end)
    if (next.task.completed === next.task.count) tasks.delete(next.task)
  }

  for (const task of tasks) {
    pending.push({ model: task.model, plate: task.plate.name, count: task.count - task.completed,
      reason: "Se alcanzó el límite de simulación. Divide el pedido en lotes más pequeños." })
  }
  const remaining = Object.fromEntries(Array.from(rolls, ([id, roll]) => [id, roll.cg / 100]))
  return { jobs, pending, finish, remaining }
}
