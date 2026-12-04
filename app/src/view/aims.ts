// Dashed lines on the ground from each alien that will strike the hero to where the hero stands.
import type { MeshBasicMaterial } from 'three'
import type { Battle, Tile } from '../core/battle'
import { awaiting } from '../core/combat'
import { heroOf } from '../core/turn'
import { COUNT, INTENT } from './badges'
import { DECAL_LIFT, spot } from './camera'
import { empty, Shapes, type Point3 } from './shapes'
import { ACROSS } from './space'
import type { Stage } from './stage'

/** World units of each dash and the gap after it; screen pixels a line is wide at a soldier's size. */
const DASH = 0.22
const GAP = 0.14
const WIDE = 3

/** A dashed line on the ground from `from` to `to`, stopping short of both units' feet. */
export function aimLine(shapes: Shapes, from: Tile, to: Tile, color = INTENT, alpha = 0.85): void {
  const lift = (t: Tile): Point3 => ({ ...spot(t.x, t.y), y: spot(t.x, t.y).y + DECAL_LIFT * 5 })
  const [a, b] = [lift(from), lift(to)]
  const len = Math.hypot(b.x - a.x, b.z - a.z)
  const at = (d: number): Point3 => ({ x: a.x + ((b.x - a.x) * d) / len, y: a.y + ((b.y - a.y) * d) / len, z: a.z + ((b.z - a.z) * d) / len })
  for (let d = 0.3; d < len - 0.3; d += DASH + GAP) shapes.band(at(d), at(Math.min(d + DASH, len - 0.3)), WIDE / ACROSS, color, alpha)
  shapes.disc(b.x, b.z, b.y, 0.12, 0.12, color, alpha)
}

/** Replaces `layer` with `shapes`, drawn over the ground and the units' feet. */
export function layOver(layer: Stage['aims'], shapes: Shapes): void {
  empty(layer)
  const { mesh } = shapes.build(true)
  Object.assign(mesh.material as MeshBasicMaterial, { transparent: true, depthTest: false, depthWrite: false })
  mesh.renderOrder = 2
  layer.add(mesh)
}

/** On the hero's turn, a line from each alien whose intent strikes the hero; for one that charges, its run grey first. Its board says for how much. */
export function drawAims(s: Stage, battle: Battle): void {
  const shapes = new Shapes()
  const hero = heroOf(battle)
  const on = hero && battle.phase === 'battle' && awaiting(battle) ? battle.intents.filter((i) => i.kind === 'attack' && i.target === hero.id) : []
  s.aimed = on.flatMap((i) => {
    const alien = battle.units.find((u) => u.id === i.id)
    if (!alien) return []
    if (i.from) aimLine(shapes, alien, i.from, COUNT, 0.7)
    aimLine(shapes, i.from ?? alien, hero!)
    return [alien.id]
  })
  layOver(s.aims, shapes)
}
