import test from "node:test"
import assert from "node:assert/strict"
import { initialState, validateState, type Model } from "../src/lib/domain.ts"
import { defaults } from "../src/lib/workshop.ts"
import { changeCurrency, defaultPricing, quote } from "../src/lib/pricing.ts"

const model:Model={n:1,name:"Test",cg:10000,f:{1:6000,2:4000},url:"",tier:"Free"}
const state={...initialState,costs:{1:{paid:500,grams:1000},2:{paid:250,grams:500}}}
test("A missing price differs from a free roll and inventory status",()=>{
  assert.deepEqual(quote(model,{...state,costs:{1:state.costs[1]}}).missing,["2"])
  assert.equal(quote(model,{...state,costs:{1:state.costs[1]}}).price,null)
  assert.equal(quote(model,state).price,50)
  assert.equal(quote(model,{...state,costs:{...state.costs,2:{paid:0,grams:500}}}).price,30)
  assert.equal(quote({...model,n:18},{...state,costs:{...state.costs,25:state.costs[1]}}).price,null)
})
test("Labor, power, machine, reserve, margin and markup per unit",()=>{
  const pricing={...defaultPricing,profit:20,machine:10,watts:200,electricity:5,labor:60,packaging:3,includeReserve:true}
  const workshop={...defaults,rate:50}
  const q=quote(model,{...state,pricing,workshop})
  assert.equal(q.hours,2)
  assert.equal(q.cost,90)
  assert.equal(q.price,112.5)
  assert.equal(quote(model,{...state,pricing:{...pricing,method:"markup"},workshop}).price,108)
  const plate={name:"a",parts:[],materials:{1:60},minutes:90,yield:2}
  const profiles={1:{source:"test",plates:[plate,plate]}}
  assert.equal(quote(model,{...state,pricing,workshop:{...workshop,profiles}}).hours,1.5)
})
test("Backups and currency conversion preserve weights and percentages",()=>{
  const restore=(s:unknown)=>validateState(s,new Set(["1"]),new Set(["1","2"]))
  const pricing={...defaultPricing,machine:100,profit:20}
  const usd=restore(changeCurrency({...state,pricing},20))
  assert.equal(usd.costs?.[2].paid,250)
  assert.equal(usd.costs?.[2].currency,"MXN")
  assert.equal(quote(model,usd,20).material,2.5)
  assert.equal(usd.costs?.[2].grams,500)
  assert.equal(usd.pricing?.machine,5)
  assert.equal(usd.pricing?.profit,20)
  assert.equal(quote(model,changeCurrency(usd,20)).material,50)
  assert.throws(()=>changeCurrency({...state,pricing}))
  assert.throws(()=>restore({...state,pricing:{...pricing,profit:100}}))
  assert.throws(()=>restore({...state,costs:{1:{paid:1,grams:0}}}))
  assert.equal(quote(model,restore(initialState)).price,null)
})
test("Printer purchase price is amortized only without a manual hourly rate",()=>{
  const pricing={...defaultPricing,purchasePrice:10000,usefulHours:2000}
  const workshop={...defaults,rate:50}
  assert.equal(quote(model,{...state,pricing,workshop}).machine,10)
  assert.equal(quote(model,{...state,pricing:{...pricing,machine:20},workshop}).machine,40)
})
test("Mixed purchases use the current rate and keep original prices in backups",()=>{
  const data={...state,costs:{1:{paid:25,grams:1000,currency:"USD"},2:{paid:250,grams:500,currency:"MXN"}}}
  const mixed=validateState(data,new Set(["1"]),new Set(["1","2"]))
  assert.deepEqual(mixed.costs,data.costs)
  assert.equal(quote(model,mixed,20).price,50)
  assert.equal(quote(model,mixed,18).price,47)
  assert.equal(quote(model,mixed).price,null)
  assert.equal(quote(model,mixed).needsRate,true)
  const switched=changeCurrency(mixed,20)
  assert.equal(quote(model,switched,20).price,2.5)
  assert.deepEqual(switched.costs,mixed.costs)
})
