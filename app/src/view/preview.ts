// What the card in hand would do, shown on the board before it is played: ghosts where units end, the health they lose, their stacks and intents after, and the tiles changed.
import { BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments, type MeshBasicMaterial, type Sprite as Billboard, type SpriteMaterial } from 'three'
import { isSoldier, type Battle, type Tile, type Unit } from '../core/battle'
import type { Forecast, Mark, Note, Preview, Range, Told } from '../core/preview'
import { knockWay } from '../core/knockback'
import { incoming } from '../core/turn'
import { cancelOf, QUANTITIES } from '../core/quantities'
import { sourceName } from '../core/source-names'
import { srcOf } from '../core/sources'
import { AIM, BADGE_UP, BURN, CHILL, COUNT, INTENT, incomingBadge, intentBadge, MARK, MIGHT, type Badge } from './badges'
import { axes, DECAL_LIFT, onGridTile, spot } from './camera'
import { COLOR } from './palette'
import { empty, Shapes, type Point3 } from './shapes'
import { ACROSS, tall } from './space'
import { drawChunks, drawGhost, fade, phantom, PIP_ROW, stand } from './sprites'
import { STANDOFF, type Sprite, type Stage } from './stage'
import { aimLine, dangerTile } from './aims'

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
/** How faint a unit the card leaves be shows. */
const ASIDE = 0.3
/** Screen pixels a board strays from over its unit before a line ties it back, and kept between boards. */
const TIED = 4
const GAP = 3

/** Luck's mark on whatever hangs on it. */
const LUCK = QUANTITIES.crit.icon

/** A box on the screen, in pixels. */
export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

interface Shown {
  battle: Battle
  preview: Preview
  ghosts: { id: number; at: Point3 }[]
  /** Where each unit's board shows. */
  boards: Map<number, Box>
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
    for (const sprite of s.sprites.values()) {
      sprite.marks.lift(0)
      ;(sprite.marks.board.material as SpriteMaterial).opacity = 1
      if (!sprite.cloaked) fade(sprite, 1)
    }
    for (const unit of was.battle.units) if (s.sprites.has(unit.id)) stand(s.sprites.get(unit.id)!, was.battle, unit)
  }
  const battle = s.shown
  s.aims.visible = !of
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
  const hero = battle.units.find(isSoldier)
  const touched = new Set([...of.units.map((f) => f.id), ...of.intents.map((i) => i.id), ...of.strikes.map((i) => i.id), ...of.closing.map((i) => i.id), ...(hero ? [hero.id] : [])])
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
    } else if (hero && forecast.notes.some((n) => n.note === 'impact')) wall(ground, unit, knockWay(battle, hero, unit) ?? { x: Math.sign(unit.x - hero.x), y: Math.sign(unit.y - hero.y) })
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
  // Wound-up blows stay shown, where the play leaves them.
  for (const i of battle.intents) {
    const turn = of.intents.find((c) => c.id === i.id)
    for (const t of (turn ? turn.then : i)?.tiles ?? []) dangerTile(ground, t)
  }
  if (hero) answer(ground, battle, hero, of)
  const { mesh } = ground.build(true)
  const paint = mesh.material as MeshBasicMaterial
  Object.assign(paint, { transparent: true, depthTest: false, depthWrite: false })
  mesh.renderOrder = 2
  s.preview.add(mesh)
  pulses.push((k) => (paint.opacity = k))
  const lines = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(new Float32Array(s.sprites.size * 6), 3))
  const ties = new LineSegments(lines, new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthTest: false, depthWrite: false }))
  ties.renderOrder = 4
  ties.frustumCulled = false
  s.preview.add(ties)
  const placed = new Map<number, Box>()
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const tick = () => {
    const k = still.matches ? 1 : FAINT + (1 - FAINT) * (0.5 + 0.5 * Math.sin((performance.now() / PULSE_MS) * 2 * Math.PI))
    for (const pulse of pulses) pulse(k)
    const { back } = axes(s.camera.yaw)
    for (const { board, at } of boards) {
      const p = at()
      board.position.set(p.x, p.y, p.z).addScaledVector(back, STANDOFF)
    }
    for (const [id, sprite] of s.sprites) {
      if (touched.has(id)) continue
      if (!sprite.cloaked) fade(sprite, ASIDE)
      ;(sprite.marks.board.material as SpriteMaterial).opacity = ASIDE
    }
    const ends = spread(s, touched, placed)
    const at = lines.getAttribute('position') as Float32BufferAttribute
    ;(at.array as Float32Array).set(ends)
    at.needsUpdate = true
    lines.setDrawRange(0, ends.length / 3)
  }
  tick()
  s.ticks.add(tick)
  shown.set(s, { battle, preview: of, ghosts, boards: placed, tick })
}

