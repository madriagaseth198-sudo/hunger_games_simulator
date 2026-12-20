import {
  ACCIDENT_DEATHS,
  ALLY_ACCEPTANCE,
  ALLY_EVENTS,
  ARENA_NAMES,
  DISASTER_DEATHS,
  FLAVOR_EVENTS,
  formatTemplate,
  GENERAL_DISASTERS,
  HURT_EVENTS,
  isStabCause,
  LOCATIONS,
  makeFallbackAvatar,
  MUTT_DEATHS,
  MUTTS,
  NAMES,
  pickSpotForText,
  PVP_DEATHS,
  safePick,
  shuffle,
  splitEventTemplate,
  TRAITS,
} from './data';
import {
  ActivePhaseQueue,
  Alliance,
  ArenaType,
  EventKind,
  GamemakerKind,
  GameConfig,
  GameEvent,
  GameState,
  RngFn,
  RosterEntry,
  RosterPlan,
  SavedRosterData,
  SoundKind,
  SpotName,
  Trait,
  Tribute,
} from './types';

export const MIN_DISTRICTS = 1;
export const MAX_DISTRICTS = 12;
export const MIN_PER_DISTRICT = 1;
export const MAX_PER_DISTRICT = 4;

export const DEFAULT_CONFIG: GameConfig = {
  numDistricts: 12,
  perDistrict: 2,
  fillEmpty: true,
  careersAllied: true,
  loc: 'Forest',
  lethality: 1,
  gamemakerChance: 0.35,
  mutts: true,
  bloodbath: true,
  feast: true,
  volunteerIndex: -1,
};

export function clampInt(value: number, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(num)));
}

export function sanitizeArena(value: unknown): ArenaType {
  if (typeof value === 'string' && value in LOCATIONS) {
    return value as ArenaType;
  }
  return ARENA_NAMES[0] ?? 'Forest';
}

export function sanitizeConfig(raw: Partial<GameConfig> | null | undefined): GameConfig {
  const src = raw ?? {};
  const lethality = Number(src.lethality);
  const gmChance = Number(src.gamemakerChance);
  return {
    numDistricts: clampInt(src.numDistricts ?? DEFAULT_CONFIG.numDistricts, MIN_DISTRICTS, MAX_DISTRICTS, DEFAULT_CONFIG.numDistricts),
    perDistrict: clampInt(src.perDistrict ?? DEFAULT_CONFIG.perDistrict, MIN_PER_DISTRICT, MAX_PER_DISTRICT, DEFAULT_CONFIG.perDistrict),
    fillEmpty: src.fillEmpty !== undefined ? Boolean(src.fillEmpty) : DEFAULT_CONFIG.fillEmpty,
    careersAllied: src.careersAllied !== undefined ? Boolean(src.careersAllied) : DEFAULT_CONFIG.careersAllied,
    loc: sanitizeArena(src.loc),
    lethality: Number.isFinite(lethality) && lethality > 0 ? Math.min(5, Math.max(0.1, lethality)) : DEFAULT_CONFIG.lethality,
    gamemakerChance: Number.isFinite(gmChance) ? Math.min(1, Math.max(0, gmChance)) : DEFAULT_CONFIG.gamemakerChance,
    mutts: src.mutts !== undefined ? Boolean(src.mutts) : DEFAULT_CONFIG.mutts,
    bloodbath: src.bloodbath !== undefined ? Boolean(src.bloodbath) : DEFAULT_CONFIG.bloodbath,
    feast: src.feast !== undefined ? Boolean(src.feast) : DEFAULT_CONFIG.feast,
    volunteerIndex: Number.isInteger(src.volunteerIndex) ? Number(src.volunteerIndex) : -1,
  };
}

