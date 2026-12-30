import { tr } from "@/lib/i18n"
import { FilamentSample } from "./FilamentSample"
import { useState } from "react"
import { ArrowRight, Palette } from "lucide-react"
import { colors } from "@/lib/catalog"
import { direction, maxDifference, similarPairs } from "@/lib/substitutions"
import type { Replacement } from "@/lib/substitutions"
import type { Model, State } from "@/lib/domain"
import { Button } from "./ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "./ui/dialog"

export const pairs = similarPairs(colors)

function Sample({ id }: { id: string }) {
  return <span className="match-sample">
    <FilamentSample color={colors[id]}/>
    {colors[id].name}
  </span>
}

function Change({ item }: { item: Replacement }) {
  return <span className="match-change">
    <Sample id={item.from} /><ArrowRight size={14} aria-label={tr("se sustituye por")} /><Sample id={item.target} />
  </span>
}

export function AppliedColors({ models }: { models: Model[] }) {
  const changes = new Map<string, Replacement>()
  for (const model of models) {
    for (const item of model.substitutions ?? []) changes.set(item.from, item)
  }
  if (!changes.size) return null
  return <div className="match-applied">
    <strong>{tr("Sustituciones aplicadas")}</strong>
    {Array.from(changes.values(), item => <Change key={item.from} item={item} />)}
  </div>
}

export function ColorOptions({ state, onChange }: {
  state: State
  onChange: (keys: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const enabled = state.enabledPairs ?? []
  return <>
    <Button variant="outline" onClick={() => setOpen(true)}>
      <Palette /> {tr("Colores similares")} {enabled.length > 0 && "· " + enabled.length}
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="match-dialog">
        <DialogHeader>
          <DialogTitle>{tr("Colores similares")}</DialogTitle>
          <DialogDescription>
            {tr("Activa las parejas que aceptas para todos los modelos. Si te falta un tono, se usará el más cercano que tengas del mismo acabado. Si el diseño usa ambos, se conservan los dos.")}
          </DialogDescription>
        </DialogHeader>
        <div className="match-list">
          {pairs.map(pair => {
            const item = direction(pair, state.owned)
            const active = enabled.includes(pair.key)
            return <label key={pair.key} className="match-option">
              <input type="checkbox" role="switch" checked={active} onChange={() => onChange(active
                ? enabled.filter(key => key !== pair.key)
                : [...enabled, pair.key])} />
              <span>
                {item ? <Change item={item} /> : <span className="match-change">
                  <Sample id={pair.a} /> ↔ <Sample id={pair.b} />
                </span>}
                <small>{colors[pair.a].series} · ΔE {pair.difference.toFixed(2)} · {item
                  ? (active ? tr("En uso cuando corresponde") : tr("Disponible"))
                  : state.owned[pair.a] ? tr("Tienes ambos tonos") : tr("Marca uno en Filamentos")}</small>
              </span>
            </label>
          })}
        </div>
        <p className="small muted">{tr("Comparamos las muestras digitales con CIEDE2000 (ΔE ≤")} {maxDifference}{tr("). Un valor menor indica mayor parecido. La impresión puede variar con la luz y el material.")}</p>
        <Button onClick={() => setOpen(false)}>{tr("Listo")}</Button>
      </DialogContent>
    </Dialog>
  </>
}
