import hoenn from "@/data/hoenn.json"
import johto from "@/data/johto.json"
import {regionalFamilies} from "./regions"
import source from "@/data/catalog.json"
import type {Model,Color} from "./domain"
export const models=Object.values(source.models) as Model[]
export const colors=source.colors as Record<string,Color>
export const families=regionalFamilies(source.families)
// Entries without a verified N3D recipe stay outside production, pricing and order validation.
export const previews=[...johto,...hoenn].filter(m=>!(String(m.n) in source.models))
const illustrations=import.meta.glob<string>("../data/{johto,hoenn}/*.{png,webp}",{import:"default"})
const regionalImages=new Map(Object.entries(illustrations).map(([path,load])=>[
 Number(path.split("/").pop()!.split(".")[0]),load
]))
export const modelById=Object.fromEntries(models.map(m=>[m.n,m]))
export const modelIds=new Set(models.map(m=>String(m.n)))
export const colorIds=new Set(Object.keys(colors))
const imageModules=import.meta.glob<Record<string,string>>("../data/images-*.json",{import:"default"})
const imageCache=new Map<number,Promise<Record<string,string>>>()
export function loadImage(n:number){
 const asset=regionalImages.get(n)
 if(asset)return asset()
 const group=Math.floor((n-1)/10)
 if(!imageCache.has(group))imageCache.set(group,imageModules[`../data/images-${String(group).padStart(2,"0")}.json`]())
 return imageCache.get(group)!.then(d=>d[n])
}
