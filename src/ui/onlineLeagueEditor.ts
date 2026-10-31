// 개발자 모드 '온라인 리그' 탭 (2026-10-30, 데이터 src/app/onlineLeagueRules.ts).
// 위: [저장] · [되돌리기] · 이번 시즌 표시
// 왼쪽: 시즌 설정 목록 (시작 주 순서, 각 설정은 다음 설정 전까지 적용) + [+ 다음 주부터] [삭제]
// 오른쪽: 시작 주 · 제목 · 설명 · 규정(전설·환상·울트라비스트·패러독스 금지, 같은 포켓몬·같은 도구 금지, 금지 도구) · 보상 구간 표
// [저장] → POST /__dev/online-league → scripts/online-league.json(원본) + public/assets/data/online_league.json(게임) 둘 다.
// 서버 쪽 숫자(하루 도전 수·보상 최소 도전 수)는 Supabase online_league_settings 에서 바꾼다 (supabase/migrations/0002_online_league.sql).
import { ASSET_BASE, type RosterEntry } from '../assets/roster';
import { FURNITURE } from '../app/furnitureCatalog';
import {
  bracketLabel,
  defaultSeasonConfig,
  emptyBracket,
  loadOnlineLeague,
  MAX_REWARD_KINDS,
  normalizeOnlineLeague,
  rulesText,
  SEASON_PATTERN,
  seasonConfigFor,
  seasonIdAt,
  seasonRangeText,
  shiftSeason,
  type OnlineLeagueData,
  type OnlineLeagueRules,
  type OnlineSeasonConfig,
  type RewardBracket,
  type RewardItem,
} from '../app/onlineLeagueRules';
import { DATA } from '../game/data';
import { el } from './dom';
import { buildPickLists, MemberKit, type PickOption } from './memberEditor';
import './leagueEditor.css';
import './onlineLeagueEditor.css';

const SAVE_URL = '/__dev/online-league';

export interface OnlineLeagueEditorOptions {
  roster: () => RosterEntry[];
}

export class OnlineLeagueEditor {
  readonly root = el('section', 'dev-league dev-online');
  private settings: OnlineLeagueData | null = null;
  private savedJson = '';
  /** 고른 설정의 from */
  private selected = '';
  private readonly status = el('span', 'dev-league-status');
  private readonly now = el('span', 'dev-online-now');
  private readonly list = el('div', 'dev-league-trainers dev-online-list');
  private readonly form = el('div', 'dev-league-form');
  private itemOptions: PickOption[] = [];
  private furnitureOptions: PickOption[] = [];
  private loading: Promise<void> | null = null;
  private readonly kit = new MemberKit({
    byKey: () => new Map(),
    speciesOptions: () => [],
    itemOptions: () => this.itemOptions,
    changed: () => this.changed(),
    rerender: () => this.render(),
  });

  constructor(private readonly options: OnlineLeagueEditorOptions) {
    const head = el('div', 'dev-league-head');
    const save = el('button', 'btn-small dev-league-save', '저장');
    save.type = 'button';
    save.dataset.action = 'online-save';
    save.addEventListener('click', () => void this.save());
    const revert = el('button', 'btn-small', '되돌리기');
    revert.type = 'button';
    revert.dataset.action = 'online-revert';
    revert.addEventListener('click', () => this.revert());
    head.append(
      el(
        'p',
        'dev-hint',
        '온라인 리그 시즌(매주 월요일 0시, 한국 시간)마다 규정과 보상표를 정합니다. 각 설정은 시작 주부터 다음 설정 전까지 적용됩니다. 저장한 뒤 배포해야 게임에 반영됩니다.',
      ),
      this.now,
      save,
      revert,
      this.status,
    );
    const body = el('div', 'dev-league-body');
    body.append(this.list, this.form);
    this.root.append(head, body);
  }

