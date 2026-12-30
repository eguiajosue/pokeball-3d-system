import { tr } from "@/lib/i18n"
import { useState, type ComponentProps } from "react"

type ImageProps = ComponentProps<"img"> & { failed?: boolean; fallback?: string }

export function LoadingImage({ src, alt, failed, fallback, className = "", ...props }: ImageProps) {
  const [loaded, setLoaded] = useState<string>()
  const [error, setError] = useState<string>()
  const unavailable = failed || (src && error === src)
  const pending = !unavailable && (!src || loaded !== src)
  return <img {...props} src={unavailable?fallback:src} alt={pending ? "" : unavailable ? tr("Imagen no disponible") : alt}
    aria-busy={pending} className={className + (pending ? " skeleton" : "")}
    onLoad={() => setLoaded(src)} onError={() => setError(src)}/>
}

export function PageSkeleton({ page, title }: { page: string; title: string }) {
  const grid = page === "catalog" || page === "inventory"
  return <div className="page-loading" role="status" aria-label={tr("Cargando")+" " + title}>
    <div className="skeleton load-title"/>
    <div className="skeleton load-line"/>
    <div className="skeleton load-controls"/>
    <div className={grid ? (page === "catalog" ? "model-grid" : "filaments") : "load-list"}>
      {Array.from({length:grid ? 10 : 4}, (_, i) =>
        <div key={i} className="load-panel">
          {page === "catalog" && <div className="skeleton load-photo"/>}
          {page === "inventory" && <div className="skeleton load-sample"/>}
          <div className="skeleton load-line"/>
          <div className="skeleton load-line"/>
        </div>)}
    </div>
  </div>
}
