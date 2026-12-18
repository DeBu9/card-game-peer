// render.js — builds the DOM for every screen from campaign state. The whole
// table is re-rendered on each change; animations are CSS classes keyed off
// the event list main.js hands in (a card that just landed gets .just-played,
// a duellist who just took damage gets .shaking, and so on). Floaters are
// absolutely-positioned spans main.js spawns over the plates.

import { CARDS, SUITS, OPPONENTS, cardText } from './cards.js';

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// One face-up card. opts: { size: 'hand'|'table'|'show', selected, playable,
// resonance (would resonate if played now), index (keyboard number) }
export function cardEl(id, opts = {}) {
  const card = CARDS[id];
  const suit = SUITS[card.suit];
  const node = el('div', `card suit-${card.suit} size-${opts.size || 'hand'}`);
  node.style.setProperty('--suit', suit.colour);
  node.style.setProperty('--suit-deep', suit.deep);
  node.style.setProperty('--suit-pale', suit.pale);
  node.dataset.cardId = id;
  if (opts.index !== undefined) node.dataset.index = String(opts.index);
  if (opts.selected) node.classList.add('selected');
  if (opts.playable === false) node.classList.add('unaffordable');
  if (opts.justPlayed) node.classList.add('just-played');

  const head = el('div', 'card-head');
  const cost = el('div', 'cost-orb', String(card.cost));
  cost.title = `Costs ${card.cost} ink`;
  head.append(cost, el('div', 'card-name', card.name), el('div', 'suit-glyph', suit.glyph));
  node.append(head);

  const art = el('div', 'card-art');
  art.append(el('span', 'art-glyph', suit.glyph), el('span', 'art-power', String(card.power)));
  node.append(art);

  node.append(el('div', 'card-suitline', `${suit.name} · power ${card.power}`));
  node.append(el('div', 'card-text', cardText(card)));
  node.append(el('div', 'card-flavour', card.flavour));
  if (opts.resonance) node.append(el('div', 'resonance-tag', 'RESONANCE +1'));
  if (opts.index !== undefined) node.append(el('div', 'key-hint', String(opts.index + 1)));
  return node;
}

export function cardBackEl(size = 'hand') {
  const node = el('div', `card back size-${size}`);
  node.append(el('div', 'back-seal', '✦'));
  node.append(el('div', 'back-word', 'LEDGER'));
  return node;
}

function lifePlate(who, side, glyph) {
  const plate = el('div', `plate plate-${side}`);
  plate.dataset.plate = side;
  const avatar = el('div', 'avatar', glyph);
  const body = el('div', 'plate-body');
  body.append(el('div', 'plate-name', who.name));
  const bar = el('div', 'life-bar');
  const fill = el('div', 'life-fill');
  fill.style.width = `${Math.max(0, (who.life / who.maxLife) * 100)}%`;
  if (who.life <= who.maxLife * 0.3) fill.classList.add('low');
  bar.append(fill, el('span', 'life-num', `♥ ${who.life} / ${who.maxLife}`));
  body.append(bar);
  const badges = el('div', 'badges');
  if (who.shield > 0) badges.append(el('span', 'badge shield-badge', `🛡 Shield ${who.shield}`));
  if (who.thorns > 0 && who.shield > 0) badges.append(el('span', 'badge thorn-badge', `◆ Thorns ${who.thorns}`));
  if (who.sapNext > 0) badges.append(el('span', 'badge sap-badge', `🌱 Rootbound −${who.sapNext}`));
  body.append(badges);
  plate.append(avatar, body);
  return plate;
}

function inkPips(who) {
  const wrap = el('div', 'ink-wrap');
  wrap.append(el('span', 'ink-label', 'INK'));
  const pips = el('div', 'ink-pips');
  const total = Math.max(who.inkMax, who.ink);
  for (let i = 0; i < total; i++) {
    pips.append(el('span', `pip${i < who.ink ? ' full' : ''}${i >= who.inkMax ? ' bonus' : ''}`, '●'));
  }
  wrap.append(pips, el('span', 'ink-num', `${who.ink} / ${who.inkMax}`));
  return wrap;
}

