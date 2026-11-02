// 기술 설명. 데이터의 한글 설명은 원작의 것이라 "5턴 동안", "반드시 선제공격", "HP 를 조금 회복" 처럼
// 이 게임과 맞지 않거나 수치가 없다. 그래서 선택 화면에는 해석된 효과(MoveDef)와 STATS 로 만든 설명을 보여 준다.
// 수치는 전부 그때그때 읽어 오므로, 값을 고치면 설명도 따라 바뀐다. (도구 설명은 items.ts, 특성 설명은 abilityText.ts)
import { STAT_LABELS } from './build';
import { TERRAIN_INFO, WEATHER_INFO, type Terrain, type Weather } from './climate';
import {
  DATA,
  moveBindTicks,
  moveGuardTicks,
  moveRecover,
  moveStyle,
  moveTrapTicks,
  moveWindup,
} from './data';
import { duringText, intervalText, isPermanentSpan, PERMANENT_TEXT, spanText } from './durationText';
import { AILMENT_INFO, chargeTicksOf } from './effects';
import { dealsFullDamage } from './fullDamage';
import type { Ailment, MoveDef, StageChange, StageKey } from './moveParser';
import { STATS } from './stats';

const STAGE_KO: Record<StageKey, string> = { ...STAT_LABELS, accuracy: '명중', evasion: '회피' } as Record<
  StageKey,
  string
>;

/** 0.0208 → "1/48", 0.5 → "1/2" */
const frac = (value: number): string => `1/${Math.round(1 / value)}`;
/** 0.3 → "30%" */
const pct = (value: number): string => `${Math.round(value * 100)}%`;
/** 150 → "2.5초" */
const secs = (ticks: number): string => `${Math.round((ticks / 60) * 10) / 10}초`;
const typeKo = (type: string): string => `${DATA.types[type]?.ko ?? type}타입`;
/** 2 → "2배", 1.5 → "1.5배" */
const times = (value: number): string => `${Math.round(value * 100) / 100}배`;

/**
 * "2.5초" — 뒤에 "마다"가 붙는 값. 턴 간격을 '영구'로 두면 "배틀이 끝날 때까지마다"가 되므로
 * intervalText() 가 "1년"으로 적는다.
 */
const TURN = (): string => intervalText(STATS.turnTicks);

/** 받침이 있는 글자로 끝나는지 (조사를 고르는 데 쓴다) */
function hasBatchim(word: string): boolean {
  const code = word.charCodeAt(word.length - 1);
  return code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 !== 0;
}
/** "공격" → "공격이", "방어" → "방어가" */
const iga = (word: string): string => `${word}${hasBatchim(word) ? '이' : '가'}`;
/** "쾌청" → "쾌청으로", "비" → "비로" */
const ro = (word: string): string => `${word}${hasBatchim(word) ? '으로' : '로'}`;

/** 상태이상의 이름과, 이 게임에서의 실제 내용 */
function ailmentText(ailment: Ailment): string {
  const name = AILMENT_INFO[ailment].ko;
  switch (ailment) {
    case 'brn':
      return `${name} (${TURN()}마다 최대 HP 의 ${frac(STATS.burnDamage)} 피해, 물리 기술로 주는 피해 절반)`;
    case 'psn':
      return `${name} (${TURN()}마다 최대 HP 의 ${frac(STATS.poisonDamage)} 피해)`;
    case 'tox':
      return `${name} (${TURN()}마다 최대 HP 의 ${frac(STATS.toxicDamage)} 부터 시작해 피해마다 그만큼 늘어나는 피해)`;
    case 'par':
      return `${name} (스피드 절반, 기술을 쓸 때 ${pct(STATS.paralysisFailChance)} 확률로 실패)`;
    case 'slp':
      return `${name} (${duringText(STATS.sleepTicks)} 아무것도 못 함, 공격을 맞으면 바로 깬다)`;
    case 'frz':
      return `${name} (${duringText(STATS.freezeTicks)} 아무것도 못 함, 맞아도 풀리지 않는다)`;
    case 'confusion':
      return `${name} (${spanText(STATS.confusionTicks)}, 기술을 쓸 때 ${pct(STATS.confusionSelfHitChance)} 확률로 위력 ${STATS.confusionSelfPower} 의 공격을 자신에게 한다)`;
  }
}

/**
 * 기술 ID 로 정한 효과의 설명 (2026-11-02). 파서가 문구를 해석하지 않고 game.ts·hit.ts 가 기술 ID 로 처리하는 것들.
 * 여기 없으면 그 효과가 선택 화면에 보이지 않는다.
 */
