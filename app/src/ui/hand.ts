// The battle's hand at the bottom of the screen: Energy, the piles, the cards to play, the targets of the card picked, End Turn.
import type { Battle, Unit } from '../core/battle'
import { aimed, CARDS, costOf, movesHero, type Card } from '../core/cards'
import { awaiting } from '../core/combat'
import { ALIENS } from '../core/aliens'
import type { Preview } from '../core/preview'
import { QUANTITIES } from '../core/quantities'
import type { Run } from '../core/run-state'
import { destinations, ENERGY, heroOf, targetsOf, whyNot } from '../core/turn'
import { cardFace } from './card-face'

const nameOf = (u: Unit) => (u.kind ? ALIENS[u.kind].name : 'Alien')

/** Why the card at `index` cannot be played at any target or tile now, or null if it can. */
export function blocked(battle: Battle, index: number): string | null {
  const card = battle.pile.hand[index]
  if (costOf(card) > battle.energy) return 'Not enough [Energy].'
  if (!aimed(card.id) && !movesHero(card.id)) return null
  return whyNot(battle, index, CARDS[card.id].foe === 'any' ? (targetsOf(battle, card)[0]?.id ?? null) : null, destinations(battle, card)[0] ?? null)
}

/** The hand panel, with no card picked up. */
export function handPanel(run: Run, battle: Battle): string {
  const mine = awaiting(battle)
  const hero = heroOf(battle)
  const cards = battle.pile.hand
    .map((card, i) => {
      const why = mine ? blocked(battle, i) : null
      const hit = mine && !why ? targetsOf(battle, card) : []
      const line = why ?? (mine && movesHero(card.id) && destinations(battle, card).length > 0 ? 'Tap a tile.' : hit.length === 0 ? '' : CARDS[card.id].foe === 'any' ? 'Tap an alien.' : `⌖${i + 1} ${nameOf(hit[0])} ❤${hit[0].hp}`)
      return cardFace(run, card, { attrs: `data-card="${i}"${mine && !why ? '' : ' aria-disabled="true"'}`, line, state: why ? 'inert' : '' })
    })
    .join('')
  const exhaust = battle.pile.exhaust.length ? `<i title="Exhaust pile">✕${battle.pile.exhaust.length}</i>` : ''
  const block = hero?.block ? `<span class="block" title="Block">🛡${hero.block}</span>` : ''
  return `<div class="cue"><span class="say"></span><div class="targets"></div></div><div class="cards">${cards}</div><div class="pile draw" title="Draw pile"><b>${battle.pile.draw.length}</b></div><div class="orb" title="Energy"></div>${block}${battle.advancing ? `<button class="end stop" data-halt${battle.halted ? ' disabled' : ''}>${battle.halted ? 'Stopping' : 'Stop'}</button>` : `<button class="end" data-end${mine ? '' : ' disabled'}>End Turn</button>`}<div class="pile discard" title="Discard pile"><b>${battle.pile.discard.length}</b>${exhaust}</div>`
}

/** The Energy left, and once the card previewed is played. */
export function orb(battle: Battle, of: Preview | null): string {
  if (!of || (of.energy.then === of.energy.now && of.energy.max === of.energy.now)) return `⚡${battle.energy}/${ENERGY}`
  const { now, then, max } = of.energy
  return `${now}→${then}${max > then ? `${QUANTITIES.crit.icon}+${max - then}` : ''}`
}

/** What to do next, and the cards the one previewed draws. */
export function hint(battle: Battle, lifted: Card | null, of: Preview | null): string {
  if (battle.advancing) return battle.halted ? 'Stopping: your turn next.' : 'No alien in reach: advancing.'
  if (!awaiting(battle)) return battle.stage === 'enemy' ? 'The aliens act.' : 'Moving.'
  const draws = of && of.drawn > 0 ? `Draw ${of.drawn}. ` : ''
  if (!lifted) return draws || 'Your turn: play cards.'
  return of ? `${draws}Tap again to play.` : movesHero(lifted.id) ? 'Choose a tile.' : 'Choose a target.'
}

/** The targets of the Any card picked up, as buttons, the one pointed at lit. */
export const targetButtons = (battle: Battle, card: Card, pointed: number | null) =>
  targetsOf(battle, card)
    .map((u) => `<button class="target${u.id === pointed ? ' on' : ''}" data-target="${u.id}">${nameOf(u)} ❤${u.hp}${u.armor ? ` ⛨${u.armor}` : ''}</button>`)
    .join('')

/**
 * The fan's shape, per docs/hand.md: the step between cards as a share of a card, the widest the hand spreads in cards,
 * the most a card turns and the turn the whole fan spans in degrees, the share of a card below the screen's edge,
 * how far a raised card's neighbours part as a share of a card (halving with each card further), and the gap in pixels
 * a raised card keeps from the screen's edge.
 */
const STEP = 0.9
const SPREAD = 7
const TILT = 4
const ARC = 26
const SINK = 0.2
const PART = 0.4
const EDGE = 4

/**
 * Lays the cards in `cards` out as a fan along an arc at the bottom of the screen, sunk below its edge. The card at
 * `focus`, raised to read, rises whole onto the screen, straightens and grows by the `--grow` its style sets; its
 * neighbours part.
 */
export function fan(cards: HTMLElement, focus: number | null): void {
  const all = [...cards.querySelectorAll<HTMLElement>('[data-card]')]
  if (all.length === 0) return
  const [n, w, h] = [all.length, all[0].offsetWidth, all[0].offsetHeight]
  const screen = cards.parentElement!.clientWidth
  const grow = Number(getComputedStyle(cards).getPropertyValue('--grow')) || 1
  const tilt = n > 1 ? Math.min(TILT, ARC / (n - 1)) : 0
  // The outer cards' top corners lean out past their feet.
  const lean = h * (1 - SINK) * Math.sin((tilt * (n - 1) * Math.PI) / 360)
  const room = Math.min(cards.clientWidth - 2 * lean, SPREAD * w)
  const step = n > 1 ? Math.min(STEP * w, (room - w) / (n - 1)) : 0
  // Cards sit tangent to a circle: the drop matches the turn.
  const radius = step / ((tilt * Math.PI) / 180 || 1)
  all.forEach((card, i) => {
    const k = i - (n - 1) / 2
    const raised = i === focus
    const d = focus === null ? 0 : i - focus
    const part = d === 0 ? 0 : (Math.sign(d) * w * PART) / Math.abs(d)
    const reach = raised ? (screen - w * grow) / 2 - EDGE : (cards.clientWidth - w) / 2 - lean
    const x = Math.max(-reach, Math.min(reach, k * step + part))
    const angle = (k * tilt * Math.PI) / 180
    // A card with no place yet takes its place at once.
    const fresh = !card.style.getPropertyValue('--x')
    if (fresh) card.style.transition = 'none'
    card.classList.toggle('raised', raised)
    card.style.setProperty('--x', `${x}px`)
    card.style.setProperty('--y', raised ? `${-EDGE}px` : `${SINK * h + radius * (1 - Math.cos(angle))}px`)
    card.style.setProperty('--r', raised ? '0deg' : `${k * tilt}deg`)
    card.style.setProperty('--s', raised ? String(grow) : '1')
    if (!fresh) return
    void card.offsetWidth
    card.style.removeProperty('transition')
  })
}
