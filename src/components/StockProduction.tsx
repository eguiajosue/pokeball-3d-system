import {useState} from "react"
import {type State,type Model,calculate,registerProduction,grams} from "@/lib/domain"
import {allocate,balances,confidence,rollName} from "@/lib/stock"
import {colors} from "@/lib/catalog"
import {tr} from "@/lib/i18n"
import {Button} from "./ui/button"
import {DialogContent,DialogTitle,DialogDescription} from "./ui/dialog"
import {t,statusText} from "./Stock"
import {toast} from "sonner"

export function StockProduction({state,models,rate,done,close,review}:{
  state:State;models:Model[];rate?:number;done:(state:State)=>void;close:()=>void;review:(id:string)=>void
}){
  const rolls=state.stock!.rolls
  const {rows}=calculate(models,state.order,state.reserve,state.owned,balances(state.stock))
  const [draft,setDraft]=useState<Record<string,string>>({})
  const [first,setFirst]=useState<Record<string,string>>({})
  const [confirmed,setConfirmed]=useState(false)
  const amounts=Object.fromEntries(rows.map(r=>[r.id,Math.round(Number(draft[r.id]??r.base/100)*100)]))
  const valid=Object.values(amounts).every(n=>Number.isSafeInteger(n)&&n>0&&n<=1e10)
  const plan=allocate(rolls,valid?amounts:{},first)
  return <DialogContent className="stock-production">
    <DialogTitle>{tr("Registrar producción")}</DialogTitle>
    <DialogDescription>{t("Se descuenta la receta sin reserva. Corrige los gramos de cada color si conoces el consumo final. Se usan primero los rollos que mejor cubren cada cantidad.","Only the base recipe is deducted. Adjust each color if you know the final usage. Best-fitting spools are used first.")}</DialogDescription>
    <form className="stock-form" onSubmit={e=>{
      e.preventDefault()
      try{done(registerProduction(state,models,rate,{amounts,first,confirmed}))}
      catch{toast.error(tr("Revisa los colores y gramajes del lote."))}
    }}>
      {rows.map(r=>{
        const candidates=rolls.filter(s=>s.color===r.id&&s.cg&&!s.external)
        return <section key={r.id}>
          <div className="stock-line"><strong>{colors[r.id].name}</strong>
            <Button type="button" variant="outline" onClick={()=>review(r.id)}>{tr("Disponible")} · {grams(r.available)}</Button></div>
          <label>{t("Consumo (g)","Usage (g)")} · {colors[r.id].code}
            <input required type="number" min=".01" max="100000000" step=".01" value={draft[r.id]??r.base/100}
              onChange={e=>{setDraft({...draft,[r.id]:e.target.value});setConfirmed(false)}}/>
          </label>
          {candidates.length>1&&<select aria-label={colors[r.id].name} value={first[r.id]??""} onChange={e=>{setFirst({...first,[r.id]:e.target.value});setConfirmed(false)}}>
            <option value="">{t("Selección automática","Auto-select")}</option>
            {candidates.map(s=><option key={s.id} value={s.id}>{t("Primero","First")} · {rollName(s.id)} · {grams(s.cg)}</option>)}
          </select>}
          {candidates.filter(s=>plan.changes[s.id]).map(s=><small key={s.id} data-confidence={confidence(s)}>
            {rollName(s.id)} · {statusText(s)} · {grams(s.cg)} → {grams(s.cg+plan.changes[s.id])}
          </small>)}
          {plan.shortages[r.id]>0&&<strong role="alert">{tr("Falta")} {grams(plan.shortages[r.id])}</strong>}
        </section>
      })}
      {plan.warning&&<label className="stock-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>
        {t("Confirmo que hay suficiente material en los rollos estimados o sin verificar en 7 días.","I confirm enough material remains on estimated spools or those unchecked for 7 days.")}</label>}
      <Button type="submit" disabled={!valid||!!Object.keys(plan.shortages).length||(plan.warning&&!confirmed)}>{tr("Confirmar consumo")}</Button>
      <Button type="button" variant="outline" onClick={close}>{tr("Cancelar")}</Button>
    </form>
  </DialogContent>
}
