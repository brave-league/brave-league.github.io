// 스토리 데이터 읽기·조건 판정·진행 저장 (2026-10-25).
// - public/assets/data/stories.json (스토리 목록)과 story_characters.json (캐릭터·표정 목록)을 읽는다.
// - 대사의 {플레이어}·{스타터} 같은 치환과 (이)가·(을)를 조사를 받침에 맞춘다.
// - 발동 조건(등급·날짜·때·승급 뒤 N일 등)을 세이브에 비춰 보고, 진행·체크포인트·완료를 세이브에 적는다.
import { ASSET_BASE } from '../../assets/roster';
import { DATA } from '../../game/data';
import type { CareerSaveV1, StoryActive, StoryProgress } from '../../shared/types';
import { withUpdatedAt } from '../career';
import { absoluteDay, periodOf, seasonNameOf, weekdayOf, weekOf, yearOf } from '../gameTime';
import { rankOf } from '../ranks';
import {
  DEFAULT_RULES,
  type StoryCharacter,
  type StoryCharacterFile,
  type StoryDef,
  type StoryFile,
  type StoryRules,
  type StoryStep,
  type StoryTiming,
} from './storyTypes';

export { absoluteDay };

// ---- 파일 읽기 ----

let storyTask: Promise<StoryFile> | null = null;
let characterTask: Promise<StoryCharacterFile> | null = null;

/** 개발 서버에서는 저장 직후 새 내용을 읽도록 캐시를 피한다. */
function bust(): string {
  return import.meta.env.DEV ? `?t=${Date.now()}` : '';
}

export function loadStories(force = false): Promise<StoryFile> {
  if (!storyTask || force) {
    const task: Promise<StoryFile> = fetchJsonRetry(`${ASSET_BASE}data/stories.json`)
      .then((raw) => normalizeStoryFile(raw))
      .catch((error) => {
        console.warn('스토리 목록을 읽지 못했습니다.', error);
        // 실패는 기억하지 않는다: 다음에 부를 때 다시 받는다 (2026-10-26)
        if (storyTask === task) storyTask = null;
        return { version: 1, stories: [] } as StoryFile;
      });
    storyTask = task;
  }
  return storyTask;
}

export function loadStoryCharacters(force = false): Promise<StoryCharacterFile> {
  if (!characterTask || force) {
    // 2026-10-26: 한 번 실패하면 빈 목록이 세션 내내 남아 트레이너 그림이 전부 사라졌다 → 다시 시도 + 실패는 기억하지 않는다
    const task: Promise<StoryCharacterFile> = fetchJsonRetry(`${ASSET_BASE}data/story_characters.json`)
      .then((raw) => normalizeCharacterFile(raw))
      .catch((error) => {
        console.warn('스토리 캐릭터 목록을 읽지 못했습니다.', error);
        if (characterTask === task) characterTask = null;
        return { version: 1, characters: [] } as StoryCharacterFile;
      });
    characterTask = task;
  }
  return characterTask;
}

