export interface DecoderFilmChunkInput {
  fileRelativePath: string;
  index: number;
  chunkType: number;
  startTimeOffsetMs: number;
  durationMs: number;
  data: Uint8Array;
}

export type FilmChunkSource =
  | Iterable<DecoderFilmChunkInput>
  | AsyncIterable<DecoderFilmChunkInput>;

export interface FilmMetadata {
  matchId: string;
  filmLengthMs: number;
  majorVersion: number;
  hasGameEnded: boolean;
}

export interface FilmPacket {
  type: number;
  flags: [number, number];
  timestampMicros: number;
  payloadOffset: number;
  payload: Uint8Array;
}

export interface ComponentRegistry {
  header: number;
  components: { name: string; kind: number; slots: number }[];
  slotCount: number;
}

export type HighlightEventType = 'kill' | 'death' | 'medal' | 'mode';

export interface HighlightEvent {
  xuid: string;
  gamertag: string;
  type: HighlightEventType;
  typeHint: number;
  timeMs: number;
  isMedal: boolean;
  medalType: number;
}

export interface BipedComponents {
  aimYawDeg?: number;
  aimPitchDeg?: number;
  health?: number;
  shield?: number;
  shieldQ?: number;
  camouflaged?: boolean;
}

export interface I0Layout {
  gateBits: number;
  axisBits: [number, number, number];
}

export interface PositionSample extends BipedComponents {
  timeMs: number;
  q: [number, number, number];
  normalized: [number, number, number];
  facingYawDeg?: number;
}

export interface SlotTrack {
  slot: number;
  samples: PositionSample[];
  camoTimeline?: { timeMs: number; active: boolean }[];
}

export interface FilmPositions {
  layout: I0Layout;
  flipRates: number[];
  tracks: SlotTrack[];
}

export interface LinkedFilmPositions extends FilmPositions {
  actors: Actor[];
  highlightClockOffsetMs?: number;
}

export interface FilmPlayer {
  playerIndex: number;
  xuid: string;
  gamertag: string;
}

export interface Life {
  slot: number;
  startMs: number;
  endMs: number;
  sampleCount: number;
}

export interface Actor {
  actor: number;
  xuid?: string;
  gamertag?: string;
  team?: number;
  lives: Life[];
}

export interface CarryEvent {
  timeMs: number;
  slot: number;
}

export interface DamageEvent {
  timeMs: number;
  victimSlot?: number;
  attackerSlot?: number;
  magnitude: number;
}

export interface FireEvent {
  timeMs: number;
  slot: number;
  family: number;
  weapon: string;
  aimYawDeg?: number;
}

export interface SlotAmmo {
  mag?: number;
  reserve?: number;
  gauge?: number;
  flags: number;
  overheat: number;
}

export interface InventorySnapshot {
  timeMs: number;
  slot: number;
  weapons: number[];
  ammo?: SlotAmmo[];
  drawnSlot?: number;
  grenades?: number[];
  selectedGrenade?: number;
  abilityRank?: number;
  equipment?: string;
  ammoKnown?: boolean;
}

export interface WeaponSlotDelta {
  weaponSlot: number;
  mag?: number;
  reserve?: number;
}

export interface WeaponPickup {
  family: number;
  weaponSlot?: number;
}

export interface InventoryDelta {
  timeMs: number;
  slot: number;
  grenades?: number[];
  weapons?: WeaponSlotDelta[];
  pickup?: WeaponPickup;
}

export interface PlayerKilledEvent {
  timeMs: number;
  victimIndex: number;
  killerIndex: number;
  assisterIndex?: number;
  killerDamagePercent?: number;
  assisterDamagePercent?: number;
}

export interface PlayerGameEvent {
  timeMs: number;
  type: number;
  killerIndex: number;
  victimIndex: number;
  recipientMask: number;
}

export interface ProjectilePoint {
  timeMs: number;
  x: number;
  y: number;
  z: number;
}

export interface ProjectileFlight {
  thrower?: number;
  points: ProjectilePoint[];
  explodes: boolean;
  lingers: boolean;
  detonation: ProjectilePoint & { fromFilm: boolean };
}

export interface StatValue {
  a: number;
  b: number;
  c?: number;
  d?: number;
}

export interface StatRecord {
  timeMs: number;
  slot: number;
  round: number;
  comps: Map<number, StatValue>;
}

export interface WorldObjectBirth {
  timeMs: number;
  slot: number;
  generation: number;
  identity: number;
  variant: number | undefined;
  region: number;
  q: [number, number, number];
  normalized: [number, number, number];
}

export interface WorldObjectDrop {
  timeMs: number;
  slot: number;
  generation: number;
  identity: number;
  variant: number | undefined;
}

export interface WorldObjectSample {
  timeMs: number;
  slot: number;
  generation: number;
  normalized: [number, number, number];
}

export interface WorldObjectScan {
  births: WorldObjectBirth[];
  samples: WorldObjectSample[];
  drops: WorldObjectDrop[];
}
