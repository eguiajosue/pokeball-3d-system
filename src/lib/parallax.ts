// React ref callback shared by the home cover and the independently scrolling product sheet.
export function parallax(frame: HTMLElement | null) {
  if (!frame) return
  const image = frame.querySelector("img")
  if (!image) return
  const sheet = frame.closest<HTMLElement>(".product-scroll")
  const scroller = sheet ?? window
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)")
  let pending = 0

  const render = () => {
    pending = 0
    // Offset only the part already past the scroll edge, keeping the entire photo at rest.
    const edge = sheet?.getBoundingClientRect().top ?? 0
    const distance = Math.max(0, edge - frame.getBoundingClientRect().top)
    const shift = Math.min(distance * (sheet ? 0.16 : 0.22), image.clientHeight * 0.18)
    image.style.transform = shift ? `translate3d(0, ${shift}px, 0)` : ""
  }

  function schedule() {
    if (!pending && !reduced.matches) pending = requestAnimationFrame(render)
  }

  const resize = new ResizeObserver(schedule)
  const stop = () => {
    scroller.removeEventListener("scroll", schedule)
    resize.disconnect()
    cancelAnimationFrame(pending)
    pending = 0
    image.style.removeProperty("transform")
  }
  const sync = () => {
    if (reduced.matches) return stop()
    scroller.addEventListener("scroll", schedule, {passive:true})
    resize.observe(image)
    if (sheet) resize.observe(sheet)
    schedule()
  }
  reduced.addEventListener("change", sync)
  sync()
  return () => {
    reduced.removeEventListener("change", sync)
    stop()
  }
}
