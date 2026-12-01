// The stacks and counts a unit's token shows over its health: burn, chill, numbness, marks, Might, kept armor, a combo, exposure, the next every-Nth.
import { CADENCE, type Battle, type Unit } from '../core/battle'
import { awaiting } from '../core/combat'
import { has } from '../core/fighters'
import { slotsAt } from '../core/turn'
import { CanvasTexture, Sprite as Billboard, SpriteMaterial } from 'three'
import { css } from './shapes'
import { COLOR } from './palette'

/** A badge: a short word and the colour of its pill. */
export interface Badge {
  text: string
  color: number
}

export const BURN = 0xff7a1a
export const CHILL = 0x7fd6ff
const MIGHT = 0xe8433a
const MARK = 0xd36bff
const COUNT = 0xb8c0cc

const AIM = 0xffd84d
const INTENT = 0xff5a5a

/** What an alien's intent reads as over it: the damage it means to deal and to whom, a power by name, a move, or nothing while stunned. */
function intentOf(battle: Battle, unit: Unit): Badge | null {
  const intent = battle.intents.find((i) => i.id === unit.id)
  if (!intent) return null
  if (intent.kind === 'attack') return { text: `⚔ ${intent.damage}${battle.units.find((u) => u.id === intent.target)?.civilian ? ' civ' : ''}`, color: INTENT }
  if (intent.kind === 'ability') return { text: unit.kind === 'psion' ? '✦ Panic' : '✦ Hatch', color: MARK }
  if (intent.kind === 'stunned') return { text: '💫', color: COUNT }
  return { text: '➜ move', color: COUNT }
}

/** What `unit` has built this battle, as badges, its intent or Block first in `battle`; none for a unit with nothing. */
export function badges(unit: Unit, battle?: Battle): Badge[] {
  const out: Badge[] = []
  const intent = battle && intentOf(battle, unit)
  if (intent) out.push(intent)
  if (unit.block) out.push({ text: `🛡${unit.block}`, color: CHILL })
  if (unit.burn > 0) out.push({ text: `🔥${unit.burn}`, color: BURN })
  if (unit.frozen) out.push({ text: 'ICE', color: CHILL })
  else if (unit.chill > 0) out.push({ text: `❄️${unit.chill}`, color: CHILL })
  if (unit.numb > 0) out.push({ text: 'NUMB', color: COLOR.cancel })
  if (unit.mark > 0) out.push({ text: `🎯${unit.mark}`, color: MARK })
  if (unit.might > 0) out.push({ text: `⚔️${unit.might}`, color: MIGHT })
  if (unit.exposed > 0) out.push({ text: '!', color: MIGHT })
  if (has(unit, 'cadence')) out.push({ text: `${unit.hits % CADENCE}/${CADENCE}`, color: COUNT })
  return out
}

/** On the player's turn, the cards of the hand that would hit `unit`, by their slots. */
export function aimBadge(battle: Battle, unit: Unit): Badge[] {
  if (unit.side !== 'alien' || !awaiting(battle)) return []
  const slots = slotsAt(battle, unit.id)
  return slots.length > 0 ? [{ text: `⌖ ${slots.join(' ')}`, color: AIM }] : []
}

/** Screen pixels a pill stands high, the gap between pills, and the board's size, which holds two rows. */
const PILL = 19
const GAP = 3
const BOARD = { wide: 150, high: 2 * PILL + GAP }
const RES = 2

/** How high over a unit's feet its badges sit, in picture pixels at a soldier's size. */
export const BADGE_UP = 64

/** A unit's badges as a board over its head that keeps its size on screen however far the camera stands. */
export interface BadgeBoard {
  board: Billboard
  redraw(marks: Badge[]): void
  /** Sizes it for a camera of `fov` degrees, each frame, as the camera zooms. */
  fit(fov: number): void
  dispose(): void
}

export function badgeBoard(): BadgeBoard {
  const canvas = document.createElement('canvas')
  canvas.width = BOARD.wide * RES
  canvas.height = BOARD.high * RES
  const g = canvas.getContext('2d')!
  const texture = new CanvasTexture(canvas)
  const board = new Billboard(new SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false }))
  board.center.set(0.5, 0)
  board.renderOrder = 5
  return {
    board,
    fit(fov) {
      // Without size attenuation a billboard's scale is in units of the view at distance 1.
      const perUnit = innerHeight / (2 * Math.tan((fov * Math.PI) / 360))
      board.scale.set(BOARD.wide / perUnit, BOARD.high / perUnit, 1)
    },
    redraw(marks) {
      g.setTransform(RES, 0, 0, RES, 0, 0)
      g.clearRect(0, 0, BOARD.wide, BOARD.high)
      g.font = 'bold 14px sans-serif'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      const widths = marks.map((m) => Math.ceil(g.measureText(m.text).width) + 8)
      const rows: number[][] = []
      widths.forEach((w, i) => {
        const row = rows.at(-1)
        if (row && row.reduce((sum, j) => sum + widths[j] + GAP, w) <= BOARD.wide) row.push(i)
        else rows.push([i])
      })
      // The first row sits lowest, by the unit's head.
      rows.slice(0, 2).forEach((row, r) => {
        let x = (BOARD.wide - row.reduce((sum, j) => sum + widths[j], 0) - GAP * (row.length - 1)) / 2
        const y = BOARD.high - (r + 1) * PILL - r * GAP
        for (const j of row) {
          g.fillStyle = 'rgba(16, 20, 28, 0.88)'
          g.beginPath()
          g.roundRect(x, y, widths[j], PILL, 5)
          g.fill()
          g.strokeStyle = css(marks[j].color)
          g.lineWidth = 1.5
          g.stroke()
          g.fillStyle = css(marks[j].color)
          g.fillText(marks[j].text, x + widths[j] / 2, y + PILL / 2 + 1)
          x += widths[j] + GAP
        }
      })
      texture.needsUpdate = true
    },
    dispose: () => texture.dispose(),
  }
}
