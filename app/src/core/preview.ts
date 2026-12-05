// What playing a card would do, read off playing it on copies of the battle: one without luck, others with each stroke of it.
import { BASE_STATS, FRESH, GRID, type Battle, type Tile, type Unit } from './battle'
import { amount, movesHero } from './cards'
import { stepBattle } from './combat'
import type { GameEvent } from './combat-event'
import { charges, onTile } from './fighters'
import { walks } from './grid'
import type { Label } from './sources'
import { heroOf, hitTiles, intents, targetsOf, whyNot, type Intent } from './turn'
import { fightPath, walk } from './pathing'

/** The numbers of a unit a preview tells, flags as 0 or 1. */
export const TOLD = ['hp', 'armor', 'block', 'temp', 'burn', 'chill', 'frozen', 'mark', 'numb', 'panicked', 'might', 'aim', 'reach', 'suppressed', 'exposed', 'rooted', 'booming', 'cloaked'] as const
export type Told = (typeof TOLD)[number]

/** A number as it stands, as the play leaves it with no luck, and the least and most it may. */
export interface Range {
  now: number
  then: number
  min: number
  max: number
}

/** What befalls a unit besides its numbers: an effect acting on it, a fall off a ledge or over the edge, or an Impact. */
export type Note = Label | 'fall' | 'edge' | 'impact'

export type Fate = 'dead' | 'saved' | 'escaped'

/** What the play does to one unit. Whatever is not `sure` hangs on luck. */
export interface Forecast {
  id: number
  /** Each number the play changes or may. */
  changes: Partial<Record<Told, Range>>
  /** Where it ends, and the tiles it enters on the way, if it moves. */
  move: { to: Tile; path: Tile[]; sure: boolean } | null
  /** Other tiles luck may end it on. */
  strays: Tile[]
  /** How it leaves the battle, if it does or may. */
  gone: { how: Fate; sure: boolean } | null
  notes: { note: Note; sure: boolean }[]
}

/** A tile the play changes: what it hits, sets there, takes away or breaks. */
export interface Mark {
  kind: 'hit' | 'turret' | 'noTurret' | 'fire' | 'acid' | 'ice' | 'wreck'
  x: number
  y: number
  sure: boolean
}

/** An alien's attack on the hero, for `damage`; for one that charges or closes in, from the tile its move ends on. */
export interface Strike {
  id: number
  damage: number
  from?: Tile
}

export interface Preview {
  index: number
  target: number | null
  /** The tile the card moves the hero to. */
  to: Tile | null
  /** The aliens that strike the hero on their turn once the card is played, as the board then stands. */
  strikes: Strike[]
  /** For a card that moves the hero: the aliens with no shot that their next move brings in reach of it, before the hero's own move. */
  closing: Strike[]
  units: Forecast[]
  marks: Mark[]
  /** Each alien in view whose intent changes, and its intent then, unless it is gone. */
  intents: { id: number; now: Intent | null; then: Intent | null; sure: boolean }[]
  energy: Range
  /** Cards drawn. */
  drawn: number
  /** Whether luck has a part in it. */
  chance: boolean
}

/** The most plays tried to see what luck may do; past it the rarest strokes go untried. A play that breaks the ground works its routes out anew, so fewer are. */
const TRIES = 33
const TRIES_BREAKING = 6

/** Plain data copied through and through. */
function copied<T>(value: T): T {
  if (Array.isArray(value)) return (typeof value[0] === 'object' ? value.map(copied) : value.slice()) as T
  if (value === null || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, copied(v)])) as T
}

/** An alien unseen as the player knows it: a glow on its tile, which walks if it is in the fight. */
const glow = (unit: Unit): Unit => ({
  ...unit,
  ...FRESH,
  hp: 999,
  armor: 0,
  block: 0,
  temp: 0,
  stats: { ...BASE_STATS, hp: 999, move: Math.min(1, unit.stats.move) },
  cluster: 0,
  surprised: 0,
  charges: 0,
  stance: 'balanced',
  effects: [],
  spent: [],
  facing: undefined,
  rooted: 0,
  booming: 0,
  kind: null,
  boss: false,
  spawns: false,
  target: false,
  resists: [],
  panicked: false,
  moved: false,
  suppressed: 0,
  cooldown: 0,
  cloaked: 0,
  healed: undefined,
  primed: undefined,
})

