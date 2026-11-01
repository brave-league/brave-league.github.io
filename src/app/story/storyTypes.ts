// 스토리 데이터 형식 (2026-10-25, 자료/계획/튜토리얼2.txt).
// 스토리 하나 = 발동 조건 + 단계(스텝) 목록. 개발자 모드 '스토리 생성기'가 public/assets/data/stories.json 에 저장하고,
// 게임은 src/app/story/storyRunner.ts 가 단계를 하나씩 재생한다.
// 단계는 모두 kind 로 구분한다. 새 단계를 넣으면 STEP_KINDS(이 파일)와 storyRunner·storyEditor 를 함께 고친다.

/** 하루의 때 */
export type StoryPeriod = '낮' | '황혼' | '밤';
export type StorySeason = '봄' | '여름' | '가을' | '겨울';
export type StoryRank = '주니어' | '슈퍼' | '하이퍼' | '마스터' | '브레이브' | '챔피언';

/**
 * 발동 시점.
 * - home: 목장이 보이고 다른 창·팝업이 없을 때 (조건을 만족하면 바로)
 * - dayStart: 하루 시작 — 그날 목장이 조용하고 조건이 맞는 첫 순간 (목장 스토리보다 먼저).
 *   2026-10-26: 예전엔 '날이 바뀐 뒤 처음 한 번'만 봐서, 그때 조건(뉴스를 닫은 뒤 등)이 안 맞으면 그날 사라졌다.
 * - event: 게임 코드가 이름으로 부를 때만 (예: 'new-game' — 스타터를 고른 직후, 전투 튜토리얼 시험 ·
 *   'brave-champion' — 브레이브 리그 결승 1위 시상식을 닫은 직후, 엔딩 크레딧)
 * - manual: 자동으로 발동하지 않는다 (생성기 미리보기·다른 스토리에서만)
 */
export type StoryTiming = 'home' | 'dayStart' | 'event' | 'manual';

export type StoryPhase = '프리시즌' | '정규시즌';

export interface StoryTrigger {
  timing: StoryTiming;
  /** timing 이 event 일 때 이름 */
  event?: string;
  /** 이 등급들 중 하나일 때 (비우면 모두) */
  ranks?: StoryRank[];
  /** 이 계절들 중 하나일 때 (비우면 모두) */
  seasons?: StorySeason[];
  /** 프리시즌(봄·가을)·정규시즌(여름·겨울) 중 하나일 때 (비우면 모두, 2026-10-27) */
  phases?: StoryPhase[];
  /** 년차 범위 (비우면 모두) */
  yearMin?: number | null;
  yearMax?: number | null;
  /** 날 범위 (계절 안의 날, 비우면 모두) */
  dayMin?: number | null;
  dayMax?: number | null;
  /** 요일들 중 하나일 때 ('월'…'일', 비우면 모두) */
  weekdays?: string[];
  /** 때들 중 하나일 때 (비우면 모두) */
  periods?: StoryPeriod[];
  /** 마지막 승급 뒤 이만큼 날이 지난 뒤 (0 = 승급한 날부터) */
  daysAfterPromotion?: number | null;
  /** 다른 스토리를 끝낸 뒤 이만큼 날이 지난 뒤 */
  afterStory?: { id: string; days: number } | null;
  /** 가진 돈 이상 */
  moneyMin?: number | null;
  /** 목장 포켓몬 수 이상 */
  partyMin?: number | null;
  /** 세이브 flags 조건 (key 가 value 와 같을 때). value 를 비우면 '켜져 있을 때' */
  flag?: { key: string; value?: string } | null;
  /** 이 스토리를 모두 끝냈어야 한다 */
  requires?: string[];
  /** 이번 주 뉴스를 닫은 뒤에만 (2026-10-26, 훈련 튜토리얼: 봄 1일 뉴스 뒤) */
  newsSeen?: boolean;
}

/**
 * 게임 상태 확인 스텝이 변수에 넣는 값 (2026-10-26).
 * - explored: 탐험을 한 번이라도 보냈거나 지금 탐험 중이면 yes
 * - canExplore: 지금 탐험을 보낼 수 있는 목장 포켓몬이 있으면 yes (이미 탐험 중이면 no)
 * - canTrain: 지금 훈련·경기에 나갈 수 있는 목장 포켓몬이 있으면 yes
 * - partyCount: 목장 포켓몬 수 (숫자)
 */
export type StoryCheckKind = 'explored' | 'canExplore' | 'canTrain' | 'partyCount';

