import { z } from "zod"
import { defaultPricing, quote } from "./pricing.ts"
import type { Model, State, Order } from "./domain.ts"

const cents = z.number().int().nonnegative()
const recipeSchema = z.object({
  n:z.number().int().min(1).max(12000), qty:z.number().int().min(1).max(9999),
  f:z.record(z.string(),z.number().int().positive().max(1e10)),
})
export const recipesSchema=z.array(recipeSchema).min(1).max(1026)
const rowSchema=recipeSchema.extend({
  cost:cents, price:cents, suggested:cents.optional()
})
export const deliverySchema = z.object({
  currency:z.enum(["MXN","USD"]), method:z.enum(["margin","markup"]),
  profit:z.number().min(0).max(1000), rows:z.array(rowSchema).min(1).max(1026)
})
export type Delivery = z.infer<typeof deliverySchema>
export type DocumentData = Delivery & {folio:string;date:string}

// Round once per unit. The displayed unit amounts always reconcile with the delivery total.
export function prepareDelivery(models:Model[], order:Order, state:State, rate?:number) {
  const {currency,profit,method}=state.pricing??defaultPricing
  const missing=new Set<string>()
  let needsRate=false, unknownWeight=false
  const rows=models.filter(m=>order[m.n]).map(m=>{
    const q=quote(m,state,rate)
    q.missing.forEach(id=>missing.add(id))
    needsRate ||= q.needsRate
    unknownWeight ||= q.unknownWeight
    const cost=Math.round(q.cost*100), price=q.adjustedCents??q.suggestedCents??0
    return {n:m.n,qty:order[m.n],f:m.f,cost,price,
      suggested:q.adjustedCents!==undefined?q.suggestedCents??undefined:undefined}
  })
  const overflow=!Number.isSafeInteger(totals(rows).price)
  const delivery=rows.length && !missing.size && !needsRate && !unknownWeight && !overflow
    ? {currency,profit,method,rows} : undefined
  return {delivery,missing:[...missing],needsRate,unknownWeight,overflow}
}
export function totals(rows:Delivery["rows"]){
  return rows.reduce((t,row)=>({
    pieces:t.pieces+row.qty, cost:t.cost+row.cost*row.qty, price:t.price+row.price*row.qty,
    cg:t.cg+Object.values(row.f).reduce((s,v)=>s+v,0)*row.qty
  }),{pieces:0,cost:0,price:0,cg:0})
}
export const money=(cents:number)=>new Intl.NumberFormat("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}).format(cents/100)

export function roundingTotal(rows:Delivery["rows"]){
  return rows.reduce((sum,r)=>sum+(r.price-(r.suggested??r.price))*r.qty,0)
}
export function signedAmount(cents:number){
  return (cents>0?"+":"")+money(cents)
}