const known = (unit: Unit) => unit.side === 'human' || unit.revealed

/** A copy of the battle holding only what the player knows, chance decided by `fate`. */
function copyOf(battle: Battle, fate: (chance: number) => boolean, routes: typeof walks): Battle {
  const copy: Battle = { ...copied({ ...battle, units: [] }), rng: 0, fate, waves: battle.waves.map(() => []) }
  copy.units = battle.units.map((u) => (known(u) ? copied(u) : glow(u)))
  // What is hidden of the draw pile is its order.
  copy.pile.draw = battle.pile.draw.map((c) => ({ ...c })).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : a.level - b.level))
  const walk = routes.get(battle)
  // Routes worked out on the battle hold on its copy, which adds its own apart.
  if (walk) walks.set(copy, { fixed: walk.fixed, graphs: new Map([...walk.graphs].map(([key, { into, fields }]) => [key, { into, fields: new Map(fields) }])) })
  return copy
}

/** What one play left. */
interface Outcome {
  battle: Battle
  events: GameEvent[]
  /** The units the player knew, as it left them. */
  units: Map<number, Unit>
  /** Rolls made. */
  rolls: number
}

function play(battle: Battle, index: number, target: number | null, to: Tile | null, lucky: (roll: number) => boolean, routes = walks): Outcome {
  let rolls = 0
  const copy = copyOf(battle, (chance) => chance >= 1 || (chance > 0 && lucky(rolls++)), routes)
  const units = new Map(copy.units.filter(known).map((u) => [u.id, u]))
  copy.queued = { index, target, to }
  const events = stepBattle(copy)
  return { battle: copy, events, units, rolls }
}

/** The battle as playing the card at `index` at `target`, moving the hero to `to`, leaves it on a copy holding only what the player knows, each chance decided by `fate`. */
export function playedOn(battle: Battle, index: number, target: number | null, to: Tile | null, fate: (chance: number) => boolean): Battle {
  const copy = copyOf(battle, fate, walks)
  copy.queued = { index, target, to }
  stepBattle(copy)
  return copy
}

/** The tiles whose ground, prop or walls differ. */
function broken(before: Battle, after: Battle): Omit<Mark, 'sure'>[] {
  const tiles: Omit<Mark, 'sure'>[] = []
  for (let t = 0; t < GRID * GRID; t++) {
    const kind = after.ground[t] !== before.ground[t] && after.ground[t] === 'ice' ? 'ice' : (['ground', 'props', 'bulk', 'north', 'west'] as const).some((of) => after[of][t] !== before[of][t]) ? 'wreck' : null
    if (kind) tiles.push({ kind, x: t % GRID, y: Math.floor(t / GRID) })
  }
  return tiles
}

/** The plays luck allows: the one without it first, then all of it, then each way it may strike, fewest strokes first. */
function outcomes(battle: Battle, index: number, target: number | null, to: Tile | null): Outcome[] {
  const out = [play(battle, index, target, to, () => false)]
  if (out[0].rolls === 0) return out
  const tries = broken(battle, out[0].battle).length > 0 ? TRIES_BREAKING : TRIES
  // On ground unbroken the routes the first play worked out hold for the rest.
  const known = walks.get(battle) ?? (tries === TRIES ? walks.get(out[0].battle) : undefined)
  const routes: typeof walks = known ? new WeakMap([[battle, known]]) : walks
  out.push(play(battle, index, target, to, () => true, routes))
  const ways = Array.from({ length: out[0].rolls }, (_, i) => [...Array<boolean>(i).fill(false), true])
  for (const way of ways) {
    if (out.length >= tries) break
    const one = play(battle, index, target, to, (roll) => way[roll] ?? false, routes)
    out.push(one)
    for (let i = way.length; i < one.rolls; i++) ways.push([...way, ...Array<boolean>(i - way.length).fill(false), true])
  }
  return out
}

