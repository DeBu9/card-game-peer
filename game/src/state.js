// state.js — the rules of Ember & Tide, kept free of DOM so a duel can be
// reasoned about (and playtested) as plain data.
//
// A duel: both duellists start with a hand of 5 and 3 ink. At the start of
// your turn your ink well grows by 1 (to a cap of 6), refills, your shield
// fades by half, and you draw 2. Playing cards costs ink. Two combos reward
// sequencing:
//   Resonance — the 2nd and later cards of the same suit in one turn get
//               +1 to their damage, shield and mending numbers.
//   Full page — the 3rd card you play in a turn refunds 1 ink and draws 1.
// Shields absorb damage before life (piercing damage ignores them); while
// you have shield and thorns, an attacker who strikes you takes thorn damage
// back. First to bring the other to 0 life wins the duel.

import { CARDS, OPPONENTS, PLAYER_DECK } from './cards.js';

export const PLAYER_LIFE = 24;
export const HAND_START = 5;
export const HAND_MAX = 7;
export const INK_START = 3;
export const INK_MAX = 6;

function duellist(name, life, deckIds, rng) {
  return {
    name,
    life,
    maxLife: life,
    shield: 0,
    thorns: 0,
    ink: INK_START,
    inkMax: INK_START,
    sapNext: 0,
    deck: rng.shuffle(deckIds.slice()),
    hand: [],
    discard: [],
    played: [], // cards face-up on the table this turn
    suitsThisTurn: {},
    playedThisTurn: 0,
  };
}

export function createCampaign(rng) {
  return {
    rng,
    duelIndex: 0,
    score: 0,
    stats: { damageDealt: 0, cardsPlayed: 0, duelsWon: 0, turns: 0, biggestHit: 0 },
    phase: 'title', // title | duel | duelWon | victory | defeat
    duel: null,
    log: [],
  };
}

export function startDuel(campaign) {
  const foe = OPPONENTS[campaign.duelIndex];
  const player = duellist('You, the Ledger-Bearer', PLAYER_LIFE, PLAYER_DECK, campaign.rng);
  const opponent = duellist(foe.name, foe.life, foe.deck, campaign.rng);
  const duel = {
    player,
    opponent,
    foe,
    turn: 'player',
    round: 1,
    over: false,
    winner: null,
  };
  drawCards(campaign, player, HAND_START);
  drawCards(campaign, opponent, HAND_START);
  campaign.duel = duel;
  campaign.phase = 'duel';
  campaign.log = [`Duel ${campaign.duelIndex + 1}: ${foe.name}, ${foe.title}.`];
  return duel;
}

export function drawCards(campaign, who, count) {
  const drawn = [];
  for (let i = 0; i < count; i++) {
    if (who.hand.length >= HAND_MAX) break;
    if (who.deck.length === 0) {
      if (who.discard.length === 0) break;
      who.deck = campaign.rng.shuffle(who.discard);
      who.discard = [];
    }
    const id = who.deck.pop();
    who.hand.push(id);
    drawn.push(id);
  }
  return drawn;
}

function log(campaign, line) {
  campaign.log.push(line);
  if (campaign.log.length > 40) campaign.log.splice(0, campaign.log.length - 40);
}

// Resolve damage against a duellist. Returns { absorbed, lifeLost }.
function dealDamage(campaign, attacker, defender, amount, pierce, events) {
  let remaining = amount;
  let absorbed = 0;
  if (!pierce && defender.shield > 0) {
    absorbed = Math.min(defender.shield, remaining);
    defender.shield -= absorbed;
    remaining -= absorbed;
    if (defender.shield === 0) defender.thorns = 0;
  }
  const lifeLost = Math.min(defender.life, remaining);
  defender.life -= lifeLost;
  events.push({ type: 'damage', target: defender === campaign.duel.player ? 'player' : 'opponent', amount, absorbed, lifeLost, pierce: !!pierce });
  if (attacker === campaign.duel.player) {
    campaign.stats.damageDealt += lifeLost;
    campaign.stats.biggestHit = Math.max(campaign.stats.biggestHit, amount);
    campaign.score += lifeLost * 2;
  }
  // Thorns bite back while the defender's shield still stands.
  if (defender.thorns > 0 && defender.shield > 0 && amount > 0 && !pierce) {
    const bite = Math.min(attacker.life, defender.thorns);
    attacker.life -= bite;
    events.push({ type: 'thorns', target: attacker === campaign.duel.player ? 'player' : 'opponent', amount: bite });
  }
  return { absorbed, lifeLost };
}

function checkEnd(campaign, events) {
  const { player, opponent } = campaign.duel;
  if (campaign.duel.over) return;
  if (opponent.life <= 0 || player.life <= 0) {
    campaign.duel.over = true;
    campaign.duel.winner = opponent.life <= 0 && player.life > 0 ? 'player' : 'opponent';
    if (campaign.duel.winner === 'player') {
      campaign.stats.duelsWon += 1;
      const bonus = 100 + player.life * 5 + Math.max(0, 40 - campaign.duel.round * 2);
      campaign.score += bonus;
      events.push({ type: 'duelWon', bonus });
      campaign.phase = campaign.duelIndex >= OPPONENTS.length - 1 ? 'victory' : 'duelWon';
      log(campaign, `${opponent.name} yields. Duel won (+${bonus} score).`);
    } else {
      events.push({ type: 'defeat' });
      campaign.phase = 'defeat';
      log(campaign, 'Your ledger closes mid-sentence.');
    }
  }
}

