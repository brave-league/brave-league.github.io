// 기술 데이터(moves.json)의 영문 효과 요약(desc)을 게임이 쓸 수 있는 구조로 해석한다.
// scripts/move-report.mjs 가 Node 에서 직접 불러 쓰므로 다른 모듈을 import 하지 않는다.

export type Category = 'Physical' | 'Special' | 'Status';
export type StageKey = 'atk' | 'def' | 'spa' | 'spd' | 'spe' | 'accuracy' | 'evasion';
/** 화상, 독, 맹독, 마비, 잠듦, 얼음, 혼란 */
export type Ailment = 'brn' | 'psn' | 'tox' | 'par' | 'slp' | 'frz' | 'confusion';
/** 날씨: 쾌청, 비, 모래바람, 눈 */
/** wind = 난기류 (델타스트림만 부른다, 2026-11-02) */
export type Weather = 'sun' | 'rain' | 'sand' | 'snow' | 'wind';
/** 필드: 일렉트릭, 그래스, 사이코, 미스트 */
export type Terrain = 'electric' | 'grassy' | 'psychic' | 'misty';

/**
 * 접촉 여부. contact = 상대에게 닿는 공격기, noncontact = 닿지 않는 공격기, status = 변화기.
 * 분류(물리·특수)와 꼭 맞지는 않는다 (지진은 물리인데 비접촉, 꽃잎댄스는 특수인데 접촉).
 */
export type Contact = 'contact' | 'noncontact' | 'status';

/**
 * 기술 계열 (자료/data/move_categories.json 의 계열키). 특성이 "펀치 기술", "소리 기술" 처럼 계열로
 * 걸리는 것들에 쓴다. 접촉 판정에는 쓰지 않는다: 계열 데이터의 접촉 목록과 게임의 접촉 판정
 * (move_contact.json)이 서로 다르기 때문에, 접촉은 지금처럼 contact 만 본다.
 */
export type MoveCat =
  | 'contact'
  | 'punch'
  | 'sound'
  | 'bite'
  | 'slicing'
  | 'pulse'
  | 'bullet'
  | 'powder'
  | 'dance'
  | 'wind'
  | 'recoil';

/** 이 기술이 그 계열인지 (펀치·소리·물기·베기 등) */
export function hasCat(move: MoveDef, cat: MoveCat): boolean {
  return move.cats.includes(cat);
}

/** moves.json 의 한 항목 (contact·cats·descKo 는 copy-assets 가 붙인다) */
export interface MoveData {
  ko: string;
  name: string;
  type: string;
  category: Category;
  power: number;
  accuracy: number | null;
  pp: number;
  priority: number;
  target: string;
  desc: string;
  contact?: Contact;
  /** 기술 계열 (펀치·소리·물기·베기·파동·탄·가루·춤·바람·반동). 계열이 없으면 없다 */
  cats?: MoveCat[];
  descKo?: string;
}

export interface StageChange {
  target: 'self' | 'foe';
  stat: StageKey;
  amount: number;
  /** 0~1 */
  chance: number;
}

export interface AilmentChance {
  ailment: Ailment;
  chance: number;
}

/**
 * 위력 대신 상대·자신의 HP 로 정해지는 피해.
 * - halfTargetHp: 상대의 남은 HP 의 1/2 (분노의앞니·자연의분노·카타스트로피)
 * - endeavor: 상대의 HP 를 자신의 HP 까지 낮춘다 (죽기살기)
 * - userHp: 자신의 남은 HP 만큼 (목숨걸기)
 * - psywave: 레벨의 0.5~1.5배 (사이코웨이브)
 */
export type DamageKind = 'halfTargetHp' | 'endeavor' | 'userHp' | 'psywave' | null;

/**
 * 위력을 식으로 정하는 기술.
 * - lowHp: 내 HP 가 적을수록 세진다 (기사회생·바둥바둥)
 * - speedRatio: 내가 상대보다 빠를수록 세진다 (일렉트릭볼)
 * - slowRatio: 내가 상대보다 느릴수록 세진다 (자이로볼)
 * - targetHp120 / targetHp100: 상대 HP 가 많을수록 세진다 (묵사발·쥐어짜기 / 하드프레스)
 * - friendship / antiFriendship: 친밀도가 높을수록 / 낮을수록 세진다 (은혜갚기 / 화풀이)
 */
export type PowerKind =
  | 'lowHp'
  | 'speedRatio'
  | 'slowRatio'
  | 'targetHp120'
  | 'targetHp100'
  | 'friendship'
  | 'antiFriendship'
  | 'stockpile'
  | 'present'
  | null;

/** 맞은 피해를 돌려주는 기술 (카운터·미러코트·메탈버스트·앙갚음) */
export interface CounterDef {
  /** 돌려줄 수 있는 공격의 분류. any 는 둘 다 */
  kind: 'physical' | 'special' | 'any';
  /** 맞은 피해에 곱하는 값 (카운터·미러코트 2, 메탈버스트·앙갚음 1.5) */
  multiplier: number;
}

/** 날씨·필드와 얽힌 기술의 내용. 해당이 없으면 비어 있다. */
export interface MoveEnv {
  /** 이 날씨로 바꾼다 (쾌청, 비바라기 등) */
  setWeather?: Weather;
  /** 이 필드를 깐다 (일렉트릭필드 등) */
  setTerrain?: Terrain;
  /** 이 날씨에서는 반드시 맞는다 (번개·폭풍은 비, 눈보라는 눈) */
  sureHitIn?: Weather;
  /** 이 날씨에서는 모으지 않고 바로 나간다 (솔라빔은 쾌청) */
  noChargeIn?: Weather;
  /** 이 날씨에서는 자신의 랭크가 두 배로 오른다 (성장은 쾌청) */
  boostIn?: Weather;
  /** 회복량이 날씨에 따라 달라진다 (광합성 등): 쾌청 2/3, 다른 날씨 1/4, 날씨가 없으면 1/2 */
  weatherHeal?: boolean;
  /** 이 날씨에서는 회복량이 2/3 가 된다 (모래모으기는 모래바람) */
  healIn?: Weather;
  /** 날씨가 있으면 위력이 두 배가 되고 타입이 날씨를 따른다 (웨더볼) */
  weatherBall?: boolean;
  /** 필드가 있으면 위력이 두 배가 되고 타입이 필드를 따른다 (대지의파동) */
  terrainPulse?: boolean;
  /** 이 필드에서 위력이 오른다. who 가 땅에 닿아 있어야 한다 (any 면 누구든 상관없다) */
  terrainPower?: { terrain: Terrain; mult: number; who: 'user' | 'target' | 'any' };
  /** 쾌청일 때 물 기술인데도 약해지지 않고 1.5배가 된다 (하이드로스팀) */
  sunWater?: boolean;
  /** 필드를 없앤다 (아이스스피너, 안개제거) */
  endsTerrain?: boolean;
  /** 필드가 없으면 실패한다 (아이언롤러) */
  needsTerrain?: boolean;
}

/** 날씨·필드를 바꾸는 변화기. 설명 문구가 제각각이라 기술 ID 로 정한다. */
const WEATHER_MOVES: Record<string, Weather> = {
  sunnyday: 'sun',
  raindance: 'rain',
  sandstorm: 'sand',
  snowscape: 'snow',
  hail: 'snow',
  chillyreception: 'snow',
};
const TERRAIN_MOVES: Record<string, Terrain> = {
  electricterrain: 'electric',
  grassyterrain: 'grassy',
  psychicterrain: 'psychic',
  mistyterrain: 'misty',
};
/**
 * 일격기와, 그 기술이 통하지 않는 타입. 설명이 "OHKOs the target" 처럼 짧고
 * 원작의 레벨·타입 규칙을 문장만으로는 정확히 옮길 수 없어 기술 ID 로 정한다.
 */
const OHKO_MOVES: Record<string, string | null> = {
  guillotine: null,
  horndrill: null,
  fissure: null,
  sheercold: 'Ice',
};
/** 다음 기술을 반드시 맞게 하는 변화기 (록온·마음의눈) */
const LOCK_ON_MOVES = new Set(['lockon', 'mindreader']);

/**
 * 설명 문구만으로 정확히 옮길 수 없는 기술의 동작. 기술 ID 로 정한다.
 * (문구가 제각각이거나, 원작의 조건·능력치 계산이 문장에 다 적혀 있지 않은 것들)
 */
const SPECIAL_MOVES: Record<string, SpecialKind> = {
  guardsplit: 'guardsplit',
  guardswap: 'guardswap',
  snatch: 'snatch',
  powersplit: 'powersplit',
  powerswap: 'powerswap',
  speedswap: 'speedswap',
  heartswap: 'heartswap',
  strengthsap: 'strengthsap',
  powertrick: 'powertrick',
  acupressure: 'acupressure',
  worryseed: 'worryseed',
  simplebeam: 'simplebeam',
  shiftgear: 'shiftgear',
  destinybond: 'destinybond',
  shedtail: 'shedtail',
  swallow: 'swallow',
  stockpile: 'stockpile',
  foresight: 'foresight',
  odorsleuth: 'foresight',
  followme: 'followme',
  afteryou: 'afteryou',
  helpinghand: 'helpinghand',
  entrainment: 'entrainment',
  dragoncheer: 'dragoncheer',
  mirrormove: 'mirrormove',
  magicpowder: 'magicpowder',
  magiccoat: 'magiccoat',
  watersport: 'watersport',
  mudsport: 'mudsport',
  soak: 'soak',
  reflecttype: 'reflecttype',
  doodle: 'doodle',
  venomdrench: 'venomdrench',
  transform: 'transform',
  camouflage: 'camouflage',
  imprison: 'imprison',
  ragepowder: 'ragepowder',
  spotlight: 'spotlight',
  disable: 'disable',
  allyswitch: 'allyswitch',
  psychoshift: 'psychoshift',
  clangoroussoul: 'clangoroussoul',
  metronome: 'metronome',
  electrify: 'electrify',
  quash: 'quash',
  forestscurse: 'forestscurse',
  sketch: 'sketch',
  skillswap: 'skillswap',
  aromaticmist: 'aromaticmist',
  gearup: 'gearup',
  roleplay: 'roleplay',
  auroraveil: 'auroraveil',
  wideguard: 'wideguard',
  quickguard: 'quickguard',
  grudge: 'grudge',
  wonderroom: 'wonderroom',
  spite: 'spite',
  gastroacid: 'gastroacid',
  captivate: 'captivate',
  rototiller: 'rototiller',
  magneticflux: 'magneticflux',
  naturepower: 'naturepower',
  curse: 'curse',
  magnetrise: 'magnetrise',
  junglehealing: 'junglehealing',
  purify: 'purify',
  filletaway: 'filletaway',
  assist: 'assist',
  gravity: 'gravity',
  geomancy: 'geomancy',
  instruct: 'instruct',
  bide: 'bide',
  lunarblessing: 'lunarblessing',
  charge: 'charge',
  healpulse: 'healpulse',
  snore: 'snore',
  coaching: 'coaching',
  tarshot: 'tarshot',
  conversion: 'conversion',
  conversion2: 'conversion2',
  telekinesis: 'telekinesis',
  spitup: 'spitup',
  shelltrap: 'shelltrap',
  craftyshield: 'craftyshield',
  torment: 'torment',
  present: 'present',
  flowershield: 'flowershield',
  floralhealing: 'floralhealing',
  spicyextract: 'spicyextract',
  trickortreat: 'trickortreat',
  attract: 'attract',
  mimic: 'mimic',
  copycat: 'copycat',
  wish: 'wish',
  mist: 'mist',
  return: 'return',
  frustration: 'frustration',
  suckerpunch: 'suckerpunch',
  thunderclap: 'thunderclap',
  upperhand: 'upperhand',
  lastresort: 'lastresort',
  dreameater: 'dreameater',
  splash: 'celebrate',
  celebrate: 'celebrate',
};

