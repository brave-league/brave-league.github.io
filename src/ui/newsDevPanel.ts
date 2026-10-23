// 개발자 모드 '뉴스' 탭 (2026-10-22). 로그인 > 배틀 시뮬레이터 > 개발자 모드(F2)에서 연다.
// 주간 뉴스 문구·그림·팝업 레이아웃을 실제 게임 세이브 없이 미리 본다.
// 실제 주간 뉴스 생성은 src/app/news.ts 가 세이브 날짜에 맞춰 한다.
import type { NewsEconomy, NewsItem, NewsKind } from '../shared/types';
import { ASSET_BASE } from '../assets/roster';
import { PART_TIME_JOBS } from '../app/partTime';
import { WEATHERS } from '../app/weather';
import { el } from './dom';
import { NewsPopup } from './newsPopup';
import './newsDevPanel.css';

const KINDS: Array<{ id: NewsKind; label: string }> = [
  { id: 'league', label: '리그 소식' },
  { id: 'champion', label: '챔피언 소식' },
  { id: 'weather', label: '날씨 소식' },
  { id: 'economy', label: '경제 소식' },
];

export class NewsDevPanel {
  readonly root: HTMLElement;
  private readonly kind: HTMLSelectElement;
  private readonly title: HTMLInputElement;
  private readonly body: HTMLTextAreaElement;
  private readonly image: HTMLInputElement;
  private readonly error: HTMLElement;
  private popup: NewsPopup | null = null;
  private seq = 0;

  constructor() {
    this.root = el('section', 'dev-news');
    this.root.hidden = true;

    const card = el('div', 'dev-news-card');
    card.append(
      el('h3', 'dev-news-title', '뉴스 개발'),
      el(
        'p',
        'dev-news-hint',
        '문구·그림·팝업 레이아웃을 미리 봅니다. 실제 주간 뉴스는 게임 안에서 월요일 날짜 전환 때 자동으로 만들어집니다.',
      ),
    );

    this.kind = document.createElement('select');
    this.kind.className = 'dev-news-input';
    this.kind.dataset.newsField = 'kind';
    for (const entry of KINDS) {
      const option = document.createElement('option');
      option.value = entry.id;
      option.textContent = entry.label;
      this.kind.append(option);
    }
    this.title = document.createElement('input');
    this.title.className = 'dev-news-input';
    this.title.dataset.newsField = 'title';
    this.title.placeholder = '제목';
    this.title.maxLength = 60;
    this.body = document.createElement('textarea');
    this.body.className = 'dev-news-input dev-news-body';
    this.body.dataset.newsField = 'body';
    this.body.placeholder = '본문 (줄바꿈으로 문단 구분)';
    this.body.rows = 8;
    this.image = document.createElement('input');
    this.image.className = 'dev-news-input';
    this.image.dataset.newsField = 'image';
    this.image.placeholder = '그림 경로 (예: ui/news/weather/heatwave.png, 없으면 비움)';
    this.error = el('p', 'dev-news-error');
    this.error.hidden = true;

    card.append(
      this.field('종류', this.kind),
      this.field('제목', this.title),
      this.field('본문', this.body),
      this.field('그림', this.image),
      this.error,
    );

    const actions = el('div', 'dev-news-actions');
    const preview = el('button', 'btn-small dev-news-preview', '미리보기');
    preview.type = 'button';
    preview.dataset.newsAction = 'preview';
    preview.addEventListener('click', () => this.previewForm());
    const week = el('button', 'btn-small', '주간 4건 예시');
    week.type = 'button';
    week.dataset.newsAction = 'week';
    week.addEventListener('click', () => this.previewWeek());
    actions.append(preview, week);
    card.append(actions);

    const sample = el('div', 'dev-news-note');
    sample.append(
      el('b', '', '날씨 예시'),
      el('span', '', '불꽃·드래곤 노력치 2배 / 풀·얼음 성공률 15% 감소'),
      el('b', '', '경제 예시'),
      el('span', '', '발전소 ×1.5 / 포켓몬센터 ÷1.5, 나머지 ×0.7~1.3'),
    );
    card.append(sample);

    card.append(this.imageSection());
    this.root.append(card);
  }

  /** 다른 탭에서 돌아올 때 (지금은 포커스만) */
  refresh(): void {
    this.title.focus({ preventScroll: true });
  }

  private field(label: string, control: HTMLElement): HTMLElement {
    const row = el('label', 'dev-news-field');
    row.append(el('span', 'dev-news-label', label), control);
    return row;
  }

