import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advancePhase,
  advanceSingleEvent,
  buildRosterPlan,
  createInitialGameState,
  formAlliance,
  getAliveTributes,
  killSelectedTributes,
  leaveAlliances,
  sanitizeSavedRosters,
  toggleSelection,
  triggerGamemakerEvent,
} from './engine';
import { ARENA_NAMES, makeFallbackAvatar } from './data';
import { RosterEntry } from './types';

function makeRng(seed = 42): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function makeRoster(count: number, district?: number | null): RosterEntry[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `r-${i}`,
    name: `T${i + 1}`,
    img: makeFallbackAvatar(`T${i + 1}`, i),
    district: district ?? null,
  }));
}

test('buildRosterPlan strictly obeys numDistricts and perDistrict with fillEmpty=true', () => {
  const plan = buildRosterPlan(makeRoster(3), 4, 3, true, -1);
  assert.equal(plan.numDistricts, 4);
  assert.equal(plan.perDistrict, 3);
  assert.equal(plan.maxSlots, 12);
  assert.equal(plan.activeCount, 12);
  assert.equal(plan.excludedEntries.length, 0);

  const res = createInitialGameState(makeRoster(3), { numDistricts: 4, perDistrict: 3, fillEmpty: true }, makeRng(1));
  assert.equal(res.error, null);
  assert.ok(res.state);
  assert.equal(res.state.tributes.length, 12);

  for (let d = 1; d <= 4; d++) {
    assert.equal(res.state.tributes.filter((t) => t.district === d).length, 3);
  }
  assert.equal(res.state.tributes.filter((t) => t.district > 4).length, 0);
});

test('buildRosterPlan caps extra uploaded tributes and never creates districts beyond numDistricts', () => {
  const res = createInitialGameState(makeRoster(10), { numDistricts: 2, perDistrict: 3, fillEmpty: false }, makeRng(2));
  assert.equal(res.error, null);
  assert.ok(res.state);
  assert.equal(res.state.tributes.length, 6);
  assert.equal(res.state.tributes.filter((t) => t.district === 1).length, 3);
  assert.equal(res.state.tributes.filter((t) => t.district === 2).length, 3);
  assert.equal(res.state.tributes.filter((t) => t.district > 2).length, 0);
  assert.match(res.state.statusMessage, /4 extra uploaded images were left out/i);
});

test('buildRosterPlan clamps invalid district/tribute inputs and rejects fewer than 2 tributes', () => {
  const plan = buildRosterPlan([], 99, 0, true, -1);
  assert.equal(plan.numDistricts, 12);
  assert.equal(plan.perDistrict, 1);
  assert.equal(plan.activeCount, 12);

  const fail = createInitialGameState(makeRoster(1), { numDistricts: 1, perDistrict: 1, fillEmpty: false }, makeRng(3));
  assert.equal(fail.state, null);
  assert.ok(fail.error && fail.error.length > 0);
});

test('respects custom district assignments while keeping per-district caps', () => {
  const roster: RosterEntry[] = [
    { id: 'a', name: 'Alpha', img: makeFallbackAvatar('A', 0), district: 3 },
    { id: 'b', name: 'Beta', img: makeFallbackAvatar('B', 1), district: 3 },
    { id: 'c', name: 'Gamma', img: makeFallbackAvatar('C', 2), district: 3 }, // overflows D3 (cap 2) -> reassigned
  ];
  const res = createInitialGameState(roster, { numDistricts: 3, perDistrict: 2, fillEmpty: false }, makeRng(4));
  assert.equal(res.error, null);
  assert.ok(res.state);
  assert.equal(res.state.tributes.filter((t) => t.district === 3).length, 2);
  assert.equal(res.state.tributes.filter((t) => t.district === 1).length, 1);
});

