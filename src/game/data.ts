import { ArenaType, RngFn, SpotName, Trait } from './types';

export const NAMES: readonly string[] = [
  'Ash', 'Briar', 'Cato', 'Dax', 'Elm', 'Fern', 'Gale', 'Hex',
  'Iris', 'Jade', 'Knox', 'Lark', 'Mags', 'Nox', 'Onyx', 'Pike',
  'Quill', 'Rue', 'Sage', 'Thorn', 'Uma', 'Vex', 'Wren', 'Yara',
];

export const TRAITS: readonly Trait[] = ['friendly', 'aggressive', 'cunning', 'timid', 'loyal'];

export const ALLY_ACCEPTANCE: Record<Trait, number> = {
  friendly: 0.8,
  loyal: 0.75,
  timid: 0.6,
  cunning: 0.5,
  aggressive: 0.2,
};

export const SPOTS: readonly SpotName[] = [
  'Cornucopia',
  'Forest',
  'Lake',
  'River',
  'Meadow',
  'Cave',
  'Cliffs',
  'Swamp',
  'Mountain',
  'Beach',
];

export interface ArenaDefinition {
  disasters: readonly string[];
  deaths: readonly string[];
}

export const LOCATIONS: Record<ArenaType, ArenaDefinition> = {
  Forest: {
    disasters: ['Wildfire', 'Flash flood'],
    deaths: [
      '{a} is mauled by a bear.|bear attack',
      '{a} falls from a tall tree.|fall from a tree',
      '{a} is bitten by a venomous snake.|snakebite',
    ],
  },
  Desert: {
    disasters: ['Sandstorm', 'Heat wave'],
    deaths: [
      '{a} collapses from heatstroke.|heatstroke',
      '{a} sinks into quicksand.|quicksand',
      '{a} is stung by a scorpion.|scorpion sting',
    ],
  },
  Arctic: {
    disasters: ['Blizzard', 'Avalanche'],
    deaths: [
      '{a} freezes to death.|hypothermia',
      '{a} falls through thin ice.|drowned under ice',
      '{a} is buried in a snowdrift.|buried in snow',
    ],
  },
  Jungle: {
    disasters: ['Monsoon', 'Mudslide'],
    deaths: [
      '{a} touches a poison dart frog.|frog poison',
      '{a} is crushed by a giant python.|python',
      '{a} is eaten by piranhas.|piranhas',
    ],
  },
  Swamp: {
    disasters: ['Toxic gas cloud', 'Rising tide'],
    deaths: [
      '{a} is dragged under by a crocodile.|crocodile',
      '{a} is lost in the bog and drowns.|bog',
      '{a} catches swamp fever.|swamp fever',
    ],
  },
  'Ruined city': {
    disasters: ['Building collapse', 'Gas explosion'],
    deaths: [
      '{a} is crushed by falling debris.|falling debris',
      '{a} steps on a landmine.|landmine',
      '{a} falls through a rotten floor.|fall',
    ],
  },
  Island: {
    disasters: ['Tidal wave', 'Volcanic eruption'],
    deaths: [
      '{a} is dragged off by a shark.|shark',
      '{a} drowns while swimming.|drowning',
      '{a} is hit by a falling coconut.|coconut',
    ],
  },
  Mountains: {
    disasters: ['Rockslide', 'Lightning storm'],
    deaths: [
      '{a} slips off a cliff.|fall from a cliff',
      '{a} suffers from altitude sickness.|altitude sickness',
      '{a} is struck by lightning.|lightning',
    ],
  },
};

export const ARENA_NAMES: readonly ArenaType[] = Object.keys(LOCATIONS) as ArenaType[];

export const GENERAL_DISASTERS: readonly string[] = ['Earthquake', 'Poison fog', 'Acid rain'];

export const ACCIDENT_DEATHS: readonly string[] = [
  '{a} eats poisonous nightlock berries.|nightlock',
  '{a} dies of dehydration.|dehydration',
  '{a} starves to death.|starvation',
  '{a} bleeds out from an old wound.|blood loss',
  '{a} dies of an infected wound.|infection',
  '{a} is killed by their own trap.|own trap',
  '{a} drinks tainted water.|tainted water',
  '{a} is stung to death by wasps.|wasp stings',
  '{a} falls asleep by the fire and never wakes.|smoke inhalation',
  '{a} dies from a spider bite.|spider venom',
  '{a} eats rotten meat.|food poisoning',
  '{a} is electrocuted by the arena force field.|force field',
  '{a} is hit by a stray arrow.|stray arrow',
  '{a} takes a bad fall and breaks their neck.|broken neck',
  '{a} is crushed by a falling boulder.|boulder',
];

export const PVP_DEATHS: readonly string[] = [
  '{a} stabs {b} with a knife.|stabbed',
  '{a} shoots {b} with an arrow.|arrow',
  '{a} bashes {b} with a rock.|blunt force',
  '{a} strangles {b}.|strangled',
  '{a} spears {b}.|speared',
  '{a} cuts down {b} with an axe.|axe',
  '{a} slits {b}’s throat in the night.|throat cut',
  '{a} pushes {b} off a ledge.|pushed off a ledge',
  '{a} drowns {b} in a stream.|drowned',
  '{a} throws a knife into {b}’s back.|thrown knife',
  '{a} poisons {b}’s food.|poisoned',
  '{a} snaps {b}’s neck.|snapped neck',
  '{a} sets a trap that kills {b}.|trap',
  '{a} runs {b} through with a sword.|sword',
  '{a} burns {b}’s camp, and {b} does not escape.|burned',
  '{a} strikes {b} with a mace.|mace',
  '{a} fires a slingshot into {b}’s head.|slingshot',
];