  private previewForm(): void {
    const title = this.title.value.trim();
    const lines = this.body.value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (!title || lines.length === 0) {
      this.error.textContent = '제목과 본문을 입력해 주세요.';
      this.error.hidden = false;
      return;
    }
    this.error.hidden = true;
    const kind = this.kind.value as NewsKind;
    const item = this.makeItem({
      kind,
      title,
      lines,
      image: this.image.value.trim() || null,
    });
    this.open([item], '뉴스 개발 미리보기');
  }

  private previewWeek(): void {
    this.error.hidden = true;
    const weatherImage = this.image.value.trim() || 'ui/news/weather/heatwave.png';
    const champion = this.makeItem({
      kind: 'champion',
      title: '트레이너 레드, 챔피언 등극!',
      lines: ['새 시즌이 시작되면서 레드 트레이너가 챔피언 자리에 올랐습니다.', '브레이브 리그의 왕좌를 두고 새로운 도전이 시작됩니다.'],
      image: null,
    });
    const league = this.makeItem({
      kind: 'league',
      title: '주니어 리그 선두, 블루!',
      lines: ['블루 트레이너가 3승 0무 1패(승점 9)로 주니어 리그 1위에 올랐습니다.', '플레이어는 5위로 뒤를 쫓고 있습니다.'],
      image: null,
    });
    const weather = this.makeItem({
      kind: 'weather',
      title: '이번 주는 폭염입니다!',
      lines: ['폭염 날씨가 이번 주를 덮칩니다.', '불꽃·드래곤 타입의 훈련 노력치가 2배가 됩니다.', '풀·얼음 타입의 훈련 성공률이 15% 감소합니다.'],
      image: weatherImage,
    });
    const economy = this.makeItem({
      kind: 'economy',
      title: '경제 소식입니다',
      lines: [
        '대규모 정전 복구 지원 요청이 몰리면서 발전소 시급이 1.5배 올랐습니다.',
        '예약제 전환으로 대기 인력이 줄면서 포켓몬센터 시급이 1.5배 떨어졌습니다.',
        '나머지 아르바이트도 이번 주 시급이 조정되었습니다.',
      ],
      image: null,
    });
    this.open([champion, league, weather, economy], '주간 뉴스 예시');
  }

  private makeItem(input: {
    kind: NewsKind;
    title: string;
    lines: string[];
    image: string | null;
  }): NewsItem {
    this.seq += 1;
    const item: NewsItem = {
      id: `dev-news-${Date.now().toString(36)}-${this.seq}`,
      kind: input.kind,
      season: 1,
      day: 1,
      week: 1,
      title: input.title,
      lines: input.lines,
      image: input.image,
    };
    if (input.kind === 'weather') {
      item.typesUp = ['Fire', 'Dragon'];
      item.typesDown = ['Grass', 'Ice'];
    }
    if (input.kind === 'economy') {
      const multipliers: Record<string, number> = {};
      for (const job of PART_TIME_JOBS) multipliers[job.id] = 1.1;
      multipliers.power = 1.5;
      multipliers.center = 1 / 1.5;
      const economy: NewsEconomy = {
        multipliers,
        up: [{ jobId: 'power', cause: '대규모 정전 복구 지원 요청이 몰리면서' }],
        down: [{ jobId: 'center', cause: '예약제 전환으로 대기 인력이 줄면서' }],
      };
      item.economy = economy;
    }
    return item;
  }

  /** 날씨 9종 + 뉴스 항목(챔피언·리그·경제) 그림 슬롯. 드래그/클릭으로 PNG 업로드. */
  private imageSection(): HTMLElement {
    const section = el('section', 'dev-news-images');
    section.append(
      el('h4', 'dev-news-images-title', '뉴스 그림'),
      el('p', 'dev-news-hint', '그림을 끌어다 놓거나 칸을 클릭하세요. PNG로 변환해 자료/news와 public/assets/ui/news에 함께 저장합니다.'),
    );
    const weather = el('div', 'dev-news-image-group');
    weather.append(el('span', 'dev-news-image-group-title', '날씨별 이미지'));
    const weatherGrid = el('div', 'dev-news-image-grid');
    for (const entry of WEATHERS) {
      weatherGrid.append(this.imageSlot(`weather:${entry.id}`, entry.name, `ui/news/weather/${entry.id}.png`));
    }
    weather.append(weatherGrid);
    const news = el('div', 'dev-news-image-group');
    news.append(el('span', 'dev-news-image-group-title', '뉴스 항목 이미지'));
    const newsGrid = el('div', 'dev-news-image-grid');
    for (const entry of [
      { slot: 'news:champion', label: '챔피언', path: 'ui/news/champion.png' },
      { slot: 'news:league', label: '리그', path: 'ui/news/league.png' },
      { slot: 'news:economy', label: '경제', path: 'ui/news/economy.png' },
    ]) {
      newsGrid.append(this.imageSlot(entry.slot, entry.label, entry.path));
    }
    news.append(newsGrid);
    const status = el('p', 'dev-news-image-status');
    section.append(weather, news, status);
    return section;
  }

