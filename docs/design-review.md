# Design review

Before calling a UI change done, screenshot it at phone, landscape phone and desktop (`npm run -s eye`) and answer three questions. A "no" is a defect: fix it or tell the human why not.

## 1. Does it follow the game's design?

- **Clear choices, tough decisions.** The player sees what a choice leads to before making it ([game design](game-design.md) 3, 13).
- **Show the change.** Feedback is a visible change on the board, not a number in a log ([game design](game-design.md) 7).
- **Terse text.** Words follow [text style](text-style.md); keywords are marked and defined.

## 2. Would a UX designer be proud of it?

After *The Design of Everyday Things* [1]:

- **Signifiers.** What can be clicked, dragged or hovered looks it.
- **Mapping.** A control sits beside what it acts on; a card's effect shows on its target.
- **Feedback.** Every action answers at once, and the answer says what happened.
- **Constraints.** A move that can't be made can't be started; it is greyed, not refused after.
- **One conceptual model.** The same gesture does the same thing on every screen.
- **Hierarchy.** The one thing to decide now is the largest and brightest; the rest recedes.
- **Fits every screen.** Nothing overlaps, clips or needs a horizontal scroll; touch targets are at least 44 px.

## 3. Would an artist be proud of it?

- **One style.** Shapes, palette, type and icons belong together; no stray emoji, default fonts or placeholder blocks.
- **Readable at a glance.** Units, health and intents read by silhouette and color before text.
- **Composition.** Aligned edges, even spacing, a clear focal point, room to breathe.
- **Motion with purpose.** Animation shows cause and effect, and never delays a decision.

## Sources

1. Don Norman, [The Design of Everyday Things](https://en.wikipedia.org/wiki/The_Design_of_Everyday_Things)
