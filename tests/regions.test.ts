import test from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {hasRecipe,inRegion,matchesEntry,regionalFamilies} from "../src/lib/regions.ts"
import source from "../src/data/catalog.json" with {type:"json"}
import hoenn from "../src/data/hoenn.json" with {type:"json"}
import johto from "../src/data/johto.json" with {type:"json"}
import types from "../src/data/types.json" with {type:"json"}

for(const [region,entries,start,size] of [["Johto",johto,152,25],["Hoenn",hoenn,252,35]] as const)
test(`${region} has photos for verified recipes and illustrations for pending entries`,()=>{
  assert.deepEqual(entries.map(m=>m.n),Array.from({length:size},(_,i)=>start+i))
  for(const m of entries){
    assert.ok(inRegion(m.n,region)&&!inRegion(m.n,"Kanto"))
    assert.ok(types[m.n].length)
    const recipe=source.models[m.n]
    if(recipe){
      assert.equal(recipe.name,m.name)
      assert.equal(recipe.cg,Object.values(recipe.f).reduce((a,b)=>a+b,0))
      assert.ok(Object.keys(recipe.f).every(id=>id in source.colors))
      assert.equal(readFileSync(`src/data/${region.toLowerCase()}/${m.n}.webp`).toString("ascii",8,12),"WEBP")
      continue
    }
    assert.equal(readFileSync(`src/data/${region.toLowerCase()}/${m.n}.png`).toString("hex",0,8),"89504e470d0a1a0a")
    assert.equal(hasRecipe(m),false)
  }
  assert.equal(Object.values(source.models).filter(hasRecipe).length,170)
})
test("region, name, number and evolution filters compose",()=>{
  assert.ok(matchesEntry(johto[0],"Johto"," #152 ",null))
  assert.ok(matchesEntry(johto[24],"all","togetic",[175,176]))
  assert.ok(!matchesEntry(johto[24],"Kanto","176",null))
  assert.ok(!matchesEntry(johto[0],"Johto","",[175,176]))
  assert.ok(matchesEntry(hoenn[0],"Hoenn","Treecko",[252,253,254]))
  assert.ok(!matchesEntry(hoenn[0],"Johto","",null))
  const groups=regionalFamilies(source.families)
  assert.deepEqual(groups.find(g=>g.includes(25)),[172,25,26])
  assert.deepEqual(groups.find(g=>g.includes(169)),[41,42,169])
  assert.deepEqual(groups.flat().sort((a,b)=>a-b),[...Array.from({length:176},(_,i)=>i+1),...hoenn.map(m=>m.n)])
})
