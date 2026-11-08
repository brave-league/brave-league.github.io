// 전투 전에 포켓몬에게 내리는 작전 지시. 세 축(거리·기술 선택·태도)에서 하나씩 고른다.
// 작전은 AI 의 선택만 기울인다. 능력치나 배틀 규칙은 바꾸지 않는다.
// 전부 기본값(DEFAULT_TACTICS)이면 AI 는 작전이 없을 때와 똑같이 움직인다.

export type RangeTactic = 'auto' | 'close' | 'far';
export type MoveTactic = 'auto' | 'quick' | 'big' | 'boost' | 'debuff' | 'heal' | 'setup';
export type StanceTactic = 'normal' | 'careful';

export interface Tactics {
  /** 쿨타임 동안 상대와 유지하는 거리와, 근거리·원거리 기술 중 어느 쪽을 선호하는지 */
  range: RangeTactic;
  /** 어떤 기술을 먼저 고르는지 */
  moves: MoveTactic;
  /** 얼마나 조심스럽게 들어가는지 */
  stance: StanceTactic;
  /**
   * 시작 기술 (2026-11-03 사용자): 배틀에서 처음 시전할 기술의 id. null 이면 맡김.
   * 첫 시전에만 쓰고 그 뒤로는 영향이 없다. 배운 기술에 없거나 지금 쓸 수 없으면 무시한다 (ai.ts 의 openerIndex).
   */
  opener: string | null;
  /**
   * 출전 시 자동 메가진화 (2026-11-08 사용자): 메가스톤을 지닌 이 포켓몬이 나오면 바로 메가진화한다.
   * 사람이 조작하는 쪽도 버튼을 누르지 않아도 되고, AI 쪽은 상성 판단(teamAi chooseMega) 없이 바로 한다.
   * 한 배틀에 한 번뿐인 메가진화는 그대로 — 먼저 나온 다른 포켓몬이 이미 썼으면 하지 않는다 (game.ts).
   */
  autoMega: boolean;
}

export const DEFAULT_TACTICS: Tactics = { range: 'auto', moves: 'auto', stance: 'normal', opener: null, autoMega: false };

interface Option<T extends string> {
  id: T;
  /** 선택 화면의 버튼 이름 */
  label: string;
  /** 배틀 화면 등 좁은 곳에 쓰는 짧은 이름 */
  short: string;
  /** 고르면 어떻게 움직이는지 */
  hint: string;
}

interface Axis<T extends string> {
  label: string;
  options: Array<Option<T>>;
}

/** 축별 선택지. 각 축의 첫 번째가 기본값이다. */
export const TACTIC_AXES: { range: Axis<RangeTactic>; moves: Axis<MoveTactic>; stance: Axis<StanceTactic> } = {
  range: {
    label: '거리',
    options: [
      { id: 'auto', label: '맡김', short: '', hint: '쓰려는 기술에 맞춰 알아서 거리를 잡습니다.' },
      {
        id: 'close',
        label: '붙어서 싸워',
        short: '붙어서',
        hint: '쿨타임 중에도 멀리 물러나지 않고 상대 가까이에서 돌며, 접촉기를 먼저 씁니다.',
      },
      {
        id: 'far',
        label: '거리를 벌려',
        short: '벌려서',
        hint: '쿨타임 동안 멀찍이 물러나 있고, 떨어져서 쏘는 기술을 먼저 씁니다.',
      },
    ],
  },
  moves: {
    label: '기술 선택',
    options: [
      { id: 'auto', label: '맡김', short: '', hint: '그때그때 가장 이득인 기술을 고릅니다.' },
      {
        id: 'quick',
        label: '빠른 공격',
        short: '빠른 공격',
        hint: '쿨타임이 짧고 발동이 빠른 기술 위주로, 준비되는 대로 바로 씁니다.',
      },
      {
        id: 'big',
        label: '큰 기술 위주',
        short: '큰 기술',
        hint: '가장 센 기술을 고집합니다. 쿨타임 중이면 약한 기술로 때우지 않고 잠깐 기다립니다.',
      },
      {
        id: 'boost',
        label: '랭크업 우선',
        short: '랭크업',
        hint: '틈이 나면 자신의 능력치를 올리는 변화기부터 씁니다.',
      },
      {
        id: 'debuff',
        label: '디버프 우선',
        short: '디버프',
        hint: '틈이 나면 상대의 능력치를 내리거나 상태이상을 거는 기술부터 씁니다.',
      },
      {
        id: 'heal',
        label: '회복기 우선',
        short: '회복',
        hint: 'HP 가 조금만 줄어도 회복기를 쓰고, HP 를 빨아들이는 기술을 선호합니다.',
      },
      // 2026-10-27 사용자 지시: 날씨·밟는 류(스텔스록·압정 등)·필드를 까는 기술. 이미 깔려 있으면 서두르지 않는다.
      {
        id: 'setup',
        label: '설치기 우선',
        short: '설치기',
        hint: '날씨·필드나 상대 쪽 설치기(스텔스록·압정 등)가 아직 없으면 그 기술부터 씁니다.',
      },
    ],
  },
  stance: {
    label: '태도',
    options: [
      { id: 'normal', label: '보통', short: '', hint: '기술이 준비되면 바로 들어갑니다.' },
      {
        id: 'careful',
        label: '신중하게',
        short: '신중',
        hint: '자신의 쿨타임 동안에는 상대의 손이 닿지 않게 더 물러나 있고, 변화기는 틈이 넉넉할 때만 씁니다. HP 가 낮으면 거리를 두고 회복을 먼저 봅니다.',
      },
    ],
  },
};

