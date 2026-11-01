// 스토리 생성기 (2026-10-25, 개발 서버 전용 · 로그인 화면 DEV 메뉴 '스토리 생성기').
// 왼쪽: 스토리 목록 · 가운데: 스텝 목록(끌어서 순서 바꾸기)·발동 조건·검사 · 오른쪽: 고른 스텝 고치기.
// 저장하면 public/assets/data/stories.json 에 쓰고 이전 파일은 scripts/story-backups 에 남긴다 (vite.config.ts storyPlugin).
// 안정성: 고칠 때마다 되돌리기 기록(Ctrl+Z/Ctrl+Y)과 브라우저 임시 저장(창이 닫혀도 복구), 저장 전 검사.
import { ASSET_BASE, type RosterEntry } from '../../assets/roster';
import {
  characterImageUrl,
  forgetStoryCache,
  loadStories,
  loadStoryCharacters,
  normalizeCharacterFile,
  normalizeStoryFile,
  renderStoryText,
} from '../../app/story/storyData';
import { STEP_KINDS, type StoryCharacter, type StoryDef, type StoryFile, type StoryStep } from '../../app/story/storyTypes';
import { SOUND_CATEGORIES, sound } from '../../app/sound';
import { DATA } from '../../game/data';
import { el } from '../dom';
import { checkAll, checkStory, type StoryIssue } from './storyCheck';
import {
  bgmIds,
  checkbox,
  defaultStep,
  kindGroup,
  kindKo,
  newStepId,
  numberInput,
  row,
  select,
  stepForm,
  stepSummary,
  textInput,
  triggerForm,
  type FormContext,
} from './storyForms';
import { StoryPreview } from './storyPreview';
import './storyEditor.css';

export interface StoryEditorOptions {
  roster: RosterEntry[];
  maps: () => string[];
}

const DRAFT_KEY = 'pbl-story-draft-v1';
const PREVIEW_KEY = 'pbl-story-preview-v1';

type Tab = 'steps' | 'trigger' | 'check';

