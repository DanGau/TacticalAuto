import { expect, test } from 'vitest'
import { spotFor } from './defs'

test('the panel stays on the screen, off the card and its target, wherever the card is', () => {
  for (const [w, h] of [[390, 844], [844, 390], [1280, 800]])
    for (let x = 0; x + 90 <= w; x += 60)
      for (let y = 0; y + 120 <= h; y += 60) {
        const host = { left: x, top: y, right: x + 90, bottom: y + 120 }
        const target = { left: w / 2 - 24, top: 40, right: w / 2 + 24, bottom: 110 }
        const { left, top } = spotFor(130, 90, { w, h }, host, [host, target])
        expect(left >= 0 && top >= 0 && left + 130 <= w && top + 90 <= h).toBe(true)
        for (const b of [host, target]) expect(left >= b.right || left + 130 <= b.left || top >= b.bottom || top + 90 <= b.top).toBe(true)
      }
})