/** 대사 한 줄에서 쓸 수 있는 글자 치환 (storyData.ts renderText)
 *  {플레이어} {스타터} {상대} {아이템} {var:이름} 그리고 조사 (이)가 (을)를 (은)는 (과)와 (으)로 (아)야 */
export interface StoryMon {
  /** roster key (예: '0129') */
  species: string;
  level: number;
  /** 성격 id (adamant 등). 비우면 무작위 */
  nature: string;
  /** 특성 id. 비우면 첫 특성 */
  ability: string;
  /** 기술 id 목록. 비우면 그 레벨 기술 */
  moves: string[];
  /** 지닌 도구 id */
  item: string | null;
  /** 개체값: 숫자 하나(0~31)면 6칸 모두 그 값 */
  iv: number;
  gender: 'male' | 'female' | null;
  shiny: boolean;
}

export type StoryUntil =
  /** 가이드 대상 버튼을 누르면 */
  | { kind: 'click' }
  /** 이 선택자가 화면에 생기면 */
  | { kind: 'appear'; selector: string }
  /** 이 선택자가 사라지면 */
  | { kind: 'gone'; selector: string }
  /** 이 선택자가 화면 안(1280×720)에 들어오면 (목장 지도 끌기 등) */
  | { kind: 'inView'; selector: string }
  /** 게임이 이 이름의 사건을 알리면 (storyRunner STORY_EVENTS) */
  | { kind: 'event'; event: string }
  /** 목장이 보이고 다른 창·팝업이 모두 닫히면 */
  | { kind: 'home' };

/** 스토리가 켜 두는 예외 규칙 (스토리가 끝나면 모두 꺼진다) */
export interface StoryRules {
  /** 배틀·아르바이트 부상 판정 없음 */
  noInjury: boolean;
  /** 포켓몬센터 회복이 턴을 쓰지 않음 */
  healNoTurn: boolean;
  /** 사파리존에서 들어갈 수 있는 맵 id (비우면 제한 없음) */
  safariMap: string;
  /** 사파리 출현 포켓몬 고정 (roster key, 비우면 기본) */
  safariSpecies: string[];
  /** 사파리 첫 포획 확정 */
  safariFirstCatch: boolean;
  /** 사파리 퇴장 버튼 잠금 (볼을 다 쓰면 스토리가 데리고 나온다) */
  safariExitLocked: boolean;
  /** 카지노 판돈을 대신 내 준다 (G, 0 = 없음). 지면 잃지 않고 이기면 배당을 받는다 */
  arenaSponsor: number;
  /** 판돈을 내 주는 사람 이름 (결과창에 '판돈은 ○○의 돈') */
  arenaSponsorName: string;
  /** 프리배틀에서 고를 수 있는 단계 id (비우면 제한 없음) */
  freeBattleTier: string;
  /** 배틀 항복 버튼 숨김 */
  noSurrender: boolean;
}

/** facility = 시설(울타리, 가방), furniture = 가구·바닥 타일(건축 모드 보관함) — 2026-10-27 */
export type StoryRewardKind = 'item' | 'money' | 'pokemon' | 'egg' | 'exp' | 'friendship' | 'fatigue' | 'facility' | 'furniture';

export interface StoryReward {
  kind: StoryRewardKind;
  /** item: 도구 id 또는 '@스타터타입도구' (스타터 첫 타입의 1.2배 도구) · facility: 울타리 아이템 id · furniture: 가구 id 또는 'floor:<테마>' */
  item?: string;
  /** item·money·exp·friendship·fatigue 의 양 (fatigue 는 음수면 회복) */
  amount?: number;
  /** pokemon: 받을 포켓몬 */
  mon?: StoryMon | null;
  /** exp·friendship·fatigue: 누구에게 ('starter' = 첫 파트너, 'party' = 목장 전원) */
  target?: 'starter' | 'party';
}

export interface StoryChoiceOption {
  /** 변수에 저장될 값 */
  value: string;
  label: string;
  /** 카드 아래 작은 글씨 (예: 난이도: 쉬움) */
  sub?: string;
  /** 카드 그림: 캐릭터 id (표정은 expression) */
  character?: string;
  expression?: string;
  /** 카드에 함께 보일 포켓몬 (정면 도트) */
  mon?: string;
  /** 고른 뒤 예/아니오로 한 번 더 묻는 글 (비우면 바로 확정) */
  confirm?: string;
}

/** 스텝 공통 */
interface StepBase {
  /** 고유 id (생성기가 붙인다) */
  id: string;
  /** 생성기 메모 (재생에는 쓰지 않는다) */
  note?: string;
}

