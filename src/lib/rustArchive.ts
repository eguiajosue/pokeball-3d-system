import type {ArchiveReader,EntryReader} from "./model3mf.ts"

interface ReaderExports extends WebAssembly.Exports {
  memory:WebAssembly.Memory
  reserve_input:(length:number)=>number
  unpack_input:(pointer:number,length:number)=>number
}

export function archiveReader(module:WebAssembly.Module):ArchiveReader{
  return (bytes,open)=>{
    let write:ReturnType<EntryReader>
    const decoder=new TextDecoder()
    const reader=new WebAssembly.Instance(module,{reader:{
      begin_entry(pointer:number,length:number){
        const path=decoder.decode(new Uint8Array(reader.memory.buffer,pointer,length))
        write=open(path)
      },
      send_chunk(pointer:number,length:number,finished:number){
        write?.(new Uint8Array(reader.memory.buffer,pointer,length),Boolean(finished))
      }
    }}).exports as ReaderExports
    const pointer=reader.reserve_input(bytes.length)
    if(!pointer)throw RangeError("3MF input limit")
    new Uint8Array(reader.memory.buffer,pointer,bytes.length).set(bytes)
    const status=reader.unpack_input(pointer,bytes.length)
    if(status===2)throw RangeError("3MF archive limit")
    if(status!==0)throw Error("Invalid 3MF archive")
  }
}
