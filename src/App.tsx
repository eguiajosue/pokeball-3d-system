import {regions,places,inRegion,baseNumber,matchesGroup,species} from "./lib/taxonomy"
import {hasRecipe,matchesEntry,type Entry} from "./lib/regions"
import {previews} from "./lib/catalog"
import {StockPage,StockSwitch,t} from "./components/Stock"
import {StockProduction} from "./components/StockProduction"
import {balances,capacity,rollName} from "./lib/stock"
import { ColorRequest } from "./components/ColorRequest"
import { ClipboardList } from "lucide-react"
import { Remissions } from "./components/Remissions"
import { FileText } from "lucide-react"
import { ReserveControl } from "./components/PercentControl"
import { tr, language, chooseLanguage, type Language } from "@/lib/i18n"
import { Settings, Languages } from "lucide-react"
import { ExchangeNote, PriceSettings, RollCost, SaleBadge, SaleDetail, useExchange } from "./components/Pricing"
import { FilamentSample } from "@/components/FilamentSample"
import { defaults } from "@/lib/workshop"
import studioImage from "./data/studio.webp"
import { lazy, Suspense, useDeferredValue } from "react"
import { LoadingImage, PageSkeleton } from "@/components/Loading"
import { ModelDownload } from "@/components/ModelDownload"
import { PokemonTypes, primaryTypeStyle } from "@/components/PokemonTypes"
import {motion, MotionConfig} from "motion/react"
import {Sun, Moon, Maximize2} from "lucide-react"
import {Toaster} from "sonner"
import {useEffect,useMemo,useRef,useState,type ReactNode} from "react"
import {LockKeyhole,Grid2X2,Layers,Calculator,History,Search,Plus,Minus,ArrowUpRight,ArrowRight,ArrowDownToLine,Upload,Package,Boxes,AlertTriangle,Check,Trash2,Settings2,ExternalLink,ChevronsUpDown,ShoppingCart,X,PanelLeft,House,ChevronRight,Info,Database,Printer,SlidersHorizontal,CheckCircle2} from "lucide-react"
import {toast} from "sonner"
import {Button} from "@/components/ui/button"
import {Card,CardContent,CardHeader,CardTitle,CardDescription} from "@/components/ui/card"
import {Input} from "@/components/ui/input"
import {Badge} from "@/components/ui/badge"
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from "@/components/ui/dialog"
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from "@/components/ui/select"

import {Table,TableBody,TableCell,TableHead,TableHeader,TableRow} from "@/components/ui/table"
import {Progress} from "@/components/ui/progress"
import {Label} from "@/components/ui/label"
import {models as sourceModels,colors,loadImage,families,modelIds,colorIds} from "@/lib/catalog"
import {missingFor,calculate,dexNo,format,grams,initialState,normalize,registerProduction,tierLabel,validateState,type State,type Model,type Color} from "@/lib/domain"

const WorkshopSettings = lazy(()=>import("@/components/Planner").then(module=>({default:module.WorkshopSettings})).catch(()=>({default:()=> <Button onClick={()=>location.reload()}>{tr("Reintentar carga del taller")}</Button>})))