const ID_TEXT: Record<string, () => string> = {
  wakeupslap: () => '상대가 잠들어 있으면 위력이 2배가 되고, 맞힌 뒤 상대를 깨운다.',
  smellingsalts: () => '상대가 마비 상태면 위력이 2배가 되고, 맞힌 뒤 상대의 마비를 고친다.',
  sparklingaria: () => '맞은 상대의 화상을 고친다.',
  matchagotcha: () => '맞은 상대의 얼음을 녹인다.',
  gravapple: () => `중력 중에는 위력이 1.5배가 된다. 맞은 상대의 방어가 1랭크 내려간다.`,
  bulldoze: () => '맞은 상대의 스피드가 1랭크 내려간다.',
  triplearrows: () => `급소에 맞기 쉽다. 50% 확률로 상대의 방어가 1랭크 내려가고, 30% 확률로 상대를 풀죽게 한다.`,
  triattack: () => '20% 확률로 상대를 마비·화상·얼음 중 하나(무작위)로 만든다.',
  direclaw: () => '50% 확률로 상대를 잠듦·독·마비 중 하나(무작위)로 만든다.',
  gigatonhammer: () => `쓴 뒤 ${secs(STATS.moveTurnTicks)} 동안 다시 쓸 수 없다.`,
  bloodmoon: () => `쓴 뒤 ${secs(STATS.moveTurnTicks)} 동안 다시 쓸 수 없다.`,
  skullbash: () => `필드에 나온 뒤 처음 쓰는 기술이면, 쓰는 순간 자신의 방어가 1랭크 오른다.`,
  meteorbeam: () => '쓰는 순간 자신의 특공이 1랭크 오른다.',
  glaiverush: () => `쓴 뒤 ${secs(STATS.moveTurnTicks)} 동안 자세가 무너져, 상대의 공격이 반드시 맞고 받는 피해가 2배가 된다.`,
  rage: () => `쓴 뒤 ${secs(STATS.moveTurnTicks)} 동안 공격기에 맞을 때마다 자신의 공격이 1랭크 오른다.`,
  ragefist: () => '이번에 필드에 나온 뒤 공격기에 맞은 횟수마다 위력이 50 오른다 (최대 6번, 위력 350). 교체해 나가면 횟수가 0 이 된다.',
  brickbreak: () => '피해를 주기 전에 상대 쪽의 리플렉터·빛의장막을 부순다.',
  psychicfangs: () => '피해를 주기 전에 상대 쪽의 리플렉터·빛의장막을 부순다.',
  ragingbull: () =>
    '피해를 주기 전에 상대 쪽의 리플렉터·빛의장막을 부순다. 켄타로스 팔데아의 모습이면 그 모습의 타입(컴뱃 격투·블레이즈 불꽃·워터 물)이 된다.',
  psychicnoise: () => `맞은 상대가 ${secs(STATS.moveTurnTicks * 2)} 동안 HP 를 회복하지 못한다.`,
  throatchop: () => `맞은 상대가 ${secs(STATS.moveTurnTicks * 2)} 동안 소리 기술을 쓰지 못한다.`,
  thousandarrows: () =>
    `비행타입·부유인 상대에게도 맞고, 맞은 상대는 ${secs(STATS.moveTurnTicks)} 동안 땅에 묶여 땅 기술을 보통으로 받는다.`,
  smackdown: () =>
    '맞은 상대를 땅에 떨어뜨린다: 교체해 나갈 때까지 비행타입·부유여도 땅 기술을 맞는다. 공중날기·뛰어오르기로 떠 있는 상대에게도 맞는다.',
  eeriespell: () => '맞은 상대가 마지막으로 쓴 기술의 PP 를 3 깎는다.',
  coreenforcer: () => `상대가 ${secs(STATS.moveTurnTicks)} 안에 먼저 기술을 썼으면, 맞은 상대의 특성을 교체해 나갈 때까지 없앤다.`,
  scaleshot: () => '마지막 타격 뒤에 자신의 방어가 1랭크 내려가고 스피드가 1랭크 오른다.',
  spectralthief: () => '피해를 주기 전에 상대가 올린 랭크를 빼앗아 자신에게 옮긴다.',
  ficklebeam: () => '30% 확률로 위력이 2배가 된다.',
  uproar: () => `${STATS.repeatInterval / 60}초 간격으로 3번 저절로 되풀이하고, 소란을 피우는 동안 양쪽 모두 잠들지 않는다.`,
  relicsong: () => '메로엣타가 쓰면 보이스폼과 스텝폼이 서로 바뀐다.',
  hiddenpower: () => '타입이 개체값으로 정해진다 (원작 공식. 개체값이 전부 31 이면 악타입).',
  judgment: () => '지닌 플레이트의 타입이 된다.',
  multiattack: () => '지닌 플레이트의 타입이 된다 (이 게임은 메모리 대신 플레이트).',
  technoblast: () => '지닌 카세트의 타입이 된다 (아쿠아 물·번개 전기·블레이즈 불꽃·프리즈 얼음).',
  ivycudgel: () => '지닌 가면의 타입이 된다 (우물 물·화덕 불꽃·주춧돌 바위).',
  revelationdance: () => '자신의 첫 번째 타입이 된다.',
  aurawheel: () => '(배고픈 모양이 없어 늘 전기타입으로 나간다.)',
  flyingpress: () => '격투타입에 비행타입의 상성을 곱해서 계산한다.',
  collisioncourse: () => '효과가 굉장하면 피해가 1.33배가 된다.',
  electrodrift: () => '효과가 굉장하면 피해가 1.33배가 된다.',
  shellsidearm: () => '물리로 치는 쪽이 더 아프면 (내 공격 ÷ 상대 방어 > 내 특공 ÷ 상대 특방) 물리 기술이 되고 접촉한다.',
  photongeyser: () => '자신의 공격이 특공보다 높으면 물리 기술이 된다. 상대의 특성을 무시하고 때린다.',
  toxic: () => '독타입이 쓰면 반드시 맞는다.',
  earthquake: () => '구멍파기로 땅속에 숨은 상대에게도 맞고, 그때는 위력이 2배가 된다.',
  magnitude: () => '구멍파기로 땅속에 숨은 상대에게도 맞고, 그때는 위력이 2배가 된다.',
  surf: () => '다이빙으로 물속에 숨은 상대에게도 맞고, 그때는 위력이 2배가 된다.',
  whirlpool: () => '다이빙으로 물속에 숨은 상대에게도 맞고, 그때는 위력이 2배가 된다.',
  gust: () => '공중날기·뛰어오르기로 떠 있는 상대에게도 맞고, 그때는 위력이 2배가 된다.',
  twister: () => '공중날기·뛰어오르기로 떠 있는 상대에게도 맞고, 그때는 위력이 2배가 된다.',
  thunder: () => '공중날기·뛰어오르기로 떠 있는 상대에게도 맞는다.',
  hurricane: () => '공중날기·뛰어오르기로 떠 있는 상대에게도 맞는다.',
  skyuppercut: () => '공중날기·뛰어오르기로 떠 있는 상대에게도 맞는다.',
  roost: () => `쓴 뒤 ${secs(STATS.turnTicks)} 동안 자신의 비행타입이 빠진다 (땅 기술을 맞고, 비행 단일 타입이면 노말타입이 된다).`,
  alluringvoice: () => `상대의 랭크가 ${secs(STATS.turnTicks)} 안에 올랐으면 상대를 혼란 상태로 만든다.`,
  burningjealousy: () => `상대의 랭크가 ${secs(STATS.turnTicks)} 안에 올랐으면 상대를 화상 상태로 만든다.`,
  secretpower: () =>
    '30% 확률로 필드에 따라 부가효과가 붙는다: 필드가 없거나 일렉트릭필드면 마비, 그래스필드면 잠듦, 미스트필드면 특공 1랭크 하락, 사이코필드면 스피드 1랭크 하락.',
  burnup: () => '자신이 불꽃타입이어야 쓸 수 있고, 쓰고 나면 자신의 불꽃타입이 없어진다 (교체해 나가면 돌아온다).',
  doubleshock: () => '자신이 전기타입이어야 쓸 수 있고, 쓰고 나면 자신의 전기타입이 없어진다 (교체해 나가면 돌아온다).',
  beakblast: () => '힘을 모으는 동안 접촉해 온 상대를 화상 상태로 만든다.',
  plasmafists: () => `맞힌 뒤 ${secs(STATS.turnTicks)} 동안 누가 쓰든 노말타입 기술이 전기타입이 된다.`,
  boltbeak: () => `상대가 ${secs(STATS.moveTurnTicks)} 안에 아직 기술을 쓰지 않았으면 (자신이 먼저 움직이면) 위력이 2배가 된다.`,
  fishiousrend: () => `상대가 ${secs(STATS.moveTurnTicks)} 안에 아직 기술을 쓰지 않았으면 (자신이 먼저 움직이면) 위력이 2배가 된다.`,
  fusionflare: () => `${secs(STATS.moveTurnTicks)} 안에 누군가 퓨전볼트를 썼으면 위력이 2배가 된다.`,
  fusionbolt: () => `${secs(STATS.moveTurnTicks)} 안에 누군가 퓨전플레어를 썼으면 위력이 2배가 된다.`,
  syrupbomb: () => `맞은 상대의 스피드가 ${TURN()}마다 1랭크씩, 3번 내려간다 (상대가 교체해 나가면 풀린다).`,
  venoshock: () => '상대가 독·맹독 상태면 위력이 2배가 된다.',
  barbbarrage: () => '상대가 독·맹독 상태면 위력이 2배가 된다.',
  darkvoid: () => '다크라이가 쓸 때만 성공한다.',
  grassyglide: () => '그래스필드 위에서 쓰면 (자신이 땅에 닿아 있을 때) 발동 시간이 절반이 된다.',
  synchronoise: () => '자신과 같은 타입이 하나도 없는 상대에게는 통하지 않는다.',
  naturalgift: () =>
    '지닌 나무열매에 따라 타입과 위력(80~100)이 정해지고, 쓰면 그 나무열매가 없어진다. 나무열매를 지니고 있지 않으면 실패한다.',
  geomancy: () =>
    `원작처럼 한 턴 모으는 기술이라 시전 대기가 보통 큰 변화기의 ${STATS.statusChargeTurnScale}배다. 파워풀허브를 지니면 허브를 쓰고 보통 큰 변화기만큼만 모은다.`,
  powershift: () => '자신의 공격과 방어 실수치를 맞바꾼다 (교체해 나가면 원래대로 돌아간다).',
  facade: () => '자신이 화상·독·마비 상태면 위력이 2배가 되고, 화상이어도 피해가 절반이 되지 않는다.',
  payback: () => `자신이 ${secs(STATS.turnTicks)} 안에 피해를 입었으면 (상대가 먼저 움직였으면) 위력이 2배가 된다.`,
};

