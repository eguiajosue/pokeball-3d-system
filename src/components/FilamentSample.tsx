import { tr, language } from "@/lib/i18n"
import { useRef, useState, type ReactNode } from "react"
import { LoadingImage } from "./Loading"
import type { Color } from "@/lib/domain"
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "./ui/dialog"

export function FilamentSample({ color, count, children }: {
  color: Color
  count?: number
  children?: ReactNode
}) {
  const title = useRef<HTMLHeadingElement>(null)
  const [expanded,setExpanded] = useState(false)
  const src = "./filaments/" + color.code + ".webp"
  const label = [color.name, color.series, color.code].join(" · ")
  const thumbnail = <span className="filament-sample" title={label}>
    <LoadingImage src={src} alt={children ? "" : label} loading="lazy" decoding="async" />
  </span>
  if (!children) return thumbnail
  return <Dialog onOpenChange={open=>{if(!open)setExpanded(false)}}>
    <DialogTrigger className="color-cell sample-zoom" aria-label={tr("Ampliar muestra de")+" " + label + " "+tr("y ver Pokémon")}>
      {thumbnail}
      <span><strong>{color.name}</strong><small>{language==="es" && color.es+" · "}{color.series} · {color.code}</small>
        <span className="sample-count">{count} Pokémon ›</span>
      </span>
    </DialogTrigger>
    <DialogContent className="sample-dialog" onOpenAutoFocus={event=>{event.preventDefault();title.current?.focus()}}>
      <div className="sample-info">
        <DialogTitle ref={title} tabIndex={-1} className="outline-none">{color.name}</DialogTitle>
        <DialogDescription>{language==="es" && color.es+" · "}Bambu Lab {color.series} · {color.code}</DialogDescription>
        <button className="sample-photo" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}
          aria-label={(expanded ? tr("Reducir") : tr("Ampliar")) + " "+tr("foto de")+" " + color.name}>
          <LoadingImage src={src} alt={tr("Muestra de")+" " + label}/>
        </button>
      </div>
      {children}
    </DialogContent>
  </Dialog>
}
