// 아르바이트 규칙 (2026-10-20, 자료/ui/아르바이트/아르바이트 시스템.txt + 사용자 결정). 화면은 src/ui/partTimeScreen.ts.
// - 결과·수당: 대실패 10% 300G / 실패 10% 500~570G / 성공 60% 1,000~1,300G / 대성공 20% 1,500~1,800G (10G 단위)
//   2026-10-30 사용자: 결과마다 기본급(최소값)을 둬 아르바이트로 턴을 날렸다는 느낌이 없게 (예전 대실패 0 · 실패 80~150 · 성공 300~600 · 대성공 900~1,200).
//   흔들림 폭은 예전과 같고, 우대 타입·경력 업그레이드·주간 경제 배율은 지금처럼 이 금액에 곱한다.
// - 성공률은 포켓몬(레벨·등급·타입)과 상관없다. 바뀌는 것은 업그레이드 '기술'(레벨마다 성공 +5%, 실패·대실패에서 반씩 뺌, 성공 최대 80%)뿐이다.
//   우대 타입은 성공률이 아니라 시급 +20% (partTimeUpgrades.ts partTimeWageBonus).
// - 5초 동안 1초에 한 줄씩 5줄. 결과는 시작할 때 정해 두고 실패 문구 수를 맞춘다: 대성공 0 / 성공 1~2 / 실패 3 / 대실패 4~5
// - 턴: 결과 창을 닫을 때 main.ts 가 advanceTime 으로 한 번 넘기고 돈을 넣는다 (시작 전에 그만두면 턴 없음).
import type { RosterEntry } from '../assets/roster';
import type { CareerSaveV1 } from '../shared/types';
import { josa } from '../ui/battleFx';
import { withUpdatedAt } from './career';

export type PartTimeGrade = 'great' | 'good' | 'fail' | 'disaster';

export interface PartTimeJob {
  id: string;
  name: string;
  /** 우대 타입 (영문 키 대문자 시작, data/types.json — roster entry.types 와 같다) */
  preferred: string[];
  /** 문구: 보통(진행) · 좋은 일 · 실패. {이가}·{은는}·{을를}·{과와} 는 포켓몬 이름 + 받침에 맞는 조사 */
  lines: { normal: string[]; good: string[]; bad: string[] };
}

export const PART_TIME_LINE_COUNT = 5;

export const PART_TIME_GRADES: Record<PartTimeGrade, { label: string; min: number; max: number; color: string }> = {
  great: { label: '대성공!', min: 1500, max: 1800, color: '#ffb81c' },
  good: { label: '성공!', min: 1000, max: 1300, color: '#3fa7ff' },
  fail: { label: '실패...', min: 500, max: 570, color: '#8fa7c9' },
  disaster: { label: '대실패...', min: 300, max: 300, color: '#e0473a' },
};

/** 결과 순서 (확률을 누적할 때) */
const GRADE_ORDER: PartTimeGrade[] = ['great', 'good', 'fail', 'disaster'];

export function partTimeOdds(successBonus = 0): Record<PartTimeGrade, number> {
  const good = Math.min(0.8, 0.6 + Math.max(0, successBonus));
  const rest = Math.max(0, 1 - 0.2 - good) / 2;
  return { great: 0.2, good, fail: rest, disaster: rest };
}

