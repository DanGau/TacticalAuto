// Class rules, Turrets, per-stack payoffs, the rider cap, and the cancels and their bridges.
import { expect, test } from 'vitest'
import { arena } from './arena'
import { BRIDGE_FACTOR, CHILL_SLIDE, GRID, THERMAL_FACTOR, type Battle, type Effect, type Tile } from './battle'
import { amount, type CardId } from './cards'
import { BEACON_BLOCK, BEACON_HEAL, CRYO_KNOCK, DEADEYE_MARK, PHANTOM_CAP, PHANTOM_FACTOR, RIDER_CAP, TURRET_DAMAGE, VANGUARD_DAMAGE } from './classes'
import { stepBattle } from './combat'
import type { GameEvent } from './combat-event'
import { destinations, endTurn, resolve, routesOf, whyNot } from './turn'
import { TUNING } from './tuning'
import { tileFor } from '../bots/play'

/** Plays `id` at `target` from a fresh hand of it alone, with Energy to spare; a card that moves the hero, to `to`, else as far as it goes. */
function play(battle: Battle, id: CardId, target: number | null = null, to?: Tile): GameEvent[] {
  battle.pile.hand = [{ id, level: 1 }]
  battle.energy = 9
  battle.stage = 'play'
  const at = to ?? destinations(battle, battle.pile.hand[0]).at(-1) ?? null
  expect(whyNot(battle, 0, target, at)).toBeNull()
  battle.queued = { index: 0, target, to: at }
  return resolve(battle)
}

/** One hero with `effects` at 10,10 dealing its card's damage alone, never a Crit, and aliens at `spots`. */
function setup(effects: Effect[], spots = [{ x: 11, y: 10 }]) {
  const a = arena(effects, spots)
  for (const u of a.battle.units) u.stats = { ...u.stats, crit: 0 }
  a.hero.stats = { ...a.hero.stats, damage: 3 }
  return a
}

/** Ends the hero's turn and lands what its end sets off. */
function finish(battle: Battle): GameEvent[] {
  endTurn(battle)
  return stepBattle(battle)
}

const hurt = (id: CardId) => amount(id, 1, 'damage')

test('Vanguard: once a card has moved the hero this turn, its hits deal VANGUARD_DAMAGE more', () => {
  const { battle, aliens } = setup(['assault'], [{ x: 14, y: 10 }])
  battle.pile.hand = [{ id: 'advance', level: 1 }]
  play(battle, 'advance', null, tileFor(battle, battle.pile.hand[0])!)
  play(battle, 'pointBlank', aliens[0].id)
  expect(40 - aliens[0].hp).toBe(hurt('pointBlank') + VANGUARD_DAMAGE)
  const still = setup(['assault'])
  play(still.battle, 'pointBlank', still.aliens[0].id)
  expect(40 - still.aliens[0].hp).toBe(hurt('pointBlank'))
})

test('Powerhouse: ending a turn unmoved, Block becomes Armor; moved, it stays Block', () => {
  const { battle, hero } = setup(['heavy'])
  play(battle, 'defend')
  finish(battle)
  expect([hero.block, hero.armor]).toEqual([0, amount('defend', 1, 'block')])
  const moved = setup(['heavy'], [{ x: 14, y: 10 }])
  play(moved.battle, 'advance')
  play(moved.battle, 'defend')
  finish(moved.battle)
  expect(moved.hero.armor).toBe(0)
})

test("Deadeye: the first hit's Mark lands after its card's Knockback, so it stays", () => {
  const { battle, aliens } = setup(['sniper'], [{ x: 12, y: 10 }])
  aliens[0].hp = 99
  play(battle, 'concussive', aliens[0].id)
  expect(aliens[0]).toMatchObject({ mark: DEADEYE_MARK, numb: 0 })
})

test('Deadeye: the first hit each turn Marks; Aim is kept past the turn, lost without the rule', () => {
  const { battle, hero, aliens } = setup(['sniper'])
  play(battle, 'pointBlank', aliens[0].id)
  play(battle, 'pointBlank', aliens[0].id)
  expect(aliens[0].mark).toBe(DEADEYE_MARK)
  hero.aim = 5
  endTurn(battle)
  expect(hero.aim).toBe(5)
  const plain = setup([])
  plain.hero.aim = 5
  endTurn(plain.battle)
  expect(plain.hero.aim).toBe(0)
})

