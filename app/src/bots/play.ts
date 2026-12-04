// Playing a battle's cards: each bot's choice of the next card and target, or ending the turn.
import type { Action } from '../core/apply'
import { CHILL_SLIDE, type Battle, type Tile, type Unit } from '../core/battle'
import { aimed, amount, CARDS, costOf, deals, movesHero, type Card } from '../core/cards'
import { cardDamage, destinations, heroOf, hitTiles, routesOf, targetsOf, threatAt } from '../core/turn'
import { BEACON_BLOCK, CRYO_KNOCK, PHANTOM_CAP, PHANTOM_FACTOR, RIDER_CAP, TURRET_DAMAGE, VANGUARD_DAMAGE } from '../core/classes'
import { enemiesOf, has, nearest, onTile, shootable } from '../core/fighters'
import { bestPath, goalOf } from '../core/pathing'
import { behind } from '../core/attack'
import { above, distance } from '../core/grid'
import { randomInt } from '../core/rng'

type Play = { index: number; target: number | null; to?: Tile | null }

/**
 * Where a card that moves the hero takes it, as a bot chooses: a Retreat to where the aliens' intents deal the hero
 * least, then farthest from the nearest; an attack to the nearest tile with a shot at its target; else, for a Phantom,
 * behind the nearest Marked alien, otherwise to the tile with a shot at the most aliens, nearest where the hero heads
 * on its own. Null if it can take the hero nowhere.
 */
export function tileFor(battle: Battle, card: Card): Tile | null {
  const hero = heroOf(battle)!
  const routes = routesOf(battle, card)
  if (routes.length === 0) return null
  const harm = (end: Tile) => (onTile(battle.acid, end) || onTile(battle.fire, end) ? 1 : 0)
  const aliens = battle.units.filter((u) => u.side === 'alien' && u.revealed)
  let score: (end: Tile, steps: number) => number[]
  if (amount(card.id, card.level, 'retreat') > 0) {
    const engaged = aliens.filter((u) => u.engaged)
    score = (end, steps) => [harm(end), threatAt(battle, hero, end), -Math.min(...engaged.map((a) => distance(a, end))), steps]
  } else {
    const target = aimed(card.id) ? targetsOf(battle, card)[0] : has(hero, 'phantom') ? nearest(aliens.filter((u) => u.mark > 0 && !u.cloaked), hero) : undefined
    const shot = (end: Tile, a: Unit) => (aimed(card.id) ? targetsOf(battle, card, end).some((t) => t.id === a.id) : shootable(battle, hero, end, a))
    const goal = target ? undefined : goalOf(battle, hero, enemiesOf(battle, hero))
    score = (end, steps) =>
      target
        ? [harm(end), shot(end, target) ? 0 : 1, has(hero, 'phantom') && target.mark > 0 && !behind(end, target) ? 1 : 0, -above(battle, end, target), distance(end, target), steps]
        : [harm(end), -aliens.filter((a) => shot(end, a)).length, goal ? distance(end, goal) : 0, steps]
  }
  return { ...(bestPath(routes, hero, score).at(-1) ?? { x: hero.x, y: hero.y }) }
}

/** Every play open now: each card of the hand at each target it may take, or none if it takes none; a card that moves the hero, to the tile tileFor picks. */
export function plays(battle: Battle): Play[] {
  return battle.pile.hand.flatMap((card, index): Play[] => {
    if (costOf(card) > battle.energy) return []
    if (movesHero(card.id)) return aimed(card.id) && targetsOf(battle, card).length === 0 ? [] : [{ index, target: null, to: tileFor(battle, card) }]
    if (!aimed(card.id)) return [{ index, target: null }]
    return targetsOf(battle, card).map((t) => ({ index, target: t.id as number | null }))
  })
}