/**
 * 작전이 AI 에 주는 수치. (ai.ts 가 읽는다.)
 * 점수 배율은 "같은 값이면 이쪽을 고른다" 정도의 기울기이고, 상성이나 위력 차이가 크면 뒤집히지 않는다.
 */
export const TACTIC_TUNING = {
  // ---- 거리 ----
  /**
   * 붙어서 싸워: 쿨타임 동안 유지하는 거리 (px). 기본은 STATS.keepDistance(240).
   * 어중간하게 가까우면(120~200) 상대의 근접기 사거리 끝에 서게 되어 손해만 본다. 아예 바짝 붙는다.
   */
  closeDistance: 80,
  /**
   * 거리를 벌려: 쿨타임 동안 유지하는 거리 (px). 원거리 기술의 사거리(STATS.rangedRange 330)를
   * 넘기면 상대만 다가와야 쏠 수 있게 되어 일방적으로 유리해지므로 그 안쪽으로 둔다.
   */
  farDistance: 300,
  /** 선호하는 사거리의 기술 점수 배율 / 반대쪽 배율 */
  rangeFavor: 1.2,
  rangeDisfavor: 0.85,

  // ---- 기술 선택 ----
  /** 빠른 공격: 쿨타임이 가장 짧은(5초) 기술의 점수 배율. 그보다 길수록 여기서 깎인다 */
  quickBonus: 1.15,
  /** 빠른 공격: 모았다 쓰는 기술·쓰고 쉬는 기술의 점수 배율 */
  quickSlowPenalty: 0.6,
  /**
   * 빠른 공격: 기술이 준비됐을 때 틱마다 쓰기 시작할 확률 (기본 AI 는 0.35 라 평균 0.05초쯤 머뭇거린다).
   * 1 이면 맞교환에서 거의 항상 먼저 때려서 이 작전만 일방적으로 유리해진다.
   */
  quickEagerness: 0.6,
  /** 큰 기술 위주: 가장 센 기술의 쿨타임을 이만큼까지 기다린다 (틱). 기본은 30 */
  bigWaitTicks: 150,
  /** 큰 기술 위주: 위력이 높을수록 점수를 더 준다. 배율 = 1 + 위력 ÷ 이 값 */
  bigPowerScale: 150,
  /** 큰 기술 위주: 모았다 쓰는 기술·쓰고 쉬는 기술의 감점을 없앤다 (기본 감점의 역수) */
  bigChargeBonus: 1.3,
  /**
   * 랭크업 우선: 자신의 랭크를 올리는 변화기의 점수 배율.
   * 높이면 그만큼 공격할 시간을 변화기에 쓰게 되어, 1.6 이면 같은 포켓몬 상대 승률이 44% 로 떨어진다.
   */
  boostFavor: 1.35,
  /**
   * 디버프 우선: 상대를 약하게 하는 변화기의 점수 배율. 이런 기술은 기본 점수가 낮아서
   * 랭크업과 같은 배율로는 고르는 횟수가 거의 늘지 않는다.
   */
  debuffFavor: 2.5,
  /** 디버프 우선: 상대를 약하게 하는 부가효과가 있는 공격기의 점수 배율 */
  debuffAttackFavor: 1.15,
  /**
   * 설치기 우선: 필드에 아직 없는 날씨·필드·상대 쪽 설치기를 까는 기술의 점수 바닥값과 배율.
   * 바닥값은 보통 공격기 한 번의 가치보다 높게 잡아 먼저 쓰게 한다 (아주 센 공격이 있으면 그쪽이 이길 수 있다).
   */
  setupFloor: 0.6,
  setupFavor: 1.5,
  /**
   * 기본 작전: 잃은 HP 가 이 비율을 넘으면 회복기를 고려한다 (2026-10-30 사용자: 0.5 → 0.3 = HP 70% 아래).
   * 예전 0.5(HP 50% 아래)면 판이 거의 끝나 갈 때라 한 판에 0.13번만 썼다. 같은 포켓몬끼리 4번째 칸 HP회복 vs 박치기
   * 승률 0.5 → 32%, 0.4 → 36%, 0.3 → 36~43%, 0.2 → 35% (너무 일찍 쓰면 낭비) (검증기록/probe/residual-balance).
   */
  autoHealThreshold: 0.3,
  /** 회복기 우선: 잃은 HP 가 이 비율을 넘으면 회복기를 쓴다 (2026-10-30: 0.35 → 0.2, 기본·신중하게보다 먼저 회복) */
  healThreshold: 0.2,
  /**
   * 회복기 우선 = 회복형 운영 (2026-10-30 사용자): 지속 피해를 먼저 걸고(맹독·독·화상·씨뿌리기·소금절이),
   * 지속 회복(아쿠아링·뿌리박기)을 먼저 깔고, 틈이 보이면 HP 가 조금만 줄어도 회복한다.
   * stallDotFavor: 상대에게 아직 없는 지속 피해를 거는 기술의 점수 배율 · stallRegenFavor: 지속 회복기의 점수 배율
   * healOpeningThreshold: 틈(상대가 기술을 쓴 직후 등)이면 잃은 HP 가 이만큼만 넘어도 회복기를 먼저 쓴다
   */
  stallDotFavor: 3,
  stallRegenFavor: 3,
  healOpeningThreshold: 0.15,
  /**
   * 회복형 운영이 회복할 틈을 만드는 법 (2026-10-30 사용자): 잃은 HP 가 healThreshold 를 넘고 회복기가 준비됐으면
   *  - 방어로 막은 뒤 guardHealWindow 틱 안이거나, 끊기지 않을 틈이면 바로 회복한다
   *  - 잃은 HP 가 stallRiskHeal 을 넘으면 끊길 위험이 있어도 회복을 시도한다
   *  - 그 밖에는 stallBackOffDistance 까지 물러나 틈을 만든다
   */
  guardHealWindow: 45,
  stallRiskHeal: 0.5,
  stallBackOffDistance: 360,
  /** 회복기 우선: 회복기의 점수 배율과, HP 를 빨아들이는 공격기의 점수 배율 */
  healFavor: 1.25,
  drainFavor: 1.2,

  // ---- 태도 ----
  /**
   * 신중하게: 내 기술은 아직 쿨타임인데 상대는 바로 때릴 수 있을 때, 이 거리까지 물러나 있는다 (px).
   * 쿨타임 중에 공짜로 맞는 것을 줄인다.
   * (기술이 준비됐는데도 상대의 빈틈을 기다리게 하는 방식은 넣지 않았다. 이 게임은 먼저 때리는 쪽이
   * 맞교환을 이겨서, 0.3초만 기다려도 같은 포켓몬 상대 승률이 35% 까지 떨어진다.)
   */
  carefulThreatDistance: 310,
  /** 신중하게: 변화기를 쓸 틈을 이만큼 더 넉넉하게 본다 (발동 시간에 곱한다) */
  carefulCastMargin: 1.3,
  /** 신중하게: HP 가 이 비율 아래면 거리를 두고 회복을 먼저 본다 */
  carefulLowHp: 1 / 3,
  carefulLowHpDistance: 340,
  /** 신중하게: 잃은 HP 가 이 비율을 넘으면 회복기를 고려한다 (2026-10-30: 0.4 → 0.25, 기본 작전 0.3 보다 먼저) */
  carefulHealThreshold: 0.25,
};

