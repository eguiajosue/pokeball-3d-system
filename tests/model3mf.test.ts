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
