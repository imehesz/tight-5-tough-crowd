// Builds a fresh, shuffled match deck out of the JSON data files.

let uidCounter = 1;
const nextUid = () => uidCounter++;

/** Fisher-Yates, optionally driven by a seeded RNG so matches can be replayed. */
export function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function makeComedianCard(c) {
  return {
    uid: nextUid(),
    type: 'comedian',
    id: c.id,
    name: c.name,
    text: '',
    head: c.head,
    tags: (c.tags || []).slice(),
    points: c.points ?? 1,
    effect: {},
  };
}

function makeSupportCard(def, type) {
  return {
    uid: nextUid(),
    type,
    id: def.id,
    name: def.name,
    text: def.text,
    tags: [],
    points: 0,
    effect: def.effect,
  };
}

/**
 * All 97 JAX comedians are eligible every match, but only `comedians_per_match`
 * of them are drafted into the deck -- so no two nights book the same lineup.
 */
export function buildDeck({ comedians, cards, config }, rng = Math.random) {
  const drafted = shuffle(comedians, rng).slice(0, config.comedians_per_match);
  const deck = drafted.map(makeComedianCard);

  const groups = [
    ['upgrades', 'upgrade'],
    ['downgrades', 'downgrade'],
    ['actions', 'action'],
    ['interrupts', 'interrupt'],
  ];
  for (const [key, type] of groups) {
    for (const def of cards[key] || []) {
      for (let i = 0; i < (def.copies || 1); i++) deck.push(makeSupportCard(def, type));
    }
  }

  return shuffle(deck, rng);
}

export function pickVenue(venues, rng = Math.random) {
  return venues[Math.floor(rng() * venues.length)];
}
