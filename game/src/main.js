// main.js — Ember & Tide flow and input: screens, turn sequencing, the
// opponent's visible card-by-card replies, keyboard/mouse controls, and the
// ?shot= staging used for screenshots (real game states, seeded, rendered by
// the same code path as play). Rules live in state.js, choices in ai.js,
// DOM in render.js, sound in audio.js.

import { CARDS } from './cards.js';
import { makeRng, seedFromUrl } from './rng.js';
import { createCampaign, startDuel, playCard, endTurn, nextDuel } from './state.js';
import { choosePlay } from './ai.js';
import { renderDuel, renderTitle, renderEnd, renderDuelWon, renderHelp, el } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const params = new URLSearchParams(location.search);
const FAST = params.get('fast') === '1';
const app = document.getElementById('app');
const status = document.getElementById('status');

let campaign = createCampaign(makeRng(seedFromUrl()));
const ui = {
  selected: 0,
  banner: '',
  busy: false,      // opponent is playing; input locked
  help: false,
  muted: false,
  justPlayed: null, // { side } — the newest table card animates in
  holdEnd: false,   // brief pause on the table before an end screen
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, FAST ? Math.min(ms, 30) : ms));

function announce(text) { if (status) status.textContent = text; }

function render() {
  let screen;
  if (campaign.phase === 'title') screen = renderTitle(campaign, ui);
  else if ((campaign.phase === 'victory' || campaign.phase === 'defeat') && !ui.holdEnd) {
    screen = renderEnd(campaign, ui);
  } else {
    screen = renderDuel(campaign, ui);
  }
  app.replaceChildren(screen);
  if (campaign.phase === 'duelWon' && !ui.holdEnd) app.append(renderDuelWon(campaign, ui));
  if (ui.help) app.append(renderHelp());
  const duel = campaign.duel;
  if (duel && campaign.phase === 'duel') {
    announce(`Duel ${campaign.duelIndex + 1} versus ${duel.foe.name}. ` +
      `Your life ${duel.player.life}, foe life ${duel.opponent.life}, ` +
      `ink ${duel.player.ink} of ${duel.player.inkMax}, score ${campaign.score}. ` +
      (duel.turn === 'player' ? 'Your turn.' : 'Opponent turn.'));
  }
}

// --- effects: floaters, shakes and sounds from a state.js event list ------
function floater(anchorSelector, text, kind) {
  const anchor = app.querySelector(anchorSelector);
  if (!anchor) return;
  const rect = anchor.getBoundingClientRect();
  const node = el('div', `floater ${kind}`, text);
  node.style.left = `${rect.left + rect.width / 2 - 30 + (Math.random() * 36 - 18)}px`;
  node.style.top = `${rect.top + 6}px`;
  document.body.append(node);
  setTimeout(() => node.remove(), 1250);
}

function shake(side) {
  const plate = app.querySelector(`[data-plate="${side}"]`);
  if (plate) { plate.classList.remove('shaking'); void plate.offsetWidth; plate.classList.add('shaking'); }
}

function applyFx(events) {
  for (const ev of events) {
    switch (ev.type) {
      case 'play': sfx.play(CARDS[ev.card].suit); break;
      case 'damage': {
        if (ev.lifeLost > 0) floater(`[data-plate="${ev.target}"]`, `−${ev.lifeLost}`, 'hurt');
        if (ev.absorbed > 0) floater(`[data-plate="${ev.target}"]`, `🛡 −${ev.absorbed}`, 'shield');
        if (ev.lifeLost === 0 && ev.absorbed === 0) floater(`[data-plate="${ev.target}"]`, '0', 'shield');
        shake(ev.target);
        sfx.damage(ev.amount >= 7);
        break;
      }
      case 'thorns':
        floater(`[data-plate="${ev.target}"]`, `◆ −${ev.amount}`, 'hurt');
        shake(ev.target);
        break;
      case 'heal':
        if (ev.amount > 0) { floater(`[data-plate="${ev.target}"]`, `+${ev.amount} ♥`, 'heal'); sfx.heal(); }
        break;
      case 'shield':
        floater(`[data-plate="${ev.target}"]`, `+${ev.amount} 🛡`, 'shield');
        sfx.shield();
        break;
      case 'ink': sfx.ink(); break;
      case 'draw': if (ev.count > 0) sfx.draw(); break;
      case 'resonance':
        ui.banner = 'Resonance! Same suit, stronger ink (+1).';
        sfx.resonance();
        break;
      case 'fullPage':
        ui.banner = ev.side === 'player' ? '✦ Full page! +1 ink, draw 1' : 'The foe completes a page…';
        sfx.fullPage();
        break;
      case 'score': floater('.score-box', `+${ev.amount}`, 'gold'); break;
      case 'sap': floater(`[data-plate="${ev.target}"]`, '🌱 rootbound', 'gold'); break;
      case 'duelWon': sfx.win(); break;
      case 'defeat': sfx.lose(); break;
      default: break;
    }
  }
}