export const PART_TIME_JOBS: PartTimeJob[] = [
  {
    id: 'power',
    name: '발전소',
    preferred: ['Electric', 'Steel', 'Fire'],
    lines: {
      normal: [
        '{이가} 계기판을 꼼꼼히 확인하고 있다.',
        '{이가} 발전기에 힘을 불어넣는다!',
        '{이가} 전선을 정리하고 있다.',
        '{이가} 터빈 옆을 순찰하고 있다.',
        '{이가} 냉각수 밸브를 돌렸다.',
        '{이가} 배전반 먼지를 털어 냈다.',
      ],
      good: [
        '{이가} 출력 기록을 갈아 치웠다!',
        '{이가} 고장 난 변압기를 고쳐 냈다!',
        '반장님이 {을를} 칭찬했다!',
        '{이가} 정전을 막아 냈다!',
      ],
      bad: [
        '{이가} 차단기를 내려 버렸다!',
        '{이가} 전선에 걸려 넘어졌다!',
        '{이가} 과부하를 일으켰다!',
        '{이가} 스파크에 깜짝 놀라 도망쳤다!',
        '{이가} 계기판 숫자를 잘못 읽었다!',
        '{이가} 꾸벅꾸벅 졸고 있다...',
      ],
    },
  },
  {
    id: 'construction',
    name: '공사현장',
    preferred: ['Fighting', 'Rock', 'Ground'],
    lines: {
      normal: [
        '{이가} 철근을 나르고 있다.',
        '{이가} 땅을 단단히 다지고 있다.',
        '{이가} 벽돌을 차곡차곡 쌓는다.',
        '{이가} 안전모를 고쳐 썼다.',
        '{이가} 시멘트를 섞고 있다.',
        '{이가} 비계 위를 조심조심 걷는다.',
      ],
      good: [
        '{이가} 커다란 바위를 한 번에 옮겼다!',
        '{이가} 하루 작업량을 반나절 만에 끝냈다!',
        '현장 소장이 {을를} 칭찬했다!',
        '{이가} 무너질 뻔한 벽을 받쳐 냈다!',
      ],
      bad: [
        '{이가} 벽돌을 떨어뜨렸다!',
        '{이가} 시멘트에 발이 빠졌다!',
        '{이가} 잘못된 벽을 부숴 버렸다!',
        '{이가} 공구를 잃어버렸다!',
        '{이가} 구덩이에 굴러떨어졌다!',
        '{이가} 점심시간에 너무 오래 쉬었다...',
      ],
    },
  },
  {
    id: 'delivery',
    name: '택배 서비스',
    preferred: ['Flying', 'Normal'],
    lines: {
      normal: [
        '{이가} 상자를 분류하고 있다.',
        '{이가} 주소를 확인하고 있다.',
        '{이가} 택배를 들고 달려간다.',
        '{이가} 초인종을 눌렀다.',
        '{이가} 송장을 붙이고 있다.',
        '{이가} 지도를 보며 길을 찾는다.',
      ],
      good: [
        '{이가} 지름길을 찾아냈다!',
        '{이가} 배송을 예정보다 빨리 끝냈다!',
        '손님이 {에게} 간식을 건넸다!',
        '{이가} 무거운 짐을 한 번에 옮겼다!',
      ],
      bad: [
        '{이가} 상자를 떨어뜨렸다!',
        '{이가} 엉뚱한 집에 배달했다!',
        '{이가} 길을 잃었다!',
        '{이가} 소나기를 맞아 상자가 젖었다!',
        '{이가} 개에게 쫓겨 달아났다!',
        '{이가} 송장을 바꿔 붙였다!',
      ],
    },
  },
  {
    id: 'center',
    name: '포켓몬센터',
    preferred: ['Fairy', 'Grass', 'Water'],
    lines: {
      normal: [
        '{이가} 접수처를 정리하고 있다.',
        '{이가} 회복 머신을 닦고 있다.',
        '{이가} 몬스터볼을 쟁반에 올렸다.',
        '{이가} 손님을 안내하고 있다.',
        '{이가} 붕대를 정리하고 있다.',
        '{이가} 침대 시트를 갈았다.',
      ],
      good: [
        '{이가} 지친 포켓몬을 다정하게 돌봐 주었다!',
        '손님이 {을를} 칭찬했다!',
        '{이가} 간호사님의 일을 척척 도왔다!',
        '{이가} 울던 아이를 달래 주었다!',
      ],
      bad: [
        '{이가} 약품을 엎질렀다!',
        '{이가} 몬스터볼을 바꿔 돌려주었다!',
        '{이가} 회복 머신 버튼을 잘못 눌렀다!',
        '{이가} 대기실에서 잠들어 버렸다...',
        '{이가} 붕대에 칭칭 감겼다!',
        '{이가} 접수 명단을 잃어버렸다!',
      ],
    },
  },
  {
    id: 'pharmacy',
    name: '약제실',
    preferred: ['Bug', 'Poison'],
    lines: {
      normal: [
        '{이가} 약초를 빻고 있다.',
        '{이가} 약병에 이름표를 붙인다.',
        '{이가} 저울 눈금을 읽고 있다.',
        '{이가} 시약을 조심스럽게 섞는다.',
        '{이가} 약장을 정리하고 있다.',
        '{이가} 해독제를 병에 담는다.',
      ],
      good: [
        '{이가} 새 약 조합을 찾아냈다!',
        '{이가} 해독제를 완벽하게 만들었다!',
        '약사님이 {을를} 칭찬했다!',
        '{이가} 상한 약초를 미리 골라냈다!',
      ],
      bad: [
        '{이가} 약병을 깨뜨렸다!',
        '{이가} 시약을 잘못 섞어 연기가 났다!',
        '{이가} 약초 냄새에 재채기를 했다!',
        '{이가} 이름표를 바꿔 붙였다!',
        '{이가} 저울을 엎었다!',
        '{이가} 수상한 약을 맛보고 쓰러졌다!',
      ],
    },
  },
  {
    id: 'haunt',
    name: '심령스팟',
    preferred: ['Ghost', 'Dark', 'Psychic'],
    lines: {
      normal: [
        '{이가} 촛불을 하나씩 밝힌다.',
        '{이가} 어두운 복도를 살피고 있다.',
        '{이가} 이상한 소리에 귀를 기울인다.',
        '{이가} 부적을 붙이고 있다.',
        '{이가} 손님에게 길을 안내한다.',
        '{이가} 낡은 거울을 닦고 있다.',
      ],
      good: [
        '{이가} 장난꾸러기 유령을 달래 주었다!',
        '{이가} 손님을 깜짝 놀라게 해 큰 인기를 끌었다!',
        '{이가} 숨겨진 방을 찾아냈다!',
        '관장님이 {을를} 칭찬했다!',
      ],
      bad: [
        '{이가} 그림자에 놀라 도망쳤다!',
        '{이가} 촛불을 모두 꺼뜨렸다!',
        '{이가} 부적을 거꾸로 붙였다!',
        '{이가} 손님보다 먼저 비명을 질렀다!',
        '{이가} 출구를 잃어버렸다!',
        '{이가} 유령에게 홀려 멍하니 서 있다...',
      ],
    },
  },
  {
    id: 'polar',
    name: '극지 탐험',
    preferred: ['Ice', 'Dragon'],
    lines: {
      normal: [
        '{이가} 눈길을 헤치고 나아간다.',
        '{이가} 얼음 두께를 재고 있다.',
        '{이가} 텐트를 단단히 고정했다.',
        '{이가} 썰매를 끌고 있다.',
        '{이가} 기온을 기록하고 있다.',
        '{이가} 눈보라 너머를 살핀다.',
      ],
      good: [
        '{이가} 희귀한 얼음 결정을 발견했다!',
        '{이가} 눈보라 속에서 길을 찾아냈다!',
        '탐험대장이 {을를} 칭찬했다!',
        '{이가} 조난자를 구해 냈다!',
      ],
      bad: [
        '{이가} 얼음에 미끄러졌다!',
        '{이가} 크레바스에 빠질 뻔했다!',
        '{이가} 장비를 눈 속에 떨어뜨렸다!',
        '{이가} 추위에 덜덜 떨고 있다...',
        '{이가} 눈사태에 휩쓸렸다!',
        '{이가} 텐트를 날려 보냈다!',
      ],
    },
  },
];