/**
 * 더블배틀에서만 성립하는 부분이 있는 기술 (1v1에서는 표시만 하고 그 부분은 발동하지 않는다).
 * 물의맹세·불꽃의맹세·풀의맹세의 콤보, 옆 포켓몬을 함께 때리는 불꽃튀기기,
 * 아군을 회복하는 꽃가루경단, 리다이렉트를 무시하는 노려맞히기.
 */
const DOUBLES_ONLY_MOVES = new Set([
  'waterpledge', 'firepledge', 'grasspledge', 'flameburst', 'pollenpuff', 'snipeshot',
  // 2026-11-02: 동료와 함께 쓰는 돌림노래, 사령탑과 함께 쓰는 지령발동
  'round', 'orderup',
]);

/** 이 게임에 없는 요소(돈)에만 기대는 기술: 선택 화면에서 미구현으로 막는다. */
const UNIMPLEMENTED_MOVES = new Set(['payday']);

/**
 * 2026-10-18 에 남은 문구까지 실제 동작으로 옮긴 기술.
 * 파서가 영문 문장을 그대로 이해하지 못해도, game.ts/hit.ts/data.ts 가 기술 ID 로 처리하므로
 * '부가효과 일부 미구현' 딱지를 붙이지 않는다. (레이징불의 폼 타입처럼 아직 남은 것은 따로 남긴다.)
 */
const HANDLED_MOVES = new Set([
  // 2026-11-02: 기술 ID 로 이미 동작하던 기술과, 이번에 남은 효과를 넣은 기술
  'facade', 'venoshock', 'barbbarrage', 'hex', 'infernalparade', 'brine', 'assurance',
  'avalanche', 'revenge', 'payback', 'lashout', 'stompingtantrum', 'temperflare', 'echoedvoice',
  'furycutter', 'rollout', 'storedpower', 'powertrip', 'fellstinger',
  'petaldance', 'outrage', 'thrash', 'ragingfury',
  'bodypress', 'foulplay', 'psyshock', 'psystrike', 'secretsword', 'freezedry',
  'darkestlariat', 'sacredsword', 'sunsteelstrike', 'moongeistbeam', 'photongeyser',
  'judgment', 'technoblast', 'multiattack', 'ivycudgel', 'revelationdance', 'hiddenpower', 'ragingbull',
  'toxic', 'earthquake', 'surf', 'gust', 'roost', 'smackdown', 'flyingpress',
  'alluringvoice', 'burningjealousy', 'secretpower', 'burnup', 'doubleshock',
  'supercellslam', 'highjumpkick', 'axekick', 'shellsidearm', 'relicsong', 'hyperspacefury',
  'beakblast', 'plasmafists', 'aurawheel', 'boltbeak', 'fishiousrend', 'bloodmoon',
  'fusionflare', 'fusionbolt', 'collisioncourse', 'electrodrift', 'syrupbomb',
  'round', 'orderup', 'dragondarts', 'terablast', 'terastarstorm', 'flowertrick', 'darkvoid',
  'grassyglide', 'synchronoise', 'naturalgift',
  'triplearrows',
  'gigatonhammer',
  'brickbreak',
  'psychicfangs',
  'bulldoze',
  'skullbash',
  'meteorbeam',
  'glaiverush',
  'circlethrow',
  'vitalthrow',
  'sparklingaria',
  'ficklebeam',
  'rage',
  'ragefist',
  'thousandarrows',
  'psychicnoise',
  'spectralthief',
  'eeriespell',
  'uproar',
  'scaleshot',
  'wakeupslap',
  'smellingsalts',
  'throatchop',
  'coreenforcer',
  'triattack',
  'direclaw',
  'matchagotcha',
  'strengthsap',
  'gravapple',
  'waterpledge',
  'firepledge',
  'grasspledge',
  'flameburst',
  'pollenpuff',
  'snipeshot',
]);

/** 상대에게 거는 특수 기술. 여기 없으면 자신(또는 자기 쪽 필드)에게 쓰는 것으로 본다. */
const SPECIAL_FOE_TARGET = new Set<SpecialKind>([
  'guardsplit',
  'guardswap',
  'powersplit',
  'powerswap',
  'speedswap',
  'heartswap',
  'strengthsap',
  'worryseed',
  'simplebeam',
  'entrainment',
  'mirrormove',
  'magicpowder',
  'soak',
  'doodle',
  'venomdrench',
  'disable',
  'psychoshift',
  'electrify',
  'quash',
  'forestscurse',
  'sketch',
  'skillswap',
  'spite',
  'gastroacid',
  'captivate',
  'naturepower',
  'curse',
  'purify',
  'instruct',
  'healpulse',
  'telekinesis',
  'floralhealing',
  'spicyextract',
  'trickortreat',
  'attract',
  'mimic',
  'afteryou',
  'tarshot',
  'foresight',
  'torment',
  'frustration',
]);

/** 연속 타격마다 위력이 오르는 기술 */
const HIT_POWER: Record<string, number> = { tripleaxel: 10, triplekick: 10 };

/** 되풀이되는 기술 (역린류). 원작의 지속 턴 수를 그대로 옮긴다. */
const REPEAT_MOVES: Record<string, RepeatDef> = {
  outrage: { min: 2, max: 3, confuse: true },
  thrash: { min: 2, max: 3, confuse: true },
  petaldance: { min: 2, max: 3, confuse: true },
  ragingfury: { min: 2, max: 3, confuse: true },
  uproar: { min: 3, max: 3, confuse: false },
  bide: { min: 2, max: 2, confuse: false },
};

/** 도구와 얽힌 기술의 내용. 해당이 없으면 비어 있다. */
export interface MoveItem {
  /** 상대가 도구를 들고 있으면 위력에 곱한다 (탁쳐서떨구기) */
  bonusIfItem?: number;
  /** 상대의 도구를 없앤다 (탁쳐서떨구기, 부식가스) */
  removes?: boolean;
  /** 상대의 나무열매·주얼만 없앤다 (불태우기) */
  burnsBerry?: boolean;
  /** 자신이 빈손이면 상대의 도구를 가져온다 (도둑질, 탐내다) */
  steals?: boolean;
  /** 상대의 나무열매를 빼앗아 먹는다 (벌레먹기, 쪼아대기) */
  eatsBerry?: boolean;
  /** 자신의 도구와 상대의 도구를 맞바꾼다 (트릭, 바꿔치기) */
  swaps?: boolean;
  /** 자신의 도구를 던진다. 위력은 도구에 따라 다르고, 던진 도구는 없어진다 (내던지기) */
  fling?: boolean;
  /** 자신이 빈손이면 위력에 곱한다 (애크러뱃) */
  noItemBoost?: number;
  /** 상대가 도구를 들고 있어야 맞는다 (폴터가이스트) */
  needsTargetItem?: boolean;
  /** 나무열매를 먹은 뒤에만 쓸 수 있다 (트림) */
  needsAteBerry?: boolean;
  /** 상대의 도구를 한동안 못 쓰게 한다 (금제) */
  embargo?: boolean;
  /** 한동안 모든 도구의 효과를 없앤다 (매직룸) */
  magicRoom?: boolean;
  /** 마지막으로 쓴 도구를 되살린다 (리사이클) */
  recycle?: boolean;
  /** 지닌 나무열매를 먹는다. 나무열매가 없으면 실패한다 (볼가득넣기) */
  stuffCheeks?: boolean;
  /** 양쪽 모두 지닌 나무열매를 먹는다 (다과회) */
  teatime?: boolean;
}

/** 방어류 기술: 쓴 뒤 잠깐 동안 들어오는 것을 막는다 */
/** 설치기: 깔린 쪽의 포켓몬이 필드에 나올 때마다 발동한다 */
export type Hazard = 'spikes' | 'toxicspikes' | 'stealthrock' | 'stickyweb';

