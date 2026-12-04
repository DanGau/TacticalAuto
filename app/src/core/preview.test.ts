// A preview is what playing then does, tells no luck and nothing hidden, and leaves the battle as it was.
import { expect, test } from 'vitest'
import { arena } from './arena'
import { alienStats } from './aliens'
import { GRID, type Battle, type Effect, type Tile, type Unit } from './battle'
import { CARD_IDS, CARDS, movesHero, type CardId } from './cards'
import { CLASSES } from './classes'
import { stepBattle } from './combat'
import { reshaped } from './grid'
import { preview, TOLD, type Preview, type Told } from './preview'
import { PROP_BULK } from './terrain'
import { destinations, endTurn, intents, targetsOf } from './turn'

const at = (t: Tile) => t.y * GRID + t.x

interface Board {
  effects?: Effect[]
  spots: Tile[]
  lay?: (battle: Battle, hero: Unit, aliens: Unit[]) => void
}

const STACKED = { burn: 2, chill: 2, mark: 2, armor: 2 }
const boards: Record<string, Board> = {
  open: { spots: [{ x: 11, y: 10 }, { x: 12, y: 10 }, { x: 13, y: 12 }] },
  far: { spots: [{ x: 14, y: 10 }, { x: 15, y: 11 }, { x: 10, y: 16 }] },
  // Water behind one alien, a wall behind another, a drop past a third; the hero on a rise.
  edges: {
    spots: [{ x: 11, y: 10 }, { x: 10, y: 12 }, { x: 8, y: 10 }],
    lay(battle) {
      battle.ground[at({ x: 12, y: 10 })] = 'water'
      battle.props[at({ x: 12, y: 10 })] = 'water'
      battle.bulk[at({ x: 12, y: 10 })] = PROP_BULK.water
      battle.north[at({ x: 10, y: 13 })] = 'wall'
      for (let y = 5; y < 16; y++) battle.ground[at({ x: 7, y })] = 'void'
      battle.height[at({ x: 10, y: 10 })] = 1
    },
  },
  ledges: {
    spots: [{ x: 11, y: 10 }, { x: 13, y: 10 }, { x: 10, y: 11 }],
    lay(battle) {
      for (let y = 0; y < GRID; y++) for (let x = 12; x < 30; x++) battle.height[at({ x, y })] = -4
      battle.fire.push({ x: 10, y: 12, turns: 2 })
    },
  },
  // Every stack built, on aliens about to fall, among them ones whose deaths go off.
  stacked: {
    spots: [{ x: 11, y: 10 }, { x: 11, y: 11 }, { x: 12, y: 10 }, { x: 10, y: 8 }],
    lay(_, hero, aliens) {
      aliens.forEach((a) => Object.assign(a, STACKED, { hp: 6 }))
      Object.assign(aliens[1], { kind: 'burster', hp: 3 })
      Object.assign(aliens[2], { chill: 4, frozen: true, panicked: true, hp: 30 })
      Object.assign(aliens[3], { kind: 'psion', hp: 4 })
      Object.assign(hero, { block: 4, armor: 3, aim: 4, hp: 5, might: 1 })
    },
  },
  kinds: {
    spots: [{ x: 11, y: 10 }, { x: 10, y: 11 }, { x: 9, y: 9 }, { x: 12, y: 12 }, { x: 13, y: 10 }],
    lay(battle, _, aliens) {
      Object.assign(aliens[0], { kind: 'brute', stats: { ...alienStats('brute', 0, 0), hp: 40 } })
      Object.assign(aliens[1], { kind: 'juggernaut', armor: 2 })
      Object.assign(aliens[2], { kind: 'wraith', effects: ['thorns'] })
      Object.assign(aliens[3], { kind: 'feeder', boss: true, effects: ['plates', 'blink'], hp: 20 })
      Object.assign(aliens[4], { kind: 'aegis', target: true, resists: ['mark'] })
      battle.twist = 'fuel'
      battle.props[at({ x: 12, y: 9 })] = 'fuel'
      battle.bulk[at({ x: 12, y: 9 })] = 1
    },
  },
  ...Object.fromEntries(
    (Object.keys(CLASSES) as Effect[]).map((cls) => [cls, { effects: [cls], spots: [{ x: 11, y: 10 }, { x: 12, y: 10 }, { x: 10, y: 13 }], lay: (_: Battle, __: Unit, aliens: Unit[]) => void Object.assign(aliens[0], { mark: 2, facing: { x: 1, y: 0 } }) } satisfies Board]),
  ),
  powers: {
    effects: ['overkill', 'impetus', 'thermal', 'shatter', 'lockOn', 'volatile', 'conductor', 'bellows', 'incendiary', 'tether', 'twinned', 'domino'],
    spots: [{ x: 11, y: 10 }, { x: 12, y: 10 }, { x: 12, y: 11 }, { x: 14, y: 12 }],
    lay: (_, __, aliens) => void Object.assign(aliens[0], { chill: 2, mark: 2, hp: 12 }),
  },
  relics: {
    effects: ['split', 'catalyst', 'stagger', 'shove', 'momentum', 'feast', 'vampiric', 'overflow', 'chain', 'sapping', 'hex', 'wildfire', 'accelerant', 'booming', 'cadence'],
    spots: [{ x: 11, y: 10 }, { x: 12, y: 11 }, { x: 10, y: 12 }],
    lay: (_, hero, aliens) => (aliens.forEach((a) => Object.assign(a, STACKED, { hp: 8 })), void Object.assign(hero, { hp: 8 })),
  },
}

