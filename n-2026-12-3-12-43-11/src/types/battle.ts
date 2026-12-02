export type StageId = 'GREEN' | 'RED' | 'CYNTHIA' | 'N' | 'GIOVANNI';

export type PokemonType =
  | '노말'
  | '불꽃'
  | '물'
  | '풀'
  | '전기'
  | '얼음'
  | '격투'
  | '독'
  | '땅'
  | '비행'
  | '에스퍼'
  | '벌레'
  | '바위'
  | '고스트'
  | '드래곤'
  | '악'
  | '강철'
  | '페어리';

export type MoveCategory = '물리' | '특수' | '변화';

export type StatusCondition = 0 | 'PAR' | 'BRN' | 'FRZ' | 'SLP' | 'PSN' | 'TOX';

export type StatKey = 'atk' | 'def' | 'spa' | 'spd' | 'spe';

export type GimmickKind =
  | 0
  | 'TERA'
  | 'BOND'
  | 'MY'
  | 'MD'
  | 'MS'
  | 'PKYOGRE'
  | 'PGROUDON'
  | 'MRAY'
  | 'MLATIAS'
  | 'MLATIOS';

export type WeatherType = 'SUN' | 'HAIL' | 'RAIN' | 'SUN_EX' | 'DELTA';

export interface WeatherState {
  type: WeatherType;
  t: number;
}

export interface MoveEffect {
  t: 'st' | 'dn' | 'fl' | 'cf';
  s?: StatusCondition | StatKey;
  v?: number;
  c: number;
}

export interface Move {
  name: string;
  type: PokemonType;
  cat: MoveCategory;
  power: number;
  acc: number;
  pp: number;
  cp: number;
  ct?: number;
  ds?: number;
  rc?: number;
  pr?: number;
  mh?: number;
  h2?: number;
  h3?: number;
  hc?: number;
  ac?: number;
  pl?: number;
  ou?: number;
  hl?: number;
  healStatus?: number;
  dr?: number;
  hitFly?: number;
  halveHp?: number;
  inf?: StatusCondition;
  cf?: number;
  seed?: number;
  w?: WeatherType;
  scr?: 'LS' | 'RF';
  aurora?: number;
  sr?: number;
  taunt?: number;
  haze?: number;
  roost?: number;
  curse?: number;
  useDef?: number;
  bodyPress?: number;
  freezeDry?: number;
  hex?: number;
  fakeOut?: number;
  suckerPunch?: number;
  knockOff?: number;
  solar?: number;
  hpScale?: number;
  ash?: number;
  up?: Partial<Record<StatKey, number>>;
  dn?: Partial<Record<StatKey, number>>;
  sd?: Partial<Record<StatKey, number>>;
  ef?: MoveEffect;
}

export interface Pokemon {
  id: number;
  sd: string;
  nm: string;
  formLabel?: string;
  sc: number;
  dm: 'dot-n' | 'dot-f' | 'dot-e' | 'dot-h';
  tp: PokemonType[];
  ot: PokemonType[];
  em: string;
  lb: boolean;
  gk: GimmickKind;
  tt: PokemonType | 0;
  tera: number;
  ash: number;
  battleBond?: boolean;
  mY: number;
  mD: number;
  mS: number;
  cMX: boolean;
  mX: number;
  cMG: boolean;
  mG: number;
  cMB: boolean;
  mB: number;
  cTZ: boolean;
  cTR: boolean;
  shadow?: boolean;
  cMMX?: boolean;
  mMX?: number;
  canReviveMMY?: boolean;
  mMY?: number;
  heroForm?: 'ZACIAN' | 'ZAMAZENTA';
  heroTransformed?: boolean;
  swarmChange?: boolean;
  zygarde100?: boolean;
  primal?: boolean;
  mRay?: boolean;
  mLati?: boolean;
  kyuremForm?: 'WHITE' | 'BLACK';
  fusedPartner?: Pokemon;
  tc: number;
  ml: number;
  ms: boolean;
  lr: number;
  sg: boolean;
  maxHp: number;
  hp: number;
  st: Record<StatKey, number>;
  stg: Record<StatKey, number>;
  sts: StatusCondition;
  slp: number;
  tox: number;
  cf: number;
  seed: number;
  ouc: number;
  turnsOnField?: number;
  taunt?: number;
  cursed?: number;
  knocked?: boolean;
  roosted?: boolean;
  chargingMove?: string | null;
  mv: Move[];
}

export interface LegendaryGroup {
  id: number;
  title: string;
  subtitle: string;
  mons: Pokemon[];
}

export interface LegendaryDraftState {
  defeatedStage: StageId;
  nextStage: StageId | 'CHAMPION';
  group: LegendaryGroup;
}

export interface RevivePromptState {
  maxCount: number;
}

export interface BattleBag {
  hp: number;
  fh: number;
}

export interface EnemyScreens {
  ls: number;
  rf: number;
}

export type MenuView = 'MAIN' | 'FIGHT' | 'SWITCH' | 'BAG';

export interface StageMeta {
  id: StageId;
  location: string;
  trainerTitle: string;
  trainerName: string;
  subLabel: string;
  quote: string;
  tag: string;
  leadName: string;
  arenaClass: string;
  vsClass: string;
  trainerSprites: string[];
}

export interface BattleSnapshot {
  stage: StageId;
  pt: Pokemon[];
  et: Pokemon[];
  pi: number;
  ei: number;
  bag: BattleBag;
  gUsed: boolean;
  gLbl: string;
  gArm: boolean;
  w: WeatherState | null;
  eScr: EnemyScreens;
  pScr?: EnemyScreens;
  eSr?: boolean;
  pSr?: boolean;
  busy: boolean;
  over: boolean;
  fs: boolean;
}

export type SaveSlotId = 1 | 2 | 3;

export interface SavedGameData {
  version: number;
  savedAt: number;
  slot?: SaveSlotId;
  snap: BattleSnapshot;
  dialogue: string;
  logs: string[];
  seenLowGroups: number[];
  seenHighGroups: number[];
  pendingDraft: LegendaryDraftState | null;
}

export type SaveSlotMap = Partial<Record<SaveSlotId, SavedGameData>>;

export type DraftCategory = 'NORMAL' | 'LEGENDARY' | 'MYTHICAL';

export interface ProtagonistMeta {
  id: string;
  gen: number;
  genLabel: string;
  name: string;
  title: string;
  gender: 'M' | 'F';
  sprites: string[];
  accent: string;
  quote: string;
}

export interface MultiDraftMon {
  category: DraftCategory;
  mon: Pokemon;
}

export type MultiPhase =
  | 'CHAR_P1'
  | 'CHAR_P2'
  | 'NAME_AND_ROULETTE'
  | 'BATTLE'
  | 'RESULT';

export interface MultiPlayerSetup {
  slot: 1 | 2;
  character: ProtagonistMeta | null;
  name: string;
  nameConfirmed: boolean;
  draft: MultiDraftMon[];
  ready: boolean;
}

export type MultiPendingAction =
  | { type: 'MOVE'; moveIndex: number; armGimmick: boolean }
  | { type: 'SWITCH'; targetIndex: number }
  | { type: 'BAG'; item: 'hp' | 'fh' };


