import { z } from "zod"
import type { State, Model, Movement } from "./domain.ts"
import { language } from "./i18n.ts"

const cg=z.number().int().min(0).max(100_000_000)
const rollSchema=z.object({
  id:z.uuid(),color:z.string(),cg,capacity:cg.positive(),tare:cg,
  verified:z.number().int().nonnegative(),estimated:z.boolean(),external:z.boolean()
}).refine(r=>r.cg<=r.capacity)
export type Roll=z.infer<typeof rollSchema>
export type Stock={enabled:boolean;rolls:Roll[]}
export type Amounts=Record<string,number>
export type Plan={amounts:Amounts;first:Record<string,string>;confirmed:boolean}
export const rollName=(id:string)=>"R-"+id.slice(0,8).toUpperCase()
export function readStock(value:unknown,ids:Set<string>){
  const stock=z.object({enabled:z.boolean(),rolls:z.array(rollSchema)}).optional().parse(value)
  if(stock&&(stock.rolls.some(r=>!ids.has(r.color))||new Set(stock.rolls.map(r=>r.id)).size!==stock.rolls.length))
    throw Error(language==="en"?"Invalid spools":"Rollos inválidos")
  return stock
}
export function balances(stock?:Stock){
  if(!stock?.enabled)return undefined
  const amounts:Amounts={}
  for(const r of stock.rolls)if(!r.external)amounts[r.color]=(amounts[r.color]??0)+r.cg
  return amounts
}
export function confidence(r:Roll,now=Date.now()){
  if(!r.cg)return "empty"
  if(r.external)return "external"
  if(now-r.verified>=7*86400000)return "stale"
  return r.estimated?"estimated":"verified"
}
export function capacity(m:Model,stock:Amounts,reserve:number){
  if(m.n===18&&!m.f["25"])return 0
  return Math.min(...Object.entries(m.f).map(([id,n])=>Math.floor((stock[id]??0)*100/(n*(100+reserve)))))
}
export function recordRoll(state:State,roll:Roll):State{
  if(!state.stock?.enabled)throw Error("Inactive inventory")
  const next=rollSchema.parse(roll)
  const old=state.stock.rolls.find(r=>r.id===next.id)
  if(old&&old.color!==next.color)throw Error("Invalid color")
  const delta=next.cg-(old?.cg??0)
  const en=language==="en"
  const action=!old?(en?"Spool added":"Alta de rollo"):next.external?(en?"External use":"En uso externo"):
    !next.cg?(en?"Depleted":"Agotado"):(en?"Weight check":"Ajuste por pesaje")
  const movement:Movement={id:crypto.randomUUID(),date:new Date().toISOString(),title:action+" · "+rollName(roll.id),
    changes:{[roll.color]:delta},spoolChanges:{[roll.id]:delta}}
  const rolls=old?state.stock.rolls.map(r=>r.id===next.id?next:r):[next,...state.stock.rolls]
  return {...state,stock:{enabled:true,rolls},movements:[movement,...state.movements].slice(0,500)}
}

// Use a single sufficient spool when possible. Otherwise split across the largest remaining rolls.
export function allocate(rolls:Roll[],amounts:Amounts,first:Record<string,string>={}){
  const changes:Amounts={}
  let warning=false
  const shortages:Amounts={}
  for(const [color,cg] of Object.entries(amounts)){
    if(!Number.isSafeInteger(cg)||cg<=0)throw Error(language==="en"?"Invalid consumption":"Consumo inválido")
    let left=cg
    const candidates=rolls.filter(r=>r.color===color&&r.cg&&!r.external)
    while(left&&candidates.length){
      const preferred=candidates.find(r=>r.id===first[color])
      const sufficient=candidates.filter(r=>r.cg>=left).sort((a,b)=>a.cg-b.cg)
      const roll=preferred??sufficient[0]??candidates.sort((a,b)=>b.cg-a.cg)[0]
      const used=Math.min(roll.cg,left)
      changes[roll.id]=-used
      left-=used
      warning ||= confidence(roll)!=="verified"
      candidates.splice(candidates.indexOf(roll),1)
    }
    if(left)shortages[color]=left
  }
  return {changes,warning,shortages}
}