function lay({ effects = [], spots, lay }: Board, crit = 0): Battle {
  const { battle, hero, aliens } = arena([...effects], spots)
  hero.stats = { ...hero.stats, crit }
  lay?.(battle, hero, aliens)
  reshaped(battle)
  battle.waves = [[]]
  // Nobody is moved off the ground: what a step would sight stays the same.
  battle.energy = 9
  battle.intents = intents(battle)
  return battle
}

/** Every card in the battle's hand at each level, at each target it may take; one that moves the hero, to the nearest, middle and farthest tiles it may. */
function* plays(battle: Battle, cards: readonly CardId[] = CARD_IDS): Generator<{ index: number; target: number | null; to: Tile | null; name: string }> {
  for (const id of cards)
    for (const level of [1, 2]) {
      battle.pile.hand = [{ id: 'defend', level: 1 }, { id, level }]
      battle.pile.draw = [{ id: 'burst', level: 1 }, { id: 'advance', level: 1 }, { id: 'fallBack', level: 1 }]
      const targets = CARDS[id].foe === 'any' ? targetsOf(battle, battle.pile.hand[1]).map((u) => u.id) : [null]
      const ends = movesHero(id) ? destinations(battle, battle.pile.hand[1]) : []
      const tos = ends.length > 0 ? [...new Set([0, ends.length >> 1, ends.length - 1])].map((i) => ends[i]) : [null]
      for (const target of targets) for (const to of tos) yield { index: 1, target, to, name: `${id} ${level}${to ? ` to ${to.x},${to.y}` : ''}` }
    }
}

/** The battle's big arrays, a tile each. */
const groundOf = ({ bulk, ground, height, props, north, west }: Battle) => ({ bulk, ground, height, props, north, west })
/** The rest of the battle, byte by byte. */
const stateOf = (battle: Battle) => JSON.stringify({ ...battle, ...Object.fromEntries(Object.keys(groundOf(battle)).map((k) => [k, 0])) })

function playedOut(battle: Battle, index: number, target: number | null, to: Tile | null = null) {
  const ground = groundOf(battle)
  const copy: Battle = { ...structuredClone({ ...battle, ...Object.fromEntries(Object.keys(ground).map((k) => [k, []])) }), ...(Object.fromEntries(Object.entries(ground).map(([k, v]) => [k, v.slice()])) as typeof ground) }
  const units = new Map(copy.units.map((u) => [u.id, u]))
  copy.queued = { index, target, to }
  return { events: stepBattle(copy), battle: copy, units }
}

const told = (unit: Unit, of: Told) => Math.max(0, Number(unit[of] ?? 0))