/**
 * Moves each unit's board to the nearest spot clear of the boards placed before it and of the units, those the card
 * touches first, lowest on the screen first. Fills `placed` with where each shows, and returns the world points of
 * the lines that tie a board moved off its unit back to it.
 */
function spread(s: Stage, touched: Set<number>, placed: Map<number, Box>): number[] {
  placed.clear()
  const k = s.scale()
  const units = k * ACROSS
  const { back, right, up } = axes(s.camera.yaw)
  const head = (sprite: Sprite) => {
    const { x, y, z } = sprite.node.position
    return { x, y: y + sprite.marks.board.position.y, z }
  }
  const bodies = [...s.sprites].map(([id, sprite]) => {
    const { x, y } = s.onScreen(sprite.node.position)
    const [w, h] = [(PIP_ROW / 2) * k * sprite.scale, BADGE_UP * k * sprite.scale]
    return { id, left: x - w, right: x + w, top: y - h, bottom: y }
  })
  const boards = [...s.sprites].filter(([, sprite]) => sprite.marks.size.w > 0).map(([id, sprite]) => ({ id, sprite, at: s.onScreen(head(sprite)) }))
  boards.sort((a, b) => Number(touched.has(b.id)) - Number(touched.has(a.id)) || b.at.y - a.at.y)
  const ties: number[] = []
  /** Each placed board's tie, from its unit to it. */
  const tied: { from: Tile; to: Tile }[] = []
  for (const { id, sprite, at } of boards) {
    const { w, h } = sprite.marks.size
    const boxAt = (dx: number, dy: number) => ({ left: at.x + dx - w / 2, right: at.x + dx + w / 2, top: at.y - dy - h, bottom: at.y - dy })
    const clash = (box: Box) => [...placed.values()].reduce((sum, b) => sum + overlap(box, b, GAP), 0)
    let best = { dx: 0, dy: 0, cost: Infinity }
    for (let dy = 0; dy <= 4 * h; dy += h / 2)
      for (const dx of [0, -1, 1, -2, 2, -3, 3, -4, 4].map((i) => (i * (w + GAP)) / 2)) {
        const box = boxAt(dx, dy)
        const off = Math.max(0, -box.left) + Math.max(0, box.right - innerWidth) + Math.max(0, -box.top)
        const tie = { from: at, to: { x: at.x + dx, y: at.y - dy } }
        const crossed = [...placed.values(), ...bodies.filter((b) => b.id !== id)].filter((b) => crosses(tie, b)).length + tied.filter((t) => crosses(t, box)).length
        const cost = 1e6 * clash(box) + 1e4 * off + 1e5 * crossed + 10 * bodies.reduce((sum, b) => sum + overlap(box, b, 0), 0) + Math.hypot(dx, dy)
        if (cost < best.cost) best = { dx, dy, cost }
      }
    sprite.marks.lift(best.dy, best.dx)
    placed.set(id, boxAt(best.dx, best.dy))
    tied.push({ from: at, to: { x: at.x + best.dx, y: at.y - best.dy } })
    if (Math.hypot(best.dx, best.dy) <= TIED) continue
    const from = head(sprite)
    const to = { x: from.x + (right.x * best.dx + up.x * best.dy) / units, y: from.y + (right.y * best.dx + up.y * best.dy) / units, z: from.z + (right.z * best.dx + up.z * best.dy) / units }
    for (const p of [from, to]) ties.push(p.x + back.x * STANDOFF, p.y + back.y * STANDOFF, p.z + back.z * STANDOFF)
  }
  return ties
}

/** Whether the line from `from` to `to` passes through `box`. */
const crosses = ({ from, to }: { from: Tile; to: Tile }, box: Box) =>
  Array.from({ length: 9 }, (_, i) => (i + 0.5) / 9).some((t) => {
    const [x, y] = [from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t]
    return x > box.left && x < box.right && y > box.top && y < box.bottom
  })

/** The area two boxes share, each grown by `gap` on every side. */
const overlap = (a: Box, b: Box, gap: number) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left) + 2 * gap) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) + 2 * gap)

/** Every tile a preview shows something on, and the hero's. */
export const tilesOf = (battle: Battle, of: Preview): Tile[] => [
  ...battle.units.filter((u) => [...of.strikes, ...of.closing].some((s) => s.id === u.id)),
  ...[...of.strikes, ...of.closing].flatMap((c) => c.from ?? []),
  ...battle.units.filter((u) => (u.side === 'human' && !u.civilian) || of.units.some((f) => f.id === u.id) || of.intents.some((i) => i.id === u.id)),
  ...of.units.flatMap((f) => [...(f.move ? [f.move.to] : []), ...f.strays]),
  ...of.marks,
]

