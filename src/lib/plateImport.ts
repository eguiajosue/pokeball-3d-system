import { Unzip, UnzipInflate } from "fflate"
import { SaxesParser } from "saxes"

type Material = { label: string; hex?: string; grams?: number }
export type ImportedPlate = {
  name: string
  minutes?: number
  materials: Material[]
  parts: string[]
  notes?: string[]
}

const MiB = 1024 * 1024
const maxFile = 256 * MiB
const maxMetadata = 8 * MiB
const maxPlates = 128
const maxFilaments = 64

function positive(value: unknown) {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : undefined
}

function duration(text: string) {
  // slice_info prediction and Cura TIME are seconds. Bambu G-code uses d/h/m/s.
  const trimmed = text.trim().toLowerCase()
  const units = /^(?:(\d+)d)?(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?$/.exec(trimmed.replace(/\s/g, ""))
  const seconds = units
    ? Number(units[1] ?? 0)*86400 + Number(units[2] ?? 0)*3600 + Number(units[3] ?? 0)*60 + Number(units[4] ?? 0)
    : positive(trimmed)
  return seconds && seconds <= 365 * 86400 ? Math.ceil(seconds / 60) : undefined
}

function material(id: number, type?: string, color?: string, grams?: number): Material {
  const label = type ? `F${id} · ${type.slice(0, 60)}` : `F${id}`
  const hex = /^#?[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(color ?? "")
    ? "#" + color!.replace("#", "").slice(0, 6).toUpperCase()
    : undefined
  return { label, hex, grams }
}

function readGcode(text: string, name: string): ImportedPlate {
  const parts = new Set<string>()
  const fields = new Map<string, string>()
  for (const line of text.split("\n")) {
    if (!line.startsWith(";") || line.length > 8192) continue
    const part = /^;\s*printing object\s+(.+)$/i.exec(line)
    if (part && parts.size < 512) parts.add(part[1].trim().slice(0, 150))
    for (const segment of line.split(";")) {
      const match = /^\s*([^=:]+?)\s*[:=]\s*(.+)$/.exec(segment)
      if (!match) continue
      const key = match[1].toLowerCase()
      if (!fields.has(key) && fields.size < 2000) fields.set(key, match[2].trim())
    }
    // Array values use semicolons as separators, unrelated to the combined time line.
    const option = /^;\s*(filament_colou?r|filament_type)\s*=\s*(.+)$/i.exec(line)
    if (option) fields.set(option[1].toLowerCase(), option[2].trim())
  }
  const list = (value?: string) => value?.split(/[,;]/, maxFilaments + 1).map(v => v.trim()) ?? []
  const colors = list(fields.get("filament_colour") ?? fields.get("filament_color"))
  const types = list(fields.get("filament_type"))
  const weights = list(fields.get("total filament weight [g]") ?? fields.get("filament used [g]"))
  const minutes = duration(fields.get("total estimated time") ?? fields.get("estimated printing time (normal mode)") ??
    fields.get("estimated printing time") ?? fields.get("time") ?? "")
  const count = Math.max(colors.length, types.length, weights.length)
  if (count > maxFilaments) throw Error("Demasiados filamentos en el G-code.")
  const materials: Material[] = []
  const notes: string[] = []
  // Some Bambu versions omit unused extruders from the weights list.
  const ambiguous = weights.length > 0 && weights.length !== count
  if (ambiguous) notes.push("El número de pesos y colores difiere. Asigna manualmente los filamentos utilizados.")
  for (let i = 0; i < (weights.length || count); i++) {
    if (weights[i] && Number(weights[i]) === 0) continue
    materials.push(material(i + 1, ambiguous ? undefined : types[i], ambiguous ? undefined : colors[i], positive(weights[i])))
  }
  return { name, minutes, materials, parts: [...parts], notes }
}

type ObjectInfo = { name?: string; extruders: Set<number> }
type PlateInfo = {
  name?: string
  minutes?: number
  ids: string[]
  parts: string[]
  materials: Material[]
}

function readConfig(text: string, objects: Map<string, ObjectInfo>) {
  const plates = new Map<number, PlateInfo>()
  const parser = new SaxesParser()
  let object: ObjectInfo | undefined
  let plate: PlateInfo | undefined
  let index = 0
  let insidePart = false
  parser.on("doctype", () => { throw Error("No se admiten documentos con DTD.") })
  parser.on("opentag", ({ name, attributes: a }) => {
    if (name === "plate") {
      plate = { ids: [], parts: [], materials: [] }
      index = plates.size + 1
    } else if (name === "object" && !plate && a.id) {
      object = { extruders: new Set() }
      objects.set(a.id, object)
    } else if (name === "part") {
      insidePart = true
    } else if (plate && name === "object" && a.name && a.skipped !== "true") {
      plate.parts.push(a.name.slice(0, 150))
    } else if (plate && name === "filament" && a.used_g !== "0" && Number(a.used_g) !== 0) {
      const id = positive(a.id) ?? plate.materials.length + 1
      plate.materials.push(material(id, a.type, a.color, positive(a.used_g)))
    } else if (name === "metadata" && a.value) {
      if (plate) {
        switch (a.key) {
          case "plater_id":
          case "index": index = Number(a.value); break
          case "plater_name":
          case "plate_name": plate.name = a.value.trim().slice(0, 120); break
          case "object_id": plate.ids.push(a.value); break
          case "prediction": plate.minutes = duration(a.value); break
        }
      } else if (object) {
        if (a.key === "name" && !insidePart) object.name = a.value.slice(0, 150)
        if (a.key === "extruder" && /^[1-9]\d?$/.test(a.value)) object.extruders.add(Number(a.value))
      }
    }
  })
  parser.on("closetag", ({ name }) => {
    if (name === "object") object = undefined
    if (name === "part") insidePart = false
    if (name === "plate" && plate) {
      if (!Number.isSafeInteger(index) || index < 1 || plates.has(index)) throw Error("Número de placa inválido.")
      if (plate.ids.length > 2048 || plate.parts.length > 2048 || plate.materials.length > maxFilaments) {
        throw Error("La placa supera el límite de piezas o materiales.")
      }
      plates.set(index, plate)
      plate = undefined
    }
  })
  if (text) parser.write(text).close()
  return plates
}

// Keep the G-code header and footer only. Toolpaths and meshes are never executed or written to disk.
const headerBytes = 2 * MiB
const footerBytes = MiB / 2
async function gcodeText(file: Blob) {
  if (file.size <= headerBytes + footerBytes) return file.text()
  return await file.slice(0, headerBytes).text() + "\n" + await file.slice(-footerBytes).text()
}

async function projectFiles(file: File) {
  const settings = new Map<string, string>()
  const gcode = new Map<number, ImportedPlate>()
  let metadataSize = 0
  let expandedSize = 0
  let entries = 0
  const archive = new Unzip(entry => {
    if (++entries > 10000) throw Error("El archivo contiene demasiadas entradas.")
    const path = entry.name.toLowerCase()
    const match = /^metadata\/plate_([1-9]\d*)\.gcode$/.exec(path)
    if (!match && !/^metadata\/(model_settings|project_settings|slice_info)\.config$/.test(path)) return
    const decoder = new TextDecoder()
    let text = ""
    let tail = ""
    entry.ondata = (error, chunk, final) => {
      if (error) throw error
      expandedSize += chunk.length
      if (!match) metadataSize += chunk.length
      if (metadataSize > maxMetadata || expandedSize > 512 * MiB) throw Error("Proyecto demasiado grande al descomprimir.")
      const decoded = decoder.decode(chunk, { stream: !final })
      if (!match || text.length < headerBytes) text += decoded
      else tail = (tail + decoded).slice(-footerBytes)
      if (!final) return
      if (match) {
        const id = Number(match[1])
        if (gcode.has(id)) throw Error("Placa duplicada en el proyecto.")
        gcode.set(id, readGcode(text + "\n" + tail, "Placa " + id))
      } else {
        if (settings.has(path)) throw Error("Configuración duplicada en el proyecto.")
        settings.set(path, text)
      }
    }
    entry.start()
  })
  archive.register(UnzipInflate)
  const reader = file.stream().getReader()
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      for (let i = 0; i < value.length; i += 8192) archive.push(value.subarray(i, i + 8192))
    }
    archive.push(new Uint8Array(), true)
  } finally {
    reader.releaseLock()
  }
  return { settings, gcode }
}