/** Plays at random, ending the turn as often as any one play; a card that moves the hero, to a tile at random. */
export function randomPlay(battle: Battle, rng: { rng: number }): Action {
  const open = plays(battle)
  const pick = randomInt(rng, open.length + 1)
  if (pick === open.length) return { type: 'endTurn' }
  const ends = open[pick].to ? destinations(battle, battle.pile.hand[open[pick].index]) : []
  return { type: 'play', ...open[pick], ...(ends.length > 0 ? { to: ends[randomInt(rng, ends.length)] } : {}) }
}

/** Damage the aliens mean to deal the hero this turn, past its Block. */
export function incoming(battle: Battle): number {
  const hero = heroOf(battle)
  if (!hero) return 0
  const damage = battle.intents.reduce((sum, i) => sum + (i.kind === 'attack' && i.target === hero.id ? (i.damage ?? 0) : 0), 0)
  return Math.max(0, damage - (hero.block ?? 0))
}

/** What the alien `id` means to deal the hero this turn. */
const threatOf = (battle: Battle, id: number) => {
  const i = battle.intents.find((x) => x.id === id)
  return i?.kind === 'attack' && i.target === heroOf(battle)?.id ? (i.damage ?? 0) : 0
}

/**
 * What a play is worth: damage it lands, Block against what is coming, the attacks a kill or a stun stops, draw and
 * Energy, a Power while the battle is young, a move that brings a target in reach. A `keen` player counts the attacks
 * a kill stops and blocks only what is coming; a plain one blocks whenever hurt is coming and hits the weakest alien.
 */
