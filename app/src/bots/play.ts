// Playing a battle's cards: each bot's choice of the next card and target, or ending the turn.
import type { Action } from '../core/apply'
import { CHILL_SLIDE, type Battle, type Tile, type Unit } from '../core/battle'
import { aimed, amount, CARDS, costOf, deals, movesHero, type Card } from '../core/cards'
import { AIM_MAX, cardDamage, destinations, heroOf, hitTiles, intents, PANIC_THREAT, routesOf, targetsOf, threatAt } from '../core/turn'
import { playedOn } from '../core/preview'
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

/** Plays the open card worth the most for its Energy, ending the turn when none is worth playing; a `keen` player plans instead. */
export function bestPlay(battle: Battle, keen: boolean): Action {
  if (keen) return planned(battle)
  let best: Play | null = null
  let top = 0.2
  const open = plays(battle)
  const stranded = strandedIn(battle, open)
  for (const option of open) {
    const score = worth(battle, battle.pile.hand[option.index], targetOf(battle, option), option.to, false, stranded) / (costOf(battle.pile.hand[option.index]) + 0.5)
    if (score > top) {
      top = score
      best = option
    }
  }
  return best ? { type: 'play', ...best } : { type: 'endTurn' }
}

/** Whether an attack in hand has no target, so a move that brings one in reach pays. */
const strandedIn = (battle: Battle, open: Play[]) => battle.pile.hand.some((c, i) => deals(c.id) && !open.some((o) => o.index === i))

/** The alien a play hits: its target, or for a card that moves the hero, the one it hits from the tile it takes it to. */
const targetOf = (battle: Battle, option: Play) => {
  const card = battle.pile.hand[option.index]
  return battle.units.find((u) => u.id === (option.target ?? (option.to ? targetsOf(battle, card, option.to)[0]?.id : undefined)))
}

/**
 * Every play open now; a card that moves the hero, to each of the TILES tiles it reaches that look best before trying:
 * off acid and fire, least struck, giving the hand's attacks the most targets, from behind a Marked alien for a Phantom,
 * and high.
 */
function everyPlay(battle: Battle): Play[] {
  const hero = heroOf(battle)!
  const attacks = battle.pile.hand.filter((c) => deals(c.id) && aimed(c.id))
  const marked = has(hero, 'phantom') ? battle.units.filter((u) => u.side === 'alien' && u.revealed && u.mark > 0 && !u.cloaked) : []
  const looks = (end: Tile) =>
    -5 * (onTile(battle.acid, end) || onTile(battle.fire, end) ? 1 : 0) -
    threatAt(battle, hero, end) +
    2 * attacks.filter((c) => targetsOf(battle, c, end).length > 0).length +
    2 * marked.filter((a) => behind(end, a) && distance(end, a) <= hero.stats.range).length +
    0.5 * Math.max(0, ...battle.units.filter((u) => u.side === 'alien' && u.revealed).map((a) => above(battle, end, a)))
  return plays(battle).flatMap((p) => {
    if (!p.to) return [p]
    const ends = destinations(battle, battle.pile.hand[p.index]).map((to) => ({ to, at: looks(to) }))
    const best = ends.sort((a, b) => b.at - a.at).slice(0, TILES).map((e) => e.to)
    return [...(onTile(best, p.to) ? [] : [p]), ...best.map((to) => ({ ...p, to }))]
  })
}
const TILES = 5

/**
 * What a play would do, tried on copies of the battle: each hit missing, and, if any may land, each landing; how likely
 * a hit is, taken as the mean of the chances asked, crits and other long shots aside; and the copy more likely.
 */
function tried(battle: Battle, option: Play): { after: Battle; score: (of: (after: Battle) => number) => number } {
  const chances: number[] = []
  const miss = playedOn(battle, option.index, option.target, option.to ?? null, (chance) => {
    if (chance >= LONG_SHOT && chance < 1) chances.push(chance)
    return chance >= 1
  })
  if (chances.length === 0) return { after: miss, score: (of) => of(miss) }
  const hit = playedOn(battle, option.index, option.target, option.to ?? null, (chance) => chance >= LONG_SHOT)
  const p = chances.reduce((a, b) => a + b, 0) / chances.length
  return { after: p >= 0.5 ? hit : miss, score: (of) => p * of(hit) + (1 - p) * of(miss) }
}
/** Chances under which a roll is taken never to come about. */
const LONG_SHOT = 0.2

/**
 * The play that leaves the board best, each tried on copies of the battle: what it did, what the aliens then mean to
 * deal, and what the hand left can still do from there. While an attack in hand has no target, the best few are tried
 * a play deeper, so a move that brings it in reach is seen through. Ends the turn when no play beats standing as things are.
 */
