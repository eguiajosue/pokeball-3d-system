import { roundingOptions } from "./rounding.ts"
import { tr } from "./i18n.ts"
import { z } from "zod"
import type { Model, State } from "./domain.ts"
import { defaults } from "./workshop.ts"

const amount = z.number().min(0).max(1e9)
const currencyCode = z.enum(["MXN","USD"])
const purchase = z.object({ currency:currencyCode.optional(), paid: amount, grams: z.number().min(.01).max(1e6) })
export type Purchase = z.infer<typeof purchase>
export const pricingSchema = z.object({
  currency: currencyCode,
  method: z.enum(["margin","markup"]),
  profit: z.number().min(0).max(1000),
  machine: amount, purchasePrice: amount.default(0), usefulHours: amount.default(0), watts: amount, electricity: amount,
  labor: amount, packaging: amount, includeReserve: z.boolean(),
}).refine(p => p.method !== "margin" || p.profit < 100)
export type Pricing = z.infer<typeof pricingSchema>
export const defaultPricing: Pricing = {
  currency:"MXN", method:"margin", profit:0, machine:0, purchasePrice:0, usefulHours:0, watts:0,
  electricity:0, labor:0, packaging:0, includeReserve:false,
}

export function readCosts(value: unknown, ids: Set<string>) {
  const result = z.record(z.string().refine(id => ids.has(id)), purchase).optional().safeParse(value)
  if (!result.success) throw Error(tr("Precios de filamento inválidos"))
  return result.data
}

export function machineRate(cfg:Pricing) {
  return cfg.machine || (cfg.usefulHours ? cfg.purchasePrice / cfg.usefulHours : 0)
}

export function rollAmount(paid:number, from:Pricing["currency"], to:Pricing["currency"], rate?:number) {
  if(from===to || paid===0) return paid
  if(!rate || rate<=0 || !Number.isFinite(rate)) return undefined
  return to==="MXN" ? paid*rate : paid/rate
}

// Model weights are centigrams. Round only once, after all costs and profit.
export function quote(model: Model, state: State, rate?:number) {
  const cfg = state.pricing ?? defaultPricing
  const shop = state.workshop ?? defaults
  const missing: string[] = []
  const unknownWeight = model.n === 18 && !model.f["25"]
  const materials = Object.entries(unknownWeight ? {...model.f,"25":0} : model.f).map(([id,cg]) => {
    const roll = state.costs?.[id]
    if (!roll) missing.push(id)
    const paid=roll && rollAmount(roll.paid,roll.currency??cfg.currency,cfg.currency,rate)
    return { id, cg, cost: roll && paid!=null && cg ? cg / 100 * paid / roll.grams : undefined,
      needsRate: !!roll && paid==null }

  })
  const material = materials.reduce((total,item) => total + (item.cost ?? 0), 0)
  const reserve = cfg.includeReserve ? material * state.reserve / 100 : 0
  const profile = shop.profiles[model.n]
  const hours = profile
    ? profile.plates.reduce((total,p) => total + p.minutes / p.yield, 0) / 60
    : model.cg / 100 / shop.rate
  const machine = hours * machineRate(cfg)
  const electricity = hours * cfg.watts / 1000 * cfg.electricity
  const labor = shop.assembly / 60 * cfg.labor
  const cost = material + reserve + machine + electricity + labor + cfg.packaging
  const needsRate = materials.some(m=>m.needsRate)
  const price = missing.length || needsRate || unknownWeight ? null :
    cfg.method === "margin" ? cost / (1 - cfg.profit / 100) : cost * (1 + cfg.profit / 100)
  const suggestedCents=price===null?null:Math.round(price*100)
  const saved=state.adjustments?.[model.n]?.[cfg.currency]
  const adjustedCents=saved && suggestedCents!==null && roundingOptions(suggestedCents,saved.limit).includes(saved.cents)
    ? saved.cents : undefined
  return { price, suggestedCents, adjustedCents, needsRate, cost, materials, missing, unknownWeight, material, reserve, hours,
    machine, electricity, labor, profile:!!profile, cfg }
}

export function changeCurrency(state:State, mxnPerDollar?:number):State {
  const cfg=state.pricing??defaultPricing
  const currency=cfg.currency==="MXN"?"USD":"MXN"
  const factor=currency==="MXN"?mxnPerDollar:mxnPerDollar && 1/mxnPerDollar
  const convert=(amount:number)=>{
    if(!amount)return 0
    if(!factor || factor<=0 || !Number.isFinite(factor) || amount*factor>1e9)
      throw Error(tr("No se pudieron convertir los importes. Revisa el tipo de cambio y los costos."))
    return amount*factor
  }
  // Older backups implicitly stored purchases in the previous working currency.
  const costs=Object.fromEntries(Object.entries(state.costs??{}).map(([id,roll])=>
    [id,{...roll,currency:roll.currency??cfg.currency}]))
  return {...state,costs,pricing:{...cfg,currency,machine:convert(cfg.machine),purchasePrice:convert(cfg.purchasePrice),
    electricity:convert(cfg.electricity),labor:convert(cfg.labor),packaging:convert(cfg.packaging)}}
}
