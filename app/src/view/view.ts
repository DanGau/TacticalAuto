// The battle view the UI drives: showing a run's battle, framing it, the intro's shots, and the player's camera.
import { BLAST_RADIUS, isSoldier, type Battle, type Tile } from '../core/battle'
import { awaiting } from '../core/combat'
import { distance } from '../core/grid'
import { heroOf } from '../core/turn'
import type { GameEvent } from '../core/combat-event'
import { srcOf } from '../core/sources'
import { overlaps, STAGGER } from '../core/pace'
import type { Run } from '../core/run-state'
import type { Frame } from '../ui/briefing'
import { drawTerrain } from './board'
import { aim, axes, bestTurn, clamped, closest, FIT, framing, HEIGHT, panned, picture, setHeights, settled, setRinged, spot, WIDTH, type Camera } from './camera'
import { installControls } from './controls'
import { callout, chest, effectCallout, shotCallout, sourceCallout, tagText } from './effects'
import { drawFog, drawMarks, drawSpots } from './marks'
import { COLOR, SOURCE } from './palette'
import { heroics, lessMotion, play, team } from './play'
import { ACROSS, TILE_H, TILE_W, YAW } from './space'
import { remove, sync } from './sprites'
import { CAMERA_MS, Stage } from './stage'
import { empty } from './shapes'
import type { Preview } from '../core/preview'
import { foresee, previewed, tilesOf, type Ghost } from './preview'

/** Screen pixels the landing panel takes from the bottom of the canvas. */
const PANEL = 230
/** Screen pixels kept clear around what is in play, which sits in the middle of the screen above the panel. */
const WHOLE_MARGIN = PANEL - 20

/** Picture pixels kept about what a lifted card touches, screen pixels it is raised for the boards over heads, and how near the screen's edge it may stand. */
const FOCUS = { x: 180, y: 170 }
const FOCUS_UP = 60
const EDGE = 50
/** Picture pixels kept about the fight a turn opens on. */
const WIDE = { x: 120, y: 120 }
/** Tiles from the hero within which an alien is part of its turn. */
const NEAR = 4

/** Screen pixels the hand takes from the bottom of the screen; before it shows, a guess. */
const handHeight = () => {
  const hand = document.getElementById('hand')
  return hand && !hand.hidden ? innerHeight - hand.getBoundingClientRect().top : innerHeight * 0.3
}
/** The share of the zoom it would get at which the camera is near enough to leave be. */
const NEAR_ENOUGH = 0.8
/** How much closer than the fight is framed the camera comes to it. */
const NEARER = 1.6

export interface View {
  canvas: HTMLCanvasElement
  /**
   * Shows the run's battle, which `events` produced. Animated, it follows the action with the camera, plays the
   * events, and resolves when they finish. Still, it draws the whole map at once and marks each shot with a line.
   * Aliens unrevealed are never drawn; before the landing, every alien but burrowers shows.
   * Once landed, fog darkens every tile no soldier sees.
   */
  show(run: Run, events: GameEvent[], animate: boolean): Promise<void>
  /** Resolves once every attack begun has finished. */
  settle(): Promise<void>
  /** Hides the landing while the intro plays, and shows it once it is done. */
  hideLanding(hidden: boolean): void
  /** The turn the deploy screen is seen at; given one, sets it. */
  turn(yaw?: number): number
  /** Jumps the camera to an intro frame. */
  cut(frame: Frame): void
  /** Glides the camera to an intro frame over `ms` along `ease`. */
  shoot(frame: Frame, ms: number, ease: (t: number) => number): Promise<void>
  /** Glides the camera to the deploy framing over `ms`. */
  frame(ms: number): Promise<void>
  /** The unit drawn under a point of the window, if any. */
  unitAt(x: number, y: number): number | null
  /** Where a unit drawn shows in the window, if it is. */
  placeOf(id: number): { x: number; y: number } | null
  /** Shows over the battle what a card would do; null takes it away. */
  preview(of: Preview | null): void
  /** Brings what a lifted card's preview shows, or the aliens an Any card may take and the tiles a card may move the hero to, in view above the bottom `panel` pixels of the screen, if it is not; null puts the camera back. */
  focus(on: { preview: Preview } | { ids: number[]; tiles?: Tile[] } | null, panel?: number): void
  /** Where each tile the camera last brought in view for a card shows in the window, and how wide a tile shows. */
  focused(): { at: Tile[]; tile: number }
  /** Lights the tiles a card may move the hero to, ringing the one chosen; none for an empty list. */
  spots(tiles: Tile[], on: Tile | null): void
  /** Of `among`, the tile drawn nearest a point of the window, within reach of it. */
  tileAt(x: number, y: number, among: Tile[]): Tile | null
  /** Where each lit tile shows in the window. */
  spotted(): { x: number; y: number }[]
  /** The aliens a line shows will strike the hero. */
  aims(): number[]
  /** The preview shown, and where each ghost of it stands in the window. */
  previewed(): { preview: Preview; ghosts: Ghost[] } | null
}

