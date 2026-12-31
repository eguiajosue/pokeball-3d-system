import {InfiniteResults} from "./InfiniteResults"
import {useRef, useState} from "react"
import {Check, Minus, Plus, Search} from "lucide-react"
import {dexNo, grams, normalize, type Model, type Order} from "@/lib/domain"
import {baseNumber,generationOf} from "@/lib/taxonomy"
import {language, tr} from "@/lib/i18n"
import {Sprite} from "./ModelPhoto"

type Props={
  models:Model[]
  order:Order
  onChange:(order:Order)=>void
  existing?:Order
}

export function ModelPicker({models,order,onChange,existing}:Props){
  const t=(es:string,en:string)=>language==="en"?en:es
  const [query,setQuery]=useState("")
  const [generation,setGeneration]=useState("")
  const [onlySelected,setOnlySelected]=useState(false)
  const [limit,setLimit]=useState(24)
  const grid=useRef<HTMLDivElement>(null)
  function restart(){
    grid.current?.scrollTo(0,0)
    setLimit(24)
  }
  const term=normalize(query)
  const chosen=Object.keys(order).length
  const generations=[...new Set(models.map(m=>generationOf(m.n)).filter(Boolean))].sort((a,b)=>Number(a)-Number(b))
  const matches=models.filter(m=>
    (!generation||generationOf(m.n)===generation)&&
    (!onlySelected||order[m.n])&&
    (normalize(m.name).includes(term)||baseNumber(m.n)===Number(term)))
  function change(id:number,qty:number){
    if(!Number.isInteger(qty)||qty<0||qty+(existing?.[id]??0)>9999)return
    const next={...order}
    if(qty)next[id]=qty
    else delete next[id]
    if(!Object.keys(next).length)setOnlySelected(false)
    onChange(next)
  }
  return <div className="model-picker">
    <div className="picker-tools">
      <div className="picker-search">
        <Search size={17} aria-hidden="true"/>
        <input type="search" placeholder={tr("Nombre o número")} aria-label={tr("Buscar Pokémon")}
          value={query} onChange={e=>{setQuery(e.target.value);restart()}}/>
      </div>
      <select aria-label={t("Generación","Generation")} value={generation} onChange={e=>{setGeneration(e.target.value);restart()}}>
        <option value="">{t("Todas las generaciones","All generations")}</option>
        {generations.map(id=><option key={id} value={id}>{t("Generación","Generation")} {id}</option>)}
      </select>
      <button type="button" aria-pressed={onlySelected}
        disabled={!chosen&&!onlySelected}
        onClick={()=>{setOnlySelected(!onlySelected);setQuery("");setGeneration("");restart()}}>
        <Check size={16}/>{t("Selección","Selected")} · {chosen}
      </button>
    </div>
    <div className="picker-grid" ref={grid} role="group" aria-label={t("Modelos","Models")}>
      {matches.slice(0,limit).map(m=>{
        const qty=order[m.n]??0
        const max=9999-(existing?.[m.n]??0)
        return <div key={m.n} className="picker-item" data-selected={qty>0}>
          <button type="button" className="picker-photo" disabled={qty>=max}
            aria-label={tr("Sumar")+" "+m.name+" · "+dexNo(m.n)} onClick={()=>change(m.n,qty+1)}>
            <Sprite n={m.n}/>
            <span>{dexNo(m.n)}</span>
            {qty>0&&<Check size={22} aria-hidden="true"/>}
            <strong>{m.name}</strong>
            <small>{m.n===18&&!m.f["25"]?tr("Peso parcial")+" · ":""}{grams(m.cg)}</small>
          </button>
          <div className="picker-stepper">
            <button type="button" aria-label={tr("Restar")+" "+m.name} disabled={!qty} onClick={()=>change(m.n,qty-1)}><Minus size={17}/></button>
            <input type="number" inputMode="numeric" min={0} max={max} disabled={!max}
              aria-label={tr("Cantidad de")+" "+m.name} value={qty||""} placeholder="0"
              onFocus={e=>e.target.select()} onChange={e=>change(m.n,Number(e.target.value))}/>
            <button type="button" aria-label={tr("Sumar")+" "+m.name} disabled={qty>=max} onClick={()=>change(m.n,qty+1)}><Plus size={17}/></button>
          </div>
        </div>
      })}
      <InfiniteResults root={grid} limit={limit} total={matches.length} step={24} setLimit={setLimit}/>
      {!matches.length&&<div className="picker-empty" role="status">
        {tr("Sin resultados")}
        <button type="button" onClick={()=>{setOnlySelected(false);setQuery("");setGeneration("");restart()}}>{tr("Limpiar filtros")}</button>
      </div>}
    </div>
  </div>
}