function worth(battle: Battle, card: Card, target: Unit | undefined, to: Tile | null | undefined, keen: boolean, stranded: boolean): number {
  const hero = heroOf(battle)!
  const k = CARDS[card.id]
  const n = (of: Parameters<typeof amount>[2]) => amount(card.id, card.level, of)
  const coming = incoming(battle)
  let value = 0
  const others = target ? battle.units.filter((u) => u.side === 'alien' && u !== target && u.hp > 0 && hitTiles(hero, card, target).some((t) => t.x === u.x && t.y === u.y)).length : 0
  if (target) {
    const hits = Math.max(1, n('hits'))
    const each = cardDamage(hero, card, target)
    const rule = (has(hero, 'assault') && hero.stepped ? VANGUARD_DAMAGE : 0) + (has(hero, 'phantom') && target.mark > 0 && (hero.cloaked || behind(hero, target)) ? Math.min(PHANTOM_CAP, (PHANTOM_FACTOR - 1) * each) : 0)
    const dealt = deals(card.id) ? (each + rule + hero.might + Math.max(0, hero.stats.damage - 3)) * hits + hero.aim + (target.mark > 0 ? n('marked') : 0) + n('perBurn') * target.burn : 0
    const left = target.hp + target.armor
    value += 0.5 * Math.min(dealt, left)
    if (dealt >= left) value += keen ? 1.2 * threatOf(battle, target.id) + 2 : 2
    value += 0.5 * others * each * hits
    if (has(hero, 'engineer') && deals(card.id) && (k.area || k.line)) value += TURRET_DAMAGE * (others + 1) * 0.5
    if (k.turret) value += TURRET_DAMAGE * (others + 1)
    if (k.fire) value += others + 1
    if (has(hero, 'pyro') && deals(card.id)) value += 0.4 * Math.min(RIDER_CAP, hits * (others + 1))
    if (k.stun && !target.boss) value += keen ? threatOf(battle, target.id) : 1
    if (!keen && n('damage') > 0) value += 2 / Math.max(1, left)
    value += 0.4 * (n('burn') + n('chill') + n('mark') + n('knock') + n('pull'))
    // Displacing it cancels its Mark or Freeze, short of the bridge.
    if ((n('knock') > 0 || n('pull') > 0) && dealt < left) value -= (has(hero, 'lockOn') ? 0 : 2 * target.mark) + (target.frozen && !has(hero, 'shatter') ? 3 : 0)
    // Knockback that leaves the target alive drives it out of reach of the hand's other attacks.
    if (n('knock') > 0 && dealt < left) {
      const far = distance(target, hero) + n('knock') + (target.chill > 0 ? CHILL_SLIDE + (has(hero, 'cryo') ? CRYO_KNOCK : 0) : 0)
      const lost = battle.pile.hand.filter((c) => c !== card && deals(c.id) && !CARDS[c.id].move && !CARDS[c.id].jump && (CARDS[c.id].range ?? hero.stats.range) < far).length
      value -= 0.3 * n('knock') * lost
    }
  }
  const block = k.from === 'block' ? 0 : n('block') + (k.cloak ? coming : 0)
  value += keen ? Math.min(block, coming) + 0.1 * block : coming > 0 ? 0.8 * block : 0.1 * block
  // A Powerhouse keeps its Block as Armor, so Block pays past what is coming; a Shield Bash's Block adds to its own hit.
  if (has(hero, 'heavy') && !hero.stepped) value += 0.4 * n('block')
  if (k.from === 'block') value += 0.5 * Math.min(n('block'), coming) + 0.5 * n('block')
  value += TURRET_DAMAGE * n('turrets')
  // A Vanguard's move first lifts every hit in hand; a Powerhouse's move throws away its Armor.
  const moves = n('move') > 0 || n('jump') > 0 || n('retreat') > 0
  // So does any move for the hand's Moved payoffs.
  const lifted = (c: Card) => (has(hero, 'assault') ? VANGUARD_DAMAGE : 0) + amount(c.id, c.level, 'onTheMove')
  if (moves && !hero.stepped) value += battle.pile.hand.reduce((sum, c) => sum + (CARDS[c.id].type === 'attack' && c !== card ? lifted(c) * Math.max(1, amount(c.id, c.level, 'hits')) : 0), 0) * 0.5
  if (moves && has(hero, 'heavy') && !hero.stepped) value -= 0.5 * (hero.block ?? 0)
  if (n('reach') > 0) value += stranded ? 3 : 0.2
  if (has(hero, 'support')) value += 0.5 * BEACON_BLOCK * n('retreat')
  value += 0.8 * n('armor') + 0.8 * Math.min(n('heal'), hero.stats.hp - hero.hp)
  value += 1.5 * n('energy') + 1 * n('draw')
  if (k.type === 'power') value += battle.round <= 2 ? 4 : 2
  if (n('might') > 0) value += 2 * n('might')
  value += (has(hero, 'sniper') ? 0.7 : 0.4) * n('aim')
  // A Retreat pays by the intents it dodges.
  if (n('retreat') > 0 && coming > 0 && hero.rooted === 0) {
    if (to) value += (keen ? 1 : 0.8) * (coming - Math.max(0, threatAt(battle, hero, to) - (hero.block ?? 0)))
  }
  // A move pays when it brings an attack in hand into reach.
  if (moves && !deals(card.id)) {
    value += stranded && n('retreat') === 0 ? 3 : 0.3
  }
  return value
}

/** Plays the open card worth the most for its Energy, ending the turn when none is worth playing. */
export function bestPlay(battle: Battle, keen: boolean): Action {
  let best: Play | null = null
  let top = keen ? 0.4 : 0.2
  const open = plays(battle)
  // An attack in hand with no target: a move that brings one in reach pays.
  const stranded = battle.pile.hand.some((c, i) => deals(c.id) && !open.some((o) => o.index === i))
  for (const option of open) {
    const card = battle.pile.hand[option.index]
    // A card that moves the hero hits from the tile it takes it to.
    const target = battle.units.find((u) => u.id === (option.target ?? (option.to ? targetsOf(battle, card, option.to)[0]?.id : undefined)))
    const score = worth(battle, card, target, option.to, keen, stranded) / (costOf(card) + 0.5)
    if (score > top) {
      top = score
      best = option
    }
  }
  return best ? { type: 'play', ...best } : { type: 'endTurn' }
}