export async function createView(): Promise<View> {
  const s = new Stage()
  const { canvas } = s
  /** The attacks of the stage under way, which the next beat that is not an attack waits for. */
  let attacks = Promise.resolve()
  /** The turn the deploy screen is seen at, once the intro has set it. */
  let deployTurn: number | null = null

  /** Clears the board for a new battle. */
  function setBattle(battle: Battle): void {
    s.shown = battle
    s.held = 0
    deployTurn = null
    framedTurn = null
    setHeights(battle.height)
    setRinged(battle.arenaKind === 'skyscraper')
    for (const id of [...s.sprites.keys()]) remove(s, id)
    s.glows.clear()
    empty(s.lurk)
    drawTerrain(s, battle)
  }

  /**
   * The camera framing what is in play: before the landing it, the aliens and goals; after it, the hero and the
   * aliens it has found.
   */
  function inPlay(yaw = YAW): Camera {
    const battle = s.shown!
    const goals = [battle.objective]
    const units = battle.units.filter((u) => u.side === 'human' || battle.phase === 'deploy' || u.revealed)
    return framing([...(battle.phase === 'deploy' && battle.entry ? [battle.entry] : []), ...goals, ...units], yaw, WHOLE_MARGIN)
  }

  /** The hero and the aliens in the fight about it: those engaged, else every one found. */
  function huddle(battle: Battle): Tile[] {
    const found = battle.units.filter((u) => u.side === 'alien' && u.revealed && u.hp > 0)
    const engaged = found.filter((u) => u.engaged)
    return [...team(battle), ...(engaged.length > 0 ? engaged : found)]
  }

  /** Where the hero's turn plays out: the hero and the aliens that strike it or stand near. */
  function reach(battle: Battle): Tile[] {
    const hero = heroOf(battle)
    if (!hero) return team(battle)
    const near = battle.units.filter((u) => u.side === 'alien' && u.revealed && u.hp > 0 && (distance(u, hero) <= NEAR || battle.intents.some((i) => i.id === u.id && i.target === hero.id)))
    return [...team(battle), ...near]
  }

  /** The turn the deploy screen is seen at: set by the intro, else a tall screen turns the map to lie down its length. */
  function turnOf(): number {
    const battle = s.shown
    if (deployTurn !== null || !battle) return deployTurn ?? YAW
    return innerHeight > innerWidth ? bestTurn([...(battle.entry ? [battle.entry] : []), ...battle.units.filter((u) => u.side === 'alien')], YAW) : YAW
  }

  /** The deploy framing, raised so the landing panel below covers none of it; in battle, where the hero's turn plays out. */
  function home(yaw = turnOf()): Camera {
    const battle = s.shown!
    if (battle.phase !== 'deploy') return clamped(above(reach(battle), yaw, handHeight(), closest()), team(battle))
    const framed = inPlay(yaw)
    const { up } = axes(yaw)
    const lift = -PANEL / 2 / framed.zoom / ACROSS
    return clamped({ ...framed, x: framed.x + up.x * lift, y: framed.y + up.y * lift, z: framed.z + up.z * lift }, [...(battle.entry ? [battle.entry] : []), ...battle.units.filter((u) => u.side === 'alien')])
  }

  /** The camera on an intro frame: zoomed against the deploy framing, its subject on a third. */
  function shotOf(f: Frame): Camera {
    const yaw = turnOf() + f.orbit
    const zoom = home().zoom * f.zoom
    const ground = spot(f.x, f.y)
    const c = aim(picture(ground, yaw), zoom, yaw, ground.y)
    const { right } = axes(yaw)
    const aside = -(f.third * WIDTH) / 6 / zoom / ACROSS
    return clamped({ ...c, x: c.x + right.x * aside, z: c.z + right.z * aside })
  }

  /** The camera framing `tiles` above the bottom `panel` screen pixels, `margin` picture pixels about them, zoomed in no closer than `nearest`. */
  function above(tiles: Tile[], yaw: number, panel: number, nearest: number, margin = FOCUS): Camera {
    const screen = Math.min(innerWidth / WIDTH, innerHeight / HEIGHT)
    const at = tiles.map((t) => picture(spot(t.x, t.y), yaw))
    const span = (v: number[]) => Math.max(...v) - Math.min(...v)
    const fit = Math.min(innerWidth / screen / (span(at.map((p) => p.x)) + margin.x), (innerHeight - panel) / screen / (span(at.map((p) => p.y)) + margin.y))
    const zoom = Math.max(FIT, Math.min(nearest, fit))
    return panned({ ...framing(tiles, yaw), zoom }, 0, -(panel - FOCUS_UP) / 2, zoom * screen)
  }

  /** The round the camera last opened a turn on. */
  let framedTurn: number | null = null

  /** Where the camera was before a card was lifted. */
  let before: Camera | null = null
  /** The tiles the camera last brought in view for a card. */
  let focused: Tile[] = []

  function focus(on: { preview: Preview } | { ids: number[]; tiles?: Tile[] } | null, panel = 0): void {
    const battle = s.shown
    if (!battle || performance.now() < s.held) return
    const ms = lessMotion() ? 1 : CAMERA_MS
    if (!on) {
      if (before) void s.follow(before, ms, undefined, team(battle))
      before = null
      focused = []
      return
    }
    const tiles = 'preview' in on ? tilesOf(battle, on.preview) : [...battle.units.filter((u) => isSoldier(u) || on.ids.includes(u.id)), ...(on.tiles ?? [])]
    focused = tiles
    const to = above(tiles, settled(s.camera.yaw), panel, closest() * NEARER)
    const { zoom } = to
    const clear = tiles.every((t) => {
      const p = s.onScreen(spot(t.x, t.y))
      return p.x > EDGE && p.x < innerWidth - EDGE && p.y > EDGE * 2 && p.y < innerHeight - panel - EDGE / 2
    })
    if (clear && s.camera.zoom >= zoom * NEAR_ENOUGH) return
    before ??= s.camera
    void s.follow(to, ms, undefined, tiles)
  }

  // The action is framed above the hand.
  s.frame = (points, yaw) => clamped(above(points, yaw, handHeight(), closest()), points)

  /** Once the hero's play has played out, eases back to where the turn plays out, unless the player holds the camera or has picked up another card. */
  function back(battle: Battle, events: GameEvent[], playing: Promise<void>): void {
    if (!heroics(battle, events)) return
    void playing.then(() => {
      if (s.shown !== battle || !awaiting(battle) || before || performance.now() < s.held) return
      void s.follow(home(settled(s.camera.yaw)), lessMotion() ? 1 : CAMERA_MS * 2)
    })
  }

  const keys = installControls(s, home, (yaw) => s.shown?.phase === 'deploy' && (deployTurn = yaw))

  s.resize()
  return {
    canvas,
    unitAt: (x, y) => s.unitAt(x, y),
    placeOf: (id) => s.placeOf(id),
    preview: (of) => foresee(s, of),
    focus,
    previewed: () => previewed(s),
    focused: () => ({ at: focused.map((t) => s.onScreen(spot(t.x, t.y))), tile: TILE_W * s.scale() }),
    aims: () => s.aimed,
    spots: (tiles, on) => drawSpots(s, tiles, on),
    tileAt(x, y, among) {
      const reach = Math.max(22, 0.5 * TILE_W * s.scale())
      let best: { tile: Tile; d: number } | null = null
      for (const tile of among) {
        const at = s.onScreen(spot(tile.x, tile.y))
        const d = Math.hypot(at.x - x, at.y - y)
        if (d < reach && (!best || d < best.d)) best = { tile, d }
      }
      return best?.tile ?? null
    },
    spotted: () => s.spotted.map((t) => s.onScreen(spot(t.x, t.y))),
    turn(yaw) {
      if (yaw !== undefined) deployTurn = yaw
      return turnOf()
    },
    cut(f) {
      s.glides++
      s.held = 0
      s.look(shotOf(f))
    },
    shoot(f, ms, ease) {
      s.held = 0
      return s.follow(shotOf(f), ms, ease)
    },
    async frame(ms) {
      s.held = 0
      await s.follow(home(), ms)
      s.labels.clear()
    },
    hideLanding(hidden) {
      s.briefing = hidden
      if (s.shown) drawMarks(s, s.shown)
    },
    settle: () => attacks,
    async show(run, events, animate) {
      const { fx, sprites } = s
      before = null
      keys(run.phase === 'battle' && !!run.battle)
      fx.clear()
      const battle = run.battle
      if (!battle) return
      s.scene.visible = true
      const fresh = battle !== s.shown
      if (fresh) setBattle(battle)
      drawMarks(s, battle)
      if (fresh && battle.phase === 'deploy') s.look(home())
      // An ambush opens already in the fight, on the team.
      if (fresh && battle.phase !== 'deploy') s.look(home(settled(s.camera.yaw)))
      if (animate && overlaps(events) && !events.some((e) => e.type === 'end')) {
        // An attack lets the next start a stagger later, so a side's attacks land one after another; the beat after them settles the picture.
        const playing = play(s, battle, events)
        attacks = Promise.all([attacks, playing]).then(() => {})
        back(battle, events, attacks)
        await Promise.race([playing, s.tween(STAGGER, () => {})])
        return
      }
      if (animate) {
        await attacks
        const playing = play(s, battle, events)
        back(battle, events, playing)
        await playing
      }
      sync(s, run, battle)
      if (events.some((e) => e.type === 'rocket' || (e.type === 'effect' && e.effect === 'iceWall'))) drawTerrain(s, battle)
      drawFog(s, battle, true)
      const turn = awaiting(battle) ? battle.round : null
      if (animate && turn !== null && turn !== framedTurn) {
        // The turn opens on the hero and the aliens about it, then closes in where the hero acts.
        const yaw = settled(s.camera.yaw)
        const ms = lessMotion() ? 1 : CAMERA_MS * 2
        const glide = s.glides + 1
        void s.follow(clamped(above(huddle(battle), yaw, handHeight(), closest(), WIDE), team(battle)), ms).then(() => {
          if (s.glides === glide && performance.now() >= s.held) void s.follow(home(yaw), ms)
        })
      }
      framedTurn = turn
      if (!animate) {
        if (battle.phase !== 'deploy') s.look(home(settled(s.camera.yaw)))
        s.labels.clear()
        for (const e of events) {
          if (e.type === 'effect' && sprites.has(e.id)) effectCallout(s, e, sprites.get(e.id)!)
          if (e.type === 'heal' && sprites.has(e.target)) sourceCallout(s, e.src, sprites.get(e.target)!, ` +${e.amount}`)
          if (e.type === 'rocket') {
            const c = s.toWorld(e.x, e.y)
            fx.ellipse(c.x, c.y, (BLAST_RADIUS + 0.7) * TILE_W, (BLAST_RADIUS + 0.7) * TILE_H).fill({ color: COLOR.crit, alpha: 0.4 })
          }
          if (e.type !== 'shot') continue
          const from = sprites.get(e.id)
          const to = sprites.get(e.target)
          // A unit this shot killed has left the battle.
          if (!from || !to) continue
          const a = chest(from)
          const b = chest(to)
          fx.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: e.crit ? COLOR.crit : COLOR.hit, width: 3 })
          shotCallout(s, e, to)
          if (e.with.length > 0) callout(s, e.with.map((effect) => tagText( srcOf(effect))).join(' · '), SOURCE[e.src.kind].color, from)
        }
      }
      s.render()
    },
  }
}
