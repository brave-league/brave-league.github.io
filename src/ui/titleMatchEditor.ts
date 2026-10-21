// 개발자 모드 '타이틀 매치' 탭 (2026-10-21, 데이터 src/app/titleMatchData.ts, 규칙 src/app/titleMatch.ts).
// 위: 계절 탭(봄·여름·가을·겨울) · ★ 거르기 · [저장] · [되돌리기]
// 왼쪽: 그 계절 매치 목록(순서대로) + [추가] [삭제] [위로] [아래로]
// 오른쪽: 이름·설명·★·형식·맵(배틀장, 비우면 지금 고른 맵)·출전 수(내 쪽:상대 쪽)·규정(Lv 이하·Lv 고정·허용/금지 타입·메가/도구/전설 금지)·상대 팀(멤버 카드, 리그 설정과 같은 부품)
// [저장] → POST /__dev/title-matches → scripts/title-matches.json(원본) + public/assets/data/title_matches.json(게임) 둘 다. [되돌리기] → 마지막 저장본.
// 경고(팀 수 ≠ 상대 수, 같은 종 중복, 메가스톤 2개 이상, 모르는 종·기술, 배울 수 없는 기술 …)는 저장을 막지 않는다.
import { ASSET_BASE, type RosterEntry } from '../assets/roster';
import { emptyMember, type LeagueMember } from '../app/league';
import {
  loadTitleMatches,
  normalizeTitleMatches,
  TITLE_KINDS,
  TITLE_MAX_TEAM,
  TITLE_SEASONS,
  type TitleKind,
  type TitleMatch,
  type TitleMatchSettings,
  type TitleSeason,
} from '../app/titleMatchData';
import { DATA } from '../game/data';
import { mapList } from '../game/maps';
import { isMegaStone } from '../game/items';
import { el } from './dom';
import { buildPickLists, MemberKit, memberWarnings, type PickOption } from './memberEditor';
import './leagueEditor.css';
import './titleMatchEditor.css';

const SAVE_URL = '/__dev/title-matches';
const SEASON_ID: Record<TitleSeason, string> = { 봄: 'spring', 여름: 'summer', 가을: 'autumn', 겨울: 'winter' };
/** 타입 체크 칸 순서 (data/types.json 키) */
const TYPE_IDS = ['Normal', 'Fire', 'Water', 'Grass', 'Electric', 'Ice', 'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'];

export interface TitleMatchEditorOptions {
  roster: () => RosterEntry[];
}

export class TitleMatchEditor {
  readonly root = el('section', 'dev-league dev-title');
  private settings: TitleMatchSettings | null = null;
  private savedJson = '';
  private season: TitleSeason = '봄';
  /** 0 = 모든 ★ */
  private starFilter = 0;
  private matchId = '';
  private readonly status = el('span', 'dev-league-status');
  private readonly seasonTabs = el('div', 'segmented dev-league-tabs');
  private readonly starTabs = el('div', 'segmented dev-title-stars');
  private readonly list = el('div', 'dev-league-trainers dev-title-list');
  private readonly form = el('div', 'dev-league-form');
  private speciesOptions: PickOption[] = [];
  private itemOptions: PickOption[] = [];
  private byKey = new Map<string, RosterEntry>();
  private loading: Promise<void> | null = null;
  private readonly kit = new MemberKit({
    byKey: () => this.byKey,
    speciesOptions: () => this.speciesOptions,
    itemOptions: () => this.itemOptions,
    changed: () => this.changed(),
    rerender: () => this.render(),
  });

