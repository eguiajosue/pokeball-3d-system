import assert from "node:assert/strict"
import test from "node:test"
import { strToU8, zipSync } from "fflate"
import { importPlates } from "../src/lib/plateImport.ts"

function project(files: Record<string, string>) {
  const data = Object.fromEntries(Object.entries(files).map(([path, text]) => ["Metadata/" + path, strToU8(text)]))
  return new File([zipSync(data)], "pedido.3mf")
}

const layout = `<config>
<object id="5"><metadata key="name" value="Aro &amp; base"/><metadata key="extruder" value="2"/>
  <part id="3"><metadata key="name" value="Subpieza"/><metadata key="extruder" value="1"/></part>
</object>
<plate>
  <metadata key="plater_id" value="2"/><metadata key="plater_name" value="Inferior"/>
  <model_instance><metadata key="object_id" value="5"/></model_instance>
  <model_instance><metadata key="object_id" value="5"/></model_instance>
</plate>
<plate><metadata key="plater_id" value="3"/></plate>
</config>`

test("3MF de proyecto conserva copias y colores por placa sin inventar tiempos ni pesos", async () => {
  const [plate, other] = await importPlates(project({
    "model_settings.config": layout,
    "project_settings.config": JSON.stringify({filament_colour:["#ff00ff", "#000000FF", "#ffffff"], filament_type:["PLA","PLA Matte","PETG"]}),
  }))
  assert.equal(other, undefined)
  assert.equal(plate.name, "Inferior")
  assert.deepEqual(plate.parts, ["Aro & base", "Aro & base"])
  assert.equal(plate.minutes, undefined)
  assert.deepEqual(plate.materials.map(m => [m.hex, m.grams]), [["#000000",undefined],["#FF00FF",undefined]])
  assert.ok(plate.notes?.length)
})

const gcode = `; HEADER_BLOCK_START
; model printing time: 49m 2s; total estimated time: 1h 2m 1s
; total filament weight [g] : 12.54,0,1.05
; filament_colour = #FF0000;#FEDCBA;#ABCDEFFF
; filament_type = PLA;PLA;PLA
; printing object Base
G28
; printing object Base
`

test("Proyecto laminado reúne por índice, filtra piezas omitidas y usa G-code para placas sin slice_info", async () => {
  const plates = await importPlates(project({
    "slice_info.config": `<config><plate>
      <metadata key="index" value="2"/><metadata key="prediction" value="3601"/>
      <object name="Botón" skipped="false"/><object name="Exterior" skipped="true"/>
      <filament id="1" color="#AABBCC" type="PLA" used_g="3.45"/>
    </plate></config>`,
    "model_settings.config": layout,
    "plate_1.gcode": gcode,
    "plate_2.gcode": gcode,
  }))
  assert.equal(plates.length, 2)
  assert.equal(plates[0].minutes, 63)
  assert.deepEqual(plates[0].parts, ["Base"])
  assert.deepEqual(plates[0].materials.map(m => [m.hex,m.grams]), [["#FF0000",12.54],["#ABCDEF",1.05]])
  assert.equal(plates[1].name,"Inferior")
  assert.equal(plates[1].minutes,61)
  assert.deepEqual(plates[1].parts,["Botón"])
  assert.deepEqual(plates[1].materials,[{label:"F1 · PLA",hex:"#AABBCC",grams:3.45}])
})

test("G-code Orca usa la duración normal y deja sin asignar colores ambiguos", async () => {
  const [plate] = await importPlates(new File([`; estimated printing time (normal mode) = 1d 1h 2m 30s
; filament used [g] = 10.5
; filament_colour = #FF0000;#0000FF`],"pedido.gcode"))
  assert.equal(plate.minutes,1503)
  assert.equal(plate.materials[0].grams,10.5)
  assert.equal(plate.materials[0].hex,undefined)
})

test("Rechaza formatos incompatibles, geometría sin datos, XML externo y metadatos demasiado grandes", async () => {
  await assert.rejects(importPlates(new File(["G28"],"prueba.stl")), /Selecciona/)
  await assert.rejects(importPlates(new File(["G28"],"prueba.gcode")), /No se encontraron/)
  await assert.rejects(importPlates(project({"model_settings.config":"<!DOCTYPE config><config/>"})), /No se pudo/)
  await assert.rejects(importPlates(project({"model_settings.config":"A".repeat(9 * 1024 * 1024)})), /No se pudo/)
})
