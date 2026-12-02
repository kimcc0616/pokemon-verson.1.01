import type { DraftCategory, MultiDraftMon, Pokemon, ProtagonistMeta } from '../types/battle';
import {
  HIGH_LEGENDARY_FACTORIES,
  LOW_LEGENDARY_FACTORIES,
  mk,
  pickRandomIndex,
} from './pokemonData';

export const PROTAGONISTS: ProtagonistMeta[] = [
  // 1세대 (관동)
  {
    id: 'red',
    gen: 1,
    genLabel: '1세대',
    name: '레드',
    title: '관동지방 · 레드/그린 남주인공',
    gender: 'M',
    sprites: [
      '/sprites/trainers/red_b2w2.png',
      'https://play.pokemonshowdown.com/sprites/trainers/red.png',
      'https://play.pokemonshowdown.com/sprites/trainers/red-gen3.png',
    ],
    accent: '#ef4444',
    quote: '"...... ......"',
  },
  {
    id: 'leaf',
    gen: 1,
    genLabel: '1세대',
    name: '리프',
    title: '관동지방 · 파이어레드/리프그린 여주인공',
    gender: 'F',
    sprites: [
      '/sprites/trainers/leaf_ani.png',
      'https://play.pokemonshowdown.com/sprites/trainers/leaf-gen3.png',
      'https://play.pokemonshowdown.com/sprites/trainers/leaf-masters.png',
    ],
    accent: '#22c55e',
    quote: '"모험과 승부, 지금 시작할게!"',
  },
  // 2세대 (성도)
  {
    id: 'ethan',
    gen: 2,
    genLabel: '2세대',
    name: '심향',
    title: '성도지방 · 금/은/하트골드 남주인공',
    gender: 'M',
    sprites: [
      '/sprites/trainers/ethan_ani.png',
      'https://play.pokemonshowdown.com/sprites/trainers/ethan.png',
    ],
    accent: '#eab308',
    quote: '"성도의 바람을 타고 승부하자!"',
  },
  {
    id: 'lyra',
    gen: 2,
    genLabel: '2세대',
    name: '금선',
    title: '성도지방 · 하트골드/소울실버 여주인공',
    gender: 'F',
    sprites: [
      '/sprites/trainers/lyra_ani.png',
      'https://play.pokemonshowdown.com/sprites/trainers/lyra.png',
    ],
    accent: '#f472b6',
    quote: '"우리 포켓몬들의 호흡을 보여줄게!"',
  },
  // 3세대 (호연)
  {
    id: 'brendan',
    gen: 3,
    genLabel: '3세대',
    name: '휘웅',
    title: '호연지방 · 루비/사파이어 남주인공',
    gender: 'M',
    sprites: [
      '/sprites/trainers/brendan_ani.png',
      'https://play.pokemonshowdown.com/sprites/trainers/brendan.png',
    ],
    accent: '#f97316',
    quote: '"호연의 뜨거운 열정으로 덤빌게!"',
  },
  {
    id: 'may',
    gen: 3,
    genLabel: '3세대',
    name: '봄이',
    title: '호연지방 · 루비/사파이어 여주인공',
    gender: 'F',
    sprites: [
      '/sprites/trainers/may_ani.png',
      'https://play.pokemonshowdown.com/sprites/trainers/may.png',
    ],
    accent: '#fb7185',
    quote: '"최고의 배틀을 만들어 보자!"',
  },
  // 4세대 (신오)
  {
    id: 'lucas',
    gen: 4,
    genLabel: '4세대',
    name: '광휘',
    title: '신오지방 · DP/Pt 남주인공',
    gender: 'M',
    sprites: [
      '/sprites/trainers/lucas_ani.png',
      'https://play.pokemonshowdown.com/sprites/trainers/lucas.png',
    ],
    accent: '#3b82f6',
    quote: '"신오의 정상에서 승부를 겨루자!"',
  },
  {
    id: 'dawn',
    gen: 4,
    genLabel: '4세대',
    name: '빛나',
    title: '신오지방 · DP/Pt 여주인공',
    gender: 'F',
    sprites: [
      '/sprites/trainers/dawn_ani.png',
      'https://play.pokemonshowdown.com/sprites/trainers/dawn.png',
    ],
    accent: '#ec4899',
    quote: '"괜찮아! 걱정 없어, 빛날 거야!"',
  },
  // 5세대 (하나)
  {
    id: 'hilbert',
    gen: 5,
    genLabel: '5세대',
    name: '투지',
    title: '하나지방 · 블랙/화이트 남주인공',
    gender: 'M',
    sprites: [
      '/sprites/trainers/hilbert_b2w2.png',
      'https://play.pokemonshowdown.com/sprites/trainers/hilbert.png',
    ],
    accent: '#6366f1',
    quote: '"진실과 이상을 걸고 정면 승부!"',
  },
  {
    id: 'hilda',
    gen: 5,
    genLabel: '5세대',
    name: '투희',
    title: '하나지방 · 블랙/화이트 여주인공',
    gender: 'F',
    sprites: [
      '/sprites/trainers/hilda_b2w2.png',
      'https://play.pokemonshowdown.com/sprites/trainers/hilda.png',
    ],
    accent: '#f43f5e',
    quote: '"전력 배틀! 물러서지 않을 거야!"',
  },
  // 6세대 (칼로스)
  {
    id: 'calem',
    gen: 6,
    genLabel: '6세대',
    name: '칼름',
    title: '칼로스지방 · X/Y 남주인공',
    gender: 'M',
    sprites: [
      '/sprites/trainers/calem_ani.png',
      'https://play.pokemonshowdown.com/sprites/trainers/calem.png',
    ],
    accent: '#0ea5e9',
    quote: '"메가진화의 유대를 보여주지!"',
  },
  {
    id: 'serena',
    gen: 6,
    genLabel: '6세대',
    name: '세레나',
    title: '칼로스지방 · X/Y 여주인공',
    gender: 'F',
    sprites: [
      '/sprites/trainers/serena_ani.png',
      'https://play.pokemonshowdown.com/sprites/trainers/serena.png',
    ],
    accent: '#e11d48',
    quote: '"화려하고 강하게 이겨보일게!"',
  },
  // 7세대 (알로라)
  {
    id: 'elio',
    gen: 7,
    genLabel: '7세대',
    name: '영태',
    title: '알로라지방 · 썬/문 남주인공',
    gender: 'M',
    sprites: [
      '/sprites/trainers/elio_ani.png',
      'https://play.pokemonshowdown.com/sprites/trainers/elio.png',
    ],
    accent: '#06b6d4',
    quote: '"알로라의 태양처럼 뜨겁게 맞붙자!"',
  },
  {
    id: 'selene',
    gen: 7,
    genLabel: '7세대',
    name: '미월',
    title: '알로라지방 · 썬/문 여주인공',
    gender: 'F',
    sprites: [
      '/sprites/trainers/selene_ani.png',
      'https://play.pokemonshowdown.com/sprites/trainers/selene.png',
    ],
    accent: '#a855f7',
    quote: '"달빛 아래 멋진 승부 부탁해!"',
  },
  // 8세대 (가라르)
  {
    id: 'victor',
    gen: 8,
    genLabel: '8세대',
    name: '승재',
    title: '가라르지방 · 소드/실드 남주인공',
    gender: 'M',
    sprites: [
      '/sprites/trainers/victor_ani.png',
      'https://play.pokemonshowdown.com/sprites/trainers/victor.png',
    ],
    accent: '#2563eb',
    quote: '"가라르 스타디움을 열광시키자!"',
  },
  {
    id: 'gloria',
    gen: 8,
    genLabel: '8세대',
    name: '우리',
    title: '가라르지방 · 소드/실드 여주인공',
    gender: 'F',
    sprites: [
      '/sprites/trainers/gloria_ani.png',
      'https://play.pokemonshowdown.com/sprites/trainers/gloria.png',
    ],
    accent: '#dc2626',
    quote: '"챔피언을 향한 승부, 절대 지지 않아!"',
  },
];