const GROUP_CLASS: Record<string, string> = {
  대화: 'is-talk',
  연출: 'is-show',
  소리: 'is-sound',
  게임: 'is-game',
  안내: 'is-guide',
  흐름: 'is-flow',
};

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export class StoryEditor {
  readonly root = el('div', 'story-editor');
  private readonly status = el('span', 'se-status');
  private readonly list = el('aside', 'se-list');
  private readonly main = el('main', 'se-main');
  private readonly side = el('section', 'se-side');
  private file: StoryFile = { version: 1, stories: [] };
  private characters: StoryCharacter[] = [];
  private storyIndex = 0;
  private stepIndex = -1;
  private tab: Tab = 'steps';
  private dirty = false;
  private history: string[] = [];
  private historyAt = -1;
  private historyTimer = 0;
  private paletteOpen = false;
  private readonly byKey: Map<string, RosterEntry>;
  private preview = { name: '하나', starter: '0004', rank: '주니어' };
  private dragFrom = -1;

  constructor(private readonly options: StoryEditorOptions) {
    this.byKey = new Map(options.roster.map((entry) => [entry.key, entry]));
    try {
      const saved = JSON.parse(localStorage.getItem(PREVIEW_KEY) ?? 'null') as typeof this.preview | null;
      if (saved) this.preview = { ...this.preview, ...saved };
    } catch {
      // 저장소를 못 쓰면 기본값
    }
    const top = el('header', 'se-top');
    const actions = el('div', 'se-top-actions');
    const button = (label: string, action: () => void, className = ''): HTMLButtonElement => {
      const node = el('button', `se-button ${className}`.trim(), label);
      node.type = 'button';
      node.addEventListener('click', action);
      return node;
    };
    actions.append(
      button('되돌리기', () => this.undo()),
      button('다시', () => this.redo()),
      button('파일 다시 읽기', () => void this.reload()),
      button('캐릭터', () => void this.openCharacters()),
      button('저장', () => void this.save(), 'is-primary'),
      button('닫기', () => this.close()),
    );
    top.append(el('strong', 'se-title', '스토리 생성기'), this.status, actions);
    const body = el('div', 'se-body');
    body.append(this.list, this.main, this.side);
    this.root.append(top, body);
    this.root.hidden = true;
    // 로그인 화면·게임 단축키로 새지 않게
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    // 생성기 안 입력칸의 키는 여기서 끊는다 (onKey 가 창에서 끊지 않고 넘긴 것)
    this.root.addEventListener('keydown', (event) => event.stopPropagation());
    this.root.addEventListener('wheel', (event) => event.stopPropagation());
    window.addEventListener('keydown', this.onKey, true);
    window.addEventListener('beforeunload', (event) => {
      if (this.dirty && !this.root.hidden) event.preventDefault();
    });
  }

  show(): void {
    if (!this.root.isConnected) document.body.append(this.root);
    this.root.hidden = false;
    if (this.history.length === 0) void this.reload(true);
  }

  // ---- 묻기 (2026-10-26) ----
  // window.confirm/prompt 는 일렉트론(윈도우)에서 닫힌 뒤 입력칸에 글자가 안 들어가는 일이 있어(창 포커스가 안 돌아옴)
  // 생성기 안에 직접 그린 창으로 묻는다.

  /** 예/아니오 */
  private ask(message: string, yes = '예', no = '아니오'): Promise<boolean> {
    return new Promise((resolve) => {
      const back = el('div', 'se-ask');
      const panel = el('section', 'se-ask-panel');
      panel.setAttribute('role', 'alertdialog');
      const text = el('p', 'se-ask-text', message);
      const ok = el('button', 'se-button is-primary', yes);
      const cancel = el('button', 'se-button', no);
      ok.type = 'button';
      cancel.type = 'button';
      const actions = el('div', 'se-ask-actions');
      actions.append(cancel, ok);
      panel.append(text, actions);
      back.append(panel);
      const finish = (answer: boolean): void => {
        back.remove();
        resolve(answer);
      };
      ok.addEventListener('click', () => finish(true));
      cancel.addEventListener('click', () => finish(false));
      back.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') finish(false);
        else if (event.key === 'Enter' && document.activeElement !== cancel) finish(true);
      });
      back.addEventListener('mousedown', (event) => {
        if (event.target === back) finish(false);
      });
      this.root.append(back);
      ok.focus();
    });
  }

  /** 글 한 줄 묻기 (취소하면 null) */
  private askText(message: string, initial = ''): Promise<string | null> {
    return new Promise((resolve) => {
      const back = el('div', 'se-ask');
      const panel = el('section', 'se-ask-panel');
      panel.setAttribute('role', 'dialog');
      const input = textInput(initial, () => undefined);
      const ok = el('button', 'se-button is-primary', '확인');
      const cancel = el('button', 'se-button', '취소');
      ok.type = 'button';
      cancel.type = 'button';
      const actions = el('div', 'se-ask-actions');
      actions.append(cancel, ok);
      panel.append(el('p', 'se-ask-text', message), input, actions);
      back.append(panel);
      const finish = (answer: string | null): void => {
        back.remove();
        resolve(answer);
      };
      ok.addEventListener('click', () => finish(input.value.trim() || null));
      cancel.addEventListener('click', () => finish(null));
      back.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') finish(null);
        else if (event.key === 'Enter') finish(input.value.trim() || null);
      });
      back.addEventListener('mousedown', (event) => {
        if (event.target === back) finish(null);
      });
      this.root.append(back);
      input.focus();
      input.select();
    });
  }

  // ---- 파일 ----

  private async reload(first = false): Promise<void> {
    if (!first && this.dirty && !(await this.ask('저장하지 않은 편집이 있습니다. 파일을 다시 읽을까요?'))) return;
    this.setStatus('불러오는 중…');
    // 소리 목록도 새로 받는다: 배경음 선택칸의 캐릭터 테마곡(bgm/TEMA 폴더의 곡들)이 여기서 채워진다
    const [file, characters] = await Promise.all([loadStories(true), this.fetchCharacters(), sound.refreshManifest()]);
    this.file = clone(file);
    this.characters = characters;
    // 저장하지 않은 임시 편집이 있으면 되살릴지 묻는다
    if (first) {
      try {
        const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null') as { at: string; file: StoryFile } | null;
        if (draft && JSON.stringify(normalizeStoryFile(draft.file)) !== JSON.stringify(this.file)) {
          if (await this.ask(`저장하지 않은 편집이 있습니다 (${new Date(draft.at).toLocaleString('ko-KR')}). 되살릴까요?`, '되살리기', '버리기')) {
            this.file = normalizeStoryFile(draft.file);
            this.dirty = true;
          } else {
            localStorage.removeItem(DRAFT_KEY);
          }
        }
      } catch {
        // 임시 저장을 못 읽으면 넘어간다
      }
    }
    this.storyIndex = Math.min(this.storyIndex, Math.max(0, this.file.stories.length - 1));
    this.stepIndex = -1;
    this.history = [JSON.stringify(this.file)];
    this.historyAt = 0;
    if (!first) this.dirty = false;
    this.setStatus(`스토리 ${this.file.stories.length}개 · 캐릭터 ${this.characters.length}명`);
    this.render();
  }

  private async fetchCharacters(): Promise<StoryCharacter[]> {
    try {
      const response = await fetch('/__dev/story-characters');
      if (response.ok) return normalizeCharacterFile(await response.json()).characters;
    } catch {
      // 개발 서버가 아니면 파일을 읽는다
    }
    return (await loadStoryCharacters(true)).characters;
  }

  private async save(): Promise<void> {
    const issues = this.allIssues();
    const errors = issues.filter((issue) => issue.level === 'error');
    if (errors.length > 0 && !(await this.ask(`오류 ${errors.length}개가 있습니다 (검사 탭). 그래도 저장할까요?\n\n${errors.slice(0, 5).map((issue) => `· ${issue.storyId}: ${issue.message}`).join('\n')}`, '저장', '취소'))) {
      this.tab = 'check';
      this.render();
      return;
    }
    this.setStatus('저장하는 중…');
    try {
      const response = await fetch('/__dev/stories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.file),
      });
      const result = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) throw new Error(result.error ?? response.statusText);
      this.dirty = false;
      forgetStoryCache();
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        // 무시
      }
      this.setStatus(`저장했습니다 · ${new Date().toLocaleTimeString('ko-KR')} (이전 파일은 scripts/story-backups 에)`);
      this.renderList();
    } catch (error) {
      this.setStatus(`저장하지 못했습니다: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }

  private async close(): Promise<void> {
    if (this.dirty && !(await this.ask('저장하지 않은 편집이 있습니다. 닫을까요? (브라우저 임시 저장은 남습니다)', '닫기', '취소'))) return;
    window.removeEventListener('keydown', this.onKey, true);
    this.root.hidden = true;
    window.location.reload();
  }

  // ---- 편집 기록 ----

  /** 값이 바뀌었다: 더티 · 임시 저장 · 되돌리기 기록 (잠깐 뒤에 한 번) */
  private changed(): void {
    this.dirty = true;
    window.clearTimeout(this.historyTimer);
    this.historyTimer = window.setTimeout(() => {
      const snapshot = JSON.stringify(this.file);
      if (snapshot === this.history[this.historyAt]) return;
      this.history = this.history.slice(0, this.historyAt + 1);
      this.history.push(snapshot);
      if (this.history.length > 80) this.history.shift();
      this.historyAt = this.history.length - 1;
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ at: new Date().toISOString(), file: this.file }));
      } catch {
        // 저장소를 못 쓰면 임시 저장만 건너뛴다
      }
    }, 350);
    this.setStatus('저장하지 않은 편집이 있습니다');
  }

  private undo(): void {
    if (this.historyAt <= 0) return;
    this.historyAt -= 1;
    this.file = JSON.parse(this.history[this.historyAt]) as StoryFile;
    this.dirty = true;
    this.render();
    this.setStatus('되돌렸습니다');
  }

  private redo(): void {
    if (this.historyAt >= this.history.length - 1) return;
    this.historyAt += 1;
    this.file = JSON.parse(this.history[this.historyAt]) as StoryFile;
    this.dirty = true;
    this.render();
    this.setStatus('다시 했습니다');
  }

  private onKey = (event: KeyboardEvent): void => {
    if (this.root.hidden) return;
    const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement;
    const ctrl = event.ctrlKey || event.metaKey;
    if (ctrl && event.code === 'KeyS') {
      event.preventDefault();
      void this.save();
    } else if (ctrl && event.code === 'KeyZ' && !typing) {
      event.preventDefault();
      if (event.shiftKey) this.redo();
      else this.undo();
    } else if (ctrl && event.code === 'KeyY' && !typing) {
      event.preventDefault();
      this.redo();
    } else if (!typing && this.tab === 'steps' && (event.code === 'ArrowDown' || event.code === 'ArrowUp')) {
      event.preventDefault();
      const steps = this.story()?.steps ?? [];
      const next = Math.max(0, Math.min(steps.length - 1, this.stepIndex + (event.code === 'ArrowDown' ? 1 : -1)));
      if (event.altKey) this.moveStep(event.code === 'ArrowDown' ? 1 : -1);
      else this.selectStep(next);
    } else if (!typing && this.tab === 'steps' && event.code === 'Delete') {
      event.preventDefault();
      this.deleteStep();
    } else if (!typing && ctrl && event.code === 'KeyD') {
      event.preventDefault();
      this.duplicateStep();
    }
    // 게임 쪽 단축키(Esc·숫자 등)로 새지 않게. 생성기 안의 입력칸은 칸 자신의 키 처리(검색 목록 ↑↓·Enter)를
    // 받아야 하므로 여기서 끊지 않고, 생성기 바깥(문서·창)으로 올라가기 전에 root 에서 끊는다 (2026-10-26)
    if (!(event.target instanceof Element && this.root.contains(event.target))) event.stopPropagation();
  };

  private setStatus(text: string, error = false): void {
    this.status.textContent = text;
    this.status.classList.toggle('is-error', error);
  }

  // ---- 상태 ----

  private story(): StoryDef | undefined {
    return this.file.stories[this.storyIndex];
  }

  private allIssues(): StoryIssue[] {
    return checkAll(this.checkContext());
  }

  private checkContext() {
    return {
      stories: this.file.stories,
      characters: this.characters,
      bgm: new Set(bgmIds()),
      sfx: new Set(SOUND_CATEGORIES.filter((entry) => entry.kind === 'sfx').map((entry) => entry.id)),
      maps: new Set(this.options.maps()),
      species: new Set(this.options.roster.map((entry) => entry.key)),
      items: new Set(Object.keys(DATA.items)),
    };
  }

  private formContext(): FormContext {
    return {
      roster: this.options.roster,
      byKey: this.byKey,
      characters: () => this.characters,
      maps: () => this.options.maps(),
      stories: () => this.file.stories,
      labels: () => (this.story()?.steps ?? []).flatMap((step) => (step.kind === 'label' && step.name ? [step.name] : [])),
      onChange: () => {
        this.changed();
        this.refreshStepRow(this.stepIndex);
        this.refreshSidePreview();
      },
      rerender: () => {
        this.changed();
        this.renderMain();
        this.renderSide();
      },
    };
  }

  // ---- 그리기 ----

  private render(): void {
    this.renderList();
    this.renderMain();
    this.renderSide();
  }

  private renderList(): void {
    const head = el('div', 'se-list-head');
    head.append(el('strong', '', '스토리'));
    const items = el('div', 'se-list-items');
    const issues = this.allIssues();
    this.file.stories.forEach((story, index) => {
      const item = el('button', `se-story${index === this.storyIndex ? ' is-on' : ''}${story.enabled ? '' : ' is-off'}`);
      item.type = 'button';
      const errors = issues.filter((issue) => issue.storyId === story.id && issue.level === 'error').length;
      item.append(
        el('strong', 'se-story-title', story.title || story.id),
        el('span', 'se-story-sub', `${story.id} · ${timingKo(story.trigger.timing)}${story.enabled ? '' : ' · 꺼짐'} · ${story.steps.length}스텝`),
      );
      if (errors) item.append(el('span', 'se-badge is-error', String(errors)));
      item.addEventListener('click', () => {
        this.storyIndex = index;
        this.stepIndex = -1;
        this.render();
      });
      items.append(item);
    });
    const tools = el('div', 'se-list-tools');
    const add = el('button', 'se-button', '+ 새 스토리');
    const copy = el('button', 'se-button', '복제');
    const remove = el('button', 'se-button is-danger', '삭제');
    for (const node of [add, copy, remove]) node.type = 'button';
    add.addEventListener('click', () => this.addStory());
    copy.addEventListener('click', () => this.duplicateStory());
    remove.addEventListener('click', () => this.deleteStory());
    tools.append(add, copy, remove);
    this.list.replaceChildren(head, items, tools);
  }

  private renderMain(): void {
    const story = this.story();
    if (!story) {
      this.main.replaceChildren(el('p', 'se-empty', '왼쪽 아래 [+ 새 스토리]로 만드세요.'));
      return;
    }
    const header = el('div', 'se-story-head');
    const context = this.formContext();
    header.append(
      row('제목', textInput(story.title, (value) => {
        story.title = value;
        this.changed();
        this.renderListSoon();
      })),
      row('id (세이브 기록용 · 배포 뒤 바꾸지 않기)', textInput(story.id, (value) => {
        story.id = value.trim();
        this.changed();
        this.renderListSoon();
      })),
      row('우선순위', numberInput(story.priority, (value) => {
        story.priority = value ?? 0;
        this.changed();
      })),
      row('반복', select([{ value: 'once', label: '한 번만' }, { value: 'repeat', label: '조건이 맞을 때마다 (하루 1번)' }], story.repeat, (value) => {
        story.repeat = value === 'repeat' ? 'repeat' : 'once';
        this.changed();
      })),
      checkbox('켜기 (게임에서 발동)', story.enabled, (value) => {
        story.enabled = value;
        this.changed();
        this.renderListSoon();
      }),
    );
    const tabs = el('div', 'se-tabs');
    const issues = checkStory(story, this.checkContext());
    const errorCount = issues.filter((issue) => issue.level === 'error').length;
    for (const [id, label] of [
      ['steps', `단계 ${story.steps.length}`],
      ['trigger', '발동 조건'],
      ['check', `검사 ${errorCount ? `오류 ${errorCount}` : issues.length ? `주의 ${issues.length}` : '✓'}`],
    ] as const) {
      const tab = el('button', `se-tab${this.tab === id ? ' is-on' : ''}${id === 'check' && errorCount ? ' is-error' : ''}`, label);
      tab.type = 'button';
      tab.addEventListener('click', () => {
        this.tab = id;
        this.renderMain();
      });
      tabs.append(tab);
    }
    const content = el('div', 'se-content');
    if (this.tab === 'steps') content.append(this.stepsView(story, issues));
    else if (this.tab === 'trigger') content.append(triggerForm(story, context));
    else content.append(this.checkView(story, issues));
    this.main.replaceChildren(header, tabs, content);
  }

  private listTimer = 0;
  private renderListSoon(): void {
    window.clearTimeout(this.listTimer);
    this.listTimer = window.setTimeout(() => this.renderList(), 250);
  }

  private stepsView(story: StoryDef, issues: StoryIssue[]): HTMLElement {
    const wrap = el('div', 'se-steps');
    const toolbar = el('div', 'se-toolbar');
    const tool = (label: string, action: () => void, className = ''): HTMLButtonElement => {
      const node = el('button', `se-button ${className}`.trim(), label);
      node.type = 'button';
      node.addEventListener('click', action);
      toolbar.append(node);
      return node;
    };
    tool('+ 단계 추가', () => {
      this.paletteOpen = !this.paletteOpen;
      this.renderMain();
    }, 'is-primary');
    tool('▲', () => this.moveStep(-1));
    tool('▼', () => this.moveStep(1));
    tool('복제', () => this.duplicateStep());
    tool('삭제', () => this.deleteStep(), 'is-danger');
    tool('▶ 여기부터', () => void this.startPreview(Math.max(0, this.stepIndex)));
    tool('▶ 처음부터', () => void this.startPreview(0));
    wrap.append(toolbar);
    // 미리보기 설정 (플레이어 이름·스타터·등급)
    const settings = el('div', 'se-preview-settings');
    const savePreview = (): void => {
      try {
        localStorage.setItem(PREVIEW_KEY, JSON.stringify(this.preview));
      } catch {
        // 무시
      }
    };
    settings.append(
      el('span', 'se-field-label', '미리보기:'),
      textInput(this.preview.name, (value) => {
        this.preview.name = value;
        savePreview();
        this.refreshSidePreview();
      }, '플레이어 이름'),
      select(['0001', '0004', '0007', '0152', '0155', '0158', '0025', '0133'].flatMap((key) => {
        const entry = this.byKey.get(key);
        return entry ? [{ value: key, label: `스타터 ${entry.ko}` }] : [];
      }), this.preview.starter, (value) => {
        this.preview.starter = value;
        savePreview();
      }),
      select(['주니어', '슈퍼', '하이퍼', '마스터', '브레이브', '챔피언'].map((rank) => ({ value: rank, label: rank })), this.preview.rank, (value) => {
        this.preview.rank = value;
        savePreview();
      }),
    );
    wrap.append(settings);
    if (this.paletteOpen) wrap.append(this.palette());
    const rows = el('div', 'se-rows');
    story.steps.forEach((step, index) => rows.append(this.stepRow(step, index, issues)));
    if (story.steps.length === 0) rows.append(el('p', 'se-empty', '[+ 단계 추가]로 대사·배틀·가이드 등을 넣으세요.'));
    wrap.append(rows);
    return wrap;
  }

  private palette(): HTMLElement {
    const box = el('div', 'se-palette');
    const groups = [...new Set(STEP_KINDS.map((entry) => entry.group))];
    for (const group of groups) {
      const column = el('div', `se-palette-group ${GROUP_CLASS[group] ?? ''}`);
      column.append(el('strong', '', group));
      for (const entry of STEP_KINDS.filter((kind) => kind.group === group)) {
        const button = el('button', 'se-palette-item', entry.ko);
        button.type = 'button';
        button.addEventListener('click', () => this.insertStep(defaultStep(entry.kind, this.characters)));
        column.append(button);
      }
      box.append(column);
    }
    return box;
  }

  private stepRow(step: StoryStep, index: number, issues: StoryIssue[]): HTMLElement {
    const group = kindGroup(step.kind);
    const line = el('div', `se-step ${GROUP_CLASS[group] ?? ''}${index === this.stepIndex ? ' is-on' : ''}`);
    line.dataset.index = String(index);
    line.draggable = true;
    const mine = issues.filter((issue) => issue.step === index);
    const mark = mine.some((issue) => issue.level === 'error') ? 'is-error' : mine.length ? 'is-warn' : '';
    line.append(
      el('span', 'se-step-no', String(index + 1)),
      el('span', 'se-step-kind', kindKo(step.kind)),
      el('span', 'se-step-text', stepSummary(step, this.byKey)),
    );
    if (mark) {
      const badge = el('span', `se-dot ${mark}`);
      badge.title = mine.map((issue) => issue.message).join('\n');
      line.append(badge);
    }
    line.addEventListener('click', () => this.selectStep(index));
    line.addEventListener('dragstart', (event) => {
      this.dragFrom = index;
      event.dataTransfer?.setData('text/plain', String(index));
      line.classList.add('is-dragging');
    });
    line.addEventListener('dragend', () => line.classList.remove('is-dragging'));
    line.addEventListener('dragover', (event) => {
      event.preventDefault();
      line.classList.add('is-drop');
    });
    line.addEventListener('dragleave', () => line.classList.remove('is-drop'));
    line.addEventListener('drop', (event) => {
      event.preventDefault();
      line.classList.remove('is-drop');
      const from = this.dragFrom;
      this.dragFrom = -1;
      const steps = this.story()?.steps;
      if (!steps || from < 0 || from === index) return;
      const [moved] = steps.splice(from, 1);
      steps.splice(index, 0, moved);
      this.stepIndex = index;
      this.changed();
      this.renderMain();
      this.renderSide();
    });
    return line;
  }

  /** 고른 줄만 요약을 다시 쓴다 (입력 중 포커스를 잃지 않게) */
  private refreshStepRow(index: number): void {
    const step = this.story()?.steps[index];
    const line = this.main.querySelector<HTMLElement>(`.se-step[data-index="${index}"] .se-step-text`);
    if (step && line) line.textContent = stepSummary(step, this.byKey);
  }

  private checkView(story: StoryDef, issues: StoryIssue[]): HTMLElement {
    const wrap = el('div', 'se-checks');
    if (issues.length === 0) {
      wrap.append(el('p', 'se-ok', '문제가 없습니다.'));
      return wrap;
    }
    for (const issue of issues) {
      const item = el('button', `se-issue is-${issue.level}`);
      item.type = 'button';
      item.append(
        el('span', 'se-issue-level', issue.level === 'error' ? '오류' : '주의'),
        el('span', 'se-issue-where', issue.step === null ? '스토리' : `${issue.step + 1}번 ${kindKo(story.steps[issue.step]?.kind ?? 'end')}`),
        el('span', 'se-issue-text', issue.message),
      );
      item.addEventListener('click', () => {
        if (issue.step === null) {
          this.tab = 'trigger';
          this.renderMain();
          return;
        }
        this.tab = 'steps';
        this.stepIndex = issue.step;
        this.renderMain();
        this.renderSide();
        this.main.querySelector('.se-step.is-on')?.scrollIntoView({ block: 'center' });
      });
      wrap.append(item);
    }
    return wrap;
  }

  private renderSide(): void {
    const story = this.story();
    const step = story?.steps[this.stepIndex];
    if (!story || !step) {
      this.side.replaceChildren(this.helpView());
      return;
    }
    const head = el('div', 'se-side-head');
    head.append(el('strong', '', `${this.stepIndex + 1}. ${kindKo(step.kind)}`), el('span', 'se-side-id', step.id));
    const kind = select(STEP_KINDS.map((entry) => ({ value: entry.kind, label: `${entry.group} · ${entry.ko}` })), step.kind, async (value) => {
      if (!(await this.ask('종류를 바꾸면 이 스텝의 내용이 기본값으로 바뀝니다. 바꿀까요?', '바꾸기', '취소'))) {
        this.renderSide();
        return;
      }
      const next = defaultStep(value as StoryStep['kind'], this.characters);
      story.steps[this.stepIndex] = { ...next, id: step.id };
      this.changed();
      this.renderMain();
      this.renderSide();
    });
    const note = textInput(step.note ?? '', (value) => {
      step.note = value || undefined;
      this.changed();
    }, '메모 (재생에는 안 쓰임)');
    const preview = el('div', 'se-say-preview');
    const parts: HTMLElement[] = [head, row('종류', kind)];
    if (step.kind === 'battle') {
      // 배틀 전 화면(VS · 트레이너 그림 · 포켓몬 아이콘) 미리보기 (2026-10-26)
      const vs = el('button', 'se-button is-primary se-vs-preview', 'VS 화면 미리보기');
      vs.type = 'button';
      vs.dataset.vsPreview = '';
      vs.addEventListener('click', () => void this.openBattlePreview(step));
      parts.push(vs);
    }
    this.side.replaceChildren(...parts, stepForm(step, this.formContext()), row('메모', note), preview);
    this.refreshSidePreview();
  }

  /**
   * 배틀 스텝의 출전 고르는 화면(VS)을 그대로 띄워 본다 (2026-10-26). 세이브는 쓰지 않는다.
   * 내 쪽은 미리보기 설정(이름·스타터·등급)의 첫 파트너(+대여 포켓몬), 상대는 이 스텝의 팀·그림.
   */
  private async openBattlePreview(step: Extract<StoryStep, { kind: 'battle' }>): Promise<void> {
    const [{ FriendlyScreen }, career, runner] = await Promise.all([
      import('../friendlyScreen'),
      import('../../app/career'),
      import('./storyRunner'),
    ]);
    const starterEntry = this.byKey.get(this.preview.starter) ?? this.options.roster[0];
    if (!starterEntry) return;
    const save = career.createStarterCareer(this.preview.name || '플레이어', starterEntry, new Date(), 'male');
    save.player = { ...save.player, rank: this.preview.rank };
    const select = step.select ?? null;
    const fixedLevel = step.level50 === true;
    const rental = select && (select.source ?? 'rental') !== 'party';
    // 대여 경기에서 첫 파트너를 빼면(withStarter=false) 대여 포켓몬만
    const withStarter = !rental || select?.withStarter !== false;
    const pool = withStarter ? [...save.owned] : [];
    if (fixedLevel) {
      for (let i = 0; i < pool.length; i++) {
        const entry = this.byKey.get(pool[i].speciesKey);
        if (entry) pool[i] = career.normalizeOwned({ ...pool[i], level: 50, exp: 0 }, entry);
      }
    }
    if (rental && select) {
      const rentals: typeof pool = [];
      for (const key of select.rentals) {
        if (rentals.length >= select.rentalCount) break;
        const entry = this.byKey.get(key);
        if (!entry || (withStarter && key === starterEntry.key) || rentals.some((mon) => mon.speciesKey === key)) continue;
        const level = fixedLevel ? 50 : Math.max(1, Math.floor(select.rentalLevel) || 5);
        rentals.push(level === 5 ? career.createStarterOwned(entry) : career.createWildOwned(entry, level));
      }
      pool.push(...rentals);
    }
    const members = step.team
      .map((mon) => {
        const entry = this.byKey.get(mon.species);
        if (!entry) return null;
        const owned = runner.storyMonOwned(fixedLevel ? { ...mon, level: 50 } : mon, entry);
        return {
          species: entry.key,
          level: owned.level,
          nature: owned.nature ?? '',
          ability: owned.ability,
          moves: [...owned.moves],
          item: owned.item,
          ivs: owned.ivs ?? null,
          evs: null,
          shiny: owned.shiny,
          gender: owned.gender === 'male' || owned.gender === 'female' ? owned.gender : null,
        };
      })
      .filter((member): member is NonNullable<typeof member> => member !== null);
    const image = step.opponentCharacter ? characterImageUrl(this.characters, step.opponentCharacter) : null;
    const games = Math.max(1, Math.floor(step.games ?? 1));
    const party = !select || select.source === 'party';
    const pick = select ? Math.max(1, Math.min(party ? 6 : 3, select.pick)) : Math.max(1, Math.min(6, step.count || 1));
    let screen: InstanceType<typeof FriendlyScreen> | null = null;
    const close = (): void => {
      screen?.close();
      screen = null;
      closeButton.remove();
      this.root.hidden = false;
    };
    const closeButton = el('button', 'se-button se-vs-close', '미리보기 닫기 (Esc)');
    closeButton.type = 'button';
    closeButton.addEventListener('click', close);
    screen = new FriendlyScreen({
      career: save,
      playerTrainer: { name: save.player.name, image: `${ASSET_BASE}ui/character/male-portrait.png` },
      party: pool,
      squad: pool,
      plan: {
        week: 1,
        league: 'junior',
        drop: 0,
        trainer: {
          id: 'story-preview',
          name: step.opponent || '상대',
          image: image?.startsWith(ASSET_BASE) ? image.slice(ASSET_BASE.length) : image,
          color: '#c9a25a',
          startLeague: 'junior',
          rosters: { junior: [], super: [], hyper: [], master: [], brave: [] },
        },
        members,
      },
      status: { kind: 'today', week: 1, seasonName: select?.title ?? '배틀', weekday: '' },
      series: [],
      title: select?.title || '배틀',
      subtitle: select?.subtitle || (games > 1 ? `${games}판 ${Math.floor(games / 2) + 1}선` : '단판'),
      dateLabel: select?.title || step.opponent || '배틀',
      notice: party ? '미리보기: 내 쪽은 미리보기 설정의 첫 파트너만 보입니다.' : '',
      byKey: this.byKey,
      onChangeTactics: async () => undefined,
      onSquadChange: async () => undefined,
      onStart: async () => {
        throw new Error('미리보기에서는 출전할 수 없습니다. [미리보기 닫기]를 누르세요.');
      },
      onExit: close,
      ...(games > 1 ? { seriesGames: games } : { singleMatch: true }),
      metaText: party ? `최대 ${pick}마리` : `${pick}마리 출전`,
      pickMin: party ? Math.max(1, Math.min(pick, select?.pickMin ?? 1)) : pick,
      pickMax: pick,
      ...(party && select?.allowForfeit !== false && select
        ? {
            onForfeit: async () => {
              throw new Error('미리보기에서는 기권할 수 없습니다.');
            },
          }
        : {}),
    });
    this.root.hidden = true;
    screen.show();
    document.body.append(closeButton);
  }

  /** 대사 스텝이면 오른쪽 아래에 작은 대사창 미리보기 */
  private refreshSidePreview(): void {
    const box = this.side.querySelector<HTMLElement>('.se-say-preview');
    const step = this.story()?.steps[this.stepIndex];
    if (!box) return;
    if (!step || (step.kind !== 'say' && step.kind !== 'system')) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const starter = this.byKey.get(this.preview.starter)?.ko ?? '';
    const text = renderStoryText(step.text, { player: this.preview.name, starter, vars: { '@opponent': '오로라', '@item': '목탄' } });
    const image = step.kind === 'say' && step.speaker && step.speaker !== 'player' ? characterImageUrl(this.characters, step.speaker, step.expression ?? '') : null;
    const name = step.kind === 'system' ? '시스템' : step.name || (step.speaker === 'player' ? this.preview.name : this.characters.find((entry) => entry.id === step.speaker)?.name ?? step.speaker);
    const color = step.kind === 'say' ? this.characters.find((entry) => entry.id === step.speaker)?.color : '#8fd0ff';
    box.replaceChildren();
    if (image) {
      const img = document.createElement('img');
      img.src = image;
      img.alt = '';
      box.append(img);
    }
    const panel = el('div', `se-say-box${step.kind === 'system' ? ' is-system' : ''}`);
    const tag = el('span', 'se-say-tag', name);
    if (color) tag.style.color = color;
    panel.append(tag, el('p', 'se-say-text', text));
    box.append(panel);
  }

  private helpView(): HTMLElement {
    const box = el('div', 'se-help');
    box.innerHTML = `
      <h3>스토리 생성기</h3>
      <p>왼쪽에서 스토리를 고르고, 가운데에서 단계를 고르면 여기서 고칩니다.</p>
      <ul>
        <li><b>대사</b>: 캐릭터·표정·이름표·대사·효과음·배경음·연출</li>
        <li><b>선택지 → 변수로 분기</b>: 고른 값으로 표지로 이동</li>
        <li><b>배틀</b>: 결과(win/lose/draw)가 변수에 담겨 분기에 씁니다</li>
        <li><b>가이드</b>: 한 버튼만 누를 수 있게 막고 강조합니다</li>
        <li><b>체크포인트</b>: 앱을 껐다 켜면 여기서 다시. 받은 보상은 두 번 주지 않습니다</li>
      </ul>
      <p class="se-note">단축키: Ctrl+S 저장 · Ctrl+Z 되돌리기 · Ctrl+Y 다시 · ↑↓ 고르기 · Alt+↑↓ 옮기기 · Ctrl+D 복제 · Delete 삭제</p>
      <p class="se-note">스토리가 재생되는 동안 뉴스·탐험 귀환·부화·퇴원 팝업과 경기일 버튼은 기다렸다가 끝난 뒤에 뜹니다.</p>
    `;
    return box;
  }

  // ---- 스텝 다루기 ----

  private selectStep(index: number): void {
    this.stepIndex = index;
    this.main.querySelectorAll('.se-step').forEach((node) => node.classList.toggle('is-on', Number((node as HTMLElement).dataset.index) === index));
    this.main.querySelector('.se-step.is-on')?.scrollIntoView({ block: 'nearest' });
    this.renderSide();
  }

  private insertStep(step: StoryStep): void {
    const story = this.story();
    if (!story) return;
    const at = this.stepIndex >= 0 ? this.stepIndex + 1 : story.steps.length;
    story.steps.splice(at, 0, step);
    this.stepIndex = at;
    this.paletteOpen = false;
    this.changed();
    this.renderMain();
    this.renderSide();
    this.main.querySelector('.se-step.is-on')?.scrollIntoView({ block: 'nearest' });
  }

  private moveStep(dir: -1 | 1): void {
    const steps = this.story()?.steps;
    const from = this.stepIndex;
    const to = from + dir;
    if (!steps || from < 0 || to < 0 || to >= steps.length) return;
    [steps[from], steps[to]] = [steps[to], steps[from]];
    this.stepIndex = to;
    this.changed();
    this.renderMain();
  }

  private duplicateStep(): void {
    const step = this.story()?.steps[this.stepIndex];
    if (!step) return;
    this.insertStep({ ...clone(step), id: newStepId() });
  }

  private deleteStep(): void {
    const steps = this.story()?.steps;
    if (!steps || this.stepIndex < 0) return;
    steps.splice(this.stepIndex, 1);
    this.stepIndex = Math.min(this.stepIndex, steps.length - 1);
    this.changed();
    this.renderMain();
    this.renderSide();
  }

  // ---- 스토리 다루기 ----

  private addStory(): void {
    let n = this.file.stories.length + 1;
    while (this.file.stories.some((story) => story.id === `story-${n}`)) n += 1;
    const speaker = this.characters[0]?.id ?? '';
    this.file.stories.push({
      id: `story-${n}`,
      title: '새 스토리',
      // 처음에는 꺼 둔다 (다 만들기 전에 게임에서 발동하지 않게)
      enabled: false,
      priority: 0,
      repeat: 'once',
      trigger: { timing: 'home' },
      steps: [{ id: newStepId(), kind: 'say', speaker, expression: '', text: '{플레이어}, 안녕!' }],
    });
    this.storyIndex = this.file.stories.length - 1;
    this.stepIndex = 0;
    this.tab = 'steps';
    this.changed();
    this.render();
  }

  private duplicateStory(): void {
    const story = this.story();
    if (!story) return;
    const copy = clone(story);
    copy.id = `${story.id}-copy`;
    while (this.file.stories.some((entry) => entry.id === copy.id)) copy.id += '-1';
    copy.title = `${story.title} (복사)`;
    copy.enabled = false;
    this.file.stories.splice(this.storyIndex + 1, 0, copy);
    this.storyIndex += 1;
    this.changed();
    this.render();
  }

  private async deleteStory(): Promise<void> {
    const story = this.story();
    if (!story || !(await this.ask(`'${story.title}' 스토리를 지울까요? (저장하기 전까지는 되돌릴 수 있습니다)`, '지우기', '취소'))) return;
    this.file.stories.splice(this.storyIndex, 1);
    this.storyIndex = Math.max(0, this.storyIndex - 1);
    this.stepIndex = -1;
    this.changed();
    this.render();
  }

  // ---- 미리보기 ----

  private async startPreview(startIndex: number): Promise<void> {
    const story = this.story();
    if (!story) return;
    this.root.hidden = true;
    const preview = new StoryPreview({
      story: clone(story),
      characters: this.characters,
      roster: this.options.roster,
      startIndex,
      playerName: this.preview.name,
      starterKey: this.preview.starter,
      rank: this.preview.rank,
      // chain 스텝은 고치는 중인(저장 전) 목록에서 찾아 이어서 재생한다
      stories: () => this.file.stories,
      onEnd: (log) => {
        this.root.hidden = false;
        const warnings = log.filter((line) => line.startsWith('⚠'));
        this.setStatus(`미리보기 끝 · 기록 ${log.length}줄${warnings.length ? ` · ${warnings[0]}` : ''}`, warnings.length > 0);
      },
    });
    await preview.start();
  }

  // ---- 캐릭터 ----

  private async openCharacters(): Promise<void> {
    this.characters = await this.fetchCharacters();
    const overlay = el('div', 'se-modal');
    const panel = el('section', 'se-modal-panel');
    const close = el('button', 'se-button', '닫기');
    close.type = 'button';
    close.addEventListener('click', () => {
      overlay.remove();
      this.render();
    });
    const rescan = el('button', 'se-button', '폴더 다시 읽기');
    rescan.type = 'button';
    const add = el('button', 'se-button', '+ 새 캐릭터');
    add.type = 'button';
    const saveNames = el('button', 'se-button is-primary', '이름·색 저장');
    saveNames.type = 'button';
    const head = el('div', 'se-modal-head');
    head.append(el('strong', '', '캐릭터 · 표정'), rescan, add, saveNames, close);
    const note = el('p', 'se-note', 'public/assets/ui/story/characters/<캐릭터>/<표정>.webp — 폴더에 그림을 넣고 [폴더 다시 읽기]를 누르거나, 여기서 그림을 올리면 webp 로 바꿔 넣습니다.');
    const listBox = el('div', 'se-chars');
    const draw = (): void => {
      listBox.replaceChildren();
      for (const character of this.characters) {
        const card = el('div', 'se-char');
        const top = el('div', 'se-char-top');
        top.append(
          textInput(character.name, (value) => {
            character.name = value;
          }, '이름표'),
          (() => {
            const color = document.createElement('input');
            color.type = 'color';
            color.className = 'se-color';
            color.value = character.color;
            color.addEventListener('input', () => {
              character.color = color.value;
            });
            return color;
          })(),
          el('span', 'se-char-id', `폴더: ${character.id}`),
        );
        const faces = el('div', 'se-faces');
        for (const [expression, fileName] of Object.entries(character.expressions)) {
          const face = el('figure', 'se-face');
          const img = document.createElement('img');
          img.src = `${ASSET_BASE}ui/story/characters/${encodeURIComponent(character.id)}/${encodeURIComponent(fileName)}?t=${Date.now()}`;
          img.alt = expression;
          const del = el('button', 'se-mini is-danger', '×');
          del.type = 'button';
          del.title = '표정 지우기';
          del.addEventListener('click', async () => {
            if (!(await this.ask(`${character.name} 의 '${expression}' 표정 그림을 지울까요?`, '지우기', '취소'))) return;
            await this.postImage(character.id, expression, '', true);
            draw();
          });
          face.append(img, el('figcaption', '', expression), del);
          faces.append(face);
        }
        const upload = el('label', 'se-face is-add');
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/png,image/webp,image/jpeg';
        input.hidden = true;
        input.addEventListener('change', async () => {
          const file = input.files?.[0];
          if (!file) return;
          const expression = (await this.askText('표정 이름 (예: 기본, 웃음, 화남, 놀람)', file.name.replace(/\.[^.]+$/, '')))?.trim();
          input.value = '';
          if (!expression) return;
          const data = await toWebp(file);
          await this.postImage(character.id, expression, data, false);
          draw();
        });
        upload.append(input, el('span', '', '+ 표정 올리기'));
        faces.append(upload);
        card.append(top, faces);
        listBox.append(card);
      }
    };
    rescan.addEventListener('click', async () => {
      this.characters = await this.fetchCharacters();
      draw();
    });
    add.addEventListener('click', async () => {
      const name = (await this.askText('새 캐릭터 이름 (폴더 이름이 됩니다)'))?.trim();
      if (!name) return;
      if (this.characters.some((entry) => entry.id === name)) return;
      this.characters.push({ id: name, name, color: '#f3d27a', expressions: {} });
      await this.saveCharacters();
      draw();
    });
    saveNames.addEventListener('click', async () => {
      await this.saveCharacters();
      draw();
    });
    draw();
    panel.append(head, note, listBox);
    overlay.append(panel);
    this.root.append(overlay);
  }

  private async saveCharacters(): Promise<void> {
    try {
      const response = await fetch('/__dev/story-characters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: 1, characters: this.characters }),
      });
      if (!response.ok) throw new Error((await response.json()).error ?? response.statusText);
      this.characters = normalizeCharacterFile(await response.json()).characters;
      forgetStoryCache();
      this.setStatus('캐릭터 목록을 저장했습니다');
    } catch (error) {
      this.setStatus(`캐릭터를 저장하지 못했습니다: ${String(error)}`, true);
    }
  }

  private async postImage(character: string, expression: string, data: string, remove: boolean): Promise<void> {
    try {
      const response = await fetch('/__dev/story-character-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ character, expression, data, remove }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? response.statusText);
      this.characters = normalizeCharacterFile(result).characters;
      forgetStoryCache();
      this.setStatus(remove ? `'${expression}' 표정을 지웠습니다` : `'${expression}' 표정을 넣었습니다`);
    } catch (error) {
      this.setStatus(`그림을 저장하지 못했습니다: ${String(error)}`, true);
    }
  }
}

function timingKo(timing: StoryDef['trigger']['timing']): string {
  return timing === 'home' ? '목장' : timing === 'dayStart' ? '하루 시작' : timing === 'event' ? '사건' : '수동';
}

/** 올린 그림 → webp (캔버스, 품질 0.9) */
async function toWebp(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext('2d')?.drawImage(img, 0, 0);
    return canvas.toDataURL('image/webp', 0.9);
  } finally {
    URL.revokeObjectURL(url);
  }
}

