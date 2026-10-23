// 개발자 모드 '리그 설정' 탭 (2026-10-21, 리그 1단계, 데이터 src/app/league.ts).
// CPU 트레이너 51명(리그 5개 8·8·12·12·12명 − 플레이어, 브레이브가 마지막 리그)을 직접 입력한다. 이 게임에서 팀 = 트레이너(사용자 지시, 이름도 트레이너 이름 하나).
// 트레이너는 리그 사이를 오가므로(승강) 한 목록이고, 왼쪽은 '시작 리그'로 나눠 보인다.
// 트레이너마다: 이름·색·그림·시작 리그, 리그별 로스터 5칸(최대 6마리: 종·Lv·성격·특성·기술 4·도구·이로치·성별,
// 접어 둔 개체값·노력치). 빈 로스터는 아래 리그 로스터를 레벨만 올려 쓴다고 알려 준다(rosterFor).
// [저장] → 새로 고른 그림을 먼저 올리고(POST /__dev/league-image) 리그 데이터를 쓴다(POST /__dev/league-settings).
//          scripts/league-settings.json(원본)과 public/assets/data/leagues.json(게임) 둘 다 바뀐다. [되돌리기] → 마지막 저장본.
// 기술이 그 종이 배울 수 없는 것이면 경고만 한다(저장은 된다).
import { ASSET_BASE, type RosterEntry } from '../assets/roster';
import {
  CPU_TRAINER_COUNT,
  emptyMember,
  LEAGUE_IDS,
  LEAGUE_KO,
  loadLeagueSettings,
  MAX_MEMBERS,
  normalizeLeagueSettings,
  rosterFor,
  START_COUNTS,
  startCounts,
  type LeagueId,
  type LeagueMember,
  type LeagueSettings,
  type LeagueTrainer,
} from '../app/league';
import { el } from './dom';
import { buildPickLists, MemberKit, memberWarnings, type PickOption } from './memberEditor';
import { fillEmptyRosters, type FillReport } from '../app/leagueFill';
import { loadMaps, mapList } from '../game/maps';
import './leagueEditor.css';

const SAVE_URL = '/__dev/league-settings';
const IMAGE_URL = '/__dev/league-image';

export interface LeagueEditorOptions {
  /** 포켓몬 목록 (출전 가능한 것만 고른다) */
  roster: () => RosterEntry[];
}

interface PendingImage {
  ext: string;
  base64: string;
  preview: string;
}

export class LeagueEditor {
  readonly root = el('section', 'dev-league');
  private settings: LeagueSettings | null = null;
  private savedJson = '';
  /** 왼쪽 목록에서 보는 시작 리그 */
  private league: LeagueId = 'junior';
  private trainerKey = 'trainer-1';
  /** 오른쪽에서 고치는 로스터의 리그 */
  private rosterLeague: LeagueId = 'junior';
  private readonly pending = new Map<string, PendingImage>();
  private readonly status = el('span', 'dev-league-status');
  private readonly leagueTabs = el('div', 'segmented dev-league-tabs');
  private readonly trainerList = el('div', 'dev-league-trainers');
  private readonly form = el('div', 'dev-league-form');
  private speciesOptions: PickOption[] = [];
  private itemOptions: PickOption[] = [];
  private byKey = new Map<string, RosterEntry>();
  private loading: Promise<void> | null = null;
  /** 마지막 자동 채우기 결과 (probe·디버그용) */
  lastFill: FillReport | null = null;
  private readonly kit = new MemberKit({
    byKey: () => this.byKey,
    speciesOptions: () => this.speciesOptions,
    itemOptions: () => this.itemOptions,
    changed: () => this.changed(),
    rerender: () => this.render(),
  });

