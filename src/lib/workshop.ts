import { tr } from "./i18n.ts"
import { z } from "zod"
import type { Machine, Plate, Spool } from "./scheduler.ts"

const id = z.string().min(1).max(80).regex(/^[a-zA-Z0-9_-]+$/)
const positive = z.number().positive().max(1000000)
const minutes = z.int().min(0).max(1000000)
const name = z.string().trim().min(1).max(250)
const machine = z.object({
  id, name, slots:z.int().min(1).max(16), speed:z.number().min(.1).max(5),
  available:minutes, loaded:z.array(z.union([id,z.literal("")])).max(16),
})
const spool = z.object({ id, color:id, grams:z.number().min(0).max(1000000) })
const plate = z.object({
  name, minutes:positive, yield:z.int().min(1).max(9999),
  parts:z.array(z.string().max(500)), materials:z.record(id, positive),
})
const workshop = z.object({
  start:z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).optional(),
  machines:z.array(machine), spools:z.array(spool),
  profiles:z.record(id,z.object({ source:z.string(), plates:z.array(plate).min(1) })),
  setup:minutes, assembly:minutes, rate:positive, singleOperator:z.boolean(),
  opening:z.int().min(0).max(23), closing:z.int().min(1).max(24),
  days:z.array(z.int().min(0).max(6)).min(1),
})
export type Workshop = z.infer<typeof workshop>
export type Profile = Workshop["profiles"][string]
export const newMachine = (n:number): Machine => ({
  id:"p2s-"+n, name:"P2S "+n, slots:4, speed:1, available:0, loaded:[],
})
export const defaults:Workshop = {
  machines:[1,2,3,4].map(newMachine), spools:[], profiles:{}, setup:10,
  assembly:10, rate:15, singleOperator:true, days:[1,2,3,4,5,6], opening:9, closing:18,
}

export function readWorkshop(raw:unknown, modelIds:Set<string>, colorIds:Set<string>) {
  if(raw===undefined) return undefined
  const result=workshop.safeParse(raw)
  if(!result.success) throw Error(tr("Configuración de taller inválida"))
  const w=result.data
  const spools=new Set(w.spools.map(s=>s.id))
  const loaded=w.machines.flatMap(m=>m.loaded.filter(Boolean))
  if(w.opening>=w.closing || spools.size!==w.spools.length ||
     new Set(w.machines.map(m=>m.id)).size!==w.machines.length ||
     w.spools.some(s=>!colorIds.has(s.color)) || new Set(loaded).size!==loaded.length ||
     loaded.some(key=>!spools.has(key)) || w.machines.some(m=>m.loaded.length>m.slots))
    throw Error(tr("Revisa máquinas, turnos y rollos del respaldo"))
  for(const [key,profile] of Object.entries(w.profiles)){
    if(!modelIds.has(key) || profile.plates.some(p=>!Object.keys(p.materials).length ||
        Object.keys(p.materials).some(c=>!colorIds.has(c)))) throw Error(tr("Placas inválidas en el respaldo"))
  }
  return w
}

// Wall-clock dates are local to the workshop. Build each shift by calendar day, including DST.
export function shiftsFrom(start:Date,w:Workshop) {
  const shifts=[]
  const day=new Date(start)
  for(let i=0;i<730;i++){
    day.setHours(w.opening,0,0,0)
    if(w.days.includes(day.getDay())){
      const close=new Date(day)
      close.setHours(w.closing)
      const offset=(date:Date)=>Math.round((date.getTime()-start.getTime())/60000)
      if(close>start) shifts.push({start:Math.max(0,offset(day)),end:offset(close)})
    }
    day.setDate(day.getDate()+1)
  }
  return shifts
}

export function afterWork(shifts:ReturnType<typeof shiftsFrom>,ready:number,work:number) {
  for(const shift of shifts){
    if(shift.end<=ready) continue
    const begin=Math.max(ready,shift.start)
    if(begin+work<=shift.end) return begin+work
    work-=shift.end-begin
  }
  return undefined
}

export function slotName(slot:number) {
  return String.fromCharCode(65+Math.floor((slot-1)/4))+((slot-1)%4+1)
}

export function setSlot(machines:Machine[], machineId:string, index:number, spoolId:string) {
  return machines.map(m=>{
    const loaded=Array.from({length:m.slots},(_,i)=>m.loaded[i]===spoolId?"":m.loaded[i]??"")
    if(m.id===machineId) loaded[index]=spoolId
    return {...m,loaded}
  })
}

export function estimatedPlates(materials:Record<string,number>,rate:number,slots:number):Plate[] {
  const list=Object.entries(materials)
  const plates:Plate[]=[]
  for(let i=0;i<list.length;i+=slots){
    const batch=list.slice(i,i+slots)
    const grams=batch.reduce((sum,[,weight])=>sum+weight,0)
    plates.push({name:tr("Grupo estimado")+" "+(plates.length+1),parts:[],yield:1,
      minutes:Math.max(1,Math.ceil(60*grams/rate)),materials:Object.fromEntries(batch)})
  }
  return plates
}

export function stockedColors(spools:Spool[]) {
  return Object.fromEntries(spools.filter(s=>s.grams>0).map(s=>[s.color,true]))
}
