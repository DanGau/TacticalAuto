// Blows that land a turn late: a crusher's slam, a lancer's shot; where they fall, winding them up, landing them.
import { isSoldier, type Battle, type Tile, type Unit } from './battle'
import { WINDUP_DAMAGE } from './aliens'
import type { GameEvent } from './combat-event'
import { onGrid } from './grid'
import { canShoot, lineOfSight, odds } from './sight'
import { alienSrc } from './sources'
import { wound } from './wound'

/** Whether a kind winds its blow up a turn before it lands. */
export const windsUp = (unit: Unit) => unit.kind === 'crusher' || unit.kind === 'lancer'

/** The tiles `alien`'s wound-up blow falls on, from where it stands now: a lancer's line up to the first wall, a crusher's every adjacent tile. */
export function primedTiles(battle: Battle, alien: Unit): Tile[] {
  const tiles = (alien.primed ?? []).map((o) => ({ x: alien.x + o.x, y: alien.y + o.y })).filter((t) => onGrid(t.x, t.y))
  if (alien.kind !== 'lancer') return tiles
  const end = tiles.findIndex((t) => !lineOfSight(battle, alien, t))
  return end < 0 ? tiles : tiles.slice(0, end)
}

/** The humans `alien`'s wound-up blow lands on: the first on a lancer's line, each on a crusher's tiles. */
export function struck(battle: Battle, alien: Unit): Unit[] {
  const humans = battle.units.filter((u) => u.side === 'human' && u.hp > 0 && !u.cloaked)
  const on = primedTiles(battle, alien).flatMap((t) => humans.filter((u) => u.x === t.x && u.y === t.y))
  return alien.kind === 'lancer' ? on.slice(0, 1) : on
}

/** Damage a wound-up blow deals `target`, or anyone on level ground if none: WINDUP_DAMAGE times a hit's. */
export function blowDamage(battle: Battle, alien: Unit, target?: Unit): number {
  const hit = alien.stats.damage + alien.might + (target ? odds(battle, alien, target) : 0) - (alien.chill > 0 ? 1 : 0) - (alien.suppressed > 0 ? 1 : 0)
  return WINDUP_DAMAGE * Math.max(1, hit)
}

const AROUND: Tile[] = [-1, 0, 1].flatMap((y) => [-1, 0, 1].flatMap((x) => (x || y ? [{ x, y }] : [])))

/** Who `alien` would wind up on as the board stands: a human it can hit, the hero first. */
export function primeTarget(battle: Battle, alien: Unit): Unit | undefined {
  const humans = battle.units.filter((u) => u.side === 'human' && u.hp > 0 && !u.cloaked && canShoot(battle, alien, u, alien.stats.range))
  return humans.find(isSoldier) ?? humans[0]
}

/** The tiles, from `alien`, a blow wound up on `target` would take: a crusher's around it, a lancer's line through the target out to its range. */
export function primeOffsets(alien: Unit, target: Tile): Tile[] {
  if (alien.kind !== 'lancer') return AROUND.map((t) => ({ ...t }))
  const dx = target.x - alien.x
  const dy = target.y - alien.y
  const n = Math.max(Math.abs(dx), Math.abs(dy))
  const out: Tile[] = []
  for (let i = 1; i <= alien.stats.range; i++) {
    const t = { x: Math.round((dx * i) / n), y: Math.round((dy * i) / n) }
    if (!out.some((o) => o.x === t.x && o.y === t.y)) out.push(t)
  }
  return out
}

/** Winds `alien`'s blow up on whom it can hit; nothing if none. */
export function prime(battle: Battle, alien: Unit): void {
  const target = primeTarget(battle, alien)
  if (target) alien.primed = primeOffsets(alien, target)
}

/** Lands `alien`'s wound-up blow on whoever stands on its tiles, and spends it. */
export function release(battle: Battle, alien: Unit): GameEvent[] {
  const hit = struck(battle, alien)
  alien.primed = undefined
  if (hit.length === 0) return []
  const events: GameEvent[] = []
  const src = alienSrc(alien)
  const dealt = hit.map((u) => ({ target: u.id, damage: blowDamage(battle, alien, u) }))
  battle.actor = alien.id
  if (alien.kind === 'lancer') events.push({ type: 'shot', src, id: alien.id, target: dealt[0].target, crit: false, damage: dealt[0].damage, with: [] })
  else events.push({ type: 'rocket', src, id: alien.id, x: alien.x, y: alien.y, hits: dealt })
  for (const [i, u] of hit.entries()) wound(battle, u, dealt[i].damage, events)
  battle.actor = null
  return events
}