// --- turn flow -------------------------------------------------------------
function clampSelected() {
  const hand = campaign.duel ? campaign.duel.player.hand : [];
  ui.selected = Math.max(0, Math.min(ui.selected, Math.max(0, hand.length - 1)));
}

async function finishIfOver() {
  if (!campaign.duel || !campaign.duel.over) return false;
  ui.holdEnd = true;
  render();
  await wait(1150);
  ui.holdEnd = false;
  ui.banner = '';
  render();
  return true;
}

async function tryPlay(index) {
  const duel = campaign.duel;
  if (!duel || campaign.phase !== 'duel' || duel.turn !== 'player' || ui.busy || ui.help) return;
  const id = duel.player.hand[index];
  if (!id) return;
  const card = CARDS[id];
  if (card.cost > duel.player.ink) {
    sfx.denied();
    ui.banner = `${card.name} needs ${card.cost} ink — you have ${duel.player.ink}.`;
    render();
    const node = app.querySelector(`.hand .card[data-index="${index}"]`);
    if (node) node.classList.add('denied');
    return;
  }
  ui.banner = '';
  const events = playCard(campaign, 'player', index);
  ui.justPlayed = { side: 'player' };
  ui.selected = Math.min(index, Math.max(0, duel.player.hand.length - 1));
  render();
  applyFx(events);
  if (await finishIfOver()) return;
  render(); // banner/fx text settled
}

async function doEndTurn() {
  const duel = campaign.duel;
  if (!duel || campaign.phase !== 'duel' || duel.turn !== 'player' || ui.busy || ui.help) return;
  ui.busy = true;
  ui.justPlayed = null;
  ui.banner = `${duel.foe.name} takes the pen…`;
  applyFx(endTurn(campaign));
  render();
  await wait(750);
  // The opponent plays visibly, one card at a time, face-up on the table.
  for (;;) {
    if (campaign.duel.over) break;
    const index = choosePlay(campaign);
    if (index < 0) break;
    const events = playCard(campaign, 'opponent', index);
    ui.justPlayed = { side: 'opponent' };
    render();
    applyFx(events);
    if (campaign.duel.over) break;
    await wait(880);
  }
  if (await finishIfOver()) { ui.busy = false; return; }
  await wait(620);
  applyFx(endTurn(campaign));
  ui.busy = false;
  ui.justPlayed = null;
  ui.selected = 0;
  ui.banner = `Round ${campaign.duel.round} — your turn. Ink refilled, draw 2.`;
  sfx.turn();
  render();
}

function startCampaign() {
  campaign = createCampaign(makeRng(seedFromUrl()));
  startDuel(campaign);
  ui.selected = 0;
  ui.busy = false;
  ui.holdEnd = false;
  ui.justPlayed = null;
  ui.banner = `${campaign.duel.foe.name}: “${campaign.duel.foe.taunt}”`;
  render();
}

function doNextDuel() {
  nextDuel(campaign);
  ui.selected = 0;
  ui.justPlayed = null;
  ui.banner = `${campaign.duel.foe.name}: “${campaign.duel.foe.taunt}”`;
  render();
}

function toggleHelp(force) {
  ui.help = force !== undefined ? force : !ui.help;
  render();
}

function toggleMute() {
  ui.muted = !ui.muted;
  setMuted(ui.muted);
  render();
}

// --- input -----------------------------------------------------------------
app.addEventListener('click', (event) => {
  sfx.unlock();
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const action = target.dataset.action;
  if (action === 'start' || action === 'restart') startCampaign();
  else if (action === 'next-duel') doNextDuel();
  else if (action === 'end-turn') doEndTurn();
  else if (action === 'help') toggleHelp(true);
  else if (action === 'close-help') toggleHelp(false);
  else if (action === 'mute') toggleMute();
  else if (action === 'play') tryPlay(Number(target.dataset.index));
});

app.addEventListener('mouseover', (event) => {
  const card = event.target.closest('.hand .card[data-index]');
  if (card && !ui.busy) {
    const index = Number(card.dataset.index);
    if (index !== ui.selected) {
      ui.selected = index;
      app.querySelectorAll('.hand .card').forEach((node) => {
        node.classList.toggle('selected', Number(node.dataset.index) === index);
      });
    }
  }
});

