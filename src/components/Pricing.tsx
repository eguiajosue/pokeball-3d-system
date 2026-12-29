import { useEffect, useState, type Dispatch, type SetStateAction } from "react"
import { DollarSign, Pencil, ArrowRight } from "lucide-react"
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
const currencyFormat=new Intl.NumberFormat("es-MX",{minimumFractionDigits:2,maximumFractionDigits:2})
function money(n:number, currency:string){return "$"+currencyFormat.format(n)+" "+currency}
export function ExchangeNote({exchange}:{exchange:Exchange}){
  const {fx,status,retry}=exchange
  return <small className="fx-note">
    {fx ? <>1 USD = {format(fx.rate,6)} MXN · Frankfurter · {fx.date}{status==="offline"?" · Última tasa guardada":""}</>
      : status==="loading"?"Consultando tipo de cambio…":"Tipo de cambio no disponible"}
    {status==="offline" && <button onClick={retry}>Reintentar</button>}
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
    <DialogTrigger className="roll-cost" aria-label={"Precio de "+color.name}>
      <span>{roll?money(roll.paid,roll.currency??currency)+" · "+format(roll.grams)+" g":"Agregar precio"}</span><Pencil size={14}/>
    </DialogTrigger>
    <DialogContent>
      <DialogTitle>{color.name} · {color.code}</DialogTitle>
      <DialogDescription>{color.series} · Usa el precio que pagaste y el peso neto original, sin la bobina.</DialogDescription>
      <form className="roll-form" onSubmit={e=>{
        e.preventDefault()
        const data=new FormData(e.currentTarget)
        const purchase={currency:unit,paid:Number(data.get("paid")),grams:Number(data.get("grams"))}
        setState(s=>({...s,costs:{...s.costs,[id]:purchase}}))
        setOpen(false)
        toast.success("Precio guardado")
      }}>
        <fieldset className="currency-choice">
          <legend>Moneda de compra</legend>
          {(["MXN","USD"] as const).map(code=><Button key={code} type="button"
            variant={unit===code?"default":"outline"} aria-pressed={unit===code}
            onClick={()=>setUnit(code)}>{code}</Button>)}
        </fieldset>
        <label>Precio pagado ({unit})<Input name="paid" type="number" min="0" max="1000000000" required step="any" placeholder="0.00" value={paid} onChange={e=>setPaid(e.target.value)}/></label>
        {unit!==currency && <div className="conversion-info" aria-live="polite">
          {paid!=="" && converted!=null && <strong>≈ {money(converted,currency)} por rollo</strong>}
          {exchange.fx ? <p>La cotización usa el tipo de cambio vigente.</p> :
            <p>Puedes guardar el precio. Para cotizar se necesita el tipo de cambio.</p>}
          <ExchangeNote exchange={exchange}/>
        </div>}
        <label>Peso neto (g)<Input name="grams" type="number" min=".01" max="1000000" required step="any" defaultValue={roll?.grams??1000}/></label>
        <Button type="submit">Guardar precio</Button>
        {roll && <Button type="button" variant="ghost" onClick={()=>{
          setState(s=>{const costs={...s.costs};delete costs[id];return {...s,costs}})
          setOpen(false)
        }}>Quitar precio</Button>}
      </form>
    </DialogContent>
  </Dialog>
}

type QuoteProps={model:Model;state:State;exchange:Exchange}
export function SaleBadge({model,state,exchange,open}:QuoteProps&{open:()=>void}){
  const {price,missing,cfg,needsRate}=quote(model,state,exchange.fx?.rate)
  return <button className="sale-badge" onClick={open}>
    {missing.length>0 ? <><DollarSign className="missing-price" aria-hidden="true"/><span>{missing.length===1?"Falta 1 precio":"Faltan "+missing.length+" precios"}</span></>
      :needsRate?"Falta tipo de cambio":price===null?"Falta gramaje":<><small>Venta sugerida</small><Amount value={price} currency={cfg.currency} fx={exchange.fx}/></>}
  </button>
}