  constructor(private readonly options: LeagueEditorOptions) {
    const head = el('div', 'dev-league-head');
    const save = el('button', 'btn-small dev-league-save', '저장');
    save.type = 'button';
    save.dataset.action = 'league-save';
    save.addEventListener('click', () => void this.save());
    const revert = el('button', 'btn-small', '되돌리기');
    revert.type = 'button';
    revert.dataset.action = 'league-revert';
    revert.addEventListener('click', () => this.revert());
    // 빈 리그 로스터를 시작 리그 6마리로 채운다 (레벨·진화·기술·개체값·도구를 그 리그 규칙에 맞춰, src/app/leagueFill.ts). [저장]해야 파일에 들어간다
    const fill = el('button', 'btn-small', '빈 리그 자동 채우기');
    fill.type = 'button';
    fill.dataset.action = 'league-fill';
    fill.addEventListener('click', () => {
      if (!this.settings) return;
      const report = fillEmptyRosters(this.settings, this.options.roster());
      this.lastFill = report;
      this.render();
      this.setStatus(`빈 리그 ${report.rosters}칸(${report.members}마리)을 채웠습니다 · 종 바뀜 ${report.changes.length} — [저장]을 눌러야 파일에 들어갑니다`, 'warn');
    });
    head.append(
      el('p', 'dev-hint', `CPU 트레이너 ${CPU_TRAINER_COUNT}명(리그 5개 8·8·12·12·12명 − 플레이어)을 입력합니다. 트레이너는 승강으로 리그를 오가며, 왼쪽은 시작 리그로 나눠 보입니다. 저장하면 scripts/league-settings.json 과 게임 데이터에 같이 들어갑니다.`),
      this.leagueTabs,
      save,
      revert,
      fill,
      this.status,
    );
    const body = el('div', 'dev-league-body');
    body.append(this.trainerList, this.form);
    this.root.append(head, body);
    for (const id of LEAGUE_IDS) {
      const button = el('button', 'segment', LEAGUE_KO[id]);
      button.type = 'button';
      button.dataset.league = id;
      button.addEventListener('click', () => {
        this.league = id;
        const first = this.settings?.trainers.find((t) => t.startLeague === id);
        if (first) {
          this.trainerKey = first.id;
          this.rosterLeague = id;
        }
        this.render();
      });
      this.leagueTabs.append(button);
    }
  }

  /** 탭을 열 때: 처음 한 번 파일에서 읽고, 목록(포켓몬·도구)을 만든다 */
  refresh(): Promise<void> {
    if (!this.loading) {
      this.loading = (async () => {
        this.buildLists();
        try {
          await loadMaps();
        } catch (error) {
          console.warn('리그 설정: 맵 목록을 읽지 못했습니다.', error);
        }
        this.settings = await loadLeagueSettings(ASSET_BASE);
        this.savedJson = JSON.stringify(this.settings);
        this.render();
      })();
    } else if (this.settings) {
      this.render();
    }
    return this.loading;
  }

  /** probe·디버그용 */
  get data(): LeagueSettings | null {
    return this.settings;
  }

  get dirty(): boolean {
    return Boolean(this.settings) && (JSON.stringify(this.settings) !== this.savedJson || this.pending.size > 0);
  }

  private buildLists(): void {
    const lists = buildPickLists(this.options.roster());
    this.byKey = lists.byKey;
    this.speciesOptions = lists.species;
    this.itemOptions = lists.items;
  }

  private trainer(): LeagueTrainer {
    const trainers = this.settings!.trainers;
    return trainers.find((t) => t.id === this.trainerKey) ?? trainers[0];
  }

  /** 지금 고치는 로스터 */
  private roster(): LeagueMember[] {
    return this.trainer().rosters[this.rosterLeague];
  }

  private setStatus(text: string, tone: 'ok' | 'warn' | 'error' | '' = ''): void {
    this.status.textContent = text;
    this.status.dataset.tone = tone;
  }

  private changed(): void {
    this.setStatus(this.dirty ? '저장하지 않은 변경이 있습니다' : '저장됨', this.dirty ? 'warn' : 'ok');
    this.renderTrainerList();
    this.renderWarnings();
  }

  // ---- 화면 ----

  private render(): void {
    if (!this.settings) return;
    const counts = startCounts(this.settings);
    for (const button of this.leagueTabs.querySelectorAll<HTMLButtonElement>('[data-league]')) {
      const id = button.dataset.league as LeagueId;
      button.setAttribute('aria-pressed', String(id === this.league));
      button.textContent = `${LEAGUE_KO[id]} ${counts[id]}/${START_COUNTS[id]}`;
      button.classList.toggle('is-off', counts[id] !== START_COUNTS[id]);
    }
    this.renderTrainerList();
    this.renderForm();
    this.changed();
  }