/** 세이브에서 읽은 작전을 안전하게 다듬는다. 없는 값·모르는 값은 기본값으로 돌린다. */
export function normalizeTactics(value: Partial<Tactics> | null | undefined): Tactics {
  return {
    range: pickTactic('range', value?.range),
    moves: pickTactic('moves', value?.moves),
    stance: pickTactic('stance', value?.stance),
    opener: typeof value?.opener === 'string' && value.opener ? value.opener : null,
    autoMega: value?.autoMega === true,
  };
}

/** 축의 선택지에 있는 값이면 그대로, 아니면 기본값 */
function pickTactic<A extends keyof typeof TACTIC_AXES>(axis: A, id: string | undefined): Tactics[A] {
  const options = TACTIC_AXES[axis].options as Array<{ id: string }>;
  return (options.some((option) => option.id === id) ? id : DEFAULT_TACTICS[axis]) as Tactics[A];
}

/** 메가진화 선택지 (작전 팝업·포켓몬 목록 작전 편집). 첫 번째가 기본값 */
export const AUTO_MEGA_OPTIONS: Array<{ id: boolean; label: string; hint: string }> = [
  { id: false, label: '버튼으로', hint: '배틀 중 메가진화 버튼을 눌렀을 때 메가진화합니다.' },
  {
    id: true,
    label: '출전 시 자동',
    hint: '메가스톤을 지니고 나오면 바로 메가진화합니다. 메가진화는 한 배틀에 한 번이라, 먼저 다른 포켓몬이 했으면 하지 않습니다.',
  },
];

/** 기본값이 아닌 작전만 짧게 이어 붙인다 (예: "붙어서 · 큰 기술 · 신중"). 전부 기본이면 빈 문자열 */
export function tacticsLabel(tactics: Tactics): string {
  const parts = [
    TACTIC_AXES.range.options.find((o) => o.id === tactics.range)?.short,
    TACTIC_AXES.moves.options.find((o) => o.id === tactics.moves)?.short,
    TACTIC_AXES.stance.options.find((o) => o.id === tactics.stance)?.short,
    tactics.autoMega ? '자동 메가' : '',
  ];
  return parts.filter(Boolean).join(' · ');
}
