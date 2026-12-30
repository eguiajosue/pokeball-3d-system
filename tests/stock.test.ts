import test from "node:test"
import assert from "node:assert/strict"
import {allocate,balances,capacity,confidence,recordRoll,type Roll} from "../src/lib/stock.ts"
import {calculate,initialState,registerProduction,validateState,type Model,type State} from "../src/lib/domain.ts"
import {requestLines} from "../src/lib/colorRequest.ts"

const now=Date.now()
function spool(cg:number,props:Partial<Roll>={}):Roll{
  return {id:crypto.randomUUID(),color:"25",cg,capacity:100000,tare:25000,verified:now,estimated:false,external:false,...props}
}
const m:Model={name:"Pikachu",n:25,tier:"Free",url:"",f:{25:1200},cg:1200}
const small=spool(15000),large=spool(100000),external=spool(50000,{external:true})
const state:State={...initialState,order:{25:20},owned:{1:true},stock:{enabled:true,rolls:[small,large,external]}}
const restore=(raw:unknown)=>validateState(JSON.parse(JSON.stringify(raw)),new Set(["25"]),new Set(["1","25"]))

test("Beta preserves manual stock, excludes external spools and does not invent legacy weights",()=>{
  assert.deepEqual(balances(state.stock),{25:115000})
  assert.equal(balances({...state.stock!,enabled:false}),undefined)
  assert.deepEqual(restore(state).owned,{1:true})
  assert.equal(restore(initialState).stock,undefined)
  assert.equal(capacity(m,{25:26400},10),20)
  assert.equal(capacity(m,{25:26399},10),19)
})
test("Reconciliation records only the weight difference and survives backup",()=>{
  const next=recordRoll(state,{...large,cg:73500})
  assert.equal(next.movements[0].changes[25],-26500)
  assert.equal(next.movements[0].pieces,undefined)
  assert.equal(restore(next).stock!.rolls[1].cg,73500)
  assert.throws(()=>recordRoll(state,{...small,cg:-1}))
  assert.throws(()=>restore({...state,stock:{enabled:true,rolls:[small,small]}}))
  assert.throws(()=>restore({...state,stock:{enabled:true,rolls:[spool(100001)]}}))
})
test("Allocation prefers a sufficient remnant, accepts a chosen first spool and never overdraws",()=>{
  const rolls=state.stock!.rolls
  assert.deepEqual(allocate(rolls,{25:12000}).changes,{[small.id]:-12000})
  assert.deepEqual(allocate(rolls,{25:24000},{25:small.id}).changes,{[small.id]:-15000,[large.id]:-9000})
  assert.equal(allocate(rolls,{25:130000}).shortages[25],15000)
  assert.throws(()=>registerProduction({...state,order:{25:100}},[m]))
  assert.equal(large.cg,100000)
})
test("Production deducts the recipe once, releases unused reserve and requires confirmation on estimates",()=>{
  const next=registerProduction(state,[m])
  assert.equal(next.stock!.rolls[1].cg,76000)
  assert.equal(next.stock!.rolls[2].cg,50000)
  assert.equal(next.movements[0].changes[25],-24000)
  assert.deepEqual(restore(next).movements[0].spoolChanges,{[large.id]:-24000})
  assert.deepEqual(next.order,{})
  assert.throws(()=>registerProduction(next,[m]))
  const again={...next,order:state.order}
  assert.throws(()=>registerProduction(again,[m]))
  const actual=registerProduction(again,[m],undefined,{amounts:{25:24400},first:{},confirmed:true})
  assert.equal(actual.stock!.rolls[1].cg,51600)
  assert.equal(confidence(small,now+7*86400000),"stale")
})
test("Purchase requests subtract available grams after summing the batch with reserve",()=>{
  const order={25:100}
  const stock=balances(state.stock)
  const line=requestLines([m],order,10,state.owned,{},stock)[0]
  assert.equal(line.required,132000)
  assert.equal(line.shortage,17000)
  assert.equal(line.rolls,"1")
  assert.ok(line.selected)
  assert.equal(calculate([m],state.order,10,state.owned,stock).grossRolls,0)
  assert.equal(requestLines([m],state.order,10,state.owned,{},stock)[0].selected,false)
})
