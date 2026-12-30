import type {Model} from "./domain.ts"
import {normalize,dexNo} from "./domain.ts"

export type Entry=Model|Pick<Model,"n"|"name">
export type Region="all"|"Kanto"|"Johto"
export function inRegion(n:number,region:Region){
  return region==="all"||(region==="Kanto"?n<=151:n>=152&&n<=251)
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
    [152,153,154],[155,156,157],[158,159,160],[161,162],[163,164],[165,166],[167,168],[170,171],[175,176]]
}

export function hasRecipe(entry:Entry):entry is Model {
  return "f" in entry
}
