import { expect, test } from 'vitest'
import { apply } from './apply'
import { type Battle } from './battle'
import { amount, CARDS, STRIKES } from './cards'
import { awaiting, stepBattle } from './combat'
import { distance } from './grid'
import { begun, enterAt } from './roads'
import { current } from './run'
import { type Run } from './run-state'
import { destinations, DRAW, ENERGY, heroOf, intents, quiet, QUIET_GAP, targetsOf, threatAt, whyNot } from './turn'
import { wound } from './wound'
import { REST_HEAL } from './rewards'
import { soldierStats } from './hero'
import { drawCards } from './deck'
import { DOCTRINES } from './doctrines'

/** A run on its first battle, stepped to the hero's first turn. */
function turn(seed: number): { run: Run; battle: Battle } {
  const run = begun(seed)
  apply(run, { type: 'go', index: 1 })
  current(run)!.stop!.goal = 'cross'
  apply(run, { type: 'advance' })
  enterAt(run)
  const battle = run.battle!
  while (!awaiting(battle)) stepBattle(battle)
  return { run, battle }
}

test('a turn begins with its Energy and a hand drawn; ending it discards the hand and the aliens act', () => {
  const { run, battle } = turn(1)
  expect(battle.energy).toBe(ENERGY)
  expect(battle.pile.hand).toHaveLength(DRAW)
  expect(battle.pile.draw).toHaveLength(run.deck.length - DRAW)
  expect(apply(run, { type: 'endTurn' }).ok).toBe(true)
  expect(battle.pile.hand).toHaveLength(0)
  expect(battle.pile.discard).toHaveLength(DRAW)
  expect(battle.stage).toBe('enemy')
  while (!awaiting(battle) && battle.phase === 'battle') stepBattle(battle)
  // The draw pile ran short: the discard was shuffled in.
  expect(battle.pile.hand.length + battle.pile.draw.length + battle.pile.discard.length).toBe(run.deck.length)
})

test('an Attack with no target in range is unplayable and says why; Advance asks for a tile and brings one in reach', () => {
  let seen = 0
  for (let seed = 1; seed <= 8; seed++) {
    const { run, battle } = turn(seed)
    const hero = heroOf(battle)!
    const alien = battle.units.find((u) => u.side === 'alien' && u.revealed)
    if (!alien) continue
    battle.units = [hero, alien]
    battle.pile.hand = [{ id: STRIKES.rifle, level: 1 }, { id: 'advance', level: 1 }]
    Object.assign(alien, { x: hero.x + hero.stats.range + 2, y: hero.y })
    if (targetsOf(battle, battle.pile.hand[0]).length > 0) continue
    expect(whyNot(battle, 0, alien.id)).toBe(`No target in range ${hero.stats.range}.`)
    expect(apply(run, { type: 'play', index: 0, target: alien.id }).ok).toBe(false)
    expect(targetsOf(battle, battle.pile.hand[1])).toEqual([])
    expect(apply(run, { type: 'play', index: 1, target: null })).toEqual({ ok: false, reason: 'Choose a tile.' })
    const to = destinations(battle, battle.pile.hand[1]).sort((a, b) => distance(a, alien) - distance(b, alien))[0]
    expect(apply(run, { type: 'play', index: 1, target: null, to }).ok).toBe(true)
    stepBattle(battle)
    if (targetsOf(battle, battle.pile.hand[0]).length === 0) continue
    expect(distance(hero, alien)).toBeLessThanOrEqual(hero.stats.range)
    seen++
  }
  expect(seen).toBeGreaterThan(0)
})

test('Block takes damage first and falls to 0 at the hero\'s next turn', () => {
  const { run, battle } = turn(2)
  const hero = heroOf(battle)!
  battle.pile.hand = [{ id: 'defend', level: 1 }]
  apply(run, { type: 'play', index: 0, target: null })
  stepBattle(battle)
  expect(hero.block).toBe(amount('defend', 1, 'block'))
  const hp = hero.hp
  wound(battle, hero, 3, [])
  expect(hero.hp).toBe(hp)
  expect(hero.block).toBe(amount('defend', 1, 'block') - 3)
  apply(run, { type: 'endTurn' })
  while (!awaiting(battle) && battle.phase === 'battle') stepBattle(battle)
  expect(hero.block).toBe(0)
})

