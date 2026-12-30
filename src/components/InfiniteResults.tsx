import {useEffect, useRef, type Dispatch, type RefObject, type SetStateAction} from "react"
import {ArrowUp} from "lucide-react"
import {language} from "@/lib/i18n"

type Props={
  limit:number
  total:number
  step:number
  setLimit:Dispatch<SetStateAction<number>>
  root?:RefObject<HTMLDivElement|null>
}

export function InfiniteResults({limit,total,step,setLimit,root}:Props){
  const marker=useRef<HTMLDivElement>(null)
  const more=limit<total
  const en=language==="en"
  useEffect(()=>{
    if(!more||!marker.current||typeof IntersectionObserver==="undefined")return
    // The page scrolls in the viewport; selection grids scroll inside their own panel.
    let active=true
    const observer=new IntersectionObserver(entries=>{
      if(!active||!entries.some(entry=>entry.isIntersecting))return
      observer.disconnect()
      setLimit(current=>current===limit?current+step:current)
    },{root:root?.current??null,rootMargin:root?"0px 0px 320px":"0px 0px 800px"})
    observer.observe(marker.current)
    return ()=>{active=false;observer.disconnect()}
  },[limit,more,root,setLimit,step])

  if(!more&&(root||total<=step))return null
  return <div ref={marker} className="infinite-results">
    <span role="status">{Math.min(limit,total)} / {total}</span>
    {more?<button type="button" onClick={()=>setLimit(limit+step)}>
      {en?"Show more":"Mostrar más"}
    </button>:<button type="button" onClick={()=>{
      window.scrollTo(0,0)
      document.querySelector<HTMLInputElement>(".facet-search input")?.focus({preventScroll:true})
    }}><ArrowUp size={16}/>{en?"Back to filters":"Volver a los filtros"}</button>}
  </div>
}
