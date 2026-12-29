import { deltaE2000, Lab, sRGB, to } from "colorjs.io/fn"
import type { Color, Model, Owned } from "./domain.ts"

export const maxDifference = 6
export type Pair = { key: string; a: string; b: string; difference: number }
export type Replacement = { from: string; target: string; pair: Pair }

function labColor(hex: string) {
  const channel = (i: number) => parseInt(hex.slice(i, i + 2), 16) / 255
  return to({ space: sRGB, coords: [channel(1), channel(3), channel(5)] }, Lab)
}

export function similarPairs(colors: Record<string, Color>): Pair[] {
  // A flat RGB sample cannot represent metallic reflections.
  const samples = Object.entries(colors)
    .filter(([, color]) => !["Silver", "Gold"].includes(color.name))
    .map(([id, color]) => ({ id, series: color.series, lab: labColor(color.hex) }))
  const pairs: Pair[] = []
  for (const [index, a] of samples.entries()) {
    for (const b of samples.slice(index + 1)) {
      if (a.series !== b.series) continue
      const difference = deltaE2000(a.lab, b.lab)
      if (difference <= maxDifference) {
        pairs.push({ key: a.id + "-" + b.id, a: a.id, b: b.id, difference })
      }
    }
  }
  return pairs.sort((a, b) => a.difference - b.difference)
}

export function direction(pair: Pair, owned: Owned): Replacement | undefined {
  const { a, b } = pair
  if (!!owned[a] === !!owned[b]) return
  return owned[a] ? { from: b, target: a, pair } : { from: a, target: b, pair }
}

export function planColors(models: Model[], pairs: Pair[], owned: Owned, enabled: string[]) {
  const candidates = pairs.filter(pair => enabled.includes(pair.key))
    .map(pair => direction(pair, owned))
    .filter((item): item is Replacement => !!item)
    .sort((a, b) => a.pair.difference - b.pair.difference)
  if (!candidates.length) return models

  return models.map(model => {
    const f = { ...model.f }
    const substitutions: Replacement[] = []
    // Keep distinct shades within a design, including Pidgeot's unweighed black.
    for (const item of candidates) {
      const { from, target } = item
      if (!(from in f) || target in f || (model.n === 18 && target === "25")) continue
      f[target] = f[from]
      delete f[from]
      substitutions.push(item)
    }
    return substitutions.length ? { ...model, f, substitutions } : model
  })
}