// ---------------------------------------------------------------------------
// Normal Pokémon Pool (일반 포켓몬)
// ---------------------------------------------------------------------------
export const NORMAL_MON_POOL: Array<() => Pokemon> = [
  () =>
    mk(25, 'pikachu', '피카츄', ['전기'], [35, 55, 40, 50, 50, 90], ['vt', 'surf', 'playrough', 'fakeout'], '⚡', {
      lb: 1,
      gk: 'TERA',
      tt: '전기',
      sc: 0.78,
      dm: 'dot-e',
    }),
  () =>
    mk(658, 'greninja', '개굴닌자', ['물', '악'], [72, 95, 67, 103, 71, 122], ['wsh', 'hpump', 'dp', 'ib'], '🐸', {
      battleBond: true,
      sc: 0.96,
      dm: 'dot-n',
    }),
  () =>
    mk(6, 'charizard', '리자몽', ['불꽃', '비행'], [78, 84, 78, 109, 85, 100], ['fl', 'as', 'solarbeam', 'dd'], '🔥', {
      gk: 'MY',
      sc: 1.15,
      dm: 'dot-f',
    }),
  () =>
    mk(392, 'infernape', '초염몽', ['불꽃', '격투'], [76, 104, 71, 104, 71, 108], ['fb', 'cc', 'mp', 'sd'], '🐒', {
      gk: 'TERA',
      tt: '불꽃',
      sc: 0.98,
      dm: 'dot-n',
    }),
  () =>
    mk(149, 'dragonite', '망나뇽', ['드래곤', '비행'], [91, 134, 95, 100, 100, 80], ['dd', 'ou', 'eq', 'es'], '🐲', {
      gk: 'MD',
      ms: 1,
      sc: 1.1,
      dm: 'dot-f',
    }),
  () =>
    mk(254, 'sceptile', '나무킹', ['풀'], [70, 85, 65, 105, 85, 120], ['leafstorm', 'drp', 'fbl', 'gd'], '🦎', {
      gk: 'MS',
      sc: 1.05,
      dm: 'dot-n',
    }),
  () =>
    mk(59, 'arcanine', '윈디', ['불꽃'], [90, 110, 80, 100, 80, 95], ['fb', 'es', 'cc', 'wow'], '🐕', {
      gk: 'TERA',
      tt: '노말',
      sc: 1.06,
      dm: 'dot-n',
    }),
  () =>
    mk(65, 'alakazam', '후딘', ['에스퍼'], [55, 50, 45, 135, 95, 120], ['psy', 'shb', 'fbl', 'np'], '🥄', {
      gk: 'TERA',
      tt: '에스퍼',
      sc: 0.96,
      dm: 'dot-n',
    }),
  () =>
    mk(9, 'blastoise', '거북왕', ['물'], [79, 83, 100, 85, 105, 78], ['hpump', 'au', 'dp', 'ss'], '🐢', {
      gk: 'TERA',
      tt: '물',
      sc: 1.04,
    }),
  () =>
    mk(3, 'venusaur', '이상해꽃', ['풀', '독'], [80, 82, 83, 100, 100, 80], ['gd', 'sb', 'ep', 'slp'], '🌺', {
      gk: 'TERA',
      tt: '풀',
      sc: 1.08,
    }),
  () =>
    mk(131, 'lapras', '라프라스', ['물', '얼음'], [130, 85, 80, 85, 95, 60], ['surf', 'freezedry', 'tbolt', 'iceshard'], '🦕', {
      gk: 'TERA',
      tt: '얼음',
      sc: 1.08,
    }),
  () =>
    mk(143, 'snorlax', '잠만보', ['노말'], [160, 110, 65, 65, 110, 30], ['bs', 'cn', 'eq', 'cu'], '😴', {
      gk: 'TERA',
      tt: '고스트',
      sc: 1.1,
    }),
  () =>
    mk(445, 'garchomp', '한카리아스', ['드래곤', '땅'], [108, 130, 95, 80, 85, 102], ['dc', 'eq', 'ih', 'sd'], '🦈', {
      gk: 'TERA',
      tt: '땅',
      sc: 1.14,
      dm: 'dot-n',
    }),
  () =>
    mk(448, 'lucario', '루카리오', ['격투', '강철'], [70, 110, 70, 115, 70, 90], ['cc', 'au', 'bulletpunch', 'sd'], '🐺', {
      gk: 'TERA',
      tt: '격투',
      sc: 1.02,
      dm: 'dot-n',
    }),
  () =>
    mk(94, 'gengar', '팬텀', ['고스트', '독'], [60, 65, 60, 130, 75, 110], ['shb', 'sb', 'fbl', 'wow'], '👻', {
      gk: 'TERA',
      tt: '고스트',
      sc: 1.02,
      dm: 'dot-f',
    }),
  () =>
    mk(248, 'tyranitar', '마기라스', ['바위', '악'], [100, 134, 110, 95, 100, 61], ['cn', 'se', 'eq', 'dd'], '🦖', {
      gk: 'TERA',
      tt: '악',
      sc: 1.12,
      dm: 'dot-h',
    }),
  () =>
    mk(376, 'metagross', '메타그로스', ['강철', '에스퍼'], [80, 135, 130, 95, 90, 70], ['meteormash', 'zh', 'eq', 'bulletpunch'], '🦾', {
      gk: 'TERA',
      tt: '강철',
      sc: 1.14,
      dm: 'dot-f',
    }),
  () =>
    mk(887, 'dragapult', '드래펄트', ['드래곤', '고스트'], [88, 120, 75, 100, 75, 142], ['dragondarts', 'shb', 'fl', 'dd'], '🛸', {
      gk: 'TERA',
      tt: '드래곤',
      sc: 1.12,
      dm: 'dot-f',
    }),
  () =>
    mk(282, 'gardevoir', '가디안', ['에스퍼', '페어리'], [68, 65, 65, 125, 115, 80], ['moonblast', 'psy', 'fbl', 'cm'], '👗', {
      gk: 'TERA',
      tt: '페어리',
      sc: 1.04,
      dm: 'dot-f',
    }),
  () =>
    mk(130, 'gyarados', '갸라도스', ['물', '비행'], [95, 125, 79, 60, 100, 81], ['wf', 'eq', 'cn', 'dd'], '🐉', {
      gk: 'TERA',
      tt: '물',
      sc: 1.12,
      dm: 'dot-f',
    }),
  () =>
    mk(212, 'scizor', '핫삼', ['벌레', '강철'], [70, 130, 100, 55, 80, 65], ['bulletpunch', 'knockoff', 'cc', 'sd'], '🦞', {
      gk: 'TERA',
      tt: '강철',
      sc: 1.05,
      dm: 'dot-n',
    }),
  () =>
    mk(815, 'cinderace', '에이스번', ['불꽃'], [80, 116, 75, 65, 75, 119], ['pyroball', 'cc', 'suckerpunch', 'bulkup'], '⚽', {
      gk: 'TERA',
      tt: '불꽃',
      sc: 1.04,
      dm: 'dot-n',
    }),
  () =>
    mk(812, 'rillaboom', '고릴타', ['풀'], [100, 125, 90, 60, 70, 85], ['drumbeating', 'knockoff', 'eq', 'sd'], '🥁', {
      gk: 'TERA',
      tt: '풀',
      sc: 1.1,
      dm: 'dot-h',
    }),
  () =>
    mk(818, 'inteleon', '인텔리레온', ['물'], [70, 85, 65, 125, 65, 120], ['snipeshot', 'ib', 'dp', 'np'], '🔫', {
      gk: 'TERA',
      tt: '물',
      sc: 1.05,
      dm: 'dot-n',
    }),
  () =>
    mk(778, 'mimikyu', '따라큐', ['고스트', '페어리'], [55, 90, 80, 50, 105, 96], ['playrough', 'shadowclaw', 'suckerpunch', 'sd'], '🎃', {
      gk: 'TERA',
      tt: '고스트',
      sc: 0.92,
      dm: 'dot-n',
    }),
  () =>
    mk(823, 'corviknight', '아머까오', ['비행', '강철'], [98, 87, 105, 53, 85, 67], ['bravebird', 'bodypress', 'irondefense', 'roost'], '🦅', {
      gk: 'TERA',
      tt: '격투',
      sc: 1.12,
      dm: 'dot-f',
    }),
  () =>
    mk(468, 'togekiss', '토게키스', ['페어리', '비행'], [85, 50, 95, 120, 115, 80], ['as', 'dg', 'hw', 'twave'], '🕊️', {
      gk: 'TERA',
      tt: '페어리',
      sc: 0.98,
      dm: 'dot-f',
      sg: 1,
    }),
  () =>
    mk(571, 'zoroark', '조로아크', ['악'], [60, 105, 60, 120, 60, 105], ['dp', 'fl', 'fbl', 'np'], '🦊', {
      gk: 'TERA',
      tt: '악',
      sc: 1.02,
      dm: 'dot-n',
    }),
];