export function SaleDetail({model,state,setState,exchange}:QuoteProps&Editor){
  const q=quote(model,state,exchange.fx?.rate)
  const {cfg}=q
  const rows:[string,number][]=[
    ["Filamento",q.material],["Reserva",q.reserve],["Máquina",q.machine],["Luz",q.electricity],
    ["Montaje",q.labor],["Empaque y extras",cfg.packaging],["Costo unitario",q.cost],
    [cfg.method==="margin"?"Ganancia por margen":"Ganancia por recargo",(q.price??0)-q.cost]]
  return <section className="sale-detail">
    <header><strong>Venta sugerida por unidad</strong>
      {q.price!==null && <Amount value={q.price} currency={cfg.currency} fx={exchange.fx}/>}
    </header>
    {q.missing.length>0 && <p>Agrega los precios que faltan para cotizar.</p>}
    {q.needsRate && <p>Se necesita el tipo de cambio para cotizar.</p>}
    {q.unknownWeight && <p>Falta el peso del negro de Pidgeot.</p>}
    <details open={q.missing.length>0 || undefined}>
      <summary>Costos y precios de filamento</summary>
      {q.materials.map(({id,cg,cost})=><div className="cost-row" key={id}>
        <span>{colors[id].name} · {cg?grams(cg):"Sin peso"}{cost!=null && <small>{money(cost,cfg.currency)}</small>}</span>
        <RollCost id={id} exchange={exchange} state={state} setState={setState}/>
      </div>)}
      {q.price!==null && <>
        {rows.map(([label,value])=>value!==0 && <div className="cost-row" key={label}><span>{label}</span>{money(value,cfg.currency)}</div>)}
        <p>{format(q.hours)} h de impresión · {q.profile?"Placas importadas":"Estimación por gramos/hora"} · {cfg.method==="margin"?"Margen":"Recargo"} {format(cfg.profit)} %</p>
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
    if(!result.success){toast.error("El margen debe ser menor que 100 %.");return}
    setState(s=>({...s,pricing:result.data}))
  }
  function field(key:"profit"|"machine"|"purchasePrice"|"usefulHours"|"electricity"|"watts"|"labor"|"packaging",label:string){
    const max=key==="profit"?(method==="margin"?99.99:1000):1e9
    return <label key={key+cfg[key]+currency}>{label}
      <Input type="number" min={0} max={max} step="any" placeholder="0" defaultValue={cfg[key]||""}
        onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur()}}
        onBlur={e=>{
          if(!e.target.validity.valid){toast.error("Introduce un valor entre 0 y "+max);e.target.value=String(cfg[key]);return}
          if(Number(e.target.value)!==cfg[key])patch({[key]:Number(e.target.value)})
        }}/>
    </label>
  }
  const next=currency==="MXN"?"USD":"MXN"
  return <div className="price-settings">
    <section>
      <h2>Precio de venta</h2>
      <p>Solo necesitas registrar el costo de cada filamento. Los campos vacíos valen cero y se guardan al salir del campo.</p>
      <Button variant="outline" onClick={inventory}>{Object.keys(state.costs??{}).length} de {Object.keys(colors).length} precios · Filamentos <ArrowRight/></Button>
      <div className="pricing-fields">
        <label>Moneda de trabajo<select value={currency} onChange={()=>{
          try{
            const changed=changeCurrency(state,exchange.fx?.rate)
            const hasAmounts=Object.keys(state.costs??{}).length || cfg.machine || cfg.purchasePrice || cfg.electricity || cfg.labor || cfg.packaging
            if(hasAmounts && !window.confirm("¿Cambiar de "+currency+" a "+next+"? Se convertirán los gastos del taller. Cada rollo conservará su moneda de compra."))return
            setState(changed)
          }catch(e){toast.error((e as Error).message)}
        }}><option>MXN</option><option>USD</option></select></label>
        <ExchangeNote exchange={exchange}/>
        <label>Cómo calcular la ganancia<select value={method} onChange={e=>patch({method:e.target.value as Pricing["method"]})}>
          <option value="margin">Margen sobre venta</option><option value="markup">Recargo sobre costo</option>
        </select></label>
        {field("profit",method==="margin"?"Margen (%)":"Recargo (%)")}
      </div>
      <p>Con {money(100,currency)} de costo y {format(cfg.profit)} % de {method==="margin"?"margen":"recargo"}, venderías en {money(method==="margin"?100/(1-cfg.profit/100):100+cfg.profit,currency)}.</p>
      <label className="charge-reserve"><input type="checkbox" checked={cfg.includeReserve} onChange={e=>patch({includeReserve:e.target.checked})}/> Incluir la reserva de {state.reserve} % en el costo del material</label>
    </section>
    <section>
      <h2>Gastos opcionales · {currency}</h2>
      <p>Usamos las horas de las placas importadas o una estimación de {format(w.rate)} g/h. La tarifa de máquina excluye la luz.</p>
      <div className="pricing-fields">
        {field("machine","Tarifa de máquina por hora")}
        {field("packaging","Empaque y extras por pieza")}
        {field("watts","Potencia media (W)")}
        {field("electricity","Precio por kWh")}
        {field("labor","Montaje por hora")}
      </div>
      <details className="depreciation">
        <summary>Calcular tarifa por desgaste de la impresora</summary>
        <div className="pricing-fields">
          {field("purchasePrice","Precio de la impresora")}
          {field("usefulHours","Vida útil en horas")}
        </div>
        <p>Dividimos el precio entre las horas de vida útil. Si indicas una tarifa por hora, esa tarifa tiene prioridad.</p>
      </details>
      <p>Máquina por hora · {money(machineRate(cfg),currency)}. {!!cfg.watts!==!!cfg.electricity?"Completa potencia y precio por kWh para cobrar luz. ":""}Luz por hora · {money(cfg.watts*cfg.electricity/1000,currency)}. Montaje por pieza · {w.assembly} min.</p>
    </section>
  </div>
}