const same = (a: Tile, b: Tile) => a.x === b.x && a.y === b.y
const tell = (unit: Unit, of: Told) => Math.max(0, Number(unit[of] ?? 0))

function rangeOf(now: number, after: number[]): Range {
  return { now, then: after[0], min: Math.min(...after), max: Math.max(...after) }
}

/** Effects that drive a unit: the harm they do is an Impact. */
const DRIVES: Label[] = ['thunder', 'shove', 'gravity', 'domino']

function notesOf(events: GameEvent[], id: number): Set<Note> {
  const out = new Set<Note>()
  for (const e of events) {
    if (e.type === 'fall' && e.id === id) out.add(e.drop === 'edge' ? 'edge' : 'fall')
    if (e.type === 'effect' && e.id === id) out.add(e.amount < 0 && DRIVES.includes(e.effect) ? 'impact' : e.effect)
  }
  return out
}

/** How the unit `id` left the battle, if it did. */
function fateOf(events: GameEvent[], id: number): Fate | null {
  for (const e of events) if ((e.type === 'death' || e.type === 'saved' || e.type === 'escaped') && e.id === id) return e.type === 'death' ? 'dead' : e.type
  return null
}

const pathOf = (events: GameEvent[], id: number): Tile[] => events.flatMap((e) => (e.type === 'move' && e.id === id ? e.path : e.type === 'fall' && e.id === id ? [e.to] : []))

function forecast(unit: Unit, all: Outcome[]): Forecast | null {
  const after = all.map((o) => o.units.get(unit.id)!)
  const changes: Forecast['changes'] = {}
  for (const of of TOLD) {
    const now = tell(unit, of)
    const range = rangeOf(now, after.map((u) => tell(u, of)))
    if (range.min !== now || range.max !== now) changes[of] = range
  }
  const settled = after.every((u) => same(u, after[0]))
  const move = same(after[0], unit) ? null : { to: { x: after[0].x, y: after[0].y }, path: pathOf(all[0].events, unit.id), sure: settled }
  const strays: Tile[] = []
  for (const u of after) if (!same(u, unit) && !same(u, after[0]) && !onTile(strays, u)) strays.push({ x: u.x, y: u.y })
  const fates = all.map((o) => fateOf(o.events, unit.id))
  const how = fates.find((f) => f !== null)
  const gone = how ? { how, sure: fates.every((f) => f === how) } : null
  const noted = all.map((o) => notesOf(o.events, unit.id))
  const notes = [...new Set(noted.flatMap((n) => [...n]))].map((note) => ({ note, sure: noted.every((n) => n.has(note)) }))
  if (Object.keys(changes).length === 0 && !move && strays.length === 0 && !gone && notes.length === 0) return null
  return { id: unit.id, changes, move, strays, gone, notes }
}

/** The tiles `after` the play that differ from before it, each once, by what became of them. */
function changed(before: Battle, after: Battle): Omit<Mark, 'sure'>[] {
  const added = (kind: Mark['kind'], was: Tile[], is: Tile[]) => is.filter((t) => !onTile(was, t)).map(({ x, y }) => ({ kind, x, y }))
  const tiles = [
    ...added('turret', before.turrets, after.turrets),
    ...added('noTurret', after.turrets, before.turrets),
    ...added('fire', before.fire, after.fire),
    ...added('acid', before.acid, after.acid),
  ]
  return [...tiles, ...broken(before, after)]
}

/** The tiles the card's area or line takes in, from where the hero stands once it has stepped. */
function struck(battle: Battle, index: number, target: number | null, { events }: Outcome): Tile[] {
  const card = battle.pile.hand[index]
  const hero = heroOf(battle)!
  const at = target === null ? targetsOf(battle, card)[0] : battle.units.find((u) => u.id === target)
  if (!at) return []
  const step = amount(card.id, card.level, 'move') + amount(card.id, card.level, 'jump') > 0 ? events.find((e) => e.type === 'move' && e.id === hero.id) : undefined
  const from = step?.type === 'move' ? step.path.at(-1)! : hero
  const beside = hitTiles(from, card, at)
  return beside.length > 0 ? [at, ...beside] : []
}

