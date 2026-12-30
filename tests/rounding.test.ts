import test from "node:test"
import assert from "node:assert/strict"
import { initialState, registerProduction, validateState, type Model, type State } from "../src/lib/domain.ts"
import { roundingOptions } from "../src/lib/rounding.ts"
import { quote, defaultPricing } from "../src/lib/pricing.ts"
import { prepareDelivery, roundingTotal, totals } from "../src/lib/delivery.ts"

const model:Model={n:4,name:"Charmander",url:"",tier:"Free",cg:10000,f:{"1":10000}}
const state:State={...initialState,order:{4:3},owned:{1:true},costs:{1:{paid:1380,grams:1000}},
  adjustments:{4:{MXN:{limit:20,cents:15000}}}}
test("Offer positive multiples of five within the chosen distance of the original suggestion",()=>{
  assert.deepEqual(roundingOptions(15722,5),[15500,16000])
  for(const n of [120,130,140,150])assert.ok(roundingOptions(13800,20).includes(n*100))
  assert.ok(roundingOptions(18000,20).includes(20000))
  assert.ok(!roundingOptions(1000,50).includes(50000))
  assert.deepEqual(roundingOptions(0,50),[])
  assert.ok(roundingOptions(1000,50).every(v=>v>0&&v%500===0&&v!==1000&&Math.abs(v-1000)<=5000))
})
test("A saved adjustment is currency-specific and cannot override a missing or changed out-of-range quote",()=>{
  const restored=validateState(state,new Set(["4"]),new Set(["1"]))
  assert.equal(quote(model,restored).price,138)
  assert.equal(quote(model,restored).adjustedCents,15000)
  assert.equal(quote(model,{...state,pricing:{...defaultPricing,currency:"USD"}}).adjustedCents,undefined)
  assert.equal(quote(model,{...state,costs:{}}).adjustedCents,undefined)
  assert.equal(quote(model,{...state,costs:{1:{paid:1000,grams:1000}}}).adjustedCents,undefined)
  assert.equal(quote(model,{...state,adjustments:{4:{MXN:{limit:50,cents:50000}}}}).adjustedCents,undefined)
  assert.throws(()=>validateState({...state,adjustments:{4:{MXN:{limit:20,cents:14111}}}},new Set(["4"]),new Set(["1"])))
})
test("Deliveries retain the original suggestion, adjusted unit price and signed rounding by quantity",()=>{
  const saved=registerProduction(state,[model])
  const rows=validateState(saved,new Set(["4"]),new Set(["1"])).movements[0].delivery!.rows
  assert.equal(rows[0].suggested,13800)
  assert.equal(totals(rows).price,45000)
  assert.equal(roundingTotal(rows),3600)
  const down=prepareDelivery([model],state.order,{...state,adjustments:{4:{MXN:{limit:20,cents:12000}}}}).delivery!
  assert.equal(roundingTotal(down.rows),-5400)
  assert.equal(totals(down.rows).price,36000)
  assert.equal(totals(rows).price,45000)
})
