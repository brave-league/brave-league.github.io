// 특성 설명. 데이터의 한글 설명은 원작의 것이라 "등장했을 때", "매 턴", "조금 회복", "~할 때가 있다" 처럼
// 이 게임의 동작·수치와 다르거나 수치가 없다. 그래서 선택 화면에는 여기서 실제 동작과 수치로 적은 설명을 보여 준다.
// 수치는 STATS 에서 읽어 오므로, 값을 고치면 설명도 따라 바뀐다. (효과 자체는 abilities.ts 에 있다.)
//
// 원작 개념을 옮긴 방식:
// - 등장했을 때 → 필드에 나올 때마다 (배틀이 시작될 때, 교체해 들어올 때, 쓰러진 포켓몬 대신 나올 때)
// - 매 턴 → STATS.turnTicks 마다
// - 우선도 +1 → 그 기술의 발동 시간이 절반
// - 랭크 변화 → STATS.stageTicks 뒤에 풀리고, 교체해 나가도 풀린다
// - 양쪽이 함께 나오면 → 스피드가 빠른 쪽 특성이 먼저 발동한다 (느린 쪽이 날씨·필드를 가져간다)
import { TERRAIN_INFO, WEATHER_INFO, type Terrain, type Weather } from './climate';
import { DATA } from './data';
import { duringText, intervalText, isPermanentSpan, PERMANENT_TEXT, spanText } from './durationText';
import { STATS } from './stats';

/** 0.0208 → "1/48" */
const frac = (value: number): string => `1/${Math.round(1 / value)}`;
const secs = (ticks: number): string => `${Math.round((ticks / 60) * 10) / 10}초`;
const typeKo = (type: string): string => `${DATA.types[type]?.ko ?? type}타입`;
const times = (value: number): string => `${Math.round(value * 100) / 100}배`;
/** "2.5초" — 뒤에 "마다"가 붙는 값. 턴 간격이 영구면 "1년". */
const TURN = (): string => intervalText(STATS.turnTicks);
/** 랭크 변화가 풀리는 시간을 덧붙이는 말 */
const stageNote = (): string =>
  isPermanentSpan(STATS.stageTicks)
    ? `(${PERMANENT_TEXT} 풀리지 않는다. 교체해 나가면 풀린다)`
    : `(${secs(STATS.stageTicks)} 뒤 풀린다)`;
const ENTRY = '필드에 나올 때마다';

// ---- 같은 꼴의 문장 ----

const pinch = (type: string) => (): string =>
  `HP 가 1/3 이하일 때 자신의 ${typeKo(type)} 기술의 위력이 1.5배가 된다.`;
const typeBoost = (type: string, mult: number) => (): string =>
  `자신의 ${typeKo(type)} 기술의 위력이 ${times(mult)}가 된다.`;
const skin = (type: string) => (): string =>
  `자신의 노말타입 기술이 ${typeKo(type)}이 되고 위력이 1.2배가 된다.`;
const filter = (): string => '효과가 굉장한 기술로 받는 피해가 3/4 이 된다.';
const fullHpGuard = (): string => 'HP 가 가득일 때 맞는 한 방의 피해가 절반이 된다.';
const absorbHeal = (type: string) => (): string =>
  `${typeKo(type)} 기술을 받지 않고, 대신 최대 HP 의 1/4 을 회복한다.`;
const absorbStage = (type: string, stat: string, amount: number) => (): string =>
  `${typeKo(type)} 기술을 받지 않고, 대신 ${stat} ${amount}랭크 오른다 ${stageNote()}.`;
const contactAilment = (ailment: string) => (): string =>
  `접촉해 온 상대를 30% 확률로 ${ailment} 상태로 만든다.`;
const contactDamage = (damage: () => number) => (): string =>
  `접촉해 온 상대가 최대 HP 의 ${frac(damage())} 을 잃는다.`;
const contactSlow = (): string => `접촉해 온 상대의 스피드가 1랭크 내려간다 ${stageNote()}.`;
const immune = (what: string) => (): string => `${what} 상태가 되지 않는다.`;
const noDrop = (what: string) => (): string => `상대 때문에 ${what} 내려가지 않는다 (스스로 내리는 것은 막지 못한다).`;
const weatherSpeed = (weather: Weather) => (): string =>
  `날씨가 ${WEATHER_INFO[weather].ko}일 때 스피드가 2배가 된다.`;
const startWeather = (weather: Weather) => (): string =>
  `${ENTRY} 날씨를 ${WEATHER_INFO[weather].ko}${weather === 'rain' ? '로' : '으로'} 바꾼다 (${duringText(STATS.weatherTicks)} 이어진다).`;
const startTerrain = (terrain: Terrain) => (): string =>
  `${ENTRY} ${TERRAIN_INFO[terrain].ko}를 깐다 (${duringText(STATS.terrainTicks)} 이어진다).`;
const koStage = (stat: string) => (): string =>
  `자신의 공격기로 상대를 쓰러뜨릴 때마다 ${stat} 1랭크 오른다 ${stageNote()}.`;
const exitAtHalf = (): string =>
  `공격기에 맞아 HP 가 절반 아래로 내려가면 벤치의 포켓몬과 교체한다 (교체 쿨타임·봉쇄와 상관없다. 나온 포켓몬은 ${secs(STATS.switchStun)} 경직). 벤치가 비어 있으면 발동하지 않는다.`;