async function readProject(file: File) {
  const { settings, gcode } = await projectFiles(file)
  const objects = new Map<string, ObjectInfo>()
  const layout = readConfig(settings.get("metadata/model_settings.config") ?? "", objects)
  const slices = readConfig(settings.get("metadata/slice_info.config") ?? "", objects)
  const project = JSON.parse(settings.get("metadata/project_settings.config") || "{}")
  const ids = new Set([...layout.keys(), ...slices.keys(), ...gcode.keys()])
  if (ids.size > maxPlates) throw Error("Demasiadas placas en el proyecto.")
  const plates: ImportedPlate[] = []
  for (const id of [...ids].sort((a, b) => a - b)) {
    const model = layout.get(id)
    const slice = slices.get(id)
    const code = gcode.get(id)
    const instances = model?.ids.map(key => objects.get(key)) ?? []
    const names = instances.map(o => o?.name).filter((n): n is string => !!n)
    const parts = slice?.parts.length ? slice.parts : names.length ? names : code?.parts ?? []
    const notes: string[] = []
    let materials = slice?.materials ?? []
    if (!materials.length && code) {
      materials = code.materials
      notes.push(...(code.notes ?? []))
    }
    if (!materials.length && instances.length) {
      const extruders = new Set(instances.flatMap(o => [...(o?.extruders ?? [])]))
      for (const number of extruders) {
        const color = project?.filament_colour?.[number - 1]
        const type = project?.filament_type?.[number - 1]
        materials.push(material(number, typeof type === "string" ? type : undefined, typeof color === "string" ? color : undefined))
      }
      notes.push("Asignaciones de proyecto. Confirma los colores de pintura, purga y soportes en el laminador.")
    }
    if (!instances.length && !materials.length && !parts.length && !slice?.minutes && !code?.minutes) continue
    plates.push({name: model?.name || "Placa " + id, parts, minutes: slice?.minutes ?? code?.minutes, materials, notes})
  }
  return plates
}

export async function importPlates(file: File): Promise<ImportedPlate[]> {
  if (!file.size || file.size > maxFile) throw Error("El archivo está vacío o supera los 256 MiB.")
  const extension = file.name.toLowerCase().split(".").pop()
  if (extension !== "3mf" && extension !== "gcode") throw Error("Selecciona un archivo .3mf o .gcode.")
  let plates: ImportedPlate[]
  try {
    plates = extension === "3mf" ? await readProject(file) : [readGcode(await gcodeText(file), file.name.slice(0, 120))]
  } catch {
    throw Error("No se pudo leer el proyecto. Revisa su tamaño y vuelve a exportarlo con Bambu Studio u OrcaSlicer.")
  }
  if (!plates.length || plates.every(p => !p.minutes && !p.materials.length && !p.parts.length)) {
    throw Error("No se encontraron datos de placas. Lamina el proyecto y exporta un .gcode.3mf o .gcode.")
  }
  for (const plate of plates) {
    if (!plate.minutes) plate.notes?.push("Falta el tiempo del laminador.")
    if (!plate.materials.length || plate.materials.some(m => !m.grams)) plate.notes?.push("Faltan consumos por filamento.")
  }
  return plates
}
