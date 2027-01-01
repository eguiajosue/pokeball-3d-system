import {test} from "node:test"
import assert from "node:assert/strict"
import {zipSync,strToU8} from "fflate"
import {parseProject} from "../src/lib/model3mf.ts"

const mesh='<object id="1"><mesh><vertices><vertex x="0" y="0" z="0"/><vertex x="2" y="0" z="0"/><vertex x="0" y="2" z="0"/><vertex x="0" y="0" z="3"/></vertices><triangles><triangle v1="0" v2="1" v3="2"/><triangle v1="0" v2="3" v3="1"/><triangle v1="1" v2="3" v3="2"/><triangle v1="2" v2="3" v3="0"/></triangles></mesh></object>'
const model=(resources:string,items='<item objectid="1"/>')=>strToU8(`<model><resources>${resources}</resources><build>${items}</build></model>`)
const archive=(resources:string)=>zipSync({"3D/3dmodel.model":model(resources)})

test("3MF reads indexed geometry and per-object colors",()=>{
  const result=parseProject(archive('<basematerials id="2"><base displaycolor="#0123abcd"/></basematerials>'+mesh.replace('id="1"','id="1" pid="2" pindex="0"')))
  const part=result.parts.get(result.items[0].key)!
  assert.equal(part.positions?.length,12)
  assert.equal(part.indices?.length,12)
  assert.equal(part.color,"#0123ab")
})
test("3MF resolves Bambu-style component paths and retains placement",()=>{
  const result=parseProject(zipSync({
    "3D/3dmodel.model":model('<object id="1"><components><component p:path="/3D/Objects/a.model" objectid="1" transform="1 0 0 0 1 0 0 0 1 5 6 7"/></components></object>'),
    "3D/Objects/a.model":model(mesh,"")
  }))
  const ref=result.parts.get(result.items[0].key)!.children[0]
  assert.equal(result.parts.get(ref.key)?.indices?.length,12)
  assert.deepEqual(ref.transform?.slice(-3),[5,6,7])
})
test("3MF rejects missing geometry, broken faces, malformed XML and cycles",()=>{
  for(const xml of ["",mesh.replace('v1="0"','v1="42"'),"<object>",'<object id="1"><components><component objectid="1"/></components></object>']){
    assert.throws(()=>parseProject(archive(xml)))
  }
  assert.throws(()=>parseProject(strToU8("invalid")))
})

test("Bambu assigns slots per instance and inherits the parent when a part has no override",()=>{
  const object=(id:number)=>`<object id="${id}"><components><component p:path="/3D/Objects/a.model" objectid="1"/></components></object>`
  const result=parseProject(zipSync({
    "3D/3dmodel.model":model(object(2)+object(3),'<item objectid="2"/><item objectid="3"/>'),
    "3D/Objects/a.model":model(mesh,""),
    "Metadata/model_settings.config":strToU8(`<config>
      <object id="2"><metadata key="extruder" value="1"/><part id="1"/></object>
      <object id="3"><metadata key="extruder" value="1"/><part id="1"><metadata key="extruder" value="3"/></part></object>
    </config>`),
    "Metadata/project_settings.config":strToU8(JSON.stringify({filament_colour:["#FFFFFF","#000000","#3F8E43FF"]}))
  }))
  assert.deepEqual([...result.filaments],[[1,"#FFFFFF"],[3,"#3F8E43"]])
  assert.deepEqual(result.items.map(item=>result.parts.get(item.key)!.children[0].slot??item.slot),[1,3])
})

test("Optional corrupt slicer data does not override standard geometry",()=>{
  const result=parseProject(zipSync({
    "3D/3dmodel.model":model(mesh),
    "Metadata/project_settings.config":strToU8("broken")
  }))
  assert.equal(result.filaments.size,0)
  assert.equal(result.parts.size,1)
})

function painted(code:string){
  return parseProject(zipSync({
    "3D/3dmodel.model":model(mesh.replace('<triangle ',`<triangle paint_color="${code}" `)),
    "Metadata/project_settings.config":strToU8(JSON.stringify({filament_colour:["#ffffff","#000000","#ff0000","#00ff00","#0000ff"]})),
    "Metadata/model_settings.config":strToU8('<config><object id="1"><metadata key="extruder" value="5"/></object></config>')
  }))
}

test("Bambu paint assigns four separate surfaces inside one triangle and preserves unpainted faces",()=>{
  const result=painted("480C1C3")
  const part=result.parts.get(result.items[0].key)!
  assert.deepEqual([...result.filaments.keys()],[1,2,3,4,5])
  assert.equal(part.indices!.length,21)
  assert.equal(part.positions!.length,21)
  for(const [slot,i] of [[1,0],[2,1],[3,2]]){
    const surface=part.surfaces.find(s=>s.slot===slot)!
    assert.ok(part.indices!.slice(surface.start,surface.start+3).includes(i))
  }
  assert.equal(part.surfaces.find(s=>!s.slot)?.count,9)
})
test("Bambu subdivisions preserve orientation and area, including nested splits",()=>{
  for(const code of ["4","8","0C","481","485","489","480C2","480C6","480CA","480C1C3","48181"]){
    const part=painted(code).parts.get("3d/3dmodel.model#1")!
    const points=part.positions!,indices=part.indices!
    let area=0
    for(const s of part.surfaces.filter(s=>s.slot)){
      for(let i=s.start;i<s.start+s.count;i+=3){
        const [a,b,c]=indices.slice(i,i+3).map(n=>3*n)
        const signed=((points[b]-points[a])*(points[c+1]-points[a+1])-(points[c]-points[a])*(points[b+1]-points[a+1]))/2
        assert.ok(signed>0)
        area+=signed
      }
    }
    assert.equal(area,2,code)
  }
  for(const code of ["C","1","F","EE","bad-data"])assert.throws(()=>painted(code))
})

test("3MF triangle material index overrides the default on just that face",()=>{
  const resource='<m:colorgroup id="9"><m:color color="#ff1234"/><m:color color="#1287ff"/></m:colorgroup>'
  const result=parseProject(archive(resource+mesh.replace('id="1"','id="1" pid="9" pindex="0"').replace('<triangle ','<triangle p1="1" ')))
  const part=result.parts.get("3d/3dmodel.model#1")!
  assert.equal(part.color,"#ff1234")
  assert.equal(part.surfaces.find(s=>s.color==="#1287ff")?.count,3)
})

test("Bambu faces without an object assignment inherit F1 alongside painted faces",()=>{
  const result=parseProject(zipSync({
    "3D/3dmodel.model":model(mesh.replace('<triangle ','<triangle paint_color="8" ')),
    "Metadata/project_settings.config":strToU8('{"filament_colour":["#FFFFFF","#111111"]}')
  }))
  assert.deepEqual([...result.filaments.keys()],[1,2])
})

test("Rust archive reader preserves geometry and rejects damaged 3MF files",async()=>{
  const {readFileSync}=await import("node:fs")
  const {archiveReader}=await import("../src/lib/rustArchive.ts")
  const module=await WebAssembly.compile(readFileSync(new URL("../src/wasm/reader.wasm",import.meta.url)))
  const read=archiveReader(module)
  const bytes=zipSync({
    "3D/3dmodel.model":model(mesh.replace("<triangle ",'<triangle paint_color="8" ')),
    "Metadata/project_settings.config":strToU8('{"filament_colour":["#ffffff","#ff3030"]}'),
    "Metadata/plate_1.gcode":strToU8("G1 X20")
  })
  assert.deepEqual(parseProject(bytes,read),parseProject(bytes))
  assert.throws(()=>parseProject(bytes.subarray(0,32),read))
})
