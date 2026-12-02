// Units on the board: each one's picture with its health pips, and moving, squashing, fading and removing it.
import { CanvasTexture, CircleGeometry, GreaterDepth, Group, Mesh, MeshBasicMaterial, Sprite as Billboard, SpriteMaterial } from 'three'
import { ALIENS } from '../core/aliens'
import { type Battle, type Tile, type Unit } from '../core/battle'
import { CLASSES } from '../core/classes'
import type { Forecast, Range } from '../core/preview'
import { type Run } from '../core/run-state'
import { axes, DECAL_LIFT, picture, spot } from './camera'
import { drawAcid } from './marks'
import { ALIEN_LOOK, COLOR } from './palette'
import { css } from './shapes'
import { aimBadge, BADGE_UP, badgeBoard, badges, type Badge } from './badges'
import { ACROSS } from './space'
import type { Sprite, Stage } from './stage'

/** A health pip's size on screen, the step from one pip to the next, and the width of a row of ten. */
const PIP = 5
const PIP_STEP = 6
export const PIP_ROW = 10 * PIP_STEP - 1
/** Most health and armor shown as pips; more shows as a bar with the health left on it. */
const PIP_MAX = 20
/** A health bar's height, and an armor strip's above it. */
const BAR = { hp: 8, armor: 3 }
/** A unit's picture, in screen pixels about its feet, and the pixels per one drawn, for a crisp edge. */
const BODY = { left: 36, up: 100, down: 4 }
const BODY_RES = 2
/** How strongly a unit's picture shows through whatever stands in front of it. */
const GHOST = 0.5

/** The letter over a unit that is no soldier: its kind's initial, C for a commander, nothing for a boss or civilian. */
export const letter = (unit: Unit) => (unit.target ? 'C' : unit.boss || !unit.kind ? '' : ALIENS[unit.kind].name[0])

/** A health bar above a unit's feet: health left of `maxHp` with temp HP after it, armor left of `maxArmor` a strip above, and the health left written on it. */
function drawBar(g: CanvasRenderingContext2D, ally: boolean, hp: number, maxHp: number, armor: number, maxArmor: number, temp: number): void {
  const left = -PIP_ROW / 2
  const top = -38 + PIP - BAR.hp
  const fill = (color: number, x: number, y: number, w: number, h: number) => {
    g.fillStyle = css(color)
    g.fillRect(x, y, w, h)
  }
  fill(ally ? COLOR.allyLost : COLOR.enemyLost, left, top, PIP_ROW, BAR.hp)
  const shown = Math.min(1, hp / maxHp) * PIP_ROW
  fill(ally ? COLOR.allyHp : COLOR.enemyHp, left, top, shown, BAR.hp)
  if (temp > 0) fill(COLOR.temp, left + shown, top, Math.min(PIP_ROW - shown, (temp / maxHp) * PIP_ROW), BAR.hp)
  if (armor > 0) fill(COLOR.hit, left, top - BAR.armor - 1, (armor / Math.max(armor, maxArmor)) * PIP_ROW, BAR.armor)
  g.font = 'bold 8px sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineWidth = 2
  g.strokeStyle = css(0x10141c)
  g.strokeText(String(hp), 0, top + BAR.hp / 2 + 0.5)
  g.fillStyle = '#fff'
  g.fillText(String(hp), 0, top + BAR.hp / 2 + 0.5)
}

/** What of a unit's health, armor and temp HP a play takes or gives, as it flashes. */
const FLASH = { lost: 0xffffff, gained: 0x9dffb8 }