  private imageUrl(trainer: LeagueTrainer): string | null {
    const pending = this.pending.get(trainer.id);
    if (pending) return pending.preview;
    return trainer.image ? `${ASSET_BASE}${trainer.image}?v=${encodeURIComponent(this.savedJson.length)}` : null;
  }

  private renderTrainerList(): void {
    if (!this.settings) return;
    const trainers = this.settings.trainers.filter((t) => t.startLeague === this.league);
    this.trainerList.replaceChildren(
      ...trainers.map((trainer) => {
        const i = this.settings!.trainers.indexOf(trainer);
        const row = el('button', 'dev-league-trainer');
        row.type = 'button';
        row.dataset.trainer = trainer.id;
        row.setAttribute('aria-pressed', String(trainer.id === this.trainerKey));
        row.style.setProperty('--trainer-color', trainer.color);
        const thumb = el('span', 'dev-league-thumb');
        const url = this.imageUrl(trainer);
        if (url) {
          const img = document.createElement('img');
          img.src = url;
          img.alt = '';
          thumb.append(img);
        } else {
          thumb.textContent = String(i + 1);
        }
        const filled = LEAGUE_IDS.filter((id) => trainer.rosters[id].length > 0).length;
        const text = el('span', 'dev-league-trainer-text');
        text.append(
          el('strong', '', trainer.name || `트레이너 ${i + 1} (이름 없음)`),
          el('span', '', `${LEAGUE_KO[trainer.startLeague]} 시작 · 로스터 ${filled}/${LEAGUE_IDS.length}`),
        );
        row.append(thumb, text);
        row.addEventListener('click', () => {
          this.trainerKey = trainer.id;
          this.render();
        });
        return row;
      }),
    );
    this.trainerList.prepend(el('p', 'dev-league-count', `${LEAGUE_KO[this.league]}에서 시작 · ${trainers.length}명 (정원 ${START_COUNTS[this.league]})`));
  }