  constructor(private readonly options: TitleMatchEditorOptions) {
    const head = el('div', 'dev-league-head');
    const save = el('button', 'btn-small dev-league-save', '저장');
    save.type = 'button';
    save.dataset.action = 'title-save';
    save.addEventListener('click', () => void this.save());
    const revert = el('button', 'btn-small', '되돌리기');
    revert.type = 'button';
    revert.dataset.action = 'title-revert';
    revert.addEventListener('click', () => this.revert());
    head.append(
      el('p', 'dev-hint', '계절마다 타이틀 매치(난이도 ★1~5, 형식·규정·상대 팀)를 고칩니다. 저장하면 scripts/title-matches.json 과 게임 데이터에 같이 들어갑니다.'),
      this.seasonTabs,
      this.starTabs,
      save,
      revert,
      this.status,
    );
    const body = el('div', 'dev-league-body');
    body.append(this.list, this.form);
    this.root.append(head, body);
    for (const season of TITLE_SEASONS) {
      const button = el('button', 'segment', season);
      button.type = 'button';
      button.dataset.season = season;
      button.addEventListener('click', () => {
        this.season = season;
        this.matchId = this.visible()[0]?.id ?? '';
        this.render();
      });
      this.seasonTabs.append(button);
    }
    for (const n of [0, 1, 2, 3, 4, 5]) {
      const button = el('button', 'segment', n === 0 ? '전체' : `★${n}`);
      button.type = 'button';
      button.dataset.stars = String(n);
      button.addEventListener('click', () => {
        this.starFilter = n;
        if (!this.visible().some((m) => m.id === this.matchId)) this.matchId = this.visible()[0]?.id ?? '';
        this.render();
      });
      this.starTabs.append(button);
    }
  }

  /** 탭을 열 때: 처음 한 번 파일에서 읽는다 */
  refresh(): Promise<void> {
    if (!this.loading) {
      this.loading = (async () => {
        const lists = buildPickLists(this.options.roster());
        this.byKey = lists.byKey;
        this.speciesOptions = lists.species;
        this.itemOptions = lists.items;
        this.settings = await loadTitleMatches(ASSET_BASE);
        this.savedJson = JSON.stringify(this.settings);
        this.matchId = this.visible()[0]?.id ?? '';
        this.render();
      })();
    } else if (this.settings) {
      this.render();
    }
    return this.loading;
  }

  /** probe·디버그용 */
  get data(): TitleMatchSettings | null {
    return this.settings;
  }

  get dirty(): boolean {
    return Boolean(this.settings) && JSON.stringify(this.settings) !== this.savedJson;
  }

  /** 이 계절의 매치 (순서대로) */
  private seasonMatches(): TitleMatch[] {
    return (this.settings?.matches ?? []).filter((m) => m.season === this.season).sort((a, b) => a.order - b.order);
  }

  /** 왼쪽 목록에 보이는 매치 (★ 거르기) */
  private visible(): TitleMatch[] {
    return this.seasonMatches().filter((m) => this.starFilter === 0 || m.stars === this.starFilter);
  }

  private current(): TitleMatch | null {
    return this.settings?.matches.find((m) => m.id === this.matchId) ?? null;
  }

  private setStatus(text: string, tone: 'ok' | 'warn' | 'error' | '' = ''): void {
    this.status.textContent = text;
    this.status.dataset.tone = tone;
  }

  private changed(): void {
    this.setStatus(this.dirty ? '저장하지 않은 변경이 있습니다' : '저장됨', this.dirty ? 'warn' : 'ok');
    this.renderList();
    this.renderWarnings();
  }

  // ---- 화면 ----

