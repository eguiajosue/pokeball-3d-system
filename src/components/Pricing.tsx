import { limits, roundingOptions, type Limit } from "@/lib/rounding"
import { PercentControl } from "./PercentControl"
import { tr } from "@/lib/i18n"
import { useEffect, useState, type Dispatch, type SetStateAction } from "react"
import { DollarSign, Pencil, ArrowRight, Minus, Plus } from "lucide-react"
import { toast } from "sonner"
import { colors } from "@/lib/catalog"
import { grams, format, type State, type Model } from "@/lib/domain"
import { changeCurrency, defaultPricing, machineRate, pricingSchema, quote, rollAmount, type Pricing } from "@/lib/pricing"
import { defaults } from "@/lib/workshop"
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogTrigger } from "./ui/dialog"
import { Button } from "./ui/button"
import { Input } from "./ui/input"

type Editor={state:State;setState:Dispatch<SetStateAction<State>>}
type Rate={date:string;rate:number;base:string;quote:string}
const key="studio-usd-mxn"
function validRate(data:unknown):data is Rate {
  const fx=data as Rate
  return !!fx && fx.base==="USD" && fx.quote==="MXN" && Number.isFinite(fx.rate) && fx.rate>0 && /^\d{4}-\d\d-\d\d$/.test(fx.date)
}
export function useExchange(){
  const [fx,setFx]=useState<Rate|undefined>(()=>{
    try {const data=JSON.parse(localStorage.getItem(key)??"null");if(validRate(data))return data}catch{}
  })
  const [status,setStatus]=useState<"loading"|"offline"|"ready">("loading")
  const [attempt,retry]=useState(0)
  useEffect(()=>{
    const controller=new AbortController()
    const timeout=setTimeout(()=>controller.abort(),8000)
    let current=true
    setStatus("loading")
    fetch("https://api.frankfurter.dev/v2/rate/USD/MXN",{signal:controller.signal})
      .then(r=>r.ok?r.json():Promise.reject())
      .then(data=>{
        if(!current)return
        if(!validRate(data))throw Error()
        setFx(data)
        setStatus("ready")
        try{localStorage.setItem(key,JSON.stringify(data))}catch{}
      }).catch(()=>{if(current)setStatus("offline")}).finally(()=>clearTimeout(timeout))
    return ()=>{current=false;clearTimeout(timeout);controller.abort()}
  },[attempt])
  useEffect(()=>{
    const refresh=()=>retry(n=>n+1)
    const timer=setInterval(refresh,6*3600000)
    window.addEventListener("online",refresh)
    return ()=>{clearInterval(timer);window.removeEventListener("online",refresh)}
  },[])
  return {fx,status,retry:()=>retry(n=>n+1)}
}
type Exchange=ReturnType<typeof useExchange>
const amounts={minimumFractionDigits:2,maximumFractionDigits:2}
const currencyFormat={"es-MX":new Intl.NumberFormat("es-MX",amounts),"en-US":new Intl.NumberFormat("en-US",amounts)}
function money(n:number, currency:string){return "$"+currencyFormat[tr("es-MX")].format(n)+" "+currency}
export function ExchangeNote({exchange}:{exchange:Exchange}){
  const {fx,status,retry}=exchange
  return <small className="fx-note">
    {fx ? <>1 USD = {format(fx.rate,6)} MXN · Frankfurter · {fx.date}{status==="offline"?" "+tr("· Última tasa guardada"):""}</>
      : status==="loading"?tr("Consultando tipo de cambio…"):tr("Tipo de cambio no disponible")}
    {status==="offline" && <button onClick={retry}>{tr("Reintentar")}</button>}
  </small>
}
function Amount({value,currency,fx}:{value:number;currency:string;fx?:Rate}){
  return <span className="sale-amount"><strong>{money(value,currency)}</strong>
    {currency==="MXN" && fx && <small>≈ {money(value/fx.rate,"USD")}</small>}</span>
}

