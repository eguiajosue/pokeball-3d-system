import { Settings } from "lucide-react"
import { ExchangeNote, PriceSettings, RollCost, SaleBadge, SaleDetail, useExchange } from "./components/Pricing"
import { FilamentSample } from "@/components/FilamentSample"
import { defaults } from "@/lib/workshop"
import studioImage from "./data/studio.webp"
import { lazy, Suspense, useDeferredValue } from "react"
import { LoadingImage, PageSkeleton } from "@/components/Loading"
import { ModelDownload } from "@/components/ModelDownload"
import { AppliedColors, ColorOptions, pairs } from "@/components/ColorOptions"
import { planColors } from "@/lib/substitutions"
import { PokemonTypes, primaryTypeStyle } from "@/components/PokemonTypes"
import {motion, MotionConfig} from "motion/react"
import {Sun, Moon, Maximize2} from "lucide-react"
import {Toaster} from "sonner"
import {useEffect,useMemo,useRef,useState,type ReactNode} from "react"
import {LayoutDashboard,Grid2X2,Layers,Calculator,History,Search,Plus,Minus,ArrowUpRight,ArrowRight,ArrowDownToLine,Upload,Package,Boxes,AlertTriangle,Check,Trash2,Settings2,ExternalLink,ChevronsUpDown,ShoppingCart,X,Menu,ChevronRight,Info,Database,Printer,SlidersHorizontal,CheckCircle2} from "lucide-react"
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

const Planner = lazy(() => import("@/components/Planner")
  .then(module => ({default:module.Planner}))
  .catch(() => ({default: () => <div role="alert">No se pudo abrir el planificador. <Button onClick={()=>location.reload()}>Reintentar</Button></div>})))

const WorkshopSettings = lazy(()=>import("@/components/Planner").then(module=>({default:module.WorkshopSettings})).catch(()=>({default:()=> <Button onClick={()=>location.reload()}>Reintentar carga del taller</Button>})))

