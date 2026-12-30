import { useState,type Dispatch,type SetStateAction } from "react"
import { QRCodeSVG } from "qrcode.react"
import { Plus, Scale, QrCode, Package } from "lucide-react"
import { colors } from "@/lib/catalog"
import { language, tr } from "@/lib/i18n"
import { grams, normalize, type State } from "@/lib/domain"
import { balances, confidence, rollName, recordRoll, type Roll } from "@/lib/stock"
import { Button } from "./ui/button"
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "./ui/dialog"
import { FilamentSample } from "./FilamentSample"
import "./stock.css"

type Editor={state:State;setState:Dispatch<SetStateAction<State>>}
export const t=(es:string,en:string)=>language==="en"?en:es
export const statusText=(r:Roll)=>({
  empty:t("Agotado","Empty"),estimated:t("Estimado","Estimated"),verified:t("Verificado","Verified"),
  stale:t("Por verificar","Check weight"),external:t("En uso externo","External use")
})[confidence(r)]
const palette=Object.values(colors).sort((a,b)=>a.name.localeCompare(b.name))
export function StockSwitch({state,setState}:Editor){
  return <label className="stock-switch">
    <span><strong>{tr("Inventario")} <span className="beta-tag">BETA</span></strong>
      <small>{t("Control por gramos. Al desactivar se conservan tus rollos y vuelves a las marcas manuales.","Track grams. Turning this off keeps your spools and restores manual color selection.")}</small>
    </span>
    <input type="checkbox" role="switch" checked={!!state.stock?.enabled} onChange={e=>{
      const enabled=e.target.checked
      setState(s=>({...s,stock:{enabled,rolls:s.stock?.rolls??[]}}))
    }}/>
  </label>
}

