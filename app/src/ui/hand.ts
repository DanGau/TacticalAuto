// The battle's hand at the bottom of the screen: Energy, the piles, the cards to play, the targets of the card picked, End Turn.
import type { Battle, Unit } from '../core/battle'
import { aimed, CARDS, costOf, type Card } from '../core/cards'
import { awaiting } from '../core/combat'
import { ALIENS } from '../core/aliens'
import type { Preview } from '../core/preview'
import { QUANTITIES } from '../core/quantities'
import type { Run } from '../core/run-state'
import { ENERGY, heroOf, targetsOf, whyNot } from '../core/turn'
import { cardFace } from './card-face'

const nameOf = (u: Unit) => (u.kind ? ALIENS[u.kind].name : 'Alien')

/** Why the card at `index` cannot be played at any target now, or null if it can. */
export function blocked(battle: Battle, index: number): string | null {
  const card = battle.pile.hand[index]
  if (costOf(card) > battle.energy) return 'Not enough [Energy].'
  if (!aimed(card.id)) return null
  return whyNot(battle, index, targetsOf(battle, card)[0]?.id ?? null)
}

/** The hand panel, with no card picked up. */
export function handPanel(run: Run, battle: Battle): string {
  const mine = awaiting(battle)
  const hero = heroOf(battle)
  const cards = battle.pile.hand
    .map((card, i) => {
      const why = mine ? blocked(battle, i) : null
      const hit = mine && !why ? targetsOf(battle, card) : []
      const line = why ?? (hit.length === 0 ? '' : CARDS[card.id].foe === 'any' ? 'Tap an alien.' : `⌖${i + 1} ${nameOf(hit[0])} ❤${hit[0].hp}`)
      return cardFace(run, card, { attrs: `data-card="${i}"${mine && !why ? '' : ' aria-disabled="true"'}`, line, state: why ? 'inert' : '' })
    })
    .join('')
  const block = hero?.block ? ` · 🛡 ${hero.block}` : ''
  return `<div class="hbar"><span class="orb" title="Energy"></span><span class="piles">Draw ${battle.pile.draw.length} · Discard ${battle.pile.discard.length}${battle.pile.exhaust.length ? ` · Exhaust ${battle.pile.exhaust.length}` : ''}${block}</span><span class="say"></span><button class="end" data-end${mine ? '' : ' disabled'}>End Turn</button></div><div class="targets"></div><div class="cards">${cards}</div>`
}

/** The Energy left, and once the card previewed is played. */
export function orb(battle: Battle, of: Preview | null): string {
  if (!of || (of.energy.then === of.energy.now && of.energy.max === of.energy.now)) return `⚡${battle.energy}/${ENERGY}`
  const { now, then, max } = of.energy
  return `${now}→${then}${max > then ? `${QUANTITIES.crit.icon}+${max - then}` : ''}`
}

/** What to do next, and the cards the one previewed draws. */
export function hint(battle: Battle, lifted: Card | null, of: Preview | null): string {
  if (!awaiting(battle)) return battle.stage === 'enemy' ? 'The aliens act.' : 'Moving.'
  const draws = of && of.drawn > 0 ? `Draw ${of.drawn}. ` : ''
  if (!lifted) return draws || 'Your turn: play cards.'
  return of ? `${draws}Tap again to play.` : 'Choose a target.'
}

/** The targets of the Any card picked up, as buttons, the one pointed at lit. */
export const targetButtons = (battle: Battle, card: Card, pointed: number | null) =>
  targetsOf(battle, card)
    .map((u) => `<button class="target${u.id === pointed ? ' on' : ''}" data-target="${u.id}">${nameOf(u)} ❤${u.hp}${u.armor ? ` ⛨${u.armor}` : ''}</button>`)
    .join('')

/** Screen pixels a card raised to read clears the edge of the screen by, and how far its neighbours part, as a share of a card. */
const EDGE = 4
const PART = 0.3

/**
 * Lays the cards in `cards` out as a fan held at the bottom of the screen. The card at `focus`, raised to read,
 * straightens and grows by the `--grow` its style sets, kept on the screen; its neighbours part.
 */
export function fan(cards: HTMLElement, focus: number | null): void {
  const all = [...cards.querySelectorAll<HTMLElement>('[data-card]')]
  if (all.length === 0) return
  const [n, w, room] = [all.length, all[0].offsetWidth, cards.clientWidth]
  const grow = Number(getComputedStyle(cards).getPropertyValue('--grow')) || 1
  const step = n > 1 ? Math.min(w * 1.04, (room - w) / (n - 1)) : 0
  const tilt = Math.min(4, 20 / n)
  all.forEach((card, i) => {
    const k = i - (n - 1) / 2
    const raised = i === focus
    const part = focus === null || raised ? 0 : Math.sign(i - focus) * w * PART
    const reach = (room - w * (raised ? grow : 1.2)) / 2 - EDGE
    const x = Math.max(-reach, Math.min(reach, k * step + part))
    // A card just dealt takes its place at once, not sliding out from the middle.
    const fresh = !card.style.getPropertyValue('--x')
    if (fresh) card.style.transition = 'none'
    card.classList.toggle('raised', raised)
    card.style.setProperty('--x', `${x}px`)
    card.style.setProperty('--y', raised ? '-6px' : `${(k * k * 6) / n}px`)
    card.style.setProperty('--r', raised ? '0deg' : `${k * tilt}deg`)
    card.style.setProperty('--s', raised ? String(grow) : '1')
    if (!fresh) return
    void card.offsetWidth
    card.style.removeProperty('transition')
  })
}
