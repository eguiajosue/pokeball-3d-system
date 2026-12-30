import test from "node:test"
import assert from "node:assert/strict"
import source from "../src/data/catalog.json" with {type:"json"}
import {species} from "../src/lib/taxonomy.ts"
import {filterCatalog,filterRows,reconcile} from "../src/lib/catalogFilters.ts"
import type {Model} from "../src/lib/domain.ts"

const models=source.models as Record<number,Model>
const entries=Object.entries(species).map(([id,m])=>models[+id]??{n:+id,name:m.name})
const rows=filterRows(entries,source.families,source.colors,m=>m.n===25?0:1)
test("Region and location constrain descendants without trapping the region picker",()=>{
  const {counts,matches}=filterCatalog(rows,{region:"Kanto",kind:"species"},true,"")
  assert.equal(matches.length,151)
  assert.ok(counts.region.has("Johto"))
  assert.ok(counts.place.has("Sinnoh"))
  assert.ok(!counts.place.has("Pokémon Winds y Pokémon Waves"))
  const next=reconcile(rows,{region:"Johto",place:"Pokémon Winds y Pokémon Waves",kind:"species",type:"Fuego",family:"4"},true)
  assert.deepEqual(next,{region:"Johto",kind:"species",type:"Fuego"})
  const place=filterCatalog(rows,{region:"Kanto",place:"Sinnoh",kind:"species"},true,"")
  assert.ok(place.matches.every(m=>m.n<=151&&species[m.n].region==="Kanto"))
  assert.ok(place.matches.length<151&&place.matches.length>0)
})
test("Species color is distinct from printable materials; counts include dual types only once",()=>{
  const result=filterCatalog(rows,{region:"Kanto",type:"Fuego",kind:"species",body:"red"},false,"Charizard")
  assert.deepEqual(result.matches.map(m=>m.n),[6])
  assert.equal(result.counts.type.get("Volador"),1)
  assert.equal(result.counts.body.get("red"),1)
  assert.equal(result.counts.filament.size,Object.keys(models[6].f).length)
  const yellow=filterCatalog(rows,{body:"yellow",availability:"ready"},false,"")
  assert.deepEqual(yellow.matches.map(m=>m.n),[25])
  assert.ok(yellow.counts.filament.has("25"))
  assert.equal(yellow.counts.region.get("Winds / Waves"),1)
})
test("Locked models don't supply recipes and invalid filters clear when hidden",()=>{
  const all=filterCatalog(rows,{},true,"")
  assert.equal(all.counts.body.size,10)
  assert.equal(all.counts.type.size,18)
  assert.equal(all.counts.filament.size,49)
  assert.equal(all.matches.length,1140)
  assert.equal(filterCatalog(rows,{},false,"").matches.length,269)
  assert.deepEqual(reconcile(rows,{kind:"special"},false),{})
  assert.equal(filterCatalog(rows,{material:"PLA Matte"},true,"").matches.some(m=>!models[m.n]),false)
  assert.equal(filterCatalog(rows,{region:"Johto",kind:"species"},true,"").matches.length,100)
})

test("A mixed recipe only offers colors in the chosen finish",()=>{
  const {counts}=filterCatalog(rows,{material:"PLA Matte"},true,"")
  assert.ok(counts.filament.has("25"))
  assert.ok(!counts.filament.has("29"))
  assert.deepEqual(reconcile(rows,{material:"PLA Matte",filament:"29"},true),{material:"PLA Matte"})
  const basic=filterCatalog(rows,{filament:"29"},false,"")
  assert.deepEqual([...basic.counts.material.keys()],["PLA Basic"])
})

test("Generation filters by original species and resets incompatible regions",()=>{
  const expected=[151,100,135,107,156,72,88,96,120,1]
  const {counts}=filterCatalog(rows,{kind:"species"},true,"")
  assert.equal(counts.generation.size,10)
  expected.forEach((count,i)=>{
    const {matches}=filterCatalog(rows,{generation:String(i+1),kind:"species"},true,"")
    assert.equal(matches.length,count)
  })
  const first=filterCatalog(rows,{generation:"1"},true,"")
  assert.ok(first.matches.some(m=>species[m.n].kind==="mega"))
  assert.deepEqual([...first.counts.region.keys()],["Kanto"])
  assert.deepEqual(reconcile(rows,{generation:"2",region:"Kanto",type:"Agua"},true),{generation:"2",type:"Agua"})
  assert.equal(filterCatalog(rows,{generation:"10"},true,"").matches.length,3)
  assert.equal(filterCatalog(rows,{generation:"1"},false,"Pikachu").matches.some(m=>m.n===25),true)
})
