import { PDFDocument, StandardFonts, rgb, type PDFPage } from "pdf-lib"
import logo from "@/data/emd.png?inline"

export const ink=rgb(.09,.1,.2), muted=rgb(.28,.33,.4), green=rgb(.48,.8,.32)
export const line=rgb(.82,.85,.87), tint=rgb(.95,.97,.96)

export async function brandedPdf(title:string,copy:string,data:{folio:string;date:string},en:boolean){
  const doc=await PDFDocument.create()
  const regular=await doc.embedFont(StandardFonts.Helvetica)
  const bold=await doc.embedFont(StandardFonts.HelveticaBold)
  const brand=await doc.embedPng(logo)
  doc.setTitle(title+" "+data.folio+" / "+copy)
  let page:PDFPage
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
  function pageHeader(){
    page=doc.addPage([595,842])
    page.drawImage(brand,{x:32,y:770,width:155,height:33.5})
    text(title,563,49,20,true,ink,true)
    text(copy,563,69,10,true,muted,true)
    bar(86,2,green)
    text("Folio   "+data.folio,32,108,10,true)
    text((en?"Date":"Fecha")+"   "+data.date,233,108)
    return page
  }
  async function finish(note:string){
    const pages=doc.getPages()
    pages.forEach((p,i)=>{
      page=p
      bar(781,1,green)
      text(note,32,801,9,false,muted)
      text([i+1,pages.length].join(" / "),563,801,9,true,ink,true)
    })
    return doc.save()
  }
  return {doc,pageHeader,text,bar,finish}
}
