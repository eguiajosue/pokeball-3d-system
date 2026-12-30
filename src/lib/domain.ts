import {allocate,balances,readStock,type Stock,type Amounts,type Plan} from "./stock.ts"
import { readAdjustments, type Adjustments } from "./rounding.ts"
import { deliverySchema, recipesSchema, prepareDelivery, type Delivery } from "./delivery.ts"
import { tr } from "./i18n.ts"
import { readCosts, pricingSchema, type Pricing, type Purchase } from "./pricing.ts"
import { readWorkshop, type Workshop } from "./workshop.ts"
import type { Replacement } from "./substitutions.ts"
export type Model = {n:number;name:string;url:string;cg:number;f:Record<string,number>;tier:"Free"|"Round"|"Welcome";maker?:string;substitutions?:Replacement[]}
export type Color = {id:number; name:string;es:string;series:string;code:string;hex:string;url:string;kind?:string;bb?:string;search:string}
export type Order = Record<string,number>
export const MAX_CG=1e10
export const normalize=(s:string)=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/♀/g,"f").replace(/♂/g,"m").replace(/[^a-z0-9]/g,"")
export const dexNo=(n:number)=>"#"+String(n).padStart(3,"0")
export const format=(n:number,digits=2)=>new Intl.NumberFormat(tr("es-MX"),{maximumFractionDigits:digits}).format(n)
export const grams=(cg:number)=>format(cg/100)+" g"
export type Owned=Record<string,boolean>
export type Movement={id:string;date:string;title:string;changes:Record<string,number>;pieces?:number;spoolChanges?:Amounts;delivery?:Delivery;recipes?:Pick<Delivery["rows"][number],"n"|"qty"|"f">[]}
export type State={version:2;stock?:Stock;adjustments?:Adjustments;pricing?:Pricing;costs?:Record<string,Purchase>;workshop?:Workshop;enabledPairs?:string[];owned:Owned;order:Order;reserve:number;movements:Movement[];pidgeotBlackCg?:number}
export const initialState:State={version:2,owned:{},order:{},reserve:10,movements:[]}
export const missingFor=(m:Model,owned:Owned)=>Object.keys(m.n===18?{...m.f,"25":0}:m.f).filter(id=>!owned[id])
export const tierLabel=(t:Model["tier"])=>t==="Free"?tr("Gratis"):t==="Welcome"?tr("Suscripción"):tr("De pago")
export function calculate(models:Model[],order:Order,reserve:number,owned:Owned,stock?:Amounts){
 const demand:Record<string,number>={}
 let pieces=0
 for(const model of models){
  const qty=order[model.n]||0
  if(!qty)continue
  pieces+=qty
  for(const [id,cg] of Object.entries(model.f)) demand[id]=(demand[id]||0)+qty*cg
 }
 const incomplete=!!order[18]&&!models.find(m=>m.n===18)?.f["25"]
 if(incomplete)demand[25]??=0
 const rows=Object.entries(demand).map(([id,base])=>{
  const required=Math.ceil(base*(100+reserve)/100)
  const available=stock?.[id]??0
  const shortage=Math.max(0,required-available)
  return {id,base,required,available,shortage,grossRolls:Math.ceil(shortage/100000),
    have:stock?shortage===0&&available>0:!!owned[id]}
 }).sort((a,b)=>b.required-a.required)
 const sum=(key:"base"|"required"|"grossRolls")=>rows.reduce((a,r)=>a+r[key],0)
 return {pieces,rows,base:sum("base"),required:sum("required"),grossRolls:sum("grossRolls"),missing:rows.filter(r=>!r.have).length,incomplete}
}
export function registerProduction(state:State,models:Model[],rate?:number,plan?:Plan):State{
 const calc=calculate(models,state.order,state.reserve,state.owned,balances(state.stock))
 if(!calc.pieces||(!state.stock?.enabled&&calc.missing)||calc.incomplete)throw Error(tr("Revisa los colores y gramajes del lote."))
 const {delivery}=prepareDelivery(models,state.order,state,rate)
 const recipes=delivery?undefined:models.filter(m=>state.order[m.n]).map(m=>({n:m.n,qty:state.order[m.n],f:m.f}))
 let stock=state.stock
 let spoolChanges:Amounts|undefined
 const changes:Amounts={}
 for(const r of calc.rows)changes[r.id]=stock?.enabled?-(plan?.amounts[r.id]??r.base):-r.required
 if(stock?.enabled){
   const amounts=Object.fromEntries(calc.rows.map(r=>[r.id,-changes[r.id]]))
   const allocation=allocate(stock.rolls,amounts,plan?.first)
   if(Object.keys(allocation.shortages).length||(allocation.warning&&!plan?.confirmed))
     throw Error(tr("Revisa los colores y gramajes del lote."))
   spoolChanges=allocation.changes
   stock={...stock,rolls:stock.rolls.map(r=>allocation.changes[r.id]?{...r,cg:r.cg+allocation.changes[r.id],estimated:true}:r)}
 }
 const record={delivery,recipes,spoolChanges,id:crypto.randomUUID(),date:new Date().toISOString(),title:models.filter(m=>state.order[m.n]).map(m=>m.name+" × "+state.order[m.n]).join(", "),pieces:calc.pieces,changes}
 return {...state,stock,order:{},movements:[record,...state.movements].slice(0,500)}
}
export function validateState(raw:unknown,modelIds:Set<string>,colorIds:Set<string>):State{
 if(!raw||typeof raw!=="object")throw Error(tr("Formato de respaldo inválido"))
 const input=raw as Record<string,unknown>
 const s=raw as State
 if(![1,2].includes(s.version)||!s.order||!Array.isArray(s.movements)||!Number.isInteger(s.reserve)||s.reserve<0||s.reserve>100)throw Error(tr("Respaldo incompatible"))
 const old=input.version===1
 const inv=old?input.inventory:input.owned
 if(!inv||typeof inv!=="object"||Array.isArray(inv)||typeof s.order!=="object"||Array.isArray(s.order))throw Error(tr("Respaldo inválido"))
 const owned:Owned={}
 for(const [id,v] of Object.entries(inv)){
  if(!colorIds.has(id)||(old?(!Number.isSafeInteger(v?.cg)||v.cg<0):typeof v!=="boolean"))throw Error(tr("Inventario inválido"))
  owned[id]=old?v.cg>0:v
 }
 if(s.pidgeotBlackCg!==undefined&&(!Number.isSafeInteger(s.pidgeotBlackCg)||s.pidgeotBlackCg<=0||s.pidgeotBlackCg>MAX_CG))throw Error(tr("Peso de Pidgeot inválido"))
 for(const [id,v] of Object.entries(s.order))if(!modelIds.has(id)||!Number.isInteger(v)||v<1||v>9999)throw Error(tr("Cantidad inválida"))
 if(s.movements.length>500)throw Error(tr("Historial inválido"))
 for(const m of s.movements)if(!m||typeof m.id!=="string"||typeof m.title!=="string"||!Number.isFinite(Date.parse(m.date))||!m.changes||typeof m.changes!=="object"||Array.isArray(m.changes)||Object.entries(m.changes).some(([id,v])=>!colorIds.has(id)||!Number.isSafeInteger(v)||Math.abs(v)>MAX_CG))throw Error(tr("Movimiento inválido"))
 for(const m of s.movements){
   if(m.spoolChanges!==undefined&&(!m.spoolChanges||typeof m.spoolChanges!=="object"||Array.isArray(m.spoolChanges)||Object.entries(m.spoolChanges).some(([id,n])=>!/^[a-f0-9-]{36}$/i.test(id)||!Number.isSafeInteger(n)||Math.abs(n)>MAX_CG)))throw Error(tr("Historial inválido"))
   if(m.delivery===undefined && m.recipes===undefined)continue
   const rows=m.delivery!==undefined?deliverySchema.parse(m.delivery).rows:recipesSchema.parse(m.recipes)
   if(rows.some(r=>!modelIds.has(String(r.n))||!Object.keys(r.f).length||Object.keys(r.f).some(id=>!colorIds.has(id))) ||
      rows.reduce((sum,r)=>sum+r.qty,0)!==m.pieces)throw Error(tr("Historial inválido"))
 }
 if (s.enabledPairs !== undefined && (!Array.isArray(s.enabledPairs) ||
     s.enabledPairs.some(key => typeof key !== "string" || !/^\d+-\d+$/.test(key) ||
       !key.split("-").every(id => colorIds.has(id))))) throw Error(tr("Sustituciones inválidas"))
 const pricing=pricingSchema.optional().safeParse(input.pricing)
 if(!pricing.success)throw Error(tr("Configuración de precios inválida"))
 return {version:2,stock:readStock(input.stock,colorIds),adjustments:readAdjustments(input.adjustments,modelIds),pricing:pricing.data,costs:readCosts(input.costs,colorIds),workshop:readWorkshop(input.workshop,modelIds,colorIds),enabledPairs:s.enabledPairs,owned,order:s.order,reserve:s.reserve,movements:s.movements,pidgeotBlackCg:s.pidgeotBlackCg}
}
