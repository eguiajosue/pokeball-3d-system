import {useEffect,useRef,useState} from "react"
import {Box,Download,Scan,Upload,Trash2} from "lucide-react"
import {Button} from "./ui/button"
import {Dialog,DialogContent,DialogTitle,DialogDescription,DialogTrigger} from "./ui/dialog"
import {accessFile} from "./ModelDownload"
import type {Model} from "@/lib/domain"
import type {Project} from "@/lib/model3mf"
import type {showProject} from "@/lib/view3d"
import {language} from "@/lib/i18n"
import "./modelFile.css"

const t=(es:string,en:string)=>language==="es"?es:en
const storageError=()=>t("No se pudo acceder al almacenamiento local. Revisa el espacio y los permisos.","Local storage unavailable. Check space and permissions.")
const tooLarge=()=>t("El proyecto supera el límite del visor. Exporta menos piezas o reduce la malla.","Project exceeds preview limits. Export fewer parts or simplify the mesh.")

const projectPrefix="user-3mf:"
const projectChange="studio-3mf-change"

// Read only keys so browsing the catalog never loads the project files into memory.
export function useProjectIds(){
  const [ids,setIds]=useState<Set<number>>(()=>new Set())
  useEffect(()=>{
    let revision=0
    async function refresh(){
      const current=++revision
      try{
        const keys=await accessFile("readonly",store=>store.getAllKeys(
          IDBKeyRange.bound(projectPrefix,projectPrefix+"\uffff")
        ))
        if(current===revision)setIds(new Set(keys.map(key=>Number(String(key).slice(projectPrefix.length)))))
      }catch{ /* Browsing remains available when local storage is blocked. */ }
    }
    void refresh()
    window.addEventListener(projectChange,refresh)
    window.addEventListener("focus",refresh)
    return ()=>{
      revision++
      window.removeEventListener(projectChange,refresh)
      window.removeEventListener("focus",refresh)
    }
  },[])
  return ids
}

