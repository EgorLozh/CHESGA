---
name: chesga-board-fx
description: >-
  Adds one-shot pixel sprite effects on CHESGA board squares from the Effect
  and FX Pixel sheet pack. Use when the user asks to play an animation or
  effect on a chess square, pastes the animation template (Событие, Где, Файл,
  Цвет, Проигрывание, Поверх фигуры), or names a Part N PNG from the Free
  effects folder.
---

# CHESGA board effects

The user describes an effect with the template in `docs/шаблон-анимации.md`. They paste a filled copy in chat. Do not ask them to describe frames, CSS, or code.

Pack root (read-only source):

`C:\Users\lozhk\Downloads\Effect and FX Pixel All Free\Free`

Each `Part N\NN.png` is one animation. Columns are frames left to right. Rows are color variants, numbered from 1 at the top. GIF files in that folder are previews only — never ship them.

## Wire a one-shot burst

1. Map **Событие** to a game moment. Card titles live in `src/core/rules/ability/abilities/plugins.ts` (`view.title`). Leap is ability id `leap`.
2. Map **Где** to a square on that action. "клетка, на которой стояла фигура" is the origin (`target.squares[0]` for leap). A landing square is the last target square.
3. Resolve **Файл** under the pack root. Copy that PNG to `public/assets/fx/<id>.png`. The served URL is `/assets/fx/<id>.png`.
4. Run the inspector from the repo root and trust its grid, not a visual guess:

```bash
node .cursor/skills/chesga-board-fx/scripts/inspect-sheet.mjs "<png>"
```

5. **Цвет** is a 1-based row. Confirm it with the inspector's color sample. CSS row index is that number minus 1.
6. Play only frames the inspector marks as drawn. Trailing near-empty cells are the fade-out, not extra frames.
7. Extend the existing burst, do not add a second player:
   - `SquareFx['kind']` in `src/ui/Board.tsx`
   - a `square-fx-<kind>` class in `src/ui/Board.css`, copied from `.square-fx-leap`
   - the trigger in `AbilityMatch` in `src/ui/GameScreen.tsx`
8. **Проигрывание** "один раз … потом исчезнуть" is a burst removed on `animationEnd`. Duration comes from the template (leap is `0.4s`).
9. **Поверх фигуры: да** stays on `.square-fx` (`z-index: 4`, above `.board-piece`). **нет** means `z-index: 1` on that kind only.

Abilities are announced into `state.pending`, then resolve about `REVEAL_MS` later. Play the burst when that pending id clears to `null`. A cancel replaces pending with `cancel`, so the effect must not play. The leap trigger is the pattern:

```tsx
if (prev?.abilityId !== 'leap' || next !== null) return
const from = prev.squares[0]
```

Add the new id beside `leap` in that condition, or generalize the check. Do not play on card select.

`steps()` must be a literal equal to `--frames`. Sheet width stays `--cols` even when fewer frames are played. End position is one cell past the last played frame:

```css
.square-fx-leap {
  --cols: 14;
  --rows: 9;
  --frames: 13;
  --row: 5;
  background-image: url('/assets/fx/leap.png');
  background-size: calc(var(--cols) * 100%) calc(var(--rows) * 100%);
  background-position: 0% calc(var(--row) * 100% / (var(--rows) - 1));
  animation: square-fx-leap 0.4s steps(13) forwards;
}
@keyframes square-fx-leap {
  to {
    background-position-x: calc(var(--frames) / (var(--cols) - 1) * 100%);
    background-position-y: calc(var(--row) * 100% / (var(--rows) - 1));
  }
}
```

This pack's PNGs are already transparent. Knock out near-black only if the inspector reports `nearBlackOpaque` greater than 0.

If **Проигрывание** says the effect stays while a board overlay remains, do not use the burst list. That is a separate looping overlay and is out of scope until the user asks for one.

## Check

After a UI change, play the event in the browser. Leap from the start position: deck of only «Прыжок», queen `d1` (square 3) over the pawn to `d3` (square 19). The puff appears on the origin when the piece arrives, then disappears. A hover tooltip over the card is not the effect.