function duelPips(campaign) {
  const wrap = el('div', 'duel-pips');
  OPPONENTS.forEach((foe, i) => {
    const state = i < campaign.stats.duelsWon ? 'won' : i === campaign.duelIndex ? 'now' : 'todo';
    const pip = el('span', `duel-pip ${state}`, i < campaign.stats.duelsWon ? '✓' : foe.glyph);
    pip.title = foe.name;
    wrap.append(pip);
  });
  wrap.append(el('span', 'duel-label', `Duel ${Math.min(campaign.duelIndex + 1, 3)} of 3`));
  return wrap;
}

export function renderDuel(campaign, ui) {
  const duel = campaign.duel;
  const { player, opponent } = duel;
  const root = el('div', 'screen duel');

  // --- top bar: opponent plate, their hand (backs), score & controls
  const top = el('header', 'topbar');
  top.append(lifePlate(opponent, 'opponent', duel.foe.glyph));
  const foeHand = el('div', 'foe-hand');
  foeHand.append(el('div', 'zone-label', `${opponent.name.split(' ')[0]}'s hand · ${opponent.hand.length}`));
  const backs = el('div', 'backs');
  opponent.hand.forEach(() => backs.append(cardBackEl('mini')));
  foeHand.append(backs);
  top.append(foeHand);
  const meta = el('div', 'meta');
  meta.append(duelPips(campaign));
  meta.append(el('div', 'score-box', `SCORE ${campaign.score}`));
  const buttons = el('div', 'meta-buttons');
  const helpBtn = el('button', 'small-btn', '? Help (H)');
  helpBtn.dataset.action = 'help';
  const muteBtn = el('button', 'small-btn', ui.muted ? '🔇 Sound (M)' : '🔊 Sound (M)');
  muteBtn.dataset.action = 'mute';
  buttons.append(helpBtn, muteBtn);
  meta.append(buttons);
  top.append(meta);
  root.append(top);

  // --- the table: played cards face-up on both sides, banner between
  const table = el('section', 'table');
  const foeRow = el('div', 'played-row foe-row');
  foeRow.append(el('div', 'row-label', opponent.played.length ? `${opponent.name} played` : ''));
  const foeCards = el('div', 'played-cards');
  opponent.played.forEach((id, i) => foeCards.append(cardEl(id, {
    size: 'table',
    justPlayed: ui.justPlayed && ui.justPlayed.side === 'opponent' && i === opponent.played.length - 1,
  })));
  if (!opponent.played.length) foeCards.append(el('div', 'empty-row', '— the far side of the table —'));
  foeRow.append(foeCards);
  table.append(foeRow);

  const strip = el('div', 'centre-strip');
  strip.append(el('div', 'round-label', `ROUND ${duel.round}`));
  strip.append(el('div', 'banner', ui.banner || ''));
  const lastLog = campaign.log.slice(-2).join('  ');
  strip.append(el('div', 'log-line', lastLog));
  table.append(strip);

  const myRow = el('div', 'played-row my-row');
  const myCards = el('div', 'played-cards');
  player.played.forEach((id, i) => myCards.append(cardEl(id, {
    size: 'table',
    justPlayed: ui.justPlayed && ui.justPlayed.side === 'player' && i === player.played.length - 1,
  })));
  if (!player.played.length) myCards.append(el('div', 'empty-row', '— your played cards land here —'));
  myRow.append(myCards, el('div', 'row-label', player.played.length ? 'You played' : ''));
  table.append(myRow);
  root.append(table);

  // --- footer: player plate, hand, end turn
  const foot = el('footer', 'footbar');
  const left = el('div', 'player-side');
  left.append(lifePlate(player, 'player', '🖋'));
  left.append(inkPips(player));
  left.append(el('div', 'deck-counts', `Deck ${player.deck.length} · Discard ${player.discard.length}`));
  foot.append(left);

  const hand = el('div', 'hand');
  const myTurn = duel.turn === 'player' && !duel.over && !ui.busy;
  player.hand.forEach((id, i) => {
    const card = CARDS[id];
    const node = cardEl(id, {
      size: 'hand',
      index: i,
      selected: ui.selected === i,
      playable: card.cost <= player.ink && myTurn,
      resonance: myTurn && (player.suitsThisTurn[card.suit] || 0) >= 1,
    });
    node.dataset.action = 'play';
    hand.append(node);
  });
  if (!player.hand.length) hand.append(el('div', 'empty-hand', 'Your hand is empty — end the turn to draw.'));
  foot.append(hand);

  const right = el('div', 'turn-side');
  const endBtn = el('button', 'end-turn', duel.turn === 'player' ? 'End Turn ▸' : 'Foe is writing…');
  endBtn.dataset.action = 'end-turn';
  endBtn.disabled = !myTurn;
  right.append(endBtn);
  right.append(el('div', 'controls-hint', 'Click or 1–7 play · ←/→ select · Enter play · E end turn'));
  right.append(el('div', 'foe-ink', `Foe ink ${opponent.ink}/${opponent.inkMax} · deck ${opponent.deck.length}`));
  foot.append(right);
  root.append(foot);
  return root;
}

