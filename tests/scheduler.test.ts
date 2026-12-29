import test from "node:test"
import assert from "node:assert/strict"
import { schedule, type Machine, type Plate, type ScheduleInput } from "../src/lib/scheduler.ts"

const first: Machine = { id: "A", name: "P1S", slots: 4, available: 0, speed: 1, loaded: ["", "r1"] }
const second: Machine = { ...first, id: "B", loaded: [] }
const plate: Plate = { name: "Base", parts: ["Base", "Botón"], minutes: 60, materials: { "29": 10 }, yield: 2 }
const input: ScheduleInput = {
  machines: [first, second],
  spools: [{ id: "r1", color: "29", grams: 50 }, { id: "r2", color: "29", grams: 50 }],
  recipes: [{ model: 25, quantity: 5, plates: [plate] }],
  reserve: 10,
  setup: 5,
}

test("Las placas se reparten en paralelo y se reservan juegos completos por tirada", () => {
  const original = structuredClone(input)
  const plan = schedule(input)
  assert.deepEqual(plan.jobs.map(j => [j.machine, j.start, j.end, j.run, j.yield]),
    [["A", 0, 65, 1, 2], ["B", 0, 65, 2, 2], ["A", 65, 130, 3, 2]])
  assert.deepEqual(plan.jobs[0].loads, [{ slot: 2, color: "29", spool: "r1", grams: 11, changed: false }])
  assert.equal(plan.jobs[1].loads[0].changed, true)
  assert.equal(plan.jobs[2].loads[0].changed, false)
  assert.deepEqual(plan.remaining, { r1: 28, r2: 39 })
  assert.equal(plan.finish, 130)
  assert.deepEqual(plan.pending, [])
  assert.deepEqual(input, original)
})

test("La preparación de un operador se escalona y la impresión continúa de noche", () => {
  const shifts = [{ start: 0, end: 10 }, { start: 1440, end: 1980 }]
  const plan = schedule({ ...input, shifts, singleOperator: true })
  assert.deepEqual(plan.jobs.map(j => [j.start, j.end]), [[0, 65], [1440, 1505], [1445, 1510]])
  assert.equal(plan.finish, 1510)
  const partial = schedule({ ...input, shifts: shifts.slice(0, 1), singleOperator: true })
  assert.equal(partial.jobs.length, 1)
  assert.equal(partial.pending[0].count, 2)
  assert.match(partial.pending[0].reason, /turno/)
  assert.equal(schedule({ ...input, shifts: [] }).jobs.length, 0)
})

test("Dos máquinas comparten un rollo solo después de acabar y durante un turno", () => {
  const plan = schedule({
    ...input,
    spools: [input.spools[0]],
    shifts: [{ start: 10, end: 60 }, { start: 1450, end: 1990 }],
    recipes: [{ model: 25, quantity: 1, plates: [
      { ...plate, machines: ["A"] },
      { ...plate, name: "Tapa", machines: ["B"] },
    ] }],
  })
  assert.deepEqual(plan.jobs.map(j => [j.machine, j.start, j.end]), [["A", 10, 75], ["B", 1450, 1515]])
  assert.equal(plan.jobs[1].loads[0].changed, true)
  assert.equal(plan.remaining.r1, 28)
})

test("Cada color requiere una ranura y un rollo con los gramos de una placa", () => {
  const plan = schedule({
    ...input,
    spools: [{ id: "r1", color: "29", grams: 21.99 }, { id: "r2", color: "29", grams: 0.01 }],
    colorNames: { "29": "Yellow" },
  })
  assert.equal(plan.jobs.length, 1)
  assert.equal(plan.pending[0].count, 2)
  assert.match(plan.pending[0].reason, /Yellow.*11 g/)
  assert.deepEqual(plan.remaining, { r1: 10.99, r2: 0.01 })
  const missingSlot = schedule({ ...input, machines: [{ ...first, slots: 1 }],
    recipes: [{ model: 25, quantity: 1, plates: [{ ...plate, materials: { "29": 1, "30": 1 } }] }] })
  assert.equal(missingSlot.jobs.length, 0)
  assert.match(missingSlot.pending[0].reason, /2 ranuras/)
})

test("El montaje conserva la ranura de otro color aunque la carga anterior esté llena", () => {
  const plan = schedule({
    ...input,
    machines: [{ ...first, speed: 2, available: 30, slots: 2, loaded: ["r1", "r2"] }],
    spools: [...input.spools, { id: "r3", color: "20", grams: 10 }],
    recipes: [{ model: 25, quantity: 2, plates: [{ ...plate, materials: { "20": 0.07, "29": 1 } }] }],
  })
  assert.equal(plan.finish, 65)
  assert.deepEqual(plan.jobs[0].loads.map(l => [l.slot, l.spool, l.changed]), [[1, "r1", false], [2, "r3", true]])
  assert.equal(plan.remaining.r3, 9.92)
})

test("Los pedidos incompletos muestran pendientes sin consumir rollos", () => {
  const plan = schedule({ ...input, recipes: [
    { model: 25, quantity: 1, plates: [] },
    { model: 26, quantity: 2, plates: [{ ...plate, minutes: 0 }] },
    { model: 27, quantity: 3, plates: [{ ...plate, machines: ["X"] }] },
  ] })
  assert.equal(plan.finish, 0)
  assert.deepEqual(plan.pending.map(p => [p.model, p.count]), [[25, 1], [26, 1], [27, 2]])
  assert.deepEqual(plan.remaining, { r1: 50, r2: 50 })
})
