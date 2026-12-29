import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import {calculate,initialState,missingFor,registerProduction,validateState,type Model} from "../src/lib/domain.ts"
const data=JSON.parse(fs.readFileSync(new URL("../src/data/catalog.json",import.meta.url),"utf8"))
const models=Object.values(data.models) as Model[]
test("Kanto: 151 modelos, 47 colores, 14 gratuitos, sumas y rollos originales",()=>{
 assert.equal(models.length,151);assert.equal(Object.keys(data.colors).length,47)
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
 const u=new URL(c.url);assert.equal(u.hostname,"us.store.bambulab.com");assert.ok(u.searchParams.get("id"));assert.equal(u.searchParams.get("skr"),"yes")
 assert.equal(new URL(c.bb||c.search).hostname,"www.bestbuy.com");assert.ok(!c.mx)
 }
})

import { planColors, similarPairs } from "../src/lib/substitutions.ts"

const pairs = similarPairs(data.colors)
test("Yellow y Sunflower Yellow se sustituyen en ambos sentidos por elección", () => {
  const pair = pairs.find(p => p.key === "29-30")!
  assert.ok(Math.abs(pair.difference - 4.49) < .01)
  const enabled = [pair.key]
  for (const [have, absent] of [["29","30"],["30","29"]]) {
    const owned = { [have]: true }
    const planned = planColors(models, pairs, owned, enabled)
    const order = { 4: 2, 14: 1 }
    const calc = calculate(planned, order, 10, owned)
    assert.equal(calc.rows.find(r => r.id === have)?.base, 209 * 2 + 5452)
    assert.equal(calc.rows.find(r => r.id === have)?.required, 6457)
    assert.ok(!calc.rows.some(r => r.id === absent))
    const all = Object.fromEntries(calc.rows.map(r => [r.id, true]))
    const record = registerProduction({...initialState, owned: all, order}, planned).movements[0]
    assert.equal(record.changes[have], -6457)
    assert.ok(!(absent in record.changes))
  }
  assert.equal(planColors(models,pairs,{29:true},[]),models)
  assert.equal(planColors(models,pairs,{},enabled),models)
  assert.equal(planColors(models,pairs,{29:true,30:true},enabled),models)
  assert.equal(data.models[4].f[30],209)
})
test("Se mantienen acabados, tonos de contraste y preferencias del respaldo", () => {
  assert.ok(pairs.every(p=>data.colors[p.a].series===data.colors[p.b].series))
  assert.ok(!pairs.some(p=>p.key==="1-28" || p.key==="28-52"))
  const enabledPairs = pairs.map(p=>p.key)
  const planned = planColors(models,pairs,{21:true,23:true},enabledPairs)
  assert.deepEqual(planned[30].f,models[30].f)
  assert.deepEqual(planned[50].f,models[50].f)
  const restored = validateState({...initialState,enabledPairs},new Set(Object.keys(data.models)),new Set(Object.keys(data.colors)))
  assert.deepEqual(restored.enabledPairs,enabledPairs)
})
