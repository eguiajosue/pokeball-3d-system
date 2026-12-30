import React, { useEffect } from "react"
import { createRoot } from "react-dom/client"
import App from "./App"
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
  return <App/>
}

createRoot(root).render(<React.StrictMode><Startup/></React.StrictMode>)
