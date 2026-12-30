import {balances} from "@/lib/stock"
import { useState } from "react"
import { Download, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { colors } from "@/lib/catalog"
import { dexNo, grams, type Model, type State, type Order } from "@/lib/domain"
import { language, tr } from "@/lib/i18n"
import { requestLines, validRolls, type Selection } from "@/lib/colorRequest"
import { Button } from "./ui/button"
import { FilamentSample } from "./FilamentSample"
import "./colorRequest.css"

type Props={state:State;models:Model[];originals:Model[]}

export function ColorRequest({state,models,originals}:Props){
  const en=language==="en"
  const t=(es:string,eng:string)=>en?eng:es
  const [order,setOrder]=useState<Order>({})
  const [code,setCode]=useState("")
  const [qty,setQty]=useState("1")
  const [choices,setChoices]=useState<Selection>({})
  const [original,setOriginal]=useState(false)
  const [busy,setBusy]=useState(false)
  const selected=models.filter(m=>order[m.n])
  const stock=balances(state.stock)
  const lines=requestLines(original?originals:models,order,state.reserve,state.owned,choices,stock)
  const requested=lines.filter(r=>r.selected)
  const valid=requested.length>0&&requested.every(validRolls)
  const canAdd=!!code&&Number.isInteger(+qty)&&+qty>0&&+qty+(order[code]??0)<=9999
  function update(next:Order){
    setOrder(next)
    // Keep explicit color choices, but recalculate roll quantities after recipe changes.
    setChoices(prev=>Object.fromEntries(Object.entries(prev).map(([id,v])=>[id,{selected:v.selected}])))
  }
  function patch(id:string,values:Selection[string]){
    setChoices(prev=>({...prev,[id]:{...prev[id],...values}}))
  }
  async function download(){
    if(!valid||busy)return
    setBusy(true)
    try{
      const {requestPdf}=await import("@/lib/requestPdf")
      const {bytes,folio}=await requestPdf(requested,state.reserve,en)
      const a=document.createElement("a")
      a.href=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:"application/pdf"}))
      a.download=t("Solicitud-colores-","Color-request-")+folio+".pdf"
      document.body.append(a)
      a.click()
      a.remove()
      setTimeout(()=>URL.revokeObjectURL(a.href),60000)
    }catch{toast.error(t("No se pudo generar la solicitud. Inténtalo de nuevo.","Unable to generate the request. Try again."))}
    finally{setBusy(false)}
  }
  return <div className="remissions request-page">
    <section className="dispatch-panel">
      <header>
        <h2>{t("Pokébolas a imprimir","Poké Balls to print")}</h2>
        {!!Object.keys(state.order).length&&<Button variant="outline" onClick={()=>{setOrder({...state.order});setChoices({})}}>
          {t("Usar lote actual","Use current batch")}
        </Button>}
      </header>
      <form onSubmit={e=>{
        e.preventDefault()
        if(!canAdd)return
        update({...order,[code]:(order[code]??0)+Number(qty)})
        setCode("")
        setQty("1")
      }}>
        <label>Pokémon<select value={code} onChange={e=>setCode(e.target.value)}>
          <option value="">{t("Seleccionar modelo","Choose model")}</option>
          {models.map(m=><option key={m.n} value={m.n}>{dexNo(m.n)} · {m.name}</option>)}
        </select></label>
        <label>{t("Cantidad","Quantity")}<input type="number" inputMode="numeric" min="1" max={9999-(order[code]??0)} value={qty} onChange={e=>setQty(e.target.value)}/></label>
        <Button type="submit" disabled={!canAdd}><Plus/>{t("Agregar","Add")}</Button>
      </form>
      <div className="request-models">
        {selected.map(m=><Button key={m.n} variant="secondary" aria-label={tr("Quitar")+" "+m.name} onClick={()=>{
          const next={...order}
          delete next[m.n]
          update(next)
        }}>{m.name} × {order[m.n]} <Trash2/></Button>)}
      </div>
      <h3>{t("Colores para solicitar","Colors to request")}</h3>
      {selected.some(m=>m.substitutions?.length)&&<label className="request-original">
        <input type="checkbox" checked={original} onChange={e=>{setOriginal(e.target.checked);setChoices({})}}/>
        {t("Usar recetas originales sin sustituciones","Use original recipes without substitutions")}
      </label>}
      <p>{t("Preseleccionamos los colores que faltan. También puedes marcar un color disponible si se te acaba de terminar.","Missing colors are preselected. You can also select a color marked available if you just ran out.")}</p>
      {lines.length>0&&<div className="request-filters">
        <Button variant="outline" onClick={()=>setChoices({})}>{t("Solo faltantes","Missing only")}</Button>
        <Button variant="outline" onClick={()=>setChoices(Object.fromEntries(lines.map(r=>[r.id,{selected:false}])))}>{t("Desmarcar todos","Clear selection")}</Button>
      </div>}
      {lines.map(row=>{
        const c=colors[row.id]
        return <div key={row.id} className="request-color">
          <label>
            <input type="checkbox" checked={row.selected} onChange={e=>patch(row.id,{selected:e.target.checked})}/>
            <FilamentSample color={c}/>
            <span><strong>{c.name}</strong>
              <small>{c.series} · {c.code}</small>
              {stock&&<small>{tr("Disponible")} · {grams(row.available)}</small>}
              <small>{row.have?(stock?tr("Requerido"):tr("Disponible")):t("Faltante","Missing")} · {row.partial?tr("Peso por confirmar"):grams(stock&&!row.have?row.shortage:row.required)}</small>
            </span>
          </label>
          <label>{tr("Rollos")}
            <input type="number" min="1" inputMode="numeric" aria-label={tr("Rollos")+" · "+c.name}
              value={row.rolls} disabled={!row.selected} aria-invalid={row.selected&&!validRolls(row)}
              onChange={e=>patch(row.id,{rolls:e.target.value})}/>
          </label>
        </div>
      })}
    </section>
    <section className="dispatch-panel dispatch-summary">
      <h2>{t("Compra para Contabilidad","Accounting request")}</h2>
      <dl aria-live="polite">
        <div><dt>Pokémon</dt><dd>{selected.length}</dd></div>
        <div><dt>{tr("Colores")}</dt><dd>{requested.length}</dd></div>
        <div><dt>{t("Rollos de 1 kg","1 kg spools")}</dt><dd>{valid?requested.reduce((sum,r)=>sum+Number(r.rolls),0):"—"}</dd></div>
      </dl>
      <p>{t("Estimación con reserva del ","Estimated with a reserve of ")}{state.reserve} %. {t("Revisa los rollos antes de descargar. Las cantidades se recalculan al cambiar los modelos.","Check spool counts before downloading. Quantities recalculate when models change.")}</p>
      {requested.some(r=>r.partial)&&<p>{tr("Falta el peso del negro de Pidgeot.")} {t("Confirma los rollos manualmente.","Confirm spool count manually.")}</p>}
      {!valid&&!!lines.length&&<p role="status">{!requested.length?t("Selecciona un color para continuar.","Select a color to continue."):t("Indica rollos enteros a partir de 1.","Enter whole spool quantities starting at 1.")}</p>}
      <Button disabled={!valid||busy} onClick={download}><Download/>{busy?t("Generando…","Generating…"):t("Descargar solicitud PDF","Download request PDF")}</Button>
      <p>{t("Comparte el PDF con Contabilidad. Esta solicitud no modifica el inventario ni el lote.","Share the PDF with Accounting. This request leaves your inventory and batch unchanged.")}</p>
    </section>
  </div>
}
