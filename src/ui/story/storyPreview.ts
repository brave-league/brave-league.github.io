// 스토리 생성기 미리보기 (2026-10-25). 실제 세이브·목장 없이 대사·선택지·배경·소리·연출을 그대로 재생한다.
// 게임 동작(배틀·날짜·보상 저장)은 흉내만 낸다: 배틀은 결과를 고르는 창, 가이드·기다리기는 [다음 ▶]으로 넘긴다.
// 위에 '미리보기' 막대(.story-ui-always)를 띄워 언제든 멈추거나 다음으로 넘길 수 있다.
import { ASSET_BASE, type RosterEntry } from '../../assets/roster';
import { createStarterCareer, withUpdatedAt } from '../../app/career';
import { advanceTime, absoluteDay, seasonNameOf } from '../../app/gameTime';
import { RANK_TABLE, rankOf } from '../../app/ranks';
import { freeBattleUnlockedBy } from '../../app/freeBattle';
import { sound } from '../../app/sound';
import type { StoryCharacter, StoryDef, StoryRules } from '../../app/story/storyTypes';
import type { CareerSaveV1 } from '../../shared/types';
import { runDayTransition } from '../dayTransition';
import { el } from '../dom';
import { seasonMapUrl } from '../mapBackground';
import { storyGuard } from './storyGuard';
import { StoryRunner, type StoryHost } from './storyRunner';

export interface StoryPreviewOptions {
  story: StoryDef;
  characters: readonly StoryCharacter[];
  roster: readonly RosterEntry[];
  /** 이 스텝부터 */
  startIndex: number;
  playerName: string;
  /** 스타터 roster key */
  starterKey: string;
  rank: string;
  /** 끝나거나 멈췄을 때 */
  onEnd: (log: string[]) => void;
  /** chain 스텝이 이어 갈 스토리를 찾을 목록 (생성기에서 고치는 중인 목록). 없으면 chain 에서 끝난다 */
  stories?: () => readonly StoryDef[];
}

/** chain 으로 이어 가는 스토리 수 한도 (서로 가리키는 chain 이 끝없이 돌지 않게) */
const MAX_CHAIN = 8;

/** 미리보기 한 번. stop() 으로 언제든 멈춘다. */
export class StoryPreview {
  private readonly base = el('div', 'story-preview-base');
  private readonly bar = el('div', 'story-preview-bar story-ui-always');
  private readonly status = el('span', 'story-preview-status', '미리보기 중');
  private readonly title = el('strong', 'story-preview-title');
  private readonly byKey: Map<string, RosterEntry>;
  private career: CareerSaveV1;
  private runner: StoryRunner | null = null;
  private skip = false;
  private ended = false;
  private readonly listeners = new Map<string, Set<(detail?: string) => void>>();
  private readonly log: string[] = [];

