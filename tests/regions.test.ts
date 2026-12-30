import test from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {matchesEntry} from "../src/lib/regions.ts"
import {species,places,inRegion,matchesGroup} from "../src/lib/taxonomy.ts"
import {dexNo,registerProduction,initialState,validateState,type Model} from "../src/lib/domain.ts"
import source from "../src/data/catalog.json" with {type:"json"}
import types from "../src/data/types.json" with {type:"json"}

const ids=Object.keys(species).map(Number)
const models=Object.values(source.models) as Model[]
test("All national numbers occur once, including provisional Browt, and locations overlap",()=>{
  assert.equal(ids.length,1140)
  const national=Array.from({length:1026},(_,i)=>i+1)
  assert.deepEqual(ids.filter(n=>species[n].kind==="species"),national)
  assert.deepEqual(source.families.flat().sort((a,b)=>a-b),national)
  assert.deepEqual(source.families.find(g=>g.includes(25)),[172,25,26])
  assert.equal(places.length,26)
  for(const place of places){
    assert.deepEqual(ids.filter(n=>matchesGroup(n,"species",place.name)),[...place.numbers].sort((a,b)=>a-b))
  }
  assert.ok(inRegion(25,"Kanto")&&matchesGroup(25,"species","Sinnoh"))
  assert.equal(dexNo(1026),"#1026*")
  assert.equal(dexNo(4001),"—")
})
test("Recipes match color codes, weights and photos",()=>{
  assert.equal(models.length,269)
  for(const m of models){
    assert.equal(m.name,species[m.n].name)
    assert.equal(m.cg,Object.values(m.f).reduce((a,b)=>a+b,0))
    assert.ok(Object.keys(m.f).every(id=>id in source.colors))
    assert.ok(types[m.n].length)
    if(m.n<=151)continue
    const path=species[m.n].photo?"public/designs":"src/data/"+species[m.n].region.toLowerCase()
    assert.equal(readFileSync(`${path}/${m.n}.webp`).toString("ascii",8,12),"WEBP")
  }
})
test("Distinct design IDs survive pricing and batch history without leaking into dex numbers",()=>{
  assert.equal(ids.filter(n=>species[n].kind==="mega").length,97)
  assert.equal(ids.filter(n=>species[n].kind==="variant").length,14)
  assert.equal(dexNo(2002),"#006")
  assert.ok(matchesEntry(source.models[2002],"Kanto","#006",null))
  assert.ok(!matchesEntry(source.models[2002],"Johto","Mega",null))
  const colors=Object.keys(source.colors)
  const state=registerProduction({...initialState,order:{6:1,2002:2,3001:1},
    costs:Object.fromEntries(colors.map(id=>[id,{paid:250,grams:1000}])),
    owned:Object.fromEntries(colors.map(id=>[id,true]))},models)
  const restored=validateState(state,new Set(Object.keys(source.models)),new Set(colors))
  assert.deepEqual(restored.movements[0].delivery?.rows.map(r=>r.n),[6,2002,3001])
})