function planned(battle: Battle): Action {
  const now = standing(battle, battle)
  const scored = everyPlay(battle).map((option) => {
    const { after, score } = tried(battle, option)
    return { option, after, score: score((b) => standing(battle, b) + LATER * later(b)) + power(battle, option) }
  })
  if (strandedIn(battle, plays(battle))) {
    for (const s of [...scored].sort((a, b) => b.score - a.score).slice(0, DEEPER)) {
      if (s.after.phase !== 'battle' || !heroOf(s.after)) continue
      for (const next of everyPlay(s.after)) {
        const then = tried(s.after, next).score((b) => standing(battle, b) + LATER * later(b))
        s.score = Math.max(s.score, then + power(battle, s.option) + power(s.after, next))
      }
    }
  }
  const best = scored.reduce<(typeof scored)[number] | null>((b, s) => (s.score > (b?.score ?? now + PLAN_MARGIN) ? s : b), null)
  return best ? { type: 'play', ...best.option } : { type: 'endTurn' }
}
/** First plays tried a play deeper. */
const DEEPER = 4
/** What a Power is worth besides what it does at once: more while the battle is young. */
const power = (battle: Battle, option: Play) => (CARDS[battle.pile.hand[option.index].id].type === 'power' ? (battle.round <= 2 ? 4 : 2) : 0)
const PLAN_MARGIN = 0.1
/** What the hand left is worth against what a play did now: less, for it may not come about. */
const LATER = 0.7

/** What a battle stands at, against how `before` stood: damage dealt and aliens killed, civilians got out, the hero's health, buffs and draw, less what the aliens mean to deal it and the civilians */
function standing(before: Battle, after: Battle): number {
  const hero = heroOf(after)
  if (after.phase === 'over') return after.winner === 'human' ? WON : -WON
  if (!hero) return -WON
  const was = heroOf(before)!
  let value = 0
  for (const u of before.units) {
    if (u.side !== 'alien' || !u.revealed) continue
    const a = after.units.find((x) => x.id === u.id)
    if (!a || a.hp <= 0) {
      value += 0.5 * (u.hp + u.armor) + KILL
      continue
    }
    value += 0.5 * (u.hp + u.armor - a.hp - a.armor)
    value += 0.4 * Math.max(0, a.burn - u.burn + a.chill - u.chill + a.mark - u.mark)
    if (a.frozen && !u.frozen) value += 1
  }
  const meant = intents(after)
  const coming = meant.reduce((sum, i) => sum + (i.kind === 'attack' && i.target === hero.id ? (i.damage ?? 0) : 0), 0)
  const panic = meant.filter((i) => i.kind === 'ability' && i.target === hero.id).length
  const civilians = meant.reduce((sum, i) => sum + (i.kind === 'attack' && i.target !== undefined && i.target !== hero.id ? (i.damage ?? 0) : 0), 0)
  const block = hero.block ?? 0
  value -= Math.max(0, coming - block) + PANIC_THREAT * panic + civilians
  // A rescue pays for each civilian got out and for nearing the rest.
  const crowd = after.units.filter((u) => u.civilian)
  value += SAVE * (after.saved - before.saved) - (crowd.length > 0 ? 0.5 * Math.min(...crowd.map((c) => distance(c, hero))) : 0)
  value += 0.1 * Math.min(block, 20) + (has(hero, 'heavy') && !hero.stepped ? 0.4 * block : 0)
  value -= 0.8 * (was.hp - hero.hp)
  value += 0.8 * (hero.armor - was.armor) + 2 * (hero.might - was.might) + AIM_HELD * (Math.min(hero.aim, AIM_MAX) - Math.min(was.aim, AIM_MAX))
  value += TURRET_DAMAGE * (after.turrets.length - before.turrets.length) + (after === before ? 0 : after.pile.hand.length - before.pile.hand.length + 1)
  // Standing where acid or fire burns.
  if (onTile(after.acid, hero) || onTile(after.fire, hero)) value -= 2
  return value
}
const KILL = 2
const SAVE = 6
/** What a point of Aim held is worth: less than the damage it turns into once spent. */
const AIM_HELD = 0.3
const WON = 1000

/** What the hand left is worth: the cards worth most for their Energy, while it lasts; a card that moves the hero, as if it hit what it may reach. */
function later(battle: Battle): number {
  if (battle.phase !== 'battle' || !heroOf(battle)) return 0
  const hand = battle.pile.hand
  const open = hand.flatMap((card, index): Play[] => {
    if (costOf(card) > battle.energy) return []
    if (!aimed(card.id)) return [{ index, target: null }]
    return targetsOf(battle, card).map((t) => ({ index, target: t.id as number | null }))
  })
  const stranded = strandedIn(battle, open)
  const best = new Map<number, number>()
  for (const option of open) {
    const value = worth(battle, hand[option.index], targetOf(battle, option), null, true, stranded)
    best.set(option.index, Math.max(best.get(option.index) ?? 0, value))
  }
  const rate = ([index, value]: [number, number]) => value / (costOf(hand[index]) + 0.5)
  let energy = battle.energy
  let sum = 0
  for (const [index, value] of [...best].sort((a, b) => rate(b) - rate(a))) {
    if (costOf(hand[index]) > energy) continue
    energy -= costOf(hand[index])
    sum += value
  }
  return sum
}