type Page="stock"|"requests"|"remissions"|"dashboard"|"catalog"|"inventory"|"calculator"|"planner"|"history"|"settings"
const navigationItems=()=>[{id:"dashboard",label:tr("Inicio"),icon:House},{id:"catalog",label:tr("Catálogo"),icon:Grid2X2},{id:"inventory",label:tr("Filamentos"),icon:Layers},{id:"stock",label:tr("Inventario"),icon:Package},{id:"calculator",label:tr("Calculadora"),icon:Calculator},{id:"planner",label:tr("Placas y AMS"),icon:Printer},{id:"requests",label:tr("Solicitud de colores"),icon:ClipboardList},{id:"remissions",label:tr("Remisiones"),icon:FileText},{id:"history",label:tr("Historial"),icon:History},{id:"settings",label:tr("Configuración"),icon:Settings}] as const
const pageTitles=():Record<Page,[string,string]>=>({stock:[tr("Inventario"),t("Control de rollos y pesajes de filamento.","Filament spools and weight checks.")],requests:[tr("Solicitud de colores"),tr("Selecciona las Pokébolas y los filamentos que debe comprar Contabilidad.")],remissions:[tr("Remisiones"),tr("Genera los dos comprobantes de entrega en PDF.")],dashboard:[tr("Panel de control"),tr("Planifica tu próxima impresión y controla tus materiales.")],catalog:[tr("Catálogo de Pokébolas"),tr("Explora por región, lugar y categoría.")],inventory:[tr("Inventario de filamentos"),tr("Marca los colores que tienes para descubrir qué modelos puedes imprimir.")],calculator:[tr("Calculadora de producción"),tr("Combina modelos y calcula materiales, faltantes y rollos.")],planner:[tr("Placas y AMS"),tr("Deshabilitado")],settings:[tr("Configuración"),tr("Define cómo cotizar tus Pokébolas y organiza el taller.")],history:[tr("Historial de movimientos"),tr("Consulta los lotes registrados y sus consumos estimados.")]})
const storageKey="pokeball-studio-v2"
function loadState():State {try{const s=localStorage.getItem(storageKey)??localStorage.getItem("pokeball-studio-v1");return s?validateState(JSON.parse(s),modelIds,colorIds):initialState}catch{return initialState}}
function pageFromHash():Page{const p=location.hash.split("?")[0].replace(/^#\/?/,"");return p!=="planner" && navigationItems().some(n=>n.id===p)?p as Page:"dashboard"}
function download(name:string,content:string,mime:string){const url=URL.createObjectURL(new Blob([content],{type:mime}));const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function SelectBox({value,onChange,options,label,className=""}:{value:string;onChange:(v:string)=>void;options:[string,string][];label:string;className?:string}){return <Select value={value} onValueChange={onChange}><SelectTrigger aria-label={label} className={"select-box "+className}><SelectValue/></SelectTrigger><SelectContent>{options.map(([v,t])=><SelectItem key={v} value={v}>{t}</SelectItem>)}</SelectContent></Select>}
const external=(url:string,label:string)=> <a href={url} target="_blank" rel="noreferrer" className="shop-link">{label}<ArrowUpRight size={12}/></a>
function ShopLinks({color:c}:{color:Color}){return <div className="shop-links">{external(c.url,"Bambu Lab USA · "+(!c.kind?c.series:c.kind==="Rollo"?tr("Rollo"):tr("Recarga")))}{external(c.bb||c.search,c.bb?"Best Buy USA":tr("Buscar en Best Buy USA"))}</div>}
function Photo({model,className=""}:{model:Entry;className?:string}){
 const [src,setSrc]=useState<string|null>()
 useEffect(()=>{let active=true;setSrc(undefined);loadImage(model.n).then(v=>{if(active)setSrc(v)}).catch(()=>{if(active)setSrc(null)});return()=>{active=false}},[model.n])
 return <LoadingImage fallback={import.meta.env.BASE_URL+"unknown.svg"} className={"model-image "+("f" in model?"":"species-art ")+className} failed={src===null} src={src??undefined} alt={("f" in model?tr("Pokébola de")+" ":"")+model.name} loading="lazy"/>
}
function FilamentModels({id, recipes, openModel}: {
  id: string
  recipes: Model[]
  openModel: (model: Model) => void
}) {
  const [query,setQuery] = useState("")
  const term = normalize(query.trim().replace(/^#/,""))
  const matches = recipes.filter(m => normalize(m.name).includes(term) || dexNo(m.n).slice(1).startsWith(term) || String(m.n).startsWith(term))
  return <section className="filament-models">
    <h3>{tr("Pokémon que usan este filamento")} <span>{recipes.length}</span></h3>
    <p>{tr("Consumo por Pokébola según la receta original.")}</p>
    {recipes.length > 6 && <Input type="search" placeholder={tr("Buscar por nombre o número")} aria-label={tr("Buscar Pokémon por filamento")}
      value={query} onChange={event=>setQuery(event.target.value)}/>}
    <div className="filament-list">
      {matches.map(m => {
        const cg = m.f[id]
        return <button key={m.n} onClick={()=>openModel(m)}>
          <Photo model={m}/>
          <span><small>{dexNo(m.n)}</small><strong>{m.name}</strong>
          </span>
          <span>{cg == null ? tr("Sin peso") : grams(cg)}</span>
          <ChevronRight size={16} aria-hidden="true"/>
        </button>
      })}
      {!matches.length && <p role="status">{tr("Sin coincidencias para este filamento.")}</p>}
    </div>
  </section>
}
function ModelPreview({model}:{model:Entry}) {
 const [open,setOpen]=useState(false)
 return <>
   <button className="model-preview" aria-label={tr("Ampliar imagen de")+" "+model.name} onClick={()=>setOpen(true)}>
     <Photo model={model}/><Maximize2 size={20}/>
   </button>
   <Dialog open={open} onOpenChange={setOpen}>
     <DialogContent className="full-photo" aria-describedby={undefined}>
       <DialogTitle>{dexNo(model.n)} · {model.name}</DialogTitle>
       <Photo model={model}/>
     </DialogContent>
   </Dialog>
 </>
}

function Tier({model}:{model:Model}){return <Badge variant="outline" className={"tier "+(model.tier==="Free"?"free":model.tier==="Welcome"?"welcome":"paid")}>{tierLabel(model.tier)}</Badge>}
function Metric({label,value,sub,icon,accent=false}:{label:string;value:ReactNode;sub:ReactNode;icon:ReactNode;accent?:boolean}){return <Card className="metric"><CardContent><div className="metric-top"><span>{label}</span><span className={"metric-icon "+(accent?"accent":"")}>{icon}</span></div><div className="metric-value">{value}</div><div className="muted small">{sub}</div></CardContent></Card>}
function Empty({icon,title,description,action}:{icon:ReactNode;title:string;description:string;action?:ReactNode}){return <div className="empty"><span className="empty-icon">{icon}</span><h3>{title}</h3><p>{description}</p>{action}</div>}
function Qty({value,onChange,label}:{value:number;onChange:(n:number)=>void;label:string}){return <div className="qty"><Button size="icon" variant="ghost" title={tr("Restar una unidad")} aria-label={tr("Restar")+" "+label} disabled={value<=1} onClick={()=>onChange(value-1)}><Minus size={14}/></Button><Input aria-label={tr("Cantidad de")+" "+label} type="number" min="1" max="9999" value={value} onChange={e=>{const n=Number(e.target.value);if(Number.isInteger(n)&&n>=1&&n<=9999)onChange(n)}}/><Button size="icon" variant="ghost" title={tr("Sumar una unidad")} aria-label={tr("Sumar")+" "+label} disabled={value>=9999} onClick={()=>onChange(value+1)}><Plus size={14}/></Button></div>}
function App(){
 const [locale,setLocale]=useState<Language>(language)
 const pageInfo=pageTitles()
 function selectLanguage(next:Language){
   const saved=chooseLanguage(next)
   setLocale(next)
   toast.dismiss()
   if(!saved)toast.error(next==="en"?"Could not save language":"No se pudo guardar el idioma")
 }
 useEffect(()=>{
   document.documentElement.lang=locale
   document.title=locale==="en"?"Pokéball Studio · 3D production system":"Pokéball Studio · Sistema de producción 3D"
 },[locale])
 const [light,setLight]=useState(()=>{
   try { return localStorage.getItem("studio-theme")==="light" }
   catch { return false }
 })
 useEffect(()=>{
   const theme=light?"light":"dark"
   document.documentElement.dataset.theme=theme
   document.querySelector('meta[name="theme-color"]')?.setAttribute("content",light?"#f6f7fa":"#111113")
   try {localStorage.setItem("studio-theme",theme)} catch {toast.error(tr("No se pudo guardar el tema"))}
 },[light])
 const [filtersOpen,setFiltersOpen]=useState(false)
 const [bulk,setBulk]=useState(false)
 const [review,setReview]=useState(false)
 const exchange=useExchange()
 const [settingsTab,setSettingsTab]=useState("Precios")
 const [state,setState]=useState<State>(loadState)
 const stock=useMemo(()=>balances(state.stock),[state.stock])
 const owned=useMemo(()=>stock?Object.fromEntries(Object.entries(stock).map(([id,cg])=>[id,cg>0])):state.owned,[stock,state.owned])
 const models=useMemo(()=>sourceModels.map(m=>m.n===18&&state.pidgeotBlackCg?{...m,cg:m.cg+state.pidgeotBlackCg,f:{...m.f,"25":state.pidgeotBlackCg}}:m),[state.pidgeotBlackCg])
 const recipesByColor=useMemo(()=>{
   const byColor:Record<string,Model[]>={}
   for(const recipe of models){
     const ids=new Set(Object.keys(recipe.f))
     // Pidgeot still needs black when its weight hasn't been entered.
     if(recipe.n===18)ids.add("25")
     for(const id of ids)(byColor[id]??=[]).push(recipe)
   }
   return byColor
 },[models])
 const entries=useMemo<Entry[]>(()=>[...models,...previews],[models])
 const modelById=useMemo(()=>Object.fromEntries(entries.map(m=>[m.n,m])),[entries])
 const [region,setRegion]=useState("all")
 const [place,setPlace]=useState("all")
 const [kind,setKind]=useState("all")
 const [limit,setLimit]=useState(48)
 const kinds=[
   ["all",t("Todas las categorías","All categories")],["species",t("Pokémon estándar","Standard Pokémon")],
   ["mega",t("Megaevoluciones","Mega Evolutions")],["variant",t("Variantes N3D","N3D variants")],
   ["special",t("Especiales","Specials")],["announced",t("Anunciados sin número","Unnumbered announcements")]
 ]
 const regionLabel=(r:string)=>r==="Desconocida"?t("Desconocida","Unknown"):r==="Unova/Teselia"?t("Teselia / Unova","Unova / Teselia"):r
 const [blackWeight,setBlackWeight]=useState(state.pidgeotBlackCg?String(state.pidgeotBlackCg/100):"")
 const [stockQuery,setStockQuery]=useState(location.hash)
 const [page,setPage]=useState<Page>(pageFromHash)
 const [dispatch,setDispatch]=useState<{source?:State["movements"][number]|"batch";key:number}>({key:0})
 function startDelivery(source?:State["movements"][number]|"batch"){
   setDispatch(d=>({source,key:d.key+1}))
   go("remissions")
 }
 const renderedPage=useDeferredValue(page)
 const loadingPage=<PageSkeleton page={page} title={pageInfo[page][0]}/>
 const [readingBackup,setReadingBackup]=useState(false)
 const [compact,setCompact]=useState(()=>{
   try{return localStorage.getItem("studio-sidebar")==="compact"}catch{return false}
 })
 function toggleSidebar(){
   setCompact(!compact)
   try{localStorage.setItem("studio-sidebar",compact?"expanded":"compact")}catch{}
 }
 const [detailOpen,setDetailOpen]=useState(false)
 const [detailId,setDetailId]=useState<number|null>(null)
 const entry:Entry|null=detailId===null?null:modelById[detailId]
 const detail=entry&&hasRecipe(entry)?entry:null
 const [detailQty,setDetailQty]=useState(1)
const [availability,setAvailability]=useState("all")
 const [quick,setQuick]=useState(false)
 const [confirm,setConfirm]=useState<"clear"|"production"|null>(null)
 const [backup,setBackup]=useState(false)
 const [pendingImport,setPendingImport]=useState<State|null>(null)
 const [saved,setSaved]=useState(true)
 const [query,setQuery]=useState("")
 const [category,setCategory]=useState("all")
 const [sort,setSort]=useState("number")
 const [familyFilter,setFamilyFilter]=useState<number[]|null>(null)
 const [invQuery,setInvQuery]=useState("")
 const [invSeries,setInvSeries]=useState("all")
 const [invStatus,setInvStatus]=useState("all")
 const [quickQuery,setQuickQuery]=useState("")
const [draft,setDraft]=useState<Record<string,number>>({})

 const inputFile=useRef<HTMLInputElement>(null)
 const [stockRevision,setStockRevision]=useState(0)
 useEffect(()=>{
   function refresh(e:StorageEvent){
     if(e.key!==storageKey||!e.newValue)return
     try{
       if(localStorage.getItem(storageKey)!==e.newValue)return
       const incoming=validateState(JSON.parse(e.newValue),modelIds,colorIds)
       setState(incoming)
       setConfirm(null)
       setStockRevision(n=>n+1)
     }catch{toast.error(tr("Respaldo inválido"))}
   }
   window.addEventListener("storage",refresh)
   return ()=>window.removeEventListener("storage",refresh)
 },[])
 useEffect(()=>{try{localStorage.setItem(storageKey,JSON.stringify(state));setSaved(true)}catch{setSaved(false)}},[state])
 useEffect(()=>{const fn=()=>{
   if(/^#\/?planner$/.test(location.hash))history.replaceState(null,"","#/dashboard")
   setStockQuery(location.hash);setPage(pageFromHash());window.scrollTo(0,0)};fn();window.addEventListener("hashchange",fn);return()=>window.removeEventListener("hashchange",fn)},[])
 function go(p:Page){setPage(p);if(location.hash!=="#/"+p)location.hash="/"+p;window.scrollTo(0,0)}
 function viewRolls(id:string){
   setReview(false);setConfirm(null);setDetailOpen(false)
   location.hash="/stock?color="+id
 }
 const calc=useMemo(()=>calculate(models,state.order,state.reserve,owned,stock),[state,models,stock,owned])
 const allCalc=useMemo(()=>calculate(models,Object.fromEntries(models.map(m=>[m.n,1])),10,{}),[models])
const stocked=Object.values(owned).filter(Boolean).length
const missing=(m:Model)=>stock?Object.keys(m.n===18?{...m.f,"25":0}:m.f).filter(id=>!m.f[id]||(stock[id]??0)<Math.ceil(m.f[id]*(100+state.reserve)/100)):missingFor(m,owned)
const ready=models.filter(m=>!missing(m).length)
function showReady(){setRegion("all");setKind("all");setPlace("all");setAvailability("ready");setCategory("all");setQuery("");setFamilyFilter(null);go("catalog")}
function toggle(id:string){setState(s=>({...s,owned:{...s.owned,[id]:!s.owned[id]}}))}
function control(id:string){
 if(stock)return <Button variant="outline" size="sm" className="stock-amount" onClick={()=>viewRolls(id)}><Package/>{grams(stock[id]??0)}</Button>
 const have=!!owned[id];return <Button size="sm" aria-label={tr("Lo tengo ·")+" "+colors[id].name} aria-pressed={have} className={"toggle "+(have?"on":"")} variant="outline" onClick={()=>toggle(id)}>{have?<Check/>:<Plus/>}{have?tr("Lo tengo"):tr("Marcar")}</Button>}


 const produced=state.movements.reduce((a,m)=>a+(m.pieces||0),0)
 const selected=models.filter(m=>state.order[m.n])
 const [showLocked,setShowLocked]=useState(()=>{
   try{return localStorage.getItem("studio-show-locked")!=="false"}catch{return true}
 })
 useEffect(()=>setLimit(48),[region,place,kind,category,availability,sort,query,familyFilter,showLocked])
 const visibleEntries=showLocked?entries:models
 const inGroup=(n:number)=>matchesGroup(n,kind,place)
 const inScope=(n:number)=>inRegion(n,region)&&inGroup(n)
 const isVisible=(n:number)=>showLocked||hasRecipe(modelById[n])
 function changeLockedVisibility(checked:boolean){
   setShowLocked(checked)
   if(!checked&&familyFilter&&!familyFilter.some(n=>inScope(n)&&hasRecipe(modelById[n])))setFamilyFilter(null)
   try{localStorage.setItem("studio-show-locked",String(checked))}catch{}
 }
 const catalog=visibleEntries.filter(m=>{
   if(!inGroup(m.n)||!matchesEntry(m,region,query,familyFilter))return false
   if(!("f" in m))return category==="all"&&availability==="all"
   return (availability==="all"||missing(m).length===(availability==="ready"?0:1))&&
     (category==="all"||m.tier!=="Unknown"&&(category==="free")===(m.tier==="Free"))
 }).sort((a,b)=>sort==="name"?a.name.localeCompare(b.name):sort==="weight"?
   ("cg" in b?b.cg:-1)-("cg" in a?a.cg:-1):(baseNumber(a.n)??Infinity)-(baseNumber(b.n)??Infinity)||a.n-b.n)
 const visibleFamilies=families.filter(group=>group.some(n=>inScope(n)&&isVisible(n)))
 const lockedLabel=t("Bloqueado · Sin receta","Locked · No recipe")
 const inventory=Object.entries(colors).filter(([id,c])=>{
const key=normalize(invQuery)
  return (!key||normalize(c.name+" "+c.es+" "+c.code).includes(key))&&(invSeries==="all"||invSeries===c.series)&&(invStatus==="all"||!!owned[id]===(invStatus==="in"))
 }).sort(([,a],[,b])=>a.name.localeCompare(b.name))
 function add(m:Model,quantity=1){setState(s=>({...s,order:{...s.order,[m.n]:Math.min(9999,(s.order[m.n]||0)+quantity)}}));toast.success(m.name+" "+tr("añadido al lote"))}
 const detailScroll=useRef<HTMLDivElement>(null)
 function openModel(m:Entry){if(!hasRecipe(m))return;detailScroll.current?.scrollTo(0,0);setDetailQty(1);setDetailId(m.n);setDetailOpen(true);if(m.n===18)setBlackWeight(state.pidgeotBlackCg?String(state.pidgeotBlackCg/100):"")}
 function changeQuantity(n:number,quantity:number){setState(s=>{const order={...s.order};if(quantity===0)delete order[n];else order[n]=Math.min(9999,quantity);return {...s,order}})}

 const undoOrder=useRef<State["order"]|null>(null)
 useEffect(()=>{
   if(undoOrder.current && undoOrder.current!==state.order){
     toast.dismiss("bulk")
     undoOrder.current=null
   }
 },[state.order])
 const availableModels=(page==="catalog"?catalog.filter(hasRecipe):models).filter(m=>!state.order[m.n])
 const freeModels=availableModels.filter(m=>m.tier==="Free")
 function fillOrder(filter:"all"|"free"){
   const additions=filter==="all"?availableModels:freeModels
   if(!additions.length)return
   const order={...state.order}
   for(const m of additions)order[m.n]=1
   undoOrder.current=order
   setState({...state,order})
   setBulk(false)
   go("calculator")
   toast.success(`${additions.length} ${tr("modelos añadidos")}`,{
     id:"bulk",duration:8000,
     action:{label:tr("Deshacer"),onClick:()=>{
       setState(current=>{
         if(current.order!==order)return current
         return {...current,order:state.order}
       })
     }}
   })
 }
 function resetFilters(){
   setRegion("all");setKind("all");setPlace("all")
   setAvailability("all")
   setQuery("")
   setCategory("all")
   setFamilyFilter(null)
   setSort("number")
 }
 const filterLabels=[
   region!=="all"?regionLabel(region):"",place!=="all"?place:"",kind!=="all"?kinds.find(k=>k[0]===kind)?.[1]:"",
   category==="free"?tr("Gratuitos"):category==="paid"?tr("De pago"):"",
   familyFilter?tr("Familia de")+" "+modelById[familyFilter.find(isVisible)??familyFilter[0]].name:"",
   sort==="name"?tr("Nombre A–Z"):sort==="weight"?tr("Mayor consumo"):""
 ].filter(Boolean)

 const blockers=<>
   {calc.missing>0&&<Button variant="outline" className="resolve" onClick={()=>setReview(true)}>
     <AlertTriangle/> {tr("Revisar")} {calc.missing} {calc.missing===1?tr("color faltante"):tr("colores faltantes")} <ArrowRight/>
   </Button>}
   {calc.incomplete&&<Button variant="outline" className="resolve" onClick={()=>openModel(modelById[18])}>
     {tr("Completar gramaje de Pidgeot")} <ArrowRight/>
   </Button>}
 </>
function exportCSV(){
const list=[[tr("Modelo"),tr("Piezas"),tr("Base por pieza (g)"),"Subtotal (g)"],...selected.map(m=>[m.name,state.order[m.n],m.cg/100,m.cg*state.order[m.n]/100]),[],[tr("Código"),"Color",tr("Serie"),tr("Base (g)"),tr("Con reserva (g)"),tr("Tengo"),stock?t("Rollos de 1 kg a comprar","1 kg spools to buy"):tr("Rollos de 1 kg desde cero"),...selected.map(m=>m.name+" "+tr("(g base)"))],...calc.rows.map(r=>{const c=colors[r.id];return [c.code,c.name,c.series,r.base/100,r.required/100,r.have?tr("Sí"):"No",r.grossRolls,...selected.map(m=>(m.f[r.id]||0)*state.order[m.n]/100)]}),["Total",calc.pieces+" "+tr("piezas"),state.reserve+tr("% de reserva"),calc.base/100,calc.required/100,"",calc.grossRolls]]
if(calc.incomplete)list.push([tr("Total parcial. Falta negro de Pidgeot.")])
download(language==="en"?"filament-list.csv":"lista-de-filamentos.csv","\ufeff"+list.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(",")).join("\n"),"text/csv;charset=utf-8");toast.success(tr("Lista de materiales exportada"))}
 function exportBackup(){download("pokeball-studio-respaldo.json",JSON.stringify(state,null,2),"application/json");toast.success(tr("Respaldo exportado"))}
 async function importFile(file?:File){if(!file)return;setReadingBackup(true);try{const parsed=validateState(JSON.parse(await file.text()),modelIds,colorIds);setPendingImport(parsed);setBackup(false)}catch(e){toast.error(e instanceof Error?e.message:tr("Respaldo inválido"))}finally{setReadingBackup(false);if(inputFile.current)inputFile.current.value=""}}
 const pages=navigationItems().filter(item=>item.id!=="planner")
 const home=page==="dashboard"
 const themeLabel=light?tr("Activar modo oscuro"):tr("Activar modo claro")
 const saveLabel=saved?tr("Guardado local"):tr("Guardado no disponible")
 const navigation=(tabs=false)=>pages.filter(item=>!tabs||(item.id!=="stock"&&item.id!=="settings"&&item.id!=="remissions"&&item.id!=="requests")).map(({id,label,icon:Icon})=>{
   const active=page===id
   const text=tabs && id==="calculator"?tr("Lote"):tabs && id==="inventory"?tr("Colores"):label
   return <button key={id} title={label} aria-label={label} onClick={()=>id==="remissions"?startDelivery():go(id)}
       aria-current={active?"page":undefined} className={"destination destination-"+id}>
     {active && <motion.span className="selection" layoutId={tabs?"tab-selection":"side-selection"}
       transition={{type:"spring",stiffness:480,damping:40}}/>}
     <Icon size={tabs?22:18} strokeWidth={active?2.3:1.85}/>
     <span className="destination-label">{text}{id==="stock"&&<> <span className="beta-tag">BETA</span></>}</span>
     {id==="calculator"&&calc.pieces>0&&<span className="batch-count">{calc.pieces>99?"99+":calc.pieces}</span>}
   </button>
 })
 const brand=<button className="studio-brand" onClick={()=>go("dashboard")} aria-label="Pokéball Studio">
   <span className="brand-icon"><span/></span><span className="brand-name">Pokéball Studio</span>
 </button>
 return <MotionConfig reducedMotion="user">
 <Toaster theme={light?"light":"dark"} richColors position="bottom-right" offset={{bottom:"var(--tab-space, 24px)",right:24}} mobileOffset={{bottom:"var(--tab-space, 24px)"}}/>
 <div className={compact?"app compact":"app"} data-page={page}>
   <aside className="workspace-sidebar">
     {brand}
     <nav aria-label={tr("Principal")}>{navigation()}</nav>
     <button className="local-backup" aria-label={tr("Datos y respaldo")} title={tr("Datos y respaldo")} onClick={()=>setBackup(true)}>
       <Database size={18}/><span>{tr("Datos y respaldo")}<small>{saveLabel}</small></span>
       <i className={saved?"online":"offline"}/>
     </button>
   </aside>
   <nav className="phone-tabs" aria-label={tr("Principal")}>{navigation(true)}</nav>
   <header className="studio-header">
     <div className="studio-inner">
       <div className="desktop-title">
         <button aria-label={tr("Barra lateral")} title={tr("Barra lateral")} aria-expanded={!compact} onClick={toggleSidebar}><PanelLeft size={19}/></button>
         <strong>{pages.find(item=>item.id===page)?.label}</strong>
       </div>
       {brand}
       <div className="studio-tools">
         <button title={themeLabel} aria-label={themeLabel} onClick={()=>setLight(!light)}>
           <motion.span key={themeLabel} initial={{rotate:-45,scale:.8}} animate={{rotate:0,scale:1}}>
             {light?<Moon size={20}/>:<Sun size={20}/>}
           </motion.span>
         </button>
         <button className="phone-settings" aria-label={tr("Configuración")} aria-current={page==="settings"?"page":undefined} onClick={()=>go("settings")}><Settings size={21}/></button>
         <button className="quick-add" aria-label={tr("Agregar al lote")} onClick={()=>{setQuick(true);setDraft({});setQuickQuery("")}}>
           <Plus size={18}/> <span>{tr("Agregar al lote")}</span>
         </button>
       </div>
     </div>
   </header>
   {!saved&&<div role="alert" className="warning">{tr("Guardado local no disponible. Exporta un respaldo para conservar tus cambios.")}</div>}
   <motion.main key={page} className={home?"home":"main"} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{duration:.18}}>
   <Suspense fallback={loadingPage}>
   {renderedPage!==page ? loadingPage : <>
   {!home&&<div className="page-heading">
     <div><h1>{pageInfo[page][0]} {page==="stock"&&<span className="beta-tag">BETA</span>}</h1><p>{page==="inventory"&&stock?t("Consulta el peso disponible y registra los precios de compra.","View available weight and enter purchase prices."):pageInfo[page][1]}</p></div>
     {page==="inventory"&&<div className="stock-buttons">
       <Button onClick={()=>go("stock")}><Package/>{tr("Inventario")} <span className="beta-tag">BETA</span></Button>
       <Button variant="outline" onClick={()=>go("requests")}><ClipboardList/>{tr("Solicitud de colores")}</Button></div>}
     {page==="catalog"&&calc.pieces>0&&<Button className="desktop-lot" variant="outline" onClick={()=>go("calculator")}><ShoppingCart size={17}/> {tr("Ver lote")} {calc.pieces>0&&"("+calc.pieces+")"}</Button>}{page==="calculator"&&<Button variant="outline" onClick={()=>startDelivery(calc.pieces?"batch":undefined)}><FileText/>{tr("Remisiones")}</Button>}</div>}
   {page==="stock"&&<StockPage key={stockQuery+stockRevision} state={state} setState={setState} params={new URLSearchParams(stockQuery.split("?")[1])}/>}
   {page==="requests"&&<ColorRequest state={state} models={models}/>}
   {page==="remissions"&&<Remissions key={dispatch.key} source={dispatch.source} state={state} setState={setState}
      models={models} exchange={exchange} openPidgeot={()=>openModel(modelById[18])} reset={()=>startDelivery()}/>}
   {page==="dashboard"&&<>
    <section className="studio-cover">
      <LoadingImage className="studio-photo" src={studioImage} alt="" fetchPriority="high"/>
      <div className="studio-intro">
        <div className="studio-kicker">{tr("Pokédex Nacional")}</div>
        <h1>{tr("Diseña tu")} <br/>{tr("próximo lote")}<span>.</span></h1>
        <p>{tr("Elige tus Pokébolas, calcula el filamento y organiza la impresión en tus máquinas.")}</p>
        <div className="studio-actions">
          <Button onClick={()=>go(calc.pieces?"calculator":"catalog")}>
            {calc.pieces?tr("Continuar lote"):tr("Explorar catálogo")} <ArrowRight/>
          </Button>
          <Button variant="outline" onClick={()=>go(calc.pieces?"catalog":"inventory")}>
            {calc.pieces?<Grid2X2/>:<Layers/>}{calc.pieces?tr("Ver catálogo"):tr("Mis filamentos")}
          </Button>
        </div>
      </div>
      <div className="studio-stats">
        <button onClick={()=>go("catalog")}>
          <Grid2X2/><span>{tr("Catálogo")}</span><strong>{entries.length}</strong><small>{sourceModels.filter(m=>m.tier==="Free").length} {tr("modelos gratuitos")}</small>
        </button>
        <button onClick={()=>go("inventory")}>
          <Layers/><span>{tr("Colores disponibles")}</span><strong>{stocked} <em>/ {colorIds.size}</em></strong><small>{ready.length} {tr("modelos con sus colores")}</small>
        </button>
        <button onClick={()=>go("calculator")}>
          <Printer/><span>{tr("Lote actual")}</span><strong>{format(calc.pieces,0)}</strong><small>{selected.length} {selected.length===1?tr("modelo"):tr("modelos diferentes")}</small>
        </button>
        <button onClick={()=>go("history")}>
          <History/><span>{tr("Unidades producidas")}</span><strong>{format(produced,0)}</strong><small>{tr("Ver historial")}</small>
        </button>
      </div>
    </section>
    <div className="main">
    <Button className="mb-4" variant="outline" onClick={()=>startDelivery()}><FileText/>{tr("Remisiones")}</Button>
    <div className="dashboard-grid">
     <Card><CardHeader className="card-heading-row"><div><CardTitle className="card-title">{tr("Lote en preparación")}</CardTitle><CardDescription>{calc.pieces?calc.pieces+" "+tr("piezas ·")+" "+grams(calc.required)+" "+tr("con reserva"):tr("Todavía no tienes diseños en el lote.")}</CardDescription></div><Button variant="ghost" size="sm" onClick={()=>go("calculator")}>{tr("Ver lote")} <ArrowRight size={15}/></Button></CardHeader><CardContent>{selected.length?selected.slice(0,4).map(m=><div className="mini-row" key={m.n}><Photo model={m}/><div><strong>{m.name}</strong><PokemonTypes number={m.n}/><small>{dexNo(m.n)} · {grams(m.cg)} {tr("por pieza")}</small></div><Badge variant="secondary">× {state.order[m.n]}</Badge></div>):<Empty icon={<Package size={26}/>} title={tr("Sin modelos seleccionados")} description={tr("Agrega uno o varios diseños para empezar a calcular.")} action={<Button variant="outline" onClick={()=>{setQuick(true);setDraft({});setQuickQuery("")}}><Plus size={16}/> {tr("Añadir modelo")}</Button>}/>}</CardContent></Card>
     <Card className="overview"><CardHeader><CardTitle className="card-title">{tr("Estado del inventario")}</CardTitle><CardDescription>{tr("Disponibilidad de los 49 colores")}</CardDescription></CardHeader><CardContent><div className="availability"><span>{stocked}<small> / 49</small></span><Badge variant="outline" className="muted">{format(stocked/49*100,0)} %</Badge></div><Progress value={stocked/49*100}/>{ready.length>0&&<Button onClick={showReady}>{tr("Tengo todos los colores ·")} {ready.length} <ArrowRight/></Button>}<Button variant={ready.length?"outline":"default"} onClick={()=>go("inventory")}>{tr("Marcar mis colores")}</Button><small className="muted">{tr("La coincidencia se calcula por color. Comprueba los gramos antes de imprimir.")}</small></CardContent></Card>
    </div>
    <div className="dashboard-grid">
     <Card><CardHeader><CardTitle className="card-title">{tr("Material del lote")}</CardTitle>
       <CardDescription>{calc.missing} {tr("colores por conseguir")}</CardDescription>
     </CardHeader><CardContent>
       <div className="collection-summary">
         <div><span>{tr("Consumo base")}</span><strong>{grams(calc.base)}</strong></div>
         <div><span>{tr("Con reserva del")} {state.reserve} %</span><strong>{grams(calc.required)}</strong></div>
       </div>
       <div className="inline-note"><Info size={16}/>{calc.incomplete?tr("Total parcial. Falta el gramaje de negro de Pidgeot."):tr("Comprueba los gramos disponibles antes de imprimir.")}</div>
       <Button variant="outline" className="full" onClick={()=>go("calculator")}>{tr("Ver calculadora")} <ArrowRight/></Button>
     </CardContent></Card>
     <Card><CardHeader><CardTitle className="card-title">{t("Colección con receta","Collection with recipes")}</CardTitle><CardDescription>{t("Una pieza de cada modelo con receta","One of each model with a recipe")}</CardDescription></CardHeader><CardContent><div className="collection-summary"><div><span>{tr("Consumo con 10 %")}</span><strong>{format(allCalc.required/100000)} kg</strong></div><div><span>{tr("Rollos sin stock previo")}</span><strong>{allCalc.grossRolls}</strong></div><div><span>{tr("Colores necesarios")}</span><strong>{allCalc.rows.length}</strong></div></div><div className="inline-note"><Info size={15}/> {state.pidgeotBlackCg?tr("El negro de Pidgeot usa tu peso personalizado."):tr("El consumo publicado de Pidgeot está incompleto.")}</div><Button className="full" variant="outline" disabled={!availableModels.length} onClick={()=>setBulk(true)}>{tr("Añadir colección")} <Plus size={16}/></Button></CardContent></Card>
    </div>
    </div>
   </>}
   {page==="catalog"&&<>
    <div className="catalog-groups">
      <label>{t("Región de debut","Debut region")}
        <select value={region} onChange={e=>{setRegion(e.target.value);setFamilyFilter(null);setCategory("all")}}>
          <option value="all">{t("Todas","All")}</option>
          {regions.map(r=><option key={r} value={r}>{regionLabel(r)}</option>)}
        </select>
      </label>
      <label>{t("Lugar de aparición","Location")}
        <select value={place} onChange={e=>{setPlace(e.target.value);setFamilyFilter(null)}}>
          <option value="all">{t("Todos","All")}</option>
          {places.map(r=><option key={r.name} value={r.name}>{regionLabel(r.name)}</option>)}
        </select>
      </label>
      <label>{t("Categoría","Category")}
        <select value={kind} onChange={e=>{setKind(e.target.value);setFamilyFilter(null)}}>
          {kinds.map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select>
      </label>
    </div>
    <div className="catalog-search">
      <div className="search"><Search size={17}/><Input value={query} onChange={e=>setQuery(e.target.value)} placeholder={tr("Nombre o número")} aria-label={tr("Buscar Pokémon")}/></div>
      <Button variant="outline" className="filter-toggle" aria-pressed={filtersOpen} aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(!filtersOpen)}><SlidersHorizontal/> {tr("Filtros")}</Button>
      <div className={"filter-fields "+(filtersOpen?"expanded":"")}>
        <label className="locked-toggle">
          <input type="checkbox" checked={showLocked} onChange={e=>changeLockedVisibility(e.target.checked)}/>
          {t("Mostrar bloqueados","Show locked Pokémon")}
        </label>
        {(region==="all"||region==="Kanto")&&<SelectBox label={tr("Acceso al diseño")} value={category} onChange={setCategory} options={[["all",tr("Todos los diseños")],["free",tr("Gratuitos")],["paid",tr("De pago")]]}/>}
        <SelectBox label={tr("Familia")} value={String(familyFilter?.[0]??"all")} onChange={v=>setFamilyFilter(families.find(group=>group[0]===Number(v))??null)}
          options={[["all",tr("Todas las familias")],...visibleFamilies.map(group=>[String(group[0]),tr("Familia de")+" "+modelById[group.find(isVisible)!].name] as [string,string])]}/>
        <SelectBox label={tr("Ordenar modelos")} value={sort} onChange={setSort} options={[["number",tr("N.º Pokédex")],["name",tr("Nombre A–Z")],["weight",tr("Mayor consumo")]]}/>
      </div>
    </div>
    {catalog.slice(0,limit).some(m=>m.n===1026)&&<p className="region-note">{t("* El número de Browt es provisional según N3D.","* Browt’s number is provisional according to N3D.")}</p>}
    {showLocked&&region!=="all"&&previews.some(m=>inScope(m.n))&&<p className="region-note">{t("Los modelos sin receta están bloqueados hasta que se confirmen los filamentos y gramajes.","Models without a recipe are locked until filaments and weights are confirmed.")}</p>}
    {(filterLabels.length>0||availability!=="all"||query)&&<div className="flex flex-wrap gap-2 items-center mb-3">
      {filterLabels.map((t,i)=><Badge variant="secondary" key={i}>{t}</Badge>)}
      <Button size="sm" variant="ghost" onClick={resetFilters}>{tr("Limpiar filtros")} <X/></Button>
    </div>}
<div className="toolbar availability-filters"><div className="segments">{[["all",tr("Todos")],["ready",tr("Listos ·")+" "+ready.filter(m=>inScope(m.n)).length],["one",tr("Falta un color")]].map(([v,t])=><Button key={v} size="sm" aria-pressed={availability===v} variant={availability===v?"default":"outline"} onClick={()=>setAvailability(v)}>{t}</Button>)}</div><Button variant="ghost" size="sm" onClick={()=>go("inventory")}>{tr("Mis colores ·")} {stocked}/49 <ArrowRight/></Button></div>
<div className="result-line"><span aria-live="polite">{catalog.length} {catalog.length===1?t("ficha","entry"):t("fichas","entries")}</span>
   <Button size="sm" variant="outline" onClick={()=>setBulk(true)}><Boxes/> {tr("Acciones de lote")}</Button>
 </div>
    <div className="price-guide"><button onClick={()=>{setSettingsTab("Precios");go("settings")}}><Settings size={16}/> {tr("Configurar precios")}</button>
      {(state.pricing?.currency!=="USD" || Object.values(state.costs??{}).some(r=>r.currency==="MXN")) && <ExchangeNote exchange={exchange}/>}
    </div>
    {catalog.length?<><div className="model-grid">{catalog.slice(0,limit).map(m=>!("f" in m)?
      <Card aria-disabled="true" className="model-card species-card" style={primaryTypeStyle(m.n)} key={m.n}>
        <div className="photo-button">
          <Photo model={m}/><span className="photo-id">{dexNo(m.n)}</span>
          <span className="lock-mark"><LockKeyhole aria-hidden="true" size={22}/></span>
        </div>
        <CardContent>
          <h3 className="model-name">{m.name}</h3>
          <PokemonTypes number={m.n}/>
          <small>{lockedLabel}</small>
        </CardContent>
      </Card>:<Card className="model-card" style={primaryTypeStyle(m.n)} key={m.n}><button className="photo-button" aria-label={tr("Ver")+" "+m.name} onClick={()=>openModel(m)}><Photo model={m}/>{m.tier!=="Unknown"&&<Tier model={m}/>}<span className="photo-id">{dexNo(m.n)}</span></button><CardContent><button className="model-name" onClick={()=>openModel(m)}>{m.name}<ArrowUpRight size={15}/></button><PokemonTypes number={m.n}/><button className={"card-status text-left "+(missing(m).length?"muted":"text-green")} onClick={()=>openModel(m)}>{missing(m).length===0?tr("✓ Tengo todos los colores"):missing(m).length===1?tr("Falta")+" "+(language==="en"?colors[missing(m)[0]].name:colors[missing(m)[0]].es):tr("Faltan")+" "+missing(m).length+" "+tr("colores")}</button><div className="model-meta"><div className="swatches" aria-label={tr("Filamentos")}>{Object.keys(m.n===18?{...m.f,"25":0}:m.f).map(id=><span key={id}><FilamentSample color={colors[id]}/></span>)}</div><span>{grams(m.cg)}{m.n===18&&!state.pidgeotBlackCg?"*":""}</span></div>{stock&&<strong className="stock-capacity">{t("Capacidad","Capacity")} · {capacity(m,stock,state.reserve)} {tr("piezas")}</strong>}<SaleBadge model={m} state={state} exchange={exchange} open={()=>openModel(m)}/><Button className="full" variant={state.order[m.n]?"secondary":"outline"} size="sm" onClick={()=>add(m)}><Plus size={15}/>{state.order[m.n]?tr("Otra ·")+" "+state.order[m.n]+" "+tr("en lote"):tr("Añadir al lote")}</Button></CardContent></Card>)}</div>
      {catalog.length>limit&&<Button className="more-designs" variant="outline" onClick={()=>setLimit(n=>n+48)}>
        {t("Mostrar más","Show more")} · {limit} / {catalog.length}
      </Button>}
    </>:<Card><Empty icon={<Search size={24}/>} title={tr("Sin resultados")} description={tr("Prueba con otro nombre o cambia los filtros.")} action={<Button variant="outline" onClick={resetFilters}>{tr("Limpiar filtros")}</Button>}/></Card>}
   </>}
   {page==="inventory"&&<>
<div className="toolbar"><strong>{stocked} {stock?t("de 49 colores disponibles","of 49 colors available"):tr("de 49 colores marcados")}</strong>{ready.length>0&&<Button onClick={showReady}>{tr("Tengo todos los colores ·")} {ready.length} <ArrowRight/></Button>}</div>
<Card><CardHeader><CardTitle>{tr("Mis colores")}</CardTitle><CardDescription>{stock?t("Pulsa el peso para consultar o agregar rollos de ese color.","Select the weight to view or add spools of that color."):tr("Registra el precio y peso neto de cada rollo para cotizar. Marcar un color solo indica que lo tienes.")}</CardDescription></CardHeader><CardContent>
     <div className="toolbar inventory-toolbar"><div className="search"><Search size={17}/><Input value={invQuery} onChange={e=>setInvQuery(e.target.value)} placeholder={tr("Color, nombre o código")} aria-label={tr("Buscar filamento")}/></div><div className="filters"><SelectBox value={invSeries} onChange={setInvSeries} label={tr("Serie")} options={[["all",tr("Todas las series")],["PLA Matte","PLA Matte"],["PLA Basic","PLA Basic"]]}/><SelectBox value={invStatus} onChange={setInvStatus} label={tr("Existencias")} options={[["all",tr("Todos los estados")],["in",tr("Sí tengo")],["empty",tr("No tengo")]]}/></div></div>
<div className="filaments">{inventory.map(([id,c])=><div className="filament" key={id}><FilamentSample color={c} count={recipesByColor[id].length}>
  <FilamentModels id={id} recipes={recipesByColor[id]} openModel={openModel}/>
</FilamentSample><RollCost id={id} exchange={exchange} state={state} setState={setState}/>{control(id)}<details><summary>{tr("Dónde comprar")}</summary><ShopLinks color={c}/></details></div>)}</div>
     {!inventory.length&&<Empty icon={<Search size={25}/>} title={tr("Sin coincidencias")} description={tr("Cambia los filtros de inventario.")}/>}
    </CardContent></Card>
   </>}
   {page==="calculator"&&<>
    {!calc.pieces?<Card><Empty icon={<Package size={26}/>} title={tr("Tu lote está vacío")} description={tr("Elige modelos y cantidades para calcular los materiales.")} action={<div className="flex flex-wrap gap-2 justify-center">
      <Button onClick={()=>{setQuick(true);setDraft({});setQuickQuery("")}}><Plus/> {tr("Agregar modelos")}</Button>
      <Button variant="outline" onClick={()=>go("catalog")}>{tr("Explorar catálogo")}</Button>
      <Button variant="ghost" onClick={()=>setBulk(true)}>{t("Colección con receta","Collection with recipes")}</Button>
    </div>}/></Card>:<>
    <section className="lot-snapshot">
      <div aria-live="polite"><strong>{calc.pieces} {calc.pieces===1?tr("pieza"):tr("piezas")}</strong>
       <strong>{grams(calc.required)} {calc.incomplete?tr("parciales"):tr("con reserva")}</strong></div>
      {blockers}
      {!calc.missing&&<span className="text-green">{tr("✓ Tienes todos los colores")}</span>}
      <a href="#summary" onClick={e=>{e.preventDefault();document.getElementById("summary")?.scrollIntoView()}}>{tr("Ver resumen y registrar")} <ArrowRight size={16}/></a>
    </section>
    <div className="calc-layout">
     <div className="calc-main">
      <Card><CardHeader className="card-heading-row"><div><CardTitle className="card-title">{tr("Lote mixto")}</CardTitle><CardDescription>{selected.length} {selected.length===1?tr("modelo"):tr("modelos")} · {format(calc.pieces,0)} {calc.pieces===1?tr("pieza"):tr("piezas")}</CardDescription></div><Button size="sm" onClick={()=>{setQuick(true);setDraft({});setQuickQuery("")}}><Plus size={16}/> {tr("Agregar modelos")}</Button></CardHeader><CardContent>
        <div className="order-list">{selected.map(m=><div className="order-item" key={m.n}><button className="order-img" onClick={()=>openModel(m)} aria-label={tr("Ver")+" "+m.name}><Photo model={m}/></button><div className="order-info"><strong>{m.name}</strong><PokemonTypes number={m.n}/><small>{dexNo(m.n)} · {grams(m.cg)} {tr("/ u")}</small></div><Qty label={m.name} value={state.order[m.n]} onChange={n=>changeQuantity(m.n,n)}/><strong className="order-weight">{grams(m.cg*state.order[m.n])}</strong><Button variant="ghost" size="icon" aria-label={tr("Quitar")+" "+m.name} onClick={()=>changeQuantity(m.n,0)}><Trash2 size={16}/></Button></div>)}</div>
        {selected.length>0&&<div className="flex justify-between gap-2 mt-4"><Button size="sm" variant="ghost" onClick={()=>setConfirm("clear")}><Trash2 size={15}/> {tr("Vaciar lote")}</Button><Button variant="ghost" size="sm" onClick={()=>go("catalog")}>{tr("Ver catálogo")} <ArrowRight size={15}/></Button></div>}
      </CardContent></Card>
<Card><CardHeader><CardTitle>{tr("Consumo por modelo")}</CardTitle><CardDescription>{tr("Despliega cada modelo para consultar los gramos por color antes de la reserva.")}</CardDescription></CardHeader><CardContent>{selected.map(m=><details key={m.n} className="breakdown"><summary>{m.name} · {state.order[m.n]} × {grams(m.cg)} = {grams(m.cg*state.order[m.n])}</summary>{Object.entries(m.f).map(([id,v])=><div key={id}><FilamentSample color={colors[id]}/> {colors[id].name}<strong>{grams(v*state.order[m.n])}</strong></div>)}</details>)}{!selected.length&&tr("Sin modelos seleccionados")}</CardContent></Card>
      <Card><CardHeader><CardTitle className="card-title">{tr("Filamento por color")}</CardTitle><CardDescription>{stock?t("Rollos a comprar tras descontar el peso disponible.","Spools to buy after available stock."):tr("Suma de todos los modelos. Los rollos se calculan desde cero por color.")}</CardDescription></CardHeader><CardContent>{calc.rows.length?<><div className="table-scroll"><Table><TableHeader><TableRow><TableHead>{tr("Color / SKU")}</TableHead><TableHead>Base</TableHead><TableHead>{tr("Requerido")}</TableHead><TableHead>{tr("Mi inventario")}</TableHead><TableHead>{tr("Rollos")}</TableHead><TableHead>{tr("Compra")}</TableHead></TableRow></TableHeader><TableBody>{calc.rows.map(r=>{const c=colors[r.id];return <TableRow key={r.id}><TableCell><div className="color-cell"><FilamentSample color={c}/><div><strong>{c.name}</strong><small>{c.code} · {c.series}</small></div></div></TableCell><TableCell>{grams(r.base)}</TableCell><TableCell className="tabular font-medium">{grams(r.required)}</TableCell><TableCell>{control(r.id)}</TableCell><TableCell><Badge variant="outline">{r.grossRolls}</Badge></TableCell><TableCell><ShopLinks color={c}/></TableCell></TableRow>})}</TableBody></Table></div><div className="inline-note"><Info size={16}/> {tr("Rollos de 1 kg por color. Los pesos pueden variar con los parámetros de laminado y las purgas.")}</div></>:<Empty icon={<Layers size={24}/>} title={tr("Sin materiales calculados")} description={tr("Agrega un modelo para ver el desglose.")}/>}</CardContent></Card>
     </div>
     <div id="summary" className="calc-summary">
      <Card className="summary-card"><CardHeader><CardTitle className="card-title">{tr("Resumen de producción")}</CardTitle><CardDescription>{tr("Estimación en tiempo real")}</CardDescription></CardHeader><CardContent>
       <div className="reserve"><ReserveControl value={state.reserve} onChange={reserve=>setState(s=>({...s,reserve}))}/><div className="presets">{[0,5,10,15,20].map(n=><Button key={n} size="sm" aria-pressed={state.reserve===n} variant={state.reserve===n?"default":"outline"} onClick={()=>setState(s=>({...s,reserve:n}))}>{n}%</Button>)}</div></div>
       <div className="summary-lines"><div><span>{tr("Consumo base")}</span><strong>{grams(calc.base)}</strong></div><div><span>{tr("Reserva")}</span><strong>{grams(calc.required-calc.base)}</strong></div><div className="total-line"><span>{tr("Total requerido")}</span><strong>{grams(calc.required)}</strong></div><div><span>{tr("Colores faltantes")}</span><strong>{calc.missing}</strong></div><div><span>{tr("Colores utilizados")}</span><strong>{calc.rows.length}</strong></div></div>
       <div className="roll-total"><ShoppingCart size={21}/><div><span>{stock?t("Rollos a comprar","Spools to buy"):tr("Rollos desde cero")}</span><strong>{calc.grossRolls} <small>{tr("de 1 kg")}</small></strong></div></div>
<p className="small muted">{stock?t("Se excluyen los rollos en uso externo.","Excludes spools in external use."):tr("Sin descontar gramos disponibles. Verifica el peso de cada rollo antes de imprimir.")}</p>

       {calc.incomplete&&<div className="warning"><AlertTriangle size={17}/><span>{tr("Pidgeot no incluye el peso de negro en N3D. El total es parcial. Abre Pidgeot y registra el peso del negro obtenido de tu laminador para completar el cálculo.")}</span></div>}
       {calc.pieces>0&&<div className={"coverage "+(calc.missing?"warn":"ok")}>{calc.missing?<AlertTriangle size={18}/>:<CheckCircle2 size={18}/>}<span>{calc.missing?calc.missing+" "+(stock?t("colores con material insuficiente","colors with insufficient stock"):tr("colores sin marcar")):tr("Tienes todos los colores")}</span></div>}
       {blockers}
       <Button className="full" variant="outline" onClick={()=>go("requests")}><ClipboardList/>{tr("Solicitud de colores")}</Button>
       <Button className="full" variant="outline" onClick={()=>startDelivery("batch")}><FileText/>{tr("Remisiones")}</Button>
       <Button className="full" variant="outline" disabled={!calc.pieces} onClick={exportCSV}><ArrowDownToLine size={16}/> {tr("Descargar lista CSV")}</Button>
       <Button className="full" disabled={!calc.pieces||(!stock&&!!calc.missing)||calc.incomplete} onClick={()=>setConfirm("production")} data-action="production"><Check size={16}/> {tr("Registrar producción")}</Button>
<p className="micro muted">{stock?t("Revisa el consumo por rollo antes de confirmar el descuento.","Review spool usage before confirming deductions."):tr("Registrar guarda el consumo estimado y vacía el lote. Tus colores siguen marcados.")}</p>
      </CardContent></Card>
     </div>
    </div></>}
   </>}
   {page==="settings"&&<div className="settings-page">
     <div className="language-panel">
       <h2><Languages size={20}/>{tr("Idioma")}</h2>
       <div role="group" aria-label={tr("Idioma")}>
         {(["es","en"] as const).map(code=><Button key={code} lang={code} variant={locale===code?"default":"outline"}
           aria-pressed={locale===code} onClick={()=>selectLanguage(code)}>{code==="es"?"Español":"English"}</Button>)}
       </div>
     </div>
     <div className="plan-tabs">{(["Precios","Calendario","Preferencias"] as const).map(tab=>
       <Button key={tab} variant={tab===settingsTab?"default":"outline"} aria-pressed={tab===settingsTab} onClick={()=>setSettingsTab(tab)}>{tr(tab)}</Button>)}</div>
     {settingsTab==="Precios"&&<PriceSettings state={state} setState={setState} exchange={exchange} inventory={()=>go("inventory")}/>}
     {settingsTab==="Preferencias"&&<section className="preferences">
       <h2>{tr("Producción y aplicación")}</h2>
       <StockSwitch state={state} setState={setState}/>
       <ReserveControl value={state.reserve} onChange={reserve=>setState(s=>({...s,reserve}))}/>
       <Button variant="outline" onClick={()=>setLight(!light)}>{light?<Moon/>:<Sun/>}{themeLabel}</Button>
       <Button variant="outline" onClick={()=>setBackup(true)}><Database/>{tr("Datos y respaldo")}</Button>
     </section>}
     {settingsTab==="Calendario"&&<div className="planner">
       <WorkshopSettings tab={settingsTab} w={state.workshop??defaults} change={workshop=>setState(s=>({...s,workshop}))}/>
     </div>}
   </div>}
   {page==="history"&&<>
    <Button className="mb-4" onClick={()=>startDelivery()}><FileText/>{tr("Remisiones")}</Button>
    <div className="metrics three"><Metric label={tr("Movimientos")} value={state.movements.length} sub={tr("Hasta 500 registros locales")} icon={<History size={18}/>}/><Metric label={tr("Unidades producidas")} value={produced} sub={tr("En los movimientos conservados")} icon={<Printer size={18}/>}/><Metric label={tr("Mis colores")} value={stocked} sub={tr("De 49 referencias")} icon={<Layers/>}/></div>
    <Card><CardHeader className="card-heading-row"><div><CardTitle className="card-title">{tr("Actividad reciente")}</CardTitle><CardDescription>{stock?t("Entradas, ajustes de peso y producción de Pokébolas.","Spool additions, weight adjustments and Poké Ball production."):tr("Los consumos son estimaciones con reserva. El historial anterior se conserva.")}</CardDescription></div><Button variant="outline" onClick={exportBackup}><ArrowDownToLine size={16}/> {tr("Respaldo")}</Button></CardHeader><CardContent>{state.movements.length?state.movements.map(m=><details className="movement" key={m.id}><summary><div className="movement-icon">{m.pieces?<Printer size={18}/>:<Layers size={18}/>}</div><div><strong>{m.title}{m.pieces?" · "+m.pieces+" "+tr("piezas"):""}</strong><small>{new Date(m.date).toLocaleString(tr("es-MX"))} · {Object.keys(m.changes).length} {tr("colores")}</small></div><strong className={Object.values(m.changes).reduce((a,b)=>a+b,0)<0?"text-amber":"text-green"}>{Object.values(m.changes).reduce((a,b)=>a+b,0)>0?"+":""}{grams(Object.values(m.changes).reduce((a,b)=>a+b,0))}</strong><ChevronsUpDown size={16}/></summary>{(m.delivery||m.recipes)&&<Button variant="outline" onClick={()=>startDelivery(m)}><FileText/>{tr("Remisiones")}</Button>}{m.spoolChanges&&<p className="small">{Object.entries(m.spoolChanges).map(([id,n])=>rollName(id)+" · "+(n>0?"+":"")+grams(n)).join(" / ")}</p>}<div className="movement-colors">{Object.entries(m.changes).map(([id,n])=><div key={id}><FilamentSample color={colors[id]}/><span>{colors[id].name}</span><strong>{n>0?"+":""}{grams(n)}</strong></div>)}</div></details>):<Empty icon={<History size={26}/>} title={tr("Aún no hay movimientos")} description={tr("Registra una entrada de filamento o una producción para iniciar tu historial.")} action={<Button variant="outline" onClick={()=>go("inventory")}>{tr("Ir a inventario")}</Button>}/>}</CardContent></Card>
   </>}
   <footer className={home?"home-footer":""}>Pokéball Studio <span>·</span> {tr("Datos de modelos y consumo de")} <a href="https://www.n3dmelbourne.com/designs" target="_blank" rel="noreferrer">N3D Melbourne</a> <span>·</span> {tr("28 dic 2026")}</footer>
   </>}
   </Suspense>
  </motion.main>
 <Dialog open={bulk} onOpenChange={setBulk}><DialogContent>
   <DialogHeader><DialogTitle>{tr("Acciones de lote")}</DialogTitle><DialogDescription>{page==="catalog"?t("Se añadirá una pieza de cada modelo con receta que coincida con los filtros y falte en tu lote, incluidas las páginas siguientes.","Add one of each matching model with a recipe missing from your batch, including later pages."):tr("Se añadirá una pieza de cada modelo que aún falta en tu lote. Se incluyen los modelos con receta, incluso si hay filtros activos.")}</DialogDescription></DialogHeader>
   <Button variant="outline" disabled={!freeModels.length} onClick={()=>fillOrder("free")}>{tr("Añadir gratuitos ·")} {freeModels.length} {tr("modelos")}</Button>
   <Button disabled={!availableModels.length} onClick={()=>fillOrder("all")}>{tr("Añadir todos ·")} {availableModels.length} {tr("modelos")}</Button>
 </DialogContent></Dialog>
 <Dialog open={review} onOpenChange={setReview}><DialogContent className="review-dialog">
   <DialogHeader><DialogTitle>{tr("Colores del lote")}</DialogTitle><DialogDescription>{stock?t("Revisa los gramos faltantes, incluida la reserva.","Check shortages including reserve."):tr("Marca los colores que tienes y comprueba los gramos antes de imprimir.")}</DialogDescription></DialogHeader>
   {calc.rows.filter(r=>!r.have).map(r=><div className="flex items-center justify-between gap-2" key={r.id}>
     <div className="color-cell"><FilamentSample color={colors[r.id]}/><div><strong>{(language==="en"?colors[r.id].name:colors[r.id].es)}</strong><small>{colors[r.id].code} · {r.id==="25"&&calc.incomplete?tr("Peso parcial"):grams(stock?r.shortage:r.required)}</small></div></div>{control(r.id)}
   </div>)}
   {!calc.missing&&<p role="status">{tr("Tienes todos los colores.")}</p>}
   <Button onClick={()=>setReview(false)}>{tr("Volver al lote")}</Button>
 </DialogContent></Dialog>
 <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
  {detail&&<DialogContent className="detail-dialog" style={primaryTypeStyle(detail.n)}>
    <div className="product-scroll" ref={detailScroll}>
      <div className="detail-top">
        <div className="product-hero">
          <ModelPreview model={detail}/>
          <Tier model={detail}/>
        </div>
        <div className="product-info">
          <div className="product-meta"><PokemonTypes number={detail.n}/><span>{dexNo(detail.n)}</span></div>
          <DialogTitle>{detail.name}</DialogTitle>
          <p className="catalog-caption">{regionLabel(species[detail.n].region)} · {kinds.find(k=>k[0]===species[detail.n].kind)?.[1]}</p>
          <DialogDescription className="sr-only">{tr("Ficha del modelo y consumo por unidad.")}</DialogDescription>
          <dl className="product-stats">
            <div>
              <dt>{detail.n===18&&!state.pidgeotBlackCg?tr("Peso parcial"):tr("Peso por pieza")}</dt>
              <dd>{grams(detail.cg)}</dd>
            </div>
            <div>
              <dt>{tr("Colores necesarios")}</dt>
              <dd>{Object.keys(detail.f).length}
                <span className="product-samples">
                  {Object.entries(detail.f).sort((a,b)=>b[1]-a[1]).map(([id])=><FilamentSample key={id} color={colors[id]}/>)}
                </span>
              </dd>
            </div>
          </dl>
          {stock&&<strong className="stock-capacity">{t("Capacidad con reserva","Capacity with reserve")} · {capacity(detail,stock,state.reserve)} {tr("piezas")}</strong>}
          <div className="product-links">
            <ModelDownload model={detail}/>
            <a href={detail.url} target="_blank" rel="noreferrer">{tr("Ver diseño en N3D")} <ExternalLink size={14}/></a>
            {detail.maker&&<a href={detail.maker} target="_blank" rel="noreferrer">{tr("Abrir MakerWorld")} <ExternalLink size={14}/></a>}
          </div>
        </div>
      </div>
      <div className="detail-family">
        <div className="family-heading">
          <h3>{tr("Familia evolutiva")}</h3>
          <button aria-label={tr("Ver familia en catálogo")} onClick={()=>{setRegion("all");setKind("all");setPlace("all");setAvailability("all");setFamilyFilter(families.find(g=>g.includes(detail.n))||[detail.n]);setCategory("all");setQuery("");setDetailOpen(false);go("catalog")}}>
            {tr("Ver familia")} <ArrowRight size={15}/>
          </button>
        </div>
        <div className="family-options">
          {(families.find(g=>g.includes(detail.n))||[detail.n]).filter(isVisible).map(n=>
            <button key={n} aria-pressed={n===detail.n} disabled={!hasRecipe(modelById[n])}
              aria-label={hasRecipe(modelById[n])?undefined:modelById[n].name+" · "+lockedLabel}
              onClick={()=>{if(n!==detail.n)openModel(modelById[n])}}>
              <span aria-hidden="true"><Photo model={modelById[n]}/></span>{modelById[n].name}
              {!hasRecipe(modelById[n])&&<LockKeyhole size={15} aria-hidden="true"/>}
            </button>)}
        </div>
      </div>
  <SaleDetail model={detail} state={state} setState={setState} exchange={exchange}/>
  {detail.n===18&&<><div className="warning"><AlertTriangle size={17}/> {tr("N3D omite el peso del negro.")} {state.pidgeotBlackCg?tr("Se usa tu peso personalizado."):tr("Total parcial.")}</div><div className="field"><Label htmlFor="blackWeight">{tr("Negro por pieza (g) según tu laminador")}</Label><div className="flex gap-2"><Input id="blackWeight" type="number" step=".01" min=".01" placeholder={tr("Peso por confirmar")} value={blackWeight} onChange={e=>setBlackWeight(e.target.value)}/><Button variant="outline" disabled={!Number.isFinite(Number(blackWeight))||Number(blackWeight)<.01||Number(blackWeight)>100000} onClick={()=>{const cg=Math.round(Number(blackWeight)*100);setState(s=>({...s,pidgeotBlackCg:cg}));toast.success(tr("Peso personalizado guardado"))}}>{tr("Guardar")}</Button></div></div></>}{detail.n===58&&<div className="warning"><AlertTriangle size={17}/> {tr("N3D indica acceso gratuito y también muestra un aviso de pago. Consulta MakerWorld.")}</div>}
<div className="small">{missing(detail).length?tr("Te falta ·")+" "+missing(detail).map(id=>(language==="en"?colors[id].name:colors[id].es)).join(", "):tr("✓ Tienes todos los colores")}</div>  <div className="detail-materials"><Label>{tr("Materiales por unidad")}</Label>{Object.entries(detail.f).sort((a,b)=>b[1]-a[1]).map(([id,cg])=><div key={id} className="detail-color"><div className="color-cell"><FilamentSample color={colors[id]}/><div><strong>{colors[id].name}</strong><small>{colors[id].series} · {colors[id].code}</small></div></div><strong>{grams(cg)}</strong><div>{control(id)}<ShopLinks color={colors[id]}/></div></div>)}</div>
    </div>
    <footer className="product-actions">
      <div className="product-total">
        {detail.n===18&&!state.pidgeotBlackCg?tr("Peso parcial"):tr("Peso total")}
        <strong>{grams(detail.cg*detailQty)}</strong>
      </div>
      <Qty value={detailQty} onChange={setDetailQty} label={detail.name}/>
      <Button onClick={()=>{add(detail,detailQty);setDetailOpen(false);go("calculator")}}>
        {tr("Añadir al lote")}
        {detailQty>1&&<small>{grams(detail.cg*detailQty)}{detail.n===18&&!state.pidgeotBlackCg?" · "+tr("Peso parcial"):""}</small>}
      </Button>
    </footer>
  </DialogContent>}
 </Dialog>
<Dialog open={quick} onOpenChange={setQuick}><DialogContent className="quick-dialog"><DialogHeader><DialogTitle>{tr("Añadir varios modelos")}</DialogTitle><DialogDescription>{tr("Selecciona las Pokébolas y ajusta las piezas. Puedes seguir buscando sin perder tu selección.")}</DialogDescription></DialogHeader><Input value={quickQuery} onChange={e=>setQuickQuery(e.target.value)} placeholder={tr("Nombre o número")} aria-label={tr("Buscar para añadir")}/><div className="quick-list">{models.filter(m=>normalize(m.name).includes(normalize(quickQuery))||baseNumber(m.n)===Number(normalize(quickQuery))).sort((a,b)=>Number(!!draft[b.n])-Number(!!draft[a.n])).map(m=><div key={m.n} className={"quick-row "+(draft[m.n]?"chosen":"")}><button className="flex flex-1 gap-3 items-center text-left" aria-pressed={!!draft[m.n]} onClick={()=>setDraft(d=>({...d,[m.n]:d[m.n]?0:1}))}><Photo model={m}/><span className="flex-1">{m.name}<PokemonTypes number={m.n}/><small>{dexNo(m.n)} · {grams(m.cg)}</small></span>{draft[m.n]?<Check size={16}/>:<Plus size={16}/>}</button>{!!draft[m.n]&&<Qty label={m.name} value={draft[m.n]} onChange={q=>setDraft(d=>({...d,[m.n]:q}))}/>}</div>)}</div><div className="quick-footer"><strong>{Object.values(draft).reduce((a,b)=>a+b,0)} {tr("piezas ·")} {grams(models.reduce((a,m)=>a+m.cg*(draft[m.n]||0),0))} base</strong><Button disabled={!Object.values(draft).some(Boolean)} onClick={()=>{const order={...state.order};for(const [id,q] of Object.entries(draft))if(q){order[id]=(order[id]||0)+q;if(order[id]>9999)return toast.error(tr("Máximo 9999 piezas por modelo"))}setState({...state,order});setQuick(false);go("calculator")}}>{tr("Añadir al lote")}</Button></div></DialogContent></Dialog>

 <Dialog open={!!confirm} onOpenChange={o=>{if(!o)setConfirm(null)}}>{stock&&confirm==="production"?
   <StockProduction state={state} models={models} rate={exchange.fx?.rate} close={()=>setConfirm(null)} review={viewRolls}
    done={next=>{setState(next);setConfirm(null);toast.success(tr("Producción registrada"))}}/>:<DialogContent><DialogHeader><DialogTitle>{confirm==="clear"?tr("Vaciar lote"):tr("Registrar producción")}</DialogTitle><DialogDescription>{confirm==="clear"?tr("Se quitarán todos los modelos de la calculadora. Tu inventario permanece intacto."):language==="en"?`Record ${grams(calc.required)} of estimated material usage, including a ${state.reserve}% reserve? Your batch of ${calc.pieces} units will be saved and your colors will stay marked.`:`Se registrarán ${grams(calc.required)} de consumo estimado, incluida la reserva del ${state.reserve} %. El lote de ${calc.pieces} piezas se guardará sin cambiar tus colores.`}</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={()=>setConfirm(null)}>{tr("Cancelar")}</Button><Button variant={confirm==="clear"?"destructive":"default"} onClick={()=>{if(confirm==="clear"){setState(s=>({...s,order:{}}));toast.success(tr("Lote vaciado"))}else{try{const next=registerProduction(state,models,exchange.fx?.rate);setState(next);toast.success(tr("Producción registrada"))}catch(e){toast.error(e instanceof Error?e.message:tr("No se pudo registrar"))}}setConfirm(null)}}>{confirm==="clear"?tr("Vaciar lote"):tr("Confirmar consumo")}</Button></DialogFooter></DialogContent>}</Dialog>
 <Dialog open={backup} onOpenChange={setBackup}><DialogContent><DialogHeader><DialogTitle>{tr("Datos y respaldo")}</DialogTitle><DialogDescription>{tr("Inventario, precios, configuración de taller, lote e historial se guardan en este navegador. Exporta tus datos para restaurarlos en otro dispositivo.")}</DialogDescription></DialogHeader><Button variant="outline" onClick={exportBackup}><ArrowDownToLine size={17}/> {tr("Descargar respaldo JSON")}</Button><Button variant="outline" disabled={readingBackup} aria-busy={readingBackup} onClick={()=>inputFile.current?.click()}><Upload size={17}/> {readingBackup?tr("Leyendo respaldo…"):tr("Importar respaldo JSON")}</Button></DialogContent></Dialog>
 <input ref={inputFile} type="file" accept=".json,application/json" hidden onChange={e=>void importFile(e.target.files?.[0])}/>
 <Dialog open={!!pendingImport} onOpenChange={o=>{if(!o)setPendingImport(null)}}><DialogContent><DialogHeader><DialogTitle>{tr("Restaurar respaldo")}</DialogTitle><DialogDescription>{tr("Esto reemplazará el inventario, los precios, la configuración, el lote y el historial actuales con los datos del archivo. Puedes exportar primero un respaldo de tu estado actual.")}</DialogDescription></DialogHeader><Button variant="outline" onClick={exportBackup}>{tr("Exportar datos actuales")}</Button><DialogFooter><Button variant="outline" onClick={()=>setPendingImport(null)}>{tr("Cancelar")}</Button><Button onClick={()=>{if(pendingImport){setState(pendingImport);setPendingImport(null);toast.success(tr("Respaldo restaurado"))}}}>{tr("Restaurar")}</Button></DialogFooter></DialogContent></Dialog>
 </div></MotionConfig>
}
export default App