test('full simulations across all 8 arenas never return null or undefined event data and terminate cleanly', () => {
  for (let i = 0; i < ARENA_NAMES.length; i++) {
    const loc = ARENA_NAMES[i];
    const start = createInitialGameState(
      [],
      { numDistricts: 6, perDistrict: 2, fillEmpty: true, loc, lethality: 1.8, gamemakerChance: 0.6 },
      makeRng(100 + i),
    );
    assert.ok(start.state, `Expected state for arena ${loc}`);
    let state = start.state;
    let guard = 0;
    while (!state.over && guard < 200) {
      state = advancePhase(state, makeRng(1000 + i * 50 + guard));
      guard++;
    }
    assert.equal(state.over, true, `Simulation should end for ${loc}`);
    assert.ok(getAliveTributes(state).length <= 1);
    assert.ok(state.events.length > 0);

    for (const ev of state.events) {
      assert.ok(typeof ev.text === 'string' && ev.text.length > 0);
      assert.ok(!/undefined|null|NaN/.test(ev.text), `Bad text in ${loc}: ${ev.text}`);
      assert.ok(typeof ev.phase === 'string' && ev.phase.length > 0);
    }

    // Verify kills count equals number of tributes with killedById === t.id
    for (const t of state.tributes) {
      const actualKills = state.tributes.filter((other) => other.killedById === t.id).length;
      assert.equal(t.kills, actualKills);
    }
  }
});

test('advanceSingleEvent steps cleanly through victory without null or stale state', () => {
  const start = createInitialGameState(
    [],
    { numDistricts: 3, perDistrict: 2, fillEmpty: true, lethality: 1.8 },
    makeRng(77),
  );
  assert.ok(start.state);
  let state = start.state;
  const rng = makeRng(88);
  let guard = 0;
  while (!state.over && guard < 500) {
    state = advanceSingleEvent(state, rng);
    guard++;
  }
  assert.equal(state.over, true);
  assert.equal(state.phaseQueue, null);
  assert.ok(getAliveTributes(state).length <= 1);
});

test('manual actions: alliance form/leave, kill selected, gamemaker event, and empty-selection errors', () => {
  const start = createInitialGameState(
    makeRoster(4),
    { numDistricts: 2, perDistrict: 2, fillEmpty: true, careersAllied: false, volunteerIndex: -1 },
    makeRng(9),
  );
  assert.ok(start.state);
  let state = start.state;

  // Empty selection warnings
  state = killSelectedTributes(state, 'r', makeRng(1));
  assert.equal(state.statusTone, 'error');
  state = formAlliance(state, makeRng(1));
  assert.equal(state.statusTone, 'error');
  state = leaveAlliances(state, makeRng(1));
  assert.equal(state.statusTone, 'error');

  // Form alliance
  state = toggleSelection(state, 0, true);
  state = toggleSelection(state, 1, true);
  state = formAlliance(state, makeRng(2));
  assert.equal(state.alliances.length, 1);
  assert.deepEqual(state.alliances[0].memberIds, [0, 1]);

  // Leave alliance
  state = toggleSelection(state, 0, true);
  state = leaveAlliances(state, makeRng(3));
  assert.equal(state.alliances.length, 0);

  // Trigger Gamemaker event
  state = triggerGamemakerEvent(state, 'mutt', makeRng(4));
  assert.ok(state.events.some((e) => e.badge.includes('MUTTS')));

  // Kill remaining until over
  for (const t of getAliveTributes(state)) {
    if (state.over) break;
    state = toggleSelection(state, t.id, true);
    state = killSelectedTributes(state, 'p0', makeRng(5));
  }
  assert.equal(state.over, true);
  assert.ok(getAliveTributes(state).length <= 1);
});

test('sanitizeSavedRosters safely strips corrupt/null entries and accepts legacy arrays', () => {
  const clean = sanitizeSavedRosters({
    Legacy: [{ name: 'Katniss', img: 'data:image/jpeg;base64,abc' }, null, { name: '' }],
    Corrupt: 'not-an-array',
    Modern: { entries: [{ name: 'Peeta', img: 'invalid-url' }], numDistricts: 99, perDistrict: 0 },
  });
  assert.equal(clean.Legacy.entries.length, 2);
  assert.equal(clean.Legacy.entries[0].name, 'Katniss');
  assert.equal(clean.Legacy.entries[1].name, 'Tribute 3');
  assert.equal(clean.Corrupt, undefined);
  assert.equal(clean.Modern.numDistricts, 12);
  assert.equal(clean.Modern.perDistrict, 1);
  assert.ok(clean.Modern.entries[0].img.startsWith('data:image/svg+xml,'));
});
