import type {Model} from "./domain.ts"
import {normalize,dexNo} from "./domain.ts"
import {baseNumber,inRegion} from "./taxonomy.ts"

export type Entry=Model|Pick<Model,"n"|"name">
export function matchesEntry(m:Entry,region:string,query:string,family:number[]|null){
  if(!inRegion(m.n,region)||family&&!family.includes(m.n))return false
  const term=normalize(query.trim())
  return normalize(m.name).includes(term)||String(baseNumber(m.n))===term||dexNo(m.n).includes(query.trim())
}

export function hasRecipe(entry:Entry):entry is Model {
  return "f" in entry
}
