// cards.js — the card pool, suits, decks and opponents of Ember & Tide.
//
// Four suits, told apart by colour AND shape so the table reads at a glance:
//   Ember ▲ (rust red)   — direct strikes, the fastest clock in the game
//   Tide  ● (deep blue)  — drain, pierce and card flow
//   Thorn ◆ (moss green) — shields, thorns and mending
//   Star  ★ (violet gold)— ink surges and ledger tricks that bend the turn
//
// A card's `fx` is a bag of effects resolved by state.js: dmg, pierce (damage
// ignores shield), shield, heal, draw, ink (gain energy this turn), drain
// (heal for half the life damage dealt), thorns (reflect while shielded),
// sap (foe starts next turn with less ink) and score (ledger points).
// `power` is the big numeral printed on the card: its headline number.

export const SUITS = {
  ember: { name: 'Ember', glyph: '▲', colour: '#e4572e', deep: '#7c2410', pale: '#ffd9c4' },
  tide:  { name: 'Tide',  glyph: '●', colour: '#2e7fc2', deep: '#123c5e', pale: '#cfe8fa' },
  thorn: { name: 'Thorn', glyph: '◆', colour: '#4c9a4c', deep: '#1e4a22', pale: '#d8f0d2' },
  star:  { name: 'Star',  glyph: '★', colour: '#9b5de5', deep: '#3d1a63', pale: '#ecdcff' },
};

// id: [name, suit, cost, power, fx, flavour]
const RAW = {
  cinder_jab:    ['Cinder Jab',    'ember', 1, 3, { dmg: 3 }, 'A coal tossed, a point made.'],
  ember_lance:   ['Ember Lance',   'ember', 2, 5, { dmg: 5 }, 'It arrives already burning.'],
  pyre_bloom:    ['Pyre Bloom',    'ember', 3, 8, { dmg: 8 }, 'The garden of last arguments.'],
  ashen_riposte: ['Ashen Riposte', 'ember', 2, 3, { dmg: 3, shield: 3 }, 'Answer, then close the door.'],
  kindled_edge:  ['Kindled Edge',  'ember', 0, 1, { dmg: 1, ink: 1 }, 'Strike a match off the duel.'],
  undertow:      ['Undertow',      'tide',  2, 4, { dmg: 4, drain: true }, 'The sea keeps what it pulls.'],
  tidal_aegis:   ['Tidal Aegis',   'tide',  2, 5, { shield: 5, draw: 1 }, 'A wall that thinks like water.'],
  second_current:['Second Current','tide',  1, 2, { draw: 2 }, 'Every river remembers a shortcut.'],
  drowning_bell: ['Drowning Bell', 'tide',  3, 6, { dmg: 6, pierce: true }, 'Shields hear it last.'],
  salt_mend:     ['Salt Mend',     'tide',  1, 3, { heal: 3, shield: 2 }, 'Stings, then seals.'],
  briar_wall:    ['Briar Wall',    'thorn', 2, 6, { shield: 6, thorns: 1 }, 'Knock, and bleed politely.'],
  sap_and_honey: ['Sap & Honey',   'thorn', 2, 6, { heal: 6 }, 'Slow sweetness, fast recovery.'],
  rootbind:      ['Rootbind',      'thorn', 1, 2, { dmg: 2, sap: 1 }, 'Your next step is spoken for.'],
  thorn_volley:  ['Thorn Volley',  'thorn', 2, 4, { dmg: 4, shield: 2 }, 'The hedge throws back.'],
  old_growth:    ['Old Growth',    'thorn', 3, 9, { shield: 9, thorns: 2 }, 'It was here before the duel.'],
  comet_fall:    ['Comet Fall',    'star',  4, 10, { dmg: 10 }, 'The sky signs its name.'],
  nova_sigil:    ['Nova Sigil',    'star',  2, 4, { dmg: 4, ink: 1 }, 'Light, spent twice.'],
  starlit_ledger:['Starlit Ledger','star',  1, 2, { draw: 1, ink: 1, score: 15 }, 'Every entry earns interest.'],
  astral_mend:   ['Astral Mend',   'star',  2, 5, { heal: 5, shield: 3 }, 'Borrowed calm, repaid nightly.'],
  fate_coin:     ["Fate's Coin",   'star',  0, 1, { ink: 2, score: 5 }, 'Heads, you may continue.'],
  lantern_oath:  ['Lantern Oath',  'star',  3, 7, { dmg: 7, draw: 1 }, 'Sworn by light, kept by fire.'],
};