test('Beacon: each tile of Retreat gains Block; a kill heals', () => {
  const { battle, hero, aliens } = setup(['support'], [{ x: 12, y: 10 }])
  const tiles = routesOf(battle, { id: 'fallBack', level: 1 }).at(-1)!.length
  expect(tiles).toBeGreaterThan(0)
  play(battle, 'fallBack')
  expect(hero.block).toBe(BEACON_BLOCK * tiles)
  hero.hp -= 10
  const before = hero.hp
  aliens[0].hp = 1
  play(battle, 'frag', aliens[0].id)
  expect(hero.hp).toBe(before + BEACON_HEAL)
})

test('Gadgeteer: an area attack leaves Turrets on its tiles, each hitting the alien on it as the turn ends; Designator places them for anyone', () => {
  const { battle, aliens } = setup(['engineer'], [{ x: 13, y: 10 }, { x: 14, y: 10 }])
  play(battle, 'frag', aliens[0].id)
  expect(battle.turrets).toContainEqual({ x: 14, y: 10 })
  const hp = aliens.map((a) => a.hp)
  const events = finish(battle)
  expect(aliens.map((a, i) => hp[i] - a.hp)).toEqual([TURRET_DAMAGE, TURRET_DAMAGE])
  expect(events.some((e) => e.type === 'effect' && e.effect === 'turret')).toBe(true)
  const plain = setup([], [{ x: 13, y: 10 }])
  play(plain.battle, 'frag', plain.aliens[0].id)
  expect(plain.battle.turrets).toEqual([])
  play(plain.battle, 'designator', plain.aliens[0].id)
  expect(plain.battle.turrets).toContainEqual({ x: 13, y: 10 })
})

test('Pyro: each hit Burns, at most RIDER_CAP a card; Incendiary Rounds share the cap', () => {
  const { battle, aliens } = setup(['pyro'])
  play(battle, 'spray', aliens[0].id)
  expect(aliens[0].burn).toBe(RIDER_CAP)
  const fed = setup(['incendiary'])
  play(fed.battle, 'spray', fed.aliens[0].id)
  expect(fed.aliens[0].burn).toBe(RIDER_CAP)
})

test('Cryo: a Chilled alien is knocked CRYO_KNOCK further; slammed into water with Chill, it Freezes', () => {
  const far = (effects: Effect[]) => {
    const { battle, aliens } = setup(effects)
    aliens[0].chill = 1
    play(battle, 'concussive', aliens[0].id)
    return aliens[0].x - 11
  }
  expect(far(['cryo'])).toBe(far([]) + CRYO_KNOCK)
  expect(far([])).toBe(amount('concussive', 1, 'knock') + CHILL_SLIDE)
  const { battle, aliens } = setup(['cryo'])
  battle.props[10 * GRID + 12] = 'water'
  battle.bulk[10 * GRID + 12] = 1
  aliens[0].chill = 1
  play(battle, 'concussive', aliens[0].id)
  expect(aliens[0].frozen).toBe(true)
})

test("Phantom: a hit from behind on a Marked alien deals the card's damage PHANTOM_FACTOR×; from the front, plain", () => {
  const dealt = (facing: number) => {
    const { battle, aliens } = setup(['phantom'])
    Object.assign(aliens[0], { mark: 1, facing: { x: facing, y: 0 } })
    play(battle, 'pointBlank', aliens[0].id)
    return 40 - aliens[0].hp
  }
  const front = hurt('pointBlank') + TUNING.markDamage
  expect(dealt(-1)).toBe(front)
  expect(dealt(1)).toBe(front + (PHANTOM_FACTOR - 1) * hurt('pointBlank'))
  const { battle, aliens } = setup(['phantom'])
  Object.assign(aliens[0], { hp: 99, mark: 1, facing: { x: 1, y: 0 } })
  play(battle, 'haymaker', aliens[0].id)
  expect(99 - aliens[0].hp).toBe(hurt('haymaker') + TUNING.markDamage + PHANTOM_CAP)
})

