import {characterMode} from "@/lib/characters"
import {useState} from "react"
import {History,Map,MapPin,Palette,Shapes,Tags,Spool,Layers,Network,KeyRound,SwatchBook,Search,SlidersHorizontal,X,ArrowRight,ArrowUpDown,Globe2,HelpCircle,Flame,Droplet,Leaf,Zap,Snowflake,Wind,Bug,Mountain,Moon,Heart,Ghost,Shield,Brain,Swords,Skull,Orbit,Sun,type LucideIcon} from "lucide-react"
import {Button} from "./ui/button"
import {Input} from "./ui/input"
import {Select,SelectTrigger,SelectContent,SelectItem} from "./ui/select"
import {language,tr} from "@/lib/i18n"
import {colors} from "@/lib/catalog"
import {species,regions} from "@/lib/taxonomy"
import {tierLabel,type Model} from "@/lib/domain"
import {fields,type Field,type Filters,type Counts} from "@/lib/catalogFilters"
import {palette,englishTypes} from "./PokemonTypes"

const t=(es:string,en:string)=>language==="es"?es:en
const mascots:Record<string,number>={Kanto:25,Johto:152,Hoenn:258,Sinnoh:393,"Unova/Teselia":495,Kalos:653,Alola:722,Desconocida:808,Galar:813,Hisui:899,Paldea:906,Noroteo:1017,"Academia Arándano":1018}
const body:Record<string,[string,string]>={
  black:["Negro","#262832"],blue:["Azul","#408aed"],brown:["Marrón","#915b39"],gray:["Gris","#979ca5"],green:["Verde","#39ba75"],
  pink:["Rosa","#fa92bf"],purple:["Morado","#9859d6"],red:["Rojo","#ef4242"],white:["Blanco","#fff"],yellow:["Amarillo","#ffce28"]
}
const symbols:Record<string,LucideIcon>={Fuego:Flame,Agua:Droplet,Planta:Leaf,Eléctrico:Zap,Hielo:Snowflake,Volador:Wind,Bicho:Bug,Tierra:Mountain,Siniestro:Moon,Hada:Heart,Fantasma:Ghost,Acero:Shield,Psíquico:Brain,Lucha:Swords,Veneno:Skull,Normal:Orbit}
const icons:Record<Field,LucideIcon>={generation:History,region:Map,place:MapPin,type:Shapes,body:Palette,kind:Tags,filament:Spool,material:Layers,count:SwatchBook,family:Network,access:KeyRound,availability:Layers}
export const regionLabel=(r:string)=>r==="Desconocida"?t("Desconocida","Unknown"):r==="Unova/Teselia"?t("Teselia / Unova","Unova / Teselia"):r
export function kindLabel(k:string){
  return ({species:t("Pokémon estándar","Standard Pokémon"),mega:t("Megaevoluciones","Mega Evolutions"),variant:t("Variantes N3D","N3D variants"),special:t("Especiales","Specials"),announced:t("Anunciados sin número","Unnumbered announcements")} as Record<string,string>)[k]
}
function option(key:Field,id:string){
  switch(key){
    case "generation":return t("Generación ","Generation ")+id
    case "region":case "place":return regionLabel(id)
    case "kind":return kindLabel(id)
    case "type":return t(id,englishTypes[id]??id)
    case "body":return t(body[id][0],id[0].toUpperCase()+id.slice(1))
    case "family":return species[Number(id)].name
    case "access":return tierLabel(id as Model["tier"])
    case "filament":return t(colors[id].es,colors[id].name)+" · "+colors[id].series.replace("PLA ","")
    case "count":return id+(id==="1"?" color":t(" colores"," colors"))
    case "availability":return id==="ready"?tr("Listos ·").replace(" ·",""):tr("Falta un color")
    default:return id
  }
}
function SymbolFor({field,id}:{field:Field;id?:string}){
  if(field==="region"&&id){
    if(mascots[id])return <img alt="" className="region-mascot" src={import.meta.env.BASE_URL+"regions/"+mascots[id]+".png"}/>
    return id==="Winds / Waves"?<Sun/>:<HelpCircle/>
  }
  if(id&&(field==="body"||field==="filament"))return <i className="filter-dot" style={{background:field==="body"?body[id][1]:colors[id].hex}}/>
  const Icon=field==="type"&&id?symbols[id]??Shapes:icons[field]
  return <Icon size={17} style={{color:id&&field==="type"?palette[id]:undefined}}/>
}
function Menu({field,title,value,counts,change}:{field:Field;title:string;value?:string;counts:Map<string,number>;change:(id?:string)=>void}){
  const [open,setOpen]=useState(false)
  const ids=open?[...counts.keys()].sort((a,b)=>field==="region"?regions.indexOf(a)-regions.indexOf(b):option(field,a).localeCompare(option(field,b),language,{numeric:true})):[]
  const all=t("Ver todo","Show all")
  const label=value?option(field,value):title
  const compact:Partial<Record<Field,string>>={
    region:t("Región","Region"),place:t("Lugar","Location"),type:t("Tipo","Type"),body:t("Color","Color"),
    filament:t("Filamento","Filament"),count:t("Colores","Colors"),family:t("Familia","Family"),access:t("Acceso","Access")
  }
  return <Select open={open} onOpenChange={setOpen} value={value??"all"} onValueChange={v=>change(v==="all"?undefined:v)} disabled={!counts.size&&!value}>
    <SelectTrigger className="facet" data-field={field} data-active={!!value} aria-label={title+" · "+(value?label:all)} title={title}>
      <SymbolFor field={field} id={value}/><span className="facet-full">{label}</span>
      <span className="facet-short">{value?label:compact[field]??title}</span>
    </SelectTrigger>
    {open&&<SelectContent className="facet-menu" position="popper" sideOffset={5}>
      <SelectItem value="all"><Globe2/>{all}</SelectItem>
      {ids.map(id=><SelectItem key={id} value={id} textValue={option(field,id)}>
        <SymbolFor field={field} id={id}/><span>{option(field,id)}</span><small>{counts.get(id)}</small>
      </SelectItem>)}
    </SelectContent>}
  </Select>
}