function marksOf(battle: Battle, index: number, target: number | null, all: Outcome[]): Mark[] {
  const marks = all.map((o) => changed(battle, o.battle))
  const has = (list: Omit<Mark, 'sure'>[], m: Omit<Mark, 'sure'>) => list.some((o) => o.kind === m.kind && same(o, m))
  const out: Mark[] = struck(battle, index, target, all[0]).map(({ x, y }) => ({ kind: 'hit', x, y, sure: true }))
  for (const m of marks.flat()) if (!has(out, m)) out.push({ ...m, sure: marks.every((list) => has(list, m)) })
  return out
}

const tilesKey = (i: Intent | null) => (i?.tiles ?? []).map((t) => `${t.x},${t.y}`).join(' ')
const likeIntent = (a: Intent | null, b: Intent | null) => a?.kind === b?.kind && a?.target === b?.target && a?.damage === b?.damage && !a?.from === !b?.from && tilesKey(a) === tilesKey(b)

function intentsOf(battle: Battle, all: Outcome[]): Preview['intents'] {
  return battle.units.filter((u) => u.side === 'alien' && u.revealed).flatMap((u) => {
    const of = (b: Battle) => b.intents.find((i) => i.id === u.id) ?? null
    const now = of(battle)
    // Those luck may kill have nothing to intend in the plays it kills them.
    const alive = all.filter((o) => fateOf(o.events, u.id) === null).map((o) => of(o.battle))
    if (alive.length === 0 || alive.every((then) => likeIntent(now, then))) return []
    return [{ id: u.id, now, then: alive[0], sure: alive.every((then) => likeIntent(then, alive[0])) }]
  })
}

const strikesOf = (battle: Battle, hero: Unit): Strike[] => battle.intents.flatMap((i) => (i.kind === 'attack' && i.target === hero.id ? [{ id: i.id, damage: i.damage ?? 0, ...(i.from && { from: i.from }) }] : []))

/**
 * The aliens of `after` that do not charge, with no shot at the hero, whose move next round, each in turn as the move
 * stage goes, brings it in reach; on a copy, which it leaves moved.
 */
function closing(after: Battle): Strike[] {
  const hero = heroOf(after)
  if (!hero) return []
  const before = new Set(strikesOf(after, hero).map((s) => s.id))
  const from = new Map<number, Tile>()
  for (const alien of after.units.filter((u) => u.side === 'alien' && u.engaged && u.revealed && u.hp > 0 && !charges(u) && !before.has(u.id))) {
    const path = fightPath(after, alien)
    if (path.length === 0) continue
    walk(after, alien, path, [])
    from.set(alien.id, { x: alien.x, y: alien.y })
  }
  return strikesOf({ ...after, intents: intents(after) }, hero).flatMap((s) => (from.has(s.id) ? [{ ...s, from: from.get(s.id) }] : []))
}

/** What playing the card at `index` of the hand at `target`, moving the hero to `to`, would do, telling no roll and nothing the player cannot know; null if it cannot be played so. */
export function preview(battle: Battle, index: number, target: number | null, to: Tile | null = null): Preview | null {
  if (battle.phase !== 'battle' || battle.stage !== 'play' || battle.queued || whyNot(battle, index, target, to) !== null) return null
  const all = outcomes(battle, index, target, to)
  const after = all[0].battle
  const hero = heroOf(after)
  // An alien the play would bring to light stays unknown.
  const seen = (s: Strike) => battle.units.some((u) => u.id === s.id && u.revealed)
  return {
    index,
    target,
    to,
    strikes: hero ? strikesOf(after, hero).filter(seen) : [],
    closing: movesHero(battle.pile.hand[index].id) ? closing(copyOf(after, () => false, walks)).filter(seen) : [],
    units: battle.units.filter(known).flatMap((u) => forecast(u, all) ?? []),
    marks: marksOf(battle, index, target, all),
    intents: intentsOf(battle, all),
    energy: rangeOf(battle.energy, all.map((o) => o.battle.energy)),
    drawn: all[0].battle.pile.hand.length - (battle.pile.hand.length - 1),
    chance: all.length > 1,
  }
}