// ---------------------------------------------------------------------------
// Legendary Pokémon Pool (준전설 + 초전설 모두 포함, 중복 폼 제거)
// ---------------------------------------------------------------------------
const UNIQUE_LOW_LEGENDARY_IDS = [
  1001, 1002, 1003, 1004,
  10019, 10021, 10020,
  144, 146, 145,
  377, 378, 379,
  895, 894,
  892, 10191,
];

const UNIQUE_HIGH_LEGENDARY_IDS = [
  716, 717, 718,
  888, 889,
  382, 383, 384,
  380, 381,
  484, 483, 487,
  486, 485, 488,
  643, 644, 646,
];

export const LEGENDARY_MON_POOL: Array<() => Pokemon> = [
  ...UNIQUE_LOW_LEGENDARY_IDS.map((id) => LOW_LEGENDARY_FACTORIES[id]),
  ...UNIQUE_HIGH_LEGENDARY_IDS.map((id) => HIGH_LEGENDARY_FACTORIES[id]),
  () =>
    mk(150, 'mewtwo', '뮤츠', ['에스퍼'], [106, 110, 90, 154, 90, 130], ['psystrike', 'au', 'shb', 'ib'], '🧬', {
      formLabel: '초전설 · 테라스탈 가능',
      gk: 'TERA',
      tt: '에스퍼',
      sc: 1.5,
      dm: 'dot-f',
    }),
];

