import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import {calculate,initialState,adjustStock,registerProduction,validateState,type Model} from "../src/lib/domain.ts"
const data=JSON.parse(fs.readFileSync(new URL("../src/data/catalog.json",import.meta.url),"utf8"))
const models=Object.values(data.models) as Model[]
test("Kanto: 151 modelos, 47 colores, 14 gratuitos, sumas y rollos originales",()=>{
 assert.equal(models.length,151);assert.equal(Object.keys(data.colors).length,47)
 assert.equal(models.filter(m=>m.tier==="Free").length,14)
 const order=Object.fromEntries(models.map(m=>[m.n,1]))
 const base=calculate(models,order,0,{})
 assert.equal(base.base,1554064);assert.equal(base.rows.length,47);assert.equal(base.rolls,52)
 const reserve=calculate(models,order,10,{})
 assert.equal(reserve.rolls,54);assert.equal(reserve.incomplete,true)
})
test("3 Bulbasaur y 2 Pikachu: agregación y existencias por código",()=>{
 const order={1:3,25:2}
 const calc=calculate(models,order,10,{})
 const expected=3*data.models["1"].cg+2*data.models["25"].cg
 assert.equal(calc.pieces,5);assert.equal(calc.base,expected)
 const stock=Object.fromEntries(calc.rows.map(r=>[r.id,{cg:r.required,price:300,minimum:100}]))
 const full=calculate(models,order,10,stock);assert.equal(full.rolls,0);assert.equal(full.deficit,0)
 const produced=registerProduction({...initialState,order,inventory:stock},models)
 assert.equal(Object.keys(produced.order).length,0);assert.equal(produced.movements[0].pieces,5)
 assert.ok(Object.values(produced.inventory).every(s=>s.cg===0))
 assert.throws(()=>registerProduction({...initialState,order},models))
})
test("entrada de 1kg, faltantes y respaldo validado",()=>{
 const id="25";const state=adjustStock(initialState,id,{cg:100000,price:300,minimum:100},"Entrada")
 assert.equal(state.inventory[id].cg,100000);assert.equal(state.movements[0].changes[id],100000)
 assert.equal(validateState(JSON.parse(JSON.stringify(state)),new Set(models.map(m=>String(m.n))),new Set(Object.keys(data.colors))).inventory[id].price,300)
 assert.throws(()=>adjustStock(state,id,{cg:-1,price:300,minimum:100},"Salida"))
})
test("Pidgeot requiere peso personalizado para registrar producción",()=>{
 const raw=calculate(models,{18:2},0,{})
 assert.equal(raw.incomplete,true)
 const corrected=models.map(m=>m.n===18?{...m,cg:m.cg+200,f:{...m.f,"25":200}}:m)
 const c=calculate(corrected,{18:2},0,{})
 assert.equal(c.incomplete,false);assert.equal(c.base,raw.base+400)
})
