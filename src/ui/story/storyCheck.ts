// 스토리 검사 (2026-10-25, 스토리 생성기 '검사' 탭·저장 전 확인).
// 없는 표지·체크포인트·캐릭터·표정·소리·맵·포켓몬·도구, 잘못된 선택자, 겹치는 id 를 찾는다.
// error = 재생 중 멈추거나 엉뚱하게 흘러갈 것, warn = 재생은 되지만 의도와 다를 수 있는 것.
import type { StoryCharacter, StoryDef, StoryStep, StoryUntil } from '../../app/story/storyTypes';

export interface StoryIssue {
  level: 'error' | 'warn';
  storyId: string;
  /** 스텝 번호 (0부터). 스토리 전체 문제면 null */
  step: number | null;
  message: string;
}

export interface StoryCheckContext {
  stories: readonly StoryDef[];
  characters: readonly StoryCharacter[];
  bgm: ReadonlySet<string>;
  sfx: ReadonlySet<string>;
  maps: ReadonlySet<string>;
  species: ReadonlySet<string>;
  items: ReadonlySet<string>;
}

/** 게임이 알리는 사건 이름 (기다리기·가이드 '사건' 조건) */
export const STORY_EVENTS: { id: string; ko: string }[] = [
  { id: 'home-pan', ko: '목장 지도를 끌었다' },
  { id: 'ranch-collect', ko: '목장 생산품을 받았다' },
  { id: 'safari-done', ko: '사파리: 볼을 다 썼다 / 야생이 없다' },
  { id: 'free-battle-done', ko: '프리배틀 결과를 닫았다 (win/lose/draw)' },
  { id: 'arena-done', ko: '지하 투기장 결과를 닫았다 (win/lose/draw)' },
  { id: 'heal-done', ko: '포켓몬센터 회복을 마쳤다' },
  { id: 'exploration-sent', ko: '탐험을 보냈다 (탐험 종류)' },
  { id: 'battle-switch-ready', ko: '스토리 배틀: 처음 교체할 수 있게 됨' },
  { id: 'battle-switched', ko: '스토리 배틀: 내가 교체함' },
  { id: 'battle-done', ko: '스토리 배틀이 끝남 (win/lose/draw)' },
];

/** CSS 선택자가 문법상 맞는지 */
export function validSelector(selector: string): boolean {
  if (!selector.trim()) return false;
  try {
    // {@counterSlot} 같은 변수는 재생할 때 채워지므로 숫자로 바꿔 문법만 본다
    document.createDocumentFragment().querySelector(selector.replace(/\{[^{}]*\}/g, '1'));
    return true;
  } catch {
    return false;
  }
}

function untilIssue(until: StoryUntil | null | undefined): string | null {
  if (!until) return null;
  switch (until.kind) {
    case 'appear':
    case 'gone':
    case 'inView':
      return validSelector(until.selector) ? null : `조건의 선택자가 잘못됐습니다: ${until.selector || '(비었음)'}`;
    case 'event':
      if (!until.event) return '조건의 사건 이름이 비었습니다.';
      return STORY_EVENTS.some((entry) => entry.id === until.event) ? null : `알 수 없는 사건 이름: ${until.event}`;
    default:
      return null;
  }
}