// Play hand[index] for `side` ('player' | 'opponent'). Returns an event list
// the renderer turns into floaters, shakes and sounds. Throws on an illegal
// play so bugs surface instead of silently corrupting the duel.
export function playCard(campaign, side, index) {
  const duel = campaign.duel;
  const me = duel[side];
  const foe = side === 'player' ? duel.opponent : duel.player;
  const id = me.hand[index];
  if (!id) throw new Error(`no card at ${side} hand[${index}]`);
  const card = CARDS[id];
  if (card.cost > me.ink) throw new Error(`${card.name} costs ${card.cost}, only ${me.ink} ink`);
  if (duel.over) throw new Error('duel is over');

  const events = [];
  me.hand.splice(index, 1);
  me.ink -= card.cost;
  me.played.push(id);
  me.playedThisTurn += 1;
  if (side === 'player') campaign.stats.cardsPlayed += 1;

  const seen = me.suitsThisTurn[card.suit] || 0;
  me.suitsThisTurn[card.suit] = seen + 1;
  const resonance = seen >= 1 ? 1 : 0;
  if (resonance) events.push({ type: 'resonance', side, suit: card.suit });

  const f = card.fx;
  events.push({ type: 'play', side, card: id, resonance: !!resonance });
  log(campaign, `${side === 'player' ? 'You play' : `${me.name} plays`} ${card.name}${resonance ? ' (resonance +1)' : ''}.`);

  if (f.dmg) {
    const { lifeLost } = dealDamage(campaign, me, foe, f.dmg + resonance, f.pierce, events);
    if (f.drain && lifeLost > 0) {
      const healed = Math.min(me.maxLife - me.life, Math.ceil(lifeLost / 2));
      me.life += healed;
      if (healed > 0) events.push({ type: 'heal', target: side, amount: healed });
    }
  }
  if (f.shield) {
    me.shield += f.shield + resonance;
    events.push({ type: 'shield', target: side, amount: f.shield + resonance });
  }
  if (f.thorns) me.thorns = Math.max(me.thorns, f.thorns);
  if (f.heal) {
    const healed = Math.min(me.maxLife - me.life, f.heal + resonance);
    me.life += healed;
    events.push({ type: 'heal', target: side, amount: healed });
  }
  if (f.ink) {
    me.ink += f.ink;
    events.push({ type: 'ink', target: side, amount: f.ink });
  }
  if (f.sap) {
    foe.sapNext += f.sap;
    events.push({ type: 'sap', target: side === 'player' ? 'opponent' : 'player', amount: f.sap });
  }
  if (f.score && side === 'player') {
    campaign.score += f.score;
    events.push({ type: 'score', amount: f.score });
  }
  if (f.draw) {
    const drawn = drawCards(campaign, me, f.draw);
    events.push({ type: 'draw', target: side, count: drawn.length });
  }
  // Full page: the third card of the turn refunds ink and draws.
  if (me.playedThisTurn === 3) {
    me.ink += 1;
    const drawn = drawCards(campaign, me, 1);
    events.push({ type: 'fullPage', side, drawn: drawn.length });
    log(campaign, `${side === 'player' ? 'Full page!' : `${me.name} completes a page.`} +1 ink, draw 1.`);
  }
  checkEnd(campaign, events);
  return events;
}

// Hand the turn over: table cards go to discard, the next duellist's ink
// well grows and refills (minus any sap), shield fades by half, draw 2.
export function endTurn(campaign) {
  const duel = campaign.duel;
  const events = [];
  const current = duel[duel.turn];
  current.discard.push(...current.played);
  current.played = [];
  current.suitsThisTurn = {};
  current.playedThisTurn = 0;

  duel.turn = duel.turn === 'player' ? 'opponent' : 'player';
  const next = duel[duel.turn];
  if (duel.turn === 'player') {
    duel.round += 1;
    campaign.stats.turns += 1;
  }
  // The duel's very first handover is bare: no ink growth, no draw. The
  // player opened with 3 ink and 5 cards; the opponent answers on the same
  // footing instead of starting a full turn ahead.
  if (!duel.opened) {
    duel.opened = true;
    next.ink = Math.max(0, next.inkMax - next.sapNext);
    next.sapNext = 0;
    events.push({ type: 'turnStart', side: duel.turn, drawn: 0, round: duel.round });
    log(campaign, `— ${next.name} takes the pen —`);
    return events;
  }
  next.inkMax = Math.min(INK_MAX, next.inkMax + 1);
  next.ink = Math.max(0, next.inkMax - next.sapNext);
  if (next.sapNext > 0) {
    events.push({ type: 'sapped', target: duel.turn, amount: next.sapNext });
    log(campaign, `${next.name} starts rootbound (−${next.sapNext} ink).`);
    next.sapNext = 0;
  }
  next.shield = Math.floor(next.shield / 2);
  if (next.shield === 0) next.thorns = 0;
  const drawn = drawCards(campaign, next, 2);
  events.push({ type: 'turnStart', side: duel.turn, drawn: drawn.length, round: duel.round });
  log(campaign, duel.turn === 'player' ? `— Round ${duel.round}: your turn —` : `— ${next.name} takes the pen —`);
  return events;
}

export function nextDuel(campaign) {
  campaign.duelIndex += 1;
  return startDuel(campaign);
}