// ---------------------------------------------------------------------------
// Mythical Pokémon Pool (환상의 포켓몬)
// ---------------------------------------------------------------------------
export const MYTHICAL_MON_POOL: Array<() => Pokemon> = [
  () =>
    mk(151, 'mew', '뮤', ['에스퍼'], [100, 100, 100, 100, 100, 100], ['psy', 'fl', 'au', 'np'], '✨', {
      formLabel: '환상 · 테라스탈 가능',
      gk: 'TERA',
      tt: '에스퍼',
      sc: 0.98,
      dm: 'dot-f',
    }),
  () =>
    mk(251, 'celebi', '세레비', ['에스퍼', '풀'], [100, 100, 100, 100, 100, 100], ['leafstorm', 'psy', 'ep', 'rec'], '🌱', {
      formLabel: '환상 · 테라스탈 가능',
      gk: 'TERA',
      tt: '풀',
      sc: 0.96,
      dm: 'dot-f',
    }),
  () =>
    mk(385, 'jirachi', '지라치', ['강철', '에스퍼'], [100, 100, 100, 100, 100, 100], ['doomdesire', 'ih', 'psy', 'cm'], '🌟', {
      formLabel: '환상 · 하늘의은총',
      gk: 'TERA',
      tt: '강철',
      sg: 1,
      sc: 0.98,
      dm: 'dot-f',
    }),
  () =>
    mk(386, 'deoxys', '테오키스', ['에스퍼'], [50, 150, 50, 150, 50, 150], ['psychoboost', 'fbl', 'tbolt', 'es'], '🧬', {
      formLabel: '환상 · 테라스탈 가능',
      gk: 'TERA',
      tt: '에스퍼',
      sc: 1.24,
      dm: 'dot-f',
    }),
  () =>
    mk(491, 'darkrai', '다크라이', ['악'], [70, 90, 90, 135, 90, 125], ['darkvoid', 'dp', 'fbl', 'np'], '🌑', {
      formLabel: '환상 · 테라스탈 가능',
      gk: 'TERA',
      tt: '악',
      sc: 1.24,
      dm: 'dot-f',
    }),
  () =>
    mk(10006, 'shaymin-sky', '쉐이미(스카이)', ['풀', '비행'], [100, 103, 75, 120, 75, 127], ['seedflare', 'as', 'ep', 'dg'], '🌸', {
      formLabel: '환상 · 하늘의은총',
      gk: 'TERA',
      tt: '풀',
      sg: 1,
      sc: 1.05,
      dm: 'dot-f',
    }),
  () =>
    mk(493, 'arceus', '아르세우스', ['노말'], [120, 120, 120, 120, 120, 120], ['judgment', 'es', 'eq', 'rec'], '☀️', {
      formLabel: '환상 · 창조신',
      gk: 'TERA',
      tt: '노말',
      sc: 1.48,
      dm: 'dot-n',
    }),
  () =>
    mk(494, 'victini', '비크티니', ['에스퍼', '불꽃'], [100, 100, 100, 100, 100, 100], ['vcreate', 'psy', 'tbolt', 'fbl'], '✌️', {
      formLabel: '환상 · 테라스탈 가능',
      gk: 'TERA',
      tt: '불꽃',
      sc: 0.96,
      dm: 'dot-f',
    }),
  () =>
    mk(647, 'keldeo', '케르디오', ['물', '격투'], [91, 72, 90, 129, 90, 108], ['secretsword', 'hpump', 'ib', 'cm'], '🦄', {
      formLabel: '환상 · 테라스탈 가능',
      gk: 'TERA',
      tt: '물',
      sc: 1.08,
      dm: 'dot-n',
    }),
  () =>
    mk(649, 'genesect', '게노세크트', ['벌레', '강철'], [71, 120, 95, 120, 95, 99], ['technoblast', 'fcan', 'fl', 'tbolt'], '🤖', {
      formLabel: '환상 · 테라스탈 가능',
      gk: 'TERA',
      tt: '강철',
      sc: 1.2,
      dm: 'dot-n',
    }),
  () =>
    mk(719, 'diancie', '디안시', ['바위', '페어리'], [50, 100, 150, 100, 150, 50], ['diamondstorm', 'moonblast', 'ep', 'cm'], '💎', {
      formLabel: '환상 · 테라스탈 가능',
      gk: 'TERA',
      tt: '페어리',
      sc: 1.06,
      dm: 'dot-f',
    }),
  () =>
    mk(802, 'marshadow', '마샤도', ['격투', '고스트'], [90, 125, 80, 90, 90, 125], ['spectralthief', 'cc', 'icepunch', 'bulkup'], '🥊', {
      formLabel: '환상 · 테라스탈 가능',
      gk: 'TERA',
      tt: '고스트',
      sc: 0.96,
      dm: 'dot-n',
    }),
  () =>
    mk(807, 'zeraora', '제라오라', ['전기'], [88, 112, 75, 102, 80, 143], ['plasmafists', 'cc', 'playrough', 'bulkup'], '⚡', {
      formLabel: '환상 · 테라스탈 가능',
      gk: 'TERA',
      tt: '전기',
      sc: 1.12,
      dm: 'dot-n',
    }),
  () =>
    mk(893, 'zarude', '자루도', ['악', '풀'], [105, 120, 105, 70, 95, 105], ['knockoff', 'lb2', 'cc', 'bulkup'], '🐒', {
      formLabel: '환상 · 테라스탈 가능',
      gk: 'TERA',
      tt: '악',
      sc: 1.12,
      dm: 'dot-n',
    }),
];

