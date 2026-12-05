// The stacks and counts a unit's token shows over its health: burn, chill, numbness, marks, Might, kept armor, a combo, exposure, the next every-Nth.
import { CADENCE, isSoldier, type Battle, type Unit } from '../core/battle'
import { awaiting } from '../core/combat'
import { has } from '../core/fighters'
import { incoming, slotsAt } from '../core/turn'
import { CanvasTexture, Sprite as Billboard, SpriteMaterial } from 'three'
import { css } from './shapes'
import { COLOR } from './palette'

/** A badge: a short word and the colour of its pill. */
export interface Badge {
  text: string
  color: number
  /** Struck through: what will not be. */
  struck?: boolean
  /** Filled with its colour, to stand out. */
  loud?: boolean
}

export const BURN = 0xff7a1a
export const CHILL = 0x7fd6ff
export const MIGHT = 0xe8433a
export const MARK = 0xd36bff
export const COUNT = 0xb8c0cc

export const AIM = 0xffd84d
export const INTENT = 0xff5a5a

/** What an alien's intent reads as over it: the damage it means to deal and to whom, ➜ first if it charges, grey if its wound-up tiles hold no one; a wind-up, a power by name, a move, or nothing while stunned. */
export function intentBadge(battle: Battle, unit: Unit, intent = battle.intents.find((i) => i.id === unit.id)): Badge | null {
  if (!intent) return null
  if (intent.kind === 'attack' && intent.tiles && intent.target === undefined) return { text: `⚔ ${intent.damage}`, color: COUNT }
  if (intent.kind === 'attack') return { text: `${intent.from ? '➜ ' : ''}⚔ ${intent.damage}${battle.units.find((u) => u.id === intent.target)?.civilian ? ' civ' : ''}`, color: INTENT }
  if (intent.kind === 'prime') return { text: `${intent.from ? '➜ ' : ''}${unit.kind === 'lancer' ? '⌖ Set up' : '◎ Wind-up'}`, color: INTENT }
  if (intent.kind === 'ability') return { text: unit.kind === 'psion' ? '✦ Panic' : unit.kind === 'caller' ? '✦ Rally' : '✦ Hatch', color: MARK }
  if (intent.kind === 'stunned') return { text: '💫', color: COUNT }
  return { text: '➜ move', color: COUNT }
}

/** The damage the aliens' intents deal the hero next round, or `now`→`then` once a card is played. */
export const incomingBadge = (now: number, then = now): Badge => ({ text: now === then ? `⚠ ${now}` : `⚠ ${now}→${then}`, color: INTENT, loud: then > 0 })

/** What `unit` has built this battle, as badges, its intent or Block first in `battle`; none for a unit with nothing. */
export function badges(unit: Unit, battle?: Battle): Badge[] {
  const out: Badge[] = []
  const intent = battle && intentBadge(battle, unit)
  if (intent) out.push(intent)
  const hit = battle && isSoldier(unit) ? incoming(battle.intents, unit) : 0
  if (hit > 0) out.push(incomingBadge(hit))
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

/** Screen pixels a pill stands high, the gap between pills, the rows a board holds, and its size. */
const PILL = 19
const GAP = 3
const ROWS = 4
const BOARD = { wide: 150, high: ROWS * PILL + (ROWS - 1) * GAP }
const RES = 2

/** How high over a unit's feet its badges sit, in picture pixels at a soldier's size. */
export const BADGE_UP = 64

/** A unit's badges as a board over its head that keeps its size on screen however far the camera stands. */
export interface BadgeBoard {
  board: Billboard
  /** Draws `marks` in at most `most` rows. */
  redraw(marks: Badge[], most?: number): void
  /** Sizes it for a camera of `fov` degrees, each frame, as the camera zooms. */
  fit(fov: number): void
  /** Raises it `px` screen pixels from its place, and moves it `aside` to the right. */
  lift(px: number, aside?: number): void
  /** The screen pixels its pills take, up from its foot. */
  size: { w: number; h: number }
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
  const size = { w: 0, h: 0 }
  return {
    board,
    size,
    lift: (px, aside = 0) => void board.center.set(0.5 - aside / BOARD.wide, -px / BOARD.high),
    fit(fov) {
      // Without size attenuation a billboard's scale is in units of the view at distance 1.
      const perUnit = innerHeight / (2 * Math.tan((fov * Math.PI) / 360))
      board.scale.set(BOARD.wide / perUnit, BOARD.high / perUnit, 1)
    },
    redraw(marks, most = 2) {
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
      const kept = rows.slice(0, most)
      const wide = (row: number[]) => row.reduce((sum, j) => sum + widths[j], GAP * (row.length - 1))
      Object.assign(size, { w: Math.max(0, ...kept.map(wide)), h: kept.length * (PILL + GAP) })
      // The first row sits lowest, by the unit's head.
      kept.forEach((row, r) => {
        let x = (BOARD.wide - wide(row)) / 2
        const y = BOARD.high - (r + 1) * PILL - r * GAP
        for (const j of row) {
          const { text, color, struck, loud } = marks[j]
          g.fillStyle = loud ? css(color) : 'rgba(16, 20, 28, 0.88)'
          g.beginPath()
          g.roundRect(x, y, widths[j], PILL, 5)
          g.fill()
          g.strokeStyle = css(color)
          g.lineWidth = 1.5
          g.stroke()
          g.fillStyle = loud ? '#10141c' : css(color)
          g.fillText(text, x + widths[j] / 2, y + PILL / 2 + 1)
          if (struck) {
            g.fillStyle = 'rgba(16, 20, 28, 0.45)'
            g.fillRect(x, y, widths[j], PILL)
            g.fillStyle = '#fff'
            g.fillRect(x + 2, y + PILL / 2, widths[j] - 4, 1.5)
          }
          x += widths[j] + GAP
        }
      })
      texture.needsUpdate = true
    },
    dispose: () => texture.dispose(),
  }
}
