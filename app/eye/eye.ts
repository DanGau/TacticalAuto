// The model's eyes and hands: drives the game in a headless browser that stays alive between calls.
// Usage: npm run -s eye -- <command> [args]. Prints one JSON object.
import { execFileSync, execSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, type Page } from 'playwright'
import type { Debug } from '../src/main'
import { MAX_BEATS } from '../src/core/battle'
import { HEIGHT, WIDTH } from '../src/view/camera'
import viteConfig from '../vite.config'

declare const debug: Debug

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DIR = resolve(APP, '.eye')
// One registry for every worktree, so they share one server and one browser.
const PIDS = resolve(tmpdir(), 'tactical-auto-eye.json')
const IDLE_MS = 30 * 60 * 1000
const VITE_PORT = viteConfig.server!.port!
const CDP_PORT = 9333
// Without these a window behind others stops drawing frames, and the battle the model is watching stalls.
const KEEP_ANIMATING = ['--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling']
const URL = `http://localhost:${VITE_PORT}/`
/** The page size later commands keep, which `viewport` run alone sets. */
const SIZE = resolve(DIR, 'viewport.json')

const portOpen = (port: number) =>
  new Promise<boolean>((done) => {
    const socket = connect(port, 'localhost')
    socket.once('connect', () => (socket.destroy(), done(true)))
    socket.once('error', () => done(false))
  })

/** A process eye started, the checkout it serves, and when eye last used it. */
type Owned = { pid: number; app: string; used: number }

const readPids = (): Record<string, Owned> => (existsSync(PIDS) ? JSON.parse(readFileSync(PIDS, 'utf8')) : {})

/** Kills `owned` and its children, unless its pid has since gone to a process that is not from its checkout. */
function kill({ pid, app }: Owned): void {
  try {
    const line = execFileSync('powershell', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter "ProcessId=${pid}").CommandLine`], { encoding: 'utf8' })
    if (line.includes(app)) execFileSync('taskkill', ['/T', '/F', '/PID', String(pid)], { stdio: 'ignore' })
  } catch {
    // Already gone.
  }
}

async function portClosed(port: number): Promise<void> {
  while (await portOpen(port)) await new Promise((r) => setTimeout(r, 100))
}

/**
 * Keeps one `name` on the machine, for every checkout: one left idle IDLE_MS or serving another checkout is killed
 * first, unless a human's window is open on that other checkout. Starts `command` detached unless `port` answers.
 */
async function ensure(name: string, port: number, command: string, args: string[]): Promise<void> {
  const pids = readPids()
  const held = pids[name]
  // A window its human closed no longer answers.
  if (pids.window && !(await portOpen(CDP_PORT))) delete pids.window
  if (pids.window && pids.window.app !== APP) throw new Error(`a human is playing from ${pids.window.app}; wait for them, or run eye there`)
  if (held && (held.app !== APP || (!pids.window && Date.now() - held.used > IDLE_MS))) {
    kill(held)
    delete pids[name]
    await portClosed(port)
  }
  if (await portOpen(port)) {
    if (pids[name]) pids[name].used = Date.now()
    writeFileSync(PIDS, JSON.stringify(pids))
    return
  }
  const child = spawn(command, args, { cwd: APP, detached: true, stdio: 'ignore' })
  child.unref()
  writeFileSync(PIDS, JSON.stringify({ ...pids, [name]: { pid: child.pid!, app: APP, used: Date.now() } }))
  for (let i = 0; i < 100; i++) {
    if (await portOpen(port)) return
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error(`${name} did not open port ${port}`)
}

/** Kills the named processes eye started and returns the names it knew. */
function stop(names: string[]): string[] {
  const pids = readPids()
  const known = names.filter((name) => name in pids)
  for (const name of known) {
    kill(pids[name])
    delete pids[name]
  }
  writeFileSync(PIDS, JSON.stringify(pids))
  return known
}

/** Starts a browser eye can attach to: headless for the model alone, or a window for a human. */
function ensureBrowser(name: 'browser' | 'window', args: string[]): Promise<void> {
  return ensure(name, CDP_PORT, chromium.executablePath(), [
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${resolve(DIR, 'profile')}`,
    ...args,
  ])
}

type Command = (page: Page, ...args: string[]) => Promise<unknown>