  private imageSlot(slot: string, label: string, path: string): HTMLElement {
    const box = el('div', 'dev-news-image-slot');
    box.dataset.imageSlot = slot;
    const preview = el('button', 'dev-news-image-preview');
    preview.type = 'button';
    const empty = el('span', 'dev-news-image-empty', '없음');
    let img = document.createElement('img');
    // 그림을 새 <img> 로 갈아 끼운다. 처음 404 의 error 가 늦게 와도 새 그림을 숨기지 않는다.
    const setImage = (src: string | null): void => {
      const next = document.createElement('img');
      next.alt = '';
      next.draggable = false;
      if (src) {
        next.src = src;
        next.hidden = false;
        empty.hidden = true;
        next.addEventListener('load', () => {
          next.hidden = false;
          empty.hidden = true;
        });
        next.addEventListener('error', () => {
          next.hidden = true;
          empty.hidden = false;
        });
      } else {
        next.hidden = true;
        empty.hidden = false;
      }
      img.replaceWith(next);
      img = next;
    };
    setImage(`${ASSET_BASE}${path}?t=${Date.now()}`);
    preview.append(img, empty);
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = 'image/png,image/webp,image/jpeg,image/gif';
    file.hidden = true;
    file.dataset.imageFile = slot;
    preview.addEventListener('click', () => file.click());
    file.addEventListener('change', () => {
      if (file.files?.[0]) void this.uploadImage(slot, file.files[0], setImage);
      file.value = '';
    });
    box.addEventListener('dragover', (event) => {
      event.preventDefault();
      box.classList.add('is-over');
    });
    box.addEventListener('dragleave', () => box.classList.remove('is-over'));
    box.addEventListener('drop', (event) => {
      event.preventDefault();
      box.classList.remove('is-over');
      const dropped = event.dataTransfer?.files?.[0];
      if (dropped) void this.uploadImage(slot, dropped, setImage);
    });
    const foot = el('div', 'dev-news-image-foot');
    foot.append(el('span', 'dev-news-image-label', label));
    const remove = el('button', 'dev-news-image-remove', '지우기');
    remove.type = 'button';
    remove.addEventListener('click', () => void this.removeImage(slot, setImage));
    foot.append(remove);
    box.append(preview, file, foot);
    return box;
  }

  private async uploadImage(slot: string, file: File, setImage: (src: string | null) => void): Promise<void> {
    if (!file.type.startsWith('image/')) {
      this.imageStatus(`그림 파일이 아닙니다: ${file.name}`, true);
      return;
    }
    try {
      this.imageStatus('그림을 변환하는 중…');
      const data = await toPng(file);
      const response = await fetch('/__dev/news-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slot, data }),
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error(`HTTP ${response.status} ${detail}`.trim());
      }
      const body = (await response.json()) as { path?: string };
      this.imageStatus(`저장됨: ${body.path ?? slot}`);
      setImage(`${ASSET_BASE}${body.path ?? ''}?t=${Date.now()}`);
    } catch (error) {
      this.imageStatus(`저장하지 못했습니다: ${(error as Error).message}`, true);
    }
  }

  private async removeImage(slot: string, setImage: (src: string | null) => void): Promise<void> {
    try {
      const response = await fetch('/__dev/news-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slot, remove: true }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setImage(null);
      this.imageStatus(`그림을 지웠습니다: ${slot}`);
    } catch (error) {
      this.imageStatus(`지우지 못했습니다: ${(error as Error).message}`, true);
    }
  }

  private imageStatus(text: string, error = false): void {
    const status = this.root.querySelector('.dev-news-image-status');
    if (!status) return;
    status.textContent = text;
    status.classList.toggle('is-error', error);
  }

  private open(items: NewsItem[], kicker: string): void {
    if (this.popup) return;
    const popup = new NewsPopup({
      items,
      kicker,
      onClose: () => {
        this.popup = null;
      },
    });
    this.popup = popup;
    popup.show();
  }




}
/** 파일을 PNG base64 로 (최대 1600px, 투명도 유지). */
async function toPng(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const node = new Image();
      node.onload = () => resolve(node);
      node.onerror = () => reject(new Error('그림을 읽지 못했습니다'));
      node.src = url;
    });
    const scale = Math.min(1, 1600 / Math.max(1, image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('캔버스를 만들지 못했습니다');
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png').split(',')[1];
  } finally {
    URL.revokeObjectURL(url);
  }
}