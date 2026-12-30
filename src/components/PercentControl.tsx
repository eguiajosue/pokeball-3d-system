import { useId, useState, type CSSProperties } from "react"
import { tr } from "@/lib/i18n"

type Props = { label:string; value:number; onChange:(value:number)=>void; max?:number; step?:number }

export function PercentControl({label,value,onChange,max=100,step=1}:Props) {
  const id=useId()
  const [draft,setDraft]=useState<string>()
  return <div className="percent-control">
    <label htmlFor={id}>{label}</label>
    <div>
      <input type="range" aria-label={label} aria-valuetext={value+" %"} min={0} max={max} step={step}
        style={{"--fill":value/max*100+"%"} as CSSProperties}
        value={value} onChange={e=>onChange(e.target.valueAsNumber)}/>
      <span>
        <input id={id} type="number" min={0} max={max} step={step} inputMode={step===1?"numeric":"decimal"}
          value={draft??value} onChange={e=>{
            setDraft(e.target.value)
            if(e.target.value!=="" && e.target.validity.valid)onChange(e.target.valueAsNumber)
          }} onBlur={()=>setDraft(undefined)} onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur()}}/>
        %
      </span>
    </div>
  </div>
}

export function ReserveControl({value,onChange}:Pick<Props,"value"|"onChange">) {
  return <PercentControl label={tr("Reserva de material")} value={value} onChange={onChange}/>
}
