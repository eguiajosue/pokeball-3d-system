import test from "node:test"
import assert from "node:assert/strict"
import { requestLines, validRolls } from "../src/lib/colorRequest.ts"
import type { Model } from "../src/lib/domain.ts"

const first:Model={n:4,name:"Charmander",url:"",cg:40000,f:{1:30000,2:10000},tier:"Free"}
const second:Model={...first,n:25,name:"Pikachu",f:{1:30000,3:10000}}
test("Request combines demand before applying reserve and rounding up to whole spools",()=>{
  const order={4:2,25:2}
  const rows=requestLines([first,second],order,10,{2:true},{})
  assert.equal(rows.length,3)
  assert.equal(rows[0].required,132000)
  assert.equal(rows[0].rolls,"2")
  assert.deepEqual(rows[0].usedBy,[{name:"Charmander",qty:2},{name:"Pikachu",qty:2}])
  assert.equal(rows.find(r=>r.id==="2")!.selected,false)
  assert.equal(rows.find(r=>r.id==="3")!.selected,true)
})
test("Manual selections include depleted colors without updating stock or the production order",()=>{
  const owned={1:true}
  const order={4:1}
  const rows=requestLines([first,second],order,0,owned,{1:{selected:true,rolls:"3"},2:{selected:false}})
  assert.deepEqual(rows.filter(r=>r.selected).map(r=>[r.id,r.rolls]),[["1","3"]])
  assert.deepEqual(owned,{1:true})
  assert.deepEqual(order,{4:1})
  for(const rolls of ["0","1.5","-1","","2e3"])assert.equal(validRolls({...rows[0],rolls}),false)
})
test("Unknown black weight remains explicitly unconfirmed, even with another model using black",()=>{
  const rows=requestLines([{...first,n:18},{...second,f:{25:40000}}],{18:1,25:1},0,{},{})
  const black=rows.find(r=>r.id==="25")!
  assert.equal(black.partial,true)
  assert.equal(black.usedBy.length,2)
})
