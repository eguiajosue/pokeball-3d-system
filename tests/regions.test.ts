import test from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {hasRecipe,inRegion,matchesEntry,regionalFamilies} from "../src/lib/regions.ts"
import source from "../src/data/catalog.json" with {type:"json"}
import johto from "../src/data/johto.json" with {type:"json"}
import types from "../src/data/types.json" with {type:"json"}

test("Johto #152–176 has photos for verified recipes and illustrations for pending entries",()=>{
  assert.deepEqual(johto.map(m=>m.n),Array.from({length:25},(_,i)=>152+i))
  for(const m of johto){
    assert.ok(inRegion(m.n,"Johto")&&!inRegion(m.n,"Kanto"))
    assert.ok(types[m.n].length)
    const recipe=source.models[m.n]
    if(recipe){
      assert.equal(recipe.name,m.name)
      assert.equal(recipe.cg,Object.values(recipe.f).reduce((a,b)=>a+b,0))
      assert.ok(Object.keys(recipe.f).every(id=>id in source.colors))
      assert.equal(readFileSync(`src/data/johto/${m.n}.webp`).toString("ascii",8,12),"WEBP")
      continue
    }
    assert.equal(readFileSync(`src/data/johto/${m.n}.png`).toString("hex",0,8),"89504e470d0a1a0a")
    assert.equal(hasRecipe(m),false)
  }
  assert.equal(Object.values(source.models).filter(hasRecipe).length,163)
})
test("region, name, number and evolution filters compose",()=>{
  assert.ok(matchesEntry(johto[0],"Johto"," #152 ",null))
  assert.ok(matchesEntry(johto[24],"all","togetic",[175,176]))
  assert.ok(!matchesEntry(johto[24],"Kanto","176",null))
  assert.ok(!matchesEntry(johto[0],"Johto","",[175,176]))
  const groups=regionalFamilies(source.families)
  assert.deepEqual(groups.find(g=>g.includes(25)),[172,25,26])
  assert.deepEqual(groups.find(g=>g.includes(169)),[41,42,169])
  assert.deepEqual(groups.flat().sort((a,b)=>a-b),Array.from({length:176},(_,i)=>i+1))
})
