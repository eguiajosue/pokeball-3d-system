import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import {calculate,initialState,missingFor,registerProduction,validateState,type Model} from "../src/lib/domain.ts"
const data=JSON.parse(fs.readFileSync(new URL("../src/data/catalog.json",import.meta.url),"utf8"))
const models=Object.values(data.models) as Model[]
test("Kanto: 151 modelos, 47 colores, 14 gratuitos, sumas y rollos originales",()=>{
 const models=(Object.values(data.models) as Model[]).filter(m=>m.n<=151)
 assert.equal(models.length,151);assert.equal(Object.keys(data.colors).length,49)
 assert.equal(models.filter(m=>m.tier==="Free").length,14)
 const order=Object.fromEntries(models.map(m=>[m.n,1]))
 const base=calculate(models,order,0,{})
 assert.equal(base.base,1554064);assert.equal(base.rows.length,47);assert.equal(base.grossRolls,52)
 const reserve=calculate(models,order,10,{})
 assert.equal(reserve.grossRolls,54);assert.equal(reserve.incomplete,true)
})
test("3 Bulbasaur y 2 Pikachu: agregación y existencias por código",()=>{
 const order={1:3,25:2}
 const calc=calculate(models,order,10,{})
 const expected=3*data.models["1"].cg+2*data.models["25"].cg
 assert.equal(calc.pieces,5);assert.equal(calc.base,expected)
 const owned=Object.fromEntries(calc.rows.map(r=>[r.id,true]))
 assert.equal(calculate(models,order,10,owned).missing,0)
 assert.deepEqual(registerProduction({...initialState,order,owned},models).owned,owned)
 assert.throws(()=>registerProduction({...initialState,order},models))
})
test("Pidgeot requiere peso personalizado para registrar producción",()=>{
 const raw=calculate(models,{18:2},0,{})
 assert.equal(raw.incomplete,true)
 const corrected=models.map(m=>m.n===18?{...m,cg:m.cg+200,f:{...m.f,"25":200}}:m)
 const c=calculate(corrected,{18:2},0,{})
 assert.equal(c.incomplete,false);assert.equal(c.base,raw.base+400)
})
test("Booleanos, migración y compatibilidad",()=>{
 const ids=Object.keys(models[0].f)
 const state=validateState({...initialState,version:1,inventory:Object.fromEntries(ids.map(id=>[id,{cg:1}]))},new Set(Object.keys(data.models)),new Set(Object.keys(data.colors)))
 assert.equal(missingFor(models[0],state.owned).length,0)
 assert.equal(missingFor(models[0],{...state.owned,[ids[0]]:false}).length,1)
 assert.ok(!("inventory" in state))
 assert.ok(missingFor(models[17],{}).includes("25"))
})
test("USA",()=>{
 for(const c of Object.values(data.colors) as any[]){
 const u=new URL(c.url);assert.equal(u.hostname,"us.store.bambulab.com");if(["10604","11204"].includes(c.code)){
   assert.equal(u.pathname,c.series==="PLA Matte"?"/products/pla-matte":"/products/pla-basic-filament")
 }else{
   assert.ok(u.searchParams.get("id"));assert.equal(u.searchParams.get("skr"),"yes")
 }
 assert.equal(new URL(c.bb||c.search).hostname,"www.bestbuy.com");assert.ok(!c.mx)
 }
})

test("Restaurar preferencias antiguas conserva el historial y exige el color original",()=>{
 const movement={id:"previous",date:new Date().toISOString(),title:"Charmander",changes:{"29":-209}}
 const backup={...initialState,order:{"4":1},owned:{"29":true},enabledPairs:["29-30"],movements:[movement]}
 const restored=validateState(backup,new Set(Object.keys(data.models)),new Set(Object.keys(data.colors)))
 assert.equal("enabledPairs" in restored,false)
 assert.deepEqual(restored.movements,[movement])
 const {rows}=calculate(models,restored.order,restored.reserve,restored.owned)
 assert.equal(rows.find(row=>row.id==="30")?.base,209)
 assert.equal(rows.find(row=>row.id==="30")?.have,false)
 assert.equal(rows.some(row=>row.id==="29"),false)
})

for(const [region,start,end,count,total] of [["Johto",152,176,12,115258],["Hoenn",252,286,7,72687]] as const)
test(`${region}: lote de ${count} recetas sin reserva y recuperación de historial`,()=>{
 const batch=models.filter(m=>m.n>=start&&m.n<=end)
 const order=Object.fromEntries(batch.map(m=>[m.n,1]))
 assert.equal(batch.length,count)
 const calc=calculate(models,order,0,{})
 assert.equal(calc.base,total)
 const state=registerProduction({...initialState,order,owned:Object.fromEntries(calc.rows.map(r=>[r.id,true]))},models)
 const restored=validateState(state,new Set(Object.keys(data.models)),new Set(Object.keys(data.colors)))
 assert.equal(restored.movements[0].pieces,count)
})
