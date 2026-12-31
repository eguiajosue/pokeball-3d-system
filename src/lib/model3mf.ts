import {Unzip,UnzipInflate} from "fflate"
import {SaxesParser} from "saxes"

export const maxProjectBytes=256*1024*1024
type Ref={key:string;slot?:number;transform?:number[]}
type Part={children:Ref[];positions?:Float32Array;indices?:Uint32Array;color?:string}
export type Project={parts:Map<string,Part>;items:Ref[];filaments:Map<number,string>}

function check(ok:unknown):asserts ok {
  if(!ok)throw Error("Invalid 3MF")
}
function limit(ok:boolean){
  if(!ok)throw RangeError("3MF preview limit")
}
function pathOf(path:string){
  return path.replaceAll("\\","/").replace(/^\//,"").toLowerCase()
}

// Bambu Studio stores the palette and the one-based tool assignments separately.
// A part ID is scoped to its parent object. A missing or zero tool inherits its parent's.
function bambuSettings(settings:Map<string,string>){
  const slots=new Map<string,number>()
  const colors=new Map<number,string>()
  try{
    const config=JSON.parse(settings.get("metadata/project_settings.config")??"{}")
    const palette=config.filament_colour??config.filament_color
    if(Array.isArray(palette))palette.slice(0,64).forEach((color,i)=>{
      if(typeof color==="string"&&/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(color))colors.set(i+1,color.slice(0,7))
    })
    const xml=settings.get("metadata/model_settings.config")
    if(xml&&colors.size){
      const parser=new SaxesParser()
      let object="",part=""
      parser.on("doctype",()=>{throw Error("Unexpected DTD")})
      parser.on("opentag",({name,attributes:a})=>{
        if(name==="object")object=a.id
        if(name==="part")part=a.id
        if(name==="metadata"&&a.key==="extruder"&&object&&colors.has(Number(a.value))){
          slots.set(object+"/"+part,Number(a.value))
        }
      })
      parser.on("closetag",({name})=>{
        if(name==="object")object=""
        if(name==="part")part=""
      })
      parser.write(xml).close()
    }
  }catch{
    // Optional slicer metadata must not prevent rendering a valid standard 3MF.
    slots.clear()
  }
  return {colors,slots}
}

// Read only meshes and component references within the archive. Never resolve external resources.
export function parseProject(bytes:Uint8Array):Project{
  limit(bytes.length<=maxProjectBytes)
  const parts=new Map<string,Part>()
  const builds=new Map<string,Ref[]>()
  const palette=new Map<string,string>()
  let expanded=0,entries=0,triangles=0,vertices=0,refs=0
  const settings=new Map<string,string>()
  let metadataBytes=0
  const zip=new Unzip(entry=>{
    limit(++entries<=10000)
    const path=pathOf(entry.name)
    if(path==="metadata/project_settings.config"||path==="metadata/model_settings.config"){
      const decoder=new TextDecoder()
      let text=""
      entry.ondata=(error,chunk,last)=>{
        if(error)throw error
        metadataBytes+=chunk.length
        limit(metadataBytes<=8*1024*1024)
        text+=decoder.decode(chunk,{stream:!last})
        if(last)settings.set(path,text)
      }
      entry.start()
      return
    }
    if(!path.endsWith(".model"))return
    check(!builds.has(path))
    const build:Ref[]=[]
    builds.set(path,build)
    const parser=new SaxesParser()
    const decoder=new TextDecoder()
    let part:Part|undefined
    let points:number[]=[],faces:number[]=[]
    let pid="",index=0
    parser.on("doctype",()=>{throw Error("Unexpected DTD")})
    parser.on("opentag",tag=>{
      const name=tag.name.split(":").pop()
      const a=tag.attributes
      switch(name){
        case "basematerials":case "colorgroup":
          pid=a.id;index=0;break
        case "base":case "color":{
          const color=a.displaycolor??a.color
          if(/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(color))palette.set(path+"#"+pid+":"+index,color.slice(0,7))
          index++
          break
        }
        case "object":{
          const key=path+"#"+a.id
          check(a.id&&!part&&!parts.has(key))
          limit(parts.size<10000)
          part={children:[],color:palette.get(path+"#"+a.pid+":"+(a.pindex??0))}
          parts.set(key,part)
          break
        }
        case "vertex":{
          limit(++vertices<=2500000)
          const x=Number(a.x),y=Number(a.y),z=Number(a.z)
          check(part&&Math.max(Math.abs(x),Math.abs(y),Math.abs(z))<1e9)
          points.push(x,y,z)
          break
        }
        case "triangle":{
          limit(++triangles<=3000000)
          check(part)
          for(const v of [Number(a.v1),Number(a.v2),Number(a.v3)]){
            check(Number.isInteger(v)&&v>=0&&v<points.length/3)
            faces.push(v)
          }
          break
        }
        case "item":case "component":{
          limit(++refs<=20000)
          const target=a["p:path"]??a.path
          const file=target?pathOf(target.startsWith("/")?target:path.slice(0,path.lastIndexOf("/")+1)+target):path
          const transform=a.transform?.trim().split(/\s+/).map(Number)
          check(!transform||(transform.length===12&&transform.every(v=>Math.abs(v)<1e9)))
          const ref={key:file+"#"+a.objectid,transform}
          if(name==="item")build.push(ref)
          else {check(part);part.children.push(ref)}
          break
        }
      }
    })
    parser.on("closetag",tag=>{
      if(tag.name.split(":").pop()!=="object")return
      check(part)
      if(faces.length){
        part.positions=new Float32Array(points)
        part.indices=new Uint32Array(faces)
      }
      points=[];faces=[];part=undefined
    })
    entry.ondata=(error,chunk,last)=>{
      if(error)throw error
      expanded+=chunk.length
      limit(expanded<=384*1024*1024)
      parser.write(decoder.decode(chunk,{stream:!last}))
      if(last)parser.close()
    }
    entry.start()
  })
  zip.register(UnzipInflate)
  for(let i=0;i<bytes.length;i+=16384)zip.push(bytes.subarray(i,i+16384),i+16384>=bytes.length)
  const items=builds.get("3d/3dmodel.model")??[...builds.values()].find(b=>b.length)
  check(items?.length)
  const {slots,colors}=bambuSettings(settings)
  const filaments=new Map<number,string>()
  const id=(ref:Ref)=>ref.key.slice(ref.key.lastIndexOf("#")+1)
  for(const item of items){
    const owner=id(item)
    const part=parts.get(item.key)
    item.slot=slots.get(owner+"/")
    if(!part)continue
    for(const child of part.children)child.slot=slots.get(owner+"/"+id(child))
    if(part.positions)item.slot=slots.get(owner+"/"+owner)??item.slot
  }
  let instances=0,drawn=0
  function visit(ref:Ref,depth:number,parentSlot?:number){
    limit(depth<48&&++instances<12000)
    const part=parts.get(ref.key)
    check(part)
    const slot=ref.slot??parentSlot
    if(part.indices&&slot)filaments.set(slot,colors.get(slot)!)
    drawn+=(part.indices?.length??0)/3
    limit(drawn<=6000000)
    for(const child of part.children)visit(child,depth+1,slot)
  }
  for(const item of items)visit(item,0)
  check(drawn)
  return {parts,items,filaments:new Map([...filaments].sort(([a],[b])=>a-b))}
}