/** 기술이 교체·팀과 얽히는 방식 */
export interface MoveSwitch {
  /** 쓰고 나서 자신이 교체해 나간다: out = 그냥 나간다 (유턴 등), pass = 랭크 변화를 넘겨준다 (배턴터치) */
  self?: 'out' | 'pass';
  /** 상대를 벤치의 다른 포켓몬으로 강제로 바꾼다 (울부짖기·드래곤테일) */
  force?: boolean;
  /** 상대 쪽에 까는 설치기 */
  hazard?: Hazard;
  /** 설치기를 치운다: both = 양쪽 다, swap = 양쪽 것을 맞바꾼다 (코트체인지). 내 쪽만 치우는 것은 frees 가 맡는다 */
  clears?: 'both' | 'swap';
  /**
   * 스스로 교체하지 못하게 한다: target = 상대, both = 자신과 상대 (조로킹), self = 자신 (배수의진·뿌리박기),
   * all = 한동안 모두 (페어리록)
   */
  block?: 'target' | 'both' | 'self' | 'all';
  /** 뿌리박기: 강제 교체도 당하지 않는다 */
  ingrain?: boolean;
  /** 교체해 나가는 상대를 먼저 때린다 (따라가때리기) */
  pursuit?: boolean;
  /** 동료가 쓰러진 직후면 위력이 두 배 (보복) */
  retaliate?: boolean;
  /** 쓰러진 동료 하나마다 위력이 이만큼 는다 (성묘) */
  faintPower?: number;
  /** 건강한 팀원 수만큼 때린다 (집단구타) */
  beatUp?: boolean;
  /** 자신이 쓰러지고, 다음에 나오는 포켓몬을 회복시킨다: heal = 치유소원, full = 초승달춤 (PP 까지) */
  healWish?: 'heal' | 'full';
  /** 쓰러진 팀원 하나를 HP 절반으로 되살린다 (회생의기도) */
  revive?: boolean;
  /** 팀 전원의 상태이상을 고친다 (치료방울·아로마테라피) */
  cureTeam?: boolean;
  /** 필드의 둘 다 한동안 뒤에 쓰러진다. 교체해 나가면 풀린다 (멸망의노래) */
  perish?: boolean;
  /** 상대가 잠시 뒤에 잠든다. 교체해 나가면 풀린다 (하품) */
  yawn?: boolean;
}

export interface GuardDef {
  /** all = 공격기와 상대가 거는 변화기를 모두 막는다, damage = 공격기만, status = 변화기만,
   * priority = 우선도 기술만, wide = 여러 대상을 때리는 기술만, endure = 막지 않고 HP 1 로 버틴다 */
  kind: 'all' | 'damage' | 'status' | 'priority' | 'wide' | 'endure';
  /** 접촉해 온 상대의 랭크를 바꾼다 (킹실드 등) */
  contactStage?: { stat: StageKey; amount: number };
  /** 접촉해 온 상대에게 상태이상을 건다 (토치카 등) */
  contactAilment?: Ailment;
  /** 접촉해 온 상대가 잃는 최대 HP 비율 (니들가드) */
  contactDamage?: number;
}

/**
 * 설명 문구만으로는 정확히 옮길 수 없는 변화기·조건부 기술의 동작 이름.
 * 원작의 효과를 그대로 옮겨 game.ts 의 specialMove() 가 처리한다.
 */
export type SpecialKind =
  | 'powershift'
  | 'guardsplit'
  | 'guardswap'
  | 'snatch'
  | 'powersplit'
  | 'powerswap'
  | 'speedswap'
  | 'heartswap'
  | 'strengthsap'
  | 'powertrick'
  | 'acupressure'
  | 'worryseed'
  | 'simplebeam'
  | 'shiftgear'
  | 'destinybond'
  | 'shedtail'
  | 'swallow'
  | 'stockpile'
  | 'foresight'
  | 'followme'
  | 'afteryou'
  | 'helpinghand'
  | 'entrainment'
  | 'dragoncheer'
  | 'mirrormove'
  | 'magicpowder'
  | 'magiccoat'
  | 'watersport'
  | 'mudsport'
  | 'soak'
  | 'reflecttype'
  | 'doodle'
  | 'venomdrench'
  | 'transform'
  | 'camouflage'
  | 'imprison'
  | 'ragepowder'
  | 'spotlight'
  | 'disable'
  | 'allyswitch'
  | 'psychoshift'
  | 'clangoroussoul'
  | 'metronome'
  | 'electrify'
  | 'quash'
  | 'forestscurse'
  | 'sketch'
  | 'skillswap'
  | 'aromaticmist'
  | 'gearup'
  | 'roleplay'
  | 'auroraveil'
  | 'wideguard'
  | 'quickguard'
  | 'grudge'
  | 'wonderroom'
  | 'spite'
  | 'gastroacid'
  | 'captivate'
  | 'rototiller'
  | 'magneticflux'
  | 'naturepower'
  | 'curse'
  | 'magnetrise'
  | 'junglehealing'
  | 'purify'
  | 'filletaway'
  | 'assist'
  | 'gravity'
  | 'geomancy'
  | 'instruct'
  | 'bide'
  | 'lunarblessing'
  | 'charge'
  | 'healpulse'
  | 'snore'
  | 'coaching'
  | 'tarshot'
  | 'conversion'
  | 'conversion2'
  | 'telekinesis'
  | 'spitup'
  | 'shelltrap'
  | 'craftyshield'
  | 'torment'
  | 'present'
  | 'flowershield'
  | 'floralhealing'
  | 'spicyextract'
  | 'trickortreat'
  | 'attract'
  | 'mimic'
  | 'copycat'
  | 'wish'
  | 'mist'
  | 'return'
  | 'frustration'
  | 'suckerpunch'
  | 'thunderclap'
  | 'upperhand'
  | 'lastresort'
  | 'dreameater'
  | 'celebrate';

/** 조건을 만족할 때만 성공하는 기술의 조건 */
export type MoveCondition =
  | 'targetAsleep'
  | 'selfAsleep'
  | 'targetAttacking'
  | 'targetPriority'
  | 'allMovesUsed'
  | 'tookPhysicalDamage';

/** 되풀이되는 기술 (역린·난동부리기·꽃잎댄스·소란피기) */
export interface RepeatDef {
  min: number;
  max: number;
  /** 마지막에 자신이 혼란에 빠지는지 */
  confuse: boolean;
  /**
   * 구르기·아이스볼 (2026-10-26): 되풀이가 1초마다가 아니라 구애스카프를 든 포켓몬이 같은 기술을 다시 쓰는 간격으로 나가고,
   * 타격마다 PP 를 쓴다 (PP 가 떨어지면 거기서 끝난다).
   */
  paced?: boolean;
}

