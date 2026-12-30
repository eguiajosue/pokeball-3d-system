import { brandedPdf, green, ink, muted, tint } from "./brandedPdf"
import { colors } from "./catalog"
import { validRolls, type RequestLine } from "./colorRequest"

const samples=import.meta.glob<string>("../data/filament-thumbs/*.jpg",{eager:true,query:"?inline",import:"default"})

export async function requestPdf(rows:RequestLine[],reserve:number,en:boolean){
  if(!rows.length||rows.some(r=>!r.selected||!validRolls(r)))throw Error("Invalid request")
  const t=(es:string,eng:string)=>en?eng:es
  const now=new Date()
  const date=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-")
  const folio="SC-"+date.replaceAll("-","")+"-"+crypto.randomUUID().slice(0,8).toUpperCase()
  const {doc,pageHeader,text,bar,finish}=await brandedPdf(t("SOLICITUD DE COLORES","COLOR REQUEST"),
    t("Contabilidad · Compra de filamentos","Accounting · Filament purchase"),{folio,date},en)
  let y=0
  function start(){
    const page=pageHeader()
    text("Bambu Lab   /   "+t("Rollos de 1 kg","1 kg spools"),563,108,10,true,ink,true)
    bar(122,26,green)
    text(t("Color y código","Color and code"),40,139,10,true)
    text("Material",269,139,10,true)
    text(t("Consumo estimado","Est. usage"),467,139,9,true,ink,true)
    text(t("Rollos","Spools"),551,139,10,true,ink,true)
    y=148
    return page
  }
  let page=start()
  let total=0
  for(const [i,row] of rows.entries()){
    const c=colors[row.id]
    const lines:string[]=[]
    for(const m of row.usedBy){
      const item=m.name+" × "+m.qty
      if(!lines.length||lines[lines.length-1].length+item.length>86)lines.push(item)
      else lines[lines.length-1]+="   ·   "+item
    }
    const height=56+lines.length*13
    if(y+height+(i===rows.length-1?52:0)>765)page=start()
    if(i%2===0)bar(y,height-1,tint)
    const sample=await doc.embedJpg(samples[`../data/filament-thumbs/${c.code}.jpg`])
    page.drawImage(sample,{x:40,y:842-y-42,width:36,height:36})
    text(c.name,84,y+20,11,true,ink,false,179)
    text(c.code+(en?"":"   ·   "+c.es),84,y+35,9,false,muted,false,179)
    text(c.series,269,y+26,10,true)
    text(row.partial?t("Por confirmar","Unconfirmed"):(row.required/100).toFixed(2)+" g",467,y+26,10,false,ink,true,108)
    text(String(+row.rolls),551,y+26,12,true,ink,true,72)
    total+=Number(row.rolls)
    lines.forEach((label,j)=>text(label,40,y+55+j*13,9,false,muted,false,512))
    y+=height
    bar(y,0.6)
  }
  text(t("Colores solicitados","Colors requested")+"   "+rows.length,40,y+28,11,true)
  text(t("Total de rollos","Total spools")+"   "+total,551,y+28,13,true,ink,true)
  const bytes=await finish(t("Consumo estimado con reserva del ","Estimated usage including a reserve of ")+reserve+" %. "+
    t("Comprar la cantidad de rollos indicada.","Purchase the specified spool quantities."))
  return {bytes,folio}
}
