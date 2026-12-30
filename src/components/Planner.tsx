import { tr } from "@/lib/i18n"
import { useMemo,useState } from "react"
import { Button } from "./ui/button"
import { PlateProfile } from "./PlateProfile"
import { colors,modelById } from "@/lib/catalog"
import { planColors } from "@/lib/substitutions"
import { pairs } from "./ColorOptions"
import type { Model, State } from "@/lib/domain"
import { afterWork,defaults,estimatedPlates,newMachine,setSlot,shiftsFrom,slotName,stockedColors,type Workshop } from "@/lib/workshop"
import { schedule } from "@/lib/scheduler"

const spoolLabel=(w:Workshop)=>(id:string)=>{const s=w.spools.find(s=>s.id===id);return s?colors[s.color].name+" · "+id:id}

function localNow(){
  const d=new Date()
  return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)
}
function NumberField({label,value,onChange,min=0,max=100000,step=1}:{label:string;value:number;onChange:(n:number)=>void;min?:number;max?:number;step?:number}){
  return <label>{label}<input key={value} type="number" min={min} max={max} step={step} defaultValue={value}
    onBlur={e=>{if(e.target.value!==""&&e.target.validity.valid)onChange(Number(e.target.value));else e.target.value=String(value)}}
    onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur()}}/></label>
}
export function Planner({state,originals,change,editOrder}:{state:State;originals:Model[];change:(w:Workshop)=>void;editOrder:()=>void}){
  const w=state.workshop??defaults
  const [initialStart]=useState(localNow)
  const start=w.start??initialStart
  const [color,setColor]=useState("29")
  const [weight,setWeight]=useState("1000")
  const [page,setPage]=useState(0)
  const [tab,setTab]=useState("Pedido")
  const startMs=new Date(start).getTime()
  const shifts=useMemo(()=>Number.isFinite(startMs)?shiftsFrom(new Date(startMs),w):[],[startMs,w.days,w.opening,w.closing])
  const models=useMemo(()=>planColors(originals,pairs,stockedColors(w.spools),state.enabledPairs??[]),[originals,w.spools,state.enabledPairs])
  const selected=models.filter(m=>state.order[m.n])
  const recipes=useMemo(()=>models.filter(m=>state.order[m.n]).map(m=>{
    const profile=w.profiles[m.n]
    const sub=Object.fromEntries((m.substitutions??[]).map(s=>[s.from,s.target]))
    const plates=profile?profile.plates.map(p=>{
      const materials:Record<string,number>={}
      for(const [k,g] of Object.entries(p.materials)){
        const target=sub[k] && !(sub[k] in p.materials)?sub[k]:k
        materials[target]=(materials[target]??0)+g
      }
      return {...p,materials}
    }):m.n===18&&!state.pidgeotBlackCg?[]:estimatedPlates(Object.fromEntries(Object.entries(m.f).map(([k,v])=>[k,v/100])),w.rate,Math.max(1,...w.machines.map(p=>p.slots)))
    return {model:m.n,quantity:state.order[m.n],plates}
  }),[models,w.profiles,w.rate,w.machines,state.order,state.pidgeotBlackCg])
  const result=useMemo(()=>schedule({machines:w.machines,spools:w.spools,recipes,setup:w.setup,reserve:state.reserve,shifts,singleOperator:w.singleOperator,colorNames:Object.fromEntries(Object.entries(colors).map(([k,v])=>[k,v.name]))}),[w.machines,w.spools,recipes,w.setup,state.reserve,w.singleOperator,shifts])
  const qty=recipes.reduce((sum,r)=>sum+r.quantity,0)
  const delivery=qty&&!result.pending.length?afterWork(shifts,result.finish,qty*w.assembly):undefined
  const when=(minute:number)=>new Date(startMs+minute*60000).toLocaleString("es-MX",{dateStyle:"medium",timeStyle:"short"})
  const duration=(minutes:number)=>Math.floor(minutes/60)+" h "+(minutes%60)+" min"

  const spoolName=spoolLabel(w)
  const patch=(data:Partial<Workshop>)=>change({...w,...data})
  const lastPage=Math.max(0,Math.ceil(result.jobs.length/50)-1)
  const current=Math.min(page,lastPage)
  return <div className="planner">
    <div className="plan-tabs">{["Pedido","Máquinas y AMS","Rollos","Calendario"].map(t=><Button key={t} aria-pressed={tab===t} variant={tab===t?"default":"outline"} onClick={()=>setTab(t)}>{t}</Button>)}</div>
    {tab==="Pedido"&&<>
      <section><header><h2>Pedido en producción</h2><Button variant="outline" onClick={editOrder}>Editar lote</Button></header>
      {!qty&&<p>Añade modelos y cantidades en la calculadora para preparar el pedido.</p>}
      {selected.map(m=><div key={m.n} className="plan-model"><div><strong>{state.order[m.n]} × {m.name}</strong><small>{w.profiles[m.n]?.source??"Cotización por gramaje"} · {recipes.find(r=>r.model===m.n)?.plates.length} placas por juego de producción</small></div>
      <PlateProfile model={m} save={p=>patch({profiles:{...w.profiles,[m.n]:p}})}/>
      {w.profiles[m.n]&&<Button variant="ghost" onClick={()=>{const profiles={...w.profiles};delete profiles[m.n];patch({profiles})}}>Volver al gramaje</Button>}</div>)}
      {selected.some(m=>!w.profiles[m.n])&&<p className="inline-note">Sin archivo se agrupan gramos por colores y ranuras para cotizar a {w.rate} g/h. Importa el proyecto laminado para asignar las piezas y placas reales.</p>}</section>
      <section><header><h2>Programa de impresión</h2><label>Inicio local<input type="datetime-local" value={start} onChange={e=>{if(e.target.value && e.target.validity.valid)patch({start:e.target.value})}}/></label></header>
      <div className="plan-metrics"><div><small>Placas asignadas</small><strong>{result.jobs.length}</strong></div><div><small>Tiempo hasta fin de impresión</small><strong>{duration(result.finish)}</strong></div><div><small>Entrega estimada</small><strong>{delivery===undefined?"Por determinar":when(delivery)}</strong></div></div>
      {result.pending.map((p,i)=><p className="plan-pending" key={i}><strong>{modelById[p.model].name} · {p.count} pendientes</strong> {p.plate} — {p.reason}</p>)}
      {result.jobs.length>0&&<><p className="inline-note">Incluye {w.setup} min de preparación por placa y {w.assembly} min de montaje y empaque por Pokébola al final del lote. Reserva de material del {state.reserve}%.</p>
      <div className="table-scroll"><table><thead><tr>{["Máquina","Placa y piezas","Inicio / fin impresión","Retirada desde","Carga AMS · gramos con reserva"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{result.jobs.slice(current*50,(current+1)*50).map((j,i)=><tr key={i}>
      <td>{w.machines.find(m=>m.id===j.machine)?.name}</td><td><b>{modelById[j.model].name} · {j.plate}</b><small>Tirada {j.run} · {j.yield} {j.yield===1?"juego":"juegos"} de piezas</small>{j.parts.join(", ")}</td>
      <td>{when(j.start)}<small>{when(j.end)}</small></td><td>{afterWork(shifts,j.end,0)===undefined?"Fuera del calendario":when(afterWork(shifts,j.end,0)!)}</td>
      <td>{j.loads.map(l=><small key={l.slot}>{slotName(l.slot)} · {spoolName(l.spool)} · {l.grams} g {l.changed?"· cargar":""}</small>)}</td></tr>)}</tbody></table></div>
      {lastPage>0&&<div><Button disabled={!current} onClick={()=>setPage(current-1)}>Anterior</Button> {current+1} / {lastPage+1} <Button disabled={current===lastPage} onClick={()=>setPage(current+1)}>Siguiente</Button></div>}</>}
      </section></>}
    <WorkshopSettings tab={tab} w={w} change={change}/>
    {tab==="Rollos"&&<section><h2>Rollos físicos</h2><p>Registra cada bobina por separado. Dos máquinas que imprimen al mismo tiempo necesitan rollos distintos.</p>
      <form className="plan-fields" onSubmit={e=>{e.preventDefault();let n=1;while(w.spools.some(s=>s.id==="R"+n))n++;patch({spools:[...w.spools,{id:"R"+n,color,grams:Number(weight)}]})}}>
      <label>Filamento<select value={color} onChange={e=>setColor(e.target.value)}>{Object.entries(colors).map(([k,c])=><option value={k} key={k}>{c.name} · {c.series}</option>)}</select></label>
      <label>Gramos disponibles<input type="number" min=".01" max="1000000" step=".01" required value={weight} onChange={e=>setWeight(e.target.value)}/></label><Button>Añadir rollo</Button></form>
      {w.spools.map(s=><div className="plan-model" key={s.id}><strong>{spoolName(s.id)}</strong><NumberField label="Peso actual (g)" step={.01} value={s.grams} onChange={grams=>patch({spools:w.spools.map(r=>r.id===s.id?{...r,grams}:r)})}/><small>Restante previsto {result.remaining[s.id]} g</small><Button variant="ghost" onClick={()=>patch({spools:w.spools.filter(r=>r.id!==s.id),machines:w.machines.map(m=>({...m,loaded:m.loaded.map(id=>id===s.id?"":id)}))})}>Quitar rollo</Button></div>)}</section>}
  </div>
}


export function WorkshopSettings({tab,w,change}:{tab:string;w:Workshop;change:(w:Workshop)=>void}){
  const patch=(data:Partial<Workshop>)=>change({...w,...data})
  const spoolName=spoolLabel(w)
  return <>
    {tab==="Máquinas y AMS"&&<section><header><h2>Máquinas registradas</h2><Button onClick={()=>{let n=1;while(w.machines.some(m=>m.id==="p2s-"+n))n++;patch({machines:[...w.machines,newMachine(n)]})}}>Añadir máquina</Button></header>
      {w.machines.map(m=>{
        const update=(data:Partial<typeof m>)=>patch({machines:w.machines.map(old=>old.id===m.id?{...m,...data}:old)})
        return <details key={m.id}><summary>{m.name} · {m.slots} ranuras</summary><div className="plan-fields">
        <label>Nombre<input defaultValue={m.name} maxLength={100} onBlur={e=>update({name:e.target.value.trim()||m.name})}/></label>
        <NumberField label="Ranuras AMS" min={1} max={16} value={m.slots} onChange={slots=>update({slots,loaded:m.loaded.slice(0,slots)})}/>
        <NumberField label="Disponible en minutos desde el inicio" value={m.available} onChange={available=>update({available})}/>
        {Array.from({length:m.slots},(_,i)=><label key={i}>AMS {slotName(i+1)}<select value={m.loaded[i]??""} onChange={e=>patch({machines:setSlot(w.machines,m.id,i,e.target.value)})}><option value="">Vacía</option>{w.spools.map(s=><option key={s.id} value={s.id}>{spoolName(s.id)}</option>)}</select></label>)}</div>
        <Button variant="ghost" onClick={()=>patch({machines:w.machines.filter(p=>p.id!==m.id)})}>Quitar máquina</Button></details>
      })}</section>}
    {tab==="Calendario"&&<section><h2>{tr("Jornada y cotización")}</h2><div className="plan-fields">
      <NumberField label={tr("Apertura (hora local)")} max={w.closing-1} value={w.opening} onChange={opening=>patch({opening})}/>
      <NumberField label={tr("Cierre (hora local)")} min={w.opening+1} max={24} value={w.closing} onChange={closing=>patch({closing})}/>
      <NumberField label={tr("Minutos de preparación por placa")} value={w.setup} onChange={setup=>patch({setup})}/>
      <NumberField label={tr("Minutos de montaje por Pokébola")} value={w.assembly} onChange={assembly=>patch({assembly})}/>
      <NumberField label={tr("Tasa estimada (g/h)")} min={.1} step={.1} value={w.rate} onChange={rate=>patch({rate})}/></div>
      <div className="plan-tabs">{[tr("Dom"),tr("Lun"),tr("Mar"),tr("Mié"),tr("Jue"),tr("Vie"),tr("Sáb")].map((d,i)=><Button key={d} aria-pressed={w.days.includes(i)} disabled={w.days.length===1&&w.days[0]===i} variant={w.days.includes(i)?"default":"outline"} onClick={()=>patch({days:w.days.includes(i)?w.days.filter(day=>day!==i):[...w.days,i]})}>{d}</Button>)}</div>
      <p>{tr("Una persona prepara las placas durante la jornada. Las máquinas pueden seguir imprimiendo después del cierre.")}</p></section>}
  </>
}
