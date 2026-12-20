export type Trait = 'friendly' | 'aggressive' | 'cunning' | 'timid' | 'loyal';

export type ArenaType =
  | 'Forest'
  | 'Desert'
  | 'Arctic'
  | 'Jungle'
  | 'Swamp'
  | 'Ruined city'
  | 'Island'
  | 'Mountains';

export type SpotName =
  | 'Cornucopia'
  | 'Forest'
  | 'Lake'
  | 'River'
  | 'Meadow'
  | 'Cave'
  | 'Cliffs'
  | 'Swamp'
  | 'Mountain'
  | 'Beach';

export type SoundKind = 'cannon' | 'weapons' | 'stab' | 'feast' | 'victor';

export type EventKind = 'normal' | 'death' | 'gm' | 'phase';

export type ViewMode = 'u' | 's' | 'c';

export type GamemakerKind = 'dis' | 'mutt';

export interface RosterEntry {
  id: string;
  name: string;
  img: string;
  district?: number | null;
}

export interface SavedRosterData {
  entries: RosterEntry[];
  numDistricts?: number;
  perDistrict?: number;
}

export interface GameConfig {
  numDistricts: number;
  perDistrict: number;
  fillEmpty: boolean;
  careersAllied: boolean;
  loc: ArenaType;
  lethality: number;
  gamemakerChance: number;
  mutts: boolean;
  bloodbath: boolean;
  feast: boolean;
  volunteerIndex: number;
}

export interface Tribute {
  id: number;
  name: string;
  img: string;
  district: number;
  alive: boolean;
  injured: boolean;
  kills: number;
  trait: Trait;
  isVolunteer: boolean;
  historyIds: number[];
  cause: string | null;
  killedById: number | null;
  sourceLabel: string | null;
  deathPhase: string | null;
  deathSpot: SpotName | null;
  deathEventId: number | null;
}

export interface GameEvent {
  id: number;
  phase: string;
  text: string;
  tributeIds: number[];
  kind: EventKind;
  badge: string;
  spot: SpotName | '';
}

export interface Alliance {
  name: string;
  memberIds: number[];
}

export interface ActivePhaseQueue {
  name: string;
  dayNumber: number;
  isBloodbath: boolean;
  isNight: boolean;
  pendingFeast: boolean;
  pendingGm: boolean;
  feastPool: number[];
  gmPool: number[];
  gmEventName: string;
  gmIsMutt: boolean;
  gmBadge: string;
  gmHeaderPending: boolean;
  feastHeaderPending: boolean;
  pool: number[];
  stage: 'feast_header' | 'feast_events' | 'gm_header' | 'gm_events' | 'main' | 'done';
}

export interface GameState {
  config: GameConfig;
  tributes: Tribute[];
  alliances: Alliance[];
  events: GameEvent[];
  fallenPendingCannon: number[];
  selectedIds: number[];
  step: number;
  dayNumber: number;
  currentPhase: string;
  over: boolean;
  allianceCounter: number;
  phaseQueue: ActivePhaseQueue | null;
  soundQueue: SoundKind[];
  statusMessage: string;
  statusTone: 'error' | 'info' | 'none';
}

export interface VisibleFields {
  name: boolean;
  district: boolean;
  personality: boolean;
  status: boolean;
}

export interface RosterPlanSlot {
  slotIndex: number;
  district: number;
  entry: RosterEntry | null;
  sourceIndex: number;
}

export interface RosterPlan {
  numDistricts: number;
  perDistrict: number;
  maxSlots: number;
  activeCount: number;
  activeEntries: Array<{
    entry: RosterEntry;
    sourceIndex: number;
    district: number;
  }>;
  excludedEntries: Array<{
    entry: RosterEntry;
    sourceIndex: number;
    reason: string;
  }>;
  districtCounts: Record<number, number>;
  volunteerInBounds: boolean;
  mappedVolunteerSlot: number;
}

export type RngFn = () => number;
