import { useState, type Dispatch, type SetStateAction } from "react"
import { Download, FileText, Trash2, Plus } from "lucide-react"
import { toast } from "sonner"
import { Button } from "./ui/button"
import { RollCost, ExchangeNote, type useExchange } from "./Pricing"
import { language, tr } from "@/lib/i18n"
import { colors, modelById } from "@/lib/catalog"
import { grams, dexNo, type Model, type Movement, type Order, type State } from "@/lib/domain"
import { money, prepareDelivery, roundingTotal, signedAmount, totals, type DocumentData } from "@/lib/delivery"
import { FilamentSample } from "./FilamentSample"
import logo from "@/data/emd.png"
import "./remissions.css"

type Props={
  models:Model[];state:State;setState:Dispatch<SetStateAction<State>>
  exchange:ReturnType<typeof useExchange>;source:Movement|"batch"|undefined
  reset:()=>void;openPidgeot:()=>void
}

export function Remissions({models,state,setState,exchange,source,reset,openPidgeot}:Props){
  const en=language==="en"
  const t=(es:string,english:string)=>en?english:es
  const history=typeof source==="object"?source:undefined
  const [order,setOrder]=useState<Order>(()=>source==="batch"?state.order:{})
  const [code,setCode]=useState("")
  const [editing,setEditing]=useState<{n:number;raw:string}>()
  const [qty,setQty]=useState("1")
  const [busy,setBusy]=useState(false)
  const [issued,setIssued]=useState<DocumentData>()
  const [stamp]=useState(()=>{
    const date=history?new Date(history.date):new Date()
    const day=[date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")]
    const id=history?.id??crypto.randomUUID()
    return {date:day.join("-"),folio:"R-"+day.join("")+"-"+id.slice(0,8).toUpperCase()}
  })
  const recipes=history?.recipes
  const selected=recipes?recipes.map(r=>({...modelById[r.n],f:r.f,cg:Object.values(r.f).reduce((s,v)=>s+v,0)})):models
  const counts=recipes?Object.fromEntries(recipes.map(r=>[r.n,r.qty])):order
  const result=prepareDelivery(selected,counts,state,exchange.fx?.rate)
  const delivery=issued??history?.delivery??result.delivery
  const items=delivery?.rows??selected.filter(m=>counts[m.n]).map(m=>({n:m.n,qty:counts[m.n]}))
  const total=delivery&&totals(delivery.rows)
  const locked=!!history||!!issued||busy
  const adjusted=delivery?.rows.some(r=>r.suggested!==undefined)
  const rounding=delivery?roundingTotal(delivery.rows):0
  const gain=delivery?.method==="markup"?tr("Recargo"):tr("Margen")
  const valid=!!code&&Number.isInteger(Number(qty))&&Number(qty)>0&&Number(qty)+(order[code]??0)<=9999
  function change(n:number,value:number){
    if(!Number.isInteger(value)||value<0||value>9999)return
    const next={...order}
    if(order[n]===value)return
    if(value)next[n]=value
    else delete next[n]
    setOrder(next)
  }
  async function download(detail:boolean){
    if(!delivery||busy||editing!==undefined)return
    const data=issued??{...delivery,...stamp}
    setBusy(true)
    try{
      const {deliveryPdf}=await import("@/lib/deliveryPdf")
      const bytes=await deliveryPdf(data,detail,en)
      const a=document.createElement("a")
      a.href=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:"application/pdf"}))
      a.download=(en?"Delivery-":"Remision-")+data.folio+"-"+(detail?t("detallada","detailed"):t("inventario","inventory"))+".pdf"
      document.body.append(a)
      a.click()
      a.remove()
      setTimeout(()=>URL.revokeObjectURL(a.href),60000)
      if(history?.recipes&&!issued){
        // Keep later downloads of this production at the same prices, even after cost changes.
        setState(current=>({...current,movements:current.movements.map(m=>
          m.id===history.id?{...m,delivery,recipes:undefined}:m)}))
      }
      setIssued(data)
    }catch{toast.error(t("No se pudo generar el PDF. Vuelve a intentarlo.","Could not generate PDF. Please try again."))}
    finally{setBusy(false)}
  }
  return <div className="remissions">
    <section className="dispatch-panel">
      <header><h2>{history?t("Producción registrada","Recorded batch"):source==="batch"?t("Copia del lote","Batch copy"):t("Entrega independiente","Independent delivery")}</h2>
        <Button variant="outline" disabled={busy} onClick={reset}><Plus/>{t("Nueva remisión","New delivery")}</Button>
      </header>
      {!locked&&<>
        <p>{t("Ajusta las piezas entregadas sin modificar tu lote ni el inventario.","Adjust delivered quantities without changing your batch or inventory.")}</p>
        <form onSubmit={e=>{e.preventDefault();if(valid){change(+code,(order[code]??0)+Number(qty));setCode("");setQty("1")}}}>
          <label>Pokémon<select value={code} onChange={e=>setCode(e.target.value)}>
            <option value="">{t("Seleccionar modelo","Choose model")}</option>
            {models.map(m=><option key={m.n} value={m.n}>{dexNo(m.n)} · {m.name}</option>)}
          </select></label>
          <label>{t("Cantidad","Quantity")}<input type="number" inputMode="numeric" min="1" max={9999-(order[code]??0)} value={qty} onChange={e=>setQty(e.target.value)}/></label>
          <Button disabled={!valid} type="submit"><Plus/>{t("Agregar","Add")}</Button>
        </form>
      </>}
      {recipes&&!issued&&<p>{t("Receta guardada del lote. Se usan los precios actuales porque faltaban costos al registrarlo.","Saved batch recipe. Using current prices because costs were missing when recorded.")}</p>}
      {!items.length&&<p>{t("Selecciona una Pokébola y agrega la cantidad entregada.","Select a Poké Ball and add the quantity delivered.")}</p>}
      {items.map(({n,qty},i)=>{
        const row=delivery?.rows[i]
        return <div className="dispatch-item" key={n}>
          <div><strong>{modelById[n].name} × {qty}</strong>
            {row&&<p>{t("Costo","Cost")} {money(row.cost)} + {gain.toLowerCase()} {money((row.suggested??row.price)-row.cost)} = {money(row.suggested??row.price)} {tr("por pieza")}</p>}
            {row?.suggested!==undefined&&<p>{tr("Precio ajustado")} · {money(row.price)} ({signedAmount(row.price-row.suggested)})</p>}
          </div>
          {row&&<strong>{money(row.price*qty)}</strong>}
          {!locked&&<div className="dispatch-edit">
            <input aria-label={tr("Cantidad de")+" "+modelById[n].name} type="number" min="1" max="9999" inputMode="numeric" value={editing?.n===n?editing.raw:qty} onChange={e=>{
              if(e.target.validity.valid && e.target.value){
                setEditing(undefined)
                change(n,e.target.valueAsNumber)
              }else setEditing({n,raw:e.target.value})
            }} onBlur={e=>{
              setEditing(undefined)
              const value=e.target.valueAsNumber
              if(!e.target.validity.valid||!value)e.target.value=String(qty)
              else change(n,value)
            }} onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur()}}/>
            <Button variant="ghost" size="icon" aria-label={tr("Quitar")+" "+modelById[n].name} onClick={()=>change(n,0)}><Trash2/></Button>
          </div>}
        </div>
      })}
      {!delivery&&result.missing.length>0&&<section>
        <h3>{t("Completa los precios para descargar","Complete prices to download")}</h3>
        {result.missing.map(id=><div className="dispatch-cost" key={id}><FilamentSample color={colors[id]}/><span>{colors[id].name} · {colors[id].code}</span>
          <RollCost id={id} state={state} setState={setState} exchange={exchange}/></div>)}
      </section>}
      {!delivery&&result.needsRate&&<><p>{tr("Se necesita el tipo de cambio para cotizar.")}</p><ExchangeNote exchange={exchange}/></>}
      {!delivery&&result.unknownWeight&&<Button variant="outline" onClick={openPidgeot}>{tr("Falta el peso del negro de Pidgeot.")}</Button>}
      {!delivery&&result.overflow&&<p>{t("El importe es demasiado alto. Revisa los costos.","Amount too large. Check costs.")}</p>}
    </section>
    <section className="dispatch-panel dispatch-summary">
      <header><img src={logo} alt="EMD Marketing & Design"/><strong>{stamp.date}</strong></header>
      <h2>{t("Remisión","Delivery note")}</h2>
      <p>{stamp.folio}</p>
      {delivery&&total&&<dl>
        <div><dt>{t("Piezas","Units")}</dt><dd>{total.pieces}</dd></div>
        <div><dt>{t("Costo sin ganancia","Base cost")}</dt><dd>{money(total.cost)}</dd></div>
        <div><dt>{gain} · {delivery.profit}%</dt><dd>{money(total.price-total.cost-rounding)}</dd></div>
        {adjusted&&<div><dt>{t("Redondeo","Rounding")}</dt><dd>{signedAmount(rounding)}</dd></div>}
        <div><dt>Total {delivery.currency}</dt><dd>{money(total.price)}</dd></div>
      </dl>}
      <Button disabled={!delivery||busy||editing!==undefined} onClick={()=>download(false)}><Download/>{t("Inventario","Inventory")} · PDF</Button>
      <Button disabled={!delivery||busy||editing!==undefined} variant="outline" onClick={()=>download(true)}><FileText/>{t("Copia detallada","Detailed copy")} · PDF</Button>
      <p aria-live="polite">{busy?t("Generando PDF…","Generating PDF…"):t("La copia detallada incluye filamentos y gramos estimados por modelo, sin reserva.","The detailed copy includes filament and estimated grams by model, excluding spare material.")} {total&&grams(total.cg)}</p>
      {issued&&<p>{t("Ambas copias conservan estos datos. Para modificar la entrega crea otra remisión.","Both copies retain these values. Start a new delivery to make changes.")}</p>}
    </section>
  </div>
}
