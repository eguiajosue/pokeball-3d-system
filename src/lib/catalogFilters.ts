import type {Color,Model} from "./domain.ts"
import {matchesEntry,hasRecipe,type Entry} from "./regions.ts"
import {generationOf,matchesGroup,places,species} from "./taxonomy.ts"
import types from "../data/types.json" with {type:"json"}
import bodyColors from "../data/speciesColors.json" with {type:"json"}

export const fields=["generation","region","place","kind","type","body","material","filament","count","access","family","availability"] as const
export type Field=typeof fields[number]
export type Filters=Partial<Record<Field,string>>
type Row={entry:Entry,series:Record<string,string>,values:Record<Field,string[]>}
export type Counts=Record<Field,Map<string,number>>

export function filterRows(entries:Entry[],families:number[][],colors:Record<string,Color>,missing:(m:Model)=>number):Row[]{
  const roots=new Map<number,string>()
  for(const group of families)for(const n of group)roots.set(n,String(group[0]))
  return entries.map(entry=>{
    const {n}=entry
    const {region,kind,base}=species[n]
    const generation=generationOf(n)
    const body=base?(bodyColors as Record<number,string>)[base]:undefined
    const family=roots.get(n)
    const model=hasRecipe(entry)?entry:null
    const ids=model?Object.keys(model.f):[]
    if(n===18&&!ids.includes("25"))ids.push("25")
    const unavailable=model?missing(model):null
    const access=model?.tier
    return {entry,series:Object.fromEntries(ids.map(id=>[id,colors[id].series])),values:{
      generation:generation?[generation]:[],
      region:region?[region]:[],
      place:places.filter(p=>matchesGroup(n,"all",p.name)).map(p=>p.name),
      kind:[kind],type:(types as Record<number,string[]>)[n>10000?n-10000:n]??[],body:body?[body]:[],
      family:family?[family]:[],filament:ids,
      material:[...new Set(ids.map(id=>colors[id].series))],
      count:ids.length?[String(ids.length)]:[],
      access:access?[access]:[],
      availability:unavailable===0?["ready"]:unavailable===1?["one"]:[]
    }}
  })
}

// Generation, debut region and location are parents. Keep compatible descendants when a parent changes.
export function reconcile(rows:Row[],requested:Filters,showLocked:boolean,query=""){
  let candidates=rows.filter(row=>(showLocked||hasRecipe(row.entry))&&(!query||matchesEntry(row.entry,"all",query,null)))
  const next:Filters={}
  for(const key of fields){
    const value=requested[key]
    if(!value)continue
    const subset=candidates.filter(row=>row.values[key].includes(value)&&
      (key!=="filament"||!next.material||row.series[value]===next.material))
    if(subset.length){
      next[key]=value
      candidates=subset
    }
  }
  return next
}

export function filterCatalog(rows:Row[],filters:Filters,showLocked:boolean,query:string){
  const counts=Object.fromEntries(fields.map(key=>[key,new Map<string,number>()])) as Counts
  const matches:Entry[]=[]
  const active=fields.filter(key=>filters[key])
  function add(key:Field,row:Row){
    for(const value of row.values[key]){
      if(key==="filament"&&filters.material&&row.series[value]!==filters.material)continue
      if(key==="material"&&filters.filament&&row.series[filters.filament]!==value)continue
      counts[key].set(value,(counts[key].get(value)??0)+1)
    }
  }
  for(const row of rows){
    if(!showLocked&&!hasRecipe(row.entry))continue
    if(query&&!matchesEntry(row.entry,"all",query,null))continue
    add("generation",row)
    if(filters.generation&&!row.values.generation.includes(filters.generation))continue
    add("region",row)
    if(filters.region&&!row.values.region.includes(filters.region))continue
    add("place",row)
    if(filters.place&&!row.values.place.includes(filters.place))continue
    // Each remaining menu ignores its own selection so changing an option stays possible.
    const failed=active.filter(key=>!row.values[key].includes(filters[key]!))
    if(!failed.length)matches.push(row.entry)
    if(failed.length>1)continue
    for(const key of fields){
      if(key!=="generation"&&key!=="region"&&key!=="place"&&(!failed.length||failed[0]===key))add(key,row)
    }
  }
  return {matches,counts}
}
