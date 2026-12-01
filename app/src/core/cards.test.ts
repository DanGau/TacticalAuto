// Target conditions: every aimed card has one, and each picks its alien, ties broken the same way every time.
import { expect, test } from 'vitest'
import { arena } from './arena'
import { aimed, CARDS, CARD_IDS, STARTERS, cardText, type CardId } from './cards'
import { FOES } from './foes'
import { resolve, slotsAt, targetsOf, whyNot } from './turn'

const at = (id: CardId, over: object[], effects: Parameters<typeof arena>[0] = []) => {
  const a = arena(effects, [{ x: 12, y: 10 }, { x: 10, y: 14 }, { x: 15, y: 10 }])
  over.forEach((o, i) => Object.assign(a.aliens[i], o))
  a.battle.pile.hand = [{ id, level: 1 }]
  a.battle.energy = 9
  return { ...a, hit: () => targetsOf(a.battle, a.battle.pile.hand[0]).map((u) => u.id - 1000) }
}

test('a card has a target condition, and opens with it, exactly when it is aimed', () => {
  expect(CARD_IDS.filter((id) => aimed(id) !== !!CARDS[id].foe)).toEqual([])
  for (const id of CARD_IDS.filter(aimed)) expect(cardText(id).startsWith(`[${FOES[CARDS[id].foe!].tag}]: `), id).toBe(true)
})

test('only rare cards hit any alien', () => {
  expect(CARD_IDS.filter((id) => CARDS[id].foe === 'any' && CARDS[id].rarity !== 'rare')).toEqual([])
})

test('no starter card needs a Mark or Burn to be played', () => {
  expect(Object.values(STARTERS).flatMap((d) => Object.keys(d) as CardId[]).filter((id) => CARDS[id].foe && FOES[CARDS[id].foe!].only)).toEqual([])
})

test('each condition picks its alien', () => {
  expect(at('burst', []).hit()).toEqual([0])
  expect(at('grapple', []).hit()).toEqual([2])
  expect(at('twinShot', [{}, { hp: 5 }]).hit()).toEqual([1])
  expect(at('aimedShot', [{}, {}, { hp: 60 }]).hit()).toEqual([2])
  expect(at('backstab', [{ x: 11 }, { x: 9, y: 10, mark: 1 }]).hit()).toEqual([1])
  expect(at('ignite', [{}, { burn: 1 }]).hit()).toEqual([1])
  expect(at('frag', [{}, { x: 14, y: 10 }]).hit()).toEqual([1])
  expect(at('barrage', []).hit()).toEqual([0, 1, 2])
})

test('a tie goes to the nearest, then the lowest id, whatever order the units stand in', () => {
  const near = at('aimedShot', [{}, {}, {}])
  expect(near.hit()).toEqual([0])
  const tie = at('aimedShot', [{ x: 12 }, { x: 8, y: 10 }])
  tie.battle.units.reverse()
  expect(tie.hit()).toEqual([0])
})

test('an alien out of range, unseen or cloaked is passed over', () => {
  for (const out of [{ x: 40, hp: 90 }, { revealed: false, hp: 90 }, { cloaked: true, hp: 90 }]) expect(at('aimedShot', [{}, {}, out]).hit()).toEqual([0])
})

test('with no alien its condition fits, a card says so and is refused', () => {
  const { battle, aliens } = at('ignite', [])
  expect(whyNot(battle, 0, null)).toBe('No [Burning] alien in range 6.')
  aliens[1].burn = 1
  expect(whyNot(battle, 0, null)).toBeNull()
  expect(whyNot(battle, 0, aliens[0].id)).toBe('Not its target.')
})

test('a card played with no alien named hits the one it picks, the one the hand showed; Any asks for one', () => {
  const { battle, aliens } = at('aimedShot', [{}, {}, { hp: 60 }])
  expect(aliens.map((a) => slotsAt(battle, a.id))).toEqual([[], [], [1]])
  battle.queued = { index: 0, target: null }
  resolve(battle)
  expect(aliens[2].hp).toBeLessThan(60)
  expect([aliens[0].hp, aliens[1].hp]).toEqual([40, 40])
  expect(whyNot(at('barrage', []).battle, 0, null)).toBe('Choose a target.')
})

test('a Phantom with no target steps behind a Marked alien', () => {
  const { battle, hero, aliens } = at('shadowStep', [{ mark: 2, facing: { x: -1, y: 0 } }], ['phantom'])
  battle.queued = { index: 0, target: null }
  resolve(battle)
  expect(hero.x).toBeGreaterThan(aliens[0].x)
})
