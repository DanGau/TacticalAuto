// The bot answers a wound-up blow: it steps out of the tiles.
import { expect, test } from 'vitest'
import { arena } from '../core/arena'
import { alienStats } from '../core/aliens'
import { onTile } from '../core/fighters'
import { intents } from '../core/turn'
import { primedTiles } from '../core/windups'
import { bestPlay } from './play'

test('a hero in a wound-up slam falls back out of its tiles', () => {
  const { battle, hero, aliens } = arena([], [{ x: 11, y: 10 }])
  const [crusher] = aliens
  Object.assign(crusher, { kind: 'crusher', stats: { ...alienStats('crusher', 0, 0), hp: 40, damage: 8 }, primed: [-1, 0, 1].flatMap((y) => [-1, 0, 1].flatMap((x) => (x || y ? [{ x, y }] : []))) })
  Object.assign(hero, { hp: 20, armor: 0 })
  battle.pile.hand = [{ id: 'fallBack', level: 1 }, { id: 'defend', level: 1 }]
  battle.energy = 1
  battle.intents = intents(battle)
  const action = bestPlay(battle, true)
  expect(action).toMatchObject({ type: 'play', index: 0 })
  expect(action.type === 'play' && action.to && onTile(primedTiles(battle, crusher), action.to)).toBe(false)
})
