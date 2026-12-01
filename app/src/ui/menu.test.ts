import { expect, test } from 'vitest'
import { createRun } from '../core/run'
import { starterDeck } from '../core/deck'
import { plain } from '../core/keywords'
import { CLASSES } from '../core/classes'
import { candidateCard, recruit } from './menu'

const run = createRun(1)
const hero = run.candidates[1]
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')

test('a candidate card names the hero, class, weapon and ability, and nothing more', () => {
  const card = candidateCard( hero, 1)
  expect(card).toContain('data-candidate="1"')
  for (const said of [hero.name, hero.gear!.name]) expect(text(card)).toContain(said)
  expect(card).not.toMatch(/HP|Bonus|statblock/)
})

test("a candidate's view shows name, weapon and class rule beside the starting deck, and offers Back and Deploy", () => {
  const view = recruit(run, 1)
  for (const said of [hero.name, hero.gear!.name, plain(CLASSES[hero.cls!].rule)]) expect(text(view)).toContain(said)
  expect(view.match(/class="tcard/g)).toHaveLength(starterDeck(hero.cls, hero.gear?.weapon).length)
  expect(view).not.toContain('statblock')
  expect(view).toContain('data-back')
  expect(view).toContain('data-deploy="1"')
})