  /** 탭을 열 때: 처음 한 번 파일에서 읽는다 */
  refresh(): Promise<void> {
    if (!this.loading) {
      this.loading = (async () => {
        this.itemOptions = buildPickLists(this.options.roster()).items;
        this.furnitureOptions = FURNITURE.map((def) => ({ value: def.id, label: def.name, hint: def.category, search: `${def.name} ${def.id} ${def.category}` }));
        this.settings = await loadOnlineLeague(ASSET_BASE);
        if (this.settings.seasons.length === 0) this.settings.seasons.push(defaultSeasonConfig(seasonIdAt()));
        this.savedJson = JSON.stringify(this.settings);
        this.selected = seasonConfigFor(this.settings, seasonIdAt()).from;
        this.render();
      })();
    } else if (this.settings) {
      this.render();
    }
    return this.loading;
  }

  /** probe·디버그용 */
  get data(): OnlineLeagueData | null {
    return this.settings;
  }

  get dirty(): boolean {
    return Boolean(this.settings) && JSON.stringify(this.settings) !== this.savedJson;
  }

  private current(): OnlineSeasonConfig | null {
    return this.settings?.seasons.find((s) => s.from === this.selected) ?? null;
  }

  private setStatus(text: string, tone: 'ok' | 'warn' | 'error' | '' = ''): void {
    this.status.textContent = text;
    this.status.dataset.tone = tone;
  }

  private changed(): void {
    this.setStatus(this.dirty ? '저장하지 않은 변경이 있습니다' : '저장됨', this.dirty ? 'warn' : 'ok');
    this.renderList();
  }

  private itemKo = (id: string): string => DATA.items[id]?.ko ?? id;

  // ---- 화면 ----

  private render(): void {
    if (!this.settings) return;
    const season = seasonIdAt();
    this.now.textContent = `이번 시즌 ${season} (${seasonRangeText(season)}) · 적용 중: ${seasonConfigFor(this.settings, season).title}`;
    this.renderList();
    this.renderForm();
    this.changed();
  }

  private renderList(): void {
    if (!this.settings) return;
    const season = seasonIdAt();
    const active = seasonConfigFor(this.settings, season).from;
    const tools = el('div', 'dev-title-tools');
    const add = el('button', 'btn-small', '+ 다음 설정');
    add.type = 'button';
    add.dataset.action = 'online-add';
    add.title = '마지막 설정 다음 주부터 시작하는 설정을 만듭니다 (마지막 설정을 복사)';
    add.addEventListener('click', () => this.addSeason());
    const remove = el('button', 'btn-small', '삭제');
    remove.type = 'button';
    remove.dataset.action = 'online-remove';
    remove.disabled = this.settings.seasons.length <= 1;
    remove.addEventListener('click', () => this.removeSeason());
    const duplicate = el('button', 'btn-small', '복제');
    duplicate.type = 'button';
    duplicate.dataset.action = 'online-duplicate';
    duplicate.title = '선택한 시즌 설정을 같은 값으로 복제합니다 (시작 주는 다음 빈 주)';
    duplicate.addEventListener('click', () => this.duplicateSeason());
    tools.append(add, duplicate, remove);
    const rows = this.settings.seasons.map((config) => {
      const row = el('button', 'dev-league-trainer dev-online-row');
      row.type = 'button';
      row.dataset.from = config.from;
      row.setAttribute('aria-pressed', String(config.from === this.selected));
      if (config.from === active) row.classList.add('is-active');
      const text = el('span', 'dev-league-trainer-text');
      text.append(
        el('strong', '', `${config.from}부터 · ${config.title}`),
        el('span', '', `${seasonRangeText(config.from).split(' ~ ')[0]}~${config.from === active ? ' (지금)' : config.from > season ? ' (예약)' : ''} · 보상 ${config.rewards.length}구간`),
      );
      row.append(text);
      row.addEventListener('click', () => {
        this.selected = config.from;
        this.render();
      });
      return row;
    });
    this.list.replaceChildren(el('p', 'dev-league-count', `시즌 설정 ${this.settings.seasons.length}개`), tools, ...rows);
  }