export interface MoveDef extends MoveData {
  id: string;
  /** 접촉 여부. 데이터에 없으면 분류로 채운다 (물리 = 접촉, 특수 = 비접촉). */
  contact: Contact;
  /** 기술 계열 (펀치·소리·물기 등). 계열이 없는 기술은 빈 배열 */
  cats: MoveCat[];
  stages: StageChange[];
  ailments: AilmentChance[];
  /** 자신의 최대 HP 대비 회복 비율 */
  heal: number;
  /** 준 피해 대비 반동 비율 */
  recoil: number;
  /** 준 피해 대비 흡수 비율 */
  drain: number;
  /** 쓰고 나서 자신이 잃는 최대 HP 비율 (1 이면 기절) */
  selfDamage: number;
  /** 연속 공격 횟수 [최소, 최대] */
  hits: [number, number];
  /** 원작에서 한 턴 모았다가 쓰는 기술 → 선딜이 길다 */
  chargeTurn: boolean;
  /** 원작에서 쓴 다음 턴에 못 움직이는 기술 → 후딜이 길다 */
  recharge: boolean;
  /** 자신의 남은 HP 비율만큼 위력이 줄어드는 기술 */
  hpScaledPower: boolean;
  /** 위력 대신 고정 피해를 주는 기술: 'level' 또는 숫자 */
  fixedDamage: 'level' | number | null;
  /** 위력 대신 상대·자신의 HP 로 정해지는 피해 */
  damageKind: DamageKind;
  /** 남은 HP·스피드로 정해지는 위력 */
  powerKind: PowerKind;
  /** 맞은 피해를 돌려주는 기술 (카운터·미러코트·메탈버스트·앙갚음) */
  counter: CounterDef | null;
  /** 자신의 상태이상을 고친다: 'all' 또는 정해진 상태이상만 */
  cureStatus: 'all' | Ailment[] | null;
  /** 상대의 랭크 변화를 그대로 복사한다 (자기암시) */
  copyStages: boolean;
  /** 상대의 랭크 변화를 뒤집는다 (뒤집어엎기) */
  invertStages: boolean;
  /** 맞은 상대의 랭크 변화를 전부 되돌린다 (클리어스모그) */
  clearStages: boolean;
  /** 서로의 HP 를 평균낸다 (아픔나누기) */
  painSplit: boolean;
  /** 일격기: 맞히면 상대를 바로 기절시킨다 (가위자르기·뿔드릴·땅가르기·절대영도) */
  ohko: boolean;
  /** 일격기가 통하지 않는 타입 (절대영도는 Ice). 없으면 null */
  ohkoImmuneType: string | null;
  /** 록온·마음의눈: 다음 기술이 반드시 맞는다 */
  lockOn: boolean;
  /** 급소율 단계: 0 = 보통(1/24), 1 = 급소에 맞기 쉽다(1/8), 3 = 반드시 급소 */
  critStage: number;
  /** 맞은 상대가 풀죽을 확률 (0~1) */
  flinch: number;
  /** 방어류 기술이면 그 내용 */
  guard: GuardDef | null;
  /** 상대의 방어를 뚫는다: break = 방어를 깨고 맞는다, bypass = 방어를 무시하고 맞는다 */
  pierce: 'break' | 'bypass' | null;
  /** 원작에서 나온 첫 턴에만 쓸 수 있는 기술 → 배틀 시작 직후에만 쓸 수 있다 */
  firstTurnOnly: boolean;
  /** 자신의 급소율을 이만큼 올리는 변화기 (기충전) */
  critBoost: number;
  /** 한동안 자신의 기술이 반드시 급소에 맞게 하는 변화기 (예민해지기) */
  sureCrit: boolean;
  /**
   * 몸무게로 위력이 정해지는 기술: target = 상대가 무거울수록 세진다 (풀묶기·안다리걸기),
   * ratio = 자신이 상대보다 무거울수록 세진다 (헤비봄버·히트스탬프).
   */
  weightPower: 'target' | 'ratio' | null;
  /** 쓰면 자신의 몸무게가 절반이 된다 (오토마이즈 = 바디퍼지). 여러 번 쓰면 계속 줄어든다 */
  weightLoss: boolean;
  /** 잠자기: HP 를 가득 채우고 정해진 시간 동안 잔다 */
  rest: boolean;
  /** 잠꼬대: 잠들어 있을 때만 쓸 수 있고, 아무 기술이나 하나 나간다 (그 기술의 PP 는 쓰지 않는다) */
  sleepTalk: boolean;
  /** 대타출동: 최대 HP 의 1/4 을 깎아 대타를 세운다 */
  substitute: boolean;
  /** 도발: 상대가 한동안 변화기를 쓰지 못한다 */
  taunt: boolean;
  /** 앙코르: 상대가 마지막에 쓴 기술을 한동안 되풀이한다 */
  encore: boolean;
  /** 이 쪽에 거는 장막·바람 (리플렉터·빛의장막·신비의부적·순풍) */
  sideField: 'reflect' | 'lightscreen' | 'safeguard' | 'tailwind' | null;
  /** 트릭룸: 느린 쪽이 기술을 먼저 낸다 */
  trickRoom: boolean;
  /** 흑안개: 양쪽의 랭크 변화를 전부 되돌린다 */
  haze: boolean;
  /**
   * 맞은 상대를 한동안 묶는다 (구속기): damage = 움직이지 못하고 그동안 피해도 입는다,
   * hold = 움직이지 못하기만 한다 (문어굳히기).
   */
  trap: 'damage' | 'hold' | null;
  /** 상대에게 씨앗을 심어, 일정 시간마다 HP 를 빼앗아 온다 (씨뿌리기) */
  leech: boolean;
  /** 맞은 상대가 일정 시간마다 피해를 입는다 (소금절이) */
  salt: boolean;
  /** 자신이 일정 시간마다 회복하는 최대 HP 비율 (아쿠아링·뿌리박기). 없으면 0 */
  regen: number;
  /** 자신에게 걸린 구속·속박·씨뿌리기를 푼다 (고속스핀) */
  frees: boolean;
  /** 날씨·필드와 얽힌 내용 */
  env: MoveEnv;
  /** 도구와 얽힌 내용 */
  item: MoveItem;
  /** 교체·팀과 얽힌 내용 */
  switch: MoveSwitch;
  /** 설명 대신 기술 ID 로 정한 특수 효과 (없으면 null) */
  special: SpecialKind | null;
  /** 조건을 만족할 때만 성공하는 기술의 조건 */
  condition: MoveCondition | null;
  /** 되풀이되는 기술 (역린류). null 이면 한 번만 쓴다 */
  repeat: RepeatDef | null;
  /** 연속 공격의 각 타격이 명중 판정을 따로 굴리고, 하나라도 빗나가면 기술이 끝난다 */
  eachHitMiss: boolean;
  /** 타격마다 위력이 이만큼 오른다 (트리플악셀·트리플킥) */
  powerPerHit: number;
  /** 원작의 '한 방에 최소 1 HP 남김' (칼등치기·적당히치기) */
  leavesOneHp: boolean;
  /** 빗나가거나 통하지 않으면 자신이 최대 HP 의 이만큼을 잃는다 (무릎차기·점프킥·내려찍기·슈퍼셀슬램) */
  crash: number;
  /** 상대의 방어 대신 특수방어로 계산한다 (사이코쇼크·사이코브레이크·신비의칼) */
  defenseNotSpDef: boolean;
  /** 사용자의 방어로 공격한다 (바디프레스) */
  usesUserDef: boolean;
  /** 상대의 공격으로 공격한다 (속임수) */
  usesTargetAtk: boolean;
  /** 얼음 타입인데도 물 타입에 효과가 굉장하다 (프리즈드라이) */
  superEffectiveWater: boolean;
  /** 랭크 변화를 무시하고 계산한다 (성스러운칼·DD래리어트) */
  ignoreStages: boolean;
  /** 상대의 특성을 무시하고 계산한다 (메테오드라이브·섀도레이·포톤가이저) */
  ignoreAbility: boolean;
  /** 사용자의 랭크가 오른 만큼 위력이 오른다 (+20) (기어오르기·어시스트파워) */
  powerPerBoost: number;
  /** 상대가 상태이상이면 위력 배율 (병상첨병·백귀야행) */
  powerIfTargetStatus: number;
  /** 사용자가 상태이상이면 위력 배율 (객기) */
  powerIfUserStatus: number;
  /** 상대 HP 가 50% 이하이면 위력 배율 (소금물) */
  powerIfTargetLow: number;
  /** 같은 기술을 연달아 쓸수록 위력이 오른다 (에코보이스·구르기). 0 이면 없음 */
  powerConsecutive: number;
  /** 연속 공격에서 타격마다 위력이 배로 늘어난다 (구르기) */
  powerPerHitDouble: boolean;
  /** 상대가 이번 턴에 피해를 입었으면 위력 배율 (승부굳히기) */
  powerIfTargetDamaged: number;
  /** 사용자가 이번 턴에 피해를 입었으면 위력 배율 (눈사태·리벤지) */
  powerIfUserDamaged: number;
  /** 이번 턴에 사용자의 랭크가 내려갔으면 위력 배율 (분풀이) */
  powerIfStatLowered: number;
  /** 지난 기술이 실패했으면 위력 배율 (분함의발구르기) */
  powerIfLastFailed: number;
  /** 이 기술로 상대를 쓰러뜨리면 사용자의 랭크가 오른다 (마지막일침) */
  koBoost: { stat: StageKey; amount: number } | null;
  /** 자신에게 쓰는 변화기인지 */
  selfTarget: boolean;
  /** 이번 구현 범위에서 쓸 수 있는 기술인지 */
  usable: boolean;
  /** 쓸 수는 있지만 해석하지 못한 부가효과가 남아 있는지 */
  partial: boolean;
  /** 더블배틀 전용 효과라 1v1에서는 그 부분이 발동하지 않는 기술인지 (표시용) */
  doublesOnly: boolean;
  /** 해석하지 못한 문구 (보고용) */
  unparsed: string[];
}

const STAT_WORDS: Record<string, StageKey> = {
  attack: 'atk',
  atk: 'atk',
  defense: 'def',
  def: 'def',
  'sp. atk': 'spa',
  spa: 'spa',
  'sp. def': 'spd',
  spd: 'spd',
  speed: 'spe',
  spe: 'spe',
  accuracy: 'accuracy',
  acc: 'accuracy',
  evasiveness: 'evasion',
  evasion: 'evasion',
};
const ALL_BATTLE_STATS: StageKey[] = ['atk', 'def', 'spa', 'spd', 'spe'];

const AILMENT_WORDS: Array<[RegExp, Ailment]> = [
  [/badly poison/, 'tox'],
  [/poison/, 'psn'],
  [/paralyz/, 'par'],
  [/burn/, 'brn'],
  [/freez|frostbite/, 'frz'],
  [/sleep/, 'slp'],
  [/confus/, 'confusion'],
];

/** 구현하지 않지만 기술의 핵심은 아니어서 '일부 미구현' 표시도 하지 않는 문구 */
const IGNORABLE = [
  /^no additional effect/,
  /^hits (foes|foe\(s\)|adjacent foes)$/,
  /^thaws (user|target)$/,
  /^this move does not check accuracy/,
  /^(usually|nearly always) goes first/,
  /^hits first$/,
  /^hits adjacent/,
  /^no competitive use/,
  // 2026-11-02: 테라스탈이 없어 일어나지 않는 문구, 더블배틀에서만 갈리는 문구, 명중 판정이 없다는 문구
  /^if terastallized/,
  /^terapagos-stellar:/,
  /^doubles: /,
  /^no accuracy check$/,
];

/**
 * 원작에서 특정 조건이 아니면 실패하는 기술의 문구. 그 조건을 구현하지 않았으므로
 * 이런 기술은 아무 제약 없이 쓰이지 않도록 선택 불가로 둔다.
 */
const BLOCKING = [
  /^sleeping target only$/,
  /^user must be asleep$/,
  /^fails (if|unless) /,
  /^cannot be selected until /,
  /^user must take physical damage before moving$/,
];

const SELF_TARGETS = new Set(['self', 'allySide', 'allies', 'allyTeam', 'adjacentAllyOrSelf']);