const commands: Record<string, Command> = {
  /** open [seed]: loads a new run, at its choice of hero. */
  async open(page, seed = '0') {
    await page.goto(`${URL}?manual&seed=${seed}`)
    await page.waitForFunction(() => 'debug' in window)
    return page.evaluate(() => debug.snapshot())
  },
  snapshot: (page) => page.evaluate(() => debug.snapshot()),
  /** apply <action json> */
  apply: (page, action) => page.evaluate((a) => debug.apply(a), JSON.parse(action)),
  /** edit <js over `state`>: changes the live run, to set up a scene. */
  edit: (page, code) => page.evaluate((c) => debug.edit(c), code),
  /** expect <expression over `state`>: fails unless it holds. */
  async expect(page, expression) {
    const held = await page.evaluate((e) => new Function('state', `return ${e}`)(debug.snapshot()), expression)
    if (!held) throw new Error(`expected ${expression}`)
    return held
  },
  /** shows <js over `state` and `document`>: fails unless it holds, to check what the page shows. */
  async shows(page, expression) {
    const held = await page.evaluate((e) => new Function('state', 'document', `return ${e}`)(debug.snapshot(), document), expression)
    if (!held) throw new Error(`${page.viewportSize()?.width}x${page.viewportSize()?.height}: expected ${expression}`)
    return held
  },
  /** step [n] */
  step: (page, n = '1') => page.evaluate((n) => debug.step(n), Number(n)),
  /** step-until <expression over `state`> [max beats] */
  'step-until': (page, expression, max = String(MAX_BEATS)) =>
    page.evaluate(
      ([expression, max]) => {
        const done = new Function('state', `return ${expression}`)
        let state = debug.snapshot()
        for (let i = 0; i < Number(max) && !done(state); i++) state = debug.step(1)
        return state
      },
      [expression, max],
    ),
  /** watch <n>: plays n beats animated, in the background, for screenshots to catch. */
  watch: (page, n) => page.evaluate((n) => void debug.watch(n), Number(n)),
  /** click <x> <y>: clicks a screen point, to test the UI itself. */
  async click(page, x, y) {
    await page.mouse.click(Number(x), Number(y))
    return page.evaluate(() => debug.snapshot())
  },
  /** tap <selector>: clicks the first element matching, as a player's tap. */
  async tap(page, selector) {
    await page.locator(selector).first().click({ force: true })
  },
  /** centred <selector>: fails unless the elements matching are equal in width and, together, centred on the page. */
  async centred(page, selector) {
    const fault = await page.evaluate((selector) => {
      const rects = [...document.querySelectorAll(selector)].map((e) => e.getBoundingClientRect())
      if (rects.length === 0) return `nothing matches ${selector}`
      const panel = document.getElementById('panel')!
      const page = innerWidth - (panel.offsetWidth - panel.clientWidth)
      const left = Math.min(...rects.map((r) => r.left))
      const right = Math.max(...rects.map((r) => r.right))
      const widths = rects.map((r) => Math.round(r.width))
      if (Math.max(...widths) - Math.min(...widths) > 1) return `${selector} widths differ: ${widths.join(', ')}`
      if (Math.abs(left - (page - right)) > 3) return `${selector} sits off centre: ${Math.round(left)}px left, ${Math.round(page - right)}px right`
      return null
    }, selector)
    if (fault) throw new Error(`${page.viewportSize()?.width}x${page.viewportSize()?.height}: ${fault}`)
  },
  /** clickable <selector>: fails unless a mouse click at the centre of each element matching, scrolled into view, lands on it and changes the panel it sits in. */
  async clickable(page, selector) {
    const size = `${page.viewportSize()?.width}x${page.viewportSize()?.height}`
    const count = await page.locator(selector).count()
    if (count === 0) throw new Error(`${size}: nothing matches ${selector}`)
    for (let i = 0; i < count; i++) {
      const hit = await page.evaluate(
        ([selector, i]) => {
          const target = document.querySelectorAll(selector)[Number(i)]
          target.scrollIntoView({ block: 'nearest' })
          const r = target.getBoundingClientRect()
          const [x, y] = [r.left + r.width / 2, r.top + r.height / 2]
          const top = document.elementFromPoint(x, y)
          const box = target.closest('#drop, #hand') ?? document.getElementById('panel')!
          return { x, y, on: !!top && target.contains(top), top: top?.outerHTML.slice(0, 80), html: box.innerHTML, box: box.id }
        },
        [selector, String(i)],
      )
      if (!hit.on) throw new Error(`${size}: ${selector} #${i} is covered at its centre by ${hit.top}`)
      await page.mouse.click(hit.x, hit.y)
      if ((await page.evaluate((id) => document.getElementById(id)!.innerHTML, hit.box)) === hit.html) throw new Error(`${size}: clicking ${selector} #${i} changed nothing`)
    }
  },
  /** viewport <w> <h>: resizes the page, to see phone widths: for the rest of a playbook, or, run alone, for later commands too. */
  viewport: (page, w, h) => page.setViewportSize({ width: Number(w), height: Number(h) }),
  /** drag <x1> <y1> <x2> <y2> [touch]: drags from one screen point to another, by mouse or one finger. */
  async drag(page, x1, y1, x2, y2, touch) {
    const [a, b, c, d] = [x1, y1, x2, y2].map(Number)
    const at = (i: number) => ({ x: a + ((c - a) * i) / 10, y: b + ((d - b) * i) / 10 })
    if (touch !== 'touch') {
      await page.mouse.move(a, b)
      await page.mouse.down()
      for (let i = 1; i <= 10; i++) await page.mouse.move(at(i).x, at(i).y)
      return page.mouse.up()
    }
    const send = await finger(page, at)
    await send('touchStart', 0)
    for (let i = 1; i <= 10; i++) await send('touchMove', i)
    await send('touchEnd', 10)
  },
  /** point <place>: moves the mouse over a place: "board", "unit:<id>", "spot:<i>" (the i-th tile lit for the card picked up, -1 the last), "spot:near" or "spot:far" (the lit tile nearest or farthest the first alien found) or a selector. */
  async point(page, place) {
    const { x, y } = await placeOf(page, place)
    await page.mouse.move(x, y)
  },
  /** press <place> [touch|mouse] [ms] [button]: presses a place with a finger or the mouse, held `ms`. */
  async press(page, place, how = 'mouse', ms = '0', button = 'left') {
    const at = await placeOf(page, place)
    if (how !== 'touch') {
      await page.mouse.move(at.x, at.y)
      return page.mouse.click(at.x, at.y, { delay: Number(ms), button: button as 'left' | 'right' })
    }
    const send = await finger(page, () => at)
    await send('touchStart', 0)
    await page.waitForTimeout(Number(ms))
    await send('touchEnd', 0, Number(ms))
    await page.waitForTimeout(50)
  },
  /** carry <place> <place> [touch] [screenshot]: drags from one place to another, shooting just before letting go. */
  async carry(page, from, to, how = 'mouse', name) {
    const [a, b] = [await placeOf(page, from), await placeOf(page, to)]
    const at = (i: number) => ({ x: a.x + ((b.x - a.x) * i) / 10, y: a.y + ((b.y - a.y) * i) / 10 })
    const touch = how === 'touch' ? await finger(page, at) : null
    if (touch) await touch('touchStart', 0)
    else {
      await page.mouse.move(a.x, a.y)
      await page.mouse.down()
    }
    for (let i = 1; i <= 10; i++) await (touch ? touch('touchMove', i) : page.mouse.move(at(i).x, at(i).y))
    if (name) await commands.screenshot(page, name)
    await (touch ? touch('touchEnd', 10) : page.mouse.up())
    await page.waitForTimeout(50)
  },
  /** key <name>: presses a key. */
  key: (page, name) => page.keyboard.press(name),
  /** hover <x> <y>: moves the mouse to a screen point. */
  async hover(page, x, y) {
    await page.mouse.move(Number(x), Number(y))
  },
  /** defines <selector> [hover|hold] [screenshot]: fails unless the mouse over each element matching, or a finger held on it, shows its definitions inside the screen, clear of it and of what its card would hit, changes nothing, and lets go. */
  async defines(page, selector, how = 'hover', name) {
    const size = `${page.viewportSize()?.width}x${page.viewportSize()?.height}`
    const count = await page.locator(selector).count()
    if (count === 0) throw new Error(`${size}: nothing matches ${selector}`)
    if ((await page.locator(selector).filter({ has: page.locator('.defs') }).count()) === 0) throw new Error(`${size}: no ${selector} has definitions`)
    const cdp = await page.context().newCDPSession(page)
    const state = () => page.evaluate(() => JSON.stringify(debug.snapshot()) + [...document.querySelectorAll('#panel, #hand')].map((e) => e.textContent).join() + document.querySelectorAll('.on, .armed, .keep, [data-on]').length)
    for (let i = 0; i < count; i++) {
      const at = await page.evaluate(
        ([selector, i]) => {
          const host = document.querySelectorAll(selector)[Number(i)]
          host.scrollIntoView({ block: 'nearest' })
          const r = host.getBoundingClientRect()
          const visible = { top: Math.max(r.top, 0), bottom: Math.min(r.bottom, innerHeight) }
          return { x: r.left + r.width / 2, y: (visible.top + visible.bottom) / 2 }
        },
        [selector, String(i)],
      )
      const before = await state()
      const touch = (type: 'touchStart' | 'touchEnd') => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [at] })
      if (how === 'hold') await touch('touchStart')
      else await page.mouse.move(at.x, at.y)
      await page.waitForTimeout(how === 'hold' ? 600 : 50)
      await cardsSettled(page)
      const fault = await page.evaluate(
        ([selector, i]) => {
          const host = document.querySelectorAll(selector)[Number(i)]
          const panel = document.getElementById('defs')!
          if (!host.querySelector('.defs')) return panel.hidden ? null : 'defines what needs no definition'
          if (panel.hidden) return 'shows no definitions'
          const p = panel.getBoundingClientRect()
          if (p.left < 0 || p.top < 0 || p.right > innerWidth + 1 || p.bottom > innerHeight + 1) return `runs off the screen: ${JSON.stringify(p)}`
          const words = [...host.querySelectorAll('.defs .def > b:first-child')].map((b) => b.textContent)
          const shown = [...panel.querySelectorAll('.def > b:first-child')].map((b) => b.textContent)
          if (words.join() !== shown.join()) return `defines ${shown.join()}, not ${words.join()}`
          const card = (host as HTMLElement).dataset.card
          const targets = card === undefined ? [] : debug.targets(Number(card)).map(({ x, y }) => ({ left: x - 16, right: x + 16, top: y - 24, bottom: y + 16 }))
          const hidden = [host.getBoundingClientRect(), ...targets].findIndex((r) => p.left < r.right - 1 && p.right > r.left + 1 && p.top < r.bottom - 1 && p.bottom > r.top + 1)
          if (hidden >= 0) return hidden === 0 ? 'covers its card' : 'covers its target'
          return null
        },
        [selector, String(i)],
      )
      if (name && (i === 0 || fault)) await commands.screenshot(page, name)
      if (how === 'hold') await touch('touchEnd')
      else await page.mouse.move(0, 0)
      await cardsSettled(page)
      if (fault) throw new Error(`${size}: ${selector} #${i} ${fault}`)
      if ((await state()) !== before) throw new Error(`${size}: reading ${selector} #${i} changed the game`)
      if (await page.evaluate(() => !document.getElementById('defs')!.hidden)) throw new Error(`${size}: ${selector} #${i} keeps its definitions up`)
    }
  },
  /** framed <px>: fails unless every tile framed for the card picked up shows on screen, clear of the hand and the definitions, and a tile shows at least `px` wide. */
  async framed(page, px) {
    const fault = await page.evaluate((px) => {
      const { at, tile } = debug.focused()
      if (at.length === 0) return 'frames nothing'
      if (tile < px) return `a tile shows ${Math.round(tile)}px wide, under ${px}`
      const hand = document.getElementById('hand')!.querySelector('.cards')?.getBoundingClientRect().top ?? innerHeight
      const defs = document.getElementById('defs')!
      const panel = defs.hidden ? null : defs.getBoundingClientRect()
      const off = at.find((p) => p.x < 0 || p.x > innerWidth || p.y < 0 || p.y > hand)
      if (off) return `a tile shows off screen or under the hand at ${Math.round(off.x)},${Math.round(off.y)} (hand at ${Math.round(hand)})`
      const under = panel && at.find((p) => p.x > panel.left && p.x < panel.right && p.y > panel.top && p.y < panel.bottom)
      if (under) return `a tile shows under the definitions at ${Math.round(under.x)},${Math.round(under.y)}`
      return null
    }, Number(px))
    if (fault) throw new Error(`${page.viewportSize()?.width}x${page.viewportSize()?.height}: ${fault}`)
  },
  /** wait <ms>: lets a glide or animation finish. */
  wait: (page, ms) => page.waitForTimeout(Number(ms)),
  /** screenshot <name>: saves a PNG and returns its path. */
  async screenshot(page, name) {
    const commit = execSync('git rev-parse --short HEAD', { cwd: APP, encoding: 'utf8' }).trim()
    const path = resolve(APP, 'screenshots', commit, `${name}.png`)
    await page.screenshot({ path })
    return path
  },
  /** play <file>: runs a playbook, a JSON array of [command, ...args]. */
  async play(page, file) {
    const results = []
    for (const [name, ...args] of JSON.parse(readFileSync(file, 'utf8')) as string[][]) {
      results.push(
        await run(page, name, args).catch((e) => {
          throw new Error(`step ${results.length}: ${e.message ?? e}`)
        }),
      )
    }
    return results
  },
}