export function RollCost({id,state,setState,exchange}:{id:string;exchange:Exchange}&Editor){
  const [open,setOpen]=useState(false)
  const roll=state.costs?.[id]
  const color=colors[id]
  const {currency}=state.pricing??defaultPricing
  const [unit,setUnit]=useState(roll?.currency??currency)
  const [paid,setPaid]=useState("")
  const converted=rollAmount(Number(paid),unit,currency,exchange.fx?.rate)
  return <Dialog open={open} onOpenChange={next=>{
    if(next){
      setUnit(roll?.currency??currency)
      setPaid(roll ? String(roll.paid) : "")
    }
    setOpen(next)
  }}>
    <DialogTrigger className="roll-cost" aria-label={tr("Precio de")+" "+color.name}>
      <span>{roll?money(roll.paid,roll.currency??currency)+" · "+format(roll.grams)+" g":tr("Agregar precio")}</span><Pencil size={14}/>
    </DialogTrigger>
    <DialogContent>
      <DialogTitle>{color.name} · {color.code}</DialogTitle>
      <DialogDescription>{color.series} {tr("· Usa el precio que pagaste y el peso neto original, sin la bobina.")}</DialogDescription>
      <form className="roll-form" onSubmit={e=>{
        e.preventDefault()
        const data=new FormData(e.currentTarget)
        const purchase={currency:unit,paid:Number(data.get("paid")),grams:Number(data.get("grams"))}
        setState(s=>({...s,costs:{...s.costs,[id]:purchase}}))
        setOpen(false)
        toast.success(tr("Precio guardado"))
      }}>
        <fieldset className="currency-choice">
          <legend>{tr("Moneda de compra")}</legend>
          {(["MXN","USD"] as const).map(code=><Button key={code} type="button"
            variant={unit===code?"default":"outline"} aria-pressed={unit===code}
            onClick={()=>setUnit(code)}>{code}</Button>)}
        </fieldset>
        <label>{tr("Precio pagado (")}{unit})<Input name="paid" type="number" min="0" max="1000000000" required step="any" placeholder="0.00" value={paid} onChange={e=>setPaid(e.target.value)}/></label>
        {unit!==currency && <div className="conversion-info" aria-live="polite">
          {paid!=="" && converted!=null && <strong>≈ {money(converted,currency)} {tr("por rollo")}</strong>}
          {exchange.fx ? <p>{tr("La cotización usa el tipo de cambio vigente.")}</p> :
            <p>{tr("Puedes guardar el precio. Para cotizar se necesita el tipo de cambio.")}</p>}
          <ExchangeNote exchange={exchange}/>
        </div>}
        <label>{tr("Peso neto (g)")}<Input name="grams" type="number" min=".01" max="1000000" required step="any" defaultValue={roll?.grams??1000}/></label>
        <Button type="submit">{tr("Guardar precio")}</Button>
        {roll && <Button type="button" variant="ghost" onClick={()=>{
          setState(s=>{const costs={...s.costs};delete costs[id];return {...s,costs}})
          setOpen(false)
        }}>{tr("Quitar precio")}</Button>}
      </form>
    </DialogContent>
  </Dialog>
}

type QuoteProps={model:Model;state:State;exchange:Exchange}
export function SaleBadge({model,state,exchange,open}:QuoteProps&{open:()=>void}){
  const {price,adjustedCents,missing,cfg,needsRate}=quote(model,state,exchange.fx?.rate)
  return <button className="sale-badge" onClick={open}>
    {missing.length>0 ? <><DollarSign className="missing-price" aria-hidden="true"/><span>{missing.length===1?tr("Falta 1 precio"):tr("Faltan")+" "+missing.length+" "+tr("precios")}</span></>
      :needsRate?tr("Falta tipo de cambio"):price===null?tr("Falta gramaje"):adjustedCents!==undefined?<><small>{tr("Precio ajustado")}</small>
        <Amount value={adjustedCents/100} currency={cfg.currency} fx={exchange.fx}/>
        <small>{tr("Venta sugerida")} · {money(price,cfg.currency)}</small></>:<><small>{tr("Venta sugerida")}</small><Amount value={price} currency={cfg.currency} fx={exchange.fx}/></>}
  </button>
}

