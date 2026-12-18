// ai.js — how the Ledger Court duellists choose their plays.
//
// The AI scores every affordable card in hand against the current table
// (lethal first, mending when hurt, shields when the player's hand looks
// threatening, resonance and full-page lines valued), plays the best, then
// re-scores — so draw and ink cards can chain into bigger turns. `wit`
// (0..1, per opponent) is how often it takes the truly best card instead of
// a plausible second choice: Pell daydreams, the Admiral does not.

import { CARDS } from './cards.js';

function scoreCard(campaign, index) {
  const duel = campaign.duel;
  const me = duel.opponent;
  const foe = duel.player;
  const card = CARDS[me.hand[index]];
  const f = card.fx;
  const resonance = (me.suitsThisTurn[card.suit] || 0) >= 1 ? 1 : 0;
  let score = 0;

  if (f.dmg) {
    const dmg = f.dmg + resonance;
    const through = f.pierce ? dmg : Math.max(0, dmg - foe.shield);
    score += dmg * 1.6 + through * 1.2;
    if (through >= foe.life) score += 1000; // lethal: always take it
    if (f.drain) score += Math.min(me.maxLife - me.life, Math.ceil(through / 2)) * 1.4;
    if (f.pierce && foe.shield >= 4) score += 3;
  }
  if (f.shield) {
    const want = foe.hand.length >= 4 || me.life <= 10 ? 1.15 : 0.75;
    score += (f.shield + resonance) * want;
    if (f.thorns) score += f.thorns * 1.5;
  }
  if (f.heal) {
    const missing = me.maxLife - me.life;
    if (missing <= 0) score -= 6; // never mend a full ledger
    else score += Math.min(missing, f.heal + resonance) * (me.life <= 8 ? 2.2 : 1.3);
  }
  if (f.draw) score += f.draw * (me.hand.length <= 3 ? 2.4 : 1.4);
  if (f.ink) score += f.ink * 1.8;
  if (f.sap) score += f.sap * 2.2;
  if (resonance) score += 1.2;
  if (me.playedThisTurn === 2) score += 2.5; // completes a full page
  // Prefer spending ink efficiently, but a 0-cost card is nearly free value.
  score -= card.cost * 0.55;
  if (card.cost === 0) score += 1;
  return score;
}

// Index of the next card the opponent plays, or -1 to end its turn.
export function choosePlay(campaign) {
  const me = campaign.duel.opponent;
  const affordable = me.hand
    .map((id, index) => ({ index, cost: CARDS[id].cost }))
    .filter((c) => c.cost <= me.ink)
    .map((c) => ({ index: c.index, score: scoreCard(campaign, c.index) }))
    .sort((a, b) => b.score - a.score);
  if (affordable.length === 0) return -1;
  const best = affordable[0];
  if (best.score <= 0.4) return -1; // hold the rest; a quiet turn beats a wasted one
  const wit = campaign.duel.foe.wit;
  if (affordable.length > 1 && campaign.rng.next() > wit) {
    const second = affordable[1];
    if (second.score > 0.4) return second.index;
  }
  return best.index;
}
