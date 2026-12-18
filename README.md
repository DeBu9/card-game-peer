# Ember & Tide — a duelist's ledger

[![make.fun](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/c/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/DeBu9/card-game-peer/rank.svg)](https://make.fun/c/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/DeBu9/card-game-peer/reward.svg)](https://make.fun/c/best-card-game-20261218-0000)

An original turn-based card duelling game, built for the
[make.fun "Make the best card game" competition](https://make.fun/c/best-card-game-20261218-0000).
Three duellists of the Ledger Court hold your name in red ink — Pell the
Cartographer, Sister Vane of the Thorn Chapel, and the Ashen Admiral. Close
every account.

![Mid-duel against Sister Vane](screenshots/1-cover.jpg)

## How to play

You have **24 life** and a 26-card ledger deck. Each turn your **ink** refills
and the well grows by 1 (to a cap of 6), your shield fades by half, and you
draw 2. Play any cards you can afford, then end the turn and watch your
opponent answer card by card, face-up on the table.

Four suits, told apart by colour *and* shape:

| Suit | Role |
| --- | --- |
| ▲ **Ember** (rust) | Direct strikes — the fastest clock in the game |
| ● **Tide** (blue) | Drain, piercing damage and card flow |
| ◆ **Thorn** (green) | Shields, thorns that bite back, and mending |
| ★ **Star** (violet) | Ink surges and ledger tricks that bend the turn |

Two combos reward sequencing:

- **Resonance** — the 2nd and later cards of the same suit in one turn gain
  +1 to their damage, shield and mending numbers.
- **Full page** — playing a 3rd card in a turn refunds 1 ink and draws a card.

Shields absorb damage before life (piercing damage ignores them); while your
shield stands, thorns reflect damage at the attacker. Rootbind saps the foe's
next ink well. Score comes from damage dealt (double), ledger cards, and each
duel won (100 + 5 per life remaining + a speed bonus).

**Controls:** click a card or press **1–7** to play it · **←/→** select ·
**Enter** play selected / confirm · **E** or **Space** end turn · **H** help ·
**M** mute · **R** restart. All sound is synthesized with WebAudio — no audio
files, no network, no libraries.

## Run it

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Or open `game/index.html` through any static file server. The hand-in program
copies `game/` and `screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and
writes `dossier.json`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are real headless-Chrome renders of the game's own staged states
(`?shot=cover|title|victory|defeat&seed=7`, see `shots.json`); `?seed=N` makes
any run reproducible.

## Layout

```
game/index.html      page shell
game/src/cards.js    card pool, suits, decks, the three opponents
game/src/state.js    duel rules (pure data, no DOM)
game/src/ai.js       opponent card choice (lethal, resonance, wit per foe)
game/src/render.js   DOM for title, table, end screens, help
game/src/audio.js    synthesized WebAudio sound effects
game/src/rng.js      seeded PRNG (mulberry32)
game/src/main.js     flow, input, turn sequencing, screenshot staging
game/src/style.css   the candle-lit ledger table
main.ts              hand-in program (copies game/ + screenshots/, writes dossier)
serve.ts             tiny static server for local play
vendor/makefun-game.ts  make.fun kit library (unchanged)
screenshots/         cover, title, victory, defeat
```

MIT licensed — see [LICENSE](LICENSE).