export type StoryStep = StepBase &
  (
    /** 대사: 캐릭터(표정)·이름표·글. 클릭(Enter)으로 넘긴다 */
    | {
        kind: 'say';
        /** 캐릭터 id. '' 이면 그림 없이 이름표만, 'player' 면 플레이어 초상화 */
        speaker: string;
        expression?: string;
        /** 이름표를 바꿔 쓸 때 (비우면 캐릭터 이름) */
        name?: string;
        text: string;
        /** 대사가 뜰 때 함께 울릴 효과음 */
        sfx?: string;
        /** 대사가 뜰 때 바꿀 배경음 ('' = 그대로, 'stop' = 멈춤) */
        bgm?: string;
        /** 캐릭터가 화면을 흔들며 등장 등 */
        effect?: '' | 'shake' | 'jump' | 'flash';
      }
    /** 시스템 안내 상자 (그림 없음). 클릭으로 넘긴다 */
    | { kind: 'system'; text: string }
    /** 선택지 (cards = 탐험 UI 형식 카드, list = 버튼 목록). 고른 값은 variable 에 */
    | { kind: 'choice'; title: string; style: 'cards' | 'list'; variable: string; options: StoryChoiceOption[] }
    /**
     * 아이템 선택지 (2026-10-26): 도구 몇 개 중 하나를 고르면 그 도구를 받는다.
     * 고른 도구 id 는 variable 에(이름은 variable:label), 받기 팝업은 popup.
     */
    | {
        kind: 'itemChoice';
        title: string;
        style: 'cards' | 'list';
        variable: string;
        items: { item: string; qty: number; confirm?: string }[];
        popup: boolean;
      }
    /** 이동 표지 */
    | { kind: 'label'; name: string }
    /** 표지로 이동 */
    | { kind: 'goto'; label: string }
    /** 변수 값에 따라 이동 (같은 값이 없으면 otherwise, 그것도 비면 다음 스텝) */
    | { kind: 'branch'; variable: string; cases: { value: string; label: string }[]; otherwise?: string }
    /** 스토리 변수 */
    | { kind: 'setVar'; variable: string; value: string }
    /** 게임 상태를 확인해 변수에 넣는다 (yes/no 또는 숫자) — 변수로 분기와 함께 쓴다 */
    | { kind: 'check'; check: StoryCheckKind; variable: string }
    /** 세이브 flags (스토리 밖에서도 남는 값) */
    | { kind: 'flag'; key: string; value: string }
    /** 배경음 바꾸기 (bgm = 카테고리 id, 'stop' = 멈춤, 'home' = 목장) */
    | { kind: 'bgm'; bgm: string }
    /** 효과음 */
    | { kind: 'sfx'; sfx: string }
    /** 기다리기 */
    | { kind: 'wait'; ms: number }
    /** 암전(out)·밝아짐(in) */
    | { kind: 'fade'; mode: 'out' | 'in'; ms: number }
    /** 화면 효과 */
    | { kind: 'effect'; effect: 'shake' | 'flash' | 'flashWhite' }
    /**
     * 엔딩 크레딧 (2026-10-28, 브레이브 리그 우승 뒤): 검은 화면에 세피아 액자(스토리 장면 = 배경 + 인물 + 대사창)가
     * 한 장씩 아래에서 올라와 머물다 사라지고, 그동안 화면 아래로 포켓몬이 잡은 순서대로 왼쪽에서 걸어 나와 오른쪽으로
     * 사라진다. 그 뒤 글자 장면(제작·테스터…)을 한 장면씩 보여 준다. 오른쪽 위 [건너뛰기].
     * 끝나도 화면은 검은 채로 다음 스텝으로 (암전 막이 없으면 그대로 걷힌다).
     */
    | {
        kind: 'credits';
        /** 액자에 담을 장면 (순서대로) */
        scenes: StoryCreditScene[];
        /** 액자 모양 */
        frame: StoryCreditFrame;
        /** 그림 한 장이 가운데 머무는 시간 (ms). 포켓몬이 많으면 다 지나갈 때까지 늘어난다 */
        holdMs: number;
        /** 걸어 나올 포켓몬: all = 박스까지 전부 · party = 목장만 · none = 없음 (잡은 순서) */
        walkers: 'all' | 'party' | 'none';
        /** 글자 장면: 제목 한 줄 + 이름들 */
        sections: { title: string; names: string[] }[];
        /** 글자 장면 한 장의 시간 (ms) */
        textMs: number;
        /** 맨 끝 큰 글자 (기본 'THE END', '' = 없음) */
        endText?: string;
        /** 큰 글자가 다 보이는 시간 (ms, 앞뒤로 흐려지는 시간은 따로) */
        endMs?: number;
        /** 시작할 때 틀 배경음 ('' = 그대로) */
        bgm: string;
        /** 끝날 때(건너뛰기 포함) 배경음을 줄여 끄는 시간 (ms, 0 = 그대로 둠) */
        fadeOutMs: number;
      }
    /**
     * 배경: map = 배틀 맵 그림(public/assets/map/<이름>.png), image = assets 기준 그림,
     * home = 목장(스토리 배경을 걷는다), none = 검은 화면. dim 은 어둡게(0~1)
     */
    | { kind: 'scene'; scene: 'map' | 'image' | 'home' | 'none'; value?: string; dim?: number }
    /** 날짜 전환 연출 (검은 화면에 큰 글자 두 줄). day 를 비우면 지금 날 */
    | { kind: 'dateBanner'; season?: string; text: string }
    /** 날짜 바꾸기 (비운 칸은 그대로). label 은 요일 대신 보일 글자 ('' = 지우기) */
    | {
        kind: 'setDate';
        day?: number | null;
        period?: StoryPeriod | null;
        label?: string | null;
      }
    /** 다음 날 낮으로 넘기기 (날짜 전환 연출·리그 시뮬·뉴스 준비까지 평소처럼) */
    | { kind: 'nextDay' }
    /** 턴(때) 하나 넘기기 */
    | { kind: 'advanceTurn' }
    /**
     * 배틀. 상대 팀과 플레이어 출전(starter = 첫 파트너만, party = 목장 앞에서부터 count 마리).
     * 결과(win/lose/draw)는 variable 에. 결과창을 보여 주고 확인을 누르면 다음 스텝.
     */
    | {
        kind: 'battle';
        opponent: string;
        /** VS·결과에 보일 상대 그림 (캐릭터 id) */
        opponentCharacter?: string;
        team: StoryMon[];
        player: 'starter' | 'party';
        count: number;
        /** 배틀 맵 키 (비우면 지금 맵) */
        map?: string;
        /** 배틀 중 배경음 (비우면 리그 배틀) */
        bgm?: string;
        /** 이기면 경험치 */
        exp: boolean;
        /** 피로도·부상 없음 */
        noFatigue: boolean;
        /** 양쪽 모두 Lv.50 으로 맞춰 싸운다 (스토리 생성기 설정) */
        level50?: boolean;
        /** 친밀도 변화 (승 +10 / 패 -5) */
        friendship: boolean;
        variable: string;
        /**
         * 출전 선택 화면 (2026-10-26, 전투 튜토리얼): 있으면 VS 화면에서 pick 마리를 고른다.
         * rentals 는 그 배틀에만 쓰는 대여 포켓몬(세이브에 절대 들어가지 않는다). 스타터와 같은 종은 빼고 rentalCount 마리.
         */
        select?: StoryBattleSelect | null;
        /** 상대 첫 포켓몬을 내가 1번으로 고른 포켓몬에게 가장 유리한 타입으로 (나머지 순서는 그대로) */
        counterLead?: boolean;
        /** 상대 첫 포켓몬은 변화기만 쓴다 (교체 실습을 안전하게) */
        leadStatusOnly?: boolean;
        /**
         * false 면 배틀을 시작하자마자 다음 스텝으로 (배틀 중 대사·교체 실습). 끝나면 사건 battle-done(win/lose/draw).
         * 배틀 중 사건: battle-switch-ready(처음 교체 가능해짐) · battle-switched(내가 교체함).
         * 변수: @foeLead(상대 첫 포켓몬) · @counter(그 상대에게 유리한 내 벤치) · @counterSlot(그 벤치 번호 1~6)
         */
        wait?: boolean;
        /** 결과창 보이기 (기본 켬). 끄면 배틀이 끝나자마자 이어진다 */
        resultScreen?: boolean;
        /**
         * 판 수 (2026-10-26): 1 = 단판, 3 = 3판 2선, 5 = 5판 3선, 7 = 7판 4선. 과반을 먼저 이기면 끝.
         * 결과 변수에는 시리즈 결과, @game 에 마지막 판, @seriesWins/@seriesLosses 에 승패 수. 기다리지 않는 배틀은 단판.
         */
        games?: number;
      }
    /** 다른 스토리로 이어서 재생 (이 스토리는 끝난 것으로 적는다) */
    | { kind: 'chain'; story: string }
    /** 보상 지급 (popup 이면 '아이템 ○○을 획득했다!' 팝업) */
    | { kind: 'give'; reward: StoryReward; popup: boolean }
    /** 승급 팝업 (rank 로 실제 승급까지, promote 가 false 면 팝업만) */
    | { kind: 'promotion'; rank: StoryRank; promote: boolean }
    /**
     * 가이드: target 만 누를 수 있게 강조하고 나머지 입력은 막는다. text 는 화면 아래 안내.
     * until 을 비우면 target 을 누를 때까지. allow 는 더 눌러도 되는 곳, deny 는 막을 곳.
     */
    | {
        kind: 'guide';
        text: string;
        target: string;
        allow?: string[];
        deny?: string[];
        until?: StoryUntil | null;
        /** 강조 테두리 (기본 켬) */
        spotlight?: boolean;
        /** 이 시간(ms)이 지나면 그냥 넘어간다 (0·비움 = 끝까지 기다림) */
        timeoutMs?: number;
        /** 기다리는 동안 배틀 시간을 멈춘다 (교체 실습 등). 교체 끌기는 멈춘 채로도 된다 */
        freeze?: boolean;
      }
    /** 기다리기: until 이 될 때까지. allow 로 정한 곳만 누를 수 있다 (비우면 모두) */
    | { kind: 'waitFor'; text?: string; until: StoryUntil; allow?: string[]; deny?: string[]; timeoutMs?: number; freeze?: boolean }
    /** 예외 규칙 켜기/끄기 (스토리가 끝나면 모두 꺼진다) */
    | { kind: 'rule'; rules: Partial<StoryRules> }
    /** 목장 동물 생산품을 바로 준비 (튼튼밀크 등) */
    | { kind: 'ranchReady'; animal: 'miltank' | 'mareep' | 'porygon' }
    /** 체크포인트: 앱을 껐다 켜면 여기서 다시 시작. restore 는 그때 깔 화면 */
    | { kind: 'checkpoint'; name: string; restore: 'home' | 'scene' }
    /** 열린 창을 모두 닫고 목장으로 */
    | { kind: 'closeScreens' }
    /** 끝 (뒤의 스텝은 재생하지 않는다) */
    | { kind: 'end' }
  );

