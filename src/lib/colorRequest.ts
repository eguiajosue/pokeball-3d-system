import { calculate, type Model, type Order, type Owned } from "./domain.ts"

export type Selection = Record<string,{selected?:boolean;rolls?:string}>
export function requestLines(models:Model[], order:Order, reserve:number, owned:Owned, choices:Selection, stock?:Record<string,number>){
  const active=models.filter(m=>order[m.n])
  const calc=calculate(active,order,reserve,owned,stock)
  return calc.rows.map(row=>{
    const choice=choices[row.id]
    const partial=calc.incomplete&&row.id==="25"
    const usedBy=active.filter(m=>row.id in m.f||(partial&&m.n===18))
      .map(m=>({name:m.name,qty:order[m.n]}))
    return {...row,partial,usedBy,selected:choice?.selected??!row.have,
      rolls:choice?.rolls??String(Math.max(1,row.grossRolls))}
  })
}
export type RequestLine=ReturnType<typeof requestLines>[number]
export function validRolls(line:RequestLine){
  return /^\d+$/.test(line.rolls)&&Number.isSafeInteger(+line.rolls)&&+line.rolls>=1&&+line.rolls<=9999999999
}
