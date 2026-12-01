// What the card in hand would do, shown on the board before it is played: ghosts where units end, the health they lose, their stacks and intents after, and the tiles changed.
import type { MeshBasicMaterial, Sprite as Billboard } from 'three'
import type { Battle, Tile, Unit } from '../core/battle'
import type { Forecast, Mark, Note, Preview, Range, Told } from '../core/preview'
import { cancelOf, QUANTITIES } from '../core/quantities'
import { sourceName } from '../core/source-names'
import { srcOf } from '../core/sources'
import { AIM, BURN, CHILL, COUNT, INTENT, intentBadge, MARK, MIGHT, type Badge } from './badges'
import { axes, DECAL_LIFT, onGridTile, spot } from './camera'
import { COLOR } from './palette'
import { empty, Shapes, type Point3 } from './shapes'
import { ACROSS, tall } from './space'
import { drawChunks, drawGhost, phantom, stand } from './sprites'
import { STANDOFF, type Sprite, type Stage } from './stage'

/** A unit's ghost, and where its middle shows in the window. */
export interface Ghost {
  id: number
  x: number
  y: number
}

/** How long a pulse takes, and how faint it gets. */
const PULSE_MS = 900
const FAINT = 0.45
const GHOST = 0.8
const GHOST_MAYBE = 0.4
const RISE = 18

/** Luck's mark on whatever hangs on it. */
const LUCK = QUANTITIES.crit.icon

interface Shown {
  battle: Battle
  preview: Preview
  ghosts: { id: number; at: Point3 }[]
  tick: () => void
}

const shown = new WeakMap<Stage, Shown>()

/** Shows `of` in place of what was shown; null shows nothing. */
export function foresee(s: Stage, of: Preview | null): void {
  const was = shown.get(s)
  if (was) {
    s.ticks.delete(was.tick)
    shown.delete(s)
    for (const part of s.preview.children) (part as Billboard).material.map?.dispose()
    empty(s.preview)
    for (const sprite of s.sprites.values()) sprite.marks.lift(0)
    for (const unit of was.battle.units) if (s.sprites.has(unit.id)) stand(s.sprites.get(unit.id)!, was.battle, unit)
  }
  const battle = s.shown
  if (!of || !battle) return
  const pulses: ((k: number) => void)[] = []
  const boards: { board: Billboard; at: () => Point3 }[] = []
  const ghosts: Shown['ghosts'] = []
  const ghost = (sprite: Sprite, id: number, at: Point3, alpha: number, color?: number) => {
    const board = phantom(sprite, drawGhost(sprite), color)
    board.renderOrder = 3
    s.preview.add(board)
    boards.push({ board, at: () => at })
    pulses.push((k) => (board.material.opacity = alpha * k))
    ghosts.push({ id, at })
  }
  const ground = new Shapes()
  for (const mark of of.marks) lay(ground, mark)
  for (const unit of battle.units) {
    const sprite = s.sprites.get(unit.id)
    if (!sprite) continue
    const forecast = of.units.find((f) => f.id === unit.id)
    sprite.marks.redraw(tell(battle, unit, of, forecast), 4)
    sprite.marks.board.renderOrder = forecast ? 6 : 5
    if (!forecast) continue
    const { move, strays } = forecast
    if (move) {
      trail(ground, unit, move.path, move.to, unit.side === 'human' ? COLOR.human : COLOR.crit, move.sure ? 0.9 : 0.4)
      ghost(sprite, unit.id, standing(unit, move.to), move.sure ? GHOST : GHOST_MAYBE)
    }
    for (const to of strays) ghost(sprite, unit.id, standing(unit, to), GHOST_MAYBE, COLOR.crit)
    const kill = forecast.gone?.how === 'dead' ? (forecast.gone.sure ? 'sure' : 'maybe') : null
    if (!kill && !forecast.changes.hp && !forecast.changes.armor && !forecast.changes.temp) continue
    const chunk = phantom(sprite, drawChunks(unit, forecast.changes, kill))
    // Over the boards too: one before the unit may hang across its health.
    chunk.renderOrder = 7
    s.preview.add(chunk)
    boards.push({ board: chunk, at: () => spot(sprite.tile.x, sprite.tile.y) })
    pulses.push((k) => (chunk.material.opacity = k))
  }
  const { mesh } = ground.build(true)
  const paint = mesh.material as MeshBasicMaterial
  Object.assign(paint, { transparent: true, depthTest: false, depthWrite: false })
  mesh.renderOrder = 2
  s.preview.add(mesh)
  pulses.push((k) => (paint.opacity = k))
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const tick = () => {
    const k = still.matches ? 1 : FAINT + (1 - FAINT) * (0.5 + 0.5 * Math.sin((performance.now() / PULSE_MS) * 2 * Math.PI))
    for (const pulse of pulses) pulse(k)
    const { back } = axes(s.camera.yaw)
    for (const { board, at } of boards) {
      const p = at()
      board.position.set(p.x, p.y, p.z).addScaledVector(back, STANDOFF)
    }
    spread(s)
  }
  tick()
  s.ticks.add(tick)
  shown.set(s, { battle, preview: of, ghosts, tick })
}