test('a card costs its Energy; with too little it cannot be played', () => {
  const { run, battle } = turn(3)
  battle.pile.hand = [{ id: 'shieldWall', level: 1 }, { id: 'shieldWall', level: 1 }]
  expect(apply(run, { type: 'play', index: 0, target: null }).ok).toBe(true)
  stepBattle(battle)
  expect(battle.energy).toBe(ENERGY - 2)
  expect(whyNot(battle, 0, null)).toBe('Not enough [Energy].')
})

test('a Power lends its effect for the battle and leaves the deck for it; Retain keeps a card at the end of the turn', () => {
  const { run, battle } = turn(4)
  battle.pile.hand = [{ id: 'incendiary', level: 1 }, { id: 'shadowStep', level: 1 }]
  apply(run, { type: 'play', index: 0, target: null })
  stepBattle(battle)
  expect(heroOf(battle)!.effects).toContain(CARDS.incendiary.lends)
  expect(battle.pile.exhaust.map((c) => c.id)).toEqual(['incendiary'])
  apply(run, { type: 'endTurn' })
  expect(battle.pile.hand.map((c) => c.id)).toEqual(['shadowStep'])
})

test('a reward: take 1 of 3 or Skip; a safehouse rests or upgrades', () => {
  const run = begun(5)
  run.phase = 'reward'
  run.cardOffers = ['frag', 'rush', 'lure']
  const size = run.deck.length
  expect(apply(run, { type: 'card', index: 1 }).ok).toBe(true)
  expect(run.deck).toHaveLength(size + 1)
  run.phase = 'reward'
  run.cardOffers = ['frag', 'rush', 'lure']
  apply(run, { type: 'card', index: null })
  expect(run.deck).toHaveLength(size + 1)
  run.phase = 'reward'
  run.upgrading = true
  apply(run, { type: 'upgrade', index: 0 })
  expect(run.deck[0].level).toBe(2)
  run.phase = 'reward'
  run.upgrading = true
  run.hero.wounds = 40
  apply(run, { type: 'upgrade', index: null })
  expect(run.hero.wounds).toBe(40 - Math.ceil(REST_HEAL * soldierStats(run, run.hero).hp))
  expect(run.upgrading).toBe(false)
})

test('a held doctrine leans card offers to the cards it favours', () => {
  const share = (doctrines: Run['doctrines']) => {
    const run = begun(7)
    run.hero.gear!.weapon = 'fists'
    run.doctrines = doctrines
    const drawn = Array.from({ length: 200 }, () => drawCards(run, 3, false)).flat()
    const p = drawn.filter((id) => DOCTRINES.blades.favours(id)).length / drawn.length
    return p / (1 - p)
  }
  // By odds: each offer's pool holds few cards, many of them favoured.
  expect(share(['blades'])).toBeGreaterThan(1.2 * share([]))
})

test('Fall Back to a tile the intents cannot reach answers an attack; it takes no tile nearer the aliens', () => {
  let seen = 0
  for (let seed = 1; seed <= 10; seed++) {
    const { run, battle } = turn(seed)
    const hero = heroOf(battle)!
    const alien = battle.units.find((u) => u.side === 'alien' && u.revealed && u.stats.range <= 1)
    if (!alien) continue
    battle.units = [hero, alien]
    // A melee alien reaches its move and 1: slowed to 1, a Fall Back of 3 outruns it.
    Object.assign(alien, { x: hero.x + 1, y: hero.y, engaged: true, hp: 99, stats: { ...alien.stats, move: 1 } })
    battle.intents = intents(battle)
    if (threatAt(battle, hero, hero) === 0) continue
    battle.pile.hand = [{ id: 'fallBack', level: 1 }]
    const ends = destinations(battle, battle.pile.hand[0])
    expect(ends.every((t) => distance(t, alien) >= distance(hero, alien))).toBe(true)
    const to = ends.find((t) => threatAt(battle, hero, t) === 0)
    if (!to) continue
    apply(run, { type: 'play', index: 0, target: null, to })
    stepBattle(battle)
    expect(threatAt(battle, hero, hero)).toBe(0)
    seen++
  }
  expect(seen).toBeGreaterThan(0)
})

