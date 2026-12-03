// Picking up a card: hovering or lifting one previews it on the board; a second click, a click on the board, or dragging it there plays it.
import type { Action } from '../core/apply'
import type { Battle } from '../core/battle'
import type { Card } from '../core/cards'
import { CARDS } from '../core/cards'
import { awaiting } from '../core/combat'
import { preview, type Preview } from '../core/preview'
import type { Run } from '../core/run-state'
import { targetsOf } from '../core/turn'
import type { View } from '../view/view'
import { HOLD_MS, STRAY } from './defs'
import { blocked, fan, handPanel, hint, orb, targetButtons } from './hand'

/** Pixels a mouse moves before a press on a card drags it. */
const DRAG_PX = 6
/** How long a card played takes to leave the hand. */
const FLY_MS = 260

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
  let press: Press | null = null
  /** Whether the click that ends a drag is still to come. */
  let dragged = false
  let html = ''
  /** The preview shown, worked out once for a card and target. */
  let showing: { card: Card; target: number | null; of: Preview | null } | null = null

  const live = () => (battle && awaiting(battle) ? battle : null)
  const indexOf = (card: Card) => battle!.pile.hand.indexOf(card)
  const any = (card: Card) => CARDS[card.id].foe === 'any'
  const cardAt = (target: EventTarget | null) => {
    const button = (target as Element | null)?.closest?.<HTMLElement>('[data-card]')
    const card = button && el.contains(button) ? battle?.pile.hand[Number(button.dataset.card)] : undefined
    return card && live() && blocked(battle!, indexOf(card)) === null ? card : null
  }
  const targetable = (card: Card, id: number | null) => (id !== null && targetsOf(battle!, card).some((u) => u.id === id) ? id : null)

  /** Shows the card picked up, else the one the mouse is over, on the board and in the hand. */
  function show(): void {
    const card = live() && (lifted ?? hovered)
    const target = card && any(card) ? (card === lifted ? pointed : null) : null
    if (!card) {
      if (showing) view.preview((showing = null))
    } else if (showing?.card !== card || showing.target !== target) {
      const now = { card, target, of: null as Preview | null }
      showing = now
      view.preview(null)
      // A card only hovered rises first, and works out its preview once it has drawn.
      const work = () => {
        if (showing !== now || !live()) return
        now.of = preview(battle!, indexOf(card), target)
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
    if (card !== lifted) pointed = null
    lifted = card
    show()
    // The board stays still under a drag.
    if (press) return
    const of = showing?.of
    view.focus(!card ? null : of ? { preview: of } : { ids: targetsOf(battle!, card).map((u) => u.id) }, innerHeight - el.getBoundingClientRect().top)
  }

  /** Puts the card down; the mouse still over it shows it again only once it moves. */
  function putDown(): void {
    hovered = null
    lift(null)
  }

  /** Plays the card picked up; an Any card waits for its alien. */
  function play(): void {
    if (!lifted || !live()) return
    const card = lifted
    if (any(card) && pointed === null) return
    const action: Action = { type: 'play', index: indexOf(card), target: any(card) ? pointed : null }
    flyOff(card)
    hovered = lifted = pointed = null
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
    if (button.dataset.target) return point(Number(button.dataset.target))
    const card = cardAt(button)
    if (!card) return lift(null)
    if (card !== lifted) lift(card)
    else if (any(card) && pointed === null) lift(null)
    else play()
  })

  view.canvas.addEventListener('click', (e) => {
    if (!lifted || !live()) return
    if (!any(lifted)) return play()
    const id = view.unitAt(e.clientX, e.clientY)
    if (id !== null) point(id)
  })
  view.canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !lifted || !any(lifted) || press || !live()) return
    pointed = targetable(lifted, view.unitAt(e.clientX, e.clientY))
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

  /** Shows the card played leaving the hand for the board. */
  function flyOff(card: Card): void {
    const button = el.querySelector<HTMLElement>(`[data-card="${indexOf(card)}"]`)
    if (!button || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const zoom = Number(getComputedStyle(el).zoom) || 1
    const r = button.getBoundingClientRect()
    const ghost = button.cloneNode(true) as HTMLElement
    ghost.classList.remove('on', 'dragged')
    ghost.removeAttribute('data-card')
    Object.assign(ghost.style, { position: 'fixed', left: `${r.left / zoom}px`, top: `${r.top / zoom}px`, width: `${r.width / zoom}px`, height: `${r.height / zoom}px`, margin: '0', transform: 'none', translate: 'none', zIndex: '60', pointerEvents: 'none' })
    document.body.append(ghost)
    ghost.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-70px) scale(0.8)', opacity: 0 }], { duration: FLY_MS, easing: 'cubic-bezier(0.4, 0, 1, 1)' }).onfinish = () => ghost.remove()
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
    hovered = card
    peek = at
    show()
  })
  el.addEventListener('pointerleave', () => {
    if ((!hovered && peek === null) || press) return
    hovered = null
    peek = null
    show()
  })
  el.addEventListener('focusin', (e) => {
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
    const zoom = Number(getComputedStyle(el).zoom) || 1
    button?.classList.add('dragged')
    button?.style.setProperty('translate', `${(e.clientX - press.x) / zoom}px ${(e.clientY - press.y) / zoom}px`)
    if (!any(press.card)) return
    pointed = offBoard(e) ? null : targetable(press.card, view.unitAt(e.clientX, e.clientY))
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
    if (e.type === 'pointercancel' || offBoard(e) || lifted !== card || (any(card) && pointed === null)) lift(null)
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
    if (!live() || (lifted && indexOf(lifted) < 0)) lifted = pointed = null
    if (!live() || (hovered && indexOf(hovered) < 0)) hovered = null
    if (!battle || (peek !== null && peek >= battle.pile.hand.length)) peek = null
    if (lifted && pointed !== null) pointed = targetable(lifted, pointed)
    if (showing) view.preview((showing = null))
    if (battle) {
      const next = handPanel(run, battle)
      // Rewriting a hand unchanged would drop the card out from under the finger on it.
      if (next !== html || !el.firstChild) el.innerHTML = html = next
    }
    show()
  }
}
