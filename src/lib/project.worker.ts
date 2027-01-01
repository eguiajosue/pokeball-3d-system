import {parseProject} from "./model3mf"

import {archiveReader} from "./rustArchive"
import wasmUrl from "../wasm/reader.wasm?url"

async function loadReader(){
  try{
    const response=await fetch(wasmUrl)
    if(response.ok)return archiveReader(await WebAssembly.compile(await response.arrayBuffer()))
  }catch{ /* Use the TypeScript reader when WebAssembly cannot load. */ }
}

self.onmessage=async({data:file}:MessageEvent<File>)=>{
  try{
    const [buffer,reader]=await Promise.all([file.arrayBuffer(),loadReader()])
    const project=parseProject(new Uint8Array(buffer),reader)
    const transfer:Transferable[]=[]
    for(const part of project.parts.values()){
      if(part.positions&&part.indices)transfer.push(part.positions.buffer,part.indices.buffer)
    }
    self.postMessage({project},{transfer})
  }catch(error){
    self.postMessage({error:error instanceof RangeError?"limit":"invalid"})
  }
}