export type StoryStepKind = StoryStep['kind'];

/** 엔딩 크레딧 액자 모양 (2026-10-28) */
export type StoryCreditFrame = 'gold' | 'wood' | 'polaroid';

/** 엔딩 크레딧 액자 한 장 = 스토리 장면 하나 (배경 + 대사창 인물 + 대사). 모두 세피아로 보인다 */
export interface StoryCreditScene {
  /** 배경: map = 배틀 맵 그림(키), image = assets 기준 그림 경로, none = 검은 화면 */
  bg: 'map' | 'image' | 'none';
  bgValue: string;
  /** 대사창 인물 (캐릭터 id, '' = 없음, 'player' = 플레이어) · 표정 */
  speaker: string;
  expression: string;
  /** 이름표 (비우면 캐릭터 이름) */
  name: string;
  /** 대사 (비우면 대사창 없이 그림만 — 엔딩샷 등). {플레이어} 등 치환, 줄바꿈 = 다음 줄 */
  text: string;
}

/** 배틀 출전 선택 화면 (VS) */
export interface StoryBattleSelect {
  /**
   * 고를 포켓몬 (2026-10-26): rental = 스타터 + 대여 포켓몬(전투 튜토리얼) · party = 내 목장 포켓몬(친선전처럼).
   * party 는 입원·탐험·피로 100 은 못 고르고, 목장이 6마리를 넘으면 스쿼드(최대 6)부터 고른다. 결과는 세이브에 남는다.
   */
  source?: 'rental' | 'party';
  /** 화면 위 큰 제목 / 작은 글 */
  title: string;
  subtitle: string;
  /** 고를 마리 수 (party 면 최대 마리, 1~6) */
  pick: number;
  /** party 일 때 최소 마리 (비우면 1) */
  pickMin?: number;
  /** party 일 때 [기권하기] 버튼 (기본 켬). 기권하면 패배(시리즈면 남은 판 모두 패배), 변수 @forfeit = yes */
  allowForfeit?: boolean;
  /** 대여 후보 roster key (순서대로, 스타터를 함께 넣으면 스타터와 같은 종은 건너뜀) */
  rentals: string[];
  rentalCount: number;
  rentalLevel: number;
  /**
   * rental 일 때 첫 파트너도 고를 후보에 넣는다 (기본 켬). 끄면 대여 포켓몬만 (2026-10-26: 전투 튜토리얼은
   * 무엇을 골랐든 불·물·풀 대여 6마리). 끄면 스타터와 같은 종도 대여에 들어간다.
   */
  withStarter?: boolean;
}

