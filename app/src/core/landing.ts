// The hero's arrival: the one point the encounter chooses, the plain landing there, and what relics set off.
import { chillUnit } from './stacks'
import { GRID, isSoldier, type Battle, type Effect, type Tile, type Unit } from './battle'
import { CHALLENGES } from './challenges'
import type { GameEvent } from './combat-event'
import { engageNearest, has, nearest } from './fighters'
import { blocked, distance, edgeDepths, freeTilesNear, NEIGHBORS, onGrid, openNear, walkingDistances, walks } from './grid'
import { soldierUnit } from './spawn'
import { PROP_BULK } from './terrain'
import { TUNING } from './tuning'
import { wound } from './wound'

/** How near the landing Breaching Charges reach aliens, the damage they add, and how near the aliens stand that Surprise Drop catches. */
export const CHARGE_REACH = 8
export const CHARGE_BLAST = 3
export const ENCORE_REACH = 5

/** How far within the map's edge a landing lies. */
export const ENTRY_MARGIN = 4

/** Tiles beyond an alien's reach, its move and range, a landing keeps: a round or two to take position before contact. */
export const LANDING_GAP = 2
/** How far from the way in a landing may lie. */
export const LANDING_SPREAD = 8

/** How far `tile` lies beyond the reach of the alien that reaches nearest it; negative within it. */
export function clearance(battle: Battle, tile: Tile): number {
  const aliens = battle.units.filter((u) => u.side === 'alien')
  return Math.min(Infinity, ...aliens.map((a) => distance(a, tile) - a.stats.move - Math.max(1, a.stats.range)))
}

/** Where the hero lands: of the open tiles within LANDING_SPREAD of the way in from which it can walk to the objective, the nearest the way in LANDING_GAP beyond every alien's reach; with none, the clearest. */
export function planEntry(battle: Battle): void {
  const toObjective = walkingDistances(battle, battle.objective)
  const depth = edgeDepths(battle)
  let best: { tile: Tile; key: [number, number] } | null = null
  for (let t = 0; t < GRID * GRID; t++) {
    const tile = { x: t % GRID, y: Math.floor(t / GRID) }
    if (blocked(battle, tile.x, tile.y) || toObjective[t] === Infinity || depth[t] <= ENTRY_MARGIN || battle.ground[t] === 'mire' || distance(tile, battle.approach) > LANDING_SPREAD) continue
    const key: [number, number] = [-Math.min(LANDING_GAP, clearance(battle, tile)), distance(tile, battle.approach)]
    if (!best || key[0] < best.key[0] || (key[0] === best.key[0] && key[1] < best.key[1])) best = { tile, key }
  }
  battle.entry = best?.tile ?? openNear(battle, battle.approach)
}

/** The hero lands, and the battle begins. What it sets off lands as the first beat; see opening. An ambush catches the hero with no landing to make. */
export function land(battle: Battle): void {
  const at = battle.entry!
  put(battle, at)
  if (battle.goal === 'ambush') return
  if (battle.challenge && CHALLENGES[battle.challenge].volley) for (const u of battle.units) if (u.side === 'alien') u.engaged = true
  const team = battle.units.filter(isSoldier)
  const held = (effect: Effect) => team.some((u) => has(u, effect))
  const closest = nearest(battle.units.filter((u) => u.side === 'alien'), at)
  if (held('encore') && closest) for (const alien of battle.units.filter((u) => u.side === 'alien' && distance(u, closest) <= ENCORE_REACH)) alien.surprised = Math.max(alien.surprised, 1)
  for (const alien of battle.units.filter((u) => u.side === 'alien' && distance(u, at) <= CHARGE_REACH)) {
    if (held('entryShred')) alien.armor = 0
    if (held('entryFrost')) chillUnit(battle, alien, 1, [])
  }
  if (held('entryWall')) for (const soldier of team) barricade(battle, soldier)
}

/** Puts the heroes down on the free tiles nearest `at`, the cluster nearest engaging. */
function put(battle: Battle, at: Tile): void {
  const tiles = freeTilesNear(battle, at, battle.reserve.length)
  battle.reserve.forEach((soldier, i) => battle.units.push(soldierUnit(battle, soldier, tiles[i])))
  battle.reserve = []
  battle.opening = true
  engageNearest(battle, [at])
}

/** Stands a barricade on the free tile beside `soldier` nearest the nearest alien, unless it would cut ground off. */
function barricade(battle: Battle, soldier: Unit): void {
  const toward = nearest(battle.units.filter((u) => u.side === 'alien'), soldier) ?? { x: GRID >> 1, y: GRID >> 1 }
  const tile = NEIGHBORS.map(([dx, dy]) => ({ x: soldier.x + dx, y: soldier.y + dy }))
    .filter((t) => onGrid(t.x, t.y) && !blocked(battle, t.x, t.y))
    .sort((a, b) => distance(a, toward) - distance(b, toward))[0]
  if (!tile) return
  const t = tile.y * GRID + tile.x
  const open = walkingDistances(battle, soldier).filter(Number.isFinite).length
  battle.props[t] = 'stack'
  battle.bulk[t] = PROP_BULK.stack
  walks.delete(battle)
  if (walkingDistances(battle, soldier).filter(Number.isFinite).length >= open - 1) return
  battle.props[t] = 'none'
  battle.bulk[t] = 0
  walks.delete(battle)
}

/** The battle's first beat: what the hero's charges do. */
export function opening(battle: Battle): GameEvent[] {
  battle.opening = false
  const events: GameEvent[] = []
  const soldiers = battle.units.filter(isSoldier)
  const held = (effect: Effect) => soldiers.some((s) => has(s, effect))
  const at = battle.entry
  if (at && (held('entryBlast') || held('entryShred') || held('entryFrost'))) {
    for (const alien of battle.units.filter((u) => u.side === 'alien' && u.hp > 0 && u.kind !== 'burrower' && distance(u, at) <= CHARGE_REACH)) {
      const amount = TUNING.impactDamage + (held('entryBlast') ? CHARGE_BLAST : 0)
      events.push({ type: 'hurt', id: alien.id, amount, cause: 'impact' })
      wound(battle, alien, amount, events)
    }
  }
  return events
}
