# CLAUDE.md

Guidance for working in this repository.

## What this is

**Wildcard Rummy** — a single-file, offline-capable solitaire card game for
iPhone Safari. It's a solo variant of a five-suit rummy game. All names are
generic; do **not** introduce trademarked names or card art.

## Hard constraints (do not break these)

- **Everything ships in `index.html`.** All CSS and JS are inline. No build
  step, no npm, no frameworks, no ES module `import`, no `fetch`.
- Must run from **`file://`** as well as **`https://`**. Anything that assumes
  a server (fetch, module imports, absolute origins) is off-limits.
- Only four files exist and that should stay true:
  - `index.html` — the whole game (markup + `<style>` + `<script>`).
  - `manifest.json` — PWA manifest; the 512×512 icon is an inline SVG
    **data URI** (there is intentionally no separate icon file).
  - `sw.js` — offline-first service worker (cache-first app shell).
  - `CLAUDE.md` — this file.
- Target is **iPhone Safari, portrait**. Respect safe-area insets
  (`env(safe-area-inset-*)`), no hover states, tap targets ≥ 44px.
- Persist to `localStorage`. Never add a backend or network call.

If a change would require a build tool, a dependency, or a second HTML/JS/CSS
file, reconsider — it almost certainly violates the brief.

## Game rules (the source of truth for logic)

- **Deck: 116 cards.** Five suits (stars, hearts, clubs, diamonds, spades),
  ranks 3–King, two of each → 110, plus 6 jokers. Suits are distinguished by
  **color**, not just symbol, so they read at small size.
- **11 rounds.** Round N deals N+2 cards (3 up to 13).
- **Wild rank = hand size.** Round 1 → 3s wild … round 11 → Ks wild. Jokers
  are always wild.
- **Melds:** books (3+ same rank) and runs (3+ consecutive ranks, same suit).
  Wilds substitute freely.
- **Turn:** draw from stock or discard pile, then discard one card. After the
  discard, one card is dealt from the stock face-up onto the discard pile
  (`doDiscard` in `index.html`). This is **intentional**, not a bug: in
  single-player solitaire the discard pile would otherwise only ever show the
  card the player just rejected, making "draw from discard" a dead option.
  Revealing a fresh stock card there gives the player a real known-card vs.
  blind-draw choice next turn. Do not "fix" this by removing the extra reveal
  or by only doing it conditionally.
- **Scoring (solitaire):** fixed turn budget per round (`TURN_BUDGET`, 7).
  Going out early banks unused turns as a **bonus** (negative round score). If
  you don't go out, score the penalty of unmelded cards: number cards = face
  value, J = 11, Q = 12, K = 13, wild rank = 20, joker = 50. **Lowest total
  wins.** Show a running total and personal best.

## Code map (`index.html` `<script>`)

- **Rank encoding:** ranks are numbers 3–13 where 11=J, 12=Q, 13=K.
  `MIN_RANK`/`MAX_RANK`. `JOKER = 5` is the suit index for jokers (`rank: 0`).
- **Card:** `{ id, suit, rank }`. `id` is unique per deal.
- Pure/testable core (no DOM): `buildDeck`, `shuffle`, `isWild`, `penaltyOf`,
  `meldType` (returns `"book" | "run" | null`), `solveHand`.
- **`solveHand(cards, wildRank)`** is the Auto-melds solver: bounded DFS that
  minimises leftover penalty (tie-break: more cards melded). Returns
  `{ melds, leftover, penalty }`. It has a node `budget` and always seeds an
  all-leftover answer, so it degrades gracefully rather than hanging. It also
  powers the "hint" outlines and the discard-a-meld-card confirm.
  `evalState` rejects any candidate that would leave zero cards (no melded
  naturals and no spare wilds) — a hand can never be melded away entirely, so
  the solver must never treat that as its "best" answer even if it scores a
  lower raw penalty. Without this, the DFS could prefer splitting wilds
  across two minimal melds (e.g. two books of 3) over pooling them into one
  larger meld, because a fictitious fully-emptied hand scores penalty 0 on
  paper; `autoDetect` then had to claw a card back out of a completed meld,
  which sometimes broke apart a bigger, already-correct meld instead of
  simply holding back the one spare card. Keep the zero-leftover rejection in
  `evalState` — don't try to fix this downstream in `autoDetect` again.
- **State:** the global `G` holds the whole game (round, handSize, wildRank,
  stock, hand, melds, discard, turnsLeft, phase, scores). `phase` is
  `"draw"` → `"discard"`.
- **Persistence:** `saveGame`/`loadGame` (key `wildcardRummy.game.v1`) and
  `loadStats`/`saveStats` (key `wildcardRummy.stats.v1`). Bump the version in
  the key if the save shape changes incompatibly.
- **Rendering:** a single `render()` redraws from `G` after every action.

### Invariant worth protecting

Going out requires discarding the last card, so the hand must **never** be
reduced to 0 by melding alone. `groupSelected` blocks melding the entire hand,
and `solveHand` itself never returns a zero-leftover solution (see the
`evalState` note above), so `autoDetect` never has to claw a card back out of
a completed meld. Preserve this if you touch meld/auto logic.

## Verifying changes

There is no test runner. Sanity-check the pure functions with Node by
extracting the inline script — e.g. read `index.html`, pull the `<script>`
contents, strip the `"use strict";` line, `eval` it with light DOM stubs, then
assert on `buildDeck().length === 116`, `meldType(...)`, and `solveHand(...)`
outputs (including a full 13-card go-out and a worst-case 6-joker hand for
performance). Also `new Function(scriptText)` to confirm it parses. Then do a
real check in mobile Safari: draw/discard, Group, Auto-melds, Sort toggle,
go-out bonus, penalty on running out of turns, and reload-to-resume.

## Conventions

- Plain ES5-ish JS (`var`, function declarations) to match the existing style
  and maximize old-Safari compatibility. Match surrounding code.
- Keep the CSS custom properties in `:root` as the single place for sizing and
  color tokens (card dimensions, suit colors, safe-area insets).
- Bump `CACHE` in `sw.js` when shipping changes so clients pick up the new
  shell instead of a stale cache.
