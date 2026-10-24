// 개발자 모드 > 프리배틀 탭: 프리배틀에 쓸 맵을 여러 개 고른다 (2026-10-24).
import { mapImageUrl, mapList } from '../game/maps';
import { loadFreeBattleMaps, saveFreeBattleMaps } from '../game/freeBattleMaps';
import { el } from './dom';
import './freeBattleMapPanel.css';

export class FreeBattleMapPanel {
  readonly root = el('div', 'free-map-panel');
  private readonly count = el('span', 'free-map-count');
  private readonly grid = el('div', 'free-map-grid');
  private selected = new Set<string>();
  private maps: ReturnType<typeof mapList> = [];

  constructor() {
    const head = el('header', 'free-map-head');
    const title = el('div', '');
    title.append(
      el('h3', 'free-map-title', '프리배틀 맵'),
      el(
        'p',
        'free-map-hint',
        '여러 개를 고르면 프리배틀을 시작할 때마다 그중 하나를 무작위로 씁니다. 하나도 고르지 않으면 선택 화면에서 고른 맵을 씁니다.',
      ),
    );
    const clear = el('button', 'btn-small', '모두 해제');
    clear.type = 'button';
    clear.addEventListener('click', () => void this.save([]));
    head.append(title, this.count, clear);
    this.root.append(head, this.grid);
    this.refresh();
  }

  refresh(): void {
    this.maps = mapList();
    void loadFreeBattleMaps().then((keys) => {
      this.selected = new Set(keys);
      this.render();
    });
  }

  private render(): void {
    this.count.textContent = `${this.selected.size}개 선택`;
    this.grid.replaceChildren();
    for (const map of this.maps) {
      const item = el('button', `free-map-item${this.selected.has(map.key) ? ' is-selected' : ''}`);
      item.type = 'button';
      item.dataset.map = map.key;
      item.setAttribute('aria-pressed', String(this.selected.has(map.key)));
      const art = el('img', 'free-map-art');
      art.loading = 'lazy';
      art.src = mapImageUrl(map);
      art.alt = '';
      art.draggable = false;
      const name = el('span', 'free-map-name', map.ko);
      const mark = el('span', 'free-map-check', this.selected.has(map.key) ? '✓' : '');
      item.append(art, name, mark);
      item.addEventListener('click', () => {
        if (this.selected.has(map.key)) this.selected.delete(map.key);
        else this.selected.add(map.key);
        void this.save([...this.selected]);
      });
      this.grid.append(item);
    }
  }

  private async save(keys: string[]): Promise<void> {
    this.selected = new Set(keys);
    this.render();
    await saveFreeBattleMaps(keys);
  }
}