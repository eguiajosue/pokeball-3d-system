import { language } from "@/lib/i18n"
import type { CSSProperties } from "react"
import source from "@/data/types.json"

// PokéAPI /api/v2/type/1–18, indexed by National Pokédex number and slot.
const types: Record<number, string[]> = source
export const palette: Record<string, string> = {
  Normal: "#a89787", Lucha: "#dc4747", Volador: "#8095f5",
  Veneno: "#b754d4", Tierra: "#ce8344", Roca: "#b39a45",
  Bicho: "#99ba20", Fantasma: "#845abd", Acero: "#7296aa",
  Fuego: "#ff682f", Agua: "#2697ff", Planta: "#24bc68",
  Eléctrico: "#f5bd0c", Psíquico: "#f54887", Hielo: "#28cfd4",
  Dragón: "#6850f5", Hada: "#ee80bc", Siniestro: "#796a79",
}

export const englishTypes: Record<string,string> = {
  Lucha:"Fighting",Volador:"Flying",Veneno:"Poison",Tierra:"Ground",Roca:"Rock",
  Bicho:"Bug",Fantasma:"Ghost",Acero:"Steel",Fuego:"Fire",Agua:"Water",Planta:"Grass",
  Eléctrico:"Electric",Psíquico:"Psychic",Hielo:"Ice",Dragón:"Dragon",Hada:"Fairy",Siniestro:"Dark",
}

function typeStyle(name: string) {
  return { "--type-color": palette[name] } as CSSProperties
}

export function primaryTypeStyle(number: number) {
  if(number>10000)number-=10000
  return types[number]?typeStyle(types[number][0]):undefined
}

export function PokemonTypes({ number }: { number: number }) {
  if(number>10000)number-=10000
  return (
    <span className="pokemon-types">
      {types[number]?.map(name => (
        <span key={name} style={typeStyle(name)}>{language==="en" ? englishTypes[name]??name : name}</span>
      ))}
    </span>
  )
}