/** Fails unless `p` is what the play did. */
function matches(p: Preview, before: Battle, index: number, target: number | null, to: Tile | null, name: string): void {
  const { events, battle, units } = playedOut(before, index, target, to)
  for (const was of before.units) {
    const is = units.get(was.id)!
    const f = p.units.find((u) => u.id === was.id)
    for (const of of TOLD) expect(f?.changes[of]?.then ?? told(was, of), `${name}: ${of} of ${was.id}`).toBe(told(is, of))
    expect(f?.move?.to ?? { x: was.x, y: was.y }, `${name}: where ${was.id} ends`).toEqual({ x: is.x, y: is.y })
    const how = events.find((e) => (e.type === 'death' || e.type === 'saved' || e.type === 'escaped') && e.id === was.id)?.type
    expect(f?.gone?.how ?? null, `${name}: whether ${was.id} goes`).toBe(how === 'death' ? 'dead' : (how ?? null))
    const changes = p.intents.find((i) => i.id === was.id)
    if (how) continue
    const then = changes ? changes.then : (before.intents.find((i) => i.id === was.id) ?? null)
    expect(then, `${name}: what ${was.id} intends`).toEqual(battle.intents.find((i) => i.id === was.id) ?? null)
  }
  const hero = battle.units.find((u) => u.side === 'human' && !u.civilian)
  expect(p.strikes, `${name}: who strikes the hero`).toEqual(battle.intents.filter((i) => i.kind === 'attack' && i.target === hero?.id && before.units.some((u) => u.id === i.id && u.revealed)).map((i) => ({ id: i.id, damage: i.damage, ...(i.from && { from: i.from }) })))
  expect(p.energy.then, name).toBe(battle.energy)
  expect(p.drawn, name).toBe(battle.pile.hand.length - before.pile.hand.length + 1)
  const marks = (kind: string) => p.marks.filter((m) => m.kind === kind).map(at).sort()
  const news = (a: Tile[], b: Tile[]) => b.map(at).filter((t) => !a.map(at).includes(t)).sort()
  expect(marks('turret'), name).toEqual(news(before.turrets, battle.turrets))
  expect(marks('noTurret'), name).toEqual(news(battle.turrets, before.turrets))
  expect(marks('fire'), name).toEqual(news(before.fire, battle.fire))
  const ground = battle.ground.flatMap((g, t) => (g !== before.ground[t] || battle.props[t] !== before.props[t] ? [t] : []))
  expect([...marks('ice'), ...marks('wreck')].filter((t) => ground.includes(t)).sort(), name).toEqual(ground.sort())
}

const all = Object.entries(boards)

test.each(all)('on %s, with no chance every card does what its preview says, and previewing leaves the battle as it was', (_, board) => {
  const battle = lay(board)
  const ground = JSON.stringify(groundOf(battle))
  let seen = 0
  for (const { index, target, to, name } of plays(battle)) {
    const before = stateOf(battle)
    const p = preview(battle, index, target, to)
    expect(stateOf(battle), name).toBe(before)
    if (!p) continue
    seen++
    expect(p.chance, name).toBe(false)
    matches(p, battle, index, target, to, name)
  }
  expect(seen).toBeGreaterThan(CARD_IDS.length)
  expect(JSON.stringify(groundOf(battle))).toBe(ground)
})

test('every card at both levels is previewed on some board', () => {
  const missing = new Set(CARD_IDS.flatMap((id) => [`${id} 1`, `${id} 2`]))
  for (const [, board] of all) {
    const battle = lay(board)
    for (const { index, target, to, name } of plays(battle)) if (preview(battle, index, target, to)) missing.delete(name.split(' to ')[0])
  }
  expect([...missing]).toEqual([])
})

const chancy = all.filter(([name]) => ['open', 'edges', 'stacked', 'kinds', 'powers', 'relics'].includes(name))

test.each(chancy)('on %s, with chance a preview is the same whatever the RNG and the draw order, and holds what any roll does', (_, board) => {
  const battle = lay({ ...board, effects: [...(board.effects ?? []), 'freeze', 'ignite', 'exploit', 'arc'] }, 0.5)
  let lucky = 0
  for (const { index, target, to, name } of plays(battle)) {
    const first = preview(battle, index, target, to)
    if (!first) continue
    for (const rng of [1, 123456]) {
      battle.rng = rng
      battle.pile.draw.reverse()
      const before = stateOf(battle)
      expect(preview(battle, index, target, to), name).toEqual(first)
      expect(stateOf(battle), name).toBe(before)
      if (first.chance) lucky++
      const { units } = playedOut(battle, index, target, to)
      for (const was of battle.units) {
        const of = first.units.find((u) => u.id === was.id)?.changes.hp
        const hp = told(units.get(was.id)!, 'hp')
        expect(hp, `${name}: hp of ${was.id}`).toBeGreaterThanOrEqual(of?.min ?? was.hp)
        expect(hp, `${name}: hp of ${was.id}`).toBeLessThanOrEqual(of?.max ?? was.hp)
      }
    }
  }
  expect(lucky).toBeGreaterThan(0)
}, 90_000)