export function previewed(s: Stage): { preview: Preview; ghosts: Ghost[]; boards: Box[] } | null {
  const now = shown.get(s)
  if (!now) return null
  const k = s.scale()
  return {
    preview: now.preview,
    ghosts: now.ghosts.map(({ id, at }) => {
      const { x, y } = s.onScreen(at)
      return { id, x, y: y - RISE * k }
    }),
    boards: [...now.boards.values()],
  }
}

/** The aliens' answer to the play: a line from each that strikes the hero to where the hero ends, after its run grey if it charges; for each closing in, its way to the tile its move ends on, and a fainter line on from there. */
function answer(shapes: Shapes, battle: Battle, hero: Unit, of: Preview): void {
  const end = (u: Tile & { id: number }) => of.units.find((f) => f.id === u.id)?.move?.to ?? u
  const at = end(hero)
  for (const { id, from } of of.strikes) {
    const alien = battle.units.find((u) => u.id === id)
    if (!alien) continue
    if (from) aimLine(shapes, end(alien), from, COUNT, 0.7)
    aimLine(shapes, from ?? end(alien), at)
  }
  for (const { id, from } of of.closing) {
    const alien = battle.units.find((u) => u.id === id)
    if (!alien || !from) continue
    aimLine(shapes, alien, from, COUNT, 0.7)
    aimLine(shapes, from, at, INTENT, 0.4)
  }
}

/** Where a unit stands on `to`; past a lip, as high as where it stood. */
function standing(from: Tile, to: Tile): Point3 {
  const past = !onGridTile(to.x, to.y)
  const p = spot(to.x, to.y)
  return past ? { ...p, y: spot(from.x, from.y).y } : p
}

/** A knock stopped at once: a line the way it was driven, to a bar across the side of its tile it hits. */
function wall(shapes: Shapes, unit: Tile, { x: dx, y: dy }: Tile): void {
  const { y: h } = spot(unit.x, unit.y)
  const at = (along: number, across: number) => ({ x: unit.x + dx * along - dy * across, y: h + DECAL_LIFT * 4, z: unit.y + dy * along + dx * across })
  shapes.band(at(0, 0), at(0.5, 0), 6 / ACROSS, COLOR.crit, 0.9)
  shapes.band(at(0.5, -0.4), at(0.5, 0.4), 10 / ACROSS, COLOR.crit, 0.9)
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

/** The damage the aliens' intents deal the hero now, and once the play is made. */
function incomingAfter(battle: Battle, hero: Unit, of: Preview): Badge[] {
  const then = battle.intents.flatMap((i) => {
    const turn = of.intents.find((t) => t.id === i.id)
    return !turn ? [i] : turn.then ? [turn.then] : []
  })
  const [a, b] = [incoming(battle.intents, hero), incoming(then, hero)]
  return a || b ? [incomingBadge(a, b)] : []
}

/** What a unit's board says while `of` shows: its intent, and if the play touches it, what becomes of it. */
function tell(battle: Battle, unit: Unit, of: Preview, forecast?: Forecast): Badge[] {
  const dead = forecast?.gone?.how === 'dead'
  const closer = of.closing.find((c) => c.id === unit.id)
  const now = dead && forecast!.gone!.sure ? [] : isSoldier(unit) ? incomingAfter(battle, unit, of) : intents(battle, unit, of)
  // One closing in says what it deals next turn in place of its move.
  const intent = closer ? [...now.filter((b) => b.text !== intentBadge(battle, unit, { id: unit.id, kind: 'move' })?.text), { text: `➜ ⚔ ${closer.damage}`, color: INTENT }] : now
  if (!forecast) return intent
  const { changes, gone, notes } = forecast
  const out: Badge[] = []
  if (gone) out.push(gone.how === 'dead' ? { text: gone.sure ? '☠ Kill' : `${LUCK}☠`, color: gone.sure ? INTENT : COLOR.crit, loud: gone.sure } : { text: gone.how === 'saved' ? 'Saved' : 'Lifts off', color: COLOR.heal, loud: true })
  if (!(dead && gone!.sure)) {
    for (const [of, icon, color] of TELLS) if (changes[of]) out.push(...change(icon, of === 'hp' && unit.side === 'human' ? COLOR.allyHp : color, changes[of]))
    out.push(...intent)
    for (const [of, text, color] of WORDS) {
      const range = changes[of]
      // A unit driven, or knocked into something, is always rooted: its ghost or the bar it hits says so.
      if (!range || (of === 'panicked' && changes.frozen) || (of === 'rooted' && (forecast.move || forecast.strays.length > 0 || notes.some((n) => n.note === 'impact')))) continue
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