/** 위력·계산 방식이 기술 ID 로 정해진 기술의 설명 (MoveDef 의 값으로 적는다) */
function powerSentences(move: MoveDef): string[] {
  const out: string[] = [];
  const turn = secs(STATS.turnTicks);
  if (move.weightPower === 'target') {
    out.push('상대가 무거울수록 세진다 (10kg 미만 20, 25kg 미만 40, 50kg 미만 60, 100kg 미만 80, 200kg 미만 100, 그 이상 120).');
  } else if (move.weightPower === 'ratio') {
    out.push('자신이 상대보다 무거울수록 세진다 (무게가 5배 이상 120, 4배 100, 3배 80, 2배 60, 그보다 가벼우면 40).');
  }
  if (move.powerKind === 'friendship') out.push('친밀도가 높을수록 세진다 (친밀도 ÷ 2.5, 최대 102).');
  else if (move.powerKind === 'antiFriendship') out.push('친밀도가 낮을수록 세진다 ((255 − 친밀도) ÷ 2.5, 최대 102).');
  else if (move.powerKind === 'stockpile') out.push('비축한 횟수 × 100 의 위력으로 나간다 (쓰고 나면 비축이 풀린다).');
  else if (move.powerKind === 'present') out.push('위력이 40·80·120 중 무작위로 정해지고 (80 이 나올 확률이 가장 높다), 10% 확률로 상대의 HP 를 1/4 회복시킨다.');
  if (move.leavesOneHp) out.push('상대의 HP 를 반드시 1 남긴다.');
  if (move.powerIfUserStatus && move.id !== 'facade') out.push(`자신이 상태이상이면 위력이 ${times(move.powerIfUserStatus)}가 된다.`);
  if (move.powerIfTargetStatus) out.push(`상대가 상태이상이면 위력이 ${times(move.powerIfTargetStatus)}가 된다.`);
  if (move.powerIfTargetLow) out.push(`상대의 HP 가 절반 이하면 위력이 ${times(move.powerIfTargetLow)}가 된다.`);
  if (move.powerIfTargetDamaged) out.push(`상대가 ${turn} 안에 피해를 입었으면 위력이 ${times(move.powerIfTargetDamaged)}가 된다.`);
  if (move.powerIfUserDamaged && move.id !== 'payback' && move.condition !== 'tookPhysicalDamage') {
    out.push(`자신이 ${turn} 안에 피해를 입었으면 위력이 ${times(move.powerIfUserDamaged)}가 된다.`);
  }
  if (move.powerIfStatLowered) out.push(`자신의 랭크가 ${turn} 안에 내려갔으면 위력이 ${times(move.powerIfStatLowered)}가 된다.`);
  if (move.powerIfLastFailed) out.push(`직전에 쓴 기술이 실패했으면 위력이 ${times(move.powerIfLastFailed)}가 된다.`);
  if (move.powerConsecutive > 1 && !move.repeat?.paced) {
    out.push(
      move.id === 'echoedvoice'
        ? '같은 기술을 연달아 쓸 때마다 위력이 40 씩 오른다 (최대 200).'
        : move.id === 'furycutter'
          ? '같은 기술을 연달아 맞힐 때마다 위력이 2배가 된다 (최대 160).'
          : `같은 기술을 연달아 쓸 때마다 위력이 ${times(move.powerConsecutive)}가 된다.`,
    );
  }
  if (move.powerPerBoost) out.push(`자신의 랭크가 1랭크 오를 때마다 위력이 ${move.powerPerBoost} 오른다 (공격·방어·특공·특방·스피드의 오른 랭크를 모두 더한다).`);
  if (move.usesUserDef) out.push('자신의 공격 대신 방어(랭크 포함)로 계산한다.');
  if (move.usesTargetAtk) out.push('자신의 공격 대신 상대의 공격(랭크 포함)으로 계산한다.');
  if (move.defenseNotSpDef) out.push('특수 기술이지만 상대의 특방 대신 방어로 계산한다.');
  if (move.superEffectiveWater) out.push('물타입에게도 효과가 굉장하다.');
  if (move.ignoreStages) out.push('상대의 방어·특방·회피 랭크 변화를 무시하고 때린다.');
  if (move.ignoreAbility && move.id !== 'photongeyser') out.push('상대의 특성을 무시하고 때린다.');
  if (move.koBoost) out.push(`이 기술로 상대를 쓰러뜨리면 자신의 ${iga(STAGE_KO[move.koBoost.stat])} ${move.koBoost.amount}랭크 오른다.`);
  if (move.crash > 0) out.push(`빗나가거나 통하지 않으면 (방어에 막히거나 헛쳐도) 자신의 최대 HP 의 ${pct(move.crash)} 를 잃는다.`);
  if (move.repeat && !move.repeat.paced && move.id !== 'uproar' && move.special !== 'bide') {
    const { min, max, confuse } = move.repeat;
    const count = min === max ? `${min}번` : `${min}~${max}번`;
    out.push(
      `${STATS.repeatInterval / 60}초 간격으로 ${count} 저절로 되풀이한다 (PP 는 처음 한 번만 쓴다)${confuse ? '. 다 쓰고 나면 자신이 혼란 상태가 된다' : ''}.`,
    );
  }
  switch (move.condition) {
    case 'targetAttacking':
      out.push('상대가 기술을 쓰고 있을 때만 성공한다.');
      break;
    case 'targetPriority':
      out.push('상대가 우선도 기술을 쓰고 있을 때만 성공한다.');
      break;
    case 'allMovesUsed':
      out.push('배운 다른 기술을 이번 배틀에서 전부 한 번씩 쓴 뒤에만 성공한다.');
      break;
    case 'tookPhysicalDamage':
      out.push(`${turn} 안에 물리 공격을 맞았을 때만 성공하고, 그때 위력이 2배가 된다.`);
      break;
    case 'targetAsleep':
      out.push('잠든 상대에게만 성공한다.');
      break;
    case 'selfAsleep':
      out.push('자신이 잠들어 있을 때만 성공한다.');
      break;
  }
  if (move.special === 'bide') out.push('1초 동안 기를 모은 뒤, 그동안 받은 피해의 2배를 상대에게 돌려준다.');
  if (move.doublesOnly) out.push('(더블배틀에서만 일어나는 효과는 1대1 인 이 게임에서는 일어나지 않는다.)');
  return out;
}

