import {readFileSync} from "node:fs"
import catalog from "../src/data/catalog.json" with {type:"json"}
import test from "node:test"
import assert from "node:assert/strict"
import {initialState,registerProduction,validateState,type Model} from "../src/lib/domain.ts"
import {prepareDelivery,totals} from "../src/lib/delivery.ts"
import {defaultPricing} from "../src/lib/pricing.ts"

const model:Model={n:4,name:"Charmander",url:"",tier:"Free",cg:5000,f:{54:5000}}
const state={...initialState,owned:{54:true},order:{4:2},costs:{54:{paid:300,grams:1000}},pricing:{...defaultPricing,profit:25}}
test("Delivery uses unit cents, actual selected filament and configured profit method",()=>{
  const {delivery}=prepareDelivery([model],state.order,state)
  assert.deepEqual(totals(delivery!.rows),{price:4000,cost:3000,pieces:2,cg:10000})
  const marked=prepareDelivery([model],state.order,{...state,pricing:{...state.pricing,method:"markup"}})
  assert.equal(marked.delivery!.rows[0].price,1875)
  assert.equal(state.order[4],2)
})
test("Cannot issue incomplete or empty deliveries",()=>{
  assert.deepEqual(prepareDelivery([model],state.order,initialState).missing,["54"])
  assert.equal(prepareDelivery([model],state.order,initialState).delivery,undefined)
  assert.equal(prepareDelivery([model],{},state).delivery,undefined)
  assert.equal(prepareDelivery([model],state.order,{...state,pricing:{...state.pricing,currency:"USD"},costs:{54:{paid:100,currency:"MXN",grams:1000}}}).delivery,undefined)
  assert.equal(prepareDelivery([{...model,n:18}],{18:1},state).delivery,undefined)
})
test("Production stores original priced lines or recipes for unpriced batches, including in backups",()=>{
  const saved=registerProduction(state,[model])
  const restored=validateState(saved,new Set(["4"]),new Set(["54"]))
  assert.equal(restored.movements[0].delivery!.rows[0].price,2000)
  const unpriced=registerProduction({...state,costs:{}},[model])
  assert.deepEqual(unpriced.movements[0].recipes,[{n:4,qty:2,f:{54:5000}}])
  assert.throws(()=>validateState(saved,new Set(["4"]),new Set(["1"])))
})

test("Every printable design has a local PNG for the delivery note",()=>{
  for(const n of Object.keys(catalog.models)){
    const bytes=readFileSync(new URL(`../public/sprites/${n}.png`,import.meta.url))
    assert.equal(bytes.subarray(0,8).toString("hex"),"89504e470d0a1a0a",n)
    assert.ok(bytes.readUInt32BE(16)>0&&bytes.readUInt32BE(20)>0,n)
  }
})
