import source from "@/data/catalog.json"
import type {Model,Color} from "./domain"
export const models=Object.values(source.models) as Model[]
export const colors=source.colors as Record<string,Color>
export const families=source.families
export const modelById=Object.fromEntries(models.map(m=>[m.n,m]))
export const modelIds=new Set(models.map(m=>String(m.n)))
export const colorIds=new Set(Object.keys(colors))
const imageModules=import.meta.glob<Record<string,string>>("../data/images-*.json",{import:"default"})
const imageCache=new Map<number,Promise<Record<string,string>>>()
export function loadImage(n:number){
 const group=Math.floor((n-1)/10)
 if(!imageCache.has(group))imageCache.set(group,imageModules[`../data/images-${String(group).padStart(2,"0")}.json`]())
 return imageCache.get(group)!.then(d=>d[n])
}