test('without luck a Crit deals its least; the most marks what luck may add, and a kill only luck lands is not sure', () => {
  const battle = lay(boards.open, 0.5)
  battle.pile.hand = [{ id: 'calledShot', level: 1 }]
  const target = targetsOf(battle, battle.pile.hand[0])[0]
  const hp = () => preview(battle, 0, null)!.units.find((u) => u.id === target.id)!
  const { now, then, min } = hp().changes.hp!
  expect(now - then).toBeGreaterThan(0)
  expect(then - min).toBe(2)
  target.hp = now - then + 1
  Object.assign(battle, { intents: intents(battle) })
  battle.units = battle.units.filter((u) => u === target || u.side === 'human')
  expect(hp().gone).toEqual({ how: 'dead', sure: false })
  target.hp -= 1
  expect(hp().gone).toEqual({ how: 'dead', sure: true })
})

test('a preview says nothing of an alien unseen but where its glow shows', () => {
  const lurking = (kind: object) => {
    const battle = lay(boards.open)
    const hidden = battle.units.at(-1)!
    battle.units.push(Object.assign(structuredClone(hidden), { id: 1999, x: 13, y: 10, revealed: false, engaged: false }, kind))
    return battle
  }
  const plain = lurking({})
  const kinds = [{ kind: 'burster', hp: 1 }, { kind: 'psion', hp: 1, armor: 9 }, { resists: ['burn', 'chill'], effects: ['thorns', 'plates'] }, { boss: true, target: true, burn: 5, chill: 2, mark: 4, frozen: true, cluster: 0 }, { kind: 'feeder', stats: { ...plain.units[1].stats, move: 4, damage: 9 } }]
  for (const kind of kinds) {
    const other = lurking(kind)
    const theirs = plays(other)
    for (const { index, target, to, name } of plays(plain)) {
      theirs.next()
      const p = preview(plain, index, target, to)
      expect(preview(other, index, target, to), name).toEqual(p)
      expect(JSON.stringify(p), name).not.toContain('1999')
    }
  }
})

test('a card that cannot be played previews nothing', () => {
  const battle = lay(boards.open)
  battle.pile.hand = [{ id: 'barrage', level: 1 }, { id: 'ignite', level: 1 }]
  expect(preview(battle, 0, null)).toBeNull()
  expect(preview(battle, 0, 4242)).toBeNull()
  expect(preview(battle, 1, null)).toBeNull()
  battle.energy = 0
  expect(preview(battle, 0, 1000)).toBeNull()
})

test('a card that moves the hero previews the aliens its tile puts in reach: who strikes this turn, and who closes in to strike the next', () => {
  const battle = lay(boards.far)
  battle.pile.hand = [{ id: 'advance', level: 1 }]
  const shooter = battle.units.find((u) => u.side === 'alien')!
  battle.units = battle.units.filter((u) => u.side === 'human' || u === shooter)
  Object.assign(shooter, { x: 15, y: 10, stats: { ...shooter.stats, range: 2, move: 3, damage: 4 } })
  battle.intents = intents(battle)
  const hero = battle.units.find((u) => u.side === 'human')!
  const ends = destinations(battle, battle.pile.hand[0])
  const near = ends.find((t) => t.x === 13 && t.y === 10)!
  const mid = ends.find((t) => t.x === 11 && t.y === 10)!
  expect(preview(battle, 0, null, near)!.strikes.map((s) => s.id)).toEqual([shooter.id])
  const p = preview(battle, 0, null, mid)!
  expect(p.strikes).toEqual([])
  expect(p.closing.map((s) => s.id)).toEqual([shooter.id])
  // It does as the preview says: no shot this turn, then its move brings the hero in reach.
  const { battle: after } = playedOut(battle, 0, null, mid)
  endTurn(after)
  while (after.stage === 'enemy') stepBattle(after)
  stepBattle(after)
  const moved = after.units.find((u) => u.id === shooter.id)!
  expect({ x: moved.x, y: moved.y }).toEqual(p.closing[0].from)
  expect(hero.hp).toBe(after.units.find((u) => u.side === 'human')!.hp)
})
