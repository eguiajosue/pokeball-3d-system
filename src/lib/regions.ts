import type {Model} from "./domain.ts"
import {normalize,dexNo} from "./domain.ts"

export type Entry=Model|Pick<Model,"n"|"name">
export const regions=["all","Kanto","Johto","Hoenn"] as const
export type Region=typeof regions[number]
const ranges={Kanto:[1,151],Johto:[152,251],Hoenn:[252,386]}
export function inRegion(n:number,region:Region){
  return region==="all"||(n>=ranges[region][0]&&n<=ranges[region][1])
}
export function matchesEntry(m:Entry,region:Region,query:string,family:number[]|null){
  if(!inRegion(m.n,region)||family&&!family.includes(m.n))return false
  const term=normalize(query.trim())
  return normalize(m.name).includes(term)||String(m.n)===term||dexNo(m.n).includes(query.trim())
}

// National Pokédex order differs from the evolutionary order of baby Pokémon.
export function regionalFamilies(kanto:number[][]){
  const extended:Record<number,number[]>={25:[172,25,26],35:[173,35,36],39:[174,39,40],41:[41,42,169]}
  return [...kanto.map(group=>extended[group[0]]??group),
    [152,153,154],[155,156,157],[158,159,160],[161,162],[163,164],[165,166],[167,168],[170,171],[175,176],
    [252,253,254],[255,256,257],[258,259,260],[261,262],[263,264],[265,266,267,268,269],
    [270,271,272],[273,274,275],[276,277],[278,279],[280,281,282],[283,284],[285,286]]
}

export function hasRecipe(entry:Entry):entry is Model {
  return "f" in entry
}