function PriceRounding({model,state,setState,exchange,q}:QuoteProps&Editor&{q:ReturnType<typeof quote>}){
  const {currency}=q.cfg
  const saved=state.adjustments?.[model.n]?.[currency]
  const [limit,setLimit]=useState<Limit>(saved?.limit??20)
  const [draft,setDraft]=useState(q.adjustedCents)
  const base=q.suggestedCents
  if(base===null||base<=0)return null
  const options=roundingOptions(base,limit)
  const value=draft!==undefined&&options.includes(draft)?draft:base
  const down=options.filter(v=>v<value).at(-1)
  const up=options.find(v=>v>value)
  function save(cents?:number){
    if(cents!==undefined&&!options.includes(cents))return
    setState(current=>{
      const adjustments={...current.adjustments}
      const entry={...adjustments[model.n]}
      if(cents!==undefined)entry[currency]={cents,limit}
      else delete entry[currency]
      if(entry.MXN||entry.USD)adjustments[model.n]=entry
      else delete adjustments[model.n]
      return {...current,adjustments}
    })
    setDraft(cents)
    toast.success(cents===undefined?tr("Precio sugerido restaurado"):tr("Precio ajustado guardado"))
  }
  return <div className="price-rounding">
    {q.adjustedCents!==undefined&&<header><strong>{tr("Precio ajustado")}</strong>
      <Amount value={q.adjustedCents/100} currency={currency} fx={exchange.fx}/></header>}
    {saved&&q.adjustedCents===undefined&&saved.cents!==base&&<p role="status">
      {tr("El ajuste anterior supera el límite actual. Se usa el precio sugerido.")}
    </p>}
    <details>
      <summary>{tr("Redondear precio")}</summary>
      <fieldset>
        <legend>{tr("Límite desde el precio sugerido")} · {currency}</legend>
        <div className="round-limits">
          {limits.map(n=><button key={n} aria-pressed={limit===n} onClick={()=>{
            setLimit(n)
            if(!roundingOptions(base,n).includes(value))setDraft(undefined)
          }}>±{n}</button>)}
        </div>
      </fieldset>
      <div className="round-step">
        <Button variant="outline" disabled={down===undefined} aria-label={tr("Redondear hacia abajo")} onClick={()=>setDraft(down)}><Minus/></Button>
        <output aria-live="polite"><strong>{money(value/100,currency)}</strong>
          <small>{value===base?tr("Venta sugerida"):(value>base?"+":"") + format((value-base)/100)}</small>
        </output>
        <Button variant="outline" disabled={up===undefined} aria-label={tr("Redondear hacia arriba")} onClick={()=>setDraft(up)}><Plus/></Button>
      </div>
      {value<Math.round(q.cost*100)&&<p className="text-amber" role="alert">{tr("Este precio queda por debajo del costo unitario.")}</p>}
      <Button className="full" disabled={value===base||(value===q.adjustedCents&&limit===saved?.limit)}
        onClick={()=>save(value)}>{tr("Guardar precio ajustado")}</Button>
      {saved&&<Button className="full" variant="ghost" onClick={()=>save()}>{tr("Usar precio sugerido")}</Button>}
    </details>
  </div>
}

export function SaleDetail({model,state,setState,exchange}:QuoteProps&Editor){
  const q=quote(model,state,exchange.fx?.rate)
  const {cfg}=q
  const rows:[string,number][]=[
    [tr("Filamento"),q.material],[tr("Reserva"),q.reserve],[tr("Máquina"),q.machine],[tr("Luz"),q.electricity],
    [tr("Montaje"),q.labor],[tr("Empaque y extras"),cfg.packaging],[tr("Costo unitario"),q.cost],
    [cfg.method==="margin"?tr("Ganancia por margen"):tr("Ganancia por recargo"),(q.price??0)-q.cost]]
  return <section className="sale-detail">
    <header><strong>{tr("Venta sugerida por unidad")}</strong>
      {q.price!==null && <Amount value={q.price} currency={cfg.currency} fx={exchange.fx}/>}
    </header>
    <PriceRounding key={[model.n,cfg.currency,q.suggestedCents].join("-")} model={model} q={q}
      state={state} setState={setState} exchange={exchange}/>
    {q.missing.length>0 && <p>{tr("Agrega los precios que faltan para cotizar.")}</p>}
    {q.needsRate && <p>{tr("Se necesita el tipo de cambio para cotizar.")}</p>}
    {q.unknownWeight && <p>{tr("Falta el peso del negro de Pidgeot.")}</p>}
    <details key={model.n}>
      <summary>{tr("Costos y precios de filamento")}</summary>
      {q.materials.map(({id,cg,cost})=><div className="cost-row" key={id}>
        <span>{colors[id].name} · {cg?grams(cg):tr("Sin peso")}{cost!=null && <small>{money(cost,cfg.currency)}</small>}</span>
        <RollCost id={id} exchange={exchange} state={state} setState={setState}/>
      </div>)}
      {q.price!==null && <>
        {rows.map(([label,value])=>value!==0 && <div className="cost-row" key={label}><span>{label}</span>{money(value,cfg.currency)}</div>)}
        <p>{format(q.hours)} {tr("h de impresión ·")} {q.profile?tr("Placas importadas"):tr("Estimación por gramos/hora")} · {cfg.method==="margin"?tr("Margen"):tr("Recargo")} {format(cfg.profit)} %</p>
      </>}
    </details>
    {(cfg.currency==="MXN" || q.materials.some(m=>state.costs?.[m.id]?.currency==="MXN"))&&<ExchangeNote exchange={exchange}/>}
  </section>
}

