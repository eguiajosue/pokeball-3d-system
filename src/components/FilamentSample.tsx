import { LoadingImage } from "./Loading"
import type { Color } from "@/lib/domain"
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "./ui/dialog"

export function FilamentSample({ color, zoom = false }: { color: Color; zoom?: boolean }) {
  const src = "./filaments/" + color.code + ".webp"
  const label = [color.name, color.series, color.code].join(" · ")
  const thumbnail = <span className="filament-sample" title={label}>
    <LoadingImage src={src} alt={zoom ? "" : label} loading="lazy" decoding="async" />
  </span>
  if (!zoom) return thumbnail
  return <Dialog>
    <DialogTrigger className="sample-zoom" aria-label={"Ampliar muestra de " + label}>
      {thumbnail}
    </DialogTrigger>
    <DialogContent className="sample-dialog">
      <DialogTitle>{color.name}</DialogTitle>
      <DialogDescription>{color.es} · Bambu Lab {color.series} · {color.code}</DialogDescription>
      <LoadingImage src={src} alt={"Muestra de " + label}/>
    </DialogContent>
  </Dialog>
}
