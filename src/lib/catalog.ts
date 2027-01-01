import {characterMode,characters,offset,artwork} from "./characters"
import {species,baseNumber} from "./taxonomy"
import source from "@/data/catalog.json"
import type {Model,Color} from "./domain"
export const models=Object.values(source.models) as Model[]
export const colors=source.colors as Record<string,Color>
const forms=new Map<number,number[]>()
for(const [id,info] of Object.entries(species)){
 if(info.base&&info.base!==Number(id)){
   const group=forms.get(info.base)??[]
   group.push(Number(id))
   forms.set(info.base,group)
 }
}
export const families=source.families.map(group=>[...group,...group.flatMap(n=>forms.get(n)??[])])
// Entries without a verified N3D recipe stay outside production, pricing and order validation.
export const previews=Object.entries(species).filter(([id])=>!(id in source.models)).map(([id,m])=>({n:Number(id),name:m.name}))
const illustrations=import.meta.glob<string>("../data/{johto,hoenn}/*.{png,webp}",{import:"default"})
const regionalImages=new Map(Object.entries(illustrations).map(([path,load])=>[
 Number(path.split("/").pop()!.split(".")[0]),load
]))
export const modelById=Object.fromEntries((characterMode?characters:models).map(m=>[m.n,m]))
export const modelIds=new Set((characterMode?characters:models).map(m=>String(m.n)))
export const colorIds=new Set(Object.keys(colors))
const imageModules=import.meta.glob<Record<string,string>>("../data/images-*.json",{import:"default"})
const imageCache=new Map<number,Promise<Record<string,string>>>()
export function loadImage(n:number){
 if(n>offset)return Promise.resolve(artwork(n-offset))
 if(species[n]?.photo)return Promise.resolve(import.meta.env.BASE_URL+"designs/"+n+".webp")
 const asset=regionalImages.get(n)
 if(asset)return asset()
 if(n>151){
   const base=species[n]?.art??baseNumber(n)
   return Promise.resolve(base?`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${base}.png`:import.meta.env.BASE_URL+"unknown.svg")
 }
 const group=Math.floor((n-1)/10)
 if(!imageCache.has(group))imageCache.set(group,imageModules[`../data/images-${String(group).padStart(2,"0")}.json`]())
 return imageCache.get(group)!.then(d=>d[n])
}

// N3D-Pixel-Sprites.json is matched by species.key (or national ID) at import time.
// Use the design ID here so variants never inherit the standard sprite.
export const spriteUrl=(n:number)=>n>offset?artwork(n-offset):import.meta.env.BASE_URL+"sprites/"+n+".png"
