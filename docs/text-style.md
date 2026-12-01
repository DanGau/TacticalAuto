# Text style

Game text reads like a Slay the Spire card [1] [2] [3] [4] [5] [6]: short, keyword-led, no lore. `core/text-style.test.ts` enforces what it can.

## Rules

1. **Trigger tags.** A trigger opens with a short tag: "**On Hit**,", "On **Kill**,", "On **Crit**,", "On landing,", "Impact:", "Start of turn:", "Start of battle:", "**When Hit**:", "At half HP or less:".
2. **Target tags.** A card that hits an alien opens with whom, from `core/foes.ts`: "**Nearest**:", "**Highest HP**:", "**Any**:".
3. **Keywords.** A mechanic is a keyword in `core/keywords.ts`. Text marks it up, `[Knockback] 2`, in one spelling; it shows gold, and a panel defines it unless the word says it all (**Nearest**, **Energy**). The text names it and never explains it. Damage, HP, heal, draw, cost, range, hits and adjacent stay plain words.
4. **Numbers with keywords.** A gained or applied amount comes before ("Gain 5 **Block**"), a keyword's own N after ("**Move** 3").
5. **Place.** **Retain** opens the text; **Exhaust** ends it.
6. **Words.** "Adjacent", not "beside". "×" for multipliers. Drop "you" and "your" where clear.
7. **Numbers.** Every amount is a digit, pulled from its constant. "More" and "less" carry a number. No "+2 damage".
8. **Short.** One idea per sentence, each ending in a full stop. Fragments are fine ("First hit: 2."). Drop what a keyword or the stat line already says. At most 130 characters.
9. **No lore, no hedging.** No "may", "some", "a little", "tries to". Flavour lives in names and event stories.
10. **Names** are 1 to 3 words, Title Case.

## Examples

| Before | After |
| --- | --- |
| Whenever you hit, apply 1 Burn. Your first hit each attack applies 2. | **On Hit**, apply 1 **Burn**. First hit: 2. At most 3 a card. |
| When Burn meets Chill on an alien, they explode instead of Quenching. Per stack of each, deal 3 times your damage to it and half to each alien beside it. | **Burn** and **Chill** explode instead of **Quench**: deal 3× damage per stack. Half splashes to adjacent aliens. |
| Knock the target back 1 tile. If it hits something, deal 1 damage to both. | First hit each attack: **Knockback** 1, if it would **Impact** or **Fall**. |
| Your Overkill also hits the nearest other alien. | **Overkill** damage hits the nearest alien. |

## Sources

1. [Slay the Spire Wiki: Ironclad cards](https://slaythespire.wiki.gg/wiki/Ironclad_Cards)
2. [Slay the Spire Wiki: Keywords](https://slaythespire.wiki.gg/wiki/Keywords)
3. [Slay the Spire Wiki: keyword definitions](https://slaythespire.wiki.gg/wiki/Module:Keywords/data)
4. [Slay the Spire Wiki: Slay the Spire 2 keywords](https://slaythespire.wiki.gg/wiki/Slay_the_Spire_2:Keywords)
5. [BaseMod wiki: Custom Keywords](https://github.com/daviscook477/BaseMod/wiki/Custom-Keywords): keywords are highlighted and have tooltips
6. [STS2 ModSmith: Localization](https://cpimhoff.github.io/Sts2-ModSmith/docs/concepts/localization.html): `[gold]` marks a keyword