type Props={
  only3d:boolean;toggle3d:(v:boolean)=>void
  filters:Filters;counts:Counts;change:(key:Field,id?:string)=>void;reset:()=>void
  query:string;setQuery:(q:string)=>void;sort:string;setSort:(s:string)=>void
  showLocked:boolean;toggleLocked:(v:boolean)=>void;stocked:number;inventory:()=>void
}
const basic:Field[]=["generation","region","place","type","body","kind"]
const advanced:Field[]=["filament","material","count","access","family"]

export function CatalogFilters({only3d,toggle3d,filters,counts,change,reset,query,setQuery,sort,setSort,showLocked,toggleLocked,stocked,inventory}:Props){
  const [more,setMore]=useState(false)
  const labels:Record<Field,string>={
    generation:t("Generación","Generation"),region:t("Región de origen","Debut region"),place:t("Lugar de aparición","Location"),type:t("Tipo de Pokémon","Pokémon type"),
    body:t("Color del Pokémon","Pokémon color"),kind:t("Categoría","Category"),family:t("Familia evolutiva","Evolution family"),
    filament:t("Color de filamento","Filament color"),material:t("Acabado PLA","PLA finish"),count:t("N.º de colores","Color count"),
    access:tr("Acceso al diseño"),availability:t("Disponibilidad","Availability")
  }
  const menu=(field:Field)=><Menu key={field} field={field} title={labels[field]} value={filters[field]} counts={counts[field]} change={id=>change(field,id)}/>
  const active=fields.filter(k=>filters[k])
  const extra=advanced.filter(k=>filters[k]).length
  return <section className="catalog-facets" aria-label={tr("Filtros")}>
    <div className="facet-search">
      <div className="search"><Search size={17}/><Input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder={tr("Nombre o número")} aria-label={tr("Buscar Pokémon")}/></div>
      <label className="locked-toggle"><input type="checkbox" checked={showLocked} onChange={e=>toggleLocked(e.target.checked)}/>{characterMode?t("Mostrar sin receta","Show without recipe"):t("Mostrar bloqueados","Show locked Pokémon")}</label>
      <label className="locked-toggle" title={t("Archivos 3MF guardados en este navegador","3MF files saved in this browser")}>
        <input type="checkbox" checked={only3d} onChange={e=>toggle3d(e.target.checked)}/>{t("Con modelo 3D","With 3D model")}
      </label>
      <Button variant="outline" aria-expanded={more} aria-controls="more-fields" onClick={()=>setMore(!more)}><SlidersHorizontal/>{t("Más filtros","More filters")}{extra?" · "+extra:""}</Button>
      <label className="facet-sort"><ArrowUpDown size={15}/><select aria-label={tr("Ordenar modelos")} value={sort} onChange={e=>setSort(e.target.value)}>
        <option value="number">{tr("N.º Pokédex")}</option><option value="name">{tr("Nombre A–Z")}</option><option value="weight">{tr("Mayor consumo")}</option>
      </select></label>
    </div>
    <div className="facet-row facet-primary">{basic.map(menu)}</div>
    <div id="more-fields" hidden={!more}>
      <div className="facet-row">{advanced.map(menu)}</div>
      <p>{t("El color del Pokémon corresponde a la especie. El filamento y el número de colores corresponden a la receta de impresión.","Pokémon color describes the species. Filament and color count come from the print recipe.")}</p>
    </div>
    <details className="facet-guide"><summary>{t("¿Cómo elijo los filtros?","How do filters work?")}</summary>
      <p>{t("La generación indica en qué grupo de juegos debutó la especie original, incluidas sus variantes. La región indica dónde apareció por primera vez un Pokémon. El lugar indica dónde puedes encontrarlo. Si no conoces su nombre, prueba con un color o un tipo, como Agua o Fuego.","Generation groups designs by the game generation in which the original species debuted. Region is where a Pokémon debuted. Location is where it can be found. If you don't know its name, try a color or a type like Water or Fire.")}</p>
      <p>{t("Los números cuentan diseños, incluidas las variantes. En Más filtros puedes buscar por el material que tienes o por la cantidad de colores que necesitas.","Counts include alternate designs. Use More filters to find models by the materials you have or the number of colors required.")}</p>
    </details>
    {(only3d||active.length>0||query||sort!=="number")&&<div className="facet-chips">
      {active.map(k=><button className={basic.includes(k)?"basic-chip":""} key={k} onClick={()=>change(k)}>{labels[k]} · {option(k,filters[k]!)} <X size={14}/></button>)}
      <button onClick={reset}>{tr("Limpiar filtros")}</button>
    </div>}
    <div className="toolbar availability-filters"><div className="segments">
      {["all","ready","one"].map(id=>{
        const selected=(filters.availability??"all")===id
        const total=counts.availability.get(id)??0
        return <Button key={id} size="sm" disabled={id!=="all"&&!total&&!selected} aria-pressed={selected} variant={selected?"default":"outline"} onClick={()=>change("availability",id==="all"?undefined:id)}>
          {id==="all"?tr("Todos"):option("availability",id)+(id==="ready"?" · "+total:"")}
        </Button>
      })}
    </div><Button variant="ghost" size="sm" onClick={inventory}>{tr("Mis colores ·")} {stocked}/{Object.keys(colors).length} <ArrowRight/></Button></div>
  </section>
}
