// The hero's turn: Energy, drawing, playing a card and what it does, ending the turn; and each alien's intent.
import { BASE_STATS, CHRONO_EVERY, GRID, isSoldier, PSI_RANGE, SPIT_DAMAGE, BURST_DAMAGE, MIGHT_MAX, type Battle, type Tile, type Unit } from './battle'
import { aimed, amount, CARDS, costOf, deals, exhausts, movesHero, type Card } from './cards'
import { BEACON_BLOCK, DEADEYE_MARK, POWERHOUSE_ARMOR, TURRET_MAX } from './classes'
import { PROP_BULK } from './terrain'
import { fx } from './sources'
import type { GameEvent } from './combat-event'
import { blocked, distance, onGrid, walks } from './grid'
import { charges, FIRE_TURNS, has, onTile, shootable } from './fighters'
import { shoot } from './attack'
import { FOES, pickFoes } from './foes'
import { knockback } from './knockback'
import { bestPath, fightPath, moveOf, paths, walk } from './pathing'
import { POUNCE_REACH } from './aliens'
import { canShoot, lineOfSight, odds } from './sight'
import { chillUnit, kindle, markUnit, ride } from './stacks'
import { moved, wound } from './wound'
import { sight } from './sides'
import { cloakOn, feed } from './abilities'
import { blowDamage, primedTiles, primeTarget, struck } from './windups'
import { randomInt } from './rng'

/** Energy the hero gains each turn, and the cards it draws. */
export const ENERGY = 3
export const DRAW = 5
/** The most cards a hand holds. */
export const HAND_MAX = 10
/** The most Aim the hero holds. */
export const AIM_MAX = 12

/**
 * What an alien will do on its turn, as the board stands: attack `target` for `damage`, from `from` once it charges there,
 * or a wound-up blow on `tiles` and whoever stands there; wind a blow up on `target`; use a power, move, or nothing while stunned.
 */
export interface Intent {
  id: number
  kind: 'attack' | 'prime' | 'ability' | 'move' | 'stunned'
  target?: number
  damage?: number
  from?: Tile
  tiles?: Tile[]
}

export const heroOf = (battle: Battle) => battle.units.find(isSoldier)

/** Shuffles `deck` into the battle's draw pile. */
export function deal(battle: Battle, deck: Card[]): void {
  battle.pile = { draw: shuffled(battle, deck.map((c) => ({ ...c }))), hand: [], discard: [], exhaust: [] }
}