function sampleDistinct(pool: Array<() => Pokemon>, count: number): Pokemon[] {
  const indices = pool.map((_, i) => i);
  const picked: Pokemon[] = [];
  for (let i = 0; i < count && indices.length > 0; i++) {
    const r = pickRandomIndex(indices.length);
    const [idx] = indices.splice(r, 1);
    picked.push(pool[idx]());
  }
  return picked;
}

/**
 * Generates a 6-Pokémon party for Multi Real Battle:
 * - 3 Normal Pokémon
 * - 2 Legendary Pokémon (Sub-Legendary or Box-Legendary)
 * - 1 Mythical Pokémon
 */
export function generateMultiDraft(): MultiDraftMon[] {
  const normals = sampleDistinct(NORMAL_MON_POOL, 3).map((mon) => ({
    category: 'NORMAL' as DraftCategory,
    mon,
  }));
  const legendaries = sampleDistinct(LEGENDARY_MON_POOL, 2).map((mon) => ({
    category: 'LEGENDARY' as DraftCategory,
    mon,
  }));
  const mythicals = sampleDistinct(MYTHICAL_MON_POOL, 1).map((mon) => ({
    category: 'MYTHICAL' as DraftCategory,
    mon,
  }));
  return [...normals, ...legendaries, ...mythicals];
}

export function getRouletteCandidates(category: DraftCategory): Pokemon[] {
  if (category === 'NORMAL') return NORMAL_MON_POOL.map((fn) => fn());
  if (category === 'LEGENDARY') return LEGENDARY_MON_POOL.map((fn) => fn());
  return MYTHICAL_MON_POOL.map((fn) => fn());
}

export function getProtagonistById(id: string): ProtagonistMeta {
  return PROTAGONISTS.find((p) => p.id === id) ?? PROTAGONISTS[0];
}
