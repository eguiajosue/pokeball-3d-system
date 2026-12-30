import data from "../data/species.json" with {type:"json"}
import locations from "../data/places.json" with {type:"json"}

export type Kind="species"|"mega"|"variant"|"special"|"announced"
type Info={name:string;kind:Kind;base:number|null;region:string;art?:number;photo?:boolean;key?:string}
// Internal design IDs stay distinct from the national number used for display.
export const species:Record<number,Info>=data as Record<number,Info>
export const regions=[...new Set(Object.values(species).map(x=>x.region).filter(Boolean))]
export const places=locations.map(x=>({...x,ids:new Set(x.numbers)}))
export const baseNumber=(n:number)=>species[n]?.base??null
export const inRegion=(n:number,region:string)=>region==="all"||species[n]?.region===region
export function matchesGroup(n:number,kind:string,place:string){
 const info=species[n]
 if(!info||kind!=="all"&&kind!==info.kind)return false
 if(place==="all")return true
 if(!info.base)return info.kind==="announced"&&place==="Pokémon Winds y Pokémon Waves"
 return locationsByName.get(place)?.has(info.base)??false
}
const locationsByName=new Map(places.map(x=>[x.name,x.ids]))

// Variants and Mega Evolutions inherit the original species' debut generation.
const generationEnds=[151,251,386,493,649,721,809,905,1025]
export function generationOf(n:number):string {
 const info=species[n]
 if(info?.region==="Winds / Waves")return "10"
 const base=info?.base
 if(!base)return ""
 const index=generationEnds.findIndex(end=>base<=end)
 return index<0?"":String(index+1)
}
