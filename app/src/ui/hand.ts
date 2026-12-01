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