function parseStatList(text: string): StageKey[] | null {
  const cleaned = text.trim().toLowerCase();
  if (/^all stats/.test(cleaned)) return ALL_BATTLE_STATS;
  const parts = cleaned
    .split(/\s*(?:,|\/|\band\b)\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  const stats: StageKey[] = [];
  for (const part of parts) {
    const stat = STAT_WORDS[part];
    if (!stat) return null;
    stats.push(stat);
  }
  return stats.length > 0 ? stats : null;
}

function parseFraction(text: string): number | null {
  const percent = text.match(/(\d+(?:\.\d+)?)%/);
  if (percent) return parseFloat(percent[1]) / 100;
  const fraction = text.match(/(\d+)\/(\d+)/);
  if (fraction) return parseInt(fraction[1], 10) / parseInt(fraction[2], 10);
  return null;
}

function findAilment(text: string): Ailment | null {
  for (const [pattern, ailment] of AILMENT_WORDS) if (pattern.test(text)) return ailment;
  return null;
}

/** 변화기 설치기. 설명 전체가 그 설치기의 효과라서 문구를 따로 해석하지 않는다 */
export const HAZARD_MOVES: Record<string, Hazard> = {
  spikes: 'spikes',
  toxicspikes: 'toxicspikes',
  stealthrock: 'stealthrock',
  stickyweb: 'stickyweb',
};

/**
 * 몸무게로 위력이 정해지는 기술. 설명이 "무거울수록 세진다" 한 줄뿐이라 문구를 해석하지 않고
 * 기술 ID 로 정한다 (위력표는 hit.ts 의 weightPowerOf).
 */
const WEIGHT_MOVES: Record<string, 'target' | 'ratio'> = {
  grassknot: 'target',
  lowkick: 'target',
  heavyslam: 'ratio',
  heatcrash: 'ratio',
};

/** 교체와 얽힌 문구를 해석한다. 해석했으면 true. */
function parseSwitch(move: MoveDef, text: string): boolean {
  const what = move.switch;
  const flag = (pattern: RegExp, set: () => void): boolean => {
    if (!pattern.test(text)) return false;
    set();
    return true;
  };
  return (
    flag(/^user switches( out)?( after damaging the target)?$/, () => (what.self = 'out')) ||
    flag(/^user switches, passing stat changes and more$/, () => (what.self = 'pass')) ||
    flag(/^forces the target to switch to a random ally$/, () => (what.force = true)) ||
    flag(/^sets a layer of spikes on the opposing side$/, () => (what.hazard = 'spikes')) ||
    flag(/^sets stealth rock on the target's side$/, () => (what.hazard = 'stealthrock')) ||
    flag(/^clears all substitutes\/hazards$/, () => (what.clears = 'both')) ||
    flag(/^swaps user's field effects with the opposing side$/, () => (what.clears = 'swap')) ||
    flag(/^prevents (the target|them) from switching( out)?$/, () => (what.block = 'target')) ||
    flag(/^prevents both user and target from switching out$/, () => (what.block = 'both')) ||
    flag(/^traps user$/, () => (what.block = 'self')) ||
    flag(/^prevents all pokemon from switching next turn$/, () => (what.block = 'all')) ||
    flag(/^if a foe is switching out, hits it at 2× power$/, () => (what.pursuit = true)) ||
    flag(/^power doubles if an ally fainted last turn$/, () => (what.retaliate = true)) ||
    flag(/^\+50 power for each time a party member fainted$/, () => (what.faintPower = 50)) ||
    flag(/^all healthy allies aid in damaging the target$/, () => (what.beatUp = true)) ||
    flag(/^next hurt pokemon is fully healed$/, () => (what.healWish = 'heal')) ||
    flag(/^next hurt pkmn is cured, max hp\/pp$/, () => (what.healWish = 'full')) ||
    flag(/^revives a fainted pokemon to 50% hp$/, () => (what.revive = true)) ||
    flag(/^cures the user's party of all status conditions$/, () => (what.cureTeam = true)) ||
    flag(/^all active pokemon will faint in 3 turns$/, () => (what.perish = true)) ||
    flag(/^puts the target to sleep after 1 turn$/, () => (what.yawn = true))
  );
}

/** 방어류의 "contact: ..." 문구가 적는 효과. 랭크는 "-1 atk" 처럼 줄여 적는다. */
const CONTACT_STATS: Record<string, StageKey> = { atk: 'atk', def: 'def', spe: 'spe' };

/**
 * 급소·풀죽음·방어에 관한 문구를 해석한다. 해석했으면 true.
 * (문구가 짧고 꼴이 여러 가지라, 랭크·상태이상 해석보다 먼저 본다.)
 */
function parseCombat(move: MoveDef, text: string): boolean {
  // ---- 위력 대신 HP 로 정해지는 피해 ----
  if (/^does damage equal to 1\/2 target's current hp$/.test(text)) {
    move.damageKind = 'halfTargetHp';
    return true;
  }
  if (/^lowers the target's hp to the user's hp$/.test(text)) {
    move.damageKind = 'endeavor';
    return true;
  }
  if (/^does damage equal to the user's hp$/.test(text)) {
    move.damageKind = 'userHp';
    return true;
  }
  if (/^random damage equal to 0\.5×-1\.5× user's level$/.test(text)) {
    move.damageKind = 'psywave';
    return true;
  }

  // ---- 남은 HP·스피드로 정해지는 위력 ----
  if (/^more power the less hp the user has left$/.test(text)) {
    move.powerKind = 'lowHp';
    return true;
  }
  if (/^more power the faster the user is than the target$/.test(text)) {
    move.powerKind = 'speedRatio';
    return true;
  }
  if (/^more power the slower the user than the target$/.test(text)) {
    move.powerKind = 'slowRatio';
    return true;
  }
  if (/^more power the more hp the target has left$/.test(text)) {
    move.powerKind = move.id === 'hardpress' ? 'targetHp100' : 'targetHp120';
    return true;
  }

  // ---- 맞은 피해를 돌려주는 기술 ----
  const counter = text.match(
    /^if hit by (physical|special|an) attack, returns (double|1\.5×) damage$/,
  );
  if (counter) {
    move.counter = {
      kind: counter[1] === 'an' ? 'any' : counter[1] === 'physical' ? 'physical' : 'special',
      multiplier: counter[2] === 'double' ? 2 : 1.5,
    };
    return true;
  }

  // ---- 자신의 상태이상 ----
  if (/^user cures its burn, poison, or paralysis$/.test(text)) {
    move.cureStatus = ['brn', 'psn', 'par'];
    return true;
  }
  const cureAndRaise = text.match(/^cures user's status, raises (.+?) by (\d)$/);
  if (cureAndRaise) {
    const stats = parseStatList(cureAndRaise[1]);
    if (stats) {
      move.cureStatus = 'all';
      for (const stat of stats) {
        move.stages.push({ target: 'self', stat, amount: parseInt(cureAndRaise[2], 10), chance: 1 });
      }
      return true;
    }
  }
  if (/^cures user's status$/.test(text)) {
    move.cureStatus = 'all';
    return true;
  }

  // ---- 랭크 변화를 다루는 변화기 ----
  if (/^copies the target's current stat stages$/.test(text)) {
    move.copyStages = true;
    return true;
  }
  if (/^inverts the target's stat stages$/.test(text)) {
    move.invertStages = true;
    return true;
  }
  if (/^resets all of the target's stat stages to 0$/.test(text)) {
    move.clearStages = true;
    return true;
  }

  // ---- HP 를 나누는 변화기 ----
  if (/^shares hp of user and target equally$/.test(text)) {
    move.painSplit = true;
    return true;
  }

  // 급소
  if (/^high (critical hit ratio|crit ratio|crit)$/.test(text)) {
    move.critStage = Math.max(move.critStage, 1);
    return true;
  }
  if (/^always results in a critical hit$/.test(text)) {
    move.critStage = 3;
    return true;
  }
  if (/^raises the user's critical hit ratio by (\d)$/.test(text)) {
    move.critBoost = parseInt(text.match(/by (\d)$/)![1], 10);
    return true;
  }
  if (/^until the end of the next turn, user's moves crit$/.test(text)) {
    move.sureCrit = true;
    return true;
  }

  // 풀죽음: "30% chance to make the target flinch", "10% chance to flinch", "100% flinch chance", "30% flinch"
  const flinch = text.match(
    /^(\d+)% (?:chance to (?:make the (?:target|foe\(s\)) flinch|flinch(?: target)?)|flinch(?: chance)?)$/,
  );
  if (flinch) {
    move.flinch = parseInt(flinch[1], 10) / 100;
    return true;
  }
  if (/^first turn out only$/.test(text)) {
    move.firstTurnOnly = true;
    return true;
  }

  // 방어류
  if (/^(prevents moves from affecting the user this turn|protects from moves)$/.test(text)) {
    move.guard = { ...move.guard, kind: 'all' };
    return true;
  }
  if (/^protects from damaging attacks$/.test(text)) {
    move.guard = { ...move.guard, kind: 'damage' };
    return true;
  }
  if (/^user survives attacks this turn with at least 1 hp$/.test(text)) {
    move.guard = { kind: 'endure' };
    return true;
  }
  const contact = text.match(/^contact: (.+)$/);
  if (contact && move.guard) {
    const body = contact[1];
    const stage = body.match(/^([+-]\d) (atk|def|spe)$/);
    if (stage) {
      move.guard.contactStage = { stat: CONTACT_STATS[stage[2]], amount: parseInt(stage[1], 10) };
      return true;
    }
    if (/^loses \d\/\d max hp$/.test(body)) {
      move.guard.contactDamage = parseFraction(body) ?? 0;
      return true;
    }
    if (body === 'poison' || body === 'burn') {
      move.guard.contactAilment = body === 'poison' ? 'psn' : 'brn';
      return true;
    }
  }

  // 방어를 뚫는 기술
  if (/^(breaks protection|breaks protect|breaks the target's protection for this turn)$/.test(text)) {
    move.pierce = 'break';
    return true;
  }
  if (/^nullifies detect, protect, and quick\/wide guard$/.test(text)) {
    move.pierce = 'break';
    return true;
  }
  if (/^bypasses protection without breaking it$/.test(text)) {
    move.pierce = 'bypass';
    return true;
  }
  return false;
}

/** 날씨·필드에 따라 달라지는 효과의 문구를 해석한다. 해석했으면 true. */
function parseEnv(move: MoveDef, text: string): boolean {
  const env = move.env;
  const sure = text.match(/^can't miss in (rain|snow)$/);
  if (sure || /^rain: can't miss$/.test(text)) {
    env.sureHitIn = sure && sure[1] === 'snow' ? 'snow' : 'rain';
    return true;
  }
  if (/^no charge in sunlight$/.test(text)) {
    env.noChargeIn = 'sun';
    return true;
  }
  if (/^rain: no charge$/.test(text)) {
    env.noChargeIn = 'rain';
    return true;
  }
  // 일렉트로빔: 모으는 동안 특수공격이 오른다.
  if (/^raises sp\. atk by 1, hits turn 2$/.test(text)) {
    move.chargeTurn = true;
    move.stages.push({ target: 'self', stat: 'spa', amount: 1, chance: 1 });
    return true;
  }
  if (/^2 in sun$/.test(text)) {
    env.boostIn = 'sun';
    return true;
  }
  if (/^heals the user by a weather-dependent amount$/.test(text)) {
    move.heal = 0.5;
    env.weatherHeal = true;
    return true;
  }
  if (/^2\/3 in sandstorm$/.test(text)) {
    env.healIn = 'sand';
    return true;
  }
  if (/^power doubles and type varies in each weather$/.test(text)) {
    env.weatherBall = true;
    return true;
  }
  if (/^user on terrain: power doubles, type varies$/.test(text)) {
    env.terrainPulse = true;
    return true;
  }
  if (/^2× power if target is grounded in electric terrain$/.test(text)) {
    env.terrainPower = { terrain: 'electric', mult: 2, who: 'target' };
    return true;
  }
  if (/^user on psychic terrain: 1\.5× power, hits foes$/.test(text)) {
    env.terrainPower = { terrain: 'psychic', mult: 1.5, who: 'user' };
    return true;
  }
  if (/^user on misty terrain: 1\.5× power$/.test(text)) {
    env.terrainPower = { terrain: 'misty', mult: 1.5, who: 'user' };
    return true;
  }
  if (/^during electric terrain: 1\.5× power$/.test(text)) {
    env.terrainPower = { terrain: 'electric', mult: 1.5, who: 'any' };
    return true;
  }
  // 우선도는 이 게임에 없다.
  if (/^user on grassy terrain: \+1 priority$/.test(text)) return true;
  if (/^during sun: 1\.5× damage instead of half$/.test(text)) {
    env.sunWater = true;
    return true;
  }
  if (/^(ends the effects of terrain|ends the terrain|ends user and target hazards\/terrain)$/.test(text)) {
    env.endsTerrain = true;
    // 안개제거는 양쪽의 설치기도 치운다.
    if (/hazards/.test(text)) move.switch.clears = 'both';
    return true;
  }
  if (/^fails if there is no terrain active$/.test(text)) {
    env.needsTerrain = true;
    return true;
  }
  return false;
}

/** 도구를 다루는 기술의 문구를 해석한다. 해석했으면 true. */
function parseItem(move: MoveDef, text: string): boolean {
  const item = move.item;
  const flag = (pattern: RegExp, set: () => void): boolean => {
    if (!pattern.test(text)) return false;
    set();
    return true;
  };
  return (
    flag(/^1\.5× damage if foe holds an item$/, () => (item.bonusIfItem = 1.5)) ||
    flag(/^removes item$/, () => (item.removes = true)) ||
    flag(/^removes adjacent pokemon's held items$/, () => (item.removes = true)) ||
    flag(/^destroys the foe\(s\) berry\/gem$/, () => (item.burnsBerry = true)) ||
    flag(/^if the user has no item, it steals the target's$/, () => (item.steals = true)) ||
    flag(/^user steals and eats the target's berry$/, () => (item.eatsBerry = true)) ||
    flag(/^user switches its held item with the target's$/, () => (item.swaps = true)) ||
    flag(/^flings the user's item at the target$/, () => (item.fling = true)) ||
    // 내던지기의 위력은 던지는 도구가 정한다 (items.ts 의 flingPower).
    (item.fling === true && /^power varies$/.test(text)) ||
    flag(/^power doubles if the user has no held item$/, () => (item.noItemBoost = 2)) ||
    flag(/^fails if the target has no held item$/, () => (item.needsTargetItem = true)) ||
    flag(/^cannot be selected until the user eats a berry$/, () => (item.needsAteBerry = true)) ||
    flag(/^for 5 turns, the target's item has no effect$/, () => (item.embargo = true)) ||
    flag(/^for 5 turns, all held items have no effect$/, () => (item.magicRoom = true)) ||
    flag(/^restores the item the user last used$/, () => (item.recycle = true)) ||
    flag(/^must hold berry to use$/, () => (item.stuffCheeks = true)) ||
    // (볼가득넣기의 방어 +2 는 열매를 먹었을 때만 오르므로 랭크 변화로 따로 적지 않는다.)
    (item.stuffCheeks === true && /^user eats berry, def \+2$/.test(text)) ||
    flag(/^all active pokemon consume held berries$/, () => (item.teatime = true))
  );
}

/** 한 번 걸리면 한동안 이어지는 효과(구속, 씨뿌리기, 지속 회복 등)의 문구를 해석한다. 해석했으면 true. */
function parseLingering(move: MoveDef, text: string): boolean {
  if (/^traps and damages the target for \d-\d turns$/.test(text)) {
    move.trap = 'damage';
    return true;
  }
  // 문어굳히기: 묶고 방어·특수방어를 내린다 ("spd" 는 특수방어다).
  if (/^traps target, lowers def and spd by 1 each turn$/.test(text)) {
    move.trap = 'hold';
    move.stages.push({ target: 'foe', stat: 'def', amount: -1, chance: 1 });
    move.stages.push({ target: 'foe', stat: 'spd', amount: -1, chance: 1 });
    return true;
  }
  if (/^1\/8 of target's hp is restored to user every turn$/.test(text)) {
    move.leech = true;
    return true;
  }
  if (/^deals 1\/8 max hp each turn$/.test(text)) {
    move.salt = true;
    return true;
  }
  // 소금절이의 "강철·물 타입에게는 1/4" 은 소금절이 처리에 들어 있다.
  if (/^1\/4 on steel, water$/.test(text)) return move.salt;
  if (/^(heals|user recovers) \d\/\d+ max hp per turn$/.test(text)) {
    move.regen = parseFraction(text) ?? 0;
    return true;
  }
  // 뿌리박기: 스스로 교체할 수 없게 되고, 강제 교체도 당하지 않는다.
  if (/^traps\/grounds user$/.test(text)) {
    move.switch.block = 'self';
    move.switch.ingrain = true;
    return true;
  }
  if (/^free user from hazards\/bind\/leech seed$/.test(text)) {
    move.frees = true;
    return true;
  }
  if (/^poisons foes, frees user from hazards\/bind\/leech$/.test(text)) {
    move.frees = true;
    move.ailments.push({ ailment: 'psn', chance: 1 });
    return true;
  }
  return false;
}

export function parseMove(id: string, data: MoveData): MoveDef {
  const move: MoveDef = {
    ...data,
    id,
    contact:
      data.contact ??
      (data.category === 'Status'
        ? 'status'
        : data.category === 'Physical'
          ? 'contact'
          : 'noncontact'),
    cats: data.cats ?? [],
    stages: [],
    ailments: [],
    heal: 0,
    recoil: 0,
    drain: 0,
    selfDamage: 0,
    hits: [1, 1],
    chargeTurn: false,
    recharge: false,
    hpScaledPower: false,
    fixedDamage: null,
    damageKind: null,
    powerKind: null,
    counter: null,
    cureStatus: null,
    copyStages: false,
    invertStages: false,
    clearStages: false,
    painSplit: false,
    ohko: false,
    ohkoImmuneType: null,
    lockOn: false,
    critStage: 0,
    flinch: 0,
    guard: null,
    pierce: null,
    firstTurnOnly: false,
    critBoost: 0,
    sureCrit: false,
    weightPower: null,
    weightLoss: false,
    rest: false,
    sleepTalk: false,
    substitute: false,
    taunt: false,
    encore: false,
    sideField: null,
    trickRoom: false,
    haze: false,
    trap: null,
    leech: false,
    salt: false,
    regen: 0,
    frees: false,
    env: {},
    item: {},
    switch: {},
    special: null,
    condition: null,
    repeat: null,
    eachHitMiss: false,
    powerPerHit: 0,
    leavesOneHp: false,
    crash: 0,
    defenseNotSpDef: false,
    usesUserDef: false,
    usesTargetAtk: false,
    superEffectiveWater: false,
    ignoreStages: false,
    ignoreAbility: false,
    powerPerBoost: 0,
    powerIfTargetStatus: 0,
    powerIfUserStatus: 0,
    powerIfTargetLow: 0,
    powerConsecutive: 0,
    powerPerHitDouble: false,
    powerIfTargetDamaged: 0,
    powerIfUserDamaged: 0,
    powerIfStatLowered: 0,
    powerIfLastFailed: 0,
    koBoost: null,
    selfTarget: false,
    usable: false,
    partial: false,
    doublesOnly: false,
    unparsed: [],
  };
  const isStatus = data.category === 'Status';
  let blocked = false;
  // 날씨·필드를 바꾸는 변화기는 설명 전체가 그 날씨·필드의 효과이므로, 따로 해석하지 않는다.
  const climate = WEATHER_MOVES[id] !== undefined || TERRAIN_MOVES[id] !== undefined;
  if (WEATHER_MOVES[id]) move.env.setWeather = WEATHER_MOVES[id];
  if (TERRAIN_MOVES[id]) move.env.setTerrain = TERRAIN_MOVES[id];
  if (HAZARD_MOVES[id]) move.switch.hazard = HAZARD_MOVES[id];
  if (WEIGHT_MOVES[id]) move.weightPower = WEIGHT_MOVES[id];
  if (id === 'autotomize') move.weightLoss = true;
  // 일격기·록온은 문구 대신 기술 ID 로 효과를 정한다 (원작의 확률·레벨·타입 규칙을 그대로 옮긴다).
  if (id in OHKO_MOVES) {
    move.ohko = true;
    move.ohkoImmuneType = OHKO_MOVES[id];
  }
  if (LOCK_ON_MOVES.has(id)) move.lockOn = true;
  // 설명 대신 기술 ID 로 정한 특수 효과. 설명 문구는 해석하지 않는다.
  const special = SPECIAL_MOVES[id];
  if (special) {
    move.special = special;
    // 위력을 친밀도·비축·프레젠트로 정하는 기술
    if (id === 'return') move.powerKind = 'friendship';
    else if (id === 'frustration') move.powerKind = 'antiFriendship';
    else if (id === 'spitup') move.powerKind = 'stockpile';
    else if (id === 'present') move.powerKind = 'present';
    // 잠든 상대에게만 (꿈먹기), 자신이 잠들어 있을 때만 (잠꼬대·코골기)
    if (id === 'dreameater') {
      move.condition = 'targetAsleep';
      move.drain = 0.5;
    } else if (id === 'snore') {
      move.condition = 'selfAsleep';
      move.flinch = 0.3;
    } else if (id === 'suckerpunch' || id === 'thunderclap') {
      // 상대가 기술을 쓰고 있을 때만 성공한다.
      move.condition = 'targetAttacking';
    } else if (id === 'upperhand') {
      // 상대가 우선도 기술을 쓰고 있을 때만 성공하고, 반드시 풀죽인다.
      move.condition = 'targetPriority';
      move.flinch = 1;
    } else if (id === 'lastresort') {
      // 배운 기술을 전부 한 번씩 쓴 뒤에만 쓸 수 있다.
      move.condition = 'allMovesUsed';
    } else if (id === 'shelltrap') {
      // 물리 공격을 맞은 뒤에만 성공하고, 그때 위력이 두 배다.
      move.condition = 'tookPhysicalDamage';
      move.powerIfUserDamaged = 2;
    }
  }
  // 지오컨트롤: 한 턴 모은 뒤 능력치를 올린다.
  // 랭크 변화는 특수 효과 안에서 올리지 않고 일반 랭크 변화로 둔다. 그래야 AI 가 점수를 매겨 쓴다 (2026-11-02 버그 제보).
  if (id === 'geomancy') {
    move.chargeTurn = true;
    move.stages = (['spa', 'spd', 'spe'] as const).map((stat) => ({ target: 'self' as const, stat, amount: 2, chance: 1 }));
  }
  // 되풀이 기술 (역린·난동부리기·꽃잎댄스·소란피기)
  if (REPEAT_MOVES[id]) move.repeat = { ...REPEAT_MOVES[id] };
  // 연속 타격마다 위력이 오르는 기술 (트리플악셀·트리플킥)
  if (HIT_POWER[id]) move.powerPerHit = HIT_POWER[id];
  // 원작의 '최소 1 HP 남김' 기술
  if (id === 'falseswipe' || id === 'holdback') move.leavesOneHp = true;
  // 방어 대신 특수방어로 계산하는 특수 기술
  if (id === 'psyshock' || id === 'psystrike' || id === 'secretsword') move.defenseNotSpDef = true;
  // 공격 능력치 대신 다른 능력치로 계산하는 기술
  if (id === 'bodypress') move.usesUserDef = true;
  if (id === 'foulplay') move.usesTargetAtk = true;
  if (id === 'freezedry') move.superEffectiveWater = true;
  // 상대의 랭크·특성을 무시하는 기술
  if (id === 'sacredsword' || id === 'darkestlariat') move.ignoreStages = true;
  if (['meteormash', 'shadowray', 'photongeyser', 'sunsteelstrike', 'moongeistbeam'].includes(id)) move.ignoreAbility = true;
  // 랭크가 오른 만큼 위력이 오르는 기술 (+20)
  if (id === 'poweruppunch' || id === 'poweruppunch') move.powerPerBoost = 20;
  if (id === 'storedpower' || id === 'powertrip') move.powerPerBoost = 20;
  // 상태이상·HP 에 따라 위력이 달라지는 기술
  // (베놈쇼크·독침천본은 독일 때만 — hit.ts 가 기술 ID 로 따로 본다)
  if (id === 'hex' || id === 'infernalparade') move.powerIfTargetStatus = 2;
  if (id === 'assurance') move.powerIfTargetDamaged = 2;
  if (id === 'facade') move.powerIfUserStatus = 2;
  if (id === 'brine') move.powerIfTargetLow = 2;
  if (id === 'avalanche' || id === 'revenge') move.powerIfUserDamaged = 2;
  if (id === 'payback') move.powerIfUserDamaged = 2;
  if (id === 'lashout') move.powerIfStatLowered = 2;
  if (id === 'stompingtantrum' || id === 'temperflare') move.powerIfLastFailed = 2;
  // 같은 기술을 되풀이할수록 세지는 기술 (에코보이스)
  if (id === 'echoedvoice' || id === 'furycutter') move.powerConsecutive = 2;
  // 구르기·아이스볼: 5턴 동안 되풀이하고, 타격마다 위력이 배로 늘어난다.
  if (id === 'rollout' || id === 'iceball') {
    move.repeat = { min: 5, max: 5, confuse: false, paced: true };
    move.powerConsecutive = 2;
  }
  // 마지막일침: 이 기술로 쓰러뜨리면 공격 +3
  if (id === 'lastrespects' || id === 'fellstinger') move.koBoost = { stat: 'atk', amount: 3 };
  // 빗나가면 자신이 최대 HP 의 절반을 잃는다
  if (['highjumpkick', 'jumpkick', 'axekick', 'supercellslam'].includes(id)) move.crash = 0.5;
  // 찍찍베기·인구폭발: 각 타격이 따로 명중 판정을 굴리고, 하나라도 빗나가면 끝난다.
  if (id === 'populationbomb' || id === 'tripleaxel' || id === 'triplekick') move.eachHitMiss = true;
  // 설명이 짧고 효과가 하나뿐인 변화기는 문구 대신 기술 ID 로 정한다 (원작 효과를 그대로 옮겼다).
  // 이 기술들은 아래 문구 해석을 건너뛴다 (문구가 곧 아래 효과라서 겹쳐 해석할 것이 없다).
  if (id === 'rest') move.rest = true;
  else if (id === 'sleeptalk') move.sleepTalk = true;
  else if (id === 'substitute') move.substitute = true;
  else if (id === 'taunt') move.taunt = true;
  else if (id === 'encore') move.encore = true;
  else if (id === 'tailwind') move.sideField = 'tailwind';
  else if (id === 'reflect') move.sideField = 'reflect';
  else if (id === 'lightscreen') move.sideField = 'lightscreen';
  else if (id === 'safeguard') move.sideField = 'safeguard';
  else if (id === 'trickroom') move.trickRoom = true;
  else if (id === 'haze') move.haze = true;
  const specialStatus = Boolean(
    move.special ||
      move.rest ||
      move.sleepTalk ||
      move.substitute ||
      move.taunt ||
      move.encore ||
      move.sideField ||
      move.trickRoom ||
      move.haze ||
      move.lockOn,
  );
  const defaultOwner: 'self' | 'foe' = isStatus && SELF_TARGETS.has(data.target) ? 'self' : 'foe';

  // 문장 단위로 나눈다. "Sp. Atk" 의 마침표에서는 끊지 않는다.
  const clauses = data.desc
    .split(/(?<!\bSp)\.\s+|;\s*/)
    .map((clause) => clause.trim().replace(/\.$/, ''))
    .filter(Boolean);

  for (const clause of clauses) {
    // "Hoopa-U: …", "Darkrai: …" 처럼 그 포켓몬만 배우는 기술의 머리말은 떼고 읽는다 (2026-11-02)
    const text = clause.toLowerCase().replace(/^(hoopa-u|darkrai): /, '').replace(/^\((.*)\)$/, '$1');
    if (IGNORABLE.some((pattern) => pattern.test(text))) continue;
    // 효과를 기술 ID 로 정한 변화기는 문구를 해석하지 않는다.
    if (specialStatus) continue;
    // (썰렁개그는 눈을 내리게 한 뒤 교체해 나간다. 그 "교체한다" 만은 아래에서 해석한다.)
    if (climate && !/^user switches out$/.test(text)) continue;
    // 변화기 설치기는 설명 전체가 설치기의 효과다.
    if (HAZARD_MOVES[id]) continue;
    // 일격기는 설명 전체가 "맞으면 기절" 이라 따로 해석하지 않는다.
    if (move.ohko) continue;
    // 몸무게로 위력이 정해지는 기술은 설명 전체가 그 위력표다.
    if (move.weightPower) continue;
    // 바디퍼지: "100kg 줄어든다"는 위력표와 같은 무게 효과라 능력치 변화만 해석하고 건너뛴다.
    if (move.weightLoss && /^user loses .*kg$/.test(text)) continue;
    if (parseEnv(move, text) || parseItem(move, text) || parseSwitch(move, text)) continue;

    // 맞기 전에 쓰는 데 성공해야 하는 기술(힘껏펀치)은 선딜이 긴 기술로 옮긴다.
    if (/^fails if the user takes damage before it hits$/.test(text)) {
      move.chargeTurn = true;
      continue;
    }
    if (/^less power as user's hp decreases$/.test(text)) {
      move.hpScaledPower = true;
      continue;
    }
    if (BLOCKING.some((pattern) => pattern.test(text))) {
      blocked = true;
      move.unparsed.push(clause);
      continue;
    }
    if (parseCombat(move, text) || parseLingering(move, text)) continue;

    // 조건이 붙은 효과("if ...", "when ...")는 해석하지 않는다.
    const conditional = /\b(if|when|unless|while)\b/.test(text);

    let chance = 1;
    let body = text;
    // "30% chance to …" 외에 "30% to …", "100% +1 spe" 처럼 줄여 쓴 꼴도 받는다 (2026-11-02)
    const chanceMatch = text.match(/^(\d+)% (?:chance )?(?:to )?(.*)$/);
    if (chanceMatch) {
      chance = parseInt(chanceMatch[1], 10) / 100;
      body = chanceMatch[2];
    }

    if (!conditional) {
      // 랭크 변화: "raises the user's attack and sp. atk by 1", "lower the target's speed by 1"
      const stage = body.match(
        /^(raises?|lowers?) (?:the )?(user's|user|target's|foe\(s\)|foes'|its)? ?(.+?) by (\d)(?: \(not acc\/eva\))?$/,
      );
      if (stage) {
        const stats = parseStatList(stage[3]);
        if (stats) {
          const sign = stage[1].startsWith('raise') ? 1 : -1;
          const owner = !stage[2]
            ? defaultOwner
            : stage[2] === "user's" || stage[2] === 'user' || stage[2] === 'its'
              ? 'self'
              : 'foe';
          for (const stat of stats) {
            move.stages.push({ target: owner, stat, amount: sign * parseInt(stage[4], 10), chance });
          }
          continue;
        }
      }

      // 상태이상: "paralyze the target", "burns the target", "causes the target to fall asleep"
      if (
        /^(paralyzes?|burns?|poisons?|badly poisons?|freezes?|confuses?)( (the )?(target|foe\(s\)|foes|adjacent pokemon))?$/.test(
          body,
        ) ||
        /^(causes|puts) the (target|foe\(s\)) to (fall asleep|sleep)$/.test(body)
      ) {
        const ailment = findAilment(body);
        if (ailment) {
          move.ailments.push({ ailment, chance });
          continue;
        }
      }

      // 줄임 표기의 상태이상: "30% paralyze", "20% psn", "30% confusion", "sleep foe(s)" (2026-11-02)
      const short = body.match(/^(paralyze|paralysis|par|burn|brn|psn|poison|confusion|confuse|frz|freeze|sleep|slp)(?: (?:the )?(?:target|foe\(s\)))?(?: chance)?$/);
      if (short) {
        const word = short[1];
        const ailment: Ailment = /^par/.test(word) ? 'par' : /^(burn|brn)$/.test(word) ? 'brn' : /^(psn|poison)$/.test(word) ? 'psn' : /^conf/.test(word) ? 'confusion' : /^(frz|freeze)$/.test(word) ? 'frz' : 'slp';
        move.ailments.push({ ailment, chance });
        continue;
      }
      if (/^causes the target to become confused$/.test(body)) {
        move.ailments.push({ ailment: 'confusion', chance });
        continue;
      }

      // 랭크 변화 + 상태이상: "raises the target's attack by 2 and confuses it"
      const stageAndAilment = body.match(
        /^(raises|lowers) the target's (.+?) by (\d) and (confuses|poisons|burns|paralyzes) it$/,
      );
      if (stageAndAilment) {
        const stats = parseStatList(stageAndAilment[2]);
        const ailment = findAilment(stageAndAilment[4]);
        if (stats && ailment) {
          const sign = stageAndAilment[1] === 'raises' ? 1 : -1;
          for (const stat of stats) {
            move.stages.push({ target: 'foe', stat, amount: sign * parseInt(stageAndAilment[3], 10), chance });
          }
          move.ailments.push({ ailment, chance });
          continue;
        }
      }

      // 줄임 표기: "user +1 atk, spe", "+1 spd", "-1 evasion", "else -1 spe, +1 atk, +1 def"
      const compact = body.match(/^(?:user:? |else )?([+-]\d [a-z. ]+(?:, (?:[+-]\d )?[a-z. ]+)*)$/);
      if (compact) {
        const changes: StageChange[] = [];
        let amount = 0;
        let valid = true;
        for (const part of compact[1].split(/,\s*/)) {
          const signed = part.match(/^([+-]\d) (.+)$/);
          if (signed) amount = parseInt(signed[1], 10);
          const stat = STAT_WORDS[(signed ? signed[2] : part).trim()];
          if (!stat || amount === 0) {
            valid = false;
            break;
          }
          // 회피를 내리는 것만 상대에게 거는 효과다.
          const owner = stat === 'evasion' && amount < 0 ? 'foe' : 'self';
          changes.push({ target: owner, stat, amount, chance });
        }
        if (valid && changes.length > 0) {
          move.stages.push(...changes);
          continue;
        }
      }

      if (/^raises the user's and ally's (.+) by (\d)$/.test(body)) {
        const both = body.match(/^raises the user's and ally's (.+) by (\d)$/)!;
        const stats = parseStatList(both[1]);
        if (stats) {
          for (const stat of stats) {
            move.stages.push({ target: 'self', stat, amount: parseInt(both[2], 10), chance });
          }
          continue;
        }
      }
      if (/^maximizes attack$/.test(body)) {
        move.stages.push({ target: 'self', stat: 'atk', amount: 6, chance });
        continue;
      }

      // 회복: "heals the user by 50% of its max hp", "heals 50% hp", 날씨에 따라 달라지는 회복은 절반으로 본다.
      if (/^heals the user by a weather-dependent amount$/.test(body)) {
        move.heal = 0.5;
        continue;
      }
      if (
        /^heals the user (and its allies )?by .* max hp$/.test(body) ||
        /^user (restores|recovers) .* max hp$/.test(body) ||
        /^heals \d+% hp$/.test(body)
      ) {
        const fraction = parseFraction(body);
        if (fraction !== null) {
          move.heal = fraction;
          continue;
        }
      }

      // 흡수: "user recovers 50% of the damage dealt"
      if (/^user recovers .* of the damage dealt$/.test(body)) {
        const fraction = parseFraction(body);
        if (fraction !== null) {
          move.drain = fraction;
          continue;
        }
      }

      // 반동: "has 33% recoil", "has 1/4 recoil"
      if (/^has .* recoil$/.test(body)) {
        const fraction = parseFraction(body);
        if (fraction !== null) {
          move.recoil = fraction;
          continue;
        }
      }

      // 연속 공격: "hits 2-5 times in one turn", "hits 10 times", "hits twice"
      const multi = body.match(/^hits (\d+)(?:-(\d+))? times/);
      if (multi) {
        const min = parseInt(multi[1], 10);
        move.hits = [min, multi[2] ? parseInt(multi[2], 10) : min];
        continue;
      }
      if (/^hits twice/.test(body)) {
        move.hits = [2, 2];
        continue;
      }
      // 찍찍베기류: 타격마다 명중 판정을 따로 굴리고, 하나라도 빗나가면 기술이 끝난다.
      if (/^always leaves the target with at least 1 hp$/.test(body)) {
        move.leavesOneHp = true;
        continue;
      }
      if (/^each hit can miss/.test(body)) {
        move.eachHitMiss = true;
        continue;
      }

      if (
        /^(charges|digs|flies|dives|bounces|disappears|springs)\b.*turn/.test(body) ||
        /^charges/.test(body) ||
        /^(hits|strikes) turn 2$/.test(body) ||
        /^hits two turns after being used$/.test(body)
      ) {
        move.chargeTurn = true;
        continue;
      }
      if (/^(the )?user faints$/.test(body)) {
        move.selfDamage = 1;
        continue;
      }
      if (/^user loses (\d+%|\d\/\d)( of its)? max hp$/.test(body)) {
        move.selfDamage = parseFraction(body) ?? 0;
        continue;
      }
      if (/^user cannot move next turn$/.test(body)) {
        move.recharge = true;
        continue;
      }

      if (/^does damage equal to the user's level$/.test(body)) {
        move.fixedDamage = 'level';
        continue;
      }
      const fixed = body.match(/^(?:always )?(?:does|deals) (\d+) hp of damage$/);
      if (fixed) {
        move.fixedDamage = parseInt(fixed[1], 10);
        continue;
      }
    }

    move.unparsed.push(clause);
  }

  const hasEffect = move.stages.length > 0 || move.ailments.length > 0 || move.heal > 0;
  // 방어류, 급소율을 올리는 변화기, 지속 회복은 랭크·상태이상 없이도 효과가 있다.
  const { item } = move;
  // 도구를 다루는 변화기: 자신에게 쓰는 것과 상대에게 거는 것
  const itemSelf = Boolean(item.magicRoom || item.recycle || item.stuffCheeks || item.teatime);
  const itemFoe = Boolean(item.swaps || item.embargo || item.removes);
  // 교체와 얽힌 변화기: 제자리에서 쓰는 것(설치기, 빠지기, 팀 돌보기 등)과 상대에게 거는 것
  const sw = move.switch;
  const switchSelf = Boolean(
    sw.hazard || sw.self || sw.clears || sw.healWish || sw.revive || sw.cureTeam || sw.perish ||
      sw.block === 'self' || sw.block === 'all',
  );
  const switchFoe = Boolean(sw.force || sw.yawn || sw.block === 'target' || sw.block === 'both');
  const ownBuff =
    move.guard !== null ||
    move.critBoost > 0 ||
    move.sureCrit ||
    move.regen > 0 ||
    move.cureStatus !== null ||
    climate ||
    itemSelf ||
    switchSelf ||
    // 설명 대신 기술 ID 로 효과를 정한 변화기
    move.rest ||
    move.sleepTalk ||
    move.substitute ||
    move.taunt ||
    move.encore ||
    move.sideField !== null ||
    move.trickRoom ||
    move.haze ||
    move.lockOn ||
    // 설명 대신 기술 ID 로 효과를 정한 기술
    move.special !== null;
  if (isStatus) {
    move.usable =
      hasEffect ||
      ownBuff ||
      move.leech ||
      move.trap !== null ||
      itemFoe ||
      switchFoe ||
      move.copyStages ||
      move.invertStages ||
      move.painSplit;
    // 자신에게만 영향을 주는 변화기는 제자리에서 쓴다.
    // (자기암시·뒤집어엎기·아픔나누기는 상대에게 거는 기술이라 제자리에서 쓰지 않는다.)
    move.selfTarget =
      move.ailments.length === 0 &&
      !switchFoe &&
      !move.copyStages &&
      !move.invertStages &&
      !move.painSplit &&
      (move.heal > 0 || move.stages.length > 0 || ownBuff) &&
      move.stages.every((stage) => stage.target === 'self');
    // 잠자기·대타출동·장막·트릭룸·흑안개는 제자리에서, 도발·앙코르는 상대에게 건다.
    if (
      move.rest ||
      move.sleepTalk ||
      move.substitute ||
      move.sideField !== null ||
      move.trickRoom ||
      move.haze
    ) {
      move.selfTarget = true;
    }
    if (move.taunt || move.encore) move.selfTarget = false;
    // 록온·마음의눈은 상대를 조준하는 기술이라, 효과는 자신에게 남아도 상대에게 건다.
    if (move.lockOn) move.selfTarget = false;
    // 특수 효과 기술은 상대에게 거는 것만 따로 표시한다 (나머지는 자신에게 쓴다).
    if (move.special) move.selfTarget = !SPECIAL_FOE_TARGET.has(move.special);
  } else {
    // 내던지기는 위력이 던지는 도구에 따라 정해진다.
    // 내던지기는 위력이 던지는 도구에, 집단구타는 팀원의 공격에, 무게 기술은 몸무게에 따라 정해진다.
    move.usable =
      data.power > 0 ||
      move.ohko ||
      move.fixedDamage !== null ||
      move.damageKind !== null ||
      move.powerKind !== null ||
      move.counter !== null ||
      move.weightPower !== null ||
      move.special !== null ||
      Boolean(item.fling) ||
      Boolean(sw.beatUp);
  }
  if (blocked) move.usable = false;
  if (id === 'secretpower') move.ailments = [];
  // 자연의은혜: 타입과 위력을 지닌 나무열매로 정한다 (hit.ts 의 NATURAL_GIFT)
  if (id === 'naturalgift') {
    move.usable = true;
    move.unparsed = [];
  }
  // 파워시프트: 자신의 공격과 방어를 맞바꾼다 (특수 효과로 처리, 2026-11-02)
  if (id === 'powershift') {
    move.special = 'powershift';
    move.selfTarget = true;
    move.unparsed = [];
  }
  // 특수 효과 기술은 설명을 해석하지 않아도 동작이 정해져 있다 (미구현 딱지를 붙이지 않는다).
  if (move.special) move.usable = true;
  // 휘적휘적포: 설명 문구가 한 줄에 몰려 있어 파서가 놓친 흡수·화상을 여기서 채운다.
  if (id === 'matchagotcha') {
    move.drain = Math.max(move.drain, 0.5);
    if (!move.ailments.some(({ ailment }) => ailment === 'brn')) {
      move.ailments.push({ ailment: 'brn', chance: 0.2 });
    }
  }
  // 2026-10-18 에 실제 동작을 넣은 기술은 남은 문구를 '부가효과 일부 미구현'에서 지운다.
  if (HANDLED_MOVES.has(id)) move.unparsed = [];
  if (id === 'ragingbull') move.unparsed = move.unparsed.filter((text) => text !== 'Destroys screens');
  move.partial = move.usable && move.unparsed.length > 0;
  move.doublesOnly = DOUBLES_ONLY_MOVES.has(id);
  // 돈 시스템이 없어 효과를 낼 수 없는 기술은 선택 화면에서 막는다.
  if (UNIMPLEMENTED_MOVES.has(id)) {
    move.usable = false;
    move.partial = false;
    move.unparsed = [];
  }
  return move;
}