type Page="dashboard"|"catalog"|"inventory"|"calculator"|"planner"|"history"|"settings"
const nav=[{id:"dashboard",label:"Inicio",icon:LayoutDashboard},{id:"catalog",label:"Catálogo",icon:Grid2X2},{id:"inventory",label:"Filamentos",icon:Layers},{id:"calculator",label:"Calculadora",icon:Calculator},{id:"planner",label:"Placas y AMS",icon:Printer},{id:"history",label:"Historial",icon:History},{id:"settings",label:"Configuración",icon:Settings}] as const
const pageInfo:Record<Page,[string,string]>={dashboard:["Panel de control","Planifica tu próxima impresión y controla tus materiales."],catalog:["Catálogo de Pokébolas","151 modelos de Kanto · Selecciona diseños para tu producción."],inventory:["Inventario de filamentos","Marca los colores que tienes para descubrir qué modelos puedes imprimir."],calculator:["Calculadora de producción","Combina modelos y calcula materiales, faltantes y rollos."],planner:["Planificación por placas","Distribuye el pedido entre máquinas y calcula la entrega según tus turnos."],settings:["Configuración","Define cómo cotizar tus Pokébolas y organiza el taller."],history:["Historial de movimientos","Consulta los lotes registrados y sus consumos estimados."]}
const storageKey="pokeball-studio-v2"
function loadState():State {try{const s=localStorage.getItem(storageKey)??localStorage.getItem("pokeball-studio-v1");return s?validateState(JSON.parse(s),modelIds,colorIds):initialState}catch{return initialState}}
function pageFromHash():Page{const p=location.hash.replace(/^#\/?/,"");return nav.some(n=>n.id===p)?p as Page:"dashboard"}
function download(name:string,content:string,mime:string){const url=URL.createObjectURL(new Blob([content],{type:mime}));const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function SelectBox({value,onChange,options,label,className=""}:{value:string;onChange:(v:string)=>void;options:[string,string][];label:string;className?:string}){return <Select value={value} onValueChange={onChange}><SelectTrigger aria-label={label} className={"select-box "+className}><SelectValue/></SelectTrigger><SelectContent>{options.map(([v,t])=><SelectItem key={v} value={v}>{t}</SelectItem>)}</SelectContent></Select>}
const external=(url:string,label:string)=> <a href={url} target="_blank" rel="noreferrer" className="shop-link">{label}<ArrowUpRight size={12}/></a>
function ShopLinks({color:c}:{color:Color}){return <div className="shop-links">{external(c.url,"Bambu Lab USA · "+c.kind)}{external(c.bb||c.search,c.bb?"Best Buy USA":"Buscar en Best Buy USA")}</div>}
function Photo({model,className=""}:{model:Model;className?:string}){
 const [src,setSrc]=useState<string|null>()
 useEffect(()=>{let active=true;setSrc(undefined);loadImage(model.n).then(v=>{if(active)setSrc(v)}).catch(()=>{if(active)setSrc(null)});return()=>{active=false}},[model.n])
 return <LoadingImage className={"model-image "+className} failed={src===null} src={src??undefined} alt={"Pokébola de "+model.name} loading="lazy"/>
}
function FilamentModels({id, recipes, planned, openModel}: {
  id: string
  recipes: Model[]
  planned: Record<number,Model>
  openModel: (model: Model) => void
}) {
  const [query,setQuery] = useState("")
  const term = normalize(query.trim().replace(/^#/,""))
  const matches = recipes.filter(m => normalize(m.name).includes(term) || dexNo(m.n).slice(1).startsWith(term) || String(m.n).startsWith(term))
  return <section className="filament-models">
    <h3>Pokémon que usan este filamento <span>{recipes.length}</span></h3>
    <p>Consumo por Pokébola según la receta original.</p>
    {recipes.length > 6 && <Input type="search" placeholder="Buscar por nombre o número" aria-label="Buscar Pokémon por filamento"
      value={query} onChange={event=>setQuery(event.target.value)}/>}
    <div className="filament-list">
      {matches.map(m => {
        const replacement = planned[m.n].substitutions?.find(item=>item.from===id)
        const cg = m.f[id]
        return <button key={m.n} onClick={()=>openModel(m)}>
          <Photo model={m}/>
          <span><small>{dexNo(m.n)}</small><strong>{m.name}</strong>
            {replacement && <small>Sustitución activa · {colors[replacement.target].name}</small>}
          </span>
          <span>{cg == null ? "Sin peso" : grams(cg)}</span>
          <ChevronRight size={16} aria-hidden="true"/>
        </button>
      })}
      {!matches.length && <p role="status">Sin coincidencias para este filamento.</p>}
    </div>
  </section>
}
function ModelPreview({model}:{model:Model}) {
 const [open,setOpen]=useState(false)
 return <>
   <button className="model-preview" aria-label={"Ampliar imagen de "+model.name} onClick={()=>setOpen(true)}>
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
function Qty({value,onChange,label}:{value:number;onChange:(n:number)=>void;label:string}){return <div className="qty"><Button size="icon" variant="ghost" title="Restar una unidad" aria-label={"Restar "+label} disabled={value<=1} onClick={()=>onChange(value-1)}><Minus size={14}/></Button><Input aria-label={"Cantidad de "+label} type="number" min="1" max="9999" value={value} onChange={e=>{const n=Number(e.target.value);if(Number.isInteger(n)&&n>=1&&n<=9999)onChange(n)}}/><Button size="icon" variant="ghost" title="Sumar una unidad" aria-label={"Sumar "+label} disabled={value>=9999} onClick={()=>onChange(value+1)}><Plus size={14}/></Button></div>}
function App(){
 const [light,setLight]=useState(()=>{
   try { return localStorage.getItem("studio-theme")==="light" }
   catch { return false }
 })
 useEffect(()=>{
   const theme=light?"light":"dark"
   document.documentElement.dataset.theme=theme
   document.querySelector('meta[name="theme-color"]')?.setAttribute("content",light?"#f6f7fa":"#111113")
   try {localStorage.setItem("studio-theme",theme)} catch {toast.error("No se pudo guardar el tema")}
 },[light])
 const [filtersOpen,setFiltersOpen]=useState(false)
 const [bulk,setBulk]=useState(false)
 const [review,setReview]=useState(false)
 const exchange=useExchange()
 const [settingsTab,setSettingsTab]=useState("Precios")
 const [state,setState]=useState<State>(loadState)
 const originals=useMemo(()=>sourceModels.map(m=>m.n===18&&state.pidgeotBlackCg?{...m,cg:m.cg+state.pidgeotBlackCg,f:{...m.f,"25":state.pidgeotBlackCg}}:m),[state.pidgeotBlackCg])
 const models=useMemo(() => planColors(originals, pairs, state.owned, state.enabledPairs ?? []),
   [originals, state.owned, state.enabledPairs])
 const recipesByColor=useMemo(()=>{
   const byColor:Record<string,Model[]>={}
   for(const recipe of originals){
     const ids=new Set(Object.keys(recipe.f))
     // Pidgeot still needs black when its weight hasn't been entered.
     if(recipe.n===18)ids.add("25")
     for(const id of ids)(byColor[id]??=[]).push(recipe)
   }
   return byColor
 },[originals])
 const colorOptions=<ColorOptions state={state} onChange={enabledPairs=>setState(s=>({...s,enabledPairs}))}/>
 const modelById=useMemo(()=>Object.fromEntries(models.map(m=>[m.n,m])),[models])
 const [blackWeight,setBlackWeight]=useState(state.pidgeotBlackCg?String(state.pidgeotBlackCg/100):"")
 const [page,setPage]=useState<Page>(pageFromHash)
 const renderedPage=useDeferredValue(page)
 const loadingPage=<PageSkeleton page={page} title={pageInfo[page][0]}/>
 const [readingBackup,setReadingBackup]=useState(false)
 const [mobile,setMobile]=useState(false)
 const [detailId,setDetailId]=useState<number|null>(null)
 const detail:Model|null=detailId===null?null:modelById[detailId]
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
 useEffect(()=>{try{localStorage.setItem(storageKey,JSON.stringify(state));setSaved(true)}catch{setSaved(false)}},[state])
 useEffect(()=>{const fn=()=>{setPage(pageFromHash());setMobile(false);window.scrollTo(0,0)};window.addEventListener("hashchange",fn);return()=>window.removeEventListener("hashchange",fn)},[])
 function go(p:Page){setPage(p);setMobile(false);if(location.hash!=="#/"+p)location.hash="/"+p;window.scrollTo(0,0)}
 const calc=useMemo(()=>calculate(models,state.order,state.reserve,state.owned),[state,models])
 const allCalc=useMemo(()=>calculate(models,Object.fromEntries(models.map(m=>[m.n,1])),10,{}),[models])
const stocked=Object.values(state.owned).filter(Boolean).length
const missing=(m:Model)=>missingFor(m,state.owned)
const ready=models.filter(m=>!missing(m).length)
function showReady(){setAvailability("ready");setCategory("all");setQuery("");setFamilyFilter(null);go("catalog")}
function toggle(id:string){setState(s=>({...s,owned:{...s.owned,[id]:!s.owned[id]}}))}
function control(id:string){const have=!!state.owned[id];return <Button size="sm" aria-label={"Lo tengo · "+colors[id].name} aria-pressed={have} className={"toggle "+(have?"on":"")} variant="outline" onClick={()=>toggle(id)}>{have?<Check/>:<Plus/>}{have?"Lo tengo":"Marcar"}</Button>}


 const produced=state.movements.reduce((a,m)=>a+(m.pieces||0),0)
 const selected=models.filter(m=>state.order[m.n])
 const catalog=useMemo(()=>models.filter(m=>(availability==="all"||(availability==="ready"?missing(m).length===0:missing(m).length===1))&&(category==="all"||(category==="free")===(m.tier==="Free"))&&(!familyFilter||familyFilter.includes(m.n))&&(!query||(normalize(m.name).includes(normalize(query))||String(m.n)===normalize(query)||dexNo(m.n).includes(query.trim())))).sort((a,b)=>sort==="name"?a.name.localeCompare(b.name):sort==="weight"?b.cg-a.cg:a.n-b.n),[query,category,sort,familyFilter,models,availability,state.owned])
 const inventory=Object.entries(colors).filter(([id,c])=>{
const key=normalize(invQuery)
  return (!key||normalize(c.name+" "+c.es+" "+c.code).includes(key))&&(invSeries==="all"||invSeries===c.series)&&(invStatus==="all"||!!state.owned[id]===(invStatus==="in"))
 }).sort(([,a],[,b])=>a.name.localeCompare(b.name))
 function add(m:Model,quantity=1){setState(s=>({...s,order:{...s.order,[m.n]:Math.min(9999,(s.order[m.n]||0)+quantity)}}));toast.success(m.name+" añadido al lote")}
 function openModel(m:Model){setDetailQty(1);setDetailId(m.n);if(m.n===18)setBlackWeight(state.pidgeotBlackCg?String(state.pidgeotBlackCg/100):"")}
 function changeQuantity(n:number,quantity:number){setState(s=>{const order={...s.order};if(quantity===0)delete order[n];else order[n]=Math.min(9999,quantity);return {...s,order}})}

 const undoOrder=useRef<State["order"]|null>(null)
 useEffect(()=>{
   if(undoOrder.current && undoOrder.current!==state.order){
     toast.dismiss("bulk")
     undoOrder.current=null
   }
 },[state.order])
 const availableModels=models.filter(m=>!state.order[m.n])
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
   toast.success(`${additions.length} modelos añadidos`,{
     id:"bulk",duration:8000,
     action:{label:"Deshacer",onClick:()=>{
       setState(current=>{
         if(current.order!==order)return current
         return {...current,order:state.order}
       })
     }}
   })
 }
 function resetFilters(){
   setAvailability("all")
   setQuery("")
   setCategory("all")
   setFamilyFilter(null)
   setSort("number")
 }
 const filterLabels=[
   category==="free"?"Gratuitos":category==="paid"?"De pago":"",
   familyFilter?"Familia de "+modelById[familyFilter[0]].name:"",
   sort==="name"?"Nombre A–Z":sort==="weight"?"Mayor consumo":""
 ].filter(Boolean)
 const showBar=page!=="settings"&&page!=="dashboard"&&calc.pieces>0&&page!=="calculator"&&page!=="planner"
 const blockers=<>
   {calc.missing>0&&<Button variant="outline" className="resolve" onClick={()=>setReview(true)}>
     <AlertTriangle/> Revisar {calc.missing} {calc.missing===1?"color faltante":"colores faltantes"} <ArrowRight/>
   </Button>}
   {calc.incomplete&&<Button variant="outline" className="resolve" onClick={()=>openModel(modelById[18])}>
     Completar gramaje de Pidgeot <ArrowRight/>
   </Button>}
 </>
function exportCSV(){
const list=[["Modelo","Piezas","Base por pieza (g)","Subtotal (g)"],...selected.map(m=>[m.name,state.order[m.n],m.cg/100,m.cg*state.order[m.n]/100]),[],["Código","Color","Serie","Base (g)","Con reserva (g)","Tengo","Rollos de 1 kg desde cero",...selected.map(m=>m.name+" (g base)")],...calc.rows.map(r=>{const c=colors[r.id];return [c.code,c.name,c.series,r.base/100,r.required/100,r.have?"Sí":"No",r.grossRolls,...selected.map(m=>(m.f[r.id]||0)*state.order[m.n]/100)]}),["Total",calc.pieces+" piezas",state.reserve+"% de reserva",calc.base/100,calc.required/100,"",calc.grossRolls]]
for(const m of selected){
  for(const {from,target} of m.substitutions ?? []) {
    list.push(["Sustitución",m.name,colors[from].name,"→",colors[target].name,colors[target].series])
  }
}
if(calc.incomplete)list.push(["Total parcial. Falta negro de Pidgeot."])
download("lista-de-filamentos.csv","\ufeff"+list.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(",")).join("\n"),"text/csv;charset=utf-8");toast.success("Lista de materiales exportada")}
 function exportBackup(){download("pokeball-studio-respaldo.json",JSON.stringify(state,null,2),"application/json");toast.success("Respaldo exportado")}
 async function importFile(file?:File){if(!file)return;setReadingBackup(true);try{const parsed=validateState(JSON.parse(await file.text()),modelIds,colorIds);setPendingImport(parsed);setBackup(false)}catch(e){toast.error(e instanceof Error?e.message:"Respaldo inválido")}finally{setReadingBackup(false);if(inputFile.current)inputFile.current.value=""}}
 const navigation=nav.map(({id,label,icon:Icon})=>(
   <button key={id} className={"studio-link "+id} title={label} aria-label={label} onClick={()=>go(id)} aria-current={page===id?"page":undefined}>
     <Icon size={18}/>{id==="settings"?<b>{label}</b>:label}
     {id==="calculator"&&calc.pieces>0&&<span>{format(calc.pieces,0)}</span>}
   </button>
 ))
 const machines=state.workshop?.machines??defaults.machines
 const home=page==="dashboard"
 const themeLabel=light?"Activar modo oscuro":"Activar modo claro"
 const saveLabel=saved?"Guardado local":"Guardado no disponible"
 return <MotionConfig reducedMotion="user">
 <Toaster theme={light?"light":"dark"} richColors position="top-right" offset={88} mobileOffset={{top:72}}/>
 <div className={"app "+(showBar?"with-lot":"")} data-page={page}>
   <header className="studio-header">
     <div className="studio-inner">
       <button className="menu-toggle" aria-label="Abrir menú" aria-expanded={mobile} onClick={()=>setMobile(true)}><Menu/></button>
       <button className="studio-brand" onClick={()=>go("dashboard")}>
         <span className="brand-icon"><span/></span>Pokéball Studio
       </button>
       <nav aria-label="Principal">{navigation}</nav>
       <div className="studio-tools">
         <button title={themeLabel} aria-label={themeLabel} onClick={()=>setLight(!light)}>
           <motion.span key={themeLabel} initial={{rotate:-45,scale:.8}} animate={{rotate:0,scale:1}}>
             {light?<Moon size={20}/>:<Sun size={20}/>}
           </motion.span>
         </button>
         <button aria-label="Datos y respaldo" title={"Datos y respaldo · "+saveLabel} onClick={()=>setBackup(true)}>
           <Database size={18}/><span className={saved?"online":"offline"}/>
         </button>
         <button className="quick-add" aria-label="Agregar al lote" onClick={()=>{setQuick(true);setDraft({});setQuickQuery("")}}>
           <Plus size={18}/> <span>Agregar al lote</span>
         </button>
       </div>
     </div>
   </header>
   <Dialog open={mobile} onOpenChange={setMobile}>
     <DialogContent className="studio-menu" aria-describedby={undefined}>
       <DialogTitle>Pokéball Studio</DialogTitle>
       <nav aria-label="Secciones">{navigation}</nav>
       <small>{saveLabel}</small>
     </DialogContent>
   </Dialog>
   {!saved&&<div role="alert" className="warning">Guardado local no disponible. Exporta un respaldo para conservar tus cambios.</div>}
   <motion.main key={page} className={home?"home":"main"} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{duration:.18}}>
   <Suspense fallback={loadingPage}>
   {renderedPage!==page ? loadingPage : <>
   {!home&&<div className="page-heading">
     <div><h1>{pageInfo[page][0]}</h1><p>{pageInfo[page][1]}</p></div>
     {page==="catalog"&&calc.pieces>0&&<Button className="desktop-lot" variant="outline" onClick={()=>go("calculator")}><ShoppingCart size={17}/> Ver lote {calc.pieces>0&&"("+calc.pieces+")"}</Button>}{page==="calculator"&&calc.pieces>0&&<Button variant="outline" disabled={!calc.pieces} onClick={exportCSV}><ArrowDownToLine size={16}/> Exportar CSV</Button>}</div>}
   {page==="dashboard"&&<>
    <section className="studio-cover">
      <LoadingImage className="studio-photo" src={studioImage} alt="" fetchPriority="high"/>
      <div className="studio-intro">
        <div className="studio-kicker">Colección Kanto</div>
        <h1>Diseña tu <br/>próximo lote<span>.</span></h1>
        <p>Elige tus Pokébolas, calcula el filamento y organiza la impresión en tus máquinas.</p>
        <div className="studio-actions">
          <Button onClick={()=>go(calc.pieces?"calculator":"catalog")}>
            {calc.pieces?"Continuar lote":"Explorar catálogo"} <ArrowRight/>
          </Button>
          <Button variant="outline" onClick={()=>go(calc.pieces?"catalog":"inventory")}>
            {calc.pieces?<Grid2X2/>:<Layers/>}{calc.pieces?"Ver catálogo":"Mis filamentos"}
          </Button>
        </div>
      </div>
      <div className="studio-stats">
        <button onClick={()=>go("catalog")}>
          <Grid2X2/><span>Catálogo</span><strong>{sourceModels.length}</strong><small>{sourceModels.filter(m=>m.tier==="Free").length} modelos gratuitos</small>
        </button>
        <button onClick={()=>go("inventory")}>
          <Layers/><span>Colores disponibles</span><strong>{stocked} <em>/ {colorIds.size}</em></strong><small>{ready.length} modelos con sus colores</small>
        </button>
        <button onClick={()=>go("calculator")}>
          <Printer/><span>Lote actual</span><strong>{format(calc.pieces,0)}</strong><small>{selected.length} {selected.length===1?"modelo":"modelos diferentes"}</small>
        </button>
        <button onClick={()=>go("planner")}>
          <Boxes/><span>Máquinas</span><strong>{machines.length}</strong><small>{machines.reduce((sum,m)=>sum+m.slots,0)} ranuras AMS</small>
        </button>
      </div>
    </section>
    <div className="main">
    <div className="dashboard-grid">
     <Card><CardHeader className="card-heading-row"><div><CardTitle className="card-title">Lote en preparación</CardTitle><CardDescription>{calc.pieces?calc.pieces+" piezas · "+grams(calc.required)+" con reserva":"Todavía no tienes diseños en el lote."}</CardDescription></div><Button variant="ghost" size="sm" onClick={()=>go("calculator")}>Ver lote <ArrowRight size={15}/></Button></CardHeader><CardContent>{selected.length?selected.slice(0,4).map(m=><div className="mini-row" key={m.n}><Photo model={m}/><div><strong>{m.name}</strong><PokemonTypes number={m.n}/><small>{dexNo(m.n)} · {grams(m.cg)} por pieza</small></div><Badge variant="secondary">× {state.order[m.n]}</Badge></div>):<Empty icon={<Package size={26}/>} title="Sin modelos seleccionados" description="Agrega uno o varios diseños para empezar a calcular." action={<Button variant="outline" onClick={()=>{setQuick(true);setDraft({});setQuickQuery("")}}><Plus size={16}/> Añadir modelo</Button>}/>}</CardContent></Card>
     <Card className="overview"><CardHeader><CardTitle className="card-title">Estado del inventario</CardTitle><CardDescription>Disponibilidad de los 47 colores</CardDescription></CardHeader><CardContent><div className="availability"><span>{stocked}<small> / 47</small></span><Badge variant="outline" className="muted">{format(stocked/47*100,0)} %</Badge></div><Progress value={stocked/47*100}/>{ready.length>0&&<Button onClick={showReady}>Tengo todos los colores · {ready.length} <ArrowRight/></Button>}<Button variant={ready.length?"outline":"default"} onClick={()=>go("inventory")}>Marcar mis colores</Button><small className="muted">La coincidencia se calcula por color. Comprueba los gramos antes de imprimir.</small></CardContent></Card>
    </div>
    <div className="dashboard-grid">
     <Card><CardHeader><CardTitle className="card-title">Material del lote</CardTitle>
       <CardDescription>{calc.missing} colores por conseguir</CardDescription>
     </CardHeader><CardContent>
       <div className="collection-summary">
         <div><span>Consumo base</span><strong>{grams(calc.base)}</strong></div>
         <div><span>Con reserva del {state.reserve} %</span><strong>{grams(calc.required)}</strong></div>
       </div>
       <div className="inline-note"><Info size={16}/>{calc.incomplete?"Total parcial. Falta el gramaje de negro de Pidgeot.":"Comprueba los gramos disponibles antes de imprimir."}</div>
       <Button variant="outline" className="full" onClick={()=>go("calculator")}>Ver calculadora <ArrowRight/></Button>
     </CardContent></Card>
     <Card><CardHeader><CardTitle className="card-title">Colección completa</CardTitle><CardDescription>Una pieza de cada especie</CardDescription></CardHeader><CardContent><div className="collection-summary"><div><span>Consumo con 10 %</span><strong>{format(allCalc.required/100000)} kg</strong></div><div><span>Rollos sin stock previo</span><strong>{allCalc.grossRolls}</strong></div><div><span>Colores necesarios</span><strong>{allCalc.rows.length}</strong></div></div><div className="inline-note"><Info size={15}/> {state.pidgeotBlackCg?"El negro de Pidgeot usa tu peso personalizado.":"El consumo publicado de Pidgeot está incompleto."}</div><Button className="full" variant="outline" disabled={!availableModels.length} onClick={()=>setBulk(true)}>Añadir colección <Plus size={16}/></Button></CardContent></Card>
    </div>
    </div>
   </>}
   {page==="catalog"&&<>
    <div className="catalog-search">
      <div className="search"><Search size={17}/><Input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar nombre o número" aria-label="Buscar Pokémon"/></div>
      <Button variant="outline" className="filter-toggle" aria-pressed={filtersOpen} aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(!filtersOpen)}><SlidersHorizontal/> Filtros</Button>
      <div className={"filter-fields "+(filtersOpen?"expanded":"")}>
        <SelectBox label="Acceso al diseño" value={category} onChange={setCategory} options={[["all","Todos los diseños"],["free","Gratuitos"],["paid","De pago"]]}/>
        <SelectBox label="Familia" value={String(familyFilter?.[0]??"all")} onChange={v=>setFamilyFilter(families.find(group=>group[0]===Number(v))??null)}
          options={[["all","Todas las familias"],...families.map(([n]):[string,string]=>[String(n),"Familia de "+modelById[n].name])]}/>
        <SelectBox label="Ordenar modelos" value={sort} onChange={setSort} options={[["number","N.º Pokédex"],["name","Nombre A–Z"],["weight","Mayor consumo"]]}/>
      </div>
    </div>
    {(filterLabels.length>0||availability!=="all"||query)&&<div className="flex flex-wrap gap-2 items-center mb-3">
      {filterLabels.map(t=><Badge variant="secondary" key={t}>{t}</Badge>)}
      <Button size="sm" variant="ghost" onClick={resetFilters}>Limpiar filtros <X/></Button>
    </div>}
<div className="toolbar availability-filters"><div className="flex flex-wrap gap-2">{[["all","Todos"],["ready","Listos · "+ready.length],["one","Falta un color"]].map(([v,t])=><Button key={v} size="sm" aria-pressed={availability===v} variant={availability===v?"default":"outline"} onClick={()=>setAvailability(v)}>{t}</Button>)}</div><Button variant="ghost" size="sm" onClick={()=>go("inventory")}>Mis colores · {stocked}/47 <ArrowRight/></Button></div>
<div className="result-line"><span aria-live="polite">{catalog.length} modelos</span>{colorOptions}
   <Button size="sm" variant="outline" onClick={()=>setBulk(true)}><Boxes/> Acciones de lote</Button>
 </div>
    <div className="price-guide"><button onClick={()=>{setSettingsTab("Precios");go("settings")}}><Settings size={16}/> Configurar precios</button>
      {(state.pricing?.currency!=="USD" || Object.values(state.costs??{}).some(r=>r.currency==="MXN")) && <ExchangeNote exchange={exchange}/>}
    </div>
    {catalog.length?<div className="model-grid">{catalog.map(m=><Card className="model-card" style={primaryTypeStyle(m.n)} key={m.n}><button className="photo-button" aria-label={"Ver "+m.name} onClick={()=>openModel(m)}><Photo model={m}/><Tier model={m}/><span className="photo-id">{dexNo(m.n)}</span></button><CardContent><button className="model-name" onClick={()=>openModel(m)}>{m.name}<ArrowUpRight size={15}/></button><PokemonTypes number={m.n}/><button className={"card-status text-left "+(missing(m).length?"muted":"text-green")} onClick={()=>openModel(m)}>{missing(m).length===0?(m.substitutions?"✓ Con sustitución":"✓ Tengo todos los colores"):missing(m).length===1?"Falta "+colors[missing(m)[0]].es:"Faltan "+missing(m).length+" colores"}</button><div className="model-meta"><div className="swatches" aria-label="Filamentos">{Object.keys(m.n===18?{...m.f,"25":0}:m.f).map(id=><span key={id}><FilamentSample color={colors[id]}/></span>)}</div><span>{grams(m.cg)}{m.n===18&&!state.pidgeotBlackCg?"*":""}</span></div><SaleBadge model={m} state={state} exchange={exchange} open={()=>openModel(m)}/><Button className="full" variant={state.order[m.n]?"secondary":"outline"} size="sm" onClick={()=>add(m)}><Plus size={15}/>{state.order[m.n]?"Otra · "+state.order[m.n]+" en lote":"Añadir al lote"}</Button></CardContent></Card>)}</div>:<Card><Empty icon={<Search size={24}/>} title="Sin resultados" description="Prueba con otro nombre o cambia los filtros." action={<Button variant="outline" onClick={resetFilters}>Limpiar filtros</Button>}/></Card>}
   </>}
   {page==="inventory"&&<>
<div className="toolbar"><strong>{stocked} de 47 colores marcados</strong>{colorOptions}{ready.length>0&&<Button onClick={showReady}>Tengo todos los colores · {ready.length} <ArrowRight/></Button>}</div>
<Card><CardHeader><CardTitle>Mis colores</CardTitle><CardDescription>Registra el precio y peso neto de cada rollo para cotizar. Marcar un color solo indica que lo tienes.</CardDescription></CardHeader><CardContent>
     <div className="toolbar inventory-toolbar"><div className="search"><Search size={17}/><Input value={invQuery} onChange={e=>setInvQuery(e.target.value)} placeholder="Color, nombre o código" aria-label="Buscar filamento"/></div><div className="filters"><SelectBox value={invSeries} onChange={setInvSeries} label="Serie" options={[["all","Todas las series"],["PLA Matte","PLA Matte"],["PLA Basic","PLA Basic"]]}/><SelectBox value={invStatus} onChange={setInvStatus} label="Existencias" options={[["all","Todos los estados"],["in","Sí tengo"],["empty","No tengo"]]}/></div></div>
<div className="filaments">{inventory.map(([id,c])=><div className="filament" key={id}><FilamentSample color={c} count={recipesByColor[id].length}>
  <FilamentModels id={id} recipes={recipesByColor[id]} planned={modelById} openModel={openModel}/>
</FilamentSample><RollCost id={id} exchange={exchange} state={state} setState={setState}/>{control(id)}<details><summary>Dónde comprar</summary><ShopLinks color={c}/></details></div>)}</div>
     {!inventory.length&&<Empty icon={<Search size={25}/>} title="Sin coincidencias" description="Cambia los filtros de inventario."/>}
    </CardContent></Card>
   </>}
   {page==="calculator"&&<>
    {!calc.pieces?<Card><Empty icon={<Package size={26}/>} title="Tu lote está vacío" description="Elige modelos y cantidades para calcular los materiales." action={<div className="flex flex-wrap gap-2 justify-center">
      <Button onClick={()=>{setQuick(true);setDraft({});setQuickQuery("")}}><Plus/> Agregar modelos</Button>
      <Button variant="outline" onClick={()=>go("catalog")}>Explorar catálogo</Button>
      <Button variant="ghost" onClick={()=>setBulk(true)}>Colección completa</Button>
    </div>}/></Card>:<>
    <div className="match-toolbar"><Button onClick={()=>go("planner")}><Printer/> Planificar placas</Button>{colorOptions}<AppliedColors models={selected}/></div>
    <section className="lot-snapshot">
      <div aria-live="polite"><strong>{calc.pieces} {calc.pieces===1?"pieza":"piezas"}</strong>
       <strong>{grams(calc.required)} {calc.incomplete?"parciales":"con reserva"}</strong></div>
      {blockers}
      {!calc.missing&&<span className="text-green">✓ Tienes todos los colores</span>}
      <a href="#summary" onClick={e=>{e.preventDefault();document.getElementById("summary")?.scrollIntoView()}}>Ver resumen y registrar <ArrowRight size={16}/></a>
    </section>
    <div className="calc-layout">
     <div className="calc-main">
      <Card><CardHeader className="card-heading-row"><div><CardTitle className="card-title">Lote mixto</CardTitle><CardDescription>{selected.length} {selected.length===1?"modelo":"modelos"} · {format(calc.pieces,0)} {calc.pieces===1?"pieza":"piezas"}</CardDescription></div><Button size="sm" onClick={()=>{setQuick(true);setDraft({});setQuickQuery("")}}><Plus size={16}/> Agregar modelos</Button></CardHeader><CardContent>
        <div className="order-list">{selected.map(m=><div className="order-item" key={m.n}><button className="order-img" onClick={()=>openModel(m)} aria-label={"Ver "+m.name}><Photo model={m}/></button><div className="order-info"><strong>{m.name}</strong><PokemonTypes number={m.n}/><small>{dexNo(m.n)} · {grams(m.cg)} / u</small></div><Qty label={m.name} value={state.order[m.n]} onChange={n=>changeQuantity(m.n,n)}/><strong className="order-weight">{grams(m.cg*state.order[m.n])}</strong><Button variant="ghost" size="icon" aria-label={"Quitar "+m.name} onClick={()=>changeQuantity(m.n,0)}><Trash2 size={16}/></Button></div>)}</div>
        {selected.length>0&&<div className="flex justify-between gap-2 mt-4"><Button size="sm" variant="ghost" onClick={()=>setConfirm("clear")}><Trash2 size={15}/> Vaciar lote</Button><Button variant="ghost" size="sm" onClick={()=>go("catalog")}>Ver catálogo <ArrowRight size={15}/></Button></div>}
      </CardContent></Card>
<Card><CardHeader><CardTitle>Consumo por modelo</CardTitle><CardDescription>Despliega cada modelo para consultar los gramos por color antes de la reserva.</CardDescription></CardHeader><CardContent>{selected.map(m=><details key={m.n} className="breakdown"><summary>{m.name} · {state.order[m.n]} × {grams(m.cg)} = {grams(m.cg*state.order[m.n])}</summary>{Object.entries(m.f).map(([id,v])=><div key={id}><FilamentSample color={colors[id]}/> {colors[id].name}<strong>{grams(v*state.order[m.n])}</strong></div>)}</details>)}{!selected.length&&"Sin modelos seleccionados"}</CardContent></Card>
      <Card><CardHeader><CardTitle className="card-title">Filamento por color</CardTitle><CardDescription>Suma de todos los modelos. Los rollos se calculan desde cero por color.</CardDescription></CardHeader><CardContent>{calc.rows.length?<><div className="table-scroll"><Table><TableHeader><TableRow><TableHead>Color / SKU</TableHead><TableHead>Base</TableHead><TableHead>Requerido</TableHead><TableHead>Mi inventario</TableHead><TableHead>Rollos</TableHead><TableHead>Compra</TableHead></TableRow></TableHeader><TableBody>{calc.rows.map(r=>{const c=colors[r.id];return <TableRow key={r.id}><TableCell><div className="color-cell"><FilamentSample color={c}/><div><strong>{c.name}</strong><small>{c.code} · {c.series}</small></div></div></TableCell><TableCell>{grams(r.base)}</TableCell><TableCell className="tabular font-medium">{grams(r.required)}</TableCell><TableCell>{control(r.id)}</TableCell><TableCell><Badge variant="outline">{r.grossRolls}</Badge></TableCell><TableCell><ShopLinks color={c}/></TableCell></TableRow>})}</TableBody></Table></div><div className="inline-note"><Info size={16}/> Rollos de 1 kg por color. Los pesos pueden variar con los parámetros de laminado y las purgas.</div></>:<Empty icon={<Layers size={24}/>} title="Sin materiales calculados" description="Agrega un modelo para ver el desglose."/>}</CardContent></Card>
     </div>
     <div id="summary" className="calc-summary">
      <Card className="summary-card"><CardHeader><CardTitle className="card-title">Resumen de producción</CardTitle><CardDescription>Estimación en tiempo real</CardDescription></CardHeader><CardContent>
       <div className="reserve"><Label htmlFor="reserve">Reserva de material</Label><div className="reserve-input"><Input id="reserve" type="number" min="0" max="100" step="1" value={state.reserve} onChange={e=>{const n=Number(e.target.value);if(Number.isInteger(n)&&n>=0&&n<=100)setState(s=>({...s,reserve:n}))}}/><span>%</span></div><div className="presets">{[0,5,10,15,20].map(n=><Button key={n} size="sm" aria-pressed={state.reserve===n} variant={state.reserve===n?"default":"outline"} onClick={()=>setState(s=>({...s,reserve:n}))}>{n}%</Button>)}</div></div>
       <div className="summary-lines"><div><span>Consumo base</span><strong>{grams(calc.base)}</strong></div><div><span>Reserva</span><strong>{grams(calc.required-calc.base)}</strong></div><div className="total-line"><span>Total requerido</span><strong>{grams(calc.required)}</strong></div><div><span>Colores faltantes</span><strong>{calc.missing}</strong></div><div><span>Colores utilizados</span><strong>{calc.rows.length}</strong></div></div>
       <div className="roll-total"><ShoppingCart size={21}/><div><span>Rollos desde cero</span><strong>{calc.grossRolls} <small>de 1 kg</small></strong></div></div>
<p className="small muted">Sin descontar gramos disponibles. Verifica el peso de cada rollo antes de imprimir.</p>

       {calc.incomplete&&<div className="warning"><AlertTriangle size={17}/><span>Pidgeot no incluye el peso de negro en N3D. El total es parcial. Abre Pidgeot y registra el peso del negro obtenido de tu laminador para completar el cálculo.</span></div>}
       {calc.pieces>0&&<div className={"coverage "+(calc.missing?"warn":"ok")}>{calc.missing?<AlertTriangle size={18}/>:<CheckCircle2 size={18}/>}<span>{calc.missing?calc.missing+" colores sin marcar":"Tienes todos los colores"}</span></div>}
       {blockers}
       <Button className="full" variant="outline" disabled={!calc.pieces} onClick={exportCSV}><ArrowDownToLine size={16}/> Descargar lista CSV</Button>
       <Button className="full" disabled={!calc.pieces||!!calc.missing||calc.incomplete} onClick={()=>setConfirm("production")} data-action="production"><Check size={16}/> Registrar producción</Button>
<p className="micro muted">Registrar guarda el consumo estimado y vacía el lote. Tus colores siguen marcados.</p>
      </CardContent></Card>
     </div>
    </div></>}
   </>}
   {page==="settings"&&<div className="settings-page">
     <div className="plan-tabs">{["Precios","Máquinas y AMS","Calendario","Preferencias"].map(tab=>
       <Button key={tab} variant={tab===settingsTab?"default":"outline"} aria-pressed={tab===settingsTab} onClick={()=>setSettingsTab(tab)}>{tab}</Button>)}</div>
     {settingsTab==="Precios"&&<PriceSettings state={state} setState={setState} exchange={exchange} inventory={()=>go("inventory")}/>}
     {settingsTab==="Preferencias"&&<section className="preferences">
       <h2>Producción y aplicación</h2>
       <label>Reserva de material (%)<Input type="number" min="0" max="100" step="1" defaultValue={state.reserve} onBlur={e=>{
         if(e.target.value&&e.target.validity.valid){const reserve=Number(e.target.value);setState(s=>({...s,reserve}))}
         else e.target.value=String(state.reserve)
       }}/></label>
       {colorOptions}
       <Button variant="outline" onClick={()=>setLight(!light)}>{light?<Moon/>:<Sun/>}{themeLabel}</Button>
       <Button variant="outline" onClick={()=>setBackup(true)}><Database/>Datos y respaldo</Button>
     </section>}
     {(settingsTab==="Máquinas y AMS"||settingsTab==="Calendario")&&<div className="planner">
       <WorkshopSettings tab={settingsTab} w={state.workshop??defaults} change={workshop=>setState(s=>({...s,workshop}))}/>
     </div>}
   </div>}
   {page==="planner"&&<Planner state={state} originals={originals} change={workshop=>setState(s=>({...s,workshop}))} editOrder={()=>go("calculator")}/>}
   {page==="history"&&<>
    <div className="metrics three"><Metric label="Movimientos" value={state.movements.length} sub="Hasta 500 registros locales" icon={<History size={18}/>}/><Metric label="Unidades producidas" value={produced} sub="En los movimientos conservados" icon={<Printer size={18}/>}/><Metric label="Mis colores" value={stocked} sub="De 47 referencias" icon={<Layers/>}/></div>
    <Card><CardHeader className="card-heading-row"><div><CardTitle className="card-title">Actividad reciente</CardTitle><CardDescription>Los consumos son estimaciones con reserva. El historial anterior se conserva.</CardDescription></div><Button variant="outline" onClick={exportBackup}><ArrowDownToLine size={16}/> Respaldo</Button></CardHeader><CardContent>{state.movements.length?state.movements.map(m=><details className="movement" key={m.id}><summary><div className="movement-icon">{m.pieces?<Printer size={18}/>:<Layers size={18}/>}</div><div><strong>{m.title}{m.pieces?" · "+m.pieces+" piezas":""}</strong><small>{new Date(m.date).toLocaleString("es-MX")} · {Object.keys(m.changes).length} colores</small></div><strong className={Object.values(m.changes).reduce((a,b)=>a+b,0)<0?"text-amber":"text-green"}>{Object.values(m.changes).reduce((a,b)=>a+b,0)>0?"+":""}{grams(Object.values(m.changes).reduce((a,b)=>a+b,0))}</strong><ChevronsUpDown size={16}/></summary><div className="movement-colors">{Object.entries(m.changes).map(([id,n])=><div key={id}><FilamentSample color={colors[id]}/><span>{colors[id].name}</span><strong>{n>0?"+":""}{grams(n)}</strong></div>)}</div></details>):<Empty icon={<History size={26}/>} title="Aún no hay movimientos" description="Registra una entrada de filamento o una producción para iniciar tu historial." action={<Button variant="outline" onClick={()=>go("inventory")}>Ir a inventario</Button>}/>}</CardContent></Card>
   </>}
   <footer className={home?"home-footer":""}>Pokéball Studio <span>·</span> Datos de modelos y consumo de <a href="https://www.n3dmelbourne.com/designs" target="_blank" rel="noreferrer">N3D Melbourne</a> <span>·</span> 28 dic 2026</footer>
   </>}
   </Suspense>
  </motion.main>
  {showBar&&<motion.div className="lot-bar" initial={{y:50}} animate={{y:0}}>
    <Button onClick={()=>go("calculator")}><ShoppingCart/> Ver lote ·
      <motion.span key={calc.pieces} initial={{scale:.9}} animate={{scale:1}}>{calc.pieces} {calc.pieces===1?"pieza":"piezas"}</motion.span><ArrowRight/>
    </Button>
  </motion.div>}
 <Dialog open={bulk} onOpenChange={setBulk}><DialogContent>
   <DialogHeader><DialogTitle>Acciones de lote</DialogTitle><DialogDescription>Se añadirá una pieza de cada modelo que aún falta en tu lote. Se incluye todo el catálogo, incluso si hay filtros activos.</DialogDescription></DialogHeader>
   <Button variant="outline" disabled={!freeModels.length} onClick={()=>fillOrder("free")}>Añadir gratuitos · {freeModels.length} modelos</Button>
   <Button disabled={!availableModels.length} onClick={()=>fillOrder("all")}>Añadir todos · {availableModels.length} modelos</Button>
 </DialogContent></Dialog>
 <Dialog open={review} onOpenChange={setReview}><DialogContent className="review-dialog">
   <DialogHeader><DialogTitle>Colores del lote</DialogTitle><DialogDescription>Marca los colores que tienes y comprueba los gramos antes de imprimir.</DialogDescription></DialogHeader>
   {calc.rows.filter(r=>!r.have).map(r=><div className="flex items-center justify-between gap-2" key={r.id}>
     <div className="color-cell"><FilamentSample color={colors[r.id]}/><div><strong>{colors[r.id].es}</strong><small>{colors[r.id].code} · {r.id==="25"&&calc.incomplete?"Peso parcial":grams(r.required)}</small></div></div>{control(r.id)}
   </div>)}
   {!calc.missing&&<p role="status">Tienes todos los colores.</p>}
   <Button onClick={()=>setReview(false)}>Volver al lote</Button>
 </DialogContent></Dialog>
 <Dialog open={!!detail} onOpenChange={o=>{if(!o)setDetailId(null)}}>{detail&&<DialogContent className="detail-dialog"><DialogHeader><DialogTitle>{detail.name} <span className="muted">{dexNo(detail.n)}</span></DialogTitle><DialogDescription>Ficha del modelo y consumo por unidad.</DialogDescription></DialogHeader><div className="detail-top"><ModelPreview model={detail}/><div className="detail-info"><ModelDownload model={detail}/><PokemonTypes number={detail.n}/><Tier model={detail}/><h2>{grams(detail.cg)}</h2><p className="muted small">{Object.keys(detail.f).length} colores por pieza</p><a href={detail.url} target="_blank" rel="noreferrer" className="shop-link">Ver diseño en N3D <ExternalLink size={14}/></a>{detail.maker&&<a href={detail.maker} target="_blank" rel="noreferrer" className="shop-link">Abrir MakerWorld <ExternalLink size={14}/></a>}<Label>Cantidad para añadir</Label><Qty value={detailQty} onChange={setDetailQty} label={detail.name}/><Button onClick={()=>{add(detail,detailQty);setDetailId(null);go("calculator")}}><Plus size={16}/> Añadir al lote</Button></div></div>
  <AppliedColors models={[detail]}/>
  <SaleDetail model={detail} state={state} setState={setState} exchange={exchange}/>
  {detail.n===18&&<><div className="warning"><AlertTriangle size={17}/> N3D omite el peso del negro. {state.pidgeotBlackCg?"Se usa tu peso personalizado.":"Total parcial."}</div><div className="field"><Label htmlFor="blackWeight">Negro por pieza (g) según tu laminador</Label><div className="flex gap-2"><Input id="blackWeight" type="number" step=".01" min=".01" placeholder="Peso por confirmar" value={blackWeight} onChange={e=>setBlackWeight(e.target.value)}/><Button variant="outline" disabled={!Number.isFinite(Number(blackWeight))||Number(blackWeight)<.01||Number(blackWeight)>100000} onClick={()=>{const cg=Math.round(Number(blackWeight)*100);setState(s=>({...s,pidgeotBlackCg:cg}));toast.success("Peso personalizado guardado")}}>Guardar</Button></div></div></>}{detail.n===58&&<div className="warning"><AlertTriangle size={17}/> N3D indica acceso gratuito y también muestra un aviso de pago. Consulta MakerWorld.</div>}
  <div className="detail-family"><Label>Familia evolutiva</Label><div className="flex gap-2 flex-wrap">{(families.find(g=>g.includes(detail.n))||[detail.n]).map(n=><Button key={n} size="sm" variant={n===detail.n?"secondary":"outline"} onClick={()=>openModel(modelById[n])}>{modelById[n].name}</Button>)}</div><Button variant="ghost" size="sm" onClick={()=>{setAvailability("all");setFamilyFilter(families.find(g=>g.includes(detail.n))||[detail.n]);setCategory("all");setQuery("");setDetailId(null);go("catalog")}}>Ver familia en catálogo <ArrowRight size={14}/></Button></div>
<div className="small">{missing(detail).length?"Te falta · "+missing(detail).map(id=>colors[id].es).join(", "):"✓ Tienes todos los colores"}</div>  <div className="detail-materials"><Label>Materiales por unidad</Label>{Object.entries(detail.f).sort((a,b)=>b[1]-a[1]).map(([id,cg])=><div key={id} className="detail-color"><div className="color-cell"><FilamentSample color={colors[id]}/><div><strong>{colors[id].name}</strong><small>{colors[id].series} · {colors[id].code}</small></div></div><strong>{grams(cg)}</strong><div>{control(id)}<ShopLinks color={colors[id]}/></div></div>)}</div>
 </DialogContent>}</Dialog>
<Dialog open={quick} onOpenChange={setQuick}><DialogContent className="quick-dialog"><DialogHeader><DialogTitle>Añadir varios modelos</DialogTitle><DialogDescription>Selecciona las Pokébolas y ajusta las piezas. Puedes seguir buscando sin perder tu selección.</DialogDescription></DialogHeader><Input value={quickQuery} onChange={e=>setQuickQuery(e.target.value)} placeholder="Nombre o número" aria-label="Buscar para añadir"/><div className="quick-list">{models.filter(m=>normalize(m.name).includes(normalize(quickQuery))||m.n===Number(normalize(quickQuery))).sort((a,b)=>Number(!!draft[b.n])-Number(!!draft[a.n])).map(m=><div key={m.n} className={"quick-row "+(draft[m.n]?"chosen":"")}><button className="flex flex-1 gap-3 items-center text-left" aria-pressed={!!draft[m.n]} onClick={()=>setDraft(d=>({...d,[m.n]:d[m.n]?0:1}))}><Photo model={m}/><span className="flex-1">{m.name}<PokemonTypes number={m.n}/><small>{dexNo(m.n)} · {grams(m.cg)}</small></span>{draft[m.n]?<Check size={16}/>:<Plus size={16}/>}</button>{!!draft[m.n]&&<Qty label={m.name} value={draft[m.n]} onChange={q=>setDraft(d=>({...d,[m.n]:q}))}/>}</div>)}</div><div className="quick-footer"><strong>{Object.values(draft).reduce((a,b)=>a+b,0)} piezas · {grams(models.reduce((a,m)=>a+m.cg*(draft[m.n]||0),0))} base</strong><Button disabled={!Object.values(draft).some(Boolean)} onClick={()=>{const order={...state.order};for(const [id,q] of Object.entries(draft))if(q){order[id]=(order[id]||0)+q;if(order[id]>9999)return toast.error("Máximo 9999 piezas por modelo")}setState({...state,order});setQuick(false);go("calculator")}}>Añadir al lote</Button></div></DialogContent></Dialog>

 <Dialog open={!!confirm} onOpenChange={o=>{if(!o)setConfirm(null)}}><DialogContent><DialogHeader><DialogTitle>{confirm==="clear"?"Vaciar lote":"Registrar producción"}</DialogTitle><DialogDescription>{confirm==="clear"?"Se quitarán todos los modelos de la calculadora. Tu inventario permanece intacto.":`Se registrarán ${grams(calc.required)} de consumo estimado, incluida la reserva del ${state.reserve} %. El lote de ${calc.pieces} piezas se guardará sin cambiar tus colores.`}</DialogDescription></DialogHeader>{confirm==="production"&&<AppliedColors models={selected}/>}<DialogFooter><Button variant="outline" onClick={()=>setConfirm(null)}>Cancelar</Button><Button variant={confirm==="clear"?"destructive":"default"} onClick={()=>{if(confirm==="clear"){setState(s=>({...s,order:{}}));toast.success("Lote vaciado")}else{try{const next=registerProduction(state,models);setState(next);toast.success("Producción registrada")}catch(e){toast.error(e instanceof Error?e.message:"No se pudo registrar")}}setConfirm(null)}}>{confirm==="clear"?"Vaciar lote":"Confirmar consumo"}</Button></DialogFooter></DialogContent></Dialog>
 <Dialog open={backup} onOpenChange={setBackup}><DialogContent><DialogHeader><DialogTitle>Datos y respaldo</DialogTitle><DialogDescription>Inventario, precios, configuración de taller, lote e historial se guardan en este navegador. Exporta tus datos para restaurarlos en otro dispositivo.</DialogDescription></DialogHeader><Button variant="outline" onClick={exportBackup}><ArrowDownToLine size={17}/> Descargar respaldo JSON</Button><Button variant="outline" disabled={readingBackup} aria-busy={readingBackup} onClick={()=>inputFile.current?.click()}><Upload size={17}/> {readingBackup?"Leyendo respaldo…":"Importar respaldo JSON"}</Button></DialogContent></Dialog>
 <input ref={inputFile} type="file" accept=".json,application/json" hidden onChange={e=>void importFile(e.target.files?.[0])}/>
 <Dialog open={!!pendingImport} onOpenChange={o=>{if(!o)setPendingImport(null)}}><DialogContent><DialogHeader><DialogTitle>Restaurar respaldo</DialogTitle><DialogDescription>Esto reemplazará el inventario, los precios, la configuración, el lote y el historial actuales con los datos del archivo. Puedes exportar primero un respaldo de tu estado actual.</DialogDescription></DialogHeader><Button variant="outline" onClick={exportBackup}>Exportar datos actuales</Button><DialogFooter><Button variant="outline" onClick={()=>setPendingImport(null)}>Cancelar</Button><Button onClick={()=>{if(pendingImport){setState(pendingImport);setPendingImport(null);toast.success("Respaldo restaurado")}}}>Restaurar</Button></DialogFooter></DialogContent></Dialog>
 </div></MotionConfig>
}
export default App
