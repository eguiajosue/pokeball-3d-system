export type Model = {n:number;name:string;url:string;cg:number;f:Record<string,number>;tier:"Free"|"Round"|"Welcome";maker?:string}
export type Color = {id:number; name:string;es:string;series:string;code:string;hex:string;url:string;mx?:string;bb?:string;search:string}
export type Stock = {cg:number;price:number;minimum:number}
export type Inventory = Record<string,Stock>
export type Order = Record<string,number>
export type Movement = {id:string;date:string;title:string;changes:Record<string,number>;pieces?:number}
export type State = {version:1;inventory:Inventory;order:Order;reserve:number;movements:Movement[];pidgeotBlackCg?:number}
export const defaultStock: Stock = {cg:0,price:0,minimum:100}
export const initialState:State = {version:1,inventory:{},order:{},reserve:10,movements:[]}
export const stockFor=(inv:Inventory,id:string)=>inv[id]??defaultStock
export const MAX_CG=1e10
export const normalize=(s:string)=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/♀/g,"f").replace(/♂/g,"m").replace(/[^a-z0-9]/g,"")
export const dexNo=(n:number)=>"#"+String(n).padStart(3,"0")
export const format=(n:number,digits=2)=>new Intl.NumberFormat("es-MX",{maximumFractionDigits:digits}).format(n)
export const grams=(cg:number)=>format(cg/100)+" g"
export const mxn=(n:number)=>new Intl.NumberFormat("es-MX",{style:"currency",currency:"MXN"}).format(n)
export const tierLabel=(t:Model["tier"])=>t==="Free"?"Gratis":t==="Welcome"?"Suscripción":"De pago"
export function calculate(models:Model[],order:Order,reserve:number,inventory:Inventory){
 const demand:Record<string,number>={}
 let pieces=0
 for(const model of models){
  const qty=order[model.n]||0
  if(!qty)continue
  pieces+=qty
  for(const [id,cg] of Object.entries(model.f))demand[id]=(demand[id]||0)+qty*cg
 }
 const rows=Object.entries(demand).map(([id,base])=>{
  // Round upward to the nearest 0.01 g only after aggregating every selected model.
  const required=Math.ceil(base*(100+reserve)/100)
  const stock=stockFor(inventory,id)
  const deficit=Math.max(0,required-stock.cg)
  return {id,base,required,available:stock.cg,deficit,rolls:Math.ceil(deficit/100000),grossRolls:Math.ceil(required/100000),cost:required/100000*stock.price,buyCost:Math.ceil(deficit/100000)*stock.price,price:stock.price}
 }).sort((a,b)=>b.required-a.required)
 const sum=(key:"base"|"required"|"deficit"|"rolls"|"grossRolls"|"cost"|"buyCost")=>rows.reduce((a,r)=>a+r[key],0)
 return {pieces,rows,base:sum("base"),required:sum("required"),deficit:sum("deficit"),rolls:sum("rolls"),grossRolls:sum("grossRolls"),cost:sum("cost"),buyCost:sum("buyCost"),unpriced:rows.filter(r=>r.price===0).length,missing:rows.filter(r=>r.deficit>0).length,incomplete:!!order["18"]&&!models.find(m=>m.n===18)?.f["25"]}
}
export function adjustStock(state:State,id:string,next:Stock,title:string):State{
 if(!Number.isSafeInteger(next.cg)||next.cg<0||next.cg>MAX_CG||!Number.isFinite(next.price)||next.price<0||!Number.isFinite(next.minimum)||next.minimum<0)throw Error("Valores de inventario no válidos")
 const delta=next.cg-stockFor(state.inventory,id).cg
 return {...state,inventory:{...state.inventory,[id]:next},movements:delta?[move(title,{[id]:delta}),...state.movements].slice(0,500):state.movements}
}
function move(title:string,changes:Record<string,number>,pieces?:number):Movement{return {id:crypto.randomUUID(),date:new Date().toISOString(),title,changes,pieces}}
export function registerProduction(state:State,models:Model[]):State{
 const calc=calculate(models,state.order,state.reserve,state.inventory)
 if(!calc.pieces||calc.deficit)throw Error("No hay material suficiente para registrar el lote.")
 if(calc.incomplete)throw Error("Confirma el peso de negro de Pidgeot antes de descontar material.")
 const inv={...state.inventory},changes:Record<string,number>={}
 for(const r of calc.rows){inv[r.id]={...stockFor(inv,r.id),cg:r.available-r.required};changes[r.id]=-r.required}
 return {...state,inventory:inv,order:{},movements:[move("Producción registrada",changes,calc.pieces),...state.movements].slice(0,500)}
}
export function validateState(raw:unknown,modelIds:Set<string>,colorIds:Set<string>):State{
 if(!raw||typeof raw!=="object")throw Error("Formato de respaldo inválido")
 const s=raw as State
 if(s.version!==1||!s.inventory||!s.order||!Array.isArray(s.movements)||!Number.isInteger(s.reserve)||s.reserve<0||s.reserve>100)throw Error("Respaldo incompatible")
 if(s.pidgeotBlackCg!==undefined&&(!Number.isSafeInteger(s.pidgeotBlackCg)||s.pidgeotBlackCg<=0||s.pidgeotBlackCg>MAX_CG))throw Error("Peso de Pidgeot inválido")
 if(typeof s.inventory!=="object"||Array.isArray(s.inventory)||typeof s.order!=="object"||Array.isArray(s.order))throw Error("Respaldo inválido")
 for(const [id,v] of Object.entries(s.inventory))if(!colorIds.has(id)||!v||!Number.isSafeInteger(v.cg)||v.cg<0||v.cg>MAX_CG||!Number.isFinite(v.price)||v.price<0||!Number.isFinite(v.minimum)||v.minimum<0)throw Error("Inventario inválido")
 for(const [id,v] of Object.entries(s.order))if(!modelIds.has(id)||!Number.isInteger(v)||v<1||v>9999)throw Error("Cantidad inválida")
 if(s.movements.length>500)throw Error("Historial inválido")
 for(const m of s.movements)if(!m||typeof m.id!=="string"||typeof m.title!=="string"||!Number.isFinite(Date.parse(m.date))||!m.changes||typeof m.changes!=="object"||Array.isArray(m.changes)||Object.entries(m.changes).some(([id,v])=>!colorIds.has(id)||!Number.isSafeInteger(v)||Math.abs(v)>MAX_CG))throw Error("Movimiento inválido")
 return s
}
