// 개발자 모드 편집기 공용 부품 (2026-10-21, 리그 설정 src/ui/leagueEditor.ts 에서 꺼냄 → 타이틀 매치 src/ui/titleMatchEditor.ts 도 쓴다).
// - picker: 검색해서 고르는 칸 (datalist 대신 — 앱 창에서 datalist 목록이 휠로 내려가지 않았다)
// - memberCard: 포켓몬 한 마리 카드 (LeagueMember: 종·Lv·성격·특성·도구·성별·이로치·기술 4·접은 개체값/노력치)
// 모양(CSS)은 leagueEditor.css 의 dev-league-* 를 같이 쓴다.
import { portraitUrl, type RosterEntry } from '../assets/roster';
import { MAX_MOVES, type LeagueMember, type LeagueStats } from '../app/league';
import { NATURES } from '../game/build';
import { DATA, learnableMoves } from '../game/data';
import { el } from './dom';
import './leagueEditor.css';

export const STAT_LABELS: Array<[keyof LeagueStats, string]> = [
  ['hp', 'HP'],
  ['atk', '공격'],
  ['def', '방어'],
  ['spa', '특공'],
  ['spd', '특방'],
  ['spe', '스피드'],
];
const STAT_KO: Record<string, string> = { hp: 'HP', atk: '공격', def: '방어', spa: '특공', spd: '특방', spe: '스피드' };

/** 검색 고르기 칸의 항목 */
export interface PickOption {
  value: string;
  label: string;
  /** 오른쪽 작은 글 (번호·타입·위력 등) */
  hint?: string;
  /** 검색에 쓰는 글 (없으면 label + value) */
  search?: string;
}

export interface MemberKitHooks {
  byKey: () => Map<string, RosterEntry>;
  speciesOptions: () => PickOption[];
  itemOptions: () => PickOption[];
  /** 값만 바뀜 (경고·목록만 다시) */
  changed: () => void;
  /** 모양이 바뀜 (종·기술·이로치 등: 판 전체를 다시 그림) */
  rerender: () => void;
}

/** 로스터(출전 가능한 포켓몬)로 포켓몬·도구 고르기 목록을 만든다 */
export function buildPickLists(roster: RosterEntry[]): { byKey: Map<string, RosterEntry>; species: PickOption[]; items: PickOption[] } {
  const usable = roster.filter((entry) => entry.available);
  return {
    byKey: new Map(usable.map((entry) => [entry.key, entry])),
    species: usable.map((entry) => ({
      value: entry.key,
      label: entry.ko,
      hint: `No.${entry.no}${entry.key !== entry.no ? ` (${entry.key})` : ''} · ${entry.types.map((t) => DATA.types[t]?.ko ?? t).join('·')}`,
      search: `${entry.ko} ${entry.key} ${Number(entry.no)} ${entry.dataId ?? ''}`,
    })),
    items: Object.entries(DATA.items)
      .sort((a, b) => a[1].ko.localeCompare(b[1].ko, 'ko'))
      .map(([id, info]) => ({ value: id, label: info.ko, hint: id, search: `${info.ko} ${id}` })),
  };
}

/** 종·기술·도구·노력치 경고 (저장은 막지 않는다). tag 는 '주니어 1번' 같은 앞말 */
export function memberWarnings(member: LeagueMember, tag: string, byKey: Map<string, RosterEntry>): string[] {
  const entry = byKey.get(member.species);
  if (!entry) return [`${tag}: 포켓몬을 고르지 않았거나 모르는 포켓몬입니다 (${member.species || '빈칸'}).`];
  const out: string[] = [];
  if (member.moves.length === 0) out.push(`${tag} ${entry.ko}: 기술이 없습니다.`);
  const learn = new Set(learnableMoves(entry).map((m) => m.id));
  for (const id of member.moves) {
    if (!DATA.moves[id]) out.push(`${tag} ${entry.ko}: 모르는 기술 ${id}`);
    else if (!learn.has(id)) out.push(`${tag} ${entry.ko}: ${DATA.moves[id].ko} 은(는) 배울 수 없는 기술입니다.`);
  }
  if (member.item && !DATA.items[member.item]) out.push(`${tag} ${entry.ko}: 모르는 도구 ${member.item}`);
  if (member.evs && Object.values(member.evs).reduce((a, b) => a + b, 0) > 510) out.push(`${tag} ${entry.ko}: 노력치 합이 510 을 넘습니다.`);
  return out;
}

