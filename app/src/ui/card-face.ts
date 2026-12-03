// Cards as the player sees them: a trading card framed in its type's colour and trimmed in its rarity's, with a cost gem, name banner, art, type line and text; and the deck laid out.
import { CARDS, cardName, cardText, costOf, type Card, type CardId } from '../core/cards'
import { makes } from '../core/hero'
import type { Run } from '../core/run-state'
import { DRAW, ENERGY } from '../core/turn'
import { cardIcon } from './card-icons'
import { describe, rich } from './html'

/** A number from 0 to 1 for each call, the same run of them for the same `seed`. */
function stream(seed: string): () => number {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 2 ** 32
  }
}

const r1 = (n: number) => Math.round(n * 10) / 10

/**
 * The card's art: a night sky lit in its type's colour, one of four motifs about a focal point, a city skyline
 * against it, and the card's icon over all. Drawn from the card's id, so a card always looks the same.
 */
function art(id: CardId): string {
  const rnd = stream(id)
  const [cx, cy] = [30 + rnd() * 40, 14 + rnd() * 14]
  const motif = Math.floor(rnd() * 4)
  const lines: string[] = []
  if (motif === 0)
    for (let i = 0, n = 9 + Math.floor(rnd() * 8); i < n; i++) {
      const a = (i / n) * 2 * Math.PI + rnd() * 0.3
      lines.push(`<path d="M${r1(cx + Math.cos(a) * 6)} ${r1(cy + Math.sin(a) * 6)}L${r1(cx + Math.cos(a) * 70)} ${r1(cy + Math.sin(a) * 70)}"/>`)
    }
  if (motif === 1) for (let r = 5; r < 60; r += 5 + rnd() * 6) lines.push(`<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}"/>`)
  if (motif === 2) for (let k = -100; k < 140; k += 9) lines.push(`<path d="M${k} 60l60-30M${k} 0l60 30"/>`)
  if (motif === 3)
    for (let i = 0; i < 7; i++) {
      const [x, y, s] = [rnd() * 100, rnd() * 50, 4 + rnd() * 10]
      lines.push(`<path d="M${r1(x)} ${r1(y - s)}L${r1(x + s * 0.6)} ${r1(y + s * 0.5)}L${r1(x - s * 0.6)} ${r1(y + s * 0.4)}z"/>`)
    }
  let skyline = 'M0 60'
  for (let x = 0; x < 100; ) {
    const [w, h] = [5 + rnd() * 9, 6 + rnd() * 16]
    skyline += `V${r1(60 - h)}H${r1(x + w)}`
    x += w
  }
  return `<svg class="scene" viewBox="0 0 100 60" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g class="motif">${lines.join('')}</g><circle class="glow" cx="${r1(cx)}" cy="${r1(cy)}" r="9"/><path class="city" d="${skyline}V60z"/></svg>${cardIcon(id)}`
}

/**
 * A card's face. `attrs` makes it a button with those attributes, else it is a plain card; `line` is what it does on the
 * board at hand; `state` adds classes such as on or out.
 */
export function cardFace(run: Run, card: Card, { attrs, line, state = '' }: { attrs?: string; line?: string; state?: string } = {}): string {
  const { id, level } = card
  const { rarity, type } = CARDS[id]
  const inner = `<span class="gem" title="Cost">${costOf(card)}</span><b class="name">${cardName(id, level)}</b><span class="art">${art(id)}</span><small class="type">${type}<i>${rarity}</i></small><span class="text">${describe(cardText(id, level), CARDS[id], makes(run))}</span>${line ? `<small class="here">${rich(line)}</small>` : ''}`
  const cls = `tcard is-${type} ${rarity}${level > 1 ? ' up' : ''}${state ? ` ${state}` : ''}`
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
