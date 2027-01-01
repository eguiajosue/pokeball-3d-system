import {useState,useEffect} from "react"
import {loadImage,spriteUrl} from "@/lib/catalog"
import {tr} from "@/lib/i18n"
import type {Entry} from "@/lib/regions"
import {LoadingImage} from "./Loading"

export function Photo({model,className=""}:{model:Entry;className?:string}){
 const [src,setSrc]=useState<string|null>()
 useEffect(()=>{let active=true;setSrc(undefined);loadImage(model.n).then(v=>{if(active)setSrc(v)}).catch(()=>{if(active)setSrc(null)});return()=>{active=false}},[model.n])
 return <LoadingImage fallback={import.meta.env.BASE_URL+"unknown.svg"} className={"model-image "+("f" in model?"":"species-art ")+className} failed={src===null} src={src??undefined} alt={(model.n<10000&&"f" in model?tr("Pokébola de")+" ":"")+model.name} loading="lazy"/>
}

export function Sprite({n}:{n:number}){
 return <img className="model-sprite" src={n>10000?import.meta.env.BASE_URL+"characters/"+(n-10000)+".webp":spriteUrl(n)} alt="" width={40} height={40}
   loading="lazy" onError={e=>{e.currentTarget.hidden=true}}/>
}
