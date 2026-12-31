import {parseProject} from "./model3mf"

self.onmessage=async({data:file}:MessageEvent<File>)=>{
  try{
    const project=parseProject(new Uint8Array(await file.arrayBuffer()))
    const transfer:Transferable[]=[]
    for(const part of project.parts.values()){
      if(part.positions&&part.indices)transfer.push(part.positions.buffer,part.indices.buffer)
    }
    self.postMessage({project},{transfer})
  }catch(error){
    self.postMessage({error:error instanceof RangeError?"limit":"invalid"})
  }
}