/** "30% 확률로 " 또는 빈 문자열 */
const chanceText = (chance: number): string => (chance < 1 ? `${pct(chance)} 확률로 ` : '');

/** 랭크 변화들을 "자신의 공격·특공이 1랭크 오른다" 꼴의 문장으로 묶는다. */
function stageSentences(move: MoveDef): string[] {
  const groups = new Map<string, { change: StageChange; stats: StageKey[] }>();
  for (const change of move.stages) {
    const key = `${change.target}|${change.amount}|${change.chance}`;
    const group = groups.get(key) ?? { change, stats: [] };
    group.stats.push(change.stat);
    groups.set(key, group);
  }
  return [...groups.values()].map(({ change, stats }) => {
    const who = change.target === 'self' ? '자신' : '상대';
    const names = stats.map((stat) => STAGE_KO[stat]).join('·');
    const amount = Math.abs(change.amount);
    const verb = change.amount > 0 ? '오른다' : '내려간다';
    const size = amount >= 6 ? '최대까지' : `${amount}랭크`;
    return `${chanceText(change.chance)}${who}의 ${iga(names)} ${size} ${verb}.`;
  });
}

const WEATHER_TEXT: Record<Weather, () => string> = {
  sun: () =>
    `${typeKo('Fire')} 기술 ${times(STATS.weatherBoost)}, ${typeKo('Water')} 기술 ${times(STATS.weatherWeaken)}, 아무도 얼지 않는다`,
  rain: () =>
    `${typeKo('Water')} 기술 ${times(STATS.weatherBoost)}, ${typeKo('Fire')} 기술 ${times(STATS.weatherWeaken)}`,
  sand: () =>
    `바위·땅·강철타입이 아니면 ${TURN()}마다 최대 HP 의 ${frac(STATS.sandDamage)} 피해, 바위타입의 특방 ${times(STATS.weatherDefense)}`,
  snow: () => `얼음타입의 방어 ${times(STATS.weatherDefense)}`,
  wind: () => `비행타입의 약점이 없어진다`,
};

const TERRAIN_TEXT: Record<Terrain, () => string> = {
  electric: () => `${typeKo('Electric')} 기술 ${times(STATS.terrainBoost)}, 잠들지 않는다`,
  grassy: () =>
    `${typeKo('Grass')} 기술 ${times(STATS.terrainBoost)}, ${TURN()}마다 최대 HP 의 ${frac(STATS.grassyHeal * STATS.regenScale)} 회복, 지진·땅고르기의 피해 절반`,
  psychic: () => `${typeKo('Psychic')} 기술 ${times(STATS.terrainBoost)}`,
  misty: () => `상태이상에 걸리지 않고, 받는 ${typeKo('Dragon')} 기술의 피해 절반`,
};

/** 날씨·필드와 얽힌 내용 */
function envSentences(move: MoveDef): string[] {
  const env = move.env;
  const out: string[] = [];
  const weatherKo = (weather: Weather): string => WEATHER_INFO[weather].ko;
  if (env.setWeather) {
    out.push(
      `${duringText(STATS.weatherTicks)} 날씨를 ${ro(weatherKo(env.setWeather))} 바꾼다: ${WEATHER_TEXT[env.setWeather]()}.`,
    );
  }
  if (env.setTerrain) {
    out.push(
      `${duringText(STATS.terrainTicks)} ${TERRAIN_INFO[env.setTerrain].ko}를 깐다 (땅에 닿아 있는 포켓몬에게만): ${TERRAIN_TEXT[env.setTerrain]()}.`,
    );
  }
  if (env.sureHitIn) out.push(`${weatherKo(env.sureHitIn)}에서는 반드시 맞는다.`);
  if (env.noChargeIn) out.push(`${weatherKo(env.noChargeIn)}에서는 힘을 모으지 않고 바로 나간다.`);
  if (env.boostIn) out.push(`${weatherKo(env.boostIn)}에서는 랭크가 두 배로 오른다.`);
  if (env.weatherBall) out.push('날씨가 있으면 위력이 2배가 되고 타입이 그 날씨를 따른다 (쾌청 불꽃, 비 물, 모래바람 바위, 눈 얼음).');
  if (env.terrainPulse) out.push('자신이 필드 위에 있으면 위력이 2배가 되고 타입이 그 필드를 따른다.');
  if (env.terrainPower) {
    const { terrain, mult, who } = env.terrainPower;
    const cond = who === 'user' ? '자신이 땅에 닿아 있으면 ' : who === 'target' ? '상대가 땅에 닿아 있으면 ' : '';
    out.push(`${TERRAIN_INFO[terrain].ko}에서 ${cond}위력이 ${times(mult)}가 된다.`);
  }
  if (env.sunWater) out.push(`쾌청에서 약해지지 않고 오히려 ${times(STATS.weatherBoost)}가 된다.`);
  if (env.endsTerrain) out.push('깔려 있는 필드를 없앤다.');
  if (env.needsTerrain) out.push('필드가 깔려 있지 않으면 실패한다.');
  return out;
}

