// A wound-up blow shows its tiles a turn ahead, lands on whoever stands there, and Stun cancels it.
import { expect, test } from 'vitest'
import { arena } from './arena'
import { alienStats, CALL_MIGHT, type AlienKind } from './aliens'
import type { Battle, Unit } from './battle'
import { stepBattle } from './combat'
import type { GameEvent } from './combat-event'
import { onTile } from './fighters'
import { preview } from './preview'
import { destinations, endTurn, intents, threatAt } from './turn'

function lay(kind: AlienKind, x: number, y: number) {
  const { battle, hero, aliens } = arena([], [{ x, y }])
  const [alien] = aliens
  Object.assign(alien, { kind, stats: { ...alienStats(kind, 0, 0), hp: 40 } })
  Object.assign(hero, { hp: 60, armor: 0, stats: { ...hero.stats, hp: 60 } })
  battle.intents = intents(battle)
  return { battle, hero, alien }
}

/** The aliens act, then the move stage, until the hero's next turn. */
function alienTurn(battle: Battle): GameEvent[] {
  endTurn(battle)
  const events: GameEvent[] = []
  while (battle.stage !== 'play' && battle.phase === 'battle') events.push(...stepBattle(battle))
  return events
}

const intentOf = (battle: Battle, alien: Unit) => battle.intents.find((i) => i.id === alien.id)!

test('a crusher beside the hero winds up: its tiles show a turn ahead, and the slam lands on whoever stays', () => {
  const { battle, hero, alien } = lay('crusher', 11, 10)
  expect(intentOf(battle, alien)).toMatchObject({ kind: 'prime', target: hero.id })
  alienTurn(battle)
  expect(hero.hp).toBe(60)
  const intent = intentOf(battle, alien)
  expect(intent).toMatchObject({ kind: 'attack', target: hero.id })
  expect(intent.tiles).toHaveLength(8)
  expect(onTile(intent.tiles!, hero)).toBe(true)
  expect(threatAt(battle, hero, { x: 13, y: 10 })).toBe(0)
  expect(threatAt(battle, hero, hero)).toBe(intent.damage)
  alienTurn(battle)
  expect(hero.hp).toBe(60 - intent.damage!)
  expect(alien.primed).toBeUndefined()
})

test('stepping out of the tiles dodges the slam', () => {
  const { battle, hero, alien } = lay('crusher', 11, 10)
  alienTurn(battle)
  Object.assign(hero, { x: 13, y: 10 })
  battle.intents = intents(battle)
  expect(intentOf(battle, alien).target).toBeUndefined()
  alienTurn(battle)
  expect(hero.hp).toBe(60)
})

test('Stun cancels a wound-up blow; knockback carries its tiles with the alien', () => {
  const stunned = lay('crusher', 11, 10)
  alienTurn(stunned.battle)
  stunned.alien.panicked = true
  stunned.battle.intents = intents(stunned.battle)
  expect(intentOf(stunned.battle, stunned.alien).kind).toBe('stunned')
  alienTurn(stunned.battle)
  expect(stunned.hero.hp).toBe(60)
  expect(stunned.alien.primed).toBeUndefined()

  const shoved = lay('crusher', 11, 10)
  alienTurn(shoved.battle)
  Object.assign(shoved.alien, { x: 13 })
  shoved.battle.intents = intents(shoved.battle)
  expect(onTile(intentOf(shoved.battle, shoved.alien).tiles!, { x: 14, y: 11 })).toBe(true)
  expect(intentOf(shoved.battle, shoved.alien).target).toBeUndefined()
})

test('a lancer sets up a line through the hero to its range, and fires on the first human on it', () => {
  const { battle, hero, alien } = lay('lancer', 10, 16)
  expect(intentOf(battle, alien)).toMatchObject({ kind: 'prime', target: hero.id })
  alienTurn(battle)
  const intent = intentOf(battle, alien)
  expect(intent).toMatchObject({ kind: 'attack', target: hero.id })
  expect(onTile(intent.tiles!, { x: 10, y: 4 })).toBe(true)
  expect(threatAt(battle, hero, { x: 11, y: 10 })).toBe(0)
  const events = alienTurn(battle)
  expect(events).toContainEqual(expect.objectContaining({ type: 'shot', id: alien.id, target: hero.id }))
  expect(hero.hp).toBe(60 - intent.damage!)
})

test("a move card's preview tells whether its tile stands in a wound-up blow", () => {
  const { battle, hero, alien } = lay('crusher', 11, 10)
  alienTurn(battle)
  battle.pile.hand = [{ id: 'fallBack', level: 1 }]
  battle.energy = 3
  const ends = destinations(battle, battle.pile.hand[0])
  const out = ends.find((t) => t.x === 8 && t.y === 10)!
  const still = ends.find((t) => t.x === 10 && t.y === 10)!
  expect(preview(battle, 0, null, out)!.strikes.map((s) => s.id)).toEqual([])
  expect(preview(battle, 0, null, still)!.strikes.map((s) => s.id)).toEqual([alien.id])
  expect(hero.hp).toBe(60)
})

test('a caller never attacks, and gives every other alien Might each turn', () => {
  const { battle, hero, alien } = lay('caller', 10, 15)
  const other = { ...alien, id: 1500, x: 16, y: 16, kind: 'trooper' as const, might: 0 }
  battle.units.push(other)
  battle.intents = intents(battle)
  expect(intentOf(battle, alien).kind).toBe('ability')
  const hp = hero.hp
  alienTurn(battle)
  expect(other.might).toBe(CALL_MIGHT)
  expect(alien.might).toBe(0)
  expect(hero.hp).toBeGreaterThanOrEqual(hp - other.stats.damage - CALL_MIGHT)
})
