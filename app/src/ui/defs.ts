// The definitions panel: hovering a description, or holding a finger on it, shows each keyword it names, clear of it and of what it must not hide.

/** What a description sits in. */
const HOSTS = '.tcard, .pick, .side, .gear, .card, .detail, .prize, .described, .ground-text, .stopcard, .rule'
/** How long a finger holds before the panel shows, and how far it may stray, in milliseconds and pixels. */
export const HOLD_MS = 400
export const STRAY = 10
/** Pixels between the spots tried, kept off the screen's edge, and a column's width before zoom. */
const STEP = 12
const EDGE = 6
const COLUMN = 210

interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))

/** Where a `w` by `h` box goes on the `screen`: inside it and off `host`, off `avoid` as far as it can be, then off `spare`, then nearest `host`. */
export function spotFor(w: number, h: number, screen: { w: number; h: number }, host: Box, avoid: Box[], spare: Box[] = []): { left: number; top: number; cost: number } {
  let best = { left: EDGE, top: EDGE, cost: Infinity }
  const steps = (to: number) => [...Array.from({ length: Math.max(1, Math.ceil((to - EDGE) / STEP)) }, (_, i) => EDGE + i * STEP), Math.max(EDGE, to)]
  for (const top of steps(screen.h - h - EDGE))
    for (const left of steps(screen.w - w - EDGE)) {
      const box = { left, top, right: left + w, bottom: top + h }
      const off = Math.max(0, box.right - screen.w) * h + Math.max(0, box.bottom - screen.h) * w
      const far = Math.hypot((box.left + box.right - host.left - host.right) / 2, (box.top + box.bottom - host.top - host.bottom) / 2)
      const hidden = (boxes: Box[]) => boxes.reduce((sum, b) => sum + overlap(box, b), 0)
      const cost = 1e6 * (off + overlap(box, host)) + 1e3 * hidden(avoid) + hidden(spare) + far
      if (cost < best.cost) best = { left, top, cost }
    }
  return best
}

/**
 * Shows definitions over the page; `keepClear` gives the screen boxes the panel for a host must not hide. While
 * `quiet`, only a finger held on a host shows them. Returns what reads the page again once `quiet` may have changed.
 */
export function installDefs(keepClear: (host: HTMLElement) => Box[], quiet: () => boolean): () => void {
  const panel = document.createElement('div')
  panel.id = 'defs'
  panel.hidden = true
  document.body.append(panel)
  let shown: HTMLElement | null = null
  let shownHtml = ''
  let mouse: { x: number; y: number } | null = null

  /** The outermost description under a point: a card shown inside a shop's pick is read as the pick. */
  const hostAt = (x: number, y: number) => {
    let host = document.elementFromPoint(x, y)?.closest<HTMLElement>(HOSTS) ?? null
    while (host?.parentElement?.closest<HTMLElement>(HOSTS)) host = host.parentElement.closest<HTMLElement>(HOSTS)
    return host
  }
  const defined = (host: HTMLElement) => host.querySelector('.defs') !== null
  const hide = () => {
    shown = null
    panel.hidden = true
  }
  const show = (host: HTMLElement) => {
    const defs = [...host.querySelectorAll('.defs')].map((d) => d.innerHTML).join('')
    shown = host
    shownHtml = defs
    panel.innerHTML = defs
    panel.hidden = true
    // A card raised to read grows first; the panel waits to stand clear of where it ends.
    requestAnimationFrame(() => void Promise.allSettled(host.getAnimations().map((a) => a.finished)).then(() => shown === host && place(host)))
  }
  const place = (host: HTMLElement) => {
    panel.hidden = false
    const zoom = Number(getComputedStyle(panel).zoom) || 1
    const at = host.getBoundingClientRect()
    const avoid = [at, ...keepClear(host)]
    const spare = [...document.querySelectorAll<HTMLElement>(`${HOSTS}, button`)].filter((e) => e !== host && !e.contains(host) && !host.contains(e)).map((e) => e.getBoundingClientRect())
    let best: { left: number; top: number; cost: number; columns: number } | null = null
    for (let columns = 1; columns <= Math.min(4, panel.childElementCount); columns++) {
      const width = columns * COLUMN
      if (width * zoom > innerWidth - 2 * EDGE) break
      panel.style.width = `${width}px`
      panel.style.columnCount = String(columns)
      const spot = spotFor(panel.offsetWidth * zoom, panel.offsetHeight * zoom, { w: innerWidth, h: innerHeight }, at, avoid, spare)
      if (!best || spot.cost < best.cost - 1) best = { ...spot, columns }
    }
    if (!best) return
    panel.style.width = `${best.columns * COLUMN}px`
    panel.style.columnCount = String(best.columns)
    panel.style.left = `${best.left / zoom}px`
    panel.style.top = `${best.top / zoom}px`
  }
  /** Shows what is under the mouse. */
  const follow = () => {
    const host = mouse && hostAt(mouse.x, mouse.y)
    if (!host || !defined(host) || quiet()) hide()
    else if (host !== shown) show(host)
  }

  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return
    mouse = { x: e.clientX, y: e.clientY }
    follow()
  }, true)
  document.documentElement.addEventListener('pointerleave', () => ((mouse = null), hide()))
  addEventListener('scroll', () => (mouse ? follow() : hide()), true)
  // A redraw replaces the card under the pointer.
  new MutationObserver((changes) => {
    if (!shown || shown.isConnected || changes.every((c) => panel.contains(c.target))) return
    // A finger held on a card that is drawn anew keeps its panel; the mouse reads the card now under it.
    if (mouse) follow()
    else if (![...document.querySelectorAll<HTMLElement>(HOSTS)].some((h) => [...h.querySelectorAll('.defs')].map((d) => d.innerHTML).join('') === shownHtml)) hide()
  }).observe(document.body, { childList: true, subtree: true })

  let timer = 0
  let from = { x: 0, y: 0, at: 0 }
  let held = false
  addEventListener('pointerdown', (e) => {
    clearTimeout(timer)
    held = false
    if (e.pointerType === 'mouse') return
    mouse = null
    hide()
    from = { x: e.clientX, y: e.clientY, at: e.timeStamp }
    timer = window.setTimeout(() => {
      const host = hostAt(from.x, from.y)
      if (!host) return
      held = true
      if (defined(host)) show(host)
    }, HOLD_MS)
  }, true)
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' && Math.hypot(e.clientX - from.x, e.clientY - from.y) > STRAY) clearTimeout(timer)
  }, true)
  const lift = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') return
    clearTimeout(timer)
    // A busy frame can run the timer after a quick tap has lifted.
    if (e.timeStamp - from.at < HOLD_MS) held = false
    hide()
  }
  addEventListener('pointerup', lift, true)
  addEventListener('pointercancel', lift, true)
  // The click that ends a hold does nothing else: it plays no card.
  addEventListener('click', (e) => {
    if (!held) return
    held = false
    e.preventDefault()
    e.stopPropagation()
  }, true)
  addEventListener('contextmenu', (e) => hostAt(e.clientX, e.clientY) && e.preventDefault(), true)
  return () => {
    if (mouse) follow()
    else if (quiet() && !held) hide()
  }
}