  private render(): void {
    if (!this.settings) return;
    for (const button of this.seasonTabs.querySelectorAll<HTMLButtonElement>('[data-season]')) {
      const season = button.dataset.season as TitleSeason;
      button.setAttribute('aria-pressed', String(season === this.season));
      button.textContent = `${season} ${this.settings.matches.filter((m) => m.season === season).length}`;
    }
    for (const button of this.starTabs.querySelectorAll<HTMLButtonElement>('[data-stars]')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.stars) === this.starFilter));
    }
    this.renderList();
    this.renderForm();
    this.changed();
  }

  private renderList(): void {
    if (!this.settings) return;
    const tools = el('div', 'dev-title-tools');
    const tool = (label: string, action: string, run: () => void, disabled = false): HTMLButtonElement => {
      const button = el('button', 'btn-small', label);
      button.type = 'button';
      button.dataset.action = action;
      button.disabled = disabled;
      button.addEventListener('click', run);
      return button;
    };
    const current = this.current();
    tools.append(
      tool('+ 추가', 'title-add', () => this.addMatch()),
      tool('삭제', 'title-remove', () => this.removeMatch(), !current),
      tool('▲', 'title-up', () => this.moveMatch(-1), !current),
      tool('▼', 'title-down', () => this.moveMatch(1), !current),
    );
    const rows = this.visible().map((match) => {
      const row = el('button', 'dev-league-trainer dev-title-row');
      row.type = 'button';
      row.dataset.match = match.id;
      row.setAttribute('aria-pressed', String(match.id === this.matchId));
      const text = el('span', 'dev-league-trainer-text');
      text.append(
        el('strong', '', `${match.order}. ${match.name || '(이름 없음)'}`),
        el('span', '', `${'★'.repeat(match.stars)} · ${match.playerCount}:${match.enemyCount} ${match.kind} · 팀 ${match.team.length}`),
      );
      row.append(text);
      row.addEventListener('click', () => {
        this.matchId = match.id;
        this.render();
      });
      return row;
    });
    this.list.replaceChildren(el('p', 'dev-league-count', `${this.season} · ${this.seasonMatches().length}개`), tools, ...rows);
  }

  private renderForm(): void {
    const match = this.current();
    if (!match) {
      this.form.replaceChildren(el('p', 'dev-hint', '왼쪽에서 매치를 고르거나 [+ 추가]를 누르세요.'));
      return;
    }
    const fields = el('div', 'dev-league-fields dev-title-fields');
    fields.append(
      el('span', 'dev-title-id', match.id),
      this.textField('이름', match.name, 'name', 30, (v) => (match.name = v)),
      this.kit.labeled(
        '난이도',
        this.kit.select([1, 2, 3, 4, 5].map((n) => [String(n), `★${n}`]), String(match.stars), 'stars', (v) => {
          match.stars = Number(v);
          this.render();
        }),
      ),
      this.kit.labeled(
        '형식',
        this.kit.select(TITLE_KINDS.map((k) => [k, k]), match.kind, 'kind', (v) => (match.kind = v as TitleKind)),
      ),
      this.kit.labeled(
        '맵',
        this.kit.select(
          [['', '(지금 고른 맵)'], ...mapList().map((m) => [m.key, m.ko]), ...(match.map && !mapList().some((m) => m.key === match.map) ? [[match.map, `${match.map} (없는 맵)`]] : [])],
          match.map ?? '',
          'map',
          (v) => {
            if (v) match.map = v;
            else delete match.map;
          },
        ),
      ),
      this.kit.labeled('내 쪽', this.countSelect(match.playerCount, 'playerCount', (n) => (match.playerCount = n))),
      this.kit.labeled('상대 쪽', this.countSelect(match.enemyCount, 'enemyCount', (n) => {
        match.enemyCount = n;
        this.render();
      })),
    );
    const desc = document.createElement('textarea');
    desc.value = match.desc;
    desc.maxLength = 200;
    desc.rows = 2;
    desc.dataset.field = 'desc';
    desc.addEventListener('input', () => {
      match.desc = desc.value.trim();
      this.changed();
    });
    const descLabel = el('label', 'dev-league-field dev-title-desc');
    descLabel.append(el('span', '', '설명'), desc);

    // 규정
    const rules = el('div', 'dev-title-rules');
    const levelInput = (field: 'maxLevel' | 'fixedLevel'): HTMLInputElement => {
      const input = document.createElement('input');
      input.type = 'number';
      input.min = '1';
      input.max = '100';
      input.placeholder = '없음';
      input.value = match.rules[field] !== undefined ? String(match.rules[field]) : '';
      input.dataset.field = field;
      input.addEventListener('input', () => {
        const n = Math.round(Number(input.value));
        if (input.value.trim() === '' || !Number.isFinite(n) || n < 1) delete match.rules[field];
        else match.rules[field] = Math.min(100, n);
        this.changed();
      });
      return input;
    };
    const check = (label: string, field: 'noMega' | 'noItems' | 'noLegend'): HTMLElement => {
      const wrap = el('label', 'dev-league-check');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = match.rules[field] === true;
      input.dataset.field = field;
      input.addEventListener('change', () => {
        if (input.checked) match.rules[field] = true;
        else delete match.rules[field];
        this.changed();
      });
      wrap.append(input, el('span', '', label));
      return wrap;
    };
    const ruleRow = el('div', 'dev-league-member-row');
    ruleRow.append(
      this.kit.labeled('Lv 이하', levelInput('maxLevel')),
      this.kit.labeled('양측 Lv 고정', levelInput('fixedLevel')),
      check('메가 금지', 'noMega'),
      check('도구 금지', 'noItems'),
      check('전설·환상 금지', 'noLegend'),
    );
    rules.append(el('p', 'dev-title-rules-title', '규정 (레벨 고정만 양쪽, 나머지는 플레이어 쪽)'), ruleRow, this.typeChecks(match, 'allowTypes', '허용 타입 (하나라도)'), this.typeChecks(match, 'banTypes', '금지 타입'));

    // 상대 팀
    const members = el('div', 'dev-league-members');
    match.team.forEach((member, i) =>
      members.append(
        this.kit.memberCard(member, i, () => {
          match.team.splice(i, 1);
          this.render();
        }),
      ),
    );
    const add = el('button', 'btn-small dev-league-add', `+ 상대 포켓몬 추가 (${match.team.length}/${match.enemyCount})`);
    add.type = 'button';
    add.dataset.action = 'add-member';
    add.disabled = match.team.length >= TITLE_MAX_TEAM;
    add.addEventListener('click', () => {
      if (match.team.length >= TITLE_MAX_TEAM) return;
      match.team.push(emptyMember());
      this.render();
    });
    const warnings = el('ul', 'dev-league-warnings');
    this.form.replaceChildren(fields, descLabel, rules, members, add, warnings);
    this.renderWarnings();
  }

  private countSelect(value: number, field: string, set: (n: number) => void): HTMLSelectElement {
    return this.kit.select(
      Array.from({ length: TITLE_MAX_TEAM }, (_, i) => [String(i + 1), `${i + 1}마리`]),
      String(value),
      field,
      (v) => set(Number(v)),
    );
  }

  private typeChecks(match: TitleMatch, field: 'allowTypes' | 'banTypes', label: string): HTMLElement {
    const wrap = el('div', 'dev-title-types');
    wrap.dataset.field = field;
    wrap.append(el('span', 'dev-title-types-label', label));
    const chosen = new Set(match.rules[field] ?? []);
    for (const type of TYPE_IDS) {
      const item = el('label', 'dev-league-check');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = chosen.has(type);
      input.dataset.type = type;
      input.addEventListener('change', () => {
        if (input.checked) chosen.add(type);
        else chosen.delete(type);
        const list = TYPE_IDS.filter((t) => chosen.has(t));
        if (list.length > 0) match.rules[field] = list;
        else delete match.rules[field];
        this.changed();
      });
      item.append(input, el('span', '', DATA.types[type]?.ko ?? type));
      wrap.append(item);
    }
    return wrap;
  }

  private textField(label: string, value: string, field: string, max: number, set: (v: string) => void): HTMLElement {
    const wrap = el('label', 'dev-league-field');
    const input = document.createElement('input');
    input.type = 'text';
    input.value = value;
    input.maxLength = max;
    input.dataset.field = field;
    input.addEventListener('input', () => {
      set(input.value.trim());
      this.changed();
    });
    wrap.append(el('span', '', label), input);
    return wrap;
  }

  // ---- 목록 고치기 ----

  private addMatch(): void {
    if (!this.settings) return;
    const prefix = SEASON_ID[this.season];
    const ids = new Set(this.settings.matches.map((m) => m.id));
    let n = this.seasonMatches().length + 1;
    while (ids.has(`${prefix}_${String(n).padStart(2, '0')}`)) n++;
    const order = Math.max(0, ...this.seasonMatches().map((m) => m.order)) + 1;
    const match: TitleMatch = {
      id: `${prefix}_${String(n).padStart(2, '0')}`,
      season: this.season,
      order,
      name: '',
      stars: this.starFilter || 1,
      kind: '정규전',
      playerCount: 3,
      enemyCount: 3,
      rules: {},
      desc: '',
      team: [] as LeagueMember[],
    };
    this.settings.matches.push(match);
    this.matchId = match.id;
    this.render();
  }

  private removeMatch(): void {
    if (!this.settings) return;
    const match = this.current();
    if (!match) return;
    const list = this.visible();
    const index = list.indexOf(match);
    this.settings.matches = this.settings.matches.filter((m) => m !== match);
    // 순서를 1부터 다시 매긴다
    this.seasonMatches().forEach((m, i) => (m.order = i + 1));
    this.matchId = (list[index + 1] ?? list[index - 1])?.id ?? '';
    this.render();
  }

  /** 계절 안 순서를 한 칸 옮긴다 (★ 거르기와 상관없이 계절 전체 순서 기준) */
  private moveMatch(step: number): void {
    const match = this.current();
    if (!match) return;
    const all = this.seasonMatches();
    const index = all.indexOf(match);
    const other = all[index + step];
    if (!other) return;
    [match.order, other.order] = [other.order, match.order];
    this.render();
  }

  // ---- 검사 ----

  /** 이 매치의 문제 (저장은 막지 않는다) */
  warningsOf(match: TitleMatch): string[] {
    const out: string[] = [];
    if (!match.name) out.push('이름이 비었습니다.');
    if (match.team.length !== match.enemyCount) out.push(`상대 팀이 ${match.team.length}마리입니다 (상대 쪽 ${match.enemyCount}마리).`);
    const species = match.team.map((m) => m.species).filter(Boolean);
    if (new Set(species).size !== species.length) out.push('같은 포켓몬이 두 번 들어 있습니다.');
    const megas = match.team.filter((m) => m.item && isMegaStone(m.item)).length;
    if (megas > 1) out.push(`메가스톤이 ${megas}개입니다 (팀당 1마리).`);
    if (match.rules.allowTypes && match.rules.banTypes?.some((t) => match.rules.allowTypes!.includes(t))) out.push('같은 타입이 허용·금지에 모두 들어 있습니다.');
    if (match.map && !mapList().some((m) => m.key === match.map)) out.push(`없는 맵입니다: ${match.map}`);
    match.team.forEach((member, i) => out.push(...memberWarnings(member, `상대 ${i + 1}번`, this.byKey)));
    return out;
  }

  private renderWarnings(): void {
    const list = this.form.querySelector('.dev-league-warnings');
    const match = this.current();
    if (!list || !match) return;
    const warnings = this.warningsOf(match);
    list.replaceChildren(...warnings.map((w) => el('li', '', w)));
    (list as HTMLElement).hidden = warnings.length === 0;
  }

  // ---- 저장 ----

  private revert(): void {
    if (!this.savedJson) return;
    this.settings = normalizeTitleMatches(JSON.parse(this.savedJson));
    if (!this.current()) this.matchId = this.visible()[0]?.id ?? '';
    this.render();
    this.setStatus('마지막 저장본으로 되돌렸습니다', 'ok');
  }

  async save(): Promise<boolean> {
    if (!this.settings) return false;
    this.setStatus('저장 중…');
    try {
      const response = await fetch(SAVE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.settings),
      });
      const body = (await response.json()) as { ok?: boolean; settings?: TitleMatchSettings; error?: string };
      if (!response.ok || !body.settings) throw new Error(body.error ?? `저장 실패 (${response.status})`);
      this.settings = normalizeTitleMatches(body.settings);
      this.savedJson = JSON.stringify(this.settings);
      this.render();
      this.setStatus('저장됨', 'ok');
      return true;
    } catch (error) {
      this.setStatus(`저장하지 못했습니다: ${(error as Error).message}`, 'error');
      return false;
    }
  }
}