/** JSON 을 받는다. 실패하면 잠깐 쉬고 두 번 더 (마지막엔 캐시를 피해서) */
async function fetchJsonRetry(url: string): Promise<unknown> {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const query = bust() || (attempt === 2 ? `?r=${Date.now()}` : '');
      const response = await fetch(`${url}${query}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
    }
  }
  throw lastError;
}

/** 생성기가 저장한 직후 다음 재생이 새 파일을 읽게 한다. */
export function forgetStoryCache(): void {
  storyTask = null;
  characterTask = null;
}

/** 캐릭터 표정 그림 주소. 표정이 없으면 '기본', 그것도 없으면 첫 표정 */
export function characterImageUrl(
  characters: readonly StoryCharacter[],
  id: string,
  expression = '',
): string | null {
  if (!id) return null;
  const character = characters.find((entry) => entry.id === id);
  const files = character?.expressions ?? {};
  // 목록에 없거나(목록을 못 읽었을 때 등) 표정이 비었으면 폴더 규칙대로 '<이름>/기본.webp' 를 쓴다 (2026-10-26)
  const file = files[expression] ?? files['기본'] ?? Object.values(files)[0] ?? '기본.webp';
  return `${ASSET_BASE}ui/story/characters/${encodeURIComponent(character?.id ?? id)}/${encodeURIComponent(file)}`;
}

export function characterName(characters: readonly StoryCharacter[], id: string): string {
  const character = characters.find((entry) => entry.id === id);
  return character?.name || id;
}

// ---- 정리 (손으로 고친 JSON·옛 형식도 받아 준다) ----

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function normalizeStoryFile(raw: unknown): StoryFile {
  const list = isObject(raw) && Array.isArray(raw.stories) ? raw.stories : [];
  const stories: StoryDef[] = [];
  for (const item of list) {
    if (!isObject(item) || typeof item.id !== 'string' || !item.id) continue;
    const steps = Array.isArray(item.steps) ? (item.steps.filter(isObject) as unknown as StoryStep[]) : [];
    stories.push({
      id: item.id,
      title: typeof item.title === 'string' ? item.title : item.id,
      enabled: item.enabled !== false,
      priority: Number.isFinite(item.priority) ? Number(item.priority) : 0,
      repeat: item.repeat === 'repeat' ? 'repeat' : 'once',
      trigger: isObject(item.trigger)
        ? ({ timing: 'manual', ...item.trigger } as StoryDef['trigger'])
        : { timing: 'manual' },
      steps: steps.map((step, index) => ({ ...step, id: typeof step.id === 'string' && step.id ? step.id : `s${index + 1}` })),
    });
  }
  return { version: 1, stories };
}

export function normalizeCharacterFile(raw: unknown): StoryCharacterFile {
  const list = isObject(raw) && Array.isArray(raw.characters) ? raw.characters : [];
  const characters: StoryCharacter[] = [];
  for (const item of list) {
    if (!isObject(item) || typeof item.id !== 'string' || !item.id) continue;
    const expressions: Record<string, string> = {};
    if (isObject(item.expressions)) {
      for (const [name, file] of Object.entries(item.expressions)) {
        if (typeof file === 'string' && file) expressions[name] = file;
      }
    }
    characters.push({
      id: item.id,
      name: typeof item.name === 'string' && item.name ? item.name : item.id,
      color: typeof item.color === 'string' && item.color ? item.color : '#f3d27a',
      expressions,
    });
  }
  return { version: 1, characters };
}

// ---- 대사 치환 ----

/** 마지막 글자에 받침이 있는지 (한글이 아니면 숫자 받침 규칙을 조금 따른다) */
function finalOf(word: string): 'none' | 'rieul' | 'other' {
  const last = word.trim().slice(-1);
  if (!last) return 'none';
  const code = last.charCodeAt(0) - 0xac00;
  if (code >= 0 && code <= 11171) {
    const jong = code % 28;
    if (jong === 0) return 'none';
    return jong === 8 ? 'rieul' : 'other';
  }
  // 숫자: 0 1 3 6 7 8 은 받침이 있다 (영, 일, 삼, 육, 칠, 팔). 1 7 8 은 ㄹ 받침.
  if (/[178]/.test(last)) return 'rieul';
  if (/[036]/.test(last)) return 'other';
  return 'none';
}

/** 조사 짝: 받침 있을 때 / 없을 때 (괄호 표기 '(이)가' 등) */
const JOSA: Record<string, [string, string]> = {
  '(이)가': ['이', '가'],
  '(을)를': ['을', '를'],
  '(은)는': ['은', '는'],
  '(과)와': ['과', '와'],
  '(아)야': ['아', '야'],
  '(이)여': ['이여', '여'],
  '(이)나': ['이나', '나'],
  '(이)라': ['이라', '라'],
  '(이)랑': ['이랑', '랑'],
  '(이)에요': ['이에요', '예요'],
};

/** 조사를 고를 때 건너뛰는 글자 (따옴표·닫는 괄호): '목탄'을 → '목탄' 의 '탄' 을 본다 */
const JOSA_SKIP = /['"‘’“”)\]」』>]/;

/** 앞 글자 받침에 맞춰 (이)가·(을)를·(으)로 등을 고른다. */
export function resolveJosa(text: string): string {
  const pattern = /\(이\)가|\(을\)를|\(은\)는|\(과\)와|\(아\)야|\(이\)여|\(이\)나|\(이\)라|\(이\)랑|\(이\)에요|\(으\)로/g;
  let out = '';
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    out += text.slice(last, index);
    // 이미 바꾼 앞부분에서 따옴표·괄호를 건너뛴 마지막 글자
    let cursor = out.length - 1;
    while (cursor >= 0 && JOSA_SKIP.test(out[cursor])) cursor -= 1;
    const kind = finalOf(cursor >= 0 ? out[cursor] : '');
    const token = match[0];
    if (token === '(으)로') out += kind === 'other' ? '으로' : '로';
    else {
      const pair = JOSA[token];
      out += kind === 'none' ? pair[1] : pair[0];
    }
    last = index + token.length;
  }
  return out + text.slice(last);
}

export interface StoryTextContext {
  player: string;
  starter: string;
  vars: Record<string, string>;
}

/** {플레이어} {스타터} {상대} {아이템} {var:이름} 치환 → 조사 맞추기 */
export function renderStoryText(text: string, context: StoryTextContext): string {
  const replaced = text.replace(/\{([^{}]+)\}/g, (match, key: string) => {
    const name = key.trim();
    if (name === '플레이어') return context.player;
    if (name === '스타터') return context.starter;
    if (name === '상대') return context.vars['@opponent'] ?? '';
    if (name === '아이템') return context.vars['@item'] ?? '';
    if (name.startsWith('var:')) return context.vars[name.slice(4)] ?? '';
    return context.vars[name] ?? match;
  });
  return resolveJosa(replaced);
}

// ---- 발동 조건 ----

export function storyProgressOf(career: CareerSaveV1): StoryProgress {
  return career.story ?? {};
}

export function isStoryDone(career: CareerSaveV1, id: string): boolean {
  return Boolean(storyProgressOf(career).done?.[id]);
}

/** 이 스토리를 지금 재생해도 되는지 */
export function storyEligible(
  story: StoryDef,
  career: CareerSaveV1,
  timing: StoryTiming,
  event = '',
): boolean {
  if (!story.enabled) return false;
  const trigger = story.trigger;
  if (trigger.timing !== timing) return false;
  if (timing === 'event' && (trigger.event ?? '') !== event) return false;
  if (timing === 'manual') return false;
  const progress = storyProgressOf(career);
  const today = absoluteDay(career);
  const done = progress.done?.[story.id];
  if (done && story.repeat === 'once') return false;
  if (done && story.repeat === 'repeat' && done.at === today) return false;
  const player = career.player;
  if (trigger.ranks?.length && !trigger.ranks.includes(rankOf(player.rank) as never)) return false;
  if (trigger.seasons?.length && !trigger.seasons.includes(seasonNameOf(player.season))) return false;
  if (trigger.phases?.length) {
    const name = seasonNameOf(player.season);
    if (!trigger.phases.includes(name === '봄' || name === '가을' ? '프리시즌' : '정규시즌')) return false;
  }
  const year = yearOf(player.season);
  if (trigger.yearMin != null && year < trigger.yearMin) return false;
  if (trigger.yearMax != null && year > trigger.yearMax) return false;
  if (trigger.dayMin != null && player.day < trigger.dayMin) return false;
  if (trigger.dayMax != null && player.day > trigger.dayMax) return false;
  if (trigger.weekdays?.length && (player.dayLabel || !trigger.weekdays.includes(weekdayOf(player.day)))) return false;
  if (trigger.periods?.length && !trigger.periods.includes(periodOf(player))) return false;
  if (trigger.daysAfterPromotion != null) {
    if (player.promotedAt == null) return false;
    if (today - player.promotedAt < trigger.daysAfterPromotion) return false;
  }
  if (trigger.afterStory?.id) {
    const other = progress.done?.[trigger.afterStory.id];
    if (!other) return false;
    if (today - other.at < (trigger.afterStory.days ?? 0)) return false;
  }
  if (trigger.moneyMin != null && player.money < trigger.moneyMin) return false;
  if (trigger.partyMin != null && career.party.length < trigger.partyMin) return false;
  if (trigger.flag?.key) {
    const value = career.flags[trigger.flag.key];
    if (trigger.flag.value === undefined || trigger.flag.value === '') {
      if (!value) return false;
    } else if (String(value) !== trigger.flag.value) {
      return false;
    }
  }
  for (const id of trigger.requires ?? []) {
    if (!progress.done?.[id]) return false;
  }
  if (trigger.newsSeen) {
    // 이번 주(계절:주차) 뉴스가 나왔고 그것을 닫았을 때
    const key = `${player.season}:${weekOf(Math.max(0, Math.floor(player.day) || 0))}`;
    const news = career.news;
    if (!news || news.lastWeekKey !== key || news.lastSeenKey !== key) return false;
  }
  return true;
}

/** 지금 발동할 스토리 (우선순위 높은 것 하나) */
export function pickStory(
  stories: readonly StoryDef[],
  career: CareerSaveV1,
  timing: StoryTiming,
  event = '',
): StoryDef | null {
  const candidates = stories.filter((story) => storyEligible(story, career, timing, event));
  candidates.sort((a, b) => b.priority - a.priority);
  return candidates[0] ?? null;
}

// ---- 진행 저장 ----

function withProgress(career: CareerSaveV1, patch: (progress: StoryProgress) => StoryProgress): CareerSaveV1 {
  return withUpdatedAt({ ...career, story: patch({ ...storyProgressOf(career) }) });
}

export function startStoryProgress(career: CareerSaveV1, id: string): CareerSaveV1 {
  return withProgress(career, (progress) => ({ ...progress, active: { id, checkpoint: '', vars: {}, doneSteps: [] } }));
}

/** 체크포인트 저장 (지금까지 적용한 스텝 목록은 그대로 둔다) */
export function checkpointStoryProgress(
  career: CareerSaveV1,
  id: string,
  checkpoint: string,
  vars: Record<string, string>,
): CareerSaveV1 {
  return withProgress(career, (progress) => ({
    ...progress,
    active: { id, checkpoint, vars: { ...vars }, doneSteps: [...(progress.active?.id === id ? progress.active.doneSteps ?? [] : [])] },
  }));
}

/** 상태 변경 스텝을 적용했다고 적는다 (변경한 세이브에 함께 적어 한 번에 저장한다) */
export function markStoryStepDone(
  career: CareerSaveV1,
  id: string,
  stepId: string,
  vars: Record<string, string>,
): CareerSaveV1 {
  return withProgress(career, (progress) => {
    const active = progress.active?.id === id ? progress.active : { id, checkpoint: '', vars: {}, doneSteps: [] };
    const doneSteps = [...new Set([...(active.doneSteps ?? []), stepId])];
    return { ...progress, active: { ...active, vars: { ...vars }, doneSteps } };
  });
}

export function finishStoryProgress(career: CareerSaveV1, id: string): CareerSaveV1 {
  return withProgress(career, (progress) => {
    const done = { ...(progress.done ?? {}) };
    const before = done[id];
    done[id] = { at: absoluteDay(career), count: (before?.count ?? 0) + 1 };
    return { ...progress, active: null, done };
  });
}

export function activeStory(career: CareerSaveV1): StoryActive | null {
  return storyProgressOf(career).active ?? null;
}

/** 체크포인트 앞까지의 rule 스텝을 모아 그 시점의 예외 규칙을 되살린다 (이어하기). */
export function rulesBefore(steps: readonly StoryStep[], index: number): StoryRules {
  let rules: StoryRules = { ...DEFAULT_RULES, safariSpecies: [] };
  for (let i = 0; i < Math.min(index, steps.length); i++) {
    const step = steps[i];
    if (step.kind === 'rule') rules = mergeRules(rules, step.rules);
  }
  return rules;
}

export function mergeRules(base: StoryRules, patch: Partial<StoryRules>): StoryRules {
  const next: StoryRules = { ...base };
  for (const [key, value] of Object.entries(patch) as [keyof StoryRules, unknown][]) {
    if (value === undefined) continue;
    (next as unknown as Record<string, unknown>)[key] = Array.isArray(value) ? [...value] : value;
  }
  return next;
}

/** 스텝 목록에서 체크포인트·표지 자리 */
export function stepIndexOf(steps: readonly StoryStep[], kind: 'checkpoint' | 'label', name: string): number {
  return steps.findIndex((step) => step.kind === kind && step.name === name);
}

/** 그 종이 배울 수 있는 기술 (learnset + 레벨업 기술표). 자료가 없으면 null (거르지 않는다) */
export function learnableMoveIds(dataId: string | null | undefined): Set<string> | null {
  if (!dataId) return null;
  const ids = new Set<string>([...(DATA.learnsets[dataId] ?? []), ...(DATA.levelup[dataId] ?? []).map(([, id]) => id)]);
  return ids.size > 0 ? ids : null;
}