  private renderForm(): void {
    const config = this.current();
    if (!config) {
      this.form.replaceChildren(el('p', 'dev-hint', '왼쪽에서 설정을 고르세요.'));
      return;
    }
    // 시작 주: 이번 주 ~ 26주 뒤 중에서 (다른 설정과 겹치지 않게)
    const season = seasonIdAt();
    const weeks = new Set<string>([config.from]);
    for (let i = -4; i <= 26; i++) weeks.add(shiftSeason(season, i));
    const taken = new Set(this.settings!.seasons.map((s) => s.from).filter((from) => from !== config.from));
    const fromSelect = this.kit.select(
      [...weeks].sort().filter((w) => !taken.has(w)).map((w) => [w, `${w} · ${seasonRangeText(w)}`]),
      config.from,
      'from',
      (v) => {
        if (!SEASON_PATTERN.test(v)) return;
        config.from = v;
        this.selected = v;
        this.settings!.seasons.sort((a, b) => a.from.localeCompare(b.from));
        this.render();
      },
    );
    const fields = el('div', 'dev-league-fields');
    fields.append(
      this.kit.labeled('시작 주', fromSelect),
      this.textField('제목', config.title, 'title', 30, (v) => (config.title = v || '온라인 리그')),
    );
    const note = document.createElement('textarea');
    note.value = config.note;
    note.maxLength = 200;
    note.rows = 2;
    note.dataset.field = 'note';
    note.placeholder = '시즌 설명 (예: 전설 금지 시즌! 보상 2배)';
    note.addEventListener('input', () => {
      config.note = note.value.trim();
      this.changed();
    });
    const noteLabel = el('label', 'dev-league-field dev-title-desc');
    noteLabel.append(el('span', '', '설명'), note);

    // 규정
    const rules = el('div', 'dev-title-rules');
    const check = (label: string, field: Exclude<keyof OnlineLeagueRules, 'bannedItems'>): HTMLElement => {
      const wrap = el('label', 'dev-league-check');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = config.rules[field];
      input.dataset.field = field;
      input.addEventListener('change', () => {
        config.rules[field] = input.checked;
        this.renderRulesPreview();
        this.changed();
      });
      wrap.append(input, el('span', '', label));
      return wrap;
    };
    const ruleRow = el('div', 'dev-league-member-row');
    ruleRow.append(
      check('전설 금지', 'banLegendary'),
      check('환상 금지', 'banMythical'),
      check('울트라비스트 금지', 'banUltraBeast'),
      check('패러독스 금지', 'banParadox'),
      check('같은 포켓몬 금지', 'speciesClause'),
      check('같은 도구 금지', 'itemClause'),
    );
    const banned = el('div', 'dev-online-banned');
    banned.append(el('span', 'dev-title-types-label', '금지 도구'));
    config.rules.bannedItems.forEach((id, i) => {
      const chip = el('button', 'dev-online-chip', `${this.itemKo(id)} ✕`);
      chip.type = 'button';
      chip.dataset.item = id;
      chip.title = '빼기';
      chip.addEventListener('click', () => {
        config.rules.bannedItems.splice(i, 1);
        this.render();
      });
      banned.append(chip);
    });
    banned.append(
      this.kit.picker({
        field: 'banned-item',
        placeholder: '+ 금지 도구 찾기',
        options: this.itemOptions.filter((o) => !config.rules.bannedItems.includes(o.value)),
        value: '',
        onPick: (value) => {
          if (value && !config.rules.bannedItems.includes(value)) config.rules.bannedItems.push(value);
          this.render();
        },
      }),
    );
    const preview = el('p', 'dev-online-rules-preview');
    rules.append(el('p', 'dev-title-rules-title', '규정 (양측 Lv.50 고정 · 3판 2선승은 항상)'), ruleRow, banned, preview);

    // 보상표
    const rewards = el('div', 'dev-online-rewards');
    rewards.append(
      el('p', 'dev-title-rules-title', '보상 구간 (위에서부터 처음 맞는 구간 하나를 줍니다 · 시즌에 도전을 정해진 횟수 이상 한 사람만)'),
    );
    config.rewards.forEach((bracket, i) => rewards.append(this.bracketRow(config, bracket, i)));
    const addRow = el('div', 'dev-title-tools');
    const addRank = el('button', 'btn-small', '+ 순위 구간');
    addRank.type = 'button';
    addRank.dataset.action = 'reward-add-rank';
    addRank.addEventListener('click', () => {
      const last = [...config.rewards].reverse().find((b) => b.kind === 'rank');
      const from = last ? last.to + 1 : 1;
      config.rewards.push({ ...emptyBracket('rank'), from, to: from });
      this.render();
    });
    const addRating = el('button', 'btn-small', '+ 점수 구간');
    addRating.type = 'button';
    addRating.dataset.action = 'reward-add-rating';
    addRating.addEventListener('click', () => {
      config.rewards.push({ ...emptyBracket('rating'), min: 1000 });
      this.render();
    });
    addRow.append(addRank, addRating);
    rewards.append(addRow);
    this.form.replaceChildren(fields, noteLabel, rules, rewards);
    this.renderRulesPreview();
  }