/** Waits for each card raised or lowered to come to rest. */
async function cardsSettled(page: Page): Promise<void> {
  await page.waitForTimeout(50)
  await page.evaluate(() => Promise.allSettled([...document.querySelectorAll('.tcard')].flatMap((e) => e.getAnimations()).map((a) => a.finished)))
  await page.waitForTimeout(50)
}

/**
 * Sends the touch events of a finger at `at(i)` on step i, stamped `ms` after the first, by default STEP_MS a step,
 * so a slow frame between two does not stretch a tap into a hold.
 */
async function finger(page: Page, at: (i: number) => { x: number; y: number }) {
  const cdp = await page.context().newCDPSession(page)
  const start = Date.now() / 1000
  return (type: 'touchStart' | 'touchMove' | 'touchEnd', i: number, ms = i * STEP_MS) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [at(i)], timestamp: start + ms / 1000 })
}
const STEP_MS = 16

/** Where a place is in the window: an open spot of the board clear of every unit, a unit's middle, or an element's. */
async function placeOf(page: Page, place: string): Promise<{ x: number; y: number }> {
  const at = await page.evaluate((place) => {
    if (place.startsWith('unit:')) return debug.place(Number(place.slice(5)))
    if (place === 'spot:near' || place === 'spot:far') {
      const alien = debug.snapshot().battle!.units.find((u) => u.side === 'alien' && u.revealed)
      const at = alien && debug.place(alien.id)
      const sign = place === 'spot:near' ? 1 : -1
      return debug.spots().sort((a, b) => (at ? sign * (Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y)) : 0))[0] ?? null
    }
    if (place.startsWith('spot:')) return debug.spots().at(Number(place.slice(5))) ?? null
    if (place !== 'board') {
      const r = document.querySelector(place)?.getBoundingClientRect()
      return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null
    }
    const units = debug.snapshot().battle!.units.flatMap((u) => debug.place(u.id) ?? [])
    for (let y = 80; y < innerHeight; y += 12)
      for (let x = 40; x < innerWidth - 40; x += 12) if (document.elementFromPoint(x, y) instanceof HTMLCanvasElement && units.every((u) => Math.hypot(u.x - x, u.y - y) > 60)) return { x, y }
    return null
  }, place)
  if (!at) throw new Error(`no place ${place}`)
  return at
}