test('a sniper turn is one big shot: Steady Aim, then Aimed Shot lands its Aim on a single hit', () => {
  const { run, battle } = turn(2)
  const hero = heroOf(battle)!
  const alien = battle.units.find((u) => u.side === 'alien' && u.revealed)!
  battle.units = [hero, alien]
  Object.assign(alien, { x: hero.x + 2, y: hero.y, hp: 99, armor: 0, mark: 0 })
  Object.assign(alien.stats, { hp: 99, armor: 0 })
  battle.pile.hand = [{ id: 'steadyAim', level: 1 }, { id: 'aimedShot', level: 1 }]
  apply(run, { type: 'play', index: 0, target: null })
  stepBattle(battle)
  expect(hero.aim).toBe(5)
  expect(battle.energy).toBe(ENERGY - 1)
  const hp = alien.hp
  const shots: number[] = []
  apply(run, { type: 'play', index: 0, target: alien.id })
  for (const e of stepBattle(battle)) if (e.type === 'shot') shots.push(e.damage)
  expect(shots).toHaveLength(1)
  expect(hp - alien.hp).toBeGreaterThanOrEqual(12 + 5)
  expect(hero.aim).toBe(0)
  expect(battle.energy).toBe(0)
})

test('a melee alien within its move and 1 intends to charge and strike, and on its turn runs there and strikes', () => {
  let seen = 0
  for (let seed = 1; seed <= 10; seed++) {
    const { run, battle } = turn(seed)
    const hero = heroOf(battle)!
    const alien = battle.units.find((u) => u.side === 'alien' && u.revealed && u.stats.range === 1 && u.stats.move >= 3)
    if (!alien) continue
    battle.units = [hero, alien]
    Object.assign(alien, { x: hero.x + 3, y: hero.y, engaged: true, hp: 99 })
    const [intent] = intents(battle)
    if (intent.kind !== 'attack') continue
    expect(intent.from && distance(intent.from, hero)).toBe(1)
    const hp = hero.hp + (hero.block ?? 0)
    apply(run, { type: 'endTurn' })
    while (battle.stage === 'enemy' && battle.phase === 'battle') stepBattle(battle)
    expect({ x: alien.x, y: alien.y }).toEqual(intent.from)
    expect(hero.hp).toBeLessThan(hp)
    seen++
  }
  expect(seen).toBeGreaterThan(0)
})

test('quiet turns pass by themselves, drawing nothing, until an alien is in the fight with the hero; then a fresh hand', () => {
  let seen = 0
  for (let seed = 1; seed <= 6; seed++) {
    const { run, battle } = turn(seed)
    const hero = heroOf(battle)!
    // One alien left, far along the way to the objective, waiting.
    const alien = battle.units.filter((u) => u.side === 'alien').sort((a, b) => distance(b, hero) - distance(a, hero))[0]
    if (distance(alien, hero) <= hero.stats.range + QUIET_GAP + 4) continue
    battle.units = [hero, Object.assign(alien, { engaged: false })]
    apply(run, { type: 'endTurn' })
    let passed = 0
    for (let beats = 0; beats < 400 && !awaiting(battle) && battle.phase === 'battle'; beats++) {
      if (battle.advancing && battle.stage === 'enemy') {
        expect(battle.pile.hand).toHaveLength(0)
        passed++
      }
      stepBattle(battle)
    }
    if (!awaiting(battle)) continue
    expect(quiet(battle)).toBe(false)
    expect(battle.pile.hand).toHaveLength(DRAW)
    if (passed > 0) seen++
  }
  expect(seen).toBeGreaterThan(0)
})

test('halting the advance gives the player the next turn', () => {
  const { run, battle } = turn(1)
  const hero = heroOf(battle)!
  expect(apply(run, { type: 'halt' }).ok).toBe(false)
  const alien = battle.units.filter((u) => u.side === 'alien').sort((a, b) => distance(b, hero) - distance(a, hero))[0]
  battle.units = [hero, Object.assign(alien, { engaged: false })]
  apply(run, { type: 'endTurn' })
  while (!battle.advancing) stepBattle(battle)
  expect(apply(run, { type: 'halt' }).ok).toBe(true)
  while (!awaiting(battle) && battle.phase === 'battle') stepBattle(battle)
  expect(battle.pile.hand).toHaveLength(DRAW)
})