export function checkStory(story: StoryDef, context: StoryCheckContext): StoryIssue[] {
  const issues: StoryIssue[] = [];
  const add = (level: StoryIssue['level'], step: number | null, message: string): void => {
    issues.push({ level, storyId: story.id, step, message });
  };
  if (!story.id.trim()) add('error', null, '스토리 id 가 비었습니다.');
  if (context.stories.filter((entry) => entry.id === story.id).length > 1) add('error', null, `스토리 id 가 겹칩니다: ${story.id}`);
  if (!story.title.trim()) add('warn', null, '제목이 비었습니다.');
  const trigger = story.trigger;
  if (trigger.timing === 'event' && !trigger.event) add('error', null, '발동 사건 이름이 비었습니다.');
  for (const id of trigger.requires ?? []) {
    if (!context.stories.some((entry) => entry.id === id)) add('error', null, `먼저 끝내야 하는 스토리가 없습니다: ${id}`);
  }
  if (trigger.afterStory?.id && !context.stories.some((entry) => entry.id === trigger.afterStory?.id)) {
    add('error', null, `'다른 스토리 뒤' 조건의 스토리가 없습니다: ${trigger.afterStory.id}`);
  }
  if (
    trigger.timing === 'home' &&
    story.enabled &&
    !trigger.ranks?.length &&
    !trigger.seasons?.length &&
    !trigger.phases?.length &&
    trigger.dayMin == null &&
    trigger.dayMax == null &&
    trigger.daysAfterPromotion == null &&
    !trigger.afterStory?.id &&
    !trigger.flag?.key &&
    !trigger.requires?.length &&
    !trigger.weekdays?.length &&
    !trigger.periods?.length
  ) {
    add('warn', null, '조건이 하나도 없어 목장에 처음 들어가자마자 재생됩니다.');
  }
  if (story.steps.length === 0) add('warn', null, '스텝이 없습니다.');

  const ids = new Map<string, number>();
  const labels = new Map<string, number>();
  const checkpoints = new Map<string, number>();
  story.steps.forEach((step, index) => {
    if (ids.has(step.id)) add('error', index, `스텝 id 가 겹칩니다: ${step.id} (${(ids.get(step.id) ?? 0) + 1}번과)`);
    ids.set(step.id, index);
    if (step.kind === 'label') {
      if (!step.name) add('error', index, '표지 이름이 비었습니다.');
      else if (labels.has(step.name)) add('error', index, `표지 이름이 겹칩니다: ${step.name}`);
      labels.set(step.name, index);
    }
    if (step.kind === 'checkpoint') {
      if (!step.name) add('error', index, '체크포인트 이름이 비었습니다.');
      else if (checkpoints.has(step.name)) add('error', index, `체크포인트 이름이 겹칩니다: ${step.name}`);
      checkpoints.set(step.name, index);
    }
  });

  // 이 스토리에서 값을 정하는 변수 (2026-10-28: 선택지는 'friend' 에 적는데 갈림길은 기본값 'choice' 를 읽어
  // 고른 친구와 상관없이 늘 같은 갈래로 가던 ending-after 를 잡으려고). '@' 로 시작하는 건 게임이 넣는 변수라 보지 않는다
  const written = new Set<string>();
  for (const step of story.steps) {
    const name =
      step.kind === 'choice' || step.kind === 'setVar' || step.kind === 'check'
        ? step.variable
        : step.kind === 'itemChoice'
          ? step.variable || '@item'
          : step.kind === 'battle'
            ? step.variable || '@battle'
            : '';
    if (!name) continue;
    written.add(name);
    if (step.kind === 'choice' || step.kind === 'itemChoice') written.add(`${name}:label`);
  }

  // 무조건 넘어가는 스텝(이동·끝·이어서·'그 밖'이 있는 갈림길) 바로 뒤는 표지·체크포인트가 나오기 전까지 실행되지 않는다
  // (2026-10-28: '유리전' 표지 뒤에 '배틀끝' 이동을 먼저 두어 유리 배틀이 통째로 건너뛰어지던 것)
  let jumpedAt = -1;
  story.steps.forEach((step, index) => {
    if (step.kind === 'label' || step.kind === 'checkpoint') {
      jumpedAt = -1;
      return;
    }
    if (jumpedAt >= 0) {
      const jump = story.steps[jumpedAt];
      const what = jump.kind === 'goto' ? `표지로 이동 '${jump.label}'` : jump.kind === 'end' ? '끝' : jump.kind === 'chain' ? '다른 스토리로 이어서' : '그 밖이 있는 분기';
      add('warn', index, `바로 앞 ${jumpedAt + 1}번 스텝(${what})에서 늘 다른 곳으로 넘어가 이 스텝은 실행되지 않습니다 — 앞에 표지를 두거나 순서를 확인하세요.`);
      jumpedAt = -2; // 같은 덩어리에서는 첫 스텝에만 알린다
      return;
    }
    if (jumpedAt === -2) return;
    if (step.kind === 'goto' || step.kind === 'end' || step.kind === 'chain' || (step.kind === 'branch' && step.otherwise)) jumpedAt = index;
  });

  const character = (id: string | undefined) => context.characters.find((entry) => entry.id === id);
  const checkCharacter = (index: number, id: string | undefined, expression: string | undefined, where: string): void => {
    if (!id) return;
    const found = character(id);
    if (!found) {
      add('error', index, `${where}: 캐릭터 '${id}' 가 없습니다.`);
      return;
    }
    if (expression && !found.expressions[expression]) add('warn', index, `${where}: '${id}' 에 표정 '${expression}' 이(가) 없어 기본 표정으로 보입니다.`);
  };
  const checkSelectors = (index: number, list: readonly string[] | undefined, what: string): void => {
    for (const selector of list ?? []) {
      if (!validSelector(selector)) add('error', index, `${what} 선택자가 잘못됐습니다: ${selector}`);
    }
  };
  let sawScene = false;

  story.steps.forEach((step: StoryStep, index) => {
    switch (step.kind) {
      case 'say':
        if (!step.text.trim()) add('warn', index, '대사가 비었습니다.');
        if (step.speaker && step.speaker !== 'player') checkCharacter(index, step.speaker, step.expression, '대사');
        if (step.sfx && !context.sfx.has(step.sfx)) add('error', index, `없는 효과음: ${step.sfx}`);
        if (step.bgm && step.bgm !== 'stop' && !context.bgm.has(step.bgm)) add('error', index, `없는 배경음: ${step.bgm}`);
        break;
      case 'system':
        if (!step.text.trim()) add('warn', index, '안내 글이 비었습니다.');
        break;
      case 'choice': {
        if (!step.variable) add('error', index, '선택 결과를 담을 변수 이름이 비었습니다.');
        if (step.options.length === 0) add('error', index, '선택지가 없습니다.');
        const values = new Set<string>();
        for (const option of step.options) {
          if (!option.value) add('error', index, '선택지 값이 비었습니다.');
          if (values.has(option.value)) add('error', index, `선택지 값이 겹칩니다: ${option.value}`);
          values.add(option.value);
          if (!option.label.trim()) add('warn', index, '선택지 글이 비었습니다.');
          checkCharacter(index, option.character, option.expression, '선택지');
          if (option.mon && !context.species.has(option.mon)) add('error', index, `선택지 포켓몬이 없습니다: ${option.mon}`);
        }
        break;
      }
      case 'itemChoice': {
        if (!step.variable) add('error', index, '고른 도구를 담을 변수 이름이 비었습니다.');
        if (step.items.length === 0) add('error', index, '고를 도구가 없습니다.');
        const seen = new Set<string>();
        for (const entry of step.items) {
          if (!entry.item || !context.items.has(entry.item)) add('error', index, `없는 도구: ${entry.item || '(비었음)'}`);
          if (seen.has(entry.item)) add('error', index, `도구가 겹칩니다: ${entry.item}`);
          seen.add(entry.item);
        }
        if (step.style === 'cards' && step.items.length > 4) add('warn', index, '카드는 4개까지가 보기 좋습니다 (목록 모양을 추천).');
        break;
      }
      case 'goto':
        if (!labels.has(step.label)) add('error', index, `표지 '${step.label}' 가 없습니다.`);
        break;
      case 'branch':
        if (!step.variable) add('error', index, '분기할 변수 이름이 비었습니다.');
        else if (!step.variable.startsWith('@') && !written.has(step.variable)) {
          const names = [...written].filter((name) => !name.startsWith('@') && !name.endsWith(':label'));
          add('warn', index, `분기가 읽는 변수 '${step.variable}' 를 이 스토리에서 정하는 스텝이 없어 늘 '그 밖'으로 갑니다${names.length ? ` (이 스토리에서 정하는 변수: ${names.join(', ')})` : ''}.`);
        }
        for (const entry of step.cases) {
          if (!labels.has(entry.label)) add('error', index, `분기 표지 '${entry.label}' 가 없습니다.`);
        }
        if (step.otherwise && !labels.has(step.otherwise)) add('error', index, `그 밖의 표지 '${step.otherwise}' 가 없습니다.`);
        break;
      case 'setVar':
        if (!step.variable) add('error', index, '변수 이름이 비었습니다.');
        break;
      case 'check':
        if (!step.variable) add('error', index, '결과를 넣을 변수 이름이 비었습니다.');
        break;
      case 'flag':
        if (!step.key) add('error', index, '플래그 이름이 비었습니다.');
        break;
      case 'bgm':
        if (step.bgm !== 'stop' && step.bgm !== 'home' && !context.bgm.has(step.bgm)) add('error', index, `없는 배경음: ${step.bgm}`);
        break;
      case 'sfx':
        if (!context.sfx.has(step.sfx)) add('error', index, `없는 효과음: ${step.sfx}`);
        break;
      case 'scene':
        if (step.scene === 'map') {
          if (!step.value || !context.maps.has(step.value)) add('error', index, `없는 맵: ${step.value || '(비었음)'}`);
          sawScene = true;
        }
        if (step.scene === 'image') {
          if (!step.value) add('error', index, '배경 그림 경로가 비었습니다.');
          sawScene = true;
        }
        break;
      case 'battle':
        if (step.team.length === 0) add('error', index, '상대 포켓몬이 없습니다.');
        for (const mon of step.team) {
          if (!context.species.has(mon.species)) add('error', index, `상대 포켓몬이 없습니다: ${mon.species}`);
          if (mon.item && !context.items.has(mon.item)) add('error', index, `없는 도구: ${mon.item}`);
        }
        if (step.map && !context.maps.has(step.map)) add('error', index, `없는 맵: ${step.map}`);
        if (step.bgm && !context.bgm.has(step.bgm)) add('error', index, `없는 배경음: ${step.bgm}`);
        checkCharacter(index, step.opponentCharacter, '', '배틀 상대');
        if (!step.variable) add('warn', index, '배틀 결과 변수가 비어 @battle 에 담깁니다.');
        if (step.select) {
          for (const key of step.select.rentals) {
            if (!context.species.has(key)) add('error', index, `대여 포켓몬이 없습니다: ${key}`);
          }
        }
        if (step.wait === false && !story.steps.slice(index + 1).some((next) => (next.kind === 'waitFor' || next.kind === 'guide') && next.until?.kind === 'event' && next.until.event === 'battle-done')) {
          add('warn', index, '기다리지 않는 배틀인데 뒤에 battle-done 을 기다리는 스텝이 없습니다.');
        }
        break;
      case 'give': {
        const reward = step.reward;
        if (reward.kind === 'item' && reward.item !== '@스타터타입도구' && !context.items.has(reward.item ?? '')) {
          add('error', index, `없는 도구: ${reward.item || '(비었음)'}`);
        }
        if (reward.kind === 'pokemon' && (!reward.mon || !context.species.has(reward.mon.species))) add('error', index, '줄 포켓몬이 없습니다.');
        if ((reward.kind === 'money' || reward.kind === 'exp') && !reward.amount) add('warn', index, '양이 0 입니다.');
        break;
      }
      case 'guide': {
        if (!validSelector(step.target)) add('error', index, `가이드 대상 선택자가 잘못됐습니다: ${step.target || '(비었음)'}`);
        checkSelectors(index, step.allow, '허용');
        checkSelectors(index, step.deny, '차단');
        const problem = untilIssue(step.until);
        if (problem) add('error', index, problem);
        if (!step.text.trim()) add('warn', index, '가이드 안내 글이 비었습니다.');
        break;
      }
      case 'waitFor': {
        checkSelectors(index, step.allow, '허용');
        checkSelectors(index, step.deny, '차단');
        const problem = untilIssue(step.until);
        if (problem) add('error', index, problem);
        if (step.until.kind === 'event' && (step.allow ?? []).length === 0 && (step.deny ?? []).length === 0) {
          add('warn', index, '허용·차단이 비어 있어 기다리는 동안 모든 곳을 누를 수 있습니다.');
        }
        break;
      }
      case 'chain':
        if (!step.story) add('error', index, '이어서 재생할 스토리를 고르세요.');
        else if (!context.stories.some((entry) => entry.id === step.story)) add('error', index, `이어서 재생할 스토리가 없습니다: ${step.story}`);
        else if (step.story === story.id) add('error', index, '자기 자신으로 이어지면 끝없이 반복합니다.');
        break;
      case 'checkpoint':
        if (step.restore === 'scene' && !sawScene) add('warn', index, "'배경 되살리기' 체크포인트인데 앞에 배경(맵·그림) 스텝이 없습니다.");
        break;
      case 'dateBanner':
        if (!step.text.trim()) add('warn', index, '날짜 연출 글이 비었습니다.');
        break;
      case 'credits':
        if (!Array.isArray(step.scenes) || !Array.isArray(step.sections)) {
          add('error', index, '엔딩 크레딧 칸이 망가졌습니다. 스텝을 지우고 다시 넣어 주세요.');
          break;
        }
        if (step.scenes.length === 0 && step.sections.length === 0 && step.walkers === 'none') {
          add('warn', index, '액자·포켓몬·글자 장면이 모두 없어 바로 끝납니다.');
        }
        step.scenes.forEach((scene, at) => {
          const where = `액자 ${at + 1}`;
          if (scene.bg === 'map' && !context.maps.has(scene.bgValue)) add('error', index, `${where}: 없는 맵: ${scene.bgValue || '(비었음)'}`);
          if (scene.bg === 'image' && !scene.bgValue.trim()) add('error', index, `${where}: 배경 그림 경로가 비었습니다.`);
          if (scene.speaker !== 'player') checkCharacter(index, scene.speaker, scene.expression, where);
          if (scene.speaker && !scene.text.trim()) add('warn', index, `${where}: 인물을 골랐지만 대사가 비어 대사창(인물 포함)이 보이지 않습니다.`);
        });
        if (step.bgm && step.bgm !== 'stop' && step.bgm !== 'home' && !context.bgm.has(step.bgm)) add('error', index, `없는 배경음: ${step.bgm}`);
        if (step.sections.some((section) => !section.title && section.names.length === 0)) add('warn', index, '빈 글자 장면이 있습니다.');
        break;
      default:
        break;
    }
  });
  const usesGuides = story.steps.some((step) => step.kind === 'guide' || step.kind === 'waitFor');
  if (usesGuides && checkpoints.size === 0) add('warn', null, '체크포인트가 없어 도중에 끄면 처음부터 다시 재생합니다.');
  return issues;
}

export function checkAll(context: StoryCheckContext): StoryIssue[] {
  return context.stories.flatMap((story) => checkStory(story, context));
}
