# The hand

How the battle hand lays out and moves, after the hands of Slay the Spire and Hearthstone as played (both closed source; no published numbers) and open recreations [1–5]. We borrow the structure, never names, art or text. Constants: `fan` in `app/src/ui/hand.ts`; motion: `app/src/ui/pick.ts`.

## Layout

- **No panel.** Cards, piles, Energy and End Turn float over the board.
- **Corners.** Draw pile bottom-left, Energy orb above it; discard pile bottom-right, End Turn above it. The cards fill the width between.
- **Arc.** Cards sit tangent to one circle: each turns by a fixed step, at most 4°, the whole fan at most 26°, and drops to match its turn, so outer cards sink further [2, 3].
- **Sink.** At rest a fifth of each card is below the screen's edge; cost and name stay in view.
- **Spacing.** Cards step 0.9 of a card apart, overlapping a little, until the hand would pass 7 cards' width or the room between the corners; then they compress to fit. Order never changes [4].

## Hover, focus or pick-up

- The card rises whole onto the screen, straightens and grows (×1.3 desktop, ×1.6 phone, ×1.4 landscape phone), staying on screen.
- Neighbours part by 0.4 of a card, halving with each card further.
- Rise in 0.14 s, others settle in 0.2 s, ease-out. A hovered card previews once risen.
- The hint and Any-card targets sit above the height a raised card reaches, so a raised card never covers them.

## Draw, play, discard

- Drawn cards fly from the draw pile, turning and growing into place, 50 ms apart.
- A card played rises and fades toward the board in 0.26 s.
- Cards discarded fly to the discard pile, shrinking, 50 ms apart.
- Under reduced motion every card takes its place at once.

## Sources

1. cyanglaz, [gcard_layout](https://github.com/cyanglaz/gcard_layout): Godot hand layout with hover.
2. WeAreDevelopers, [Creating a 3D card fan with CSS transforms](https://www.wearedevelopers.com/magazine/656-creating-a-3d-card-fan-with-css-transforms): fixed rotation step, arc offset by index.
3. Godot forum, [3D cards fanning](https://forum.godotengine.org/t/godot-4-3d-cards-fanning/90629): position and rotation from the card's share of the hand.
4. ycarowr, [UiCard](https://github.com/ycarowr/UiCard): spacing, rotation, hover height, size and speed as hand parameters.
5. cardsJS, [Fiddling a hand](https://cdn.jsdelivr.net/npm/cardsJS@1.1.1/fiddle.html): fan radius sets curvature; spacing as a share of a card.
