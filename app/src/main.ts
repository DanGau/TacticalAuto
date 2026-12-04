// The browser entry: wires the run, view and UI, the battle loop, and window.debug.
import { missionOrder } from './core/objectives'
import { apply, type Action, type Result } from './core/apply'
import type { GameEvent } from './core/combat-event'
import { createRun } from './core/run'
import { type Run } from './core/run-state'
import { step } from './core/step'
import { targetsOf } from './core/turn'
import { awaiting } from './core/combat'
import { brief } from './ui/briefing'
import { introduce, newcomers } from './ui/intro'
import { createUi } from './ui/ui'
import { beat, type Player } from './ui/beat'
import { createLog } from './ui/log'
import { installKit } from './ui/kit'
import { createView, type View } from './view/view'
import { PLAYBACK } from './view/stage'
import { BRISK } from './core/pace'
import { HEIGHT, WIDTH } from './view/camera'

// A failure shows on screen, where a player on a phone, with no console, can report it.
const report = (message: string) => document.getElementById('panel')!.insertAdjacentHTML('afterbegin', `<p class="up">${message}</p>`)
addEventListener('error', (e) => report(`Error: ${e.message}`))
addEventListener('unhandledrejection', (e) => report(`Error: ${String(e.reason)}`))

// The panels are laid out for a WIDTH by HEIGHT window and zoom with it; on a narrow, upright one, such as a phone's,
// they fit its width instead, laid out for a 600 pixel wide one.
const UPRIGHT_WIDTH = 600
const fit = () =>
  document.documentElement.style.setProperty('--ui', String(Math.max(Math.min(innerWidth / WIDTH, innerHeight / HEIGHT), Math.min(innerWidth / UPRIGHT_WIDTH, 1))))
addEventListener('resize', fit)
fit()
/** Fills the screen, on its side where the browser allows: the game is laid out wide. */
const enter = () =>
  document.documentElement
    .requestFullscreen()
    .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
    .catch(() => {})
const toggle = document.getElementById('fullscreen')!
toggle.addEventListener('pointerdown', (e) => e.stopPropagation())
toggle.addEventListener('click', () => {
  // A browser opened inside another app, as a link from a chat often is, has no full screen.
  if (!document.fullscreenEnabled) report("This browser cannot go full screen. Open the page in Chrome or Safari, then tap ⛶.")
  else if (document.fullscreenElement) void document.exitFullscreen()
  else void enter()
})
// Browsers allow full screen only on a click, so the first one anywhere enters it.
addEventListener('pointerdown', () => void enter(), { once: true })

export interface Debug {
  snapshot(): Run
  apply(action: Action): Result
  /** Advances n beats, shows the result without animation, and returns the state. */
  step(n: number): Run
  /** Plays n beats animated. */
  watch(n: number): Promise<void>
  /** Runs `code` with `state` bound to the live run, shows the result, and returns the state. */
  edit(code: string): Run
  /** Where the aliens the card at `index` of the hand would hit show in the window. */
  targets(index: number): { x: number; y: number }[]
  /** Where the unit `id` shows in the window. */
  place(id: number): { x: number; y: number } | null
  /** The aliens the board draws a line from to the hero, for striking it. */
  aims(): number[]
  /** Where each tile lit for the card picked up shows in the window. */
  spots(): { x: number; y: number }[]
  /** The preview the board shows, and where its ghosts stand in the window. */
  previewed(): ReturnType<View['previewed']>
  /** Where the tiles framed for the card picked up show in the window, and how wide a tile shows. */
  focused(): ReturnType<View['focused']>
  /** Plays the deploy screen's intro in full. */
  brief(): void
}

declare global {
  interface Window {
    debug: Debug
  }
}

const params = new URLSearchParams(location.search)
const state = createRun(params.has('seed') ? Number(params.get('seed')) : Date.now() | 0)

document.getElementById('panel')!.innerHTML = '<p>Loading…</p>'
const view = await createView()
document.body.prepend(view.canvas)

/** The battle last briefed, so each is briefed once, as its landing screen opens. */
let briefed: Run['battle'] = null

async function show(events: GameEvent[], animate: boolean): Promise<void> {
  log.add(state, events)
  await view.show(state, events, animate)
  ui.update(state)
  if (state.battle?.phase === 'deploy' && state.battle !== briefed && !params.has('manual')) {
    briefed = state.battle
    void brief(view, state.battle, missionOrder(state))
  }
}

/** What the view is showing outside the battle loop, which the loop waits for: the landing plays before the first beat. */
let showing = Promise.resolve()

function act(action: Action): Result {
  const result = apply(state, action)
  // The panels change at once, so the landing panel is gone before the landing plays.
  ui.update(state)
  showing = show([], action.type === 'enter' && !params.has('manual'))
  return result
}

const ui = createUi(act, view)
const log = createLog()
installKit(view, state)

const player: Player = {
  step: () => step(state),
  turn: () => state.battle?.turn,
  settle: () => view.settle(),
  update: () => ui.update(state),
  pause: (ms) => new Promise((done) => setTimeout(done, ms / PLAYBACK / (state.battle?.advancing ? BRISK : 1))),
  show: (events) => show(events, true),
}

window.debug = {
  snapshot: () => structuredClone(state),
  apply: act,
  step(n) {
    let events: GameEvent[] = []
    for (let i = 0; i < n; i++) events = step(state)
    void show(events, false)
    return structuredClone(state)
  },
  async watch(n) {
    for (let i = 0; i < n; i++) await beat(player)
  },
  edit(code) {
    new Function('state', code)(state)
    void show([], false)
    return structuredClone(state)
  },
  targets: (index) => targetsOf(state.battle!, state.battle!.pile.hand[index]).flatMap((u) => view.placeOf(u.id) ?? []),
  place: (id) => view.placeOf(id),
  previewed: () => view.previewed(),
  focused: () => view.focused(),
  aims: () => view.aims(),
  spots: () => view.spotted(),
  brief() {
    if (state.battle?.phase === 'deploy') void brief(view, state.battle, missionOrder(state), true)
  },
}

await show([], false)

// With ?manual, the battle advances only through debug.step, so the model sees every beat it asks for.
if (!params.has('manual')) {
  for (;;) {
    await showing
    if (state.phase === 'battle' && state.battle?.phase === 'battle' && !awaiting(state.battle)) {
      const events = await beat(player)
      // The battle waits while the player meets each new kind of alien.
      for (const kind of newcomers(state.battle, events)) await introduce(kind)
    } else await new Promise(requestAnimationFrame)
  }
}

// The built game caches itself so it plays offline.
if (location.protocol === 'https:' && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js')