function shuffled<T>(battle: Battle, items: T[]): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(battle, i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** Draws `n` cards, shuffling the discard pile in when the draw pile runs out. */
export function draw(battle: Battle, n: number): void {
  const pile = battle.pile
  for (let i = 0; i < n && pile.hand.length < HAND_MAX; i++) {
    if (pile.draw.length === 0) {
      pile.draw = shuffled(battle, pile.discard)
      pile.discard = []
    }
    const card = pile.draw.shift()
    if (!card) return
    pile.hand.push(card)
  }
}

/** Tiles beyond the hero's weapon range within which a revealed alien keeps the hero's turn its player's. */
export const QUIET_GAP = 3

/** Whether the hero's turn would pass with nothing to answer: no alien means to strike or panic a human, none revealed stands within the hero's range and QUIET_GAP, and the player has not stopped the advance. */
export function quiet(battle: Battle): boolean {
  const hero = heroOf(battle)
  if (!hero || battle.halted) return false
  const humans = new Set(battle.units.filter((u) => u.side === 'human').map((u) => u.id))
  if (intents(battle).some((i) => i.target !== undefined && humans.has(i.target))) return false
  return !battle.units.some((u) => u.side === 'alien' && u.revealed && u.hp > 0 && distance(u, hero) <= hero.stats.range + QUIET_GAP)
}

/** A quiet turn passes: the hero's Block falls to 0; it gains no Energy and draws nothing, and the deck stays as it was. */
export function advance(battle: Battle): void {
  const hero = heroOf(battle)
  if (hero) Object.assign(hero, { block: 0, stepped: false })
  battle.advancing = true
  battle.energy = 0
  battle.stage = 'enemy'
  battle.turn = 'alien'
  battle.shooter = 0
  battle.intents = []
  battle.ending = true
}

/** The hero's turn begins: Block falls to 0, it gains its Energy and draws. A stunned hero gains none. */
export function beginTurn(battle: Battle): void {
  battle.advancing = false
  battle.halted = false
  const hero = heroOf(battle)
  battle.energy = ENERGY
  battle.riders = { burn: 0, chill: 0, mark: 0 }
  battle.opened = false
  if (hero) {
    hero.block = 0
    hero.stepped = false
    if (hero.panicked || hero.frozen) {
      battle.energy = 0
      hero.panicked = false
      hero.frozen = false
    }
  }
  // Chrono Coil: every CHRONO_EVERY rounds, 1 Energy more.
  if (hero && has(hero, 'chrono') && battle.round % CHRONO_EVERY === 0) battle.energy++
  draw(battle, DRAW + (hero && has(hero, 'satchel') ? 1 : 0))
  battle.stage = 'play'
  battle.intents = intents(battle)
}

/** Ends the hero's turn: the hand is discarded, but cards with Retain. */
export function endTurn(battle: Battle): void {
  const pile = battle.pile
  pile.discard.push(...pile.hand.filter((c) => !CARDS[c.id].retain))
  pile.hand = pile.hand.filter((c) => CARDS[c.id].retain)
  battle.stage = 'enemy'
  battle.turn = 'alien'
  battle.shooter = 0
  battle.intents = []
  battle.ending = true
  // Aim unspent is lost, but a Deadeye's.
  const hero = heroOf(battle)
  if (hero && !has(hero, 'sniper')) hero.aim = 0
}

/** The reach of a card's hits: its own, else the hero's weapon's. */
const reachOf = (card: Card, hero: Unit) => (CARDS[card.id].range ?? hero.stats.range) + (deals(card.id) ? hero.reach : 0)

/** The paths a card's Move or Jump may take the hero before it hits, the empty one first; just that while it is rooted. */
function legsOf(battle: Battle, hero: Unit, card: Card): Tile[][] {
  const n = (of: 'move' | 'jump') => (hero.rooted > 0 ? 0 : amount(card.id, card.level, of))
  return n('move') > 0 ? paths(battle, hero, n('move')) : n('jump') > 0 ? leaps(battle, hero, n('jump')) : [[]]
}

/** A Jump of up to `n`: one stride to each free tile within `n`, whatever stands or rises between. */
export function leaps(battle: Battle, hero: Tile, n: number): Tile[][] {
  const out: Tile[][] = [[]]
  for (let y = hero.y - n; y <= hero.y + n; y++)
    for (let x = hero.x - n; x <= hero.x + n; x++) if ((x !== hero.x || y !== hero.y) && !blocked(battle, x, y) && battle.ground[y * GRID + x] !== 'void') out.push([{ x, y }])
  return out
}

/** The aliens a card may be played at: of those revealed and in reach from `from`, else from where the hero stands or can step to, the one its condition picks, or each if the player picks. */
export function targetsOf(battle: Battle, card: Card, from?: Tile): Unit[] {
  const hero = heroOf(battle)
  if (!hero || !aimed(card.id)) return []
  const aliens = battle.units.filter((u) => u.side === 'alien' && u.revealed && u.hp > 0 && !u.cloaked)
  const aim = { ...hero, stats: { ...hero.stats, range: reachOf(card, hero) } }
  const ends: Tile[] = from ? [from] : legsOf(battle, hero, card).map((p) => p.at(-1) ?? hero)
  const valid = aliens.filter((a) => ends.some((end) => shootable(battle, aim, end, a)))
  const at = from ?? hero
  const caught = (a: Unit) => {
    const tiles = hitTiles(at, card, a)
    return aliens.filter((u) => u !== a && onTile(tiles, u)).length
  }
  return pickFoes(CARDS[card.id].foe!, valid, at, caught)
}

/**
 * The paths a card that moves the hero may take, one to each tile the player may choose, the hero's own first: up to
 * its Move or Jump, to where an attack has a target; or up to its Retreat, no nearer the aliens in the fight. None while rooted.
 */
export function routesOf(battle: Battle, card: Card): Tile[][] {
  const hero = heroOf(battle)
  if (!hero || !movesHero(card.id) || hero.rooted > 0) return []
  const retreat = amount(card.id, card.level, 'retreat')
  const all = retreat > 0 ? paths(battle, hero, retreat) : legsOf(battle, hero, card)
  const end = (path: Tile[]) => path.at(-1) ?? hero
  if (retreat === 0) return aimed(card.id) ? all.filter((p) => targetsOf(battle, card, end(p)).length > 0) : all
  const aliens = battle.units.filter((u) => u.side === 'alien' && u.engaged && u.hp > 0)
  const gap = (t: Tile) => Math.min(Infinity, ...aliens.map((a) => distance(a, t)))
  return all.filter((p) => gap(end(p)) >= gap(hero))
}

/** The tiles a card that moves the hero may take it to: see routesOf. */
export function destinations(battle: Battle, card: Card): Tile[] {
  const hero = heroOf(battle)
  return hero ? routesOf(battle, card).map((p) => ({ ...(p.at(-1) ?? { x: hero.x, y: hero.y }) })) : []
}

/** Why the card at `index` of the hand cannot be played at `target`, moving the hero to `to`, or null if it can. */
export function whyNot(battle: Battle, index: number, target: number | null, to?: Tile | null): string | null {
  const card = battle.pile.hand[index]
  if (!card) return 'No such card.'
  if (costOf(card) > battle.energy) return 'Not enough [Energy].'
  if (aimed(card.id)) {
    const targets = targetsOf(battle, card)
    const { only, tag } = FOES[CARDS[card.id].foe!]
    if (targets.length === 0) return `No ${only ? `[${tag}] alien` : 'target'} in range ${reachOf(card, heroOf(battle)!)}.`
    if (target === null && CARDS[card.id].foe === 'any') return 'Choose a target.'
    if (target !== null && !targets.some((t) => t.id === target)) return 'Not its target.'
  }
  if (!movesHero(card.id)) return null
  const ends = destinations(battle, card)
  if (!to) return ends.length > 0 ? 'Choose a tile.' : null
  return onTile(ends, to) ? null : 'Not a tile it reaches.'
}

/** The slots of the hand, from 1, of the playable cards that would hit alien `id`. */
export const slotsAt = (battle: Battle, id: number): number[] =>
  battle.pile.hand.flatMap((card, i) => (costOf(card) <= battle.energy && targetsOf(battle, card).some((t) => t.id === id) ? [i + 1] : []))

/** Plays the card queued: pays for it, then does what it says, in its text's order. */
export function resolve(battle: Battle): GameEvent[] {
  const queued = battle.queued!
  battle.queued = null
  const hero = heroOf(battle)
  const pile = battle.pile
  const [card] = pile.hand.splice(queued.index, 1)
  battle.energy -= costOf(card)
  if (exhausts(card) || CARDS[card.id].type === 'power') pile.exhaust.push(card)
  else pile.discard.push(card)
  const events: GameEvent[] = []
  if (!hero) return events
  const kind = CARDS[card.id]
  const n = (of: Parameters<typeof amount>[2]) => amount(card.id, card.level, of)
  const src = { kind: 'card' as const, id: card.id }
  if (queued.to) {
    const legs = legsOf(battle, hero, card)
    if (legs.length > 1) go(battle, hero, bestPath(legs, hero, (end, n) => [distance(end, queued.to!), n]), events)
  }
  // A card that moved the hero hits from where it stands.
  const target = battle.units.find((u) => u.id === (queued.target ?? targetsOf(battle, card, hero)[0]?.id))
  const tiles = target ? hitTiles(hero, card, target) : []
  const caught = target ? [target, ...battle.units.filter((u) => u.side === 'alien' && u !== target && u.revealed && tiles.some((t) => t.x === u.x && t.y === u.y))] : []
  battle.actor = hero.id
  battle.riders = { burn: 0, chill: 0, mark: 0 }
  if (kind.from === 'block') hero.block = (hero.block ?? 0) + n('block')
  if (target && kind.perChill) chillUnit(battle, target, n('chill'), events)
  if (target && deals(card.id)) {
    const range = reachOf(card, hero)
    const { hits, damage } = volley(hero, Math.max(1, n('hits')), cardDamage(hero, card, target))
    const burnt = n('perBurn') > 0 ? target.burn : 0
    if (burnt > 0) target.burn = 0
    const first = hero.aim + (target.mark > 0 ? n('marked') : 0) + n('perBurn') * burnt
    hero.aim = 0
    hero.reach = 0
    for (let hit = 0; hit < hits && target.hp > 0 && hero.hp > 0; hit++) events.push(...strike(battle, hero, target, damage + (hit === 0 ? first : 0), range, hit))
    for (const other of caught.slice(1).filter((u) => u.hp > 0)) {
      const dealt = hits * (damage + strength(hero) + odds(battle, hero, other))
      events.push({ type: 'hurt', id: other.id, amount: dealt, cause: 'impact' })
      wound(battle, other, dealt, events)
      if (has(hero, 'pyro')) ride(battle, other, 'burn', hits, events)
    }
  }
  if (kind.turret || (has(hero, 'engineer') && deals(card.id) && tiles.length > 0)) placeTurrets(battle, [target!, ...tiles])
  if (n('turrets') > 0) placeTurrets(battle, battle.units.filter((u) => u.side === 'alien' && u.revealed && u.hp > 0).sort((a, b) => distance(a, hero) - distance(b, hero)).slice(0, n('turrets')))
  if (kind.fire && target) for (const t of [target, ...tiles]) if (!onTile(battle.fire, t)) battle.fire.push({ x: t.x, y: t.y, turns: FIRE_TURNS })
  for (const foe of caught.filter((u) => u.hp > 0)) {
    if (n('burn') > 0) kindle(battle, foe, n('burn'), events)
    if (n('chill') > 0 && !kind.perChill) chillUnit(battle, foe, n('chill'), events)
    if (n('mark') > 0 && foe.numb === 0 && !foe.resists.includes('mark')) markUnit(foe, n('mark'))
    if (kind.stun && !foe.boss) {
      foe.panicked = true
      events.push({ type: 'effect', src, id: foe.id, effect: 'stun', amount: 0 })
    }
  }
  if (target && target.hp > 0 && n('knock') > 0) knockback(battle, hero, target, events, 1, n('knock'))
  if (target && target.hp > 0 && n('pull') > 0) knockback(battle, hero, target, events, -1, n('pull'), 0, 'tether')
  if (target && kind.iceWall) iceWall(battle, hero, target, events)
  const marked = battle.units.find((u) => u.id === battle.marking)
  if (marked) markUnit(marked, DEADEYE_MARK)
  battle.marking = null
  battle.actor = null
  if (n('retreat') > 0 && hero.rooted === 0 && queued.to) retreat(battle, hero, toward(battle, hero, n('retreat'), queued.to), events)
  if (kind.from !== 'block') hero.block = (hero.block ?? 0) + n('block')
  hero.reach += n('reach')
  hero.armor += n('armor')
  if (n('heal') > 0) {
    const healed = Math.min(n('heal'), hero.stats.hp - hero.hp)
    hero.hp += healed
    events.push({ type: 'heal', src, id: hero.id, target: hero.id, amount: healed })
  }
  if (kind.cloak) events.push(cloakOn(hero))
  battle.energy += n('energy')
  draw(battle, n('draw'))
  hero.might = Math.min(MIGHT_MAX, hero.might + n('might'))
  hero.aim = Math.min(AIM_MAX, hero.aim + n('aim'))
  if (kind.lends && !hero.effects.includes(kind.lends)) hero.effects.push(kind.lends)
  events.push(...feed(battle, hero, events))
  battle.intents = intents(battle)
  return events
}

/** Damage a hero's hits do more for its stats beyond the base: from its class, gear and level. */
const strength = (hero: Unit) => hero.stats.damage - BASE_STATS.damage

/** Damage each hit of `card` does `target` before the hero's stats: the card's own, or its Block or Armor; more per Mark on it, and once a card has moved the hero. */
export function cardDamage(hero: Unit, card: Card, target: Unit): number {
  const k = CARDS[card.id]
  const n = (of: Parameters<typeof amount>[2]) => amount(card.id, card.level, of)
  const own = k.from ? (k.from === 'block' ? (hero.block ?? 0) : Math.min(hero.armor, POWERHOUSE_ARMOR)) * (k.times ?? 1) : n('damage')
  return own + n('perMark') * target.mark + n('perChill') * target.chill + (hero.stepped ? n('onTheMove') : 0)
}

/** The tiles beside the target a card's damage reaches: within its area, or along its line away from the hero. */
export function hitTiles(hero: Tile, card: Card, target: Tile): Tile[] {
  const k = CARDS[card.id]
  if (k.line) {
    const step = { x: Math.sign(target.x - hero.x), y: Math.sign(target.y - hero.y) }
    return Array.from({ length: k.line - 1 }, (_, i) => ({ x: target.x + step.x * (i + 1), y: target.y + step.y * (i + 1) })).filter((t) => onGrid(t.x, t.y))
  }
  const out: Tile[] = []
  for (let dy = -(k.area ?? 0); dy <= (k.area ?? 0); dy++)
    for (let dx = -(k.area ?? 0); dx <= (k.area ?? 0); dx++) if ((dx || dy) && onGrid(target.x + dx, target.y + dy)) out.push({ x: target.x + dx, y: target.y + dy })
  return out
}

/** Places Turrets on `tiles`, the oldest going past TURRET_MAX. */
function placeTurrets(battle: Battle, tiles: Tile[]): void {
  // Tiles an alien stands on are placed last, so the cap drops the empty first.
  const occupied = (t: Tile) => (battle.units.some((u) => u.side === 'alien' && u.x === t.x && u.y === t.y) ? 1 : 0)
  for (const t of [...tiles].sort((a, b) => occupied(a) - occupied(b))) if (!onTile(battle.turrets, t)) battle.turrets.push({ x: t.x, y: t.y })
  battle.turrets = battle.turrets.slice(-TURRET_MAX)
}

/** Raises an ice wall on the free tile behind `target`, away from the hero: water frozen solid, which bars the way. */
function iceWall(battle: Battle, hero: Unit, target: Unit, events: GameEvent[]): void {
  const at = { x: target.x + Math.sign(target.x - hero.x), y: target.y + Math.sign(target.y - hero.y) }
  if (!onGrid(at.x, at.y) || blocked(battle, at.x, at.y) || battle.ground[at.y * GRID + at.x] === 'void') return
  battle.props[at.y * GRID + at.x] = 'water'
  battle.bulk[at.y * GRID + at.x] = PROP_BULK.water
  battle.ground[at.y * GRID + at.x] = 'ice'
  walks.delete(battle)
  events.push(fx(target.id, 'iceWall', 0))
}



/** A card's hits as the hero lands them: Twinned gear and Hair Trigger each add a hit to one of 2 or more; Split Rounds doubles the hits at half damage. */
function volley(hero: Unit, hits: number, damage: number): { hits: number; damage: number } {
  const more = hits >= 2 ? (['twinned', 'hairTrigger'] as const).filter((e) => has(hero, e)).length : 0
  return has(hero, 'split') ? { hits: 2 * (hits + more), damage: Math.max(1, Math.floor(damage / 2)) } : { hits: hits + more, damage }
}

/** One hit of a card on `target`, `nth` of its hits, which every gear, relic and Power effect on the hero shapes. */
function strike(battle: Battle, hero: Unit, target: Unit, damage: number, range: number, nth: number): GameEvent[] {
  hero.dealing = damage + strength(hero)
  const events = shoot(battle, hero, undefined, target, { range, nth })
  delete hero.dealing
  return events
}

/** The path of up to `steps` tiles to `to`, or as near it as the hero gets. */
const toward = (battle: Battle, hero: Unit, steps: number, to: Tile) => bestPath(paths(battle, hero, steps), hero, (end, n) => [distance(end, to), n])

/** A Retreat along `path`; a Beacon gains Block per tile. */
function retreat(battle: Battle, hero: Unit, path: Tile[], events: GameEvent[]): void {
  go(battle, hero, path, events)
  if (has(hero, 'support')) hero.block = (hero.block ?? 0) + BEACON_BLOCK * path.length
}

/** Calls `then` with the hero standing on `tile` for a moment. */
function standingOn<T>(hero: Unit, tile: Tile, then: () => T): T {
  const from = { x: hero.x, y: hero.y }
  Object.assign(hero, { x: tile.x, y: tile.y })
  const out = then()
  Object.assign(hero, from)
  return out
}

/** Damage `intents` deal `hero`, before its Block. */
export const incoming = (intents: Intent[], hero: Unit) => intents.reduce((sum, i) => sum + (i.target === hero.id && i.kind === 'attack' ? (i.damage ?? 0) : 0), 0)

/** Damage the aliens' intents would deal the hero standing on `tile`, before its Block; a power aimed at it counts as PANIC_THREAT. */
export function threatAt(battle: Battle, hero: Unit, tile: Tile): number {
  return standingOn(hero, tile, () => {
    const all = intents(battle)
    return incoming(all, hero) + PANIC_THREAT * all.filter((i) => i.target === hero.id && i.kind === 'ability').length
  })
}
export const PANIC_THREAT = 3

function go(battle: Battle, hero: Unit, path: Tile[], events: GameEvent[]): void {
  if (path.length === 0) return
  walk(battle, hero, path, events)
  hero.stepped = true
  moved(battle, hero, events)
  events.push(...sight(battle))
}

/** The way a charging alien runs before it strikes on the enemy's turn: none while it has a target in reach, else its move toward one. */
export function chargePath(battle: Battle, alien: Unit): Tile[] {
  if (!charges(alien) || alien.primed || alien.surprised > 0 || alien.panicked || alien.frozen) return []
  const humans = battle.units.filter((u) => u.side === 'human' && !u.cloaked)
  return humans.some((u) => canShoot(battle, alien, u, Math.max(1, alien.stats.range))) ? [] : fightPath(battle, alien)
}

/** Whether a human stands where `alien`'s charge might reach: no further than its stride, or a leaper's pounce, and 1. */
function within(battle: Battle, alien: Unit): boolean {
  const reach = Math.max(moveOf(alien) * (1 + alien.stats.span), alien.kind === 'leaper' && !alien.spent.includes('pounce') ? POUNCE_REACH : 0) + 1
  return battle.units.some((u) => u.side === 'human' && distance(u, alien) <= reach)
}

/** What each alien in the fight will do on its turn, as the board stands now: those that charge run first, lowest id first, as they will; one too far to reach a human only moves. */
export function intents(battle: Battle): Intent[] {
  const back: [Unit, Tile][] = []
  const out: Intent[] = []
  for (const u of battle.units.filter((u) => u.side === 'alien' && u.engaged && u.hp > 0)) {
    const end = (within(battle, u) ? chargePath(battle, u) : []).at(-1)
    if (end) {
      back.push([u, { x: u.x, y: u.y }])
      Object.assign(u, end)
    }
    if (!u.revealed) continue
    const intent = intentOf(battle, u)
    out.push(end && (intent.kind === 'attack' || intent.kind === 'prime') ? { ...intent, from: { ...end } } : intent)
  }
  for (const [u, at] of back) Object.assign(u, at)
  return out
}

function intentOf(battle: Battle, alien: Unit): Intent {
  const id = alien.id
  if (alien.surprised > 0 || alien.panicked || alien.frozen) return { id, kind: 'stunned' }
  const humans = battle.units.filter((u) => u.side === 'human' && !u.cloaked)
  const hero = heroOf(battle)
  if (alien.kind === 'psion' && alien.cooldown <= 0 && hero && !hero.cloaked && distance(alien, hero) <= PSI_RANGE && lineOfSight(battle, alien, hero)) return { id, kind: 'ability', target: hero.id }
  if (alien.kind === 'burster') {
    const near = humans.find((u) => distance(alien, u) <= 1)
    return near ? { id, kind: 'attack', target: near.id, damage: BURST_DAMAGE } : { id, kind: 'move' }
  }
  if (alien.kind === 'incubator') return { id, kind: 'ability' }
  if (alien.primed) {
    const hit = struck(battle, alien)
    const target = hit.find(isSoldier) ?? hit[0]
    return { id, kind: 'attack', damage: blowDamage(battle, alien, target), tiles: primedTiles(battle, alien), ...(target && { target: target.id }) }
  }
  if (alien.kind === 'crusher' || alien.kind === 'lancer') {
    const target = primeTarget(battle, alien)
    return target ? { id, kind: 'prime', target: target.id } : { id, kind: 'move' }
  }
  if (alien.kind === 'caller') return { id, kind: 'ability' }
  const inReach = humans.filter((u) => canShoot(battle, alien, u, alien.stats.range))
  // An alien shoots the hero when it can, a civilian only with no shot at the hero.
  const target = inReach.find(isSoldier) ?? inReach[0]
  if (!target) return { id, kind: 'move' }
  if (alien.kind === 'spitter') return { id, kind: 'attack', target: target.id, damage: SPIT_DAMAGE }
  const damage = Math.max(1, alien.stats.damage + alien.might + odds(battle, alien, target) - (alien.chill > 0 ? 1 : 0) - (alien.suppressed > 0 ? 1 : 0))
  return { id, kind: 'attack', target: target.id, damage }
}