  private renderRulesPreview(): void {
    const config = this.current();
    const preview = this.form.querySelector('.dev-online-rules-preview');
    if (config && preview) preview.textContent = `게임에 보이는 규정: ${rulesText(config.rules, this.itemKo).join(' · ')}`;
  }

  private bracketRow(config: OnlineSeasonConfig, bracket: RewardBracket, index: number): HTMLElement {
    const row = el('div', 'dev-online-bracket');
    row.dataset.bracket = String(index);
    const num = (field: 'from' | 'to' | 'min' | 'money', value: number, min: number, max: number, width = 'is-short'): HTMLInputElement => {
      const input = document.createElement('input');
      input.type = 'number';
      input.min = String(min);
      input.max = String(max);
      input.value = String(value);
      input.dataset.field = field;
      input.className = width;
      input.addEventListener('input', () => {
        const n = Math.round(Number(input.value));
        if (!Number.isFinite(n)) return;
        bracket[field] = Math.min(max, Math.max(min, n));
        if (field === 'from' && bracket.to < bracket.from) bracket.to = bracket.from;
        title.textContent = bracketLabel(bracket);
        this.changed();
      });
      return input;
    };
    const title = el('strong', 'dev-online-bracket-title', bracketLabel(bracket));
    const head = el('div', 'dev-online-bracket-head');
    const kind = this.kit.select(
      [
        ['rank', '순위'],
        ['rating', '점수'],
      ],
      bracket.kind,
      'kind',
      (v) => {
        bracket.kind = v === 'rating' ? 'rating' : 'rank';
        this.render();
      },
    );
    head.append(title, kind);
    if (bracket.kind === 'rank') {
      head.append(num('from', bracket.from, 1, 100000), el('span', '', '위 ~'), num('to', bracket.to, 1, 100000), el('span', '', '위'));
    } else {
      head.append(num('min', bracket.min, 0, 10000), el('span', '', '점 이상'));
    }
    const label = document.createElement('input');
    label.type = 'text';
    label.maxLength = 20;
    label.placeholder = '이름 (비우면 조건)';
    label.value = bracket.label;
    label.dataset.field = 'label';
    label.addEventListener('input', () => {
      bracket.label = label.value.trim();
      title.textContent = bracketLabel(bracket);
      this.changed();
    });
    const tool = (text: string, action: string, run: () => void, disabled = false): HTMLButtonElement => {
      const button = el('button', 'btn-small', text);
      button.type = 'button';
      button.dataset.action = action;
      button.disabled = disabled;
      button.addEventListener('click', run);
      return button;
    };
    head.append(
      label,
      tool('▲', 'reward-up', () => this.moveBracket(config, index, -1), index === 0),
      tool('▼', 'reward-down', () => this.moveBracket(config, index, 1), index === config.rewards.length - 1),
      tool('삭제', 'reward-remove', () => {
        config.rewards.splice(index, 1);
        this.render();
      }),
    );

    const prize = el('div', 'dev-online-bracket-prize');
    prize.append(this.kit.labeled('돈(G)', num('money', bracket.money, 0, 10_000_000, 'is-long')));
    // 도구·가구는 여러 종류를 개수와 함께 (2026-10-30 사용자: 1~3위에 트로피 + 견고라스 동상)
    const rewardList = (list: RewardItem[], kind: 'item' | 'furniture', target: HTMLElement): void => {
      const options = kind === 'item' ? this.itemOptions : this.furnitureOptions;
      const nameOf = (id: string): string => options.find((o) => o.value === id)?.label ?? id;
      list.forEach((entry, i) => {
        const qty = document.createElement('input');
        qty.type = 'number';
        qty.min = '1';
        qty.max = '99';
        qty.value = String(entry.qty);
        qty.className = 'is-short';
        qty.dataset.field = `${kind}-qty`;
        qty.addEventListener('input', () => {
          const n = Math.round(Number(qty.value));
          if (Number.isFinite(n)) entry.qty = Math.min(99, Math.max(1, n));
          this.changed();
        });
        const chip = el('span', `dev-online-prize-item is-${kind}`);
        chip.dataset[kind === 'item' ? 'item' : 'furniture'] = entry.id;
        chip.append(el('span', '', nameOf(entry.id)), el('span', '', '×'), qty, tool('✕', `reward-${kind}-remove`, () => {
          list.splice(i, 1);
          this.render();
        }));
        target.append(chip);
      });
      if (list.length < MAX_REWARD_KINDS) {
        target.append(
          this.kit.picker({
            field: `reward-${kind}`,
            placeholder: kind === 'item' ? '+ 아이템' : '+ 가구·트로피',
            options,
            value: '',
            onPick: (value) => {
              if (!value) return;
              const same = list.find((it) => it.id === value);
              if (same) same.qty = Math.min(99, same.qty + 1);
              else list.push({ id: value, qty: 1 });
              this.render();
            },
          }),
        );
      }
    };
    rewardList(bracket.items, 'item', prize);
    const furniture = el('div', 'dev-online-bracket-prize');
    furniture.append(el('span', 'dev-online-prize-label', '가구·트로피'));
    rewardList(bracket.furniture, 'furniture', furniture);
    row.append(head, prize, furniture);
    return row;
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

  private addSeason(): void {
    if (!this.settings) return;
    const last = this.settings.seasons[this.settings.seasons.length - 1];
    const now = seasonIdAt();
    let from = last ? shiftSeason(last.from, 1) : now;
    if (from < now) from = shiftSeason(now, 1);
    const copy: OnlineSeasonConfig = last ? (JSON.parse(JSON.stringify(last)) as OnlineSeasonConfig) : defaultSeasonConfig(from);
    copy.from = from;
    this.settings.seasons.push(copy);
    this.selected = from;
    this.render();
  }

  /** 선택한 시즌 설정을 값 그대로 복제한다. 시작 주만 다음 빈 주로 옮긴다. */
  private duplicateSeason(): void {
    if (!this.settings) return;
    const source = this.current();
    if (!source) return;
    const taken = new Set(this.settings.seasons.map((season) => season.from));
    let from = shiftSeason(source.from, 1);
    while (taken.has(from)) from = shiftSeason(from, 1);
    const copy: OnlineSeasonConfig = JSON.parse(JSON.stringify(source)) as OnlineSeasonConfig;
    copy.from = from;
    this.settings.seasons.push(copy);
    this.settings.seasons.sort((a, b) => a.from.localeCompare(b.from));
    this.selected = from;
    this.render();
  }

  private removeSeason(): void {
    if (!this.settings || this.settings.seasons.length <= 1) return;
    const index = this.settings.seasons.findIndex((s) => s.from === this.selected);
    if (index < 0) return;
    this.settings.seasons.splice(index, 1);
    this.selected = (this.settings.seasons[index] ?? this.settings.seasons[index - 1]).from;
    this.render();
  }

  private moveBracket(config: OnlineSeasonConfig, index: number, step: number): void {
    const other = index + step;
    if (other < 0 || other >= config.rewards.length) return;
    [config.rewards[index], config.rewards[other]] = [config.rewards[other], config.rewards[index]];
    this.render();
  }

  // ---- 저장 ----

  private revert(): void {
    if (!this.savedJson) return;
    this.settings = normalizeOnlineLeague(JSON.parse(this.savedJson));
    if (!this.current()) this.selected = this.settings.seasons[0]?.from ?? '';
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
      const body = (await response.json()) as { ok?: boolean; settings?: OnlineLeagueData; error?: string };
      if (!response.ok || !body.settings) throw new Error(body.error ?? `저장 실패 (${response.status})`);
      this.settings = normalizeOnlineLeague(body.settings);
      this.savedJson = JSON.stringify(this.settings);
      if (!this.current()) this.selected = this.settings.seasons[0]?.from ?? '';
      this.render();
      this.setStatus('저장됨', 'ok');
      return true;
    } catch (error) {
      this.setStatus(`저장하지 못했습니다: ${(error as Error).message}`, 'error');
      return false;
    }
  }
}