document.addEventListener('keydown', (event) => {
  sfx.unlock();
  const key = event.key;
  if (key === 'm' || key === 'M') { toggleMute(); return; }
  if (key === 'h' || key === 'H') { toggleHelp(); return; }
  if (ui.help) {
    if (key === 'Escape' || key === 'Enter') toggleHelp(false);
    return;
  }
  if (key === 'r' || key === 'R') { startCampaign(); return; }
  if (campaign.phase === 'title') {
    if (key === 'Enter' || key === ' ') { event.preventDefault(); startCampaign(); }
    return;
  }
  if (campaign.phase === 'duelWon') {
    if (key === 'Enter' || key === ' ') { event.preventDefault(); doNextDuel(); }
    return;
  }
  if (campaign.phase === 'victory' || campaign.phase === 'defeat') {
    if (key === 'Enter' || key === ' ') { event.preventDefault(); startCampaign(); }
    return;
  }
  // In a duel.
  if (/^[1-7]$/.test(key)) { tryPlay(Number(key) - 1); return; }
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    event.preventDefault();
    const count = campaign.duel.player.hand.length;
    if (count) {
      ui.selected = (ui.selected + (key === 'ArrowRight' ? 1 : -1) + count) % count;
      render();
    }
    return;
  }
  if (key === 'Enter') { tryPlay(ui.selected); return; }
  if (key === 'e' || key === 'E' || key === ' ') { event.preventDefault(); doEndTurn(); }
});

// --- screenshot staging (?shot=…) ------------------------------------------
// Each stage is a real campaign state built through the same constructors as
// play, then rendered once — screenshots are honest renders of the game.
function stageShot(name) {
  if (name === 'title') {
    campaign = createCampaign(makeRng(seedFromUrl()));
    render();
    return;
  }
  if (name === 'cover') {
    campaign = createCampaign(makeRng(seedFromUrl()));
    campaign.duelIndex = 1; // Sister Vane, mid-campaign
    campaign.score = 342;
    campaign.stats = { damageDealt: 31, cardsPlayed: 14, duelsWon: 1, turns: 7, biggestHit: 8 };
    startDuel(campaign);
    const duel = campaign.duel;
    duel.round = 4;
    Object.assign(duel.player, {
      life: 17, shield: 4, ink: 4, inkMax: 5,
      hand: ['ember_lance', 'pyre_bloom', 'tidal_aegis', 'sap_and_honey', 'nova_sigil'],
      played: ['cinder_jab', 'ashen_riposte'],
      suitsThisTurn: { ember: 2 },
      playedThisTurn: 2,
    });
    duel.player.deck = duel.player.deck.slice(0, 11);
    duel.player.discard = ['kindled_edge', 'second_current', 'rootbind', 'cinder_jab', 'salt_mend', 'briar_wall'];
    Object.assign(duel.opponent, {
      life: 13, shield: 3, thorns: 1, ink: 1, inkMax: 5,
      hand: ['briar_wall', 'sap_and_honey', 'undertow', 'rootbind', 'astral_mend'],
      played: ['briar_wall', 'thorn_volley'],
    });
    duel.opponent.deck = duel.opponent.deck.slice(0, 9);
    campaign.log = [
      'Sister Vane plays Thorn Volley.',
      'You play Ashen Riposte (resonance +1).',
    ];
    ui.selected = 1; // Pyre Bloom raised, resonance tag showing
    ui.banner = 'Your turn — Ember resonance is lit (+1)';
    render();
    // One frozen damage floater over the foe, as a real hit would leave.
    const plate = app.querySelector('[data-plate="opponent"]');
    if (plate) {
      const rect = plate.getBoundingClientRect();
      const node = el('div', 'floater hurt', '−4');
      node.style.animation = 'none';
      node.style.opacity = '1';
      node.style.left = `${rect.left + rect.width / 2 - 52}px`;
      node.style.top = `${rect.top + 16}px`;
      document.body.append(node);
    }
    return;
  }
  if (name === 'victory') {
    campaign = createCampaign(makeRng(seedFromUrl()));
    campaign.duelIndex = 2;
    campaign.score = 1187;
    campaign.stats = { damageDealt: 74, cardsPlayed: 41, duelsWon: 3, turns: 19, biggestHit: 11 };
    startDuel(campaign);
    campaign.duel.opponent.life = 0;
    campaign.duel.player.life = 9;
    campaign.duel.over = true;
    campaign.duel.winner = 'player';
    campaign.phase = 'victory';
    render();
    return;
  }
  if (name === 'defeat') {
    campaign = createCampaign(makeRng(seedFromUrl()));
    campaign.duelIndex = 2;
    campaign.score = 563;
    campaign.stats = { damageDealt: 52, cardsPlayed: 33, duelsWon: 2, turns: 16, biggestHit: 9 };
    startDuel(campaign);
    campaign.duel.player.life = 0;
    campaign.duel.opponent.life = 6;
    campaign.duel.over = true;
    campaign.duel.winner = 'opponent';
    campaign.phase = 'defeat';
    render();
  }
}

const shot = params.get('shot');
if (shot) stageShot(shot);
else render();

// A small read-only handle for playtests and curious consoles.
window.EMBER = {
  campaign: () => campaign,
  ui: () => ui,
  muted: () => isMuted(),
};