/** Raises each unit's board clear of those lower on the screen, so every one reads. */
function spread(s: Stage): void {
  const placed: { x: number; y: number; w: number; h: number }[] = []
  const boards = [...s.sprites.values()].filter((b) => b.marks.size.w > 0)
  const at = new Map(boards.map((b) => [b, s.onScreen({ ...b.node.position, y: b.node.position.y + b.marks.board.position.y })]))
  for (const sprite of boards.sort((a, b) => at.get(b)!.y - at.get(a)!.y)) {
    const { w, h } = sprite.marks.size
    const { x, y: foot } = at.get(sprite)!
    let y = foot
    for (const p of placed.toSorted((a, b) => b.y - a.y)) if (Math.abs(p.x - x) < (p.w + w) / 2 + 2 && y > p.y - p.h && y - h < p.y) y = p.y - p.h
    placed.push({ x, y, w, h })
    sprite.marks.lift(foot - y)
  }
}

/** Every tile a preview shows something on, and the hero's. */
export const tilesOf = (battle: Battle, of: Preview): Tile[] => [
  ...battle.units.filter((u) => (u.side === 'human' && !u.civilian) || of.units.some((f) => f.id === u.id) || of.intents.some((i) => i.id === u.id)),
  ...of.units.flatMap((f) => [...(f.move ? [f.move.to] : []), ...f.strays]),
  ...of.marks,
]

export function previewed(s: Stage): { preview: Preview; ghosts: Ghost[] } | null {
  const now = shown.get(s)
  if (!now) return null
  const k = s.scale()
  return {
    preview: now.preview,
    ghosts: now.ghosts.map(({ id, at }) => {
      const { x, y } = s.onScreen(at)
      return { id, x, y: y - RISE * k }
    }),
  }
}

/** Where a unit stands on `to`; past a lip, as high as where it stood. */
function standing(from: Tile, to: Tile): Point3 {
  const past = !onGridTile(to.x, to.y)
  const p = spot(to.x, to.y)
  return past ? { ...p, y: spot(from.x, from.y).y } : p
}

/** The path a unit takes, as a line along the ground to a ring on the tile it ends on. */
function trail(shapes: Shapes, from: Tile, path: Tile[], to: Tile, color: number, alpha: number): void {
  const lift = (p: Point3) => ({ ...p, y: p.y + DECAL_LIFT * 4 })
  const points = [from, ...path].map((t) => lift(standing(from, t)))
  for (let i = 1; i < points.length; i++) shapes.band(points[i - 1], points[i], 6 / ACROSS, color, alpha)
  const { x, y, z } = lift(standing(from, to))
  shapes.disc(x, z, y, 0.42, 0.42, color, alpha * 0.45)
}

const MARK_COLOR: Record<Mark['kind'], number> = { hit: COLOR.hit, turret: COLOR.turret, noTurret: COUNT, fire: COLOR.fire, acid: COLOR.acid, ice: CHILL, wreck: COUNT }

/** A tile the play changes, tinted; what it raises there stands on it. */
function lay(shapes: Shapes, { kind, x, y, sure }: Mark): void {
  const { y: h } = spot(x, y)
  const color = MARK_COLOR[kind]
  const alpha = (kind === 'hit' ? 0.3 : 0.5) * (sure ? 1 : 0.5)
  shapes.flat(x - 0.5, y - 0.5, x + 0.5, y + 0.5, h + DECAL_LIFT * 3, color, alpha)
  if (kind === 'ice') shapes.box(x - 0.45, y - 0.45, x + 0.45, y + 0.45, h, h + tall(26), color, 0.6)
  if (kind === 'turret') shapes.box(x - 0.14, y - 0.14, x + 0.14, y + 0.14, h, h + tall(10), color, 0.8)
  if (kind === 'fire') shapes.spike(x, y, h, 0.16, { x, y: h + tall(14), z: y }, color, 0.8)
  if (kind === 'noTurret' || kind === 'wreck')
    for (const d of [1, -1]) shapes.band({ x: x - 0.3, y: h + DECAL_LIFT * 4, z: y - 0.3 * d }, { x: x + 0.3, y: h + DECAL_LIFT * 4, z: y + 0.3 * d }, 4 / ACROSS, color, 0.9)
}