export function renderTitle(campaign, ui) {
  const root = el('div', 'screen title-screen');
  const panel = el('div', 'title-panel');
  panel.append(el('div', 'title-seal', '▲ ● ◆ ★'));
  panel.append(el('h1', 'game-title', 'Ember & Tide'));
  panel.append(el('div', 'game-subtitle', '— a duelist’s ledger —'));
  panel.append(el('p', 'title-blurb',
    'Three duellists of the Ledger Court hold your name in red ink. ' +
    'Out-write them: spend ink on Ember strikes, Tide drains, Thorn shields and Star tricks, ' +
    'chain suits for resonance, and close every account.'));

  const suits = el('div', 'suit-legend');
  for (const [key, suit] of Object.entries(SUITS)) {
    const chip = el('div', `suit-chip suit-${key}`);
    chip.style.setProperty('--suit', suit.colour);
    chip.append(el('span', 'chip-glyph', suit.glyph), el('span', '', suit.name));
    suits.append(chip);
  }
  panel.append(suits);

  const rules = el('div', 'rules-grid');
  const rule = (head, body) => {
    const cell = el('div', 'rule');
    cell.append(el('div', 'rule-head', head), el('div', 'rule-body', body));
    return cell;
  };
  rules.append(
    rule('♥ Life & ink', 'You have 24 life. Ink refills each turn and the well grows to 6. Cards cost ink; the big numeral is power.'),
    rule('▲ Resonance', '2nd+ card of the same suit in a turn: +1 damage, shield and mending.'),
    rule('✦ Full page', 'Play 3 cards in one turn to refund 1 ink and draw a card.'),
    rule('🛡 Shields', 'Shield absorbs damage, then fades by half each dawn. Piercing ignores it; thorns bite back.'),
  );
  panel.append(rules);

  const court = el('div', 'court');
  court.append(el('div', 'court-head', 'THE LEDGER COURT'));
  OPPONENTS.forEach((foe, i) => {
    const row = el('div', 'court-row');
    row.append(
      el('span', 'court-glyph', foe.glyph),
      el('span', 'court-name', `${i + 1}. ${foe.name}`),
      el('span', 'court-title', foe.title),
      el('span', 'court-life', `♥ ${foe.life}`),
    );
    court.append(row);
  });
  panel.append(court);

  const start = el('button', 'big-btn', 'Open the Ledger ▸');
  start.dataset.action = 'start';
  panel.append(start);
  panel.append(el('div', 'controls-hint', 'Enter start · click / 1–7 play a card · E end turn · H help · M mute · R restart'));
  root.append(panel);

  // A fan of show cards along the bottom edge, straight from the real pool.
  const fan = el('div', 'title-fan');
  ['pyre_bloom', 'undertow', 'briar_wall', 'comet_fall', 'sap_and_honey'].forEach((id) => {
    fan.append(cardEl(id, { size: 'show' }));
  });
  root.append(fan);
  return root;
}

