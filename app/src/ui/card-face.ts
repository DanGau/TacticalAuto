// Cards as the player sees them: a frame in its rarity's colour, a gem, art, name and text; and the deck laid out.
import { CARDS, cardName, cardText, costOf, type Card } from '../core/cards'
import { makes } from '../core/hero'
import type { Run } from '../core/run-state'
import { DRAW, ENERGY } from '../core/turn'
import { cardIcon } from './card-icons'
import { describe, rich } from './html'

/**
 * A card's face. `attrs` makes it a button with those attributes, else it is a plain card; `line` is what it does on the
 * board at hand; `state` adds classes such as on or out.
 */
export function cardFace(run: Run, card: Card, { attrs, line, state = '' }: { attrs?: string; line?: string; state?: string } = {}): string {
  const { id, level } = card
  const { rarity } = CARDS[id]
  const inner = `<span class="gem" title="${rarity}">${costOf(card)}</span><small class="type">${CARDS[id].type}</small><span class="art">${cardIcon(id)}</span><b class="name">${cardName(id, level)}</b><span class="text">${describe(cardText(id, level), CARDS[id], makes(run))}</span>${line ? `<small class="here">${rich(line)}</small>` : ''}`
  const cls = `tcard ${rarity}${level > 1 ? ' up' : ''}${state ? ` ${state}` : ''}`
  return attrs !== undefined ? `<button class="${cls}" ${attrs}>${inner}</button>` : `<div class="${cls}">${inner}</div>`
}

/** `cards`, the run's deck unless given, as a grid of cards, each made a button by `attrs` when given. */
export function deckGrid(run: Run, attrs?: (card: Card, index: number) => string | undefined, cards = run.deck): string {
  return `<div class="deck">${cards.map((card, i) => cardFace(run, card, { attrs: attrs?.(card, i) })).join('')}</div>`
}

/** The deck viewer: how many cards, and the cards. */
export function deckView(run: Run): string {
  return `<h2>Deck · ${run.deck.length} cards</h2><p class="deck-rule">Each turn, draw ${DRAW} and gain ${ENERGY} ${rich("[Energy]")}.</p>${deckGrid(run)}`
}