export function jobById(id: string): PartTimeJob | undefined {
  return PART_TIME_JOBS.find((job) => job.id === id);
}

/** 포켓몬 타입 중 하나라도 우대 타입이면 true */
export function isPreferred(entry: RosterEntry, job: PartTimeJob): boolean {
  return entry.types.some((type) => job.preferred.includes(type));
}

/** {이가}·{은는}·{을를}·{과와}·{에게} 를 이름 + 조사로 바꾼다 */
export function fillLine(template: string, name: string): string {
  return template
    .replace(/\{(이가|은는|을를|과와)\}/g, (_m, pair: '이가' | '은는' | '을를' | '과와') => josa(name, pair))
    .replace(/\{에게\}/g, `${name}에게`);
}

export interface PartTimeLine {
  text: string;
  /** 실패 문구인지 */
  bad: boolean;
  /** 좋은 일 문구인지 */
  good: boolean;
}

export interface PartTimeRoll {
  grade: PartTimeGrade;
  money: number;
  lines: PartTimeLine[];
}

/** 결과별 실패 문구 수 (5줄 중) */
export function badCountFor(grade: PartTimeGrade, rng: () => number): number {
  if (grade === 'great') return 0;
  if (grade === 'good') return 1 + Math.floor(rng() * 2); // 1~2
  if (grade === 'fail') return 3;
  return 4 + Math.floor(rng() * 2); // 4~5
}

function pickGrade(successBonus: number, r: number): PartTimeGrade {
  const odds = partTimeOdds(successBonus);
  let acc = 0;
  for (const grade of GRADE_ORDER) {
    acc += odds[grade];
    if (r < acc) return grade;
  }
  return 'disaster';
}

/** 겹치지 않게 n 개 뽑는다 (모자라면 있는 만큼) */
function sample<T>(list: T[], n: number, rng: () => number): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}

/**
 * 결과를 정하고 그 결과에 맞는 5줄을 만든다. rng 첫 값이 결과를 정한다 (probe 가 경계를 확인).
 * 대성공은 좋은 일 2줄(+ 보통), 성공은 좋은 일 1줄 + 실패 1~2줄, 실패·대실패는 실패 3 / 4~5줄 + 보통.
 */
export function rollPartTime(job: PartTimeJob, _entry: RosterEntry, name: string, rng: () => number = Math.random, successBonus = 0): PartTimeRoll {
  const grade = pickGrade(successBonus, rng());
  const { min, max } = PART_TIME_GRADES[grade];
  const money = min + Math.round((rng() * (max - min)) / 10) * 10;
  const bad = badCountFor(grade, rng);
  const goodCount = grade === 'great' ? 2 : grade === 'good' ? 1 : 0;
  const goodN = Math.min(goodCount, PART_TIME_LINE_COUNT - bad);
  const normalN = PART_TIME_LINE_COUNT - bad - goodN;
  const lines: PartTimeLine[] = [
    ...sample(job.lines.bad, bad, rng).map((text) => ({ text: fillLine(text, name), bad: true, good: false })),
    ...sample(job.lines.good, goodN, rng).map((text) => ({ text: fillLine(text, name), bad: false, good: true })),
    ...sample(job.lines.normal, normalN, rng).map((text) => ({ text: fillLine(text, name), bad: false, good: false })),
  ];
  return { grade, money, lines: sample(lines, lines.length, rng) };
}

/** 번 돈을 넣은 세이브 (턴은 main.ts 가 넘긴다) */
export function applyPartTime(career: CareerSaveV1, money: number): CareerSaveV1 {
  return withUpdatedAt({ ...career, player: { ...career.player, money: Math.max(0, Math.floor(career.player.money + money)) } });
}
