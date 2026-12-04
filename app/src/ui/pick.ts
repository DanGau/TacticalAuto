// Picking up a card: hovering or lifting one previews it on the board; a second click, a click on the board, or dragging it there plays it.
import type { Action } from '../core/apply'
import type { Battle, Tile } from '../core/battle'
import type { Card } from '../core/cards'
import { CARDS, movesHero } from '../core/cards'
import { awaiting } from '../core/combat'
import { preview, type Preview } from '../core/preview'
import type { Run } from '../core/run-state'
import { destinations, targetsOf } from '../core/turn'
import type { View } from '../view/view'
import { HOLD_MS, STRAY } from './defs'
import { blocked, fan, handPanel, hint, orb, targetButtons } from './hand'

/** Pixels a mouse moves before a press on a card drags it. */
const DRAG_PX = 6
/** How long a card played takes to leave the hand, and a card discarded to reach its pile. */
const FLY_MS = 260
/** How long after the one before it a card drawn or discarded sets off. */
const DEAL_MS = 50
/** How long the mouse rests on a card before the board frames it. */
const HOVER_MS = 220

/** A press on a card: where and when, and whether it has dragged the card out. */
interface Press {
  card: Card
  x: number
  y: number
  at: number
  touch: boolean
  id: number
  state: 'pressed' | 'dragging' | 'held'
}