export interface StoryDef {
  id: string;
  title: string;
  /** 꺼 두면 발동하지 않는다 (생성기 미리보기는 된다) */
  enabled: boolean;
  /** 높을수록 먼저 (같은 때 조건이 겹칠 때) */
  priority: number;
  /** once = 한 번만, repeat = 조건이 맞을 때마다 (하루 한 번) */
  repeat: 'once' | 'repeat';
  trigger: StoryTrigger;
  steps: StoryStep[];
}

export interface StoryFile {
  version: 1;
  stories: StoryDef[];
}

/** 캐릭터 목록 (public/assets/data/story_characters.json, 개발 서버가 폴더를 훑어 만든다) */
export interface StoryCharacter {
  /** 폴더 이름 = id (예: '오로라') */
  id: string;
  /** 이름표 (비우면 id) */
  name: string;
  /** 이름표 색 */
  color: string;
  /** 표정 이름 → 파일 이름 (public/assets/ui/story/characters/<id>/<파일>) */
  expressions: Record<string, string>;
}

export interface StoryCharacterFile {
  version: 1;
  characters: StoryCharacter[];
}

export const DEFAULT_RULES: StoryRules = {
  noInjury: false,
  healNoTurn: false,
  safariMap: '',
  safariSpecies: [],
  safariFirstCatch: false,
  safariExitLocked: false,
  arenaSponsor: 0,
  arenaSponsorName: '',
  freeBattleTier: '',
  noSurrender: false,
};