export const HURT_EVENTS: readonly string[] = [
  '{a} and {b} fight. {b} escapes wounded.',
  '{a} ambushes {b}, but {b} slips away injured.',
  '{a} wounds {b} with a thrown knife.',
  '{a} and {b} trade blows, then both flee.',
];

export const FLAVOR_EVENTS: readonly string[] = [
  '{a} builds a fire.',
  '{a} hunts for food.',
  '{a} finds a stream and refills their bottle.',
  '{a} hides in a bush and watches.',
  '{a} sharpens a stick into a spear.',
  '{a} forages for berries.',
  '{a} cries and thinks of home.',
  '{a} climbs a tree to sleep.',
  '{a} sets snares.',
  '{a} tends to a wound.',
  '{a} finds a sponsor parachute.',
  '{a} wanders in circles, lost.',
];

export const ALLY_EVENTS: readonly string[] = [
  '{a} and {b} share their food.',
  '{a} helps {b} treat a wound.',
  '{a} and {b} take turns keeping watch.',
  '{a} and {b} swap stories about home.',
];

export const MUTTS: readonly string[] = [
  'wolf mutts',
  'hybrid jabberjays',
  'tracker jackers',
  'lizard mutts',
  'muttations',
  'giant mutant wasps',
  'hybrid bears',
  'mutant monkeys',
];

export const DISASTER_DEATHS: readonly string[] = [
  '{a} is caught in the {e} and dies.',
  '{a} cannot escape the {e}.',
  '{a} is overwhelmed by the {e}.',
];

export const MUTT_DEATHS: readonly string[] = [
  '{a} is torn apart by the {e}.',
  '{a} is overrun by the {e}.',
  '{a} is dragged down by the {e}.',
];

export function safePick<T>(items: readonly T[], rng: RngFn, fallback: T): T {
  if (!items || items.length === 0) return fallback;
  const idx = Math.floor(rng() * items.length);
  const clamped = Math.max(0, Math.min(items.length - 1, idx));
  return items[clamped] ?? fallback;
}

export function shuffle<T>(items: readonly T[], rng: RngFn): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const clampedJ = Math.max(0, Math.min(i, j));
    const tmp = copy[i];
    copy[i] = copy[clampedJ];
    copy[clampedJ] = tmp;
  }
  return copy;
}

export function splitEventTemplate(raw: string, fallbackCause = 'unknown cause'): { template: string; cause: string } {
  const safeRaw = typeof raw === 'string' && raw.trim().length > 0 ? raw : `{a} dies.|${fallbackCause}`;
  const pipeIdx = safeRaw.indexOf('|');
  if (pipeIdx === -1) {
    return { template: safeRaw.trim(), cause: fallbackCause };
  }
  const template = safeRaw.slice(0, pipeIdx).trim() || `{a} dies.`;
  const cause = safeRaw.slice(pipeIdx + 1).trim() || fallbackCause;
  return { template, cause };
}

export function formatTemplate(
  template: string,
  aName: string | null | undefined,
  bName?: string | null,
  eventName?: string | null,
): string {
  const safeA = (aName ?? '').trim() || 'Unknown tribute';
  const safeB = (bName ?? '').trim() || 'another tribute';
  const safeE = (eventName ?? '').trim() || 'arena hazard';
  return String(template ?? '')
    .replace(/\{a\}/g, safeA)
    .replace(/\{b\}/g, safeB)
    .replace(/\{e\}/g, safeE);
}

export function pickSpotForText(context: string, currentPhase: string, rng: RngFn): SpotName {
  if (currentPhase === 'The Bloodbath') return 'Cornucopia';
  const text = context ?? '';
  if (/drown|ice|shark|piranha|crocodile|water|tide|stream|flood/i.test(text)) {
    return safePick(['Lake', 'River'] as const, rng, 'Lake');
  }
  if (/tree|bear|snake|wasp|spider|trap|arrow|burn|fire|bush|snare/i.test(text)) {
    return 'Forest';
  }
  if (/bog|swamp|frog|python/i.test(text)) {
    return 'Swamp';
  }
  if (/cliff|ledge|fall|neck|boulder|debris|altitude|lightning|rockslide/i.test(text)) {
    return safePick(['Cliffs', 'Mountain'] as const, rng, 'Mountain');
  }
  return safePick(SPOTS.slice(1), rng, 'Forest');
}

function escapeXml(str: string): string {
  return String(str).replace(/[&<>"]/g, (ch) => {
    switch (ch) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      default: return ch;
    }
  });
}

export function makeFallbackAvatar(name: string, index: number): string {
  const letter = escapeXml(((name ?? '').trim()[0] || '?').toUpperCase());
  const hue = Math.abs(index * 47) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="hsl(${hue},35%,38%)"/><text x="48" y="63" font-size="44" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif">${letter}</text></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}

export function makeLocationPlaceholder(spot: SpotName): string {
  const idx = Math.max(0, SPOTS.indexOf(spot));
  const hue = (idx * 36) % 360;
  const label = escapeXml(spot);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="hsl(${hue},28%,30%)"/><text x="160" y="98" font-size="26" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif">${label}</text></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}

export function isStabCause(cause: string): boolean {
  return /stabbed|throat|knife|sword|speared|axe/i.test(cause ?? '');
}