/** 도구와 얽힌 내용 */
function itemSentences(move: MoveDef): string[] {
  const item = move.item;
  const out: string[] = [];
  if (item.fling) out.push('지닌 도구를 던진다. 위력은 도구에 따라 다르고 (보통 30, 나무열매 10), 던진 도구는 없어진다. 도구가 없으면 실패한다.');
  if (item.bonusIfItem) out.push(`상대가 도구를 지니고 있으면 위력이 ${times(item.bonusIfItem)}가 된다.`);
  if (item.removes) out.push('상대가 지닌 도구를 떨어뜨린다.');
  if (item.burnsBerry) out.push('상대가 지닌 나무열매나 주얼을 태워 없앤다.');
  if (item.steals) out.push('자신이 도구를 지니고 있지 않으면 상대의 도구를 빼앗는다.');
  if (item.eatsBerry) out.push('상대가 지닌 나무열매를 빼앗아 먹는다.');
  if (item.swaps) out.push('자신의 도구와 상대의 도구를 맞바꾼다.');
  if (item.noItemBoost) out.push(`자신이 도구를 지니고 있지 않으면 위력이 ${times(item.noItemBoost)}가 된다.`);
  if (item.needsTargetItem) out.push('상대가 도구를 지니고 있지 않으면 실패한다.');
  if (item.needsAteBerry) out.push('이번 배틀에서 나무열매를 먹은 뒤에만 쓸 수 있다.');
  if (item.embargo) out.push(`${duringText(STATS.magicRoomTicks)} 상대가 지닌 도구의 효과가 사라진다.`);
  if (item.magicRoom) out.push(`${duringText(STATS.magicRoomTicks)} 모든 도구의 효과가 사라진다. 걸려 있을 때 다시 쓰면 풀린다.`);
  if (item.recycle) out.push('마지막으로 써서 없어진 도구를 되살린다.');
  if (item.stuffCheeks) out.push('지닌 나무열매를 먹고 방어가 2랭크 오른다. 나무열매가 없으면 실패한다.');
  if (item.teatime) out.push('양쪽 모두 지닌 나무열매를 먹는다.');
  return out;
}

/** 설치기가 깔려 있는 시간에 대한 말: 겹쳐 까는 것(압정류)과 한 번만 까는 것(스텔스록·네트) */
const LAYERED_TIME = (): string =>
  isPermanentSpan(STATS.hazardTicks)
    ? `깔린 뒤 ${PERMANENT_TEXT} 사라지지 않고, 한 겹 더 깔면 겹이 늘어난다.`
    : `깔린 뒤 ${secs(STATS.hazardTicks)}가 지나면 전부 사라지고, 한 겹 더 깔면 시간이 다시 찬다.`;
const SINGLE_TIME = (): string =>
  isPermanentSpan(STATS.hazardTicks)
    ? `깔린 뒤 ${PERMANENT_TEXT} 사라지지 않고, 깔려 있는 동안에는 다시 깔 수 없다.`
    : `깔린 뒤 ${secs(STATS.hazardTicks)}가 지나면 사라지고, 깔려 있는 동안에는 다시 깔 수 없다.`;

const HAZARD_TEXT: Record<string, () => string> = {
  spikes: () => {
    const layers = STATS.spikesDamage.map((value) => frac(value * STATS.hazardScale)).join(' → ');
    return `상대 쪽에 압정을 한 겹 깐다 (최대 3겹). 그쪽 포켓몬이 필드에 나올 때마다 최대 HP 의 ${layers} 을 잃는다 (겹 수에 따라). 떠 있는 포켓몬은 밟지 않는다. ${LAYERED_TIME()}`;
  },
  toxicspikes: () =>
    `상대 쪽에 독압정을 한 겹 깐다 (최대 2겹). 그쪽 포켓몬이 필드에 나올 때마다 독에 걸리고, 2겹이면 맹독에 걸린다. 떠 있는 포켓몬은 밟지 않고, 땅에 닿아 있는 독타입이 밟으면 사라진다. ${LAYERED_TIME()}`,
  stealthrock: () =>
    `상대 쪽에 스텔스록을 깐다. 그쪽 포켓몬이 필드에 나올 때마다 최대 HP 의 ${frac(STATS.stealthRockDamage * STATS.hazardScale)} 에 바위타입 상성을 곱한 만큼 잃는다 (4배 약점이면 ${frac((STATS.stealthRockDamage * STATS.hazardScale) * 4)}). ${SINGLE_TIME()}`,
  stickyweb: () =>
    `상대 쪽에 끈적끈적네트를 깐다. 그쪽 포켓몬이 필드에 나올 때마다 스피드가 1랭크 내려간다. 떠 있는 포켓몬은 걸리지 않는다. ${SINGLE_TIME()}`,
};