function run(page: Page, name: string, args: string[]): Promise<unknown> {
  const command = commands[name]
  if (!command) throw new Error(`unknown command "${name}"; choose from ${Object.keys(commands).join(', ')}, launch, stop`)
  return command(page, ...args.map(String))
}

async function main(name: string, args: string[]): Promise<unknown> {
  mkdirSync(DIR, { recursive: true })
  if (name === 'stop') return stop(['vite', 'browser', 'window'])
  await ensure('vite', VITE_PORT, process.execPath, [resolve(APP, 'node_modules/vite/bin/vite.js')])
  if (name === 'launch') {
    // launch [seed]: opens a window for a human to play in real time; later commands attach to it.
    stop(['browser', 'window'])
    await portClosed(CDP_PORT)
    await ensureBrowser('window', [`--app=${URL}${args[0] ? `?seed=${args[0]}` : ''}`, `--window-size=${WIDTH},${HEIGHT + 80}`, ...KEEP_ANIMATING])
    return 'window open'
  }
  await ensureBrowser('browser', ['--headless=new', 'about:blank'])
  const browser = await chromium.connectOverCDP(`http://localhost:${CDP_PORT}`)
  try {
    const page = browser.contexts()[0].pages()[0]
    if (name === 'viewport') writeFileSync(SIZE, JSON.stringify({ width: Number(args[0]), height: Number(args[1]) }))
    // A human's window keeps its own size.
    if (!('window' in readPids())) await page.setViewportSize(existsSync(SIZE) ? JSON.parse(readFileSync(SIZE, 'utf8')) : { width: WIDTH, height: HEIGHT })
    return await run(page, name, args)
  } finally {
    await browser.close()
  }
}

const [name, ...args] = process.argv.slice(2)
try {
  console.log(JSON.stringify({ ok: true, result: await main(name, args) }))
  // The detached children keep handles open.
  process.exit(0)
} catch (error) {
  console.log(JSON.stringify({ ok: false, error: String(error) }))
  process.exit(1)
}