  private renderForm(): void {
    const trainer = this.trainer();
    const top = el('div', 'dev-league-top');

    // 그림
    const imageBox = el('label', 'dev-league-image');
    imageBox.dataset.drop = '';
    const url = this.imageUrl(trainer);
    if (url) {
      const img = document.createElement('img');
      img.src = url;
      img.alt = '트레이너 그림';
      imageBox.append(img);
    } else {
      imageBox.append(el('span', '', '트레이너 그림\n(눌러서 고르거나 끌어 놓기)'));
    }
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = 'image/png,image/webp,image/jpeg,image/gif';
    file.dataset.field = 'image';
    file.addEventListener('change', () => {
      if (file.files?.[0]) void this.takeImage(file.files[0]);
    });
    imageBox.append(file);
    imageBox.addEventListener('dragover', (event) => {
      event.preventDefault();
      imageBox.classList.add('is-over');
    });
    imageBox.addEventListener('dragleave', () => imageBox.classList.remove('is-over'));
    imageBox.addEventListener('drop', (event) => {
      event.preventDefault();
      imageBox.classList.remove('is-over');
      const dropped = event.dataTransfer?.files?.[0];
      if (dropped) void this.takeImage(dropped);
    });

    const fields = el('div', 'dev-league-fields');
    fields.append(
      this.textField('트레이너 이름', trainer.name, 'name', (v) => (trainer.name = v)),
    );
    const color = document.createElement('input');
    color.type = 'color';
    color.value = trainer.color;
    color.dataset.field = 'color';
    color.addEventListener('input', () => {
      trainer.color = color.value;
      this.changed();
    });
    const colorLabel = el('label', 'dev-league-field');
    colorLabel.append(el('span', '', '트레이너 색'), color);
    fields.append(colorLabel);
    const start = this.select(
      LEAGUE_IDS.map((id) => [id, LEAGUE_KO[id]]),
      trainer.startLeague,
      'startLeague',
      (v) => {
        trainer.startLeague = v as LeagueId;
        this.league = trainer.startLeague;
        this.render();
      },
    );
    fields.append(this.labeled('시작 리그', start));
    if (trainer.image || this.pending.has(trainer.id)) {
      const clear = el('button', 'btn-small', '그림 빼기');
      clear.type = 'button';
      clear.addEventListener('click', () => {
        trainer.image = null;
        this.pending.delete(trainer.id);
        this.render();
      });
      fields.append(clear);
    }
    top.append(imageBox, fields);

    // 리그별 로스터 5칸
    const rosterTabs = el('div', 'segmented dev-league-roster-tabs');
    for (const id of LEAGUE_IDS) {
      const count = trainer.rosters[id].length;
      const button = el('button', 'segment', `${LEAGUE_KO[id].replace(' 리그', '')} ${count > 0 ? `${count}마리` : '비어 있음'}`);
      button.type = 'button';
      button.dataset.roster = id;
      button.setAttribute('aria-pressed', String(id === this.rosterLeague));
      button.addEventListener('click', () => {
        this.rosterLeague = id;
        this.render();
      });
      rosterTabs.append(button);
    }
    const roster = this.roster();
    const note = el('p', 'dev-hint dev-league-roster-note');
    if (roster.length === 0) {
      const fallback = rosterFor(trainer, this.rosterLeague);
      note.textContent = fallback.from
        ? `비어 있으면 ${LEAGUE_KO[fallback.from]} 로스터를 레벨만 맞춰 씁니다 (예: ${fallback.members.map((m) => `Lv.${m.level}`).slice(0, 3).join(', ')}).`
        : '이 트레이너는 아직 로스터가 하나도 없습니다.';
    } else {
      note.textContent = `${LEAGUE_KO[this.rosterLeague]}에서 쓰는 로스터 (최대 ${MAX_MEMBERS}마리)`;
    }
    const members = el('div', 'dev-league-members');
    roster.forEach((member, i) => members.append(this.memberCard(member, i)));
    const add = el('button', 'btn-small dev-league-add', `+ 포켓몬 추가 (${roster.length}/${MAX_MEMBERS})`);
    add.type = 'button';
    add.dataset.action = 'add-member';
    add.disabled = roster.length >= MAX_MEMBERS;
    add.addEventListener('click', () => {
      if (this.roster().length >= MAX_MEMBERS) return;
      this.roster().push(emptyMember());
      this.render();
    });
    const warnings = el('ul', 'dev-league-warnings');
    this.form.replaceChildren(this.renderMaps(), top, rosterTabs, note, members, add, warnings);
    this.renderWarnings();
  }

  /** 리그별 맵 선택 (maps.json 의 key). 빈 값 = 현재 맵 */
  private renderMaps(): HTMLElement {
    const wrap = el('div', 'dev-league-maps');
    const head = el('div', 'dev-league-maps-head');
    head.append(el('strong', '', '리그별 맵'), el('span', 'dev-hint', '비우면 그 리그 경기는 현재 맵을 씁니다 · [저장]해야 반영됩니다.'));
    const grid = el('div', 'dev-league-map-grid');
    const maps = mapList();
    for (const id of LEAGUE_IDS) {
      const label = el('label', 'dev-league-field dev-league-map');
      label.append(el('span', '', `${LEAGUE_KO[id].replace(' 리그', '')} 맵`));
      const select = document.createElement('select');
      select.dataset.mapLeague = id;
      const none = document.createElement('option');
      none.value = '';
      none.textContent = '기본 (현재 맵)';
      select.append(none);
      for (const map of maps) {
        const option = document.createElement('option');
        option.value = map.key;
        option.textContent = map.ko || map.key;
        select.append(option);
      }
      const stored = this.settings!.maps[id] ?? '';
      select.value = stored && maps.some((map) => map.key === stored) ? stored : '';
      select.addEventListener('change', () => {
        this.settings!.maps[id] = select.value;
        this.changed();
      });
      label.append(select);
      grid.append(label);
    }
    wrap.append(head, grid);
    return wrap;
  }

  private textField(label: string, value: string, field: string, set: (v: string) => void): HTMLElement {
    const wrap = el('label', 'dev-league-field');
    const input = document.createElement('input');
    input.type = 'text';
    input.value = value;
    input.maxLength = 30;
    input.dataset.field = field;
    input.addEventListener('input', () => {
      set(input.value.trim());
      this.changed();
    });
    wrap.append(el('span', '', label), input);
    return wrap;
  }