export function renderEnd(campaign, ui) {
  const won = campaign.phase === 'victory';
  const root = el('div', `screen end-screen ${won ? 'won' : 'lost'}`);
  const panel = el('div', 'end-panel');
  panel.append(el('div', 'end-seal', won ? '★' : '✕'));
  panel.append(el('h1', 'end-title', won ? 'The Ledger Is Balanced' : 'Written Off'));
  panel.append(el('div', 'end-subtitle', won
    ? 'All three accounts closed. Your name is inked in gold.'
    : `${campaign.duel ? campaign.duel.foe.name : 'The Court'} keeps your page. The ink dries; the debt remains.`));
  const stats = el('div', 'stats-grid');
  const stat = (label, value) => {
    const cell = el('div', 'stat');
    cell.append(el('div', 'stat-value', String(value)), el('div', 'stat-label', label));
    return cell;
  };
  stats.append(
    stat('Final score', campaign.score),
    stat('Duels won', `${campaign.stats.duelsWon} / 3`),
    stat('Damage dealt', campaign.stats.damageDealt),
    stat('Cards played', campaign.stats.cardsPlayed),
    stat('Biggest hit', campaign.stats.biggestHit),
    stat('Rounds', campaign.stats.turns + 1),
  );
  panel.append(stats);
  const again = el('button', 'big-btn', won ? 'Write a New Ledger ▸' : 'Appeal the Ledger ▸');
  again.dataset.action = 'restart';
  panel.append(again);
  panel.append(el('div', 'controls-hint', 'Enter or R to play again'));
  root.append(panel);
  return root;
}

export function renderDuelWon(campaign, ui) {
  const foe = campaign.duel.foe;
  const next = OPPONENTS[campaign.duelIndex + 1];
  const overlay = el('div', 'overlay');
  const panel = el('div', 'overlay-panel');
  panel.append(el('div', 'end-seal small', '✓'));
  panel.append(el('h2', 'overlay-title', `${foe.name} yields`));
  panel.append(el('p', 'overlay-body',
    `“${foe.taunt}” — crossed out. You stand at ${campaign.duel.player.life} life; score ${campaign.score}.`));
  if (next) {
    panel.append(el('p', 'overlay-body next-foe',
      `Next: ${next.glyph} ${next.name}, ${next.title} (♥ ${next.life}). “${next.taunt}”`));
  }
  const btn = el('button', 'big-btn', 'Next Duel ▸');
  btn.dataset.action = 'next-duel';
  panel.append(btn);
  panel.append(el('div', 'controls-hint', 'Enter to continue · your life and deck are restored'));
  overlay.append(panel);
  return overlay;
}

export function renderHelp() {
  const overlay = el('div', 'overlay');
  const panel = el('div', 'overlay-panel help-panel');
  panel.append(el('h2', 'overlay-title', 'How to duel'));
  const lines = [
    ['Goal', 'Win three duels against the Ledger Court. Bring each opponent to 0 life before they do the same to you.'],
    ['Your turn', 'Ink refills and the well grows by 1 (max 6); you draw 2. Play any cards you can afford, then End Turn.'],
    ['Cards', 'Top-left orb is the ink cost; the big numeral is power. ▲ Ember strikes, ● Tide drains and flows, ◆ Thorn shields and mends, ★ Star bends ink and score.'],
    ['Resonance', 'The 2nd and later cards of one suit in a turn gain +1 to damage, shield and mending. Watch for the gold tag.'],
    ['Full page', 'Playing a 3rd card in a turn refunds 1 ink and draws 1 card.'],
    ['Shield & thorns', 'Shield absorbs damage before life and fades by half at the start of your turn. Piercing damage ignores shield. Thorns reflect damage while shield stands.'],
    ['Score', 'Damage scores double, ledger cards add points, and each duel won pays 100 + 5 per life remaining + a speed bonus.'],
    ['Keys', 'Click or 1–7: play card · ←/→: select · Enter: play selected / confirm · E or Space: end turn · H: help · M: mute · R: restart.'],
  ];
  for (const [head, body] of lines) {
    const row = el('div', 'help-row');
    row.append(el('div', 'help-head', head), el('div', 'help-body', body));
    panel.append(row);
  }
  const btn = el('button', 'big-btn', 'Back to the Duel');
  btn.dataset.action = 'close-help';
  panel.append(btn);
  overlay.append(panel);
  return overlay;
}