export function sanitizeRosterEntry(raw: unknown, index: number): RosterEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawName = typeof obj.name === 'string' ? obj.name.trim() : '';
  const name = (rawName || `Tribute ${index + 1}`).slice(0, 32);
  const rawImg = typeof obj.img === 'string' ? obj.img : '';
  const img = rawImg.startsWith('data:image/') || rawImg.startsWith('http://') || rawImg.startsWith('https://')
    ? rawImg
    : makeFallbackAvatar(name, index);
  const id = typeof obj.id === 'string' && obj.id.trim()
    ? obj.id
    : `t-${index}-${name.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
  const rawDistrict = obj.district;
  const district = typeof rawDistrict === 'number' && Number.isInteger(rawDistrict) && rawDistrict >= 1
    ? rawDistrict
    : null;
  return { id, name, img, district };
}

export function sanitizeSavedRosters(raw: unknown): Record<string, SavedRosterData> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, SavedRosterData> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const cleanKey = key.trim();
    if (!cleanKey) continue;
    if (Array.isArray(value)) {
      const entries = value
        .map((item, idx) => sanitizeRosterEntry(item, idx))
        .filter((item): item is RosterEntry => item !== null);
      if (entries.length > 0) {
        result[cleanKey] = { entries };
      }
    } else if (value && typeof value === 'object') {
      const obj = value as Record<string, unknown>;
      if (!Array.isArray(obj.entries)) continue;
      const entries = obj.entries
        .map((item, idx) => sanitizeRosterEntry(item, idx))
        .filter((item): item is RosterEntry => item !== null);
      if (entries.length > 0) {
        result[cleanKey] = {
          entries,
          numDistricts: typeof obj.numDistricts === 'number'
            ? clampInt(obj.numDistricts, MIN_DISTRICTS, MAX_DISTRICTS, 12)
            : undefined,
          perDistrict: typeof obj.perDistrict === 'number'
            ? clampInt(obj.perDistrict, MIN_PER_DISTRICT, MAX_PER_DISTRICT, 2)
            : undefined,
        };
      }
    }
  }
  return result;
}

export function buildRosterPlan(
  roster: readonly RosterEntry[],
  rawNumDistricts: number,
  rawPerDistrict: number,
  fillEmpty: boolean,
  volunteerIndex: number,
): RosterPlan {
  const numDistricts = clampInt(rawNumDistricts, MIN_DISTRICTS, MAX_DISTRICTS, 12);
  const perDistrict = clampInt(rawPerDistrict, MIN_PER_DISTRICT, MAX_PER_DISTRICT, 2);
  const maxSlots = numDistricts * perDistrict;

  const districtCounts: Record<number, number> = {};
  for (let d = 1; d <= numDistricts; d++) {
    districtCounts[d] = 0;
  }

  const assigned: Array<{ entry: RosterEntry; sourceIndex: number; district: number }> = [];
  const excludedEntries: Array<{ entry: RosterEntry; sourceIndex: number; reason: string }> = [];
  const pendingUnpinned: Array<{ entry: RosterEntry; sourceIndex: number }> = [];

  // Pass 1: place entries that have a valid pinned district inside [1, numDistricts]
  roster.forEach((entry, sourceIndex) => {
    const pinned = entry?.district;
    if (typeof pinned === 'number' && Number.isInteger(pinned) && pinned >= 1) {
      if (pinned <= numDistricts && districtCounts[pinned] < perDistrict) {
        districtCounts[pinned]++;
        assigned.push({ entry, sourceIndex, district: pinned });
      } else {
        // Re-slot overflow/out-of-range pinned entries sequentially only if space exists
        pendingUnpinned.push({ entry, sourceIndex });
      }
    } else {
      pendingUnpinned.push({ entry, sourceIndex });
    }
  });

  // Pass 2: assign remaining entries to the first district with open space
  for (const item of pendingUnpinned) {
    let placedDistrict = -1;
    for (let d = 1; d <= numDistricts; d++) {
      if (districtCounts[d] < perDistrict) {
        placedDistrict = d;
        break;
      }
    }
    if (placedDistrict === -1) {
      excludedEntries.push({
        entry: item.entry,
        sourceIndex: item.sourceIndex,
        reason: `Exceeds ${maxSlots}-tribute limit (${numDistricts} × ${perDistrict}).`,
      });
    } else {
      districtCounts[placedDistrict]++;
      assigned.push({ entry: item.entry, sourceIndex: item.sourceIndex, district: placedDistrict });
    }
  }

  // Sort strictly by district ascending, preserving relative order inside each district
  assigned.sort((a, b) => a.district - b.district || a.sourceIndex - b.sourceIndex);

  const mappedVolunteerSlot = volunteerIndex >= 0
    ? assigned.findIndex((item) => item.sourceIndex === volunteerIndex)
    : -1;

  const activeCount = fillEmpty ? maxSlots : assigned.length;

  return {
    numDistricts,
    perDistrict,
    maxSlots,
    activeCount,
    activeEntries: assigned,
    excludedEntries,
    districtCounts,
    volunteerInBounds: volunteerIndex < 0 || mappedVolunteerSlot >= 0,
    mappedVolunteerSlot,
  };
}

function cloneState(state: GameState): GameState {
  return {
    ...state,
    config: { ...state.config },
    tributes: state.tributes.map((t) => ({ ...t, historyIds: t.historyIds.slice() })),
    alliances: state.alliances.map((a) => ({ ...a, memberIds: a.memberIds.slice() })),
    events: state.events.slice(),
    fallenPendingCannon: state.fallenPendingCannon.slice(),
    selectedIds: state.selectedIds.slice(),
    phaseQueue: state.phaseQueue
      ? {
          ...state.phaseQueue,
          feastPool: state.phaseQueue.feastPool.slice(),
          gmPool: state.phaseQueue.gmPool.slice(),
          pool: state.phaseQueue.pool.slice(),
        }
      : null,
    soundQueue: [],
    statusMessage: '',
    statusTone: 'none',
  };
}

export function getAliveTributes(state: GameState): Tribute[] {
  return state.tributes.filter((t) => t.alive);
}

function getTribute(state: GameState, id: number | null | undefined): Tribute | null {
  if (id == null || !Number.isInteger(id)) return null;
  const t = state.tributes[id];
  return t ?? null;
}

function areAllied(state: GameState, aId: number, bId: number): boolean {
  return state.alliances.some((g) => g.memberIds.includes(aId) && g.memberIds.includes(bId));
}

function addEvent(
  state: GameState,
  text: string,
  tributeIds: number[],
  kind: EventKind,
  badge: string,
  spot: SpotName | '',
  rng: RngFn,
  phaseOverride?: string,
): GameEvent {
  const safeIds = tributeIds.filter((id) => getTribute(state, id) !== null);
  const safePhase = phaseOverride ?? (state.currentPhase || 'The Reaping');
  const safeText = String(text ?? '').trim() || 'A quiet moment passes in the arena.';
  const finalSpot: SpotName | '' = spot === '' ? '' : spot || pickSpotForText(safeText, safePhase, rng);

  const event: GameEvent = {
    id: state.events.length,
    phase: safePhase,
    text: safeText,
    tributeIds: safeIds,
    kind,
    badge: String(badge ?? ''),
    spot: finalSpot,
  };
  state.events.push(event);

  if (badge !== 'CANNON') {
    for (const id of safeIds) {
      const t = getTribute(state, id);
      if (t) t.historyIds.push(event.id);
    }
    if (kind === 'death' && safeIds.length > 0) {
      const victim = getTribute(state, safeIds[safeIds.length - 1]);
      if (victim && !victim.alive && victim.deathEventId === null) {
        victim.deathEventId = event.id;
      }
    }
  }

  return event;
}

function registerKill(
  state: GameState,
  victim: Tribute,
  cause: string,
  killer: Tribute | null,
  spot: SpotName | null,
  sourceLabel: string | null,
  rng: RngFn,
): SpotName {
  const cleanCause = (cause ?? '').trim() || 'unknown cause';
  const finalSpot = spot ?? pickSpotForText(cleanCause, state.currentPhase, rng);
  victim.alive = false;
  victim.cause = cleanCause;
  victim.killedById = killer ? killer.id : null;
  victim.sourceLabel = sourceLabel || (killer ? killer.name : 'The arena');
  victim.deathPhase = state.currentPhase;
  victim.deathSpot = finalSpot;
  if (killer) {
    killer.kills++;
    state.soundQueue.push(isStabCause(cleanCause) ? 'stab' : 'weapons');
  }
  state.fallenPendingCannon.push(victim.id);
  state.selectedIds = state.selectedIds.filter((id) => id !== victim.id);
  return finalSpot;
}

function fireCannons(state: GameState, rng: RngFn): void {
  const fallen = state.fallenPendingCannon
    .map((id) => getTribute(state, id))
    .filter((t): t is Tribute => t !== null && !t.alive);
  if (fallen.length === 0) {
    state.fallenPendingCannon = [];
    return;
  }

  fallen.forEach(() => state.soundQueue.push('cannon'));
  const names = fallen.map((t) => `${t.name} (D${t.district})`).join(', ');
  addEvent(
    state,
    `${fallen.length} cannon${fallen.length > 1 ? 's fire' : ' fires'}. Fallen: ${names}`,
    fallen.map((t) => t.id),
    'death',
    'CANNON',
    '',
    rng,
  );
  state.fallenPendingCannon = [];
}

function checkGameOver(state: GameState, rng: RngFn): void {
  const alive = getAliveTributes(state);
  if (state.over || alive.length > 1) return;
  state.over = true;
  state.phaseQueue = null;
  fireCannons(state, rng);
  if (alive.length === 1) {
    const victor = alive[0];
    state.soundQueue.push('victor');
    addEvent(
      state,
      `${victor.name} of District ${victor.district} wins the Hunger Games with ${victor.kills} kill${victor.kills === 1 ? '' : 's'}!`,
      [victor.id],
      'gm',
      'VICTOR',
      '',
      rng,
    );
  } else {
    addEvent(state, 'Nobody survives. There is no victor.', [], 'gm', 'NO VICTOR', '', rng);
  }
}

function joinAllianceGroup(state: GameState, memberIds: number[]): void {
  const uniqueIds = Array.from(new Set(memberIds.filter((id) => {
    const t = getTribute(state, id);
    return t !== null && t.alive;
  })));
  if (uniqueIds.length < 2) return;

  state.alliances = state.alliances
    .map((g) => ({ ...g, memberIds: g.memberIds.filter((id) => !uniqueIds.includes(id)) }))
    .filter((g) => g.memberIds.length > 1);

  state.allianceCounter++;
  state.alliances.push({ name: `Alliance ${state.allianceCounter}`, memberIds: uniqueIds });
}

export interface CreateGameResult {
  state: GameState | null;
  error: string | null;
}

export function createInitialGameState(
  roster: readonly RosterEntry[],
  rawConfig: Partial<GameConfig>,
  rng: RngFn = Math.random,
): CreateGameResult {
  const config = sanitizeConfig(rawConfig);
  const plan = buildRosterPlan(
    roster,
    config.numDistricts,
    config.perDistrict,
    config.fillEmpty,
    config.volunteerIndex,
  );

  if (plan.activeCount < 2) {
    return {
      state: null,
      error: 'You need at least 2 tributes. Upload more images, add tributes, or turn on random fill.',
    };
  }

  const shuffledNames = shuffle(NAMES, rng);
  let nameCursor = 0;
  const tributes: Tribute[] = [];

  const nextRandomName = (): string => {
    const base = shuffledNames[nameCursor % shuffledNames.length] ?? 'Tribute';
    const cycle = Math.floor(nameCursor / shuffledNames.length);
    nameCursor++;
    return cycle > 0 ? `${base} ${cycle + 1}` : base;
  };

  if (config.fillEmpty) {
    // Group active uploaded entries by district so every district 1..nd gets exact pd tributes
    const byDistrict = new Map<number, Array<{ entry: RosterEntry; sourceIndex: number }>>();
    for (let d = 1; d <= config.numDistricts; d++) byDistrict.set(d, []);
    for (const item of plan.activeEntries) {
      const list = byDistrict.get(item.district);
      if (list && list.length < config.perDistrict) {
        list.push({ entry: item.entry, sourceIndex: item.sourceIndex });
      }
    }

    let idCounter = 0;
    for (let d = 1; d <= config.numDistricts; d++) {
      const list = byDistrict.get(d) ?? [];
      for (let slot = 0; slot < config.perDistrict; slot++) {
        const uploaded = list[slot];
        if (uploaded) {
          const cleanName = uploaded.entry.name.trim() || `Tribute ${idCounter + 1}`;
          tributes.push({
            id: idCounter,
            name: cleanName,
            img: uploaded.entry.img || makeFallbackAvatar(cleanName, idCounter),
            district: d,
            alive: true,
            injured: false,
            kills: 0,
            trait: safePick(TRAITS, rng, 'friendly'),
            isVolunteer: config.volunteerIndex >= 0 && uploaded.sourceIndex === config.volunteerIndex,
            historyIds: [],
            cause: null,
            killedById: null,
            sourceLabel: null,
            deathPhase: null,
            deathSpot: null,
            deathEventId: null,
          });
        } else {
          const rndName = nextRandomName();
          tributes.push({
            id: idCounter,
            name: rndName,
            img: makeFallbackAvatar(rndName, idCounter),
            district: d,
            alive: true,
            injured: false,
            kills: 0,
            trait: safePick(TRAITS, rng, 'friendly'),
            isVolunteer: false,
            historyIds: [],
            cause: null,
            killedById: null,
            sourceLabel: null,
            deathPhase: null,
            deathSpot: null,
            deathEventId: null,
          });
        }
        idCounter++;
      }
    }
  } else {
    plan.activeEntries.forEach((item, idx) => {
      const cleanName = item.entry.name.trim() || `Tribute ${idx + 1}`;
      tributes.push({
        id: idx,
        name: cleanName,
        img: item.entry.img || makeFallbackAvatar(cleanName, idx),
        district: item.district,
        alive: true,
        injured: false,
        kills: 0,
        trait: safePick(TRAITS, rng, 'friendly'),
        isVolunteer: config.volunteerIndex >= 0 && item.sourceIndex === config.volunteerIndex,
        historyIds: [],
        cause: null,
        killedById: null,
        sourceLabel: null,
        deathPhase: null,
        deathSpot: null,
        deathEventId: null,
      });
    });
  }

  const state: GameState = {
    config,
    tributes,
    alliances: [],
    events: [],
    fallenPendingCannon: [],
    selectedIds: [],
    step: 0,
    dayNumber: 1,
    currentPhase: 'The Reaping',
    over: false,
    allianceCounter: 0,
    phaseQueue: null,
    soundQueue: [],
    statusMessage: '',
    statusTone: 'none',
  };

  if (config.careersAllied) {
    const careerIds = tributes.filter((t) => t.district === 1 || t.district === 2 || t.district === 4).map((t) => t.id);
    if (careerIds.length > 1) {
      state.alliances.push({ name: 'Careers', memberIds: careerIds });
    }
  }

  const volunteer = tributes.find((t) => t.isVolunteer) ?? null;
  if (volunteer) {
    addEvent(
      state,
      `${volunteer.name} volunteers as tribute for District ${volunteer.district}!`,
      [volunteer.id],
      'normal',
      'VOLUNTEER',
      '',
      rng,
    );
  }

  for (let d = 1; d <= config.numDistricts; d++) {
    const group = tributes.filter((t) => t.district === d);
    if (group.length === 0) continue;
    const labelList = group.length === 1
      ? group[0].name
      : group.length === 2
        ? `${group[0].name} and ${group[1].name}`
        : `${group.slice(0, -1).map((t) => t.name).join(', ')}, and ${group[group.length - 1].name}`;
    addEvent(state, `District ${d}: ${labelList}`, group.map((t) => t.id), 'normal', '', '', rng);
  }

  if (plan.excludedEntries.length > 0) {
    state.statusMessage = `${plan.excludedEntries.length} extra uploaded image${plan.excludedEntries.length > 1 ? 's were' : ' was'} left out to match ${config.numDistricts} districts × ${config.perDistrict} tributes.`;
    state.statusTone = 'info';
  }

  return { state, error: null };
}

function buildPhaseQueue(state: GameState, rng: RngFn): ActivePhaseQueue {
  const n = state.step - (state.config.bloodbath ? 1 : 0);
  const isBloodbath = n < 0;
  const isNight = n >= 0 && n % 2 === 1;
  const dayNumber = Math.floor(Math.max(n, 0) / 2) + 1;
  const name = isBloodbath ? 'The Bloodbath' : `${isNight ? 'Night' : 'Day'} ${dayNumber}`;

  const aliveIds = shuffle(getAliveTributes(state).map((t) => t.id), rng);
  const pendingFeast = n === 4 && state.config.feast && aliveIds.length >= 2;
  const pendingGm = !isBloodbath && aliveIds.length >= 2 && rng() < state.config.gamemakerChance;

  let gmEventName = '';
  let gmIsMutt = false;
  let gmBadge = '';
  let gmPool: number[] = [];

  if (pendingGm) {
    const arenaDef = LOCATIONS[state.config.loc] ?? LOCATIONS.Forest;
    gmIsMutt = state.config.mutts && rng() < 0.4;
    gmEventName = (
      gmIsMutt
        ? safePick(MUTTS, rng, 'wolf mutts')
        : safePick([...arenaDef.disasters, ...GENERAL_DISASTERS], rng, 'Wildfire')
    ).toLowerCase();
    gmBadge = gmIsMutt ? 'MUTTS - GAMEMAKERS' : 'GAMEMAKERS';
    const targetCount = gmIsMutt
      ? Math.min(4, Math.ceil(aliveIds.length / 4))
      : Math.ceil(aliveIds.length * 0.4);
    gmPool = shuffle(aliveIds, rng).slice(0, Math.max(1, targetCount));
  }

  const feastPool = pendingFeast
    ? shuffle(aliveIds, rng).slice(0, Math.max(2, Math.ceil(aliveIds.length * 0.6)))
    : [];

  let stage: ActivePhaseQueue['stage'] = 'main';
  if (pendingFeast) stage = 'feast_header';
  else if (pendingGm) stage = 'gm_header';

  return {
    name,
    dayNumber,
    isBloodbath,
    isNight,
    pendingFeast,
    pendingGm,
    feastPool,
    gmPool,
    gmEventName,
    gmIsMutt,
    gmBadge,
    gmHeaderPending: pendingGm,
    feastHeaderPending: pendingFeast,
    pool: aliveIds,
    stage,
  };
}

function stepQueueOnce(state: GameState, rng: RngFn): boolean {
  const q = state.phaseQueue;
  if (!q || q.stage === 'done') return true;

  const arenaDef = LOCATIONS[state.config.loc] ?? LOCATIONS.Forest;

  if (q.stage === 'feast_header') {
    state.soundQueue.push('feast');
    addEvent(
      state,
      'The Gamemakers announce a feast at the Cornucopia. Each backpack holds what a tribute needs most.',
      [],
      'gm',
      'FEAST',
      'Cornucopia',
      rng,
    );
    q.feastHeaderPending = false;
    q.stage = 'feast_events';
    return false;
  }

  if (q.stage === 'feast_events') {
    while (q.feastPool.length > 0) {
      const aId = q.feastPool.pop();
      const a = getTribute(state, aId);
      if (!a || !a.alive) continue;

      let b: Tribute | null = null;
      if (q.feastPool.length > 0 && rng() < 0.6) {
        while (q.feastPool.length > 0) {
          const cand = getTribute(state, q.feastPool.pop());
          if (cand && cand.alive && cand.id !== a.id) {
            b = cand;
            break;
          }
        }
      }

      if (!b) {
        addEvent(
          state,
          formatTemplate('{a} grabs a backpack and flees.', a.name),
          [a.id],
          'normal',
          'FEAST',
          'Cornucopia',
          rng,
        );
        return false;
      }

      const winner = rng() < 0.5 ? a : b;
      const loser = winner.id === a.id ? b : a;
      if (rng() < 0.7 * state.config.lethality) {
        const { template, cause } = splitEventTemplate(safePick(PVP_DEATHS, rng, '{a} kills {b}.|killed'), 'killed');
        const spot = registerKill(state, loser, cause, winner, 'Cornucopia', winner.name, rng);
        addEvent(state, formatTemplate(template, winner.name, loser.name), [winner.id, loser.id], 'death', 'FEAST', spot, rng);
      } else {
        loser.injured = true;
        state.soundQueue.push('weapons');
        addEvent(
          state,
          formatTemplate('{a} wounds {b} over a backpack, and {b} runs.', winner.name, loser.name),
          [winner.id, loser.id],
          'normal',
          'FEAST',
          'Cornucopia',
          rng,
        );
      }
      return false;
    }
    q.stage = q.pendingGm ? 'gm_header' : 'main';
    return stepQueueOnce(state, rng);
  }

  if (q.stage === 'gm_header') {
    const hasDead = state.tributes.some((t) => !t.alive);
    const title = q.gmIsMutt
      ? `The Gamemakers release ${q.gmEventName} into the arena!${hasDead ? ' Each one wears the eyes of a fallen tribute.' : ''}`
      : `${q.gmEventName.charAt(0).toUpperCase() + q.gmEventName.slice(1)} strikes the arena!`;
    addEvent(state, title, [], 'gm', q.gmBadge, '', rng);
    q.gmHeaderPending = false;
    q.stage = 'gm_events';
    return false;
  }

  if (q.stage === 'gm_events') {
    while (q.gmPool.length > 0) {
      const t = getTribute(state, q.gmPool.pop());
      if (!t || !t.alive) continue;
      if (rng() < 0.4 * state.config.lethality + (t.injured ? 0.25 : 0)) {
        const template = safePick(q.gmIsMutt ? MUTT_DEATHS : DISASTER_DEATHS, rng, '{a} cannot escape the {e}.');
        const spot = registerKill(state, t, q.gmEventName, null, null, `The Gamemakers (${q.gmEventName})`, rng);
        addEvent(
          state,
          formatTemplate(template, t.name, null, q.gmEventName),
          [t.id],
          'death',
          q.gmBadge,
          spot,
          rng,
        );
      } else {
        t.injured = true;
        addEvent(state, `${t.name} barely survives and is wounded.`, [t.id], 'normal', q.gmBadge, pickSpotForText(q.gmEventName, state.currentPhase, rng), rng);
      }
      return false;
    }
    q.stage = 'main';
    return stepQueueOnce(state, rng);
  }

  if (q.stage === 'main') {
    while (q.pool.length > 0) {
      const a = getTribute(state, q.pool.pop());
      if (!a || !a.alive) continue;

      const deathChance = state.config.lethality * (a.injured ? 1.6 : 1) * (q.isBloodbath ? 2.2 : 1) * 0.08;
      const roll = rng();
      const others = q.pool
        .map((id) => getTribute(state, id))
        .filter((t): t is Tribute => t !== null && t.alive && t.id !== a.id);

      // Environmental / arena accident death
      if (roll < deathChance) {
        const sourceList = rng() < 0.4 ? arenaDef.deaths : ACCIDENT_DEATHS;
        const { template, cause } = splitEventTemplate(safePick(sourceList, rng, '{a} dies from an accident.|accident'), 'accident');
        const spot = registerKill(state, a, cause, null, null, 'The arena', rng);
        addEvent(state, formatTemplate(template, a.name), [a.id], 'death', '', spot, rng);
        return false;
      }

      // PvP encounter
      if (roll < deathChance + (q.isBloodbath ? 0.6 : 0.3) && others.length > 0) {
        const allowBetrayal = rng() < 0.04;
        const candidates = allowBetrayal ? others : others.filter((x) => !areAllied(state, a.id, x.id));
        if (candidates.length > 0) {
          const b = safePick(candidates, rng, candidates[0]);
          const bIdx = q.pool.indexOf(b.id);
          if (bIdx >= 0) q.pool.splice(bIdx, 1);

          const score = (t: Tribute) => (t.trait === 'aggressive' ? 1.4 : 1) * (t.injured ? 0.6 : 1) * (0.6 + rng());
          const winner = score(a) >= score(b) ? a : b;
          const loser = winner.id === a.id ? b : a;
          const wasAllied = areAllied(state, winner.id, loser.id);

          if (rng() < 0.55 * state.config.lethality + 0.2) {
            const { template, cause } = splitEventTemplate(safePick(PVP_DEATHS, rng, '{a} kills {b}.|killed'), 'killed');
            const spot = registerKill(state, loser, cause, winner, null, winner.name, rng);
            const suffix = wasAllied ? ' Betrayal!' : '';
            addEvent(
              state,
              formatTemplate(template, winner.name, loser.name) + suffix,
              [winner.id, loser.id],
              'death',
              '',
              spot,
              rng,
            );
          } else {
            loser.injured = true;
            state.soundQueue.push('weapons');
            const hurtText = formatTemplate(safePick(HURT_EVENTS, rng, '{a} wounds {b}.'), winner.name, loser.name);
            addEvent(state, hurtText, [winner.id, loser.id], 'normal', '', pickSpotForText(hurtText, state.currentPhase, rng), rng);
          }
          return false;
        }
      }

      // Alliance moment
      const mate = others.find((x) => areAllied(state, a.id, x.id));
      if (mate && roll < deathChance + 0.45) {
        const mIdx = q.pool.indexOf(mate.id);
        if (mIdx >= 0) q.pool.splice(mIdx, 1);
        const allyText = formatTemplate(safePick(ALLY_EVENTS, rng, '{a} and {b} share their food.'), a.name, mate.name);
        addEvent(state, allyText, [a.id, mate.id], 'normal', '', pickSpotForText(allyText, state.currentPhase, rng), rng);
        return false;
      }

      // Flavor / recovery
      if (a.injured && rng() < 0.3) a.injured = false;
      const flavorText = formatTemplate(safePick(FLAVOR_EVENTS, rng, '{a} builds a fire.'), a.name);
      addEvent(state, flavorText, [a.id], 'normal', '', pickSpotForText(flavorText, state.currentPhase, rng), rng);
      return false;
    }
    q.stage = 'done';
    return true;
  }

  return true;
}

function beginNextPhaseIfNeeded(state: GameState, rng: RngFn): void {
  if (state.phaseQueue) return;
  const q = buildPhaseQueue(state, rng);
  state.phaseQueue = q;
  state.dayNumber = q.dayNumber;
  state.currentPhase = q.name;
  addEvent(state, q.name, [], 'phase', '', '', rng, q.name);
}

function finishPhase(state: GameState, rng: RngFn): void {
  state.phaseQueue = null;
  fireCannons(state, rng);
  state.step++;
  checkGameOver(state, rng);
}

export function advancePhase(prevState: GameState, rng: RngFn = Math.random): GameState {
  const state = cloneState(prevState);
  if (state.over) {
    state.statusMessage = 'The Games are already over. Start a new game or play again.';
    state.statusTone = 'info';
    return state;
  }

  beginNextPhaseIfNeeded(state, rng);

  // Hard iteration guard prevents any infinite loop under abnormal state
  const maxSteps = Math.max(20, state.tributes.length * 4 + 20);
  for (let i = 0; i < maxSteps; i++) {
    if (stepQueueOnce(state, rng)) break;
  }

  finishPhase(state, rng);
  return state;
}

export function advanceSingleEvent(prevState: GameState, rng: RngFn = Math.random): GameState {
  const state = cloneState(prevState);
  if (state.over) return state;

  beginNextPhaseIfNeeded(state, rng);
  const done = stepQueueOnce(state, rng);
  if (done) {
    finishPhase(state, rng);
  } else {
    fireCannons(state, rng);
    checkGameOver(state, rng);
  }
  return state;
}

export function triggerGamemakerEvent(
  prevState: GameState,
  kind: GamemakerKind,
  rng: RngFn = Math.random,
): GameState {
  const state = cloneState(prevState);
  if (state.over) {
    state.statusMessage = 'Cannot trigger Gamemaker events after the Games have ended.';
    state.statusTone = 'info';
    return state;
  }

  const alive = getAliveTributes(state);
  if (alive.length < 2) {
    state.statusMessage = 'Need at least 2 living tributes to trigger a Gamemaker event.';
    state.statusTone = 'info';
    return state;
  }

  const arenaDef = LOCATIONS[state.config.loc] ?? LOCATIONS.Forest;
  const isMutt = kind === 'mutt';
  const eventName = (
    isMutt
      ? safePick(MUTTS, rng, 'wolf mutts')
      : safePick([...arenaDef.disasters, ...GENERAL_DISASTERS], rng, 'Wildfire')
  ).toLowerCase();
  const badge = isMutt ? 'MUTTS - GAMEMAKERS' : 'GAMEMAKERS';
  const hasDead = state.tributes.some((t) => !t.alive);
  addEvent(
    state,
    isMutt
      ? `The Gamemakers release ${eventName} into the arena!${hasDead ? ' Each one wears the eyes of a fallen tribute.' : ''}`
      : `${eventName.charAt(0).toUpperCase() + eventName.slice(1)} strikes the arena!`,
    [],
    'gm',
    badge,
    '',
    rng,
  );

  const count = isMutt
    ? Math.min(4, Math.ceil(alive.length / 4))
    : Math.ceil(alive.length * 0.4);
  const targets = shuffle(alive.map((t) => t.id), rng).slice(0, Math.max(1, count));

  for (const id of targets) {
    const t = getTribute(state, id);
    if (!t || !t.alive) continue;
    if (rng() < 0.4 * state.config.lethality + (t.injured ? 0.25 : 0)) {
      const template = safePick(isMutt ? MUTT_DEATHS : DISASTER_DEATHS, rng, '{a} cannot escape the {e}.');
      const spot = registerKill(state, t, eventName, null, null, `The Gamemakers (${eventName})`, rng);
      addEvent(state, formatTemplate(template, t.name, null, eventName), [t.id], 'death', badge, spot, rng);
    } else {
      t.injured = true;
      addEvent(state, `${t.name} barely survives and is wounded.`, [t.id], 'normal', badge, pickSpotForText(eventName, state.currentPhase, rng), rng);
    }
  }

  fireCannons(state, rng);
  checkGameOver(state, rng);
  return state;
}

export interface KillOption {
  code: string;
  label: string;
  template: string;
  cause: string;
  byHand: boolean;
}

export function getKillOptions(): KillOption[] {
  const options: KillOption[] = [
    { code: 'r', label: 'Random method', template: '', cause: '', byHand: false },
  ];
  PVP_DEATHS.forEach((raw, i) => {
    const { template, cause } = splitEventTemplate(raw, 'killed');
    options.push({ code: `p${i}`, label: `By hand: ${cause}`, template, cause, byHand: true });
  });
  ACCIDENT_DEATHS.forEach((raw, i) => {
    const { template, cause } = splitEventTemplate(raw, 'accident');
    options.push({ code: `d${i}`, label: `Accident: ${cause}`, template, cause, byHand: false });
  });
  return options;
}

export function resolveKillMethod(code: string, rng: RngFn): { template: string; cause: string; byHand: boolean } {
  let effective = code || 'r';
  if (effective === 'r') {
    if (rng() < 0.7) {
      effective = `p${Math.floor(rng() * PVP_DEATHS.length)}`;
    } else {
      effective = `d${Math.floor(rng() * ACCIDENT_DEATHS.length)}`;
    }
  }
  if (effective.startsWith('p')) {
    const idx = clampInt(Number(effective.slice(1)), 0, PVP_DEATHS.length - 1, 0);
    const { template, cause } = splitEventTemplate(PVP_DEATHS[idx], 'killed');
    return { template, cause, byHand: true };
  }
  const idx = clampInt(Number(effective.slice(1)), 0, ACCIDENT_DEATHS.length - 1, 0);
  const { template, cause } = splitEventTemplate(ACCIDENT_DEATHS[idx], 'accident');
  return { template, cause, byHand: false };
}

export function killSelectedTributes(
  prevState: GameState,
  killCode: string,
  rng: RngFn = Math.random,
): GameState {
  const state = cloneState(prevState);
  if (state.over) {
    state.statusMessage = 'The Games are already over.';
    state.statusTone = 'info';
    return state;
  }

  const targets = state.selectedIds
    .map((id) => getTribute(state, id))
    .filter((t): t is Tribute => t !== null && t.alive);

  if (targets.length === 0) {
    state.statusMessage = 'Tick at least one living tribute first.';
    state.statusTone = 'error';
    return state;
  }

  const volunteer = state.tributes.find((t) => t.isVolunteer && t.alive) ?? null;

  for (const target of targets) {
    if (!target.alive) continue;
    const method = resolveKillMethod(killCode, rng);
    const killer = method.byHand && volunteer && volunteer.id !== target.id ? volunteer : null;

    if (killer && rng() > 0.7) {
      killer.injured = true;
      state.soundQueue.push('weapons');
      addEvent(
        state,
        formatTemplate('{a} tries to kill {b} but is wounded in the struggle!', killer.name, target.name),
        [killer.id, target.id],
        'normal',
        'KILL ATTEMPT',
        pickSpotForText(method.cause, state.currentPhase, rng),
        rng,
      );
      continue;
    }

    const spot = registerKill(
      state,
      target,
      method.cause,
      killer,
      null,
      method.byHand && !killer ? 'A mysterious hand' : null,
      rng,
    );
    const text = method.byHand
      ? formatTemplate(method.template, killer ? killer.name : 'A mysterious hand', target.name)
      : formatTemplate(method.template, target.name);
    addEvent(
      state,
      text,
      killer ? [killer.id, target.id] : [target.id],
      'death',
      'KILL',
      spot,
      rng,
    );
  }

  fireCannons(state, rng);
  checkGameOver(state, rng);
  return state;
}

export function formAlliance(prevState: GameState, rng: RngFn = Math.random): GameState {
  const state = cloneState(prevState);
  if (state.over) {
    state.statusMessage = 'Cannot form alliances after the Games have ended.';
    state.statusTone = 'info';
    return state;
  }

  const selected = state.selectedIds
    .map((id) => getTribute(state, id))
    .filter((t): t is Tribute => t !== null && t.alive);

  if (selected.length < 2) {
    state.statusMessage = 'Tick at least two living tributes first.';
    state.statusTone = 'error';
    return state;
  }

  const includesVolunteer = selected.some((t) => t.isVolunteer);
  const accepted = selected.filter((t) => {
    if (!includesVolunteer || t.isVolunteer) return true;
    const chance = ALLY_ACCEPTANCE[t.trait] ?? 0.5;
    return rng() < chance;
  });

  const refused = selected.filter((t) => !accepted.some((a) => a.id === t.id));
  for (const r of refused) {
    addEvent(state, `${r.name} refuses to join the alliance.`, [r.id], 'normal', 'ALLIANCE', '', rng);
  }

  if (accepted.length < 2) {
    state.statusMessage = 'Nobody agreed to join the alliance.';
    state.statusTone = 'error';
    return state;
  }

  joinAllianceGroup(state, accepted.map((t) => t.id));
  state.selectedIds = [];
  addEvent(
    state,
    `${accepted.map((t) => t.name).join(', ')} form an alliance.`,
    accepted.map((t) => t.id),
    'normal',
    'ALLIANCE',
    '',
    rng,
  );
  return state;
}

export function leaveAlliances(prevState: GameState, rng: RngFn = Math.random): GameState {
  const state = cloneState(prevState);
  const selected = state.selectedIds
    .map((id) => getTribute(state, id))
    .filter((t): t is Tribute => t !== null && t.alive);

  if (selected.length === 0) {
    state.statusMessage = 'Tick at least one living tribute first.';
    state.statusTone = 'error';
    return state;
  }

  const leavingIds = selected
    .filter((t) => state.alliances.some((g) => g.memberIds.includes(t.id)))
    .map((t) => t.id);

  if (leavingIds.length === 0) {
    state.statusMessage = 'None of the selected tributes are currently in an alliance.';
    state.statusTone = 'info';
    return state;
  }

  state.alliances = state.alliances
    .map((g) => ({ ...g, memberIds: g.memberIds.filter((id) => !leavingIds.includes(id)) }))
    .filter((g) => g.memberIds.length > 1);

  const names = leavingIds
    .map((id) => getTribute(state, id)?.name)
    .filter((n): n is string => Boolean(n))
    .join(', ');
  addEvent(state, `${names} leave their alliances.`, leavingIds, 'normal', 'ALLIANCE', '', rng);
  state.selectedIds = [];
  return state;
}

export function toggleSelection(prevState: GameState, tributeId: number, checked: boolean): GameState {
  const t = getTribute(prevState, tributeId);
  if (!t || !t.alive) return prevState;
  const next = new Set(prevState.selectedIds);
  if (checked) next.add(tributeId);
  else next.delete(tributeId);
  return { ...prevState, selectedIds: Array.from(next) };
}

export function getActiveAlliances(state: GameState): Array<{ name: string; members: Tribute[] }> {
  return state.alliances
    .map((g) => ({
      name: g.name,
      members: g.memberIds
        .map((id) => getTribute(state, id))
        .filter((t): t is Tribute => t !== null && t.alive),
    }))
    .filter((g) => g.members.length > 1);
}

export function getTraitLabel(trait: Trait): string {
  return trait;
}

export function calculateAutoDelayMs(
  remainingMs: number,
  totalTributes: number,
  aliveCount: number,
  deathsAtStart: number,
  ticksElapsed: number,
): number {
  const safeRemaining = Number.isFinite(remainingMs) ? Math.max(0, remainingMs) : 60000;
  const deathsSinceStart = Math.max(0, totalTributes - aliveCount - deathsAtStart);
  const ratio = (ticksElapsed + 15) / (deathsSinceStart + 3);
  const estimatedTicksLeft = Math.max(1, (aliveCount - 1) * ratio);
  const rawDelay = safeRemaining / estimatedTicksLeft;
  if (!Number.isFinite(rawDelay)) return 1500;
  return Math.min(15000, Math.max(400, Math.round(rawDelay)));
}
