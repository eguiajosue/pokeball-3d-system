// Bambu Studio writes a subdivision tree in reverse hexadecimal order.
// Each node stores the number of split edges in its low two bits.
// Slot zero inherits the object/part material.
export function paintTriangle(code:string,points:number[],v1:number,v2:number,v3:number,
  emit:(slot:number,a:number,b:number,c:number)=>void,vertex:()=>void){
  if(code==="4"||code==="8"||code==="0"){
    emit(Number(code)/4,v1,v2,v3)
    return
  }
  let cursor=code.length
  function read(){
    const n=Number.parseInt(code.charAt(--cursor),16)
    if(!Number.isInteger(n))throw Error("Incomplete 3MF paint data")
    return n
  }
  function midpoint(a:number,b:number){
    vertex()
    const index=points.length/3
    for(let k=0;k<3;k++)points.push((points[a*3+k]+points[b*3+k])/2)
    return index
  }
  function decode(a:number,b:number,c:number,depth:number){
    if(depth>48)throw RangeError("3MF paint depth")
    const node=read(),edges=node&3,side=node>>2
    if(!edges){
      let slot=side
      if(side===3){
        let extra
        do{extra=read();slot+=extra}while(extra===15)
      }
      emit(slot,a,b,c)
      return
    }
    if(side===3||(edges===3&&side!==0))throw Error("Invalid 3MF paint split")
    if(side===1)[a,b,c]=[b,c,a]
    if(side===2)[a,b,c]=[c,a,b]
    // Children are stored last-to-first, with winding preserved.
    if(edges===1){
      const bc=midpoint(b,c)
      decode(bc,c,a,depth+1)
      decode(a,b,bc,depth+1)
    }else{
      const ab=midpoint(a,b),ca=midpoint(c,a)
      if(edges===2){
        decode(b,c,ca,depth+1)
        decode(ab,b,ca,depth+1)
      }else{
        const bc=midpoint(b,c)
        decode(ab,bc,ca,depth+1)
        decode(bc,c,ca,depth+1)
        decode(ab,b,bc,depth+1)
      }
      decode(a,ab,ca,depth+1)
    }
  }
  decode(v1,v2,v3,0)
  if(cursor!==0)throw Error("Unexpected 3MF paint data")
}
