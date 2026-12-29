import { useState } from "react"
import { Button } from "./ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "./ui/dialog"
import { ModelDownload, saveFreeFile } from "./ModelDownload"
import { colors } from "@/lib/catalog"
import type { Model } from "@/lib/domain"
import type { Profile } from "@/lib/workshop"
import type { ImportedPlate } from "@/lib/plateImport"
import { toast } from "sonner"

type Draft = Omit<ImportedPlate,"materials"> & { count:number; materials:(ImportedPlate["materials"][number] & {color:string})[] }
export function PlateProfile({model,save}:{model:Model;save:(p:Profile)=>void}){
  const [draft,setDraft]=useState<Draft[]>([])
  const [file,setFile]=useState<File>()
  const [busy,setBusy]=useState(false)
  async function read(f:File){
    setBusy(true)
    try {
      const {importPlates}=await import("@/lib/plateImport")
      const parsed=await importPlates(f)
      setFile(f)
      setDraft(parsed.map(p=>({...p,count:1,materials:(p.materials.length?p.materials:[{label:"Filamento"}]).map(m=>({
        ...m,color:Object.keys(colors).find(k=>colors[k].hex.toLowerCase()===m.hex?.toLowerCase())??""
      }))})))
    } catch(e){toast.error(String(e))} finally{setBusy(false)}
  }
  function edit(i:number,data:Partial<Draft>){setDraft(d=>d.map((p,n)=>i===n?{...p,...data}:p))}
  async function confirm(){
    if(!file)return
    const plates=draft.map(p=>{
      const materials:Record<string,number>={}
      for(const m of p.materials)materials[m.color]=(materials[m.color]??0)+Number(m.grams)
      return {name:p.name,minutes:Number(p.minutes),yield:p.count,parts:p.parts,materials}
    })
    save({source:file.name,plates})
    setBusy(true)
    try{await saveFreeFile(model,file)}catch(e){toast.error(String(e))}finally{setBusy(false)}
    setDraft([])
  }
  return <><label className="file-label" aria-busy={busy}>{busy?"Leyendo…":"Importar 3MF o G-code"}<input disabled={busy} type="file" accept=".3mf,.gcode" onChange={e=>{const f=e.target.files?.[0];if(f)void read(f);e.target.value=""}}/></label><ModelDownload model={model}/>
    <Dialog open={draft.length>0} onOpenChange={open=>{if(!open)setDraft([])}}><DialogContent className="profile-review"><DialogHeader>
    <DialogTitle>Placas de {model.name}</DialogTitle><DialogDescription>{file?.name} · Conserva las placas necesarias para fabricar un juego completo. Confirma los materiales y cuántos juegos de sus piezas aporta cada placa.</DialogDescription></DialogHeader>
    <form onSubmit={e=>{e.preventDefault();void confirm()}}>
    {draft.map((p,i)=><fieldset key={i}><legend>{p.name}</legend><p>{p.parts.join(", ")}</p>
    {p.notes?.map((n,j)=><small key={j}>{n} </small>)}
    <label>Minutos de impresión<input required type="number" min=".01" max="1000000" step="any" value={p.minutes||""} onChange={e=>edit(i,{minutes:Number(e.target.value)})}/></label>
    <label>Juegos por placa<input required type="number" min="1" max="9999" value={p.count||""} onChange={e=>edit(i,{count:Number(e.target.value)})}/></label>
    {p.materials.map((m,j)=>{
      function update(patch:Partial<typeof m>){edit(i,{materials:p.materials.map((v,k)=>j===k?{...v,...patch}:v)})}
      return <div className="plan-fields" key={j}><label>{m.label} {m.hex}<select required value={m.color} onChange={e=>update({color:e.target.value})}><option value="">Elegir referencia</option>{Object.entries(colors).map(([k,c])=><option key={k} value={k}>{c.name} · {c.series}</option>)}</select></label><label>Gramos<input required min=".01" max="1000000" step=".01" type="number" value={m.grams||""} onChange={e=>update({grams:Number(e.target.value)})}/></label></div>
    })}
    <Button type="button" variant="outline" onClick={()=>edit(i,{materials:[...p.materials,{label:"Filamento",color:""}]})}>Añadir material</Button>
    {draft.length>1&&<Button type="button" variant="ghost" onClick={()=>setDraft(d=>d.filter((_,n)=>i!==n))}>Excluir placa</Button>}
    </fieldset>)}
    <Button type="submit" disabled={busy} aria-busy={busy}>{busy?"Guardando…":"Guardar placas del modelo"}</Button></form></DialogContent></Dialog></>
}
