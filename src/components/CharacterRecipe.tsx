import {useState} from "react"
import {colors} from "@/lib/catalog"
import {language} from "@/lib/i18n"
import {type Model,dexNo} from "@/lib/domain"
import {ModelFile} from "./ModelFile"
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "./ui/dialog"
import {Button} from "./ui/button"
const t=(es:string,en:string)=>language==="en"?en:es
export function CharacterRecipe({model,close,save}:{model:Model;close:()=>void;save:(f:Model["f"])=>void}){
  const [rows,setRows]=useState(()=>Object.entries(model.f).map(([id,cg])=>({id,g:String(cg/100)})))
  const valid=rows.length>0&&rows.every(r=>Number(r.g)>0&&Number.isSafeInteger(Math.round(Number(r.g)*100))&&Math.round(Number(r.g)*100)>0&&Number(r.g)<=100000)
  return <Dialog open onOpenChange={open=>{if(!open)close()}}><DialogContent className="character-editor">
    <DialogTitle>{model.name} · {dexNo(model.n)}</DialogTitle>
    <DialogDescription>{t("Guarda el modelo 3D y registra los gramos de cada filamento por figura.","Save the 3D model and enter filament grams per figure.")}</DialogDescription>
    <ModelFile model={model}/>
    <form onSubmit={e=>{e.preventDefault();if(valid)save(Object.fromEntries(rows.map(r=>[r.id,Math.round(Number(r.g)*100)])))}}>
      {rows.map((row,i)=><div key={i} className="recipe-line">
        <label>{t("Filamento","Filament")}<select value={row.id} onChange={e=>setRows(rows.map((r,j)=>j===i?{...r,id:e.target.value}:r))}>
          {Object.entries(colors).map(([id,c])=><option key={id} value={id} disabled={rows.some((r,j)=>j!==i&&r.id===id)}>{c.series} · {c.name}</option>)}
        </select></label>
        <label>{t("Gramos","Grams")}<input type="number" required min=".01" max="100000" step=".01" value={row.g} onChange={e=>setRows(rows.map((r,j)=>j===i?{...r,g:e.target.value}:r))}/></label>
        <Button type="button" variant="outline" aria-label={t("Quitar ","Remove ")+colors[row.id].name} onClick={()=>setRows(rows.filter((_,j)=>i!==j))}>×</Button>
      </div>)}
      <Button variant="outline" type="button" disabled={rows.length===Object.keys(colors).length} onClick={()=>setRows([...rows,{id:Object.keys(colors).find(id=>!rows.some(r=>r.id===id))!,g:""}])}>{t("Añadir filamento","Add filament")}</Button>
      <Button type="submit" disabled={!valid}>{t("Guardar receta","Save recipe")}</Button>
    </form>
  </DialogContent></Dialog>
}