const moldBreaker = (): string =>
  '자신의 기술이 상대의 특성을 무시한다 (부유인 상대에게 땅 기술이 맞고, 옹골참을 무시하는 식).';
const boostHighest = (when: string) => (): string =>
  `${when} 가장 높은 능력치가 1.3배 (스피드면 1.5배) 가 된다. 부스트에너지를 쓰면 조건과 상관없이 배틀이 끝날 때까지 이어진다.`;
const startStage = (stat: string) => (): string =>
  `배틀에서 처음 필드에 나올 때 한 번, ${stat} 1랭크 오른다 ${stageNote()}. 다시 나와도 또 오르지 않는다.`;
const hitStage = (when: string, effect: string) => (): string => `${when} ${effect} ${stageNote()}.`;
const halfWindup = (what: string) => (): string =>
  `${what} 발동 시간이 절반이 된다 (원작의 "먼저 쓸 수 있다"를 옮긴 것).`;
const trapper = (who: string) => (): string =>
  `자신이 필드에 있는 동안 ${who} 스스로 교체하지 못한다. 고스트타입과 아름다운허물을 지닌 상대는 묶이지 않고, 유턴 같은 기술이나 강제 교체로 나가는 것도 막지 못한다.`;

/** 구현한 특성의 설명 */
export const ABILITY_TEXT: Record<string, () => string> = {
  // 위기 때 타입 강화
  blaze: pinch('Fire'),
  overgrow: pinch('Grass'),
  torrent: pinch('Water'),
  swarm: pinch('Bug'),

  // 능력치
  hugepower: () => '공격이 2배가 된다.',
  purepower: () => '공격이 2배가 된다.',
  furcoat: () => '방어가 2배가 된다.',
  hustle: () => '공격이 1.5배가 되지만, 물리 기술의 명중률이 0.8배가 된다.',
  guts: () => '상태이상일 때 공격이 1.5배가 되고, 화상이어도 물리 기술의 피해가 절반이 되지 않는다.',
  quickfeet: () => '상태이상일 때 스피드가 1.5배가 되고, 마비여도 스피드가 절반이 되지 않는다.',
  marvelscale: () => '상태이상일 때 방어가 1.5배가 된다.',
  defeatist: () => 'HP 가 절반 이하가 되면 공격과 특공이 절반이 된다.',
  flareboost: () => '화상 상태일 때 자신의 특수 기술의 위력이 1.5배가 된다.',
  toxicboost: () => '독·맹독 상태일 때 자신의 물리 기술의 위력이 1.5배가 된다.',
  slowstart: () => `필드에 나온 뒤 ${duringText(STATS.turnTicks * 5)} 공격과 스피드가 절반이 된다 (나올 때마다 다시 센다).`,
  gorillatactics: () =>
    `공격이 1.5배가 되지만 처음 쓴 기술만 계속 쓴다. 대신 그 기술의 쿨타임이 ${times(STATS.lockCooldownScale)}가 되고, 그 기술의 PP 가 떨어지면 교체해 나갈 때까지 발버둥만 쓴다. 교체해 나가면 고정이 풀린다.`,

  // 주는 피해
  adaptability: () => '자신과 같은 타입 기술의 보정이 1.5배에서 2배가 된다.',
  technician: () => '위력 60 이하인 기술의 위력이 1.5배가 된다.',
  tintedlens: () => '효과가 별로인 기술의 피해가 2배가 된다.',
  toughclaws: () => '접촉하는 기술의 위력이 1.3배가 된다.',
  sheerforce: () =>
    '부가효과(상대의 상태이상·랭크 하락·풀죽음, 자신의 랭크 상승)가 있는 공격기의 위력이 1.3배가 되는 대신 그 부가효과가 사라진다.',
  reckless: () => '반동 피해가 있는 기술의 위력이 1.2배가 된다 (발버둥에는 붙지 않는다).',
  dragonsmaw: typeBoost('Dragon', 1.5),
  steelworker: typeBoost('Steel', 1.5),
  steelyspirit: typeBoost('Steel', 1.5),
  transistor: typeBoost('Electric', 1.3),
  waterbubble: () =>
    `자신의 ${typeKo('Water')} 기술의 위력이 2배가 되고, 받는 ${typeKo('Fire')} 기술의 피해가 절반이 되며, 화상 상태가 되지 않는다.`,
  normalize: () => '자신의 모든 기술이 노말타입이 되고 위력이 1.2배가 된다.',
  galvanize: skin('Electric'),
  pixilate: skin('Fairy'),
  refrigerate: skin('Ice'),
  darkaura: () => `필드에 있는 동안 누가 쓰든 ${typeKo('Dark')} 기술의 위력이 1.33배가 된다.`,
  fairyaura: () => `필드에 있는 동안 누가 쓰든 ${typeKo('Fairy')} 기술의 위력이 1.33배가 된다.`,
  aurabreak: () => '다크오라·페어리오라의 효과를 뒤집어, 그 타입 기술의 위력을 0.75배로 만든다.',
  scrappy: () => '노말·격투타입 기술이 고스트타입에게도 맞는다. 위협을 받지 않는다.',
  beadsofruin: () => '필드에 있는 동안, 같은 특성이 없는 상대의 특방이 0.75배가 된다.',
  swordofruin: () => '필드에 있는 동안, 같은 특성이 없는 상대의 방어가 0.75배가 된다.',
  tabletsofruin: () => '필드에 있는 동안, 같은 특성이 없는 상대가 자신을 때릴 때 그 상대의 공격이 0.75배가 된다.',
  vesselofruin: () => '필드에 있는 동안, 같은 특성이 없는 상대가 자신을 때릴 때 그 상대의 특공이 0.75배가 된다.',
  rockypayload: typeBoost('Rock', 1.5),
  rivalry: () => '성별이 같은 상대에게 쓰는 기술의 위력이 1.25배, 성별이 다른 상대에게는 0.75배가 된다 (성별이 없으면 그대로).',
  analytic: () =>
    `상대가 ${secs(STATS.moveTurnTicks)} 안에 이미 기술을 썼으면 (자신이 나중에 움직였으면) 기술의 위력이 1.3배가 된다.`,
  infiltrator: () => '상대의 리플렉터·빛의장막을 무시하고, 대타출동을 뚫고 공격하거나 변화기를 건다.',

  // 받는 피해
  filter,
  solidrock: filter,
  prismarmor: filter,
  multiscale: fullHpGuard,
  shadowshield: fullHpGuard,
  thickfat: () => `받는 ${typeKo('Fire')}·${typeKo('Ice')} 기술의 피해가 절반이 된다.`,
  heatproof: () => `받는 ${typeKo('Fire')} 기술의 피해와 화상의 지속 피해가 절반이 된다.`,
  dryskin: () =>
    `${typeKo('Water')} 기술을 받지 않고 대신 최대 HP 의 1/4 을 회복한다. 받는 ${typeKo('Fire')} 기술의 피해는 1.25배가 된다. 비가 오면 ${TURN()}마다 최대 HP 의 1/8 을 회복하고, 쾌청이면 ${TURN()}마다 1/8 을 잃는다.`,
  purifyingsalt: () => `상태이상에 걸리지 않고, 받는 ${typeKo('Ghost')} 기술의 피해가 절반이 된다.`,
  fluffy: () => `접촉하는 기술로 받는 피해가 절반이 되지만, 받는 ${typeKo('Fire')} 기술의 피해가 2배가 된다.`,
  icescales: () => '특수 기술로 받는 피해가 절반이 된다.',
  wonderguard: () => '효과가 굉장한 기술만 맞는다 (지속 피해와 발버둥은 막지 못한다).',
  sturdy: () =>
    '쓰러질 피해를 받으면 HP 와 상관없이 HP 1 로 버틴다. 배틀에 한 번뿐이다 (교체해도 되살아나지 않는다).',
  disguise: () => '처음 맞는 공격기 한 방을 막고, 대신 최대 HP 의 1/8 을 잃는다. 배틀에 한 번뿐이다 (교체해도 되살아나지 않는다).',
  iceface: () => '처음 맞는 물리 기술 한 방을 막고 나이스페이스(방어·특방↓ 스피드↑)가 된다. 눈이 내리기 시작하면 다시 아이스페이스가 되어 막을 수 있다.',
  unaware: () => '피해를 주고받을 때 상대의 랭크 변화를 무시한다.',
  levitate: () => `${typeKo('Ground')} 기술을 받지 않는다. 떠 있어서 필드의 효과와 압정·독압정·끈적끈적네트도 받지 않는다.`,
  eelevate: () =>
    `${typeKo('Ground')} 기술을 받지 않는다 (부유와 같다: 떠 있어서 필드의 효과와 압정·독압정·끈적끈적네트도 받지 않는다). ` +
    `자신의 공격기로 상대를 쓰러뜨릴 때마다 가장 높은 능력치가 1랭크 오른다 ${stageNote()}.`,

  // 무효·흡수
  voltabsorb: absorbHeal('Electric'),
  waterabsorb: absorbHeal('Water'),
  flashfire: () =>
    `${typeKo('Fire')} 기술을 받지 않고, 한 번 받으면 그 뒤로 자신의 ${typeKo('Fire')} 기술의 위력이 1.5배가 된다 (교체해 나가면 풀린다).`,
  lightningrod: absorbStage('Electric', '특공이', 1),
  stormdrain: absorbStage('Water', '특공이', 1),
  motordrive: absorbStage('Electric', '스피드가', 1),
  sapsipper: absorbStage('Grass', '공격이', 1),
  wellbakedbody: absorbStage('Fire', '방어가', 2),
  goodasgold: () => '상대가 거는 변화기가 통하지 않는다.',
  magicbounce: () => '상대가 거는 변화기를 전부 쓴 쪽에게 되돌린다 (스텔스록·압정 같은 설치기도 쓴 쪽 발밑에 깔린다).',

  // 맞았을 때
  justified: hitStage(`${typeKo('Dark')} 기술에 맞으면`, '공격이 1랭크 오른다'),
  rattled: hitStage('벌레·악·고스트타입 기술에 맞거나 위협을 받으면', '스피드가 1랭크 오른다'),
  watercompaction: hitStage(`${typeKo('Water')} 기술에 맞으면`, '방어가 2랭크 오른다'),
  stamina: hitStage('공격기에 맞을 때마다', '방어가 1랭크 오른다'),
  steamengine: () =>
    `${typeKo('Fire')}·${typeKo('Water')} 기술에 맞으면 스피드가 최대(6랭크)까지 오른다 ${stageNote()}.`,
  angershell: hitStage('공격기에 맞아 HP 가 절반 아래로 내려가면', '공격·특공·스피드가 1랭크 오르고 방어·특방이 1랭크 내려간다'),
  electromorphosis: () =>
    `공격기에 맞으면 충전 상태가 되어, ${intervalText(STATS.effectTicks)} 안에 쓰는 다음 ${typeKo('Electric')} 기술의 위력이 2배가 된다.`,
  toxicdebris: () => '물리 기술에 맞으면 상대 쪽에 독압정을 한 겹 깐다 (최대 2겹).',
  perishbody: () =>
    isPermanentSpan(STATS.perishTicks)
      ? '접촉하는 기술에 맞으면 자신과 그 상대 모두 멸망의노래 상태가 된다 (교체해 나가면 풀린다).'
      : `접촉하는 기술에 맞으면 자신과 그 상대 모두 ${secs(STATS.perishTicks)} 뒤에 쓰러진다 (그 전에 교체해 나가면 풀린다. 이미 걸린 상대에게는 다시 걸지 않는다).`,
  cutecharm: () =>
    `접촉해 온 상대를 30% 확률로 헤롱헤롱 상태로 만든다 (${spanText(STATS.infatuationTicks)}, 성별이 서로 달라야 한다).`,
  weakarmor: hitStage('물리 기술에 맞을 때마다', '방어가 1랭크 내려가고 스피드가 2랭크 오른다'),
  berserk: hitStage('공격기에 맞아 HP 가 절반 아래로 내려가면', '특공이 1랭크 오른다'),
  thermalexchange: () => `${typeKo('Fire')} 기술에 맞으면 공격이 1랭크 오른다 ${stageNote()}. 화상 상태가 되지 않는다.`,
  cottondown: () => `공격기에 맞을 때마다 때린 상대의 스피드가 1랭크 내려간다 ${stageNote()}.`,
  colorchange: () => '공격기에 맞으면 자신의 타입이 그 기술의 타입으로 바뀐다 (교체해 나가면 돌아온다).',
  cursedbody: () => `공격기에 맞으면 30% 확률로 그 기술의 쿨타임을 ${spanText(STATS.turnTicks * 2)} 늘린다.`,
  aftermath: () => '접촉하는 기술에 쓰러지면 때린 상대가 최대 HP 의 1/4 을 잃는다.',
  innardsout: () => '공격기에 쓰러지면, 그 한 방을 맞기 전에 남아 있던 HP 만큼 때린 상대가 HP 를 잃는다.',

  // 접촉
  static: contactAilment('마비'),
  flamebody: contactAilment('화상'),
  poisonpoint: contactAilment('독'),
  effectspore: () => '접촉해 온 상대를 30% 확률로 독·마비·잠듦 가운데 하나로 만든다. 풀타입과 방진 특성·안전고글에는 통하지 않는다.',
  roughskin: contactDamage(() => STATS.roughSkinDamage),
  ironbarbs: contactDamage(() => STATS.contactChip),
  gooey: contactSlow,
  tanglinghair: contactSlow,
  mummy: () => '접촉해 온 상대의 특성을 미라로 바꾼다 (상대가 교체해 나가면 돌아온다).',
  lingeringaroma: () => '접촉해 온 상대의 특성을 가시지않는향기로 바꾼다 (상대가 교체해 나가면 돌아온다).',
  wanderingspirit: () => '접촉해 온 상대와 특성을 맞바꾼다 (교체해 나가면 돌아온다).',
  poisontouch: () => '접촉하는 기술을 맞히면 30% 확률로 상대를 독 상태로 만든다.',
  toxicchain: () => '공격기를 맞히면 30% 확률로 상대를 맹독 상태로 만든다.',
  longreach: () => '자신의 기술이 접촉으로 처리되지 않는다 (울퉁불퉁멧·까칠한피부·정전기 등이 발동하지 않는다).',
  overcoat: () =>
    '모래바람의 피해를 받지 않고, 가루·포자 계열 기술(수면가루·버섯포자 등)과 포자 특성의 효과도 받지 않는다.',

  // 기술 계열 (펀치·소리·물기·베기·파동·탄·춤·바람)
  ironfist: () => `펀치 계열 기술 (불꽃펀치·드레인펀치·코멧펀치 등)의 위력이 ${times(1.2)}가 된다.`,
  strongjaw: () => `물기 계열 기술 (물기·깨물어부수기·이빨 기술 등)의 위력이 ${times(1.5)}가 된다.`,
  sharpness: () => `베기 계열 기술 (리프블레이드·성스러운칼·제비반환 등)의 위력이 ${times(1.5)}가 된다.`,
  megalauncher: () => `파동 계열 기술 (파동탄·용의파동·악의파동 등)의 위력이 ${times(1.5)}가 된다.`,
  punkrock: () =>
    `소리 계열 기술 (폭음파·오버드라이브 등)의 위력이 ${times(1.3)}가 되고, 받는 소리 계열 기술의 피해가 절반이 된다.`,
  soundproof: () => '소리 계열 기술 (폭음파·노래하기·풀피리 등)을 받지 않는다. 변화기인 소리 기술도 통하지 않는다.',
  bulletproof: () => '탄·구슬 계열 기술 (오물폭탄·섀도볼·기합구슬 등)을 받지 않는다.',
  liquidvoice: () => '자신의 소리 계열 기술이 물타입이 된다 (자속 보정과 타입 상성을 물타입으로 따진다).',
  dancer: () =>
    '상대가 춤 계열 기술 (칼춤·용의춤·꽃잎댄스 등)을 쓰면 곧바로 같은 기술을 따라 쓴다 (PP 와 쿨타임을 쓰지 않는다).',
  windpower: () =>
    `바람 계열 기술 (열풍·눈보라·폭풍 등)에 맞으면 다음 전기 기술의 위력이 ${times(2)}가 된다 (그 전기 기술을 맞히면 꺼진다).`,
  windrider: () => `바람 계열 기술을 받지 않고, 대신 그때마다 공격이 1랭크 오른다 ${stageNote()}.`,

  // 상태이상
  immunity: immune('독·맹독'),
  pastelveil: immune('독·맹독'),
  limber: immune('마비'),
  insomnia: immune('잠듦'),
  vitalspirit: immune('잠듦'),
  sweetveil: immune('잠듦'),
  waterveil: immune('화상'),
  magmaarmor: immune('얼음'),
  owntempo: () => '혼란 상태가 되지 않고, 위협을 받지 않는다.',
  comatose: () => '상태이상에 걸리지 않는다 (원작의 "늘 잠든 것으로 취급"은 넣지 않았다).',
  corrosion: () => '독·강철타입에게도 독·맹독을 걸 수 있다.',
  synchronize: () => '상대 때문에 화상·독·맹독·마비가 되면 건 상대도 같은 상태가 된다.',
  shedskin: () => `${TURN()}마다 1/3 확률로 상태이상이 낫는다.`,
  earlybird: () => '잠드는 시간이 절반이 된다.',
  poisonheal: () => `독·맹독 상태일 때 피해를 입는 대신 ${TURN()}마다 최대 HP 의 1/8 을 회복한다.`,
  magicguard: () => '기술로 직접 맞은 것 외의 피해를 받지 않는다 (상태이상·날씨·설치기·접촉 반응·반동).',
  rockhead: () => '반동 피해를 받지 않는다.',
  baddreams: () => `${TURN()}마다 잠든 상대가 최대 HP 의 1/8 을 잃는다.`,
  tangledfeet: () => '혼란 상태일 때 자신을 노리는 기술의 명중률이 절반이 된다.',
  liquidooze: () => 'HP 를 빨아들이는 기술이나 씨뿌리기로 자신의 HP 를 가져간 상대가, 회복하는 대신 그만큼 피해를 입는다.',

  // 랭크
  intimidate: () =>
    `${ENTRY} 상대의 공격이 1랭크 내려간다 ${stageNote()}. 배짱·둔감·마이페이스·정신력에는 통하지 않는다.`,
  download: () =>
    `${ENTRY} 상대의 방어가 특방보다 낮으면 공격이, 아니면 특공이 1랭크 오른다 ${stageNote()}.`,
  intrepidsword: startStage('공격이'),
  dauntlessshield: startStage('방어가'),
  supersweetsyrup: () =>
    `배틀에서 처음 필드에 나올 때 한 번, 상대의 회피가 1랭크 내려간다 ${stageNote()}.`,
  clearbody: noDrop('랭크가'),
  whitesmoke: noDrop('랭크가'),
  fullmetalbody: noDrop('랭크가'),
  hypercutter: noDrop('공격 랭크가'),
  bigpecks: noDrop('방어 랭크가'),
  keeneye: () => '상대 때문에 명중 랭크가 내려가지 않고, 상대의 회피 랭크를 무시한다.',
  illuminate: () => '상대 때문에 명중 랭크가 내려가지 않고, 상대의 회피 랭크를 무시한다.',
  flowerveil: () => '자신이 풀타입일 때, 상대 때문에 랭크가 내려가지 않고 상대가 거는 상태이상에 걸리지 않는다.',
  mirrorarmor: () => '상대가 내리려 한 랭크를 상대에게 되돌린다.',
  defiant: () => `상대 때문에 랭크가 내려갈 때마다 공격이 2랭크 오른다 ${stageNote()}.`,
  competitive: () => `상대 때문에 랭크가 내려갈 때마다 특공이 2랭크 오른다 ${stageNote()}.`,
  contrary: () => '랭크 변화가 반대로 된다 (오를 것이 내려가고 내려갈 것이 오른다).',
  simple: () => '랭크 변화가 2배로 된다.',
  moody: () => `${TURN()}마다 공격·방어·특공·특방·스피드 가운데 하나가 2랭크 오르고 다른 하나가 1랭크 내려간다 ${stageNote()}.`,
  speedboost: () =>
    `${TURN()}마다 스피드가 1랭크 오른다. 다른 랭크 변화처럼 처음 오른 뒤 ${
      isPermanentSpan(STATS.stageTicks)
        ? `${PERMANENT_TEXT} 풀리지 않는다 (한계까지 오르면 더 오르지 않는다).`
        : `${secs(STATS.stageTicks)}가 지나면 풀리고 다시 오르기 시작한다.`
    }`,
  oblivious: () => '위협을 받지 않는다 (원작의 헤롱헤롱·도발 무효는 그 기술들이 없어 해당이 없다).',
  innerfocus: () => '풀죽지 않고, 위협을 받지 않는다.',

  // 명중·부가효과·횟수·PP
  compoundeyes: () => '자신이 쓰는 기술의 명중률이 1.3배가 된다.',
  victorystar: () => '자신이 쓰는 기술의 명중률이 1.1배가 된다.',
  noguard: () => '자신이 쓰는 기술과 자신을 노리는 기술이 반드시 맞는다.',
  wonderskin: () => '자신을 노리는 변화기의 명중률이 50% 가 된다 (원래 반드시 맞는 변화기는 그대로다).',
  serenegrace: () => '자신의 기술의 부가효과 확률이 2배가 된다.',
  shielddust: () => '상대 공격기의 부가효과(상태이상·랭크 하락·풀죽음)를 받지 않는다.',
  skilllink: () => '여러 번 때리는 기술이 항상 최대 횟수로 나간다.',
  parentalbond: () =>
    `한 번만 때리는 공격기를 두 번 때린다. 두 번째 타격의 위력은 1/4 이라 합치면 1.25배가 된다. ` +
    `타격마다 부가효과(상태이상·랭크 변화·풀죽음)를 따로 굴리므로 걸릴 확률이 두 배가 된다. ` +
    `여러 번 때리는 기술과 변화기, 발버둥에는 붙지 않는다.`,
  pressure: () => '자신을 노린 상대 기술의 PP 가 한 번에 2 줄어든다.',

  // 발동 속도·행동
  prankster: halfWindup('변화기의'),
  galewings: halfWindup(`HP 가 가득일 때 ${typeKo('Flying')} 기술의`),
  triage: halfWindup('회복·흡수 기술의'),
  quickdraw: () => '30% 확률로 기술의 발동 시간이 절반이 된다.',
  stall: () => '모든 기술의 발동 시간이 1.5배가 된다.',
  myceliummight: () => '변화기의 발동 시간이 1.5배가 되는 대신, 변화기를 쓸 때 상대의 특성을 무시한다.',
  truant: () => '기술을 쓴 뒤 다음 기술까지의 공통 쿨타임이 2배가 된다 (원작의 "한 턴 걸러 쉰다"를 옮긴 것).',

  // 타입·특성 바꾸기
  protean: () => `${ENTRY} 한 번, 처음 쓰는 기술의 타입으로 자신의 타입이 바뀐다 (교체해 나가면 돌아온다).`,
  libero: () => `${ENTRY} 한 번, 처음 쓰는 기술의 타입으로 자신의 타입이 바뀐다 (교체해 나가면 돌아온다).`,
  trace: () => `${ENTRY} 상대의 특성을 베낀다 (교체해 나가면 돌아온다).`,
  moldbreaker: moldBreaker,
  teravolt: moldBreaker,
  turboblaze: moldBreaker,
  neutralizinggas: () => '필드에 있는 동안 다른 포켓몬의 특성이 전부 꺼진다 (특성가드를 지닌 포켓몬은 제외).',
  damp: () => '필드에 있는 동안 누구도 자폭·대폭발을 쓰지 못하고, 유폭도 발동하지 않는다.',

  // 급소·풀죽음·방어
  battlearmor: () => '급소에 맞지 않는다.',
  shellarmor: () => '급소에 맞지 않는다.',
  superluck: () => '자신의 기술이 급소에 맞기 쉬워진다 (1/24 → 1/8).',
  sniper: () => `급소에 맞혔을 때의 피해가 ${times(STATS.critMultiplier)}에서 ${times(STATS.critMultiplier * 1.5)}가 된다.`,
  merciless: () => '독·맹독 상태인 상대에게는 반드시 급소에 맞는다.',
  angerpoint: () => `급소에 맞으면 공격이 최대까지 오른다 ${stageNote()}.`,
  stench: () => `풀죽음 효과가 없는 공격기를 맞히면 10% 확률로 상대를 풀죽게 한다 (${secs(STATS.flinchTicks)} 동안 아무것도 못 함).`,
  steadfast: () => `풀죽을 때마다 스피드가 1랭크 오른다 ${stageNote()}.`,
  unseenfist: () => '접촉하는 기술이 방어류 기술로 막고 있는 상대에게도 맞는다.',
  piercingdrill: () =>
    `접촉하는 기술이 방어류 기술(방어·판별·니들가드 등)로 막고 있는 상대에게도 맞는다. ` +
    `대신 그렇게 뚫고 들어간 기술의 위력은 1/4 이 된다 (관통하지 않을 때는 그대로다).`,

  // 날씨
  drizzle: startWeather('rain'),
  drought: startWeather('sun'),
  // 원시회귀 (2026-10-28)
  primordialsea: () => `${ENTRY} 아주 강한 비를 내린다. 이 포켓몬이 필드에 있는 동안 끝나지 않고 다른 날씨로 바뀌지 않으며, 불꽃 공격기가 통하지 않는다.`,
  desolateland: () => `${ENTRY} 아주 강한 햇살을 내리쬔다. 이 포켓몬이 필드에 있는 동안 끝나지 않고 다른 날씨로 바뀌지 않으며, 물 공격기가 통하지 않는다.`,
  deltastream: () => `${ENTRY} 난기류를 일으킨다. 이 포켓몬이 필드에 있는 동안 끝나지 않고 다른 날씨로 바뀌지 않으며, 비행타입의 약점이 없어진다.`,
  sandstream: startWeather('sand'),
  snowwarning: startWeather('snow'),
  megasol: () =>
    '자신이 쓰는 기술은 실제 날씨와 상관없이 쾌청일 때처럼 쓴다. ' +
    '웨더볼은 불꽃타입이 되고 위력이 2배, 솔라빔·솔라블레이드는 모으지 않고 바로 나가며, ' +
    '불꽃·물 기술의 위력 보정도 쾌청 기준이다 (필드 날씨 자체는 바뀌지 않는다).',
  orichalcumpulse: () => `${startWeather('sun')()} 쾌청일 때 공격이 1.33배가 된다.`,
  sandspit: () => `공격기에 맞으면 날씨를 모래바람으로 바꾼다 (${duringText(STATS.weatherTicks)} 이어진다).`,
  airlock: () => '필드에 있는 동안 날씨의 효과가 전부 사라진다.',
  cloudnine: () => '필드에 있는 동안 날씨의 효과가 전부 사라진다.',
  chlorophyll: weatherSpeed('sun'),
  swiftswim: weatherSpeed('rain'),
  sandrush: () => `${weatherSpeed('sand')()} 모래바람의 피해를 받지 않는다.`,
  slushrush: weatherSpeed('snow'),
  flowergift: () => '쾌청일 때 공격과 특방이 1.5배가 된다.',
  solarpower: () => `쾌청일 때 특공이 1.5배가 되지만, ${TURN()}마다 최대 HP 의 1/8 을 잃는다.`,
  sandforce: () => '모래바람일 때 자신의 바위·땅·강철타입 기술의 위력이 1.3배가 된다. 모래바람의 피해를 받지 않는다.',
  sandveil: () => '모래바람일 때 자신을 노리는 기술의 명중률이 0.8배가 된다. 모래바람의 피해를 받지 않는다.',
  snowcloak: () => '눈이 내릴 때 자신을 노리는 기술의 명중률이 0.8배가 된다.',
  raindish: () => `비가 올 때 ${TURN()}마다 최대 HP 의 1/16 을 회복한다.`,
  icebody: () => `눈이 내릴 때 ${TURN()}마다 최대 HP 의 1/16 을 회복한다.`,
  hydration: () => `비가 올 때 ${TURN()}마다 상태이상이 낫는다.`,
  leafguard: () => '쾌청일 때 상태이상에 걸리지 않는다.',
  protosynthesis: boostHighest('쾌청일 때'),
  forecast: () => '날씨에 따라 자신의 타입이 바뀐다 (쾌청 불꽃, 비 물, 눈 얼음. 그 밖에는 원래 타입).',

  // 필드
  electricsurge: startTerrain('electric'),
  grassysurge: startTerrain('grassy'),
  psychicsurge: startTerrain('psychic'),
  mistysurge: startTerrain('misty'),
  hadronengine: () => `${startTerrain('electric')()} 일렉트릭필드일 때 특공이 1.33배가 된다.`,
  seedsower: () => `공격기에 맞으면 그래스필드를 깐다 (${duringText(STATS.terrainTicks)} 이어진다).`,
  grasspelt: () => '그래스필드일 때 방어가 1.5배가 된다.',
  surgesurfer: () => '일렉트릭필드일 때 스피드가 2배가 된다.',
  quarkdrive: boostHighest('일렉트릭필드일 때'),
  mimicry: () => '필드에 따라 자신의 타입이 바뀐다 (일렉트릭 전기, 그래스 풀, 사이코 에스퍼, 미스트 페어리. 필드가 없으면 원래 타입).',

  heavymetal: () => '자신의 몸무게가 2배가 된다 (헤비봄버·히트스탬프가 세지고, 풀묶기·안다리걸기에 약해진다).',
  lightmetal: () => '자신의 몸무게가 절반이 된다 (풀묶기·안다리걸기에 강해지고, 헤비봄버·히트스탬프가 약해진다).',

  // 도구
  klutz: () => '지닌 도구의 효과가 없다.',
  stickyhold: () => '지닌 도구를 빼앗기거나 떨어뜨리지 않는다.',
  unnerve: () => '필드에 있는 동안 상대가 나무열매를 먹지 못한다.',
  gluttony: () => 'HP 가 1/4 이하일 때 먹는 나무열매를 1/2 이하일 때 먹는다.',
  ripen: () => '나무열매의 효과가 2배가 된다.',
  unburden: () => '지닌 도구가 없어지면 스피드가 2배가 된다 (교체해 나가면 풀린다).',
  frisk: () => `${ENTRY} 상대가 지닌 도구를 알아낸다 (AI 가 그 도구를 계산에 넣는다).`,
  imposter: () =>
    `${ENTRY} 바로 앞의 상대로 변신한다: 모습·타입·특성·능력치(HP 제외)·기술·랭크를 베낀다 (기술의 PP 는 5). 상대가 대타출동 뒤에 있거나 몸을 감추고 있으면 변신하지 않는다.`,
  anticipation: () => `${ENTRY} 상대가 자신에게 효과가 굉장한 공격기나 일격기를 가지고 있으면 몸을 떨어 알린다 (알리기만 한다).`,
  forewarn: () => `${ENTRY} 상대의 공격기 가운데 위력이 가장 높은 것을 알린다 (알리기만 한다).`,
  screencleaner: () => `${ENTRY} 양쪽의 리플렉터·빛의장막을 없앤다.`,
  opportunist: () => `상대가 스스로 랭크를 올리면 자신도 같은 능력치를 같은 만큼 올린다 ${stageNote()}.`,
  eartheater: absorbHeal('Ground'),
  guarddog: () => '위협을 받으면 공격이 내려가는 대신 1랭크 오른다. 강제 교체를 당하지 않는다.',
  poisonpuppeteer: () => '자신의 기술로 상대를 독·맹독 상태로 만들면 혼란 상태로도 만든다.',
  armortail: () => '상대가 자신에게 쓰는 우선도 기술(원작에서 먼저 나가는 기술)을 받지 않는다.',
  dazzling: () => '상대가 자신에게 쓰는 우선도 기술(원작에서 먼저 나가는 기술)을 받지 않는다.',
  queenlymajesty: () => '상대가 자신에게 쓰는 우선도 기술(원작에서 먼저 나가는 기술)을 받지 않는다.',
  cheekpouch: () => '나무열매를 먹으면 그 효과에 더해 최대 HP 의 1/3 을 회복한다.',
  cudchew: () => `나무열매를 먹으면 ${TURN()} 뒤에 그 열매를 한 번 더 먹는다.`,
  harvest: () => `먹은 나무열매가 ${TURN()}마다 50% 확률로 (쾌청이면 반드시) 다시 생긴다.`,
  pickup: () => `도구가 없을 때, 상대가 써서 없앤 도구를 ${TURN()}마다 주워 온다.`,
  magician: () => '도구가 없을 때 공격기를 맞히면 상대의 도구를 빼앗는다.',
  pickpocket: () => '도구가 없을 때 접촉하는 기술에 맞으면 때린 상대의 도구를 빼앗는다.',
  multitype: () => `${ENTRY} 지닌 플레이트의 타입으로 바뀐다 (아르세우스만). 모습도 그 타입으로 바뀌고 심판의뭉치가 그 타입이 된다.`,
  // 폼 체인지 (2026-10-28, src/game/forms.ts)
  rkssystem: () => '지닌 플레이트의 타입 모습으로 나오고 멀티어택이 그 타입이 된다 (실버디만, 이 게임은 메모리 대신 플레이트).',
  stancechange: () => '공격기를 쓰면 블레이드폼(공격·특공↑ 방어·특방↓), 킹실드를 쓰면 실드폼이 된다. 교체해 나가면 실드폼.',
  zenmode: () => 'HP 가 절반 이하가 되면 달마모드(불꽃·에스퍼, 특공·방어↑)가 되고, 회복하면 돌아온다.',
  schooling: () => 'Lv.20 이상이고 HP 가 1/4 을 넘으면 군집의 모습(능력치 크게↑)이 된다. 1/4 이하면 단독의 모습.',
  shieldsdown: () => 'HP 가 절반을 넘는 동안은 유성의 모습으로 상태이상에 걸리지 않고, 절반 이하가 되면 코어(공격·특공·스피드↑)가 된다.',
  powerconstruct: () => 'HP 가 절반 이하가 되면 퍼펙트폼이 된다. 늘어난 최대 HP 만큼 HP 도 회복한다 (배틀 끝까지).',
  zerotohero: () => '한 번 교체해 나갔다가 다시 나오면 마이티폼(능력치 크게↑)이 된다 (배틀 끝까지).',

  // 교체·팀
  shadowtag: trapper('같은 특성이 없는 상대가'),
  arenatrap: trapper('땅에 닿아 있는 상대가'),
  magnetpull: trapper('강철타입 상대가'),
  regenerator: () =>
    `교체해 나갈 때 최대 HP 의 ${frac(STATS.regeneratorHeal)} 을 회복한다 (교체가 잦아 원작의 1/3 에서 줄였다). 쓰러져 나갈 때는 해당이 없다.`,
  naturalcure: () => '교체해 나갈 때 상태이상이 낫는다.',
  emergencyexit: exitAtHalf,
  wimpout: exitAtHalf,
  stakeout: () =>
    `교체해 들어온 지 ${secs(STATS.stakeoutTicks)}가 안 된 상대에게 주는 피해가 ${times(STATS.stakeoutPower)}가 된다. 쓰러진 포켓몬 대신 나온 상대는 해당하지 않는다.`,
  suctioncups: () => '강제 교체(울부짖기·드래곤테일·레드카드 등)를 당하지 않는다.',
  supremeoverlord: () =>
    `이번 배틀에서 팀의 포켓몬이 쓰러진 횟수마다 자신의 기술의 위력이 ${Math.round(STATS.supremeOverlordStep * 100)}% 오른다 (최대 5번까지).`,
  moxie: koStage('공격이'),
  chillingneigh: koStage('공격이'),
  grimneigh: koStage('특공이'),
  // 혼연일체 (2026-10-29): 긴장감 + 백의울음 / 흑의울음
  asoneglastrier: () => `필드에 있는 동안 상대가 나무열매를 먹지 못한다. 또 ${koStage('공격이')()}`,
  asonespectrier: () => `필드에 있는 동안 상대가 나무열매를 먹지 못한다. 또 ${koStage('특공이')()}`,
  beastboost: koStage('가장 높은 능력치가'),
  soulheart: () => `상대가 쓰러질 때마다 (어떻게 쓰러졌든) 특공이 1랭크 오른다 ${stageNote()}.`,
  illusion: () =>
    '팀에서 순서가 가장 뒤인 (쓰러지지 않은) 포켓몬의 모습과 이름으로 나온다. 공격기에 맞으면 풀린다. 상대 AI 는 보이는 타입으로 교체를 판단한다.',
};

/** 이 게임의 실제 동작과 수치로 적은 특성 설명. 구현하지 않은 특성은 null (데이터의 설명을 쓴다) */
export function abilityDescription(id: string): string | null {
  return ABILITY_TEXT[id]?.() ?? null;
}
