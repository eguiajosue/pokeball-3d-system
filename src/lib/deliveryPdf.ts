import { PDFDocument, StandardFonts, rgb, type PDFPage } from "pdf-lib"
import { money, roundingTotal, signedAmount, totals, type DocumentData } from "./delivery"
import { modelById, colors } from "./catalog"
import logo from "@/data/emd.png?inline"

const ink=rgb(.09,.1,.2), muted=rgb(.28,.33,.4), green=rgb(.48,.8,.32)
const line=rgb(.82,.85,.87), tint=rgb(.95,.97,.96)

export async function deliveryPdf(data:DocumentData, detailed:boolean,en:boolean){
  const t=(es:string,eng:string)=>en?eng:es
  const doc=await PDFDocument.create()
  const regular=await doc.embedFont(StandardFonts.Helvetica)
  const bold=await doc.embedFont(StandardFonts.HelveticaBold)
  const brand=await doc.embedPng(logo)
  const title=t("REMISIÓN","DELIVERY NOTE")
  const copy=detailed?t("Producción · Desglose de filamentos","Production · Filament breakdown"):t("Ventas · Inventario","Sales · Inventory")
  doc.setTitle(title+" "+data.folio+" / "+copy)
  let page:PDFPage, y=0
  function text(value:string,x:number,top:number,size=10,strong=false,color=ink,right=false,max=530){
    const font=strong?bold:regular
    const str=value.replaceAll("♀"," (F)").replaceAll("♂"," (M)")
    const width=font.widthOfTextAtSize(str,size)
    if(width>max)size*=max/width
    page.drawText(str,{x:right?x-font.widthOfTextAtSize(str,size):x,y:842-top,size,font,color})
  }
  function bar(top:number,height:number,color=line,x=32,width=531){
    page.drawRectangle({x,y:842-top-height,width,height,color})
  }
  const method=data.method==="margin"?t("Margen","Margin"):t("Recargo","Markup")
  const adjusted=data.rows.some(row=>row.suggested!==undefined)
  function start(){
    page=doc.addPage([595,842])
    page.drawImage(brand,{x:32,y:770,width:155,height:33.5})
    text(title,563,49,20,true,ink,true)
    text(copy,563,69,10,true,muted,true)
    bar(86,2,green)
    text("Folio   "+data.folio,32,108,10,true)
    text(t("Fecha","Date")+"   "+data.date,233,108)
    text(data.currency+"    /    "+method+" "+data.profit+" %",563,108,10,true,ink,true)
    bar(122,26,green)
    text(t("Pokébola","Poké Ball"),39,139,10,true)
    for(const [label,x] of [[t("Cant.","Qty"),211],[t("Costo unit.","Unit cost"),292],[method+t(" unit."," / unit"),373],[t("Precio unit.","Unit price"),457],[t("Importe","Amount"),555]] as const)
      text(label,x,139,9,true,ink,true)
    y=148
  }
  start()
  data.rows.forEach((row,i)=>{
    const entries=Object.entries(row.f).sort((a,b)=>b[1]-a[1])
    const height=29+(row.suggested!==undefined?17:0)+(detailed?24+entries.length*15:0)
    if(y+height+(i===data.rows.length-1?128:0)>764)start()
    if(i%2===0||detailed)bar(y,28,tint)
    text(modelById[row.n].name,39,y+18,11,true,ink,false,125)
    text(String(row.qty),211,y+18,10,false,ink,true,42)
    ;[row.cost,(row.suggested??row.price)-row.cost,row.price,row.price*row.qty].forEach((amount,j)=>
      text(money(amount),[292,373,457,555][j],y+18,10,j===3,ink,true,[74,74,78,91][j]))
    y+=28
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
  const pages=doc.getPages()
  pages.forEach((p,i)=>{
    page=p
    bar(781,1,green)
    text(detailed?t("Consumo estimado según receta, sin reserva de material.","Estimated recipe usage, excluding spare material."):t("Entrega interna de producción a inventario.","Internal transfer from production to inventory."),32,801,9,false,muted)
    text([i+1,pages.length].join(" / "),563,801,9,true,ink,true)
  })
  return doc.save()
}
