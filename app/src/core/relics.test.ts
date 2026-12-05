import { freeTilesNear } from './grid'
import { expect, test } from 'vitest'
import { apply } from './apply'
import { CHARGE_REACH, land } from './landing'
import { isSoldier } from './battle'
import { distance } from './grid'
import { createRun, current, reserveOf } from './run'
import { type Run } from './run-state'
import { offerable, RELIC_OFFERS, REQUIRES, type RelicId } from './relics'
import { offerRelics } from './debrief'
import { takeRelic } from './rewards'
import { begun } from './roads'

/** A run of `seed` landed again in a crossing with `relics`, an alien moved within the charges' reach first. */
function landed(relics: RelicId[], seed = 1): Run {
  const run = begun(seed)
  run.relics = relics
  apply(run, { type: 'go', index: 1 })
  current(run)!.stop!.goal = 'cross'
  apply(run, { type: 'advance' })
  const battle = run.battle!
  battle.units = battle.units.filter((u) => !isSoldier(u))
  battle.reserve = [reserveOf(run)]
  const [tile] = freeTilesNear(battle, battle.entry!, 20).slice(-1)
  Object.assign(battle.units.find((u) => u.side === 'alien')!, tile)
  land(battle)
  return run
}

test('landing relics strip, chill and wall in where the hero comes in', () => {
  const battle = landed(['shredder', 'cryo', 'bulwark']).battle!
  const near = battle.units.filter((u) => u.side === 'alien' && distance(u, battle.entry!) <= CHARGE_REACH)
  expect(near.length).toBeGreaterThan(0)
  for (const alien of near) expect(alien).toMatchObject({ armor: 0, chill: 1 })
  expect(battle.opening).toBe(true)
  // A barricade stands unless it would wall ground off.
  const stacks = (b: typeof battle) => b.props.filter((p) => p === 'stack').length
  const walled = [1, 2, 3, 4, 5].filter((seed) => stacks(landed(['bulwark'], seed).battle!) > stacks(landed([], seed).battle!))
  expect(walled.length).toBeGreaterThan(0)
})

test('a relic that needs another is offered only once that one is held', () => {
  for (const [id, need] of Object.entries(REQUIRES)) {
    expect(offerable([])).not.toContain(id)
    expect(offerable([need])).toContain(id)
  }
})

test('relics turned down are not offered again until every other is spent', () => {
  const run = begun(1)
  const passed = new Set<RelicId>()
  for (let round = 0; round < 6; round++) {
    run.relicOffers = []
    offerRelics(run)
    const fresh = offerable(run.relics).filter((id) => !passed.has(id))
    if (fresh.length >= RELIC_OFFERS) expect(run.relicOffers.filter((id) => passed.has(id))).toEqual([])
    run.relicOffers.slice(1).forEach((id) => passed.add(id))
    takeRelic(run, run.relicOffers[0])
    expect(new Set(run.passed)).toEqual(passed)
  }
})

test('the candidates a run starts from are of different classes, from different continents', () => {
  const run = createRun(4)
  expect(new Set(run.candidates.map((c) => c.cls)).size).toBe(run.candidates.length)
  expect(new Set(run.candidates.map((c) => c.home.country)).size).toBe(run.candidates.length)
})