test('Phantom: a bot moves behind a Marked alien, with an attack or none; toward an unmarked one, in front', () => {
  const end = (id: CardId, mark: number) => {
    const { battle, hero, aliens } = setup(['phantom'], [{ x: 12, y: 10 }])
    Object.assign(aliens[0], { mark, facing: { x: -1, y: 0 } })
    battle.pile.hand = [{ id, level: 1 }]
    play(battle, id, null, tileFor(battle, battle.pile.hand[0])!)
    return hero.x - aliens[0].x
  }
  expect(end('rush', 1)).toBeGreaterThan(0)
  expect(end('shadowStep', 1)).toBeGreaterThan(0)
  expect(end('rush', 0)).toBeLessThan(0)
})

test('Knocked back, an alien turns away from the hero', () => {
  const { battle, aliens } = setup([])
  aliens[0].facing = { x: -1, y: 0 }
  play(battle, 'concussive', aliens[0].id)
  expect(aliens[0].facing).toEqual({ x: 1, y: 0 })
})

test('Ignite Consumes Burn for damage per stack; Cold Snap Chills, then deals per Chill', () => {
  const { battle, aliens } = setup([])
  aliens[0].burn = 4
  play(battle, 'ignite', aliens[0].id)
  expect(40 - aliens[0].hp).toBe(hurt('ignite') + 4 * amount('ignite', 1, 'perBurn'))
  expect(aliens[0].burn).toBe(0)
  const cold = setup([])
  play(cold.battle, 'coldSnap', cold.aliens[0].id)
  const chill = amount('coldSnap', 1, 'chill')
  expect(40 - cold.aliens[0].hp).toBe(chill * amount('coldSnap', 1, 'perChill'))
})

test("Shield Bash deals the hero's Block once its own lands; Executioner's Cut more per Mark", () => {
  const { battle, hero, aliens } = setup([])
  hero.block = 5
  play(battle, 'shieldBash', aliens[0].id)
  expect(40 - aliens[0].hp).toBe(5 + amount('shieldBash', 1, 'block'))
  const cut = setup([])
  cut.aliens[0].mark = 2
  play(cut.battle, 'executionersCut', cut.aliens[0].id)
  expect(40 - cut.aliens[0].hp).toBe(hurt('executionersCut') + 2 * amount('executionersCut', 1, 'perMark') + TUNING.markDamage)
})

test('cancels: Burn meeting Chill Quenches, Displacing a Frozen alien Thaws it, a Marked one loses its Mark', () => {
  const { battle, aliens } = setup([], [{ x: 11, y: 10 }, { x: 11, y: 12 }])
  aliens[0].burn = 2
  play(battle, 'cryoGrenade', aliens[0].id)
  expect(aliens[0]).toMatchObject({ burn: 0, chill: 0 })
  aliens[0].x = 16
  Object.assign(aliens[1], { chill: 3, frozen: true, mark: 2 })
  const events = play(battle, 'concussive', aliens[1].id)
  expect(aliens[1]).toMatchObject({ frozen: false, chill: 0, mark: 0 })
  expect(events.filter((e) => e.type === 'effect').map((e) => (e as { effect: string }).effect)).toEqual(expect.arrayContaining(['thawed', 'unlocked']))
})

test('bridges turn the cancels to payoffs: Thermal Shock, Shatter Charge, Lock-On Beacon', () => {
  const thermal = setup(['thermal'], [{ x: 11, y: 10 }])
  thermal.aliens[0].burn = 2
  play(thermal.battle, 'cryoGrenade', thermal.aliens[0].id)
  expect(40 - thermal.aliens[0].hp).toBeGreaterThanOrEqual(THERMAL_FACTOR * 3 * 3)
  const shatter = setup(['shatter'], [{ x: 11, y: 10 }])
  Object.assign(shatter.aliens[0], { chill: 2, hp: 100 })
  play(shatter.battle, 'concussive', shatter.aliens[0].id)
  expect(100 - shatter.aliens[0].hp).toBeGreaterThanOrEqual(BRIDGE_FACTOR * 3 * 2)
  const lock = setup(['lockOn'], [{ x: 11, y: 10 }])
  Object.assign(lock.aliens[0], { mark: 2, hp: 100 })
  play(lock.battle, 'concussive', lock.aliens[0].id)
  expect(lock.aliens[0].mark).toBe(2)
  expect(100 - lock.aliens[0].hp).toBeGreaterThanOrEqual(BRIDGE_FACTOR * 3 * 2)
})