type Form={roll?:Roll;color:string;mode:"weigh"|"qr"|"empty"|"external"}
function RollForm({form,setState,close}:Omit<Editor,"state">&{form:Form;close:()=>void}){
  const {roll,mode}=form
  const [color,setColor]=useState(form.color)
  const [gross,setGross]=useState(false)
  const [weight,setWeight]=useState(roll?"":"1000")
  const [tare,setTare]=useState(roll?.tare?String(roll.tare/100):"")
  const [capacity,setCapacity]=useState(String((roll?.capacity??100000)/100))
  const [verified,setVerified]=useState(true)
  const net=Math.round(+weight*100)-(gross?Math.round(+tare*100):0)
  const exhausted=mode==="empty",external=mode==="external",qr=mode==="qr"
  const amount=exhausted?0:external?roll!.cg:net
  const title=qr?t("Etiqueta QR","QR label"):exhausted?t("Marcar como agotado","Mark empty"):external?t("En uso externo","External use"):
    roll?t("Actualizar peso","Update weight"):t("Agregar rollo","Add spool")
  const valid=color&&(mode!=="weigh"||(weight!==""&&(!gross||tare!=="")&&net>=0&&net<=Math.round(+capacity*100)&&(!!roll||net>0)))
  return <DialogContent className="stock-dialog">
    <DialogTitle>{title}</DialogTitle>
    <DialogDescription>{roll?rollName(roll.id)+" · "+colors[color].name+" · "+grams(roll.cg):
      t("Registra un rollo físico con su peso neto actual.","Record one physical spool at its current net weight.")}</DialogDescription>
    {qr&&roll?<div className="stock-qr">
      <QRCodeSVG id="spool-label" size={206} marginSize={4} value={location.href.split("#")[0]+"#/stock?roll="+roll.id}/>
      <strong>{rollName(roll.id)} · {colors[color].code}</strong>
      <p>{t("El enlace abre la ficha en un navegador con este inventario. En otro dispositivo importa primero tu respaldo.","This link opens the record in a browser with this inventory. Import your backup first on another device.")}</p>
      <Button onClick={()=>{
        const svg=document.getElementById("spool-label")!.cloneNode(true) as SVGElement
        svg.setAttribute("viewBox","0 0 230 260")
        svg.setAttribute("width","230")
        svg.setAttribute("height","260")
        const qr=document.getElementById("spool-label")!.cloneNode(true) as SVGElement
        qr.removeAttribute("id")
        qr.setAttribute("x","12")
        svg.replaceChildren(qr)
        const text=document.createElementNS("http://www.w3.org/2000/svg","text")
        text.setAttribute("x","115");text.setAttribute("y","224");text.setAttribute("text-anchor","middle")
        text.setAttribute("font-size","13");text.setAttribute("font-family","sans-serif")
        text.textContent=rollName(roll.id)+" · "+colors[color].code
        const name=text.cloneNode() as SVGElement
        name.setAttribute("y","246");name.textContent=colors[color].name
        svg.append(text,name)
        svg.style.background="white"
        const link=document.createElement("a")
        link.href="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(new XMLSerializer().serializeToString(svg))
        link.download=rollName(roll.id)+".svg"
        link.click()
      }}>{t("Descargar etiqueta","Download label")}</Button>
    </div>:<form className="stock-form" onSubmit={e=>{
      e.preventDefault()
      if(!valid)return
      const next:Roll={color,id:roll?.id??crypto.randomUUID(),capacity:Math.round(+capacity*100),cg:amount,
        tare:gross?Math.round(+tare*100):roll?.tare??0,verified:external?roll!.verified:Date.now(),
        estimated:external?roll!.estimated:!verified,external}
      setState(s=>recordRoll(s,next))
      close()
    }}>
      {!roll&&<label>{tr("Filamento")}<select value={color} required onChange={e=>setColor(e.target.value)}>
        <option value="">{t("Seleccionar color","Choose color")}</option>
        {palette.map(c=><option key={c.id} value={c.id}>{c.name} · {c.series} · {c.code}</option>)}
      </select></label>}
      {mode==="weigh"?<>
        {!roll&&<label>{t("Capacidad neta original (g)","Original net capacity (g)")}<input name="capacity" required type="number" min=".01" step=".01" max="1000000" value={capacity} onChange={e=>setCapacity(e.target.value)}/></label>}
        <label className="stock-check"><input type="checkbox" checked={gross} onChange={()=>{setGross(!gross);setWeight("")}}/>{t("Pesar con bobina","Weigh with spool")}</label>
        <label>{gross?t("Peso en báscula (g)","Scale weight (g)"):t("Filamento restante (g)","Remaining filament (g)")}
          <input name="weight" required type="number" min="0" max="2000000" step=".01" inputMode="decimal" value={weight} onChange={e=>setWeight(e.target.value)}/></label>
        {gross&&<label>{t("Tara de la bobina vacía (g)","Empty spool tare (g)")}<input name="tare" required type="number" min="0" max="1000000" step=".01" value={tare} onChange={e=>setTare(e.target.value)}/></label>}
        {weight!==""&&<output>{net<0||net>Math.round(+capacity*100)?t("Revisa la capacidad y la tara.","Check capacity and tare."):
          t("Peso neto","Net weight")+" · "+grams(net)+(roll?"  ("+(net>roll.cg?"+":"")+grams(net-roll.cg)+")":"")}</output>}
        <label className="stock-check"><input type="checkbox" checked={verified} onChange={()=>setVerified(!verified)}/>{t("Peso verificado","Weight verified")}</label>
        {roll?.external&&<p>{t("Al guardar vuelve a estar disponible.","Saving makes this spool available again.")}</p>}
      </>:<p>{external?t("Se excluirá del material disponible hasta que actualices su peso. No se registrará ningún pedido.","Excluded until you update its weight. No order will be recorded."):t("El peso pasará a 0 g y se registrará el ajuste.","Weight will be set to 0 g and the adjustment recorded.")}</p>}
      <Button type="submit" disabled={!valid}>{tr("Guardar")}</Button>
    </form>}
  </DialogContent>
}

