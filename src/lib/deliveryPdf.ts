import {characterMode} from "./characters"
import { brandedPdf, ink, muted, green, tint } from "./brandedPdf"
import { rgb, type PDFPage } from "pdf-lib"
import { money, roundingTotal, signedAmount, totals, type DocumentData } from "./delivery"
import { modelById, colors, spriteUrl } from "./catalog"
export async function deliveryPdf(data:DocumentData, detailed:boolean,en:boolean){
  const t=(es:string,eng:string)=>en?eng:es
  const title=t("REMISIÓN","DELIVERY NOTE")
  const copy=detailed?t("Producción · Desglose de filamentos","Production · Filament breakdown"):t("Ventas · Inventario","Sales · Inventory")
  const {doc,pageHeader,text,bar,finish}=await brandedPdf(title,copy,data,en)
  let page:PDFPage
  let y=0
  // Keep the document usable even if a local image cannot be read.
  const sprites=await Promise.all(data.rows.map(async row=>{
    try{
      const response=await fetch(spriteUrl(row.n))
      if(!response.ok)return
      if(characterMode){
        const bitmap=await createImageBitmap(await response.blob())
        try{
          const canvas=document.createElement("canvas")
          canvas.width=canvas.height=96
          const context=canvas.getContext("2d")
          if(context){
            context.drawImage(bitmap,0,0,96,96)
            return await doc.embedPng(canvas.toDataURL("image/png"))
          }
        }finally{bitmap.close()}
      }else return await doc.embedPng(await response.arrayBuffer())
    }catch{ /* The product name remains visible. */ }
  }))
  const method=data.method==="margin"?t("Margen","Margin"):t("Recargo","Markup")
  const adjusted=data.rows.some(row=>row.suggested!==undefined)
  function start(){
    page=pageHeader()
    text(data.currency+"    /    "+method+" "+data.profit+" %",563,108,10,true,ink,true)
    bar(122,26,green)
    text(characterMode?t("Personaje","Character"):t("Pokébola","Poké Ball"),39,139,10,true)
    for(const [label,x] of [[t("Cant.","Qty"),211],[t("Costo unit.","Unit cost"),292],[method+t(" unit."," / unit"),373],[t("Precio unit.","Unit price"),457],[t("Importe","Amount"),555]] as const)
      text(label,x,139,9,true,ink,true)
    y=148
  }
  start()
  data.rows.forEach((row,i)=>{
    const entries=Object.entries(row.f).sort((a,b)=>b[1]-a[1])
    const height=41+(row.suggested!==undefined?17:0)+(detailed?24+entries.length*15:0)
    if(y+height+(i===data.rows.length-1?128:0)>764)start()
    if(i%2===0||detailed)bar(y,40,tint)
    const sprite=sprites[i]
    if(sprite){
      const size=sprite.scaleToFit(32,32)
      page.drawImage(sprite,{...size,x:54-size.width/2,y:page.getHeight()-y-20-size.height/2})
    }
    text(modelById[row.n].name,sprite?76:39,y+24,10,true,ink,false,sprite?100:137)
    text(String(row.qty),211,y+24,10,false,ink,true,30)
    ;[row.cost,(row.suggested??row.price)-row.cost,row.price,row.price*row.qty].forEach((amount,j)=>
      text(money(amount),[292,373,457,555][j],y+24,10,j===3,ink,true,[74,74,78,91][j]))
    y+=40
    if(row.suggested!==undefined){
      text(t("Precio sugerido","Suggested price")+"  "+money(row.suggested)+"     /     "+
        t("Redondeo por pieza","Rounding per unit")+"  "+signedAmount(row.price-row.suggested)+"     /     "+
        t("Precio ajustado","Adjusted price")+"  "+money(row.price),39,y+11,9,false,muted,false,515)
      y+=17
    }
    if(detailed){
      text(t("Filamento · Código","Filament · Code"),48,y+13,8,true,muted)
      text(t("Por pieza","Per unit"),457,y+13,8,true,muted,true)
      text(t("Total estimado","Est. total"),555,y+13,8,true,muted,true)
      y+=19
      for(const [id,cg] of entries){
        const color=colors[id]
        text(color.series+"   /   "+color.name+"   ·   "+color.code,48,y+10,9)
        text(money(cg)+" g",457,y+10,9,false,ink,true)
        text(money(cg*row.qty)+" g",555,y+10,9,true,ink,true)
        y+=15
      }
      y+=5
    }
    bar(y,0.6)
    y++
  })
  const sum=totals(data.rows)
  text(t("Piezas entregadas","Units delivered"),32,y+25,10,true,muted)
  text(String(sum.pieces),32,y+49,19,true)
  if(detailed) text(t("Consumo base","Base usage")+"   "+money(sum.cg)+" g",32,y+73,10,true)
  text(t("Costo sin ganancia","Base cost"),306,y+25)
  text(money(sum.cost),555,y+25,10,true,ink,true)
  text(method+" "+data.profit+" %",306,y+45)
  const rounding=roundingTotal(data.rows)
  text(money(sum.price-sum.cost-rounding),555,y+45,10,true,ink,true)
  if(adjusted){
    y+=20
    text(t("Redondeo","Rounding"),306,y+45)
    text(signedAmount(rounding),555,y+45,10,true,ink,true)
  }
  bar(y+56,34,ink,296,267)
  const white=rgb(1,1,1)
  text("TOTAL "+data.currency,306,y+78,11,true,white)
  text(money(sum.price),555,y+78,14,true,white,true,148)
  return finish(detailed?t("Consumo estimado según receta, sin reserva de material.","Estimated recipe usage, excluding spare material."):t("Entrega interna de producción a inventario.","Internal transfer from production to inventory."))
}