export const CARDS = {};
for (const [id, [name, suit, cost, power, fx, flavour]] of Object.entries(RAW)) {
  CARDS[id] = { id, name, suit, cost, power, fx, flavour };
}

// One line of rules text, generated from the effects so it can never drift
// from what the card actually does.
export function cardText(card) {
  const f = card.fx;
  const parts = [];
  if (f.dmg) parts.push(`Deal ${f.dmg}${f.pierce ? ' piercing' : ''} damage${f.drain ? ', drain half' : ''}`);
  if (f.shield) parts.push(`Gain ${f.shield} shield`);
  if (f.thorns) parts.push(`Thorns ${f.thorns}`);
  if (f.heal) parts.push(`Mend ${f.heal} life`);
  if (f.draw) parts.push(`Draw ${f.draw}`);
  if (f.ink) parts.push(`Gain ${f.ink} ink`);
  if (f.sap) parts.push(`Foe −${f.sap} ink next turn`);
  if (f.score) parts.push(`+${f.score} score`);
  return parts.join('. ') + '.';
}

// The player's 26-card ledger deck: a little of every suit, so resonance
// lines exist but must be found.
export const PLAYER_DECK = [
  'cinder_jab', 'cinder_jab', 'ember_lance', 'ember_lance', 'pyre_bloom',
  'ashen_riposte', 'kindled_edge', 'undertow', 'undertow', 'tidal_aegis',
  'second_current', 'drowning_bell', 'salt_mend', 'briar_wall', 'briar_wall',
  'sap_and_honey', 'rootbind', 'thorn_volley', 'old_growth', 'comet_fall',
  'nova_sigil', 'nova_sigil', 'starlit_ledger', 'astral_mend', 'fate_coin',
  'lantern_oath',
];

// The campaign: three duellists of the Ledger Court, each with a deck that
// leans harder into a suit and an AI that wastes less ink.
export const OPPONENTS = [
  {
    name: 'Pell the Cartographer',
    title: 'Keeper of Unfinished Maps',
    glyph: '🧭',
    life: 20,
    wit: 0.55, // how reliably the AI picks its best line (0..1)
    taunt: 'Every road you take, I have already drawn.',
    deck: [
      'cinder_jab', 'cinder_jab', 'ember_lance', 'kindled_edge', 'undertow',
      'tidal_aegis', 'second_current', 'second_current', 'salt_mend',
      'briar_wall', 'sap_and_honey', 'rootbind', 'thorn_volley',
      'starlit_ledger', 'fate_coin', 'nova_sigil', 'ashen_riposte',
      'tidal_aegis', 'cinder_jab', 'ember_lance', 'salt_mend', 'rootbind',
      'starlit_ledger', 'briar_wall',
    ],
  },
  {
    name: 'Sister Vane',
    title: 'Abbess of the Thorn Chapel',
    glyph: '🌿',
    life: 25,
    wit: 0.8,
    taunt: 'Confess quickly. The hedge is listening.',
    deck: [
      'briar_wall', 'briar_wall', 'old_growth', 'thorn_volley', 'thorn_volley',
      'sap_and_honey', 'sap_and_honey', 'rootbind', 'rootbind', 'undertow',
      'tidal_aegis', 'drowning_bell', 'ember_lance', 'ashen_riposte',
      'cinder_jab', 'astral_mend', 'nova_sigil', 'second_current',
      'salt_mend', 'briar_wall', 'thorn_volley', 'lantern_oath',
      'starlit_ledger', 'kindled_edge',
    ],
  },
  {
    name: 'The Ashen Admiral',
    title: 'Last Signatory of the Ledger',
    glyph: '⚓',
    life: 30,
    wit: 1,
    taunt: 'I have sunk fleets for smaller debts than yours.',
    deck: [
      'pyre_bloom', 'pyre_bloom', 'ember_lance', 'ember_lance', 'comet_fall',
      'lantern_oath', 'drowning_bell', 'undertow', 'undertow', 'nova_sigil',
      'nova_sigil', 'ashen_riposte', 'briar_wall', 'old_growth',
      'sap_and_honey', 'astral_mend', 'tidal_aegis', 'kindled_edge',
      'fate_coin', 'starlit_ledger', 'cinder_jab', 'thorn_volley',
      'second_current', 'rootbind',
    ],
  },
];