  constructor(private readonly options: StoryPreviewOptions) {
    this.byKey = new Map(options.roster.map((entry) => [entry.key, entry]));
    const starter = this.byKey.get(options.starterKey) ?? options.roster[0];
    const created = createStarterCareer(options.playerName || '플레이어', starter, new Date(), 'female');
    this.career = withUpdatedAt({
      ...created,
      player: { ...created.player, rank: rankOf(options.rank) },
      flags: { ...created.flags, starterId: created.party[0] ?? '' },
    });
    // '목장' 배경 대신: 봄 목장 지도 그림
    this.base.style.backgroundImage = `url("${seasonMapUrl('봄')}")`;
    const next = el('button', 'story-preview-button', '다음 ▶');
    next.type = 'button';
    next.title = '가이드·기다리기를 건너뜁니다';
    next.addEventListener('click', () => {
      this.skip = true;
    });
    const event = el('select', 'story-preview-select') as HTMLSelectElement;
    for (const [value, label] of [
      ['', '사건 보내기…'],
      ['arena-done:win', '투기장 적중 (win)'],
      ['arena-done:lose', '투기장 빗나감 (lose)'],
      ['arena-done:draw', '투기장 무승부 (draw)'],
      ['free-battle-done:win', '프리배틀 승리'],
      ['safari-done', '사파리 끝'],
      ['heal-done', '센터 회복 끝'],
      ['ranch-collect', '목장 생산품 받음'],
      ['home-pan', '목장 지도 끌기'],
      ['battle-switch-ready', '배틀: 교체 가능'],
      ['battle-switched', '배틀: 교체함'],
      ['battle-done:win', '배틀 끝 (승리)'],
      ['battle-done:lose', '배틀 끝 (패배)'],
    ]) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      event.append(option);
    }
    event.addEventListener('change', () => {
      const [name, detail] = event.value.split(':');
      if (name) this.emit(name, detail);
      event.value = '';
    });
    const stop = el('button', 'story-preview-button is-stop', '■ 멈추기');
    stop.type = 'button';
    stop.addEventListener('click', () => this.stop());
    this.title.textContent = `미리보기 · ${options.story.title}`;
    this.bar.append(this.title, this.status, event, next, stop);
  }

  /** 막대 상태 줄 + 기록 (⚠ 로 시작하면 끝날 때 생성기 상태 줄에 뜬다) */
  private note(text: string): void {
    this.log.push(text);
    this.status.textContent = text;
  }

  private emit(event: string, detail?: string): void {
    this.log.push(`사건: ${event}${detail ? ` (${detail})` : ''}`);
    for (const listener of [...(this.listeners.get(event) ?? [])]) listener(detail);
  }

  async start(): Promise<void> {
    document.body.append(this.base, this.bar);
    const host = this.host();
    let story: StoryDef | null = this.options.story;
    let startIndex = this.options.startIndex;
    // chain 스텝이 넘겨준 검은 막. 게임처럼 이어지는 스토리가 받아 걷고, 못 이어 가면 여기서 걷는다.
    // (2026-10-28: 미리보기는 chain 을 몰라 이 막을 아무도 걷지 않았다 → 엔딩 크레딧(chain ending-after)을 본 뒤
    //  다른 스토리 미리보기가 전부 검은 화면. 생성기 창은 막보다 위라 멀쩡해 보였다)
    let veil: HTMLElement | null = null;
    try {
      for (let hops = 0; story && !this.ended; hops += 1) {
        const handed = veil as HTMLElement | null;
        veil = null;
        this.runner = new StoryRunner(story, host, this.options.characters, {
          startIndex,
          startVeiled: Boolean(handed),
          onReady: () => handed?.remove(),
        });
        await this.runner.run();
        handed?.remove();
        veil = this.runner.handoffVeil;
        const chainTo = this.runner.chainTo;
        story = null;
        if (!chainTo || this.ended) break;
        const next = this.options.stories?.().find((entry) => entry.id === chainTo);
        if (!next) {
          this.note(`⚠ 이어 갈 스토리 '${chainTo}' 가 없어 여기서 끝냅니다`);
          break;
        }
        if (hops + 1 >= MAX_CHAIN) {
          this.note(`⚠ chain 이 ${MAX_CHAIN}번 넘게 이어져 멈췄습니다 (서로 가리키는지 확인하세요)`);
          break;
        }
        this.note(`이어서: ${next.title} (${next.id})`);
        this.title.textContent = `미리보기 · ${next.title}`;
        story = JSON.parse(JSON.stringify(next)) as StoryDef;
        startIndex = 0;
      }
    } finally {
      veil?.remove();
      this.finish();
    }
  }

  /** 지금 기다리는 대사·선택지가 있어도 바로 멈춘다 */
  stop(): void {
    this.runner?.stop();
    this.runner?.stage.destroy();
    storyGuard().reset();
    this.finish();
  }

  private finish(): void {
    if (this.ended) return;
    this.ended = true;
    sound.stopBgm();
    this.base.remove();
    this.bar.remove();
    document.querySelectorAll('.day-transition, .promotion-popup-overlay').forEach((node) => node.remove());
    this.options.onEnd(this.log);
  }

  private host(): StoryHost {
    const preview = this;
    const note = (text: string): void => preview.note(text);
    return {
      preview: true,
      career: () => preview.career,
      async commit(next) {
        preview.career = next;
      },
      byKey: () => preview.byKey,
      playerImage: () => `${ASSET_BASE}ui/character/female-full.png`,
      starter: (career) => career.owned[0] ?? null,
      async showHome() {
        note('목장으로 (미리보기: 봄 목장 그림)');
      },
      async closeScreens() {
        note('열린 창을 닫고 목장으로');
      },
      homeIdle: () => true,
      async mapImageUrl(key) {
        return `${ASSET_BASE}map/${encodeURIComponent(key)}.png`;
      },
      assetUrl: (path) => (/^(https?:|data:|blob:)/.test(path) ? path : `${ASSET_BASE}${path}`),
      bgm: (id) => {
        if (!id) return;
        note(`배경음: ${id}`);
        if (id === 'stop') sound.stopBgm();
        else {
          // 곡 파일이 없으면 조용히 넘어가지 말고 막대·기록에 알린다 (2026-10-28)
          void sound.playBgm(id).then(async () => {
            if ((await sound.filesFor('bgm', id)).length === 0) note(`⚠ 배경음 '${id}' 에 넣은 곡이 없습니다 (개발자 설정 → 배경음 에서 넣어 주세요)`);
          });
        }
      },
      bgmFade: (ms) => {
        note(`배경음 줄여 끄기: ${ms}ms`);
        return sound.fadeOutBgm(ms);
      },
      sfx: (id) => {
        if (!id) return;
        note(`효과음: ${id}`);
        void sound.playSfx(id);
      },
      async battle(request, decorate) {
        const names = request.team.map((mon) => `${preview.byKey.get(mon.species)?.ko ?? mon.species} Lv.${mon.level}`).join(' · ');
        note(`배틀: ${request.opponent} (${names})`);
        // 무대(대사창)를 빌려 결과를 고른다
        const outcome = (await preview.runner!.stage.choice({
          title: `배틀 미리보기 — ${request.opponent}: ${names}`,
          style: 'list',
          options: [
            { value: 'win', label: '승리', sub: request.exp ? '경험치를 받는다' : '' },
            { value: 'lose', label: '패배' },
            { value: 'draw', label: '무승부' },
          ],
        })) as 'win' | 'lose' | 'draw';
        preview.career = decorate(preview.career, outcome);
        request.setVar('@foeLead', preview.byKey.get(request.team[0]?.species ?? '')?.ko ?? '상대');
        request.setVar('@counter', '벤치 포켓몬');
        request.setVar('@counterSlot', '2');
        // 기다리지 않는 배틀(배틀 중 대사)은 끝 사건을 [사건 보내기]로 보낸다. 기다리는 배틀은 여기서 끝
        return outcome;
      },
      async dayBanner(season, text, during) {
        await runDayTransition(season, text, during);
      },
      async nextDay(decorate) {
        let next = advanceTime({ ...preview.career, player: { ...preview.career.player, period: '밤' } });
        const player = { ...next.player };
        delete player.dayLabel;
        next = decorate(withUpdatedAt({ ...next, player }));
        preview.career = next;
        await runDayTransition(seasonNameOf(next.player.season), next.player.day, () => undefined);
      },
      async advanceTurn(decorate) {
        preview.career = decorate(advanceTime(preview.career));
        note(`턴 넘김 → ${preview.career.player.period}`);
      },
      async promotion(rank, promote, decorate) {
        const before = rankOf(preview.career.player.rank);
        if (promote) {
          preview.career = withUpdatedAt({
            ...preview.career,
            player: { ...preview.career.player, rank, promotedAt: absoluteDay(preview.career) },
          });
        }
        preview.career = decorate(preview.career);
        const info = RANK_TABLE[rankOf(rank)];
        const { PromotionPopup } = await import('../promotionPopup');
        await new Promise<void>((resolve) => {
          new PromotionPopup(
            {
              previousRank: before === rank ? '신규' : before,
              rank,
              capacity: info.ranchCapacity,
              levelCap: info.levelCap,
              unlockedGroup: freeBattleUnlockedBy(rank),
              portrait: `${ASSET_BASE}ui/character/female-portrait.png`,
              champion: rank === '챔피언',
            },
            resolve,
          ).show();
        });
      },
      setRules(rules: StoryRules) {
        const on = Object.entries(rules).filter(([, value]) => (Array.isArray(value) ? value.length > 0 : Boolean(value)));
        if (on.length) note(`예외 규칙: ${on.map(([key]) => key).join(', ')}`);
      },
      setFrozen() {
        // 미리보기는 멈출 게임이 없다
      },
      on(event, listener) {
        let set = preview.listeners.get(event);
        if (!set) {
          set = new Set();
          preview.listeners.set(event, set);
        }
        set.add(listener);
        return () => set?.delete(listener);
      },
      log: (message) => note(`⚠ ${message}`),
      skipWait() {
        const value = preview.skip;
        preview.skip = false;
        return value;
      },
    };
  }

  /** 미리보기 동안 받은 보상 (확인용) */
  inventory(): Record<string, number> {
    return { ...(this.career.inventory ?? {}) };
  }
}
