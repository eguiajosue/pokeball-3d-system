import list from "../data/character-species.json"
import {species} from "./taxonomy"
import type {Model} from "./domain"
export const characterMode=typeof location!=="undefined"&&new URLSearchParams(location.search).get("section")==="characters"
export const offset=10000
export const characters:Model[]=Object.entries(list).map(([id,slug])=>{
  const n=Number(id)
  const name=species[n]?.name??slug
  if(characterMode)species[offset+n]={name,base:n,kind:"species",region:species[n]?.region??""}
  return {n:offset+n,name,cg:0,f:{},tier:"Unknown",url:"https://pokeapi.co/api/v2/pokemon-species/"+n+"/"}
})
export const artwork=(id:number)=>import.meta.env.BASE_URL+"characters/"+id+".webp"
export const recipeKey="studio-character-recipes-v1"
export type Recipes=Record<number,Record<string,number>>