export class MemberKit {
  constructor(private readonly hooks: MemberKitHooks) {}

  /**
   * 검색해서 고르는 칸 (datalist 대신, 2026-10-21: 앱 창에서 datalist 목록이 휠로 내려가지 않았다).
   * 칸을 누르면 아래에 목록이 열리고(휠로 스크롤), 글자를 치면 이름·번호·영문 id 로 거른다.
   * 클릭 또는 ↑↓ + Enter 로 고른다. Esc·바깥 누르기는 닫기. allowEmpty 면 글자를 다 지우고 나가면 비운다.
   */
  picker(opts: {
    field: string;
    placeholder: string;
    options: PickOption[];
    value: string;
    onPick: (value: string) => void;
    allowEmpty?: boolean;
    labelOf?: (value: string) => string;
  }): HTMLElement {
    const wrap = el('div', 'dev-pick');
    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = opts.placeholder;
    input.dataset.field = opts.field;
    input.autocomplete = 'off';
    const labelOf = (value: string) => opts.options.find((o) => o.value === value)?.label ?? opts.labelOf?.(value) ?? value;
    const shown = () => (opts.value ? labelOf(opts.value) : '');
    input.value = shown();
    const list = el('div', 'dev-pick-list');
    list.hidden = true;
    list.dataset.list = opts.field;
    let active = -1;
    let items: PickOption[] = [];
    const LIMIT = 300;
    const fill = (): void => {
      const q = input.value.trim().toLowerCase();
      const all = q === '' || q === shown().toLowerCase() ? opts.options : opts.options.filter((o) => (o.search ?? `${o.label} ${o.value}`).toLowerCase().includes(q));
      items = all.slice(0, LIMIT);
      active = items.findIndex((o) => o.value === opts.value);
      list.replaceChildren(
        ...items.map((o, i) => {
          const row = el('button', 'dev-pick-item');
          row.type = 'button';
          row.dataset.value = o.value;
          row.classList.toggle('is-active', i === active);
          row.append(el('span', '', o.label), el('small', '', o.hint ?? ''));
          // 입력 칸이 먼저 blur 되지 않게 누르는 순간 고른다
          row.addEventListener('pointerdown', (event) => {
            event.preventDefault();
            choose(o.value);
          });
          return row;
        }),
      );
      if (all.length > LIMIT) list.append(el('p', 'dev-pick-more', `${all.length - LIMIT}개 더 있습니다 — 더 검색해 보세요`));
      if (all.length === 0) list.append(el('p', 'dev-pick-more', '맞는 것이 없습니다'));
      list.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
    };
    const open = (): void => {
      list.hidden = false;
      fill();
    };
    const close = (): void => {
      list.hidden = true;
    };
    const choose = (value: string): void => {
      close();
      opts.value = value;
      input.value = shown();
      opts.onPick(value);
    };
    input.addEventListener('focus', () => {
      input.select();
      open();
    });
    input.addEventListener('input', open);
    // 창에 포커스가 없을 때도(다른 창을 보다가 바로 누름) 누르면 열린다
    input.addEventListener('click', () => {
      if (list.hidden) open();
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (list.hidden) open();
        active = Math.max(0, Math.min(items.length - 1, active + (event.key === 'ArrowDown' ? 1 : -1)));
        list.querySelectorAll('.dev-pick-item').forEach((node, i) => node.classList.toggle('is-active', i === active));
        list.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
      } else if (event.key === 'Enter') {
        event.preventDefault();
        const pick = items[active] ?? items[0];
        if (pick) choose(pick.value);
      } else if (event.key === 'Escape') {
        event.stopPropagation();
        close();
        input.value = shown();
        input.blur();
      }
    });
    input.addEventListener('blur', () => {
      close();
      if (opts.allowEmpty && input.value.trim() === '' && opts.value !== '') choose('');
      else input.value = shown();
    });
    // 목록 안의 휠은 목록만 굴린다 (바깥 판까지 같이 굴러가지 않게)
    list.addEventListener('wheel', (event) => event.stopPropagation(), { passive: true });
    wrap.append(input, list);
    return wrap;
  }

  /** 멤버 카드 하나: 종·Lv·성격·특성·도구·성별·이로치·기술 4·접은 개체값/노력치. onRemove 는 [빼기] */
  memberCard(member: LeagueMember, index: number, onRemove: () => void): HTMLElement {
    const entry = this.hooks.byKey().get(member.species);
    const card = el('div', 'dev-league-member');
    card.dataset.member = String(index);
    const head = el('div', 'dev-league-member-head');
    const face = el('span', 'dev-league-face');
    if (entry) {
      const img = document.createElement('img');
      img.src = portraitUrl(entry, member.shiny, member.gender === 'female');
      img.alt = '';
      face.append(img);
    }
    const species = this.picker({
      field: 'species',
      placeholder: '포켓몬 검색 (이름·번호)',
      options: this.hooks.speciesOptions(),
      value: member.species,
      onPick: (key) => {
        const picked = this.hooks.byKey().get(key);
        if (!picked) return;
        member.species = picked.key;
        // 종이 바뀌면 그 종의 첫 특성·배울 수 있는 기술만 남긴다
        if (!picked.abilities.some((a) => a.id === member.ability)) member.ability = picked.abilities[0]?.id ?? '';
        const learn = new Set(learnableMoves(picked).map((m) => m.id));
        member.moves = member.moves.filter((id) => learn.has(id));
        this.hooks.rerender();
      },
    });
    const remove = el('button', 'btn-small', '빼기');
    remove.type = 'button';
    remove.dataset.action = 'remove-member';
    remove.addEventListener('click', onRemove);
    head.append(el('b', '', `${index + 1}`), face, species, remove);

    const row = el('div', 'dev-league-member-row');
    const level = document.createElement('input');
    level.type = 'number';
    level.min = '1';
    level.max = '100';
    level.value = String(member.level);
    level.dataset.field = 'level';
    level.addEventListener('input', () => {
      member.level = Math.max(1, Math.min(100, Math.round(Number(level.value) || 1)));
      this.hooks.changed();
    });
    const nature = this.select(
      NATURES.map((n) => [n.id, n.up && n.down ? `${n.ko} (${STAT_KO[n.up]}↑ ${STAT_KO[n.down]}↓)` : `${n.ko} (보정 없음)`]),
      member.nature,
      'nature',
      (v) => (member.nature = v),
    );
    const ability = this.select(
      (entry?.abilities ?? []).map((a) => [a.id, `${DATA.abilities[a.id]?.ko ?? a.id}${a.slot === 'H' ? ' (숨겨진)' : ''}`]),
      member.ability,
      'ability',
      (v) => (member.ability = v),
    );
    const item = this.picker({
      field: 'item',
      placeholder: '도구 없음 (검색)',
      options: this.hooks.itemOptions(),
      value: member.item ?? '',
      allowEmpty: true,
      onPick: (id) => {
        member.item = id || null;
        this.hooks.changed();
      },
    });
    const gender = this.select(
      [
        ['', '성별 자동'],
        ['male', '♂'],
        ['female', '♀'],
        ['none', '없음'],
      ],
      member.gender ?? '',
      'gender',
      (v) => (member.gender = v === '' ? null : (v as LeagueMember['gender'])),
    );
    const shinyLabel = el('label', 'dev-league-check');
    const shiny = document.createElement('input');
    shiny.type = 'checkbox';
    shiny.checked = member.shiny;
    shiny.dataset.field = 'shiny';
    shiny.addEventListener('change', () => {
      member.shiny = shiny.checked;
      this.hooks.rerender();
    });
    shinyLabel.append(shiny, el('span', '', '이로치'));
    row.append(this.labeled('Lv', level), this.labeled('성격', nature), this.labeled('특성', ability), this.labeled('도구', item), gender, shinyLabel);

    // 기술 4칸 (그 종이 배울 수 있는 기술 목록)
    const moves = el('div', 'dev-league-moves');
    const learn = entry ? learnableMoves(entry) : [];
    const moveOptions: PickOption[] = learn.map((m) => ({
      value: m.id,
      label: m.ko,
      hint: `${DATA.types[m.type]?.ko ?? m.type} · ${m.category === 'Status' ? '변화' : m.power > 0 ? `위력 ${m.power}` : '고정'}`,
      search: `${m.ko} ${m.id} ${DATA.types[m.type]?.ko ?? ''}`,
    }));
    for (let slot = 0; slot < MAX_MOVES; slot++) {
      moves.append(
        this.picker({
          field: `move${slot}`,
          placeholder: entry ? `기술 ${slot + 1} (검색)` : '포켓몬을 먼저 고르세요',
          options: moveOptions,
          value: member.moves[slot] ?? '',
          allowEmpty: true,
          // 이미 고른 기술(배울 수 없는 것 포함)도 이름으로 보인다
          labelOf: (id) => DATA.moves[id]?.ko ?? id,
          onPick: (id) => {
            const next = [...member.moves];
            next[slot] = id;
            member.moves = next.filter(Boolean).slice(0, MAX_MOVES);
            this.hooks.rerender();
          },
        }),
      );
    }

    // 개체값·노력치 (접어 둔다)
    const details = document.createElement('details');
    details.className = 'dev-league-stats';
    const summary = document.createElement('summary');
    summary.textContent = `개체값 ${member.ivs ? '직접' : '31'} · 노력치 ${member.evs ? Object.values(member.evs).reduce((a, b) => a + b, 0) : 0}/510`;
    details.append(summary, this.statGrid('개체값', member.ivs, 31, 31, (s) => (member.ivs = s)), this.statGrid('노력치', member.evs, 0, 252, (s) => (member.evs = s)));

    card.append(head, row, moves, details);
    return card;
  }

  statGrid(label: string, stats: LeagueStats | null, fallback: number, max: number, set: (s: LeagueStats) => void): HTMLElement {
    const grid = el('div', 'dev-league-stat-grid');
    grid.append(el('span', 'dev-league-stat-title', label));
    for (const [key, name] of STAT_LABELS) {
      const input = document.createElement('input');
      input.type = 'number';
      input.min = '0';
      input.max = String(max);
      input.value = String(stats?.[key] ?? fallback);
      input.dataset.field = `${label === '개체값' ? 'iv' : 'ev'}-${key}`;
      input.addEventListener('input', () => {
        const next = { ...(stats ?? { hp: fallback, atk: fallback, def: fallback, spa: fallback, spd: fallback, spe: fallback }) };
        next[key] = Math.max(0, Math.min(max, Math.round(Number(input.value) || 0)));
        stats = next;
        set(next);
        this.hooks.changed();
      });
      grid.append(this.labeled(name, input));
    }
    return grid;
  }

  labeled(label: string, control: HTMLElement): HTMLElement {
    const wrap = el('label', 'dev-league-field is-small');
    wrap.append(el('span', '', label), control);
    return wrap;
  }

  select(options: string[][], value: string, field: string, set: (v: string) => void): HTMLSelectElement {
    const select = document.createElement('select');
    select.dataset.field = field;
    for (const [id, label] of options) {
      const option = document.createElement('option');
      option.value = id;
      option.textContent = label;
      select.append(option);
    }
    select.value = value;
    select.addEventListener('change', () => {
      set(select.value);
      this.hooks.changed();
    });
    return select;
  }
}