/** 교체·팀과 얽힌 내용 */
function switchSentences(move: MoveDef): string[] {
  const what = move.switch;
  const out: string[] = [];
  const stun = secs(STATS.switchStun);
  if (what.hazard) out.push(HAZARD_TEXT[what.hazard]());
  if (what.clears === 'both') out.push('양쪽에 깔린 설치기를 전부 치운다.');
  if (what.clears === 'swap') out.push('양쪽에 깔린 설치기를 서로 맞바꾼다.');
  if (what.force) {
    out.push(
      `상대를 벤치의 다른 포켓몬(무작위)으로 강제로 바꾼다. 끌려 나온 포켓몬은 ${secs(STATS.forcedSwitchStun)} 동안 경직된다. 상대의 벤치가 비어 있으면 일어나지 않는다.`,
    );
  }
  if (what.block === 'target') out.push('상대가 스스로 교체하지 못하게 된다 (자신이 필드에 있는 동안. 고스트타입에게는 걸리지 않는다).');
  if (what.block === 'both') out.push('자신과 상대 모두 스스로 교체하지 못하게 된다 (둘 다 필드에 있는 동안. 고스트타입에게는 걸리지 않는다).');
  if (what.block === 'self') {
    out.push(
      what.ingrain
        ? '자신은 스스로 교체할 수 없게 되고, 강제 교체도 당하지 않는다.'
        : '자신은 스스로 교체할 수 없게 된다.',
    );
  }
  if (what.block === 'all') out.push(`${duringText(STATS.fairyLockTicks)} 아무도 스스로 교체하지 못한다.`);
  if (what.pursuit) {
    out.push(
      `상대가 스스로 교체하려는 순간 바로 쓸 수 있는 상태면, 나가는 포켓몬을 위력 ${times(STATS.pursuitPower)}로 먼저 때린다.`,
    );
  }
  if (what.retaliate) out.push(`동료가 쓰러진 뒤 ${secs(STATS.retaliateTicks)} 안에 쓰면 위력이 2배가 된다.`);
  if (what.faintPower) out.push(`이번 배틀에서 팀의 포켓몬이 쓰러진 횟수마다 위력이 ${what.faintPower} 오른다.`);
  if (what.beatUp) {
    out.push('쓰러지지 않고 상태이상도 없는 팀원 수만큼 (자신 포함) 연속으로 때린다. 한 번의 위력은 그 팀원들의 공격 종족값으로 정해진다 (평균 5 + 종족값/10).');
  }
  if (what.healWish) {
    out.push(
      `자신은 쓰러지고, 다음에 나오는 다치거나 상태이상인 포켓몬의 HP 와 상태이상을 전부 회복시킨다${what.healWish === 'full' ? ' (PP 도 전부 회복)' : ''}. 벤치가 비어 있으면 실패한다.`,
    );
  }
  if (what.revive) out.push('쓰러진 팀원 하나(팀 순서상 가장 앞)를 HP 절반으로 되살린다. 쓰러진 팀원이 없으면 실패한다.');
  if (what.cureTeam) out.push('벤치를 포함한 팀 전원의 상태이상을 고친다.');
  if (what.perish) {
    out.push(
      isPermanentSpan(STATS.perishTicks)
        ? `필드의 두 포켓몬 모두 ${PERMANENT_TEXT}는 쓰러지지 않는다. 교체해 나가면 풀린다.`
        : `필드의 두 포켓몬 모두 ${secs(STATS.perishTicks)} 뒤에 쓰러진다. 그 전에 교체해 나가면 풀린다.`,
    );
  }
  if (what.yawn) {
    out.push(
      isPermanentSpan(STATS.yawnTicks)
        ? `상대가 ${PERMANENT_TEXT}는 잠들지 않는다. 교체해 나가면 풀리고, 이미 상태이상이면 걸리지 않는다.`
        : `상대가 ${secs(STATS.yawnTicks)} 뒤에 잠든다. 그 전에 교체해 나가면 풀리고, 이미 상태이상이면 걸리지 않는다.`,
    );
  }
  if (what.self) {
    const when = move.category === 'Status' ? '쓰고 나서' : '맞힌 뒤';
    const pass = what.self === 'pass' ? ' 올리거나 내린 랭크와 급소율을 다음 포켓몬에게 넘겨준다.' : '';
    out.push(
      `${when} 벤치의 포켓몬과 교체한다 (교체 쿨타임·봉쇄와 상관없다. 나온 포켓몬은 일반 교체처럼 ${stun} 경직).${pass} 벤치가 비어 있으면 교체하지 않는다.`,
    );
  }
  return out;
}

/**
 * 이 게임의 실제 동작과 수치로 적은 기술 설명.
 * 고를 수 없는(효과를 구현하지 않은) 기술은 데이터의 원래 설명을 그대로 돌려준다.
 */