export function PriceSettings({state,setState,exchange,inventory}:Editor&{exchange:Exchange;inventory:()=>void}){
  const cfg=state.pricing??defaultPricing
  const {currency,method}=cfg
  const w=state.workshop??defaults
  function patch(update:Partial<Pricing>){
    const result=pricingSchema.safeParse({...cfg,...update})
    if(!result.success){toast.error(tr("El margen debe ser menor que 100 %."));return}
    setState(s=>({...s,pricing:result.data}))
  }
  function field(key:"profit"|"machine"|"purchasePrice"|"usefulHours"|"electricity"|"watts"|"labor"|"packaging",label:string){
    const max=key==="profit"?(method==="margin"?99.99:1000):1e9
    if(key==="profit")return <PercentControl label={label} value={cfg.profit} max={max} step={0.01} onChange={profit=>patch({profit})}/>
    return <label key={key+cfg[key]+currency}>{label}
      <Input type="number" min={0} max={max} step="any" placeholder="0" defaultValue={cfg[key]||""}
        onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur()}}
        onBlur={e=>{
          if(!e.target.validity.valid){toast.error(tr("Introduce un valor entre 0 y")+" "+max);e.target.value=String(cfg[key]);return}
          if(Number(e.target.value)!==cfg[key])patch({[key]:Number(e.target.value)})
        }}/>
    </label>
  }
  const next=currency==="MXN"?"USD":"MXN"
  return <div className="price-settings">
    <section>
      <h2>{tr("Precio de venta")}</h2>
      <p>{tr("Solo necesitas registrar el costo de cada filamento. Los campos vacíos valen cero y se guardan al salir del campo.")}</p>
      <Button variant="outline" onClick={inventory}>{Object.keys(state.costs??{}).length} {tr("de")} {Object.keys(colors).length} {tr("precios · Filamentos")} <ArrowRight/></Button>
      <div className="pricing-fields">
        <label>{tr("Moneda de trabajo")}<select value={currency} onChange={()=>{
          try{
            const changed=changeCurrency(state,exchange.fx?.rate)
            const hasAmounts=Object.keys(state.costs??{}).length || cfg.machine || cfg.purchasePrice || cfg.electricity || cfg.labor || cfg.packaging
            if(hasAmounts && !window.confirm(tr("¿Cambiar de")+" "+currency+" "+tr("a")+" "+next+tr("? Se convertirán los gastos del taller. Cada rollo conservará su moneda de compra.")))return
            setState(changed)
          }catch(e){toast.error((e as Error).message)}
        }}><option>MXN</option><option>USD</option></select></label>
        <ExchangeNote exchange={exchange}/>
        <label>{tr("Cómo calcular la ganancia")}<select value={method} onChange={e=>patch({method:e.target.value as Pricing["method"]})}>
          <option value="margin">{tr("Margen sobre venta")}</option><option value="markup">{tr("Recargo sobre costo")}</option>
        </select></label>
        {field("profit",method==="margin"?tr("Margen (%)"):tr("Recargo (%)"))}
      </div>
      <p>{tr("Con")} {money(100,currency)} {tr("de costo y")} {format(cfg.profit)} {tr("% de")} {method==="margin"?tr("margen"):tr("recargo")}{tr(", venderías en")} {money(method==="margin"?100/(1-cfg.profit/100):100+cfg.profit,currency)}.</p>
      <label className="charge-reserve"><input type="checkbox" role="switch" checked={cfg.includeReserve} onChange={e=>patch({includeReserve:e.target.checked})}/> {tr("Incluir la reserva de")} {state.reserve} {tr("% en el costo del material")}</label>
    </section>
    <section>
      <h2>{tr("Gastos opcionales ·")} {currency}</h2>
      <p>{tr("Usamos las horas de las placas importadas o una estimación de")} {format(w.rate)} {tr("g/h. La tarifa de máquina excluye la luz.")}</p>
      <div className="pricing-fields">
        {field("machine",tr("Tarifa de máquina por hora"))}
        {field("packaging",tr("Empaque y extras por pieza"))}
        {field("watts",tr("Potencia media (W)"))}
        {field("electricity",tr("Precio por kWh"))}
        {field("labor",tr("Montaje por hora"))}
      </div>
      <details className="depreciation">
        <summary>{tr("Calcular tarifa por desgaste de la impresora")}</summary>
        <div className="pricing-fields">
          {field("purchasePrice",tr("Precio de la impresora"))}
          {field("usefulHours",tr("Vida útil en horas"))}
        </div>
        <p>{tr("Dividimos el precio entre las horas de vida útil. Si indicas una tarifa por hora, esa tarifa tiene prioridad.")}</p>
      </details>
      <p>{tr("Máquina por hora ·")} {money(machineRate(cfg),currency)}. {!!cfg.watts!==!!cfg.electricity?tr("Completa potencia y precio por kWh para cobrar luz.")+" ":""}{tr("Luz por hora ·")} {money(cfg.watts*cfg.electricity/1000,currency)}{tr(". Montaje por pieza ·")} {w.assembly} min.</p>
    </section>
  </div>
}
