import React, { useEffect } from "react"
import { createRoot } from "react-dom/client"
import App from "./App"
import {language} from "./lib/i18n"
import studioPhoto from "./data/studio.webp"
import {artwork} from "./lib/characters"
import "./collections.css"
import "./index.css"
import "./studio.css"
import "./loading.css"
import "./pricing.css"
import "./platform.css"
import "./product.css"
import "./regions.css"
import "./components/modelPicker.css"

const root = document.getElementById("root")!

function Startup() {
  useEffect(() => {
    const curtain = document.getElementById("curtain")
    if (!curtain) return
    let active = true
    const reveal = () => {
      if (!active || curtain.classList.contains("open")) return
      root.inert = false
      curtain.classList.add("open")
      curtain.addEventListener("transitionend", event => {
        if ((event.target as Element).classList.contains("lid")) curtain.remove()
      })
      window.setTimeout(() => curtain.remove(), 850)
    }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      reveal()
      curtain.remove()
      return
    }
    // Give the cover a chance to decode, without blocking on a slow image.
    const cover = root.querySelector<HTMLImageElement>(".studio-photo")
    const elapsed = curtain.querySelector(".hub")?.getAnimations({subtree:true})[0]?.currentTime
    const spin = new Promise(resolve => setTimeout(resolve, Math.max(0, 900 - Number(elapsed ?? 0))))
    Promise.allSettled([spin, cover?.decode()]).then(reveal)
    const limit = window.setTimeout(reveal, 1800)
    return () => { active = false; clearTimeout(limit) }
  }, [])
  if(!location.hash&&!new URLSearchParams(location.search).has("section")){
    const en=language==="en"
    return <main className="collection-home"><h1>{en?"Choose a collection":"Elige una colección"}</h1><div>
      <a href="?section=pokeballs#/dashboard"><img src={studioPhoto} alt=""/><strong>{en?"Poké Balls":"Pokébolas"} ↗</strong></a>
      <a href="?section=characters#/catalog"><img src={artwork(25)} alt=""/><strong>{en?"Characters":"Personajes"} ↗</strong></a>
    </div></main>
  }
  return <App/>
}

createRoot(root).render(<React.StrictMode><Startup/></React.StrictMode>)