export function ModelFile({model}:{model:Model}){
  // Separate namespace from legacy free print files, including G-code.
  const key=projectPrefix+model.n
  const [open,setOpen]=useState(false)
  const [file,setFile]=useState<File>()
  const [error,setError]=useState("")
  const [busy,setBusy]=useState(true)
  const [slot,setSlot]=useState<number>()
  const [project,setProject]=useState<Project>()
  const input=useRef<HTMLInputElement>(null)
  const worker=useRef<Worker|null>(null)
  const host=useRef<HTMLDivElement>(null)
  const view=useRef<ReturnType<typeof showProject>|null>(null)
  const [preview,setPreview]=useState<"loading"|"ready"|"unavailable">("loading")

  function load(candidate:File,save:boolean){
    setError("")
    if(candidate.size>256*1024*1024){setError(tooLarge());setBusy(false);return}
    if(!candidate.size||!candidate.name.toLowerCase().endsWith(".3mf")){
      setError(t("Selecciona un archivo .3mf con contenido.","Select a nonempty .3mf file."));setBusy(false);return
    }
    setBusy(true)
    let task:Worker
    try{
      task=new Worker(new URL("../lib/project.worker.ts",import.meta.url),{type:"module"})
    }catch{
      setError(t("No se pudo iniciar el lector 3MF.","Could not start the 3MF reader."))
      setBusy(false)
      return
    }
    worker.current=task
    function stop(){
      task.terminate()
      worker.current=null
      setBusy(false)
    }
    task.onerror=()=>{stop();setError(t("No se pudo leer el proyecto.","Could not read the project."))}
    task.onmessage=async({data}:{data:{project?:Project;error?:string}})=>{
      if(!data.project){
        setError(data.error==="limit"?tooLarge():t("No se encontró una malla 3D compatible. Exporta el proyecto 3MF con geometría desde tu laminador.","No supported 3D mesh found. Export a 3MF project with geometry from your slicer."))
        stop()
        return
      }
      try{
        if(save){
          await accessFile("readwrite",store=>store.put(candidate,key))
          window.dispatchEvent(new Event(projectChange))
        }
        if(worker.current===task){
          setFile(candidate)
          setProject(data.project)
        }
      }catch{setError(storageError())}
      finally{if(worker.current===task)stop()}
    }
    task.postMessage(candidate)
  }

  useEffect(()=>{
    if(!open)return
    let active=true
    setBusy(true)
    setError("")
    accessFile<File|undefined>("readonly",store=>store.get(key)).then(saved=>{
      if(!active)return
      setFile(saved)
      if(saved)load(saved,false)
      else setBusy(false)
    }).catch(()=>{if(active){setError(storageError());setBusy(false)}})
    return ()=>{
      active=false
      worker.current?.terminate()
      worker.current=null
      setProject(undefined)
    }
  },[open,key])

  useEffect(()=>{
    if(!open||!project)return
    let active=true
    setSlot(undefined)
    setPreview("loading")
    import("@/lib/view3d").then(({showProject})=>{
      if(active&&host.current){
        view.current=showProject(host.current,project)
        setPreview("ready")
      }
    }).catch(()=>{if(active)setPreview("unavailable")})
    return ()=>{active=false;view.current?.dispose();view.current=null}
  },[open,project])

  function select(next?:number){
    view.current?.select(next)
    setSlot(next)
  }

  async function remove(){
    if(!confirm(t("¿Eliminar la copia local de este 3MF?","Delete this local 3MF copy?")))return
    setBusy(true)
    try{
      await accessFile("readwrite",store=>store.delete(key))
      window.dispatchEvent(new Event(projectChange))
      setProject(undefined);setFile(undefined);setError("")
    }catch{setError(storageError())}
    finally{setBusy(false)}
  }
  function download(){
    if(!file)return
    const url=URL.createObjectURL(file)
    const a=document.createElement("a")
    a.href=url
    a.download=file.name
    a.click()
    setTimeout(()=>URL.revokeObjectURL(url),60000)
  }
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger className="model-file-trigger"><Box size={18}/>{t("Modelo 3D","3D model")}</DialogTrigger>
    <DialogContent className="model-file">
      <DialogTitle>{model.name} · 3MF</DialogTitle>
      <DialogDescription>{t("Tu archivo se guarda solo en este navegador y queda fuera del respaldo JSON.","Your file stays in this browser only and is excluded from JSON backups.")}</DialogDescription>
      <div className="project-stage" aria-busy={busy}>
        <div ref={host} className="project-canvas"/>
        {busy?<span role="status">{t("Leyendo proyecto…","Reading project…")}</span>:project?
          preview==="loading"?<span role="status">{t("Preparando vista…","Preparing preview…")}</span>:
          preview==="unavailable"?<span>{t("Vista 3D no disponible. Comprueba WebGL 2.","3D view unavailable. Check WebGL 2.")}</span>:
          <Button variant="secondary" onClick={()=>view.current?.reset()}><Scan/>{t("Centrar","Fit view")}</Button>
          :<span><Box size={48}/>{t("Selecciona un proyecto 3MF con geometría 3D.","Choose a 3MF project containing 3D geometry.")}<small>256 MiB {t("máx.","max.")}</small></span>}
      </div>
      {project&&preview==="ready"&&project.filaments.size>0&&
        <div className="project-palette" role="group" aria-label={t("Ver por filamento","View by filament")}>
          <button aria-pressed={slot===undefined} onClick={()=>select()}>{t("Todos","All")}</button>
          {[...project.filaments].map(([id,color])=>
            <button key={id} title={color} aria-label={t("Filamento ","Filament ")+id+" · "+color}
              aria-pressed={slot===id} onClick={()=>select(slot===id?undefined:id)}>
              <i style={{backgroundColor:color}}/>F{id}
            </button>)}
        </div>}
      {file&&<strong className="project-name">{file.name}</strong>}
      {project&&preview==="ready"&&<p>{t("Arrastra para girar. Usa la rueda o dos dedos para acercar. Los colores pueden variar.","Drag to rotate. Scroll or pinch to zoom. Colors may vary.")}</p>}
      {error&&<p role="alert">{error}</p>}
      <input ref={input} hidden type="file" accept=".3mf" onChange={e=>{
        const candidate=e.target.files?.[0]
        e.target.value=""
        if(candidate)load(candidate,true)
      }}/>
      <div className="project-tools">
        <Button disabled={busy} variant={file?"outline":"default"} onClick={()=>input.current?.click()}>
          <Upload/>{file?t("Reemplazar","Replace"):t("Subir 3MF","Upload 3MF")}
        </Button>
        {file&&<>
          <Button disabled={busy} onClick={download}><Download/>{t("Descargar","Download")}</Button>
          <Button disabled={busy} variant="outline" aria-label={t("Eliminar archivo","Remove file")} onClick={remove}><Trash2/></Button>
        </>}
      </div>
    </DialogContent>
  </Dialog>
}