  private memberCard(member: LeagueMember, index: number): HTMLElement {
    return this.kit.memberCard(member, index, () => {
      this.roster().splice(index, 1);
      this.render();
    });
  }

  private labeled(label: string, control: HTMLElement): HTMLElement {
    return this.kit.labeled(label, control);
  }

  private select(options: string[][], value: string, field: string, set: (v: string) => void): HTMLSelectElement {
    return this.kit.select(options, value, field, set);
  }

  // ---- 검사 ----

  /** 이 트레이너의 문제 (저장은 막지 않는다): 이름, 리그별 로스터의 종·기술·도구·노력치, 시작 리그 정원 */
  warningsOf(trainer: LeagueTrainer): string[] {
    const out: string[] = [];
    if (!trainer.name) out.push('트레이너 이름이 비었습니다.');
    if (this.settings) {
      const counts = startCounts(this.settings);
      for (const id of LEAGUE_IDS) {
        if (counts[id] !== START_COUNTS[id]) out.push(`시작 리그 정원: ${LEAGUE_KO[id]} ${counts[id]}명 (정원 ${START_COUNTS[id]}명)`);
      }
    }
    for (const league of LEAGUE_IDS) {
      trainer.rosters[league].forEach((member, i) => {
        out.push(...memberWarnings(member, `${LEAGUE_KO[league].replace(' 리그', '')} ${i + 1}번`, this.byKey));
      });
    }
    return out;
  }

  private renderWarnings(): void {
    const list = this.form.querySelector('.dev-league-warnings');
    if (!list || !this.settings) return;
    const warnings = this.warningsOf(this.trainer());
    list.replaceChildren(...warnings.map((w) => el('li', '', w)));
    (list as HTMLElement).hidden = warnings.length === 0;
  }

  // ---- 그림·저장 ----

  private async takeImage(file: File): Promise<void> {
    const ext = (file.name.split('.').pop() ?? '').toLowerCase();
    if (!['png', 'webp', 'jpg', 'jpeg', 'gif'].includes(ext)) {
      this.setStatus(`그림 형식이 아닙니다: ${file.name}`, 'error');
      return;
    }
    const preview = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    this.pending.set(this.trainer().id, { ext, base64: preview.slice(preview.indexOf(',') + 1), preview });
    this.render();
  }

  private revert(): void {
    if (!this.savedJson) return;
    this.settings = normalizeLeagueSettings(JSON.parse(this.savedJson));
    this.pending.clear();
    this.render();
    this.setStatus('마지막 저장본으로 되돌렸습니다', 'ok');
  }

  async save(): Promise<boolean> {
    if (!this.settings) return false;
    this.setStatus('저장 중…');
    try {
      for (const [trainerId, image] of this.pending) {
        const response = await fetch(IMAGE_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ trainerId, ext: image.ext, data: image.base64 }),
        });
        const body = (await response.json()) as { ok?: boolean; path?: string; error?: string };
        if (!response.ok || !body.path) throw new Error(body.error ?? `그림 저장 실패 (${response.status})`);
        for (const trainer of this.settings.trainers) if (trainer.id === trainerId) trainer.image = body.path;
      }
      this.pending.clear();
      const response = await fetch(SAVE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.settings),
      });
      const body = (await response.json()) as { ok?: boolean; settings?: LeagueSettings; error?: string };
      if (!response.ok || !body.settings) throw new Error(body.error ?? `저장 실패 (${response.status})`);
      this.settings = normalizeLeagueSettings(body.settings);
      this.savedJson = JSON.stringify(this.settings);
      this.render();
      this.setStatus('저장됨', 'ok');
      // 친선전 화면은 리그 데이터를 한 번 캐시한다 — 저장 뒤 새 그림·이름이 바로 보이게 알린다 (2026-10-22).
      window.dispatchEvent(new Event('pbl:league-settings-saved'));
      return true;
    } catch (error) {
      this.setStatus(`저장하지 못했습니다: ${(error as Error).message}`, 'error');
      return false;
    }
  }
}