/** Lights, on a picture like a unit's, the part of its health, armor and temp HP that `changes` take or give: solid what is sure, outlined what luck may. */
export function drawChunks(unit: Unit, changes: Forecast['changes'], skull: 'sure' | 'maybe' | null): HTMLCanvasElement {
  const { canvas, g } = pictureOf()
  const { hp: maxHp, armor: maxArmor } = unit.stats
  const barred = maxHp + maxArmor > PIP_MAX
  /** Lights the points `a` to `b` of a number that starts `at` points in; on a bar, `per` pixels a point. */
  const stretch = (a: number, b: number, sure: boolean, color: number, at: number, top: number, high: number, per: number) => {
    if (b <= a) return
    g.fillStyle = css(color)
    g.strokeStyle = css(color)
    g.lineWidth = 1.5
    const rect = (x: number, y: number, w: number, h: number) => (sure ? g.fillRect(x, y, w, h) : g.strokeRect(x + 0.75, y + 0.75, Math.max(1, w - 1.5), h - 1.5))
    if (barred) return rect(-PIP_ROW / 2 + (at + a) * per, top, Math.min(PIP_ROW - (at + a) * per, (b - a) * per), high)
    for (let i = at + a; i < at + b; i++) rect(-PIP_ROW / 2 + (i % 10) * PIP_STEP, -38 - Math.floor(i / 10) * PIP_STEP, PIP, PIP)
  }
  const lay = (range: Range | undefined, at: number, top: number, high: number, per: number) => {
    if (!range) return
    const { now, min, max } = range
    const part = (a: number, b: number, sure: boolean, color: number) => stretch(a, b, sure, color, at, top, high, per)
    part(max, now, true, FLASH.lost)
    part(min, Math.min(now, max), false, COLOR.crit)
    part(now, min, true, FLASH.gained)
    part(Math.max(now, min), max, false, FLASH.gained)
  }
  const top = -38 + PIP - BAR.hp
  lay(changes.hp, 0, top, BAR.hp, PIP_ROW / maxHp)
  lay(changes.armor, barred ? 0 : maxHp, top - BAR.armor - 1, BAR.armor, PIP_ROW / Math.max(1, maxArmor, unit.armor, changes.armor?.max ?? 0))
  lay(changes.temp, barred ? unit.hp : maxHp + unit.armor, top, BAR.hp, PIP_ROW / maxHp)
  if (skull) {
    g.font = `${skull === 'sure' ? 26 : 18}px sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineWidth = 4
    g.strokeStyle = '#10141c'
    g.strokeText('☠', 0, -16)
    g.fillStyle = css(skull === 'sure' ? FLASH.lost : COLOR.crit)
    g.fillText('☠', 0, -16)
  }
  return canvas
}

/** A picture of a sprite's unit alone, outlined so it stands out from the ground. */
export function drawGhost(sprite: Sprite): HTMLCanvasElement {
  const { canvas, g } = pictureOf()
  g.shadowColor = '#fff'
  g.shadowBlur = 7
  for (let i = 0; i < 3; i++) sprite.figure(g)
  return canvas
}

/** An empty picture, its origin at a unit's feet. */
function pictureOf(): { canvas: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = 2 * BODY.left * BODY_RES
  canvas.height = (BODY.up + BODY.down) * BODY_RES
  const g = canvas.getContext('2d')!
  g.setTransform(BODY_RES, 0, 0, BODY_RES, BODY.left * BODY_RES, BODY.up * BODY_RES)
  return { canvas, g }
}

/** `picture` the size of a sprite's, shown over whatever stands before it. */
export function phantom(sprite: Sprite, picture: HTMLCanvasElement, color = 0xffffff): Billboard {
  const board = new Billboard(new SpriteMaterial({ map: new CanvasTexture(picture), color, transparent: true, depthTest: false, depthWrite: false }))
  board.center.copy(sprite.body.center)
  board.scale.copy(sprite.body.scale)
  return board
}

/** Stands a sprite on a tile. */
export function place(s: Stage, sprite: Sprite, tile: Tile): void {
  sprite.tile = tile
  const p = spot(tile.x, tile.y)
  sprite.node.position.set(p.x, p.y, p.z)
  sprite.at = s.toWorld(tile.x, tile.y)
}

/** Moves a sprite's feet off its tile to `at` in the camera's picture, as a lunge, knockback or fall does. */
export function shift(s: Stage, sprite: Sprite, at: Tile): void {
  const p = spot(sprite.tile.x, sprite.tile.y)
  const home = picture(p, s.camera.yaw)
  const { right, up } = axes(s.camera.yaw)
  sprite.node.position.set(p.x, p.y, p.z).addScaledVector(right, (at.x - home.x) / ACROSS).addScaledVector(up, -(at.y - home.y) / ACROSS)
  sprite.at = at
}

/** Stretches a sprite's picture by `wide` across and `high` up, as a blow squashes it. */
export function squash(sprite: Sprite, wide: number, high: number): void {
  const size = (sprite.scale * BODY_RES) / ACROSS
  sprite.body.scale.set((2 * BODY.left * size * wide) / BODY_RES, ((BODY.up + BODY.down) * size * high) / BODY_RES, 1)
}

export function fade(sprite: Sprite, alpha: number): void {
  ;(sprite.body.material as SpriteMaterial).opacity = alpha
  ;(sprite.ghost.material as SpriteMaterial).opacity = GHOST * alpha
  ;(sprite.shadow.material as MeshBasicMaterial).opacity = 0.4 * alpha
}

/** The faintest and fullest a cloaked unit shows as it shimmers. */
const CLOAK_ALPHA = [0.25, 0.55]

/** Cloaks a sprite or uncloaks it: cloaked, it shows tinted and faint, and shimmers each frame. */
export function cloakLook(sprite: Sprite, on: boolean): void {
  sprite.cloaked = on
  ;(sprite.body.material as SpriteMaterial).color.set(on ? COLOR.cloak : 0xffffff)
  if (!on) fade(sprite, 1)
}

/** A cloaked sprite's opacity at `now` ms, flickering between faint and fuller. */
export function shimmer(sprite: Sprite, now: number): void {
  const [low, high] = CLOAK_ALPHA
  fade(sprite, low + (high - low) * (0.5 + 0.5 * Math.sin(now / 140 + sprite.tile.x)) * (0.75 + 0.25 * Math.sin(now / 37)))
}

/** A unit's health, armor, temp HP and badges in the battle; none once it is gone. */
export const vitals = (battle: Battle, id: number): [number, number, number, Badge[]] => {
  const unit = battle.units.find((u) => u.id === id)
  return [unit?.hp ?? 0, unit?.armor ?? 0, unit?.temp ?? 0, unit ? badges(unit, battle) : []]
}

/**
 * `letter` is the initial of a soldier's class. Its health and armor show as
 * pips, one each, ten to a row, rows stacking upward: health left in green on an ally and red on an enemy, health
 * lost in a dark shade of it, then armor in yellow, then temp HP in pale blue. Past PIP_MAX they show as a bar in
 * those colors, health left written on it, armor a strip above. Above them its badges: the stacks and counts it has built.
 */
export function create(s: Stage, unit: Unit, letter = ''): Sprite {
  const { canvas, g } = pictureOf()
  const texture = new CanvasTexture(canvas)
  const body = new Billboard(new SpriteMaterial({ map: texture, transparent: true, depthWrite: false }))
  body.center.set(0.5, BODY.down / (BODY.up + BODY.down))
  // Drawn only where terrain hides the unit, so it shows through cliffs, props and walls, as XCOM's do.
  const ghost = new Billboard(new SpriteMaterial({ map: texture, transparent: true, depthWrite: false, depthFunc: GreaterDepth, opacity: GHOST }))
  ghost.center.copy(body.center)
  ghost.renderOrder = 2
  body.add(ghost)
  const shadow = new Mesh(new CircleGeometry(14 / ACROSS, 20).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false }))
  shadow.position.y = DECAL_LIFT * 2
  const node = new Group()
  node.add(shadow, body)
  const color = unit.boss || unit.target ? COLOR.boss : unit.civilian ? COLOR.civilian : unit.kind ? ALIEN_LOOK[unit.kind].color : COLOR.human
  const barred = unit.stats.hp + unit.stats.armor > PIP_MAX
  const maxHp = unit.stats.hp
  const ally = unit.side === 'human'
  /** The unit itself, with neither health nor badges. */
  const figure = (g: CanvasRenderingContext2D) => {
    g.fillStyle = css(color)
    g.beginPath()
    // A civilian crouches low and wide.
    if (unit.civilian) g.roundRect(-14, -22, 28, 22, 10)
    else g.roundRect(-9, -30, 18, 30, 6)
    g.fill()
    if (letter) {
      g.fillStyle = css(0x10141c)
      g.font = 'bold 13px sans-serif'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(letter, 0, -17)
    }
  }
  const marks = badgeBoard()
  node.add(marks.board)
  const sprite: Sprite = {
    node,
    body,
    ghost,
    shadow,
    tile: unit,
    at: { x: 0, y: 0 },
    scale: unit.boss ? 1.6 : unit.target ? 1.3 : unit.kind ? ALIEN_LOOK[unit.kind].scale : 1,
    ally,
    cloaked: false,
    marks,
    figure,
    drawn: [unit.hp, unit.armor, unit.temp ?? 0],
    drawHp(hp, armor, temp = 0, badges = []) {
      sprite.drawn = [hp, armor, temp]
      g.setTransform(BODY_RES, 0, 0, BODY_RES, BODY.left * BODY_RES, BODY.up * BODY_RES)
      g.clearRect(-BODY.left, -BODY.up, 2 * BODY.left, BODY.up + BODY.down)
      figure(g)
      if (barred) drawBar(g, ally, Math.max(hp, 0), maxHp, armor, unit.stats.armor, temp)
      const lost = maxHp - Math.max(hp, 0)
      const colors = [...Array(Math.max(hp, 0)).fill(ally ? COLOR.allyHp : COLOR.enemyHp), ...Array(Math.max(lost, 0)).fill(ally ? COLOR.allyLost : COLOR.enemyLost), ...Array(armor).fill(COLOR.hit), ...Array(temp).fill(COLOR.temp)]
      if (!barred) colors.forEach((c, i) => {
        g.fillStyle = css(c)
        g.fillRect(-PIP_ROW / 2 + (i % 10) * PIP_STEP, -38 - Math.floor(i / 10) * PIP_STEP, PIP, PIP)
      })
      marks.redraw(badges)
      texture.needsUpdate = true
    },
  }
  node.scale.setScalar(1)
  marks.board.position.y = (BADGE_UP * sprite.scale) / ACROSS
  shadow.scale.setScalar(sprite.scale)
  squash(sprite, 1, 1)
  s.units.add(node)
  s.sprites.set(unit.id, sprite)
  place(s, sprite, { x: unit.x, y: unit.y })
  sprite.drawHp(unit.hp, unit.armor, unit.temp, badges(unit))
  return sprite
}

export function remove(s: Stage, id: number): void {
  const sprite = s.sprites.get(id)
  if (!sprite) return
  s.units.remove(sprite.node)
  ;(sprite.body.material as SpriteMaterial).map?.dispose()
  sprite.marks.dispose()
  s.sprites.delete(id)
}

/** Makes the sprites match the battle exactly. */
export function sync(s: Stage, run: Run, battle: Battle): void {
  drawAcid(s, battle)
  const visible = battle.units.filter((u) => u.revealed)
  const live = new Set(visible.map((u) => u.id))
  for (const id of [...s.sprites.keys()]) if (!live.has(id)) remove(s, id)
  for (const unit of visible) {
    const soldier = unit.soldier === run.hero.id ? run.hero : undefined
    const sprite = s.sprites.get(unit.id) ?? create(s, unit, soldier?.cls ? CLASSES[soldier.cls].name[0] : letter(unit))
    place(s, sprite, { x: unit.x, y: unit.y })
    cloakLook(sprite, !!unit.cloaked)
    fade(sprite, 1)
    stand(sprite, battle, unit)
  }
}

/** Draws a unit's picture and badges as the battle has it. */
export const stand = (sprite: Sprite, battle: Battle, unit: Unit) => sprite.drawHp(unit.hp, unit.armor, unit.temp, [...aimBadge(battle, unit), ...badges(unit, battle)])