/** Runs the hand in `el` over the board of `view`, handing plays to `act`, and calls `shown` each time it shows a change. Returns what redraws it for a run. */
export function createHand(el: HTMLElement, view: View, act: (action: Action) => void, shown: () => void): (run: Run) => void {
  let battle: Battle | null = null
  /** The card picked up, and the one the mouse is over. */
  let lifted: Card | null = null
  let hovered: Card | null = null
  /** The place in the hand of the card the mouse or keyboard is on, playable or not, raised to read. */
  let peek: number | null = null
  /** The alien pointed at for an Any card. */
  let pointed: number | null = null
  /** The tile chosen for a card that moves the hero, and the tiles it may, worked out once a card. */
  let spot: Tile | null = null
  let reached: { card: Card; tiles: Tile[] } | null = null
  let press: Press | null = null
  /** Whether the click that ends a drag is still to come. */
  let dragged = false
  let html = ''
  /** The hand as last drawn, and the card last played. */
  let drawn: Card[] = []
  let played: Card | null = null
  /** The preview shown, worked out once for a card, target and tile. */
  let showing: { card: Card; target: number | null; to: Tile | null; of: Preview | null } | null = null

  const live = () => (battle && awaiting(battle) ? battle : null)
  const indexOf = (card: Card) => battle!.pile.hand.indexOf(card)
  const any = (card: Card) => CARDS[card.id].foe === 'any'
  const cardAt = (target: EventTarget | null) => {
    const button = (target as Element | null)?.closest?.<HTMLElement>('[data-card]')
    const card = button && el.contains(button) ? battle?.pile.hand[Number(button.dataset.card)] : undefined
    return card && live() && blocked(battle!, indexOf(card)) === null ? card : null
  }
  const targetable = (card: Card, id: number | null) => (id !== null && targetsOf(battle!, card).some((u) => u.id === id) ? id : null)
  const ends = (card: Card) => (reached?.card === card ? reached.tiles : (reached = { card, tiles: destinations(battle!, card) }).tiles)
  /** Whether the card asks for a tile: it moves the hero, and the hero can go somewhere. */
  const travels = (card: Card) => movesHero(card.id) && ends(card).length > 0
  const same = (a: Tile | null, b: Tile | null) => a?.x === b?.x && a?.y === b?.y
  /** The tile at a point of the window the card may move the hero to. */
  const tileAt = (card: Card, x: number, y: number) => view.tileAt(x, y, ends(card))

  /** Shows the card picked up, else the one the mouse is over, on the board and in the hand. */
  function show(): void {
    const card = live() && (lifted ?? hovered)
    const target = card && any(card) ? (card === lifted ? pointed : null) : null
    const to = card && card === lifted && travels(card) ? spot : null
    view.spots(card && travels(card) ? ends(card) : [], to)
    if (!card) {
      if (showing) view.preview((showing = null))
    } else if (showing?.card !== card || showing.target !== target || !same(showing.to, to)) {
      const now = { card, target, to, of: null as Preview | null }
      showing = now
      view.preview(null)
      // A card only hovered rises first, and works out its preview once it has drawn.
      const work = () => {
        if (showing !== now || !live()) return
        now.of = preview(battle!, indexOf(card), target, to)
        view.preview(now.of)
        if (card !== lifted) show()
      }
      if (card === lifted) work()
      else requestAnimationFrame(() => setTimeout(work))
    }
    for (const button of el.querySelectorAll<HTMLElement>('[data-card]')) button.classList.toggle('on', !!lifted && battle!.pile.hand[Number(button.dataset.card)] === lifted)
    const raised = lifted ?? hovered
    const cards = el.querySelector<HTMLElement>('.cards')
    if (cards) fan(cards, raised && battle ? indexOf(raised) : peek)
    shown()
    if (!battle) return
    set('.orb', orb(battle, showing?.of ?? null))
    set('.say', hint(battle, lifted, showing?.of ?? null))
    set('.targets', lifted && any(lifted) ? targetButtons(battle, lifted, pointed) : '')
  }

  function set(selector: string, html: string): void {
    const part = el.querySelector<HTMLElement>(selector)
    if (part && part.innerHTML !== html) part.innerHTML = html
  }

  function lift(card: Card | null): void {
    if (card !== lifted) {
      pointed = null
      spot = null
    }
    lifted = card
    show()
    clearTimeout(dwell)
    // The board stays still under a drag.
    if (!press) frame(card)
  }

  /** Brings what `card` reaches into view above the hand: its preview, else the aliens it may take and the tiles it may move the hero to; null puts the camera back. */
  function frame(card: Card | null): void {
    const of = card && showing?.card === card ? showing.of : null
    const tiles = card && travels(card) ? ends(card) : []
    const ids = card ? (tiles.length > 0 ? battle!.units.filter((u) => u.side === 'alien' && u.engaged && u.revealed && u.hp > 0) : targetsOf(battle!, card)).map((u) => u.id) : []
    view.focus(!card ? null : of && tiles.length === 0 ? { preview: of } : { ids, tiles }, innerHeight - el.getBoundingClientRect().top)
  }

  /** A card hovered is framed once the mouse rests on it, so a sweep across the hand leaves the board still. */
  let dwell = 0
  function rest(): void {
    clearTimeout(dwell)
    if (lifted || !live()) return
    dwell = window.setTimeout(() => !lifted && !press && live() && frame(hovered), HOVER_MS)
  }

  /** Puts the card down; the mouse still over it shows it again only once it moves. */
  function putDown(): void {
    hovered = null
    lift(null)
  }

  /** Plays the card picked up; an Any card waits for its alien, one that moves the hero for its tile. */
  function play(): void {
    if (!lifted || !live()) return
    const card = lifted
    if ((any(card) && pointed === null) || (travels(card) && !spot)) return
    const action: Action = { type: 'play', index: indexOf(card), target: any(card) ? pointed : null, to: travels(card) ? spot : null }
    flyOff(card)
    played = card
    hovered = lifted = pointed = spot = null
    peek = null
    show()
    act(action)
  }

  /** Points an Any card at the alien `id`, or plays it there if it was pointed at already. */
  function point(id: number): void {
    if (!lifted || targetable(lifted, id) === null) return
    if (pointed === id) return play()
    pointed = id
    show()
  }

  el.addEventListener('click', (e) => {
    const button = (e.target as HTMLElement).closest('button')
    if (!button) return lift(null)
    if (button.dataset.end !== undefined) {
      if (!live()) return
      hovered = null
      lift(null)
      return act({ type: 'endTurn' })
    }
    if (button.dataset.halt !== undefined) return act({ type: 'halt' })
    if (button.dataset.target) return point(Number(button.dataset.target))
    const card = cardAt(button)
    if (!card) return lift(null)
    if (card !== lifted) lift(card)
    else if ((any(card) && pointed === null) || (travels(card) && !spot)) lift(null)
    else play()
  })

  view.canvas.addEventListener('click', (e) => {
    if (!lifted || !live()) return
    if (travels(lifted)) {
      // A tile tapped once previews the hero there; tapped again, the card plays.
      const tile = tileAt(lifted, e.clientX, e.clientY)
      if (!tile) return
      if (same(tile, spot)) return play()
      spot = tile
      return show()
    }
    if (!any(lifted)) return play()
    const id = view.unitAt(e.clientX, e.clientY)
    if (id !== null) point(id)
  })
  view.canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !lifted || press || !live()) return
    if (travels(lifted)) spot = tileAt(lifted, e.clientX, e.clientY)
    else if (any(lifted)) pointed = targetable(lifted, view.unitAt(e.clientX, e.clientY))
    else return
    show()
  })

  addEventListener('keydown', (e) => e.key === 'Escape' && lifted && putDown())
  addEventListener('contextmenu', (e) => {
    if (!lifted || !(e.target === view.canvas || el.contains(e.target as Node))) return
    e.preventDefault()
    if (press?.touch) return
    press = null
    putDown()
  })

  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  const zoom = () => Number(getComputedStyle(el).zoom) || 1

  /** A copy of `button` fixed where it is on the screen, over everything, playing `frames`, then gone. */
  function ghost(button: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions): void {
    const z = zoom()
    const r = button.getBoundingClientRect()
    const copy = button.cloneNode(true) as HTMLElement
    copy.classList.remove('on', 'dragged', 'raised')
    copy.removeAttribute('data-card')
    Object.assign(copy.style, { position: 'fixed', left: `${r.left / z}px`, top: `${r.top / z}px`, width: `${r.width / z}px`, height: `${r.height / z}px`, margin: '0', transform: 'none', translate: 'none', zIndex: '60', pointerEvents: 'none' })
    document.body.append(copy)
    copy.animate(frames, { fill: 'backwards', ...options }).onfinish = () => copy.remove()
  }

  /** Shows the card played leaving the hand for the board. */
  function flyOff(card: Card): void {
    const button = el.querySelector<HTMLElement>(`[data-card="${indexOf(card)}"]`)
    if (!button || still()) return
    ghost(button, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(-70px) scale(0.8)', opacity: 0 }], { duration: FLY_MS, easing: 'cubic-bezier(0.4, 0, 1, 1)' })
  }

  /** Redraws the hand as `next`: a card still in it slides from where it was, one drawn flies in from the draw pile, one discarded flies to the discard pile. */
  function redraw(next: Card[]): void {
    const was = new Map<Card, string>()
    let gone = 0
    for (const button of el.querySelectorAll<HTMLElement>('[data-card]')) {
      const card = drawn[Number(button.dataset.card)]
      if (next.includes(card)) was.set(card, button.style.cssText)
      else if (card !== played && !still()) toPile(button, gone++)
    }
    played = null
    el.innerHTML = html
    const deal = !still() && el.querySelector('.cards')
    let dealt = 0
    for (const button of el.querySelectorAll<HTMLElement>('[data-card]')) {
      const card = next[Number(button.dataset.card)]
      const style = was.get(card)
      if (style !== undefined) button.style.cssText = style
      else if (deal) fromPile(button, dealt++)
    }
    drawn = [...next]
  }

  function toPile(button: HTMLElement, order: number): void {
    const pile = el.querySelector('.discard')?.getBoundingClientRect()
    if (!pile) return
    const r = button.getBoundingClientRect()
    const [dx, dy] = [(pile.left + pile.width / 2 - (r.left + r.width / 2)) / zoom(), (pile.top + pile.height / 2 - (r.top + r.height / 2)) / zoom()]
    ghost(button, [{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) rotate(20deg) scale(0.3)`, opacity: 0.4 }], { duration: FLY_MS, delay: order * DEAL_MS, easing: 'cubic-bezier(0.5, 0, 0.75, 0)' })
  }

  /** Puts `button` on the draw pile, to fly to its place in the hand once the fan sets it. */
  function fromPile(button: HTMLElement, order: number): void {
    const pile = el.querySelector('.draw')!.getBoundingClientRect()
    const cards = el.querySelector('.cards')!.getBoundingClientRect()
    const z = zoom()
    const dx = (pile.left + pile.width / 2 - (cards.left + cards.width / 2)) / z
    const dy = (pile.top + pile.height - cards.bottom) / z
    button.style.transition = 'none'
    button.style.setProperty('--x', `${dx}px`)
    button.style.setProperty('--y', `${dy}px`)
    button.style.setProperty('--r', '-30deg')
    button.style.setProperty('--s', '0.3')
    void button.offsetWidth
    button.style.removeProperty('transition')
    button.style.transitionDelay = `${order * DEAL_MS}ms`
    setTimeout(() => button.style.removeProperty('transition-delay'), order * DEAL_MS + FLY_MS)
  }

  const peekAt = (target: EventTarget | null) => {
    const button = (target as Element | null)?.closest?.<HTMLElement>('[data-card]')
    return button && el.contains(button) ? Number(button.dataset.card) : null
  }
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || press) return
    const card = cardAt(e.target)
    const at = peekAt(e.target)
    if (card === hovered && at === peek) return
    if (card !== hovered) rest()
    hovered = card
    peek = at
    show()
  })
  el.addEventListener('pointerleave', () => {
    if ((!hovered && peek === null) || press) return
    if (hovered) rest()
    hovered = null
    peek = null
    show()
  })
  // Only the keyboard's focus raises a card; a tap's would keep it raised over its neighbours.
  el.addEventListener('focusin', (e) => {
    if (!(e.target as Element).matches(':focus-visible')) return
    peek = peekAt(e.target)
    show()
  })
  el.addEventListener('focusout', () => {
    peek = null
    show()
  })
  addEventListener('resize', () => battle && show())

  el.addEventListener('pointerdown', (e) => {
    const card = e.button === 0 && !press ? cardAt(e.target) : null
    // A finger keeps no hover once it lifts.
    if (e.pointerType !== 'mouse') hovered = null
    if (card) press = { card, x: e.clientX, y: e.clientY, at: e.timeStamp, touch: e.pointerType !== 'mouse', id: e.pointerId, state: 'pressed' }
  })
  addEventListener('pointerdown', () => (dragged = false), true)
  addEventListener('pointermove', (e) => {
    if (!press || e.pointerId !== press.id || press.state === 'held') return
    const gone = Math.hypot(e.clientX - press.x, e.clientY - press.y)
    if (press.state === 'pressed') {
      if (gone <= (press.touch ? STRAY : DRAG_PX)) return
      // A finger that has held reads the card; it drags nothing.
      press.state = (press.touch && e.timeStamp - press.at >= HOLD_MS) || !live() ? 'held' : 'dragging'
      if (press.state === 'held') return
      hovered = null
      lift(press.card)
    }
    const button = el.querySelector<HTMLElement>(`[data-card="${indexOf(press.card)}"]`)
    button?.classList.add('dragged')
    button?.style.setProperty('translate', `${(e.clientX - press.x) / zoom()}px ${(e.clientY - press.y) / zoom()}px`)
    if (travels(press.card)) spot = offBoard(e) ? null : tileAt(press.card, e.clientX, e.clientY)
    else if (any(press.card)) pointed = offBoard(e) ? null : targetable(press.card, view.unitAt(e.clientX, e.clientY))
    else return
    show()
  })
  const offBoard = (e: PointerEvent) => document.elementFromPoint(e.clientX, e.clientY) !== view.canvas
  const release = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.id) return
    const { card, state } = press
    press = null
    for (const button of el.querySelectorAll<HTMLElement>('.dragged')) {
      button.classList.remove('dragged')
      button.style.removeProperty('translate')
    }
    if (state !== 'dragging') return
    dragged = true
    if (e.type === 'pointercancel' || offBoard(e) || lifted !== card || (any(card) && pointed === null) || (travels(card) && !spot)) lift(null)
    else play()
  }
  addEventListener('pointerup', release)
  addEventListener('pointercancel', release)
  // The click that ends a drag is no click on the card.
  addEventListener('click', (e) => {
    if (!dragged) return
    dragged = false
    e.preventDefault()
    e.stopPropagation()
  }, true)

  return (run) => {
    battle = run.phase === 'battle' && run.battle?.phase === 'battle' ? run.battle : null
    el.hidden = !battle
    reached = null
    if (!live() || (lifted && indexOf(lifted) < 0)) lifted = pointed = null
    if (!live() || (hovered && indexOf(hovered) < 0)) hovered = null
    if (!battle || (peek !== null && peek >= battle.pile.hand.length)) peek = null
    if (lifted && pointed !== null) pointed = targetable(lifted, pointed)
    if (!lifted || !ends(lifted).some((t) => same(t, spot))) spot = null
    if (showing) view.preview((showing = null))
    if (battle) {
      const next = handPanel(run, battle)
      // Rewriting a hand unchanged would drop the card out from under the finger on it.
      if (next !== html || !el.firstChild) {
        html = next
        redraw(battle.pile.hand)
      }
    }
    show()
  }
}