export function StockPage({state,setState,params}:Editor&{params:URLSearchParams}){
  const target=params.get("roll")
  const id=params.get("color")??""
  const [filter,setFilter]=useState(colors[id]?colors[id].code:target??"")
  const [form,setForm]=useState<Form>()
  const [lowOnly,setLowOnly]=useState(false)
  const available=balances(state.stock)
  const rolls=state.stock?.rolls??[]
  const pending=palette.filter(c=>state.owned[c.id]&&!rolls.some(r=>r.color===String(c.id)))
  const isLow=(r:Roll)=>!r.external&&(available?.[r.color]??0)<25000
  const low=new Set(rolls.filter(isLow).map(r=>r.color))
  const hits=rolls.filter(r=>(!lowOnly||!low.size||isLow(r))&&normalize([r.id,rollName(r.id),colors[r.color].name,colors[r.color].es,colors[r.color].code,statusText(r)].join(" ")).includes(normalize(filter)))
  function add(color=""){setForm({color,mode:"weigh"})}
  return <div className="stock-page">
    <StockSwitch state={state} setState={setState}/>
    <p className="muted small">{t("Guardado local en este navegador. Exporta un respaldo para trasladar los rollos a otro equipo.","Saved locally in this browser. Export a backup to move spools to another device.")}</p>
    {target&&!rolls.some(r=>r.id===target)&&<p role="alert">{t("Este rollo no está en el inventario local. Importa el respaldo que contiene la etiqueta.","Spool not found locally. Import the backup containing this label.")}</p>}
    {!available?<section className="stock-empty"><Package size={36}/><h2>{t("Activa el inventario para registrar rollos","Enable inventory to add spools")}</h2>
      <p>{t("Conservaremos tus colores y precios. Los colores marcados quedarán pendientes de pesaje, sin asignarles gramos ficticios.","We keep your colors and prices. Marked colors await weighing without assumed quantities.")}</p></section>:<>
      <div className="stock-stats">
        <div>{tr("Disponible")}<strong>{grams(Object.values(available).reduce((a,b)=>a+b,0))}</strong></div>
        <div>{tr("Rollos")}<strong>{rolls.filter(r=>r.cg>0).length}</strong></div>
        <div>{t("Por verificar","Check weight")}<strong>{rolls.filter(r=>["stale","estimated","external"].includes(confidence(r))).length}</strong></div>
      </div>
      <div className="stock-tools">
        <input type="search" placeholder={t("Buscar color, código o rollo","Search color, code or spool")} aria-label={tr("Filamentos")} value={filter} onChange={e=>setFilter(e.target.value)}/>
        <Button onClick={()=>add(colors[id]?id:"")}><Plus/>{t("Agregar rollo","Add spool")}</Button>
      </div>
      {low.size>0&&<div className="stock-buttons">
        <Button variant={lowOnly?"default":"outline"} aria-pressed={lowOnly} onClick={()=>{setFilter("");setLowOnly(!lowOnly)}}>
          {t("Colores con menos de 250 g","Colors below 250 g")} · {low.size}
        </Button>
        <Button variant="ghost" onClick={()=>{location.hash="/requests"}}>{tr("Solicitud de colores")}</Button>
      </div>}
      {!!pending.length&&<details className="stock-pending"><summary>{t("Colores pendientes de pesaje","Colors awaiting weight")} · {pending.length}</summary>
        {pending.map(c=><Button key={c.id} variant="outline" onClick={()=>add(String(c.id))}><Plus/>{c.name}</Button>)}</details>}
      {!hits.length&&<p>{rolls.length?t("No hay coincidencias.","No matching spools."):t("Agrega el primer rollo para calcular la disponibilidad.","Add your first spool to calculate availability.")}</p>}
      <div className="stock-grid">{hits.map(roll=>{
        const c=colors[roll.color]
        const edit=(mode:Form["mode"])=>setForm({roll,color:roll.color,mode})
        return <article key={roll.id}>
          <header><FilamentSample color={c}/><div><strong>{c.name}</strong><small>{c.series} · {c.code}</small></div>
            <Button variant="ghost" size="icon" aria-label={"QR "+rollName(roll.id)} onClick={()=>edit("qr")}><QrCode/></Button>
          </header>
          <small>{rollName(roll.id)} · {new Date(roll.verified).toLocaleDateString(tr("es-MX"))}</small>
          <div className="stock-line"><strong>{grams(roll.cg)} / {grams(roll.capacity)}</strong>
            <span data-confidence={confidence(roll)}>{statusText(roll)}</span></div>
          <progress aria-label={c.name} value={roll.cg} max={roll.capacity}/>
          <div className="stock-buttons">
            <Button onClick={()=>edit("weigh")}><Scale/>{t("Actualizar peso","Update weight")}</Button>
            {roll.cg>0&&<Button variant="outline" onClick={()=>edit("empty")}>{t("Agotado","Empty")}</Button>}
            {roll.cg>0&&!roll.external&&<Button variant="ghost" onClick={()=>edit("external")}>{t("En uso externo","External use")}</Button>}
          </div>
        </article>
      })}</div>
    </>}
    <Dialog open={!!form} onOpenChange={open=>{if(!open)setForm(undefined)}}>
      {form&&<RollForm form={form} setState={setState} close={()=>{setForm(undefined);setFilter("");setLowOnly(false)}}/>}
    </Dialog>
  </div>
}
