import type {
  CarryEvent,
  DamageEvent,
  FireEvent,
  FilmPlayer,
  HighlightEvent,
  InventorySnapshot,
  InventoryDelta,
  PlayerGameEvent,
  PlayerKilledEvent,
  ProjectileFlight,
  StatRecord,
  WorldObjectScan,
} from './film-types';

export interface FilmChunkInput {
  index: number;
  chunkType: number;
  bytes: ArrayBuffer;
  fileRelativePath?: string;
}

export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue };

export interface FilmHeaderData {
  build: string | null;
  branch: string | null;
  started_at: number | null;
  map_asset_id: string | null;
  map_version_id: string | null;
  level: number | null;
}

export interface FilmPlayerData {
  id: number;
  kind:
    | { human: { xuid: string; gamertag?: string } }
    | { bot: { bot_id: number; name: string } };
  team?: number;
  present_at_start: boolean;
  joined?: number;
  left?: number;
}

export interface FilmPositionData {
  x: number;
  y: number;
  z: number | null;
}

export interface FilmSampleData {
  tick: number;
  raw: [number, number];
  position: FilmPositionData | null;
  yaw: number | null;
  speed: number | null;
  health: number | null;
  shield: number | null;
  in_vehicle: boolean;
  vehicle: number | null;
  pitch?: number | null;
  facing_yaw?: number | null;
  raw_z?: number;
}

export interface FilmLifeData {
  player: number | null;
  entity: number | null;
  died: boolean;
  death: number | null;
  samples: FilmSampleData[];
  camo_ends?: number[];
}

export interface FilmCoordinatesData {
  source: string;
  scale_x: number;
  scale_y: number;
  offset_x: number;
  offset_y: number;
  spawn_fit: [number, number] | null;
}

export interface FilmStatChangeData {
  tick: number;
  owner: { player: number } | { team: number };
  slot: number;
  value: number;
  round: number;
}

export interface FilmScoreboardData {
  changes?: FilmStatChangeData[];
  match_clock?: { tick: number; limit: number; left: number; state: number }[];
  engine?: JsonValue[];
}

export interface FilmKillData {
  victim: number;
  killer?: number;
  killer_damage_percent?: number;
  assistant?: number;
  assistant_damage_percent?: number;
  suicide: boolean;
  headshot?: boolean;
  scored?: boolean;
  cause?: JsonValue;
  weapon?: string;
  position?: FilmPositionData;
}

export interface FilmGrenadeFlightData {
  player: number;
  grenade?: string;
  path: { tick: number; position: FilmPositionData }[];
  end: number;
  deleted: boolean;
}

export interface FilmProjectileFlightData {
  player?: number;
  projectile: JsonValue;
  path: { tick: number; position: FilmPositionData }[];
  end: number;
  deleted: boolean;
}

export interface FilmClockData {
  frameCount: number;
  frameTicks: number[];
  end: number;
  ticksPerFrame: number;
  highlightZero: number | null;
  hitches: { at: number; skipped: number }[];
}

export interface FilmLevelData {
  id: JsonValue;
  name: string;
  structure: JsonValue;
  play: FilmLevelBoxData;
  indexBits: number;
  others: FilmLevelBoxData[];
}

export interface FilmLevelBoxData {
  index: number;
  min: [number, number, number];
  max: [number, number, number];
  widths: [number, number, number];
}

export interface FilmPlayerStateData {
  playerId: JsonValue;
  state: JsonValue;
}

export interface FilmRecordsData {
  roster: FilmPlayer[];
  highlightEvents: HighlightEvent[];
  statRecords: (Omit<StatRecord, 'comps'> & {
    comps: [number, { a: number; b: number }][];
  })[];
  inventories: InventorySnapshot[];
  inventoryDeltas: InventoryDelta[];
  fireEvents: FireEvent[];
  damageEvents: DamageEvent[];
  killEvents: PlayerKilledEvent[];
  playerGameEvents: PlayerGameEvent[];
  flights: ProjectileFlight[];
  worldObjects: WorldObjectScan;
  carryEvents: CarryEvent[];
}

export interface FilmData {
  header: FilmHeaderData;
  clock: FilmClockData;
  players: FilmPlayerData[];
  variant: JsonValue | null;
  mode: string;
  level: FilmLevelData | null;
  coordinates: FilmCoordinatesData | null;
  lives: FilmLifeData[];
  vehicles: JsonValue[];
  rides: JsonValue[];
  worldObjects: JsonValue[];
  camoPickups?: JsonValue[];
  weaponPickups?: JsonValue[];
  groundWeapons: JsonValue[];
  grenadeFlights: FilmGrenadeFlightData[];
  projectileFlights?: FilmProjectileFlightData[];
  zones: JsonValue[];
  hillScore: JsonValue | null;
  events: JsonValue[];
  kills: { tick: number; kill: FilmKillData }[];
  highlights: JsonValue[];
  medalNames?: Record<number, string>;
  medals: { tick: number | null; award: JsonValue }[];
  scoreboard: FilmScoreboardData;
  states: FilmPlayerStateData[];
  records?: FilmRecordsData;
}

export interface FilmParser {
  parseFilm(chunks: FilmChunkInput[]): FilmData | Promise<FilmData>;
}