/** How each number a preview tells reads, in the order told; flags and spans of turns are words. */
const TELLS: [Told, string, number][] = [
  ['hp', '❤', COLOR.enemyHp],
  ['block', '🛡', CHILL],
  ['temp', '💙', COLOR.temp],
  ['armor', '⛨', COLOR.hit],
  ['burn', QUANTITIES.burn.icon, BURN],
  ['chill', QUANTITIES.chill.icon, CHILL],
  ['mark', QUANTITIES.mark.icon, MARK],
  ['might', '⚔️', MIGHT],
  ['aim', 'Aim ', AIM],
  ['reach', 'Range +', AIM],
]
const WORDS: [Told, string, number][] = [
  ['frozen', 'ICE', CHILL],
  ['panicked', '💫', COUNT],
  ['cloaked', 'Cloak', COLOR.cloak],
  ['suppressed', 'Weak', COUNT],
  ['exposed', 'Exposed', MIGHT],
  ['numb', 'NUMB', COLOR.cancel],
  ['booming', 'Charged', COLOR.booming],
  ['rooted', 'Root', COLOR.rooted],
]

/** Notes the board already tells another way: as a number, a flag or a ghost's path. */
const SEEN: Note[] = ['frozen', 'stun', 'thunder', 'shove', 'gravity', 'tether', 'domino', 'iceWall', 'frostbite', 'incendiary', 'freeze', 'ignite', 'snare', 'booming', 'topple']

const noteText = (note: Note): Badge => {
  if (note === 'fall') return { text: '⤓ Fall', color: COLOR.crit, loud: true }
  if (note === 'edge') return { text: '⤓ Edge', color: COLOR.crit, loud: true }
  if (note === 'impact') return { text: `${QUANTITIES.impact.icon} Impact`, color: COLOR.crit }
  const cancel = cancelOf(note)
  return cancel ? { text: `⚠ ${cancel.name}`, color: COLOR.cancel } : { text: sourceName(srcOf(note)), color: COUNT }
}

/** A number before and after, and how much less or more luck may leave. */
function change(icon: string, color: number, { now, then, min, max }: Range): Badge[] {
  const out: Badge[] = now !== then ? [{ text: `${icon}${now}→${then}`, color }] : []
  const luck = [then > min ? `−${then - min}` : '', max > then ? `+${max - then}` : ''].filter(Boolean).join('/')
  if (luck) out.push({ text: `${LUCK}${icon}${luck}`, color: COLOR.crit })
  return out
}

/** An intent that changes: struck through if it lands on the hero no more, loud if it does now. */
function intents(battle: Battle, unit: Unit, of: Preview): Badge[] {
  const turn = of.intents.find((i) => i.id === unit.id)
  const now = intentBadge(battle, unit)
  if (!turn) return now ? [now] : []
  const then = turn.then && intentBadge(battle, unit, turn.then)
  if (!turn.sure) return [...(now ? [now] : []), { text: `${LUCK}${then?.text ?? ''}`, color: COLOR.crit }]
  if (turn.then?.kind === 'attack') return [{ text: turn.now?.kind === 'attack' && turn.now.damage !== turn.then.damage ? `⚔ ${turn.now.damage}→${turn.then.damage}` : then!.text, color: INTENT, loud: turn.now?.kind !== 'attack' }]
  return [...(now && turn.now?.kind === 'attack' ? [{ ...now, struck: true }] : []), ...(then && !(turn.now?.kind === 'attack' && turn.then?.kind === 'move') ? [then] : [])]
}

/** What a unit's board says while `of` shows: its intent, and if the play touches it, what becomes of it. */
function tell(battle: Battle, unit: Unit, of: Preview, forecast?: Forecast): Badge[] {
  const dead = forecast?.gone?.how === 'dead'
  const intent = dead && forecast!.gone!.sure ? [] : intents(battle, unit, of)
  if (!forecast) return intent
  const { changes, gone, notes } = forecast
  const out: Badge[] = []
  if (gone) out.push(gone.how === 'dead' ? { text: gone.sure ? '☠ Kill' : `${LUCK}☠`, color: gone.sure ? INTENT : COLOR.crit, loud: gone.sure } : { text: gone.how === 'saved' ? 'Saved' : 'Lifts off', color: COLOR.heal, loud: true })
  if (!(dead && gone!.sure)) {
    for (const [of, icon, color] of TELLS) if (changes[of]) out.push(...change(icon, of === 'hp' && unit.side === 'human' ? COLOR.allyHp : color, changes[of]))
    out.push(...intent)
    for (const [of, text, color] of WORDS) {
      const range = changes[of]
      // A unit driven is always rooted: its ghost says so.
      if (!range || (of === 'panicked' && changes.frozen) || (of === 'rooted' && (forecast.move || forecast.strays.length > 0))) continue
      const [was, is] = [range.now > 0, range.then > 0]
      if (was !== is) out.push({ text, color, struck: was })
      else if (range.max > 0 !== was || range.min > 0 !== was) out.push({ text: `${LUCK}${text}`, color: COLOR.crit })
    }
  }
  for (const { note, sure } of notes.filter((n) => !SEEN.includes(n.note))) {
    const badge = noteText(note)
    out.push(sure ? badge : { text: `${LUCK}${badge.text}`, color: COLOR.crit })
  }
  return out
}