/** 생성기 목록·검증에 쓰는 스텝 종류 이름 (한국어) */
export const STEP_KINDS: { kind: StoryStepKind; ko: string; group: string }[] = [
  { kind: 'say', ko: '대사', group: '대화' },
  { kind: 'system', ko: '시스템 안내', group: '대화' },
  { kind: 'choice', ko: '선택지', group: '대화' },
  { kind: 'itemChoice', ko: '아이템 선택지', group: '대화' },
  { kind: 'scene', ko: '배경', group: '연출' },
  { kind: 'fade', ko: '암전/밝아짐', group: '연출' },
  { kind: 'effect', ko: '화면 효과', group: '연출' },
  { kind: 'dateBanner', ko: '날짜 연출', group: '연출' },
  { kind: 'credits', ko: '엔딩 크레딧', group: '연출' },
  { kind: 'wait', ko: '기다리기', group: '연출' },
  { kind: 'bgm', ko: '배경음', group: '소리' },
  { kind: 'sfx', ko: '효과음', group: '소리' },
  { kind: 'battle', ko: '배틀', group: '게임' },
  { kind: 'give', ko: '보상', group: '게임' },
  { kind: 'promotion', ko: '승급 팝업', group: '게임' },
  { kind: 'setDate', ko: '날짜 바꾸기', group: '게임' },
  { kind: 'advanceTurn', ko: '턴 넘기기', group: '게임' },
  { kind: 'nextDay', ko: '다음 날로', group: '게임' },
  { kind: 'ranchReady', ko: '목장 생산품 준비', group: '게임' },
  { kind: 'guide', ko: '가이드(버튼 강조)', group: '안내' },
  { kind: 'waitFor', ko: '조건 기다리기', group: '안내' },
  { kind: 'rule', ko: '예외 규칙', group: '안내' },
  { kind: 'closeScreens', ko: '창 닫고 목장으로', group: '안내' },
  { kind: 'label', ko: '표지', group: '흐름' },
  { kind: 'goto', ko: '표지로 이동', group: '흐름' },
  { kind: 'branch', ko: '변수로 분기', group: '흐름' },
  { kind: 'setVar', ko: '변수 넣기', group: '흐름' },
  { kind: 'check', ko: '게임 상태 확인', group: '흐름' },
  { kind: 'flag', ko: '세이브 플래그', group: '흐름' },
  { kind: 'checkpoint', ko: '체크포인트', group: '흐름' },
  { kind: 'chain', ko: '다른 스토리로 이어서', group: '흐름' },
  { kind: 'end', ko: '끝', group: '흐름' },
];