export function moveDescription(move: MoveDef): string {
  if (!move.usable) return move.descKo ?? move.desc;
  const out: string[] = [];
  const attack = move.category !== 'Status';

  // ---- 일격기 · 조준 ----
  if (move.ohko) {
    out.push(
      `맞히면 상대를 바로 기절시킨다. 명중률은 ${pct(STATS.ohkoAccuracy / 100)}로 고정되고, 명중·회피 랭크의 영향을 받지 않는다.`,
    );
    if (move.id === 'sheercold') {
      out.push(
        `얼음타입이 아닌 포켓몬이 쓰면 명중률이 ${pct(STATS.ohkoAccuracyNonIce / 100)}가 된다.`,
      );
    }
    if (move.ohkoImmuneType) out.push(`${typeKo(move.ohkoImmuneType)}에게는 통하지 않는다.`);
    out.push('자신보다 레벨이 높은 상대에게는 통하지 않는다.');
  }
  if (move.lockOn) {
    out.push(
      isPermanentSpan(STATS.lockOnTicks)
        ? '자신을 조준해, 그 뒤에 쓰는 다음 기술이 반드시 맞게 한다 (조준은 시간이 지나도 풀리지 않는다). 기술을 쓰면 조준은 소모되고, 교체해 나가면 풀린다. 이미 조준 중이면 실패한다.'
        : `자신을 조준해, ${secs(STATS.lockOnTicks)} 안에 쓰는 다음 기술이 반드시 맞게 한다. 기술을 쓰면 조준은 소모되고, 그 전에 교체해 나가면 풀린다. 이미 조준 중이면 실패한다.`,
    );
  }

  // ---- 공격의 모양 ----
  if (move.fixedDamage === 'level') out.push('위력과 상관없이 자신의 레벨만큼의 고정 피해를 준다 (다른 피해와 같은 비율로 줄여서 적용).');
  else if (move.fixedDamage !== null) out.push(`위력과 상관없이 ${move.fixedDamage} 의 고정 피해를 준다 (다른 피해와 같은 비율로 줄여서 적용).`);
  // ---- HP·스피드로 정해지는 피해·위력 ----
  if (move.damageKind === 'halfTargetHp') {
    out.push('상대의 남은 HP 의 절반만큼 고정 피해를 준다 (타입 상성·급소·장막은 따지지 않는다).');
  } else if (move.damageKind === 'endeavor') {
    out.push('상대의 HP 를 자신의 남은 HP 까지 낮춘다 (이미 내 HP 이하이면 실패한다).');
  } else if (move.damageKind === 'userHp') {
    out.push('자신의 남은 HP 만큼 피해를 주고, 쓰고 나면 자신은 쓰러진다.');
  } else if (move.damageKind === 'psywave') {
    out.push('자신의 레벨의 0.5~1.5배만큼의 고정 피해를 준다 (다른 피해와 같은 비율로 줄여서 적용).');
  }
  if (move.powerKind === 'lowHp') {
    out.push('자신의 남은 HP 가 적을수록 세진다 (HP 가 69% 이상이면 20, 35% 40, 21% 80, 10% 100, 4% 150, 그보다 적으면 200).');
  } else if (move.powerKind === 'speedRatio') {
    out.push('자신의 스피드가 상대보다 빠를수록 세진다 (4배 이상 150, 3배 120, 2배 80, 더 빠르면 60, 그렇지 않으면 40).');
  } else if (move.powerKind === 'slowRatio') {
    out.push('상대의 스피드가 자신보다 높을수록 세진다 (25 × 상대 스피드 ÷ 내 스피드, 최대 150).');
  } else if (move.powerKind === 'targetHp120' || move.powerKind === 'targetHp100') {
    const max = move.powerKind === 'targetHp120' ? 120 : 100;
    out.push(`상대의 남은 HP 비율만큼 세진다 (최대 ${max}).`);
  }
  if (move.counter) {
    const who = move.counter.kind === 'physical' ? '물리' : move.counter.kind === 'special' ? '특수' : '아무';
    out.push(
      `직전 1턴 안에 ${who} 공격을 맞았을 때만 통하고, 그 피해의 ${move.counter.multiplier}배를 돌려준다 (맞은 공격이 없으면 실패한다. 타입 상성·급소·장막은 따지지 않는다).`,
    );
  }
  if (move.hits[1] > 1 && !move.switch.beatUp) {
    const [min, max] = move.hits;
    out.push(min === max ? `${min}번 연속으로 때린다.` : `${min}~${max}번 연속으로 때린다.`);
  }
  if (move.repeat?.paced) {
    out.push(
      `${move.repeat.max}번까지 저절로 되풀이하고, 맞힐 때마다 위력이 2배가 된다. 되풀이는 구애스카프를 든 포켓몬이 같은 기술을 다시 쓰는 간격으로 나가고, 한 번마다 PP 를 1 쓴다 (PP 가 떨어지면 멈춘다).`,
    );
  }
  if (move.hpScaledPower) out.push('자신의 남은 HP 비율만큼 위력이 줄어든다 (HP 가 절반이면 위력도 절반).');
  if (move.critStage >= 3) out.push(`반드시 급소에 맞는다 (피해 ${times(STATS.critMultiplier)}).`);
  else if (move.critStage === 2) out.push(`급소에 맞기 쉽다 (1/2, 보통은 1/24. 급소 피해 ${times(STATS.critMultiplier)}).`);
  else if (move.critStage === 1) out.push(`급소에 맞기 쉽다 (1/8, 보통은 1/24. 급소 피해 ${times(STATS.critMultiplier)}).`);
  if (move.pierce === 'break') out.push('방어류 기술로 막고 있는 상대의 방어를 깨고 맞는다.');
  if (move.pierce === 'bypass') out.push('방어류 기술로 막고 있는 상대에게도 맞는다.');
  if (attack) {
    // 발동까지의 시간(시전 대기 + 선딜)이나 쓴 뒤의 빈틈(후딜)이 보통 기술보다 뚜렷하게 긴 기술.
    // 원작의 모으는 기술, 쓴 뒤 못 움직이는 기술이 그렇고, 개발자 모드에서 따로 정한 기술도 있다.
    const before = chargeTicksOf(move) + moveWindup(move);
    const after = moveRecover(move);
    if (before >= STATS.attackWindup * 1.5) {
      out.push(
        `힘을 모으느라 발동까지 ${secs(before)} 걸린다 (보통 기술은 ${secs(STATS.attackWindup)}. 스피드가 빠르면 줄어든다). 그 전에 맞으면 끊긴다.`,
      );
    }
    if (after >= STATS.attackRecover * 1.5) {
      out.push(`쓴 뒤 ${secs(after)} 동안 움직이지 못한다 (보통 기술은 ${secs(STATS.attackRecover)}. 스피드가 빠르면 줄어든다).`);
    }
  }
  if (move.firstTurnOnly) out.push(`필드에 나온 뒤 ${secs(STATS.firstTurnTicks)} 안에만 쓸 수 있다.`);
  // 명중률이 없는 공격기는 명중 판정을 하지 않는다 (rollAccuracy 가 바로 맞힌다).
  if (attack && move.accuracy === null && !move.ohko) out.push('명중 판정을 하지 않아 명중·회피 랭크와 상관없이 빗나가지 않는다 (대쉬로 몸을 빼면 피할 수 있다).');
  if (move.priority > 0) out.push('우선도 기술이다 (퀵가드·테일아머·비비드바디·여왕의위엄에 막히고, 상대의 기선제압이 성공하는 조건이 된다).');

  // ---- 기술 ID 로 정한 위력·계산 방식·조건 ----
  out.push(...powerSentences(move));
  const own = ID_TEXT[move.id];
  if (own) out.push(own());

  // ---- 방어류 ----
  if (move.guard) {
    const guard = move.guard;
    const time = secs(moveGuardTicks(move));
    if (guard.kind === 'endure') out.push(`${time} 동안, 쓰러질 피해를 받아도 HP 1 로 버틴다. 그동안 제자리에 서 있는다.`);
    else {
      const what = guard.kind === 'all' ? '공격기와 상대가 거는 변화기를 모두' : '공격기를';
      out.push(`${time} 동안 ${what} 막는다. 그동안 제자리에 서 있고 다른 기술을 쓰지 못한다.`);
    }
    if (guard.contactStage) {
      const { stat, amount } = guard.contactStage;
      out.push(`막는 동안 접촉해 온 상대의 ${iga(STAGE_KO[stat])} ${Math.abs(amount)}랭크 ${amount > 0 ? '오른다' : '내려간다'}.`);
    }
    if (guard.contactAilment) out.push(`막는 동안 접촉해 온 상대를 ${ailmentText(guard.contactAilment)} 상태로 만든다.`);
    if (guard.contactDamage) out.push(`막는 동안 접촉해 온 상대가 최대 HP 의 ${frac(STATS.contactChip)} 을 잃는다.`);
  }

  // ---- 부가효과 ----
  out.push(...stageSentences(move));
  for (const { ailment, chance } of move.ailments) {
    out.push(`${chanceText(chance)}상대를 ${ailmentText(ailment)} 상태로 만든다.`);
  }
  if (move.flinch > 0) {
    out.push(`${chanceText(move.flinch)}상대를 풀죽게 한다 (쓰던 기술이 끊기고 ${secs(STATS.flinchTicks)} 동안 아무것도 못 함).`);
  }
  if (move.critBoost > 0) {
    out.push(`${duringText(STATS.stageTicks)} 자신의 급소율이 ${move.critBoost}단계 오른다 (1/24 → ${move.critBoost >= 2 ? '1/2' : '1/8'}).`);
  }
  if (move.sureCrit) out.push(`${duringText(STATS.sureCritTicks)} 자신의 기술이 반드시 급소에 맞는다.`);

  // ---- 회복·흡수·반동 ----
  if (move.heal > 0) {
    const scale = STATS.healScale;
    if (move.env.weatherHeal) {
      out.push(`최대 HP 의 ${pct(0.5 * scale)} 를 회복한다 (쾌청이면 ${pct((2 / 3) * scale)}, 다른 날씨면 ${pct(0.25 * scale)}).`);
    } else if (move.env.healIn) {
      out.push(`최대 HP 의 ${pct(move.heal * scale)} 를 회복한다 (${WEATHER_INFO[move.env.healIn].ko}에서는 ${pct((2 / 3) * scale)}).`);
    } else out.push(`최대 HP 의 ${pct(move.heal * scale)} 를 회복한다.`);
  }
  if (move.drain > 0) out.push(`준 피해의 ${pct(move.drain)} 만큼 HP 를 회복한다.`);
  if (move.recoil > 0) out.push(`준 피해의 ${pct(move.recoil)} 만큼 자신도 피해를 입는다.`);
  if (move.selfDamage >= 1 && !move.switch.healWish) out.push('쓰고 나면 자신은 쓰러진다.');
  else if (move.selfDamage > 0 && move.selfDamage < 1) out.push(`쓰면 자신의 최대 HP 의 ${pct(move.selfDamage)} 를 잃는다.`);
  if (dealsFullDamage(move.id)) out.push('대가가 큰 기술이라 이 게임의 피해 배율을 받지 않고 원작 그대로의 피해를 준다.');

  // ---- 구속·지속 효과 ----
  if (move.trap === 'damage') {
    out.push(
      `맞은 상대를 ${duringText(moveTrapTicks(move))} 묶어 이동하지 못하게 하고, ${secs(STATS.trapDotTicks)}마다 최대 HP 의 ${frac(STATS.trapDamage)} 피해를 준다. 묶인 동안에는 스스로 교체하지 못한다.`,
    );
  } else if (move.trap === 'hold') {
    out.push(`상대를 ${duringText(moveTrapTicks(move))} 묶어 이동하지 못하게 한다. 묶인 동안에는 스스로 교체하지 못한다.`);
  } else if (attack && moveStyle(move) === 'bind') {
    out.push(`맞은 상대가 ${duringText(moveBindTicks(move))} 이동하지 못한다 (기술은 쓸 수 있다. 스스로 교체하지는 못한다).`);
  }
  if (move.leech) {
    out.push(
      `상대에게 씨앗을 심어 ${TURN()}마다 최대 HP 의 ${frac(STATS.leechDamage)} 을 빼앗고, 빼앗은 양의 ${pct(STATS.healScale)} 만큼 자기 쪽의 나와 있는 포켓몬이 회복한다. 상대가 교체해 나가면 풀리고, 풀타입에게는 심을 수 없다.`,
    );
  }
  if (move.salt) {
    out.push(
      `맞은 상대가 ${TURN()}마다 최대 HP 의 ${frac(STATS.saltDamage)} 을 잃는다 (강철·물타입은 2배). ${STATS.saltTurns}번 이어진다.`,
    );
  }
  if (move.regen > 0) {
    out.push(`${TURN()}마다 최대 HP 의 ${frac(move.regen * STATS.regenScale)} 을 회복한다 (교체해 나가면 풀린다).`);
  }
  if (move.frees) out.push('자신에게 걸린 구속·속박·씨뿌리기를 풀고, 자기 쪽에 깔린 설치기를 치운다.');

  // ---- 상태이상·랭크·HP 를 다루는 변화기 ----
  if (move.cureStatus) {
    out.push(
      move.cureStatus === 'all'
        ? '자신의 모든 상태이상을 고친다.'
        : `자신의 ${move.cureStatus.map((ailment) => AILMENT_INFO[ailment].ko).join('·')} 상태를 고친다.`,
    );
  }
  if (move.copyStages) out.push('상대의 랭크 변화를 그대로 복사한다 (올라간 랭크도 내려간 랭크도 그대로 받는다).');
  if (move.invertStages) out.push('상대의 랭크 변화를 뒤집는다 (+2 는 -2 가 된다).');
  if (move.clearStages) out.push('맞은 상대의 랭크 변화를 전부 되돌린다.');
  if (move.painSplit) out.push('둘의 남은 HP 를 평균으로 맞춘다 (내 HP 가 적으면 회복하고, 많으면 상대가 회복한다).');

  out.push(...envSentences(move), ...itemSentences(move), ...switchSentences(move));

  if (move.stages.length > 0) {
    out.push(
      isPermanentSpan(STATS.stageTicks)
        ? '(랭크 변화는 배틀이 끝날 때까지 풀리지 않는다. 교체해 나가면 풀린다.)'
        : `(랭크 변화는 ${secs(STATS.stageTicks)} 뒤 풀리고, 교체해 나가도 풀린다.)`,
    );
  }
  if (out.length === 0) {
    if (!attack) return move.descKo ?? move.desc;
    // 원작의 부가효과를 하나도 옮기지 못한 기술은 그렇다고 적는다 (목록에 '부가효과 일부 미구현' 표시도 붙는다).
    return move.partial ? '추가 효과 없음 (원작의 부가효과는 이 게임에 구현되지 않았다).' : '추가 효과 없음.';
  }
  return out.join(' ');
}
