import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import {
  normalizeDuration,
  serializeDuration,
  type DurationKey,
  type DurationValue,
} from './src/game/durations';
import { normalizeDamage, type DamageKey } from './src/game/damage';
import {
  normalizeAilmentFx,
  type AilmentFxKey,
  type AilmentFxSetting,
} from './src/game/ailmentFx';
import { normalizeLeagueSettings } from './src/app/league';
import { normalizeTitleMatches } from './src/app/titleMatchData';
import { normalizeOnlineLeague } from './src/app/onlineLeagueRules';

const SETTINGS_FILE = path.resolve(__dirname, 'scripts/move-settings.json');
const MANIFEST_FILE = path.resolve(__dirname, 'public/assets/data/vfx.json');
const MAP_SETTINGS_FILE = path.resolve(__dirname, 'scripts/map-settings.json');
const HOME_LAYOUT_FILE = path.resolve(__dirname, 'scripts/home-layout.json');
const HOME_LAYOUT_OUT = path.resolve(__dirname, 'public/assets/data/home_layout.json');
const FREE_BATTLE_MAPS_FILE = path.resolve(__dirname, 'scripts/free-battle-maps.json');
const FREE_BATTLE_MAPS_OUT = path.resolve(__dirname, 'public/assets/data/free_battle_maps.json');
const MAPS_FILE = path.resolve(__dirname, 'public/assets/map/maps.json');
const DURATION_SETTINGS_FILE = path.resolve(__dirname, 'scripts/duration-settings.json');
const DURATIONS_FILE = path.resolve(__dirname, 'public/assets/data/durations.json');
const LEAGUE_SETTINGS_FILE = path.resolve(__dirname, 'scripts/league-settings.json');
const LEAGUES_FILE = path.resolve(__dirname, 'public/assets/data/leagues.json');
const TITLE_SETTINGS_FILE = path.resolve(__dirname, 'scripts/title-matches.json');
const TITLE_MATCHES_FILE = path.resolve(__dirname, 'public/assets/data/title_matches.json');
const ONLINE_LEAGUE_SETTINGS_FILE = path.resolve(__dirname, 'scripts/online-league.json');
const ONLINE_LEAGUE_FILE = path.resolve(__dirname, 'public/assets/data/online_league.json');
const LEAGUE_IMAGE_SRC = path.resolve(__dirname, '..', '자료', 'league', 'trainers');
const LEAGUE_IMAGE_OUT = path.resolve(__dirname, 'public/assets/league/trainers');
const NEWS_IMAGE_SRC = path.resolve(__dirname, '..', '자료', 'news');
const NEWS_IMAGE_OUT = path.resolve(__dirname, 'public/assets/ui/news');
const UI_IMAGE_SRC = path.resolve(__dirname, '..', '자료', 'ui');
const UI_IMAGE_OUT = path.resolve(__dirname, 'public/assets/ui');
const AUDIO_OUT = path.resolve(__dirname, 'public/assets/audio');
const AUDIO_MANIFEST = path.join(AUDIO_OUT, 'manifest.json');
const ITEM_PRICES_SRC = path.resolve(__dirname, 'scripts/item-prices.json');
const ITEM_PRICES_OUT = path.resolve(__dirname, 'public/assets/data/item_prices.json');
const ITEM_GRADES_SRC = path.resolve(__dirname, 'scripts/item-grades.json');
const ITEM_GRADES_OUT = path.resolve(__dirname, 'public/assets/data/item_grades.json');
const NEWS_WEATHER_IDS = ['heatwave', 'storm', 'thunderstorm', 'coldwave', 'yellowdust', 'fog', 'smog', 'clear', 'aurora'] as const;
const NEWS_KINDS = ['champion', 'league', 'economy'] as const;
/**
 * 맵 키 = 그림 파일 이름. 한글·띄어쓰기도 되고, 경로에 못 쓰는 문자만 막는다
 * (scripts/copy-assets.mjs 도 같은 규칙으로 거른다).
 */
const MAP_KEY_BAD = /[/\\:*?"<>|\u0000-\u001f]/;
function isMapKey(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 60 &&
    value.trim() === value &&
    !value.startsWith('.') &&
    !MAP_KEY_BAD.test(value)
  );
}
/** 확대 비율(맵 세로의 몇 할을 보여 줄지)의 범위. 개발자 모드(src/ui/mapPanel.ts)도 같은 값으로 막는다 */
const VIEW_FRACTION_MIN = 0.3;
const VIEW_FRACTION_MAX = 1;
// "이펙트번호/시퀀스번호" 또는 none (없음, 투명)
const REF = /^(\d{4}\/\d{3}|none)$/;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** 이펙트 지정 하나가 올바른 형태인지: "0024/000", "none" 또는 { s, scale?, tpf?, tint? } */
function isVfxRef(value: unknown): boolean {
  if (typeof value === 'string') return REF.test(value);
  return isObject(value) && typeof value.s === 'string' && REF.test(value.s);
}

/** 기술별 수치 하나가 올바른 형태인지: { charge?, windup?, recover?, projectileSpeed?, dashSpeed?, turnRate?, angle?, radius?, bind?, cooldown?, guard? } (모두 양수) */
const TUNING_KEYS = [
  'charge',
  'windup',
  'recover',
  'projectileSpeed',
  'dashSpeed',
  'turnRate',
  'angle',
  'radius',
  'bind',
  'cooldown',
  'guard',
];
/** 수치의 상한 (틱 또는 px). 쿨타임만 길게 잡을 수 있다. */
const tuningMax = (key: string): number => {
  if (key === 'cooldown') return 3600;
  // 부채꼴형이 벌어지는 각도는 한쪽 각도이므로 90 도를 넘길 수 없다 (그 이상은 부채꼴이 아니다).
  return key === 'angle' ? 89 : 600;
};
/** 세부 유형: 원거리 7종 + 근거리 7종 (radial, bind, fan 은 양쪽에 다 있다) */
const STYLES = [
  'projectile',
  'laser',
  'homing',
  'radial',
  'drop',
  'bind',
  'fan',
  'approach',
  'teleport',
  'uturn',
  'vanish',
];
function isTuning(value: unknown): boolean {
  return (
    isObject(value) &&
    Object.entries(value).every(
      ([key, n]) =>
        TUNING_KEYS.includes(key) && typeof n === 'number' && n > 0 && n <= tuningMax(key),
    )
  );
}

/** 맵마다의 이동 가능 범위(벽)가 올바른지: 0 이상의 수 네 개이고 왼쪽<오른쪽, 위<아래 */
function isField(value: unknown): boolean {
  if (!isObject(value)) return false;
  const numbers = ['left', 'top', 'right', 'bottom'].map((key) => value[key]);
  if (!numbers.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100000)) {
    return false;
  }
  const [left, top, right, bottom] = numbers as number[];
  return left < right && top < bottom;
}

/**
 * 개발자 모드 '맵' 탭 저장용 엔드포인트 (개발 서버에서만 동작).
 * POST /__dev/map-settings  { maps: { <맵키>: { ko, field: {left,top,right,bottom}, viewFraction } } }
 * -> scripts/map-settings.json 을 고쳐 쓰고, 게임이 읽는 public/assets/map/maps.json 도 같이 갱신한다
 *    (그림 크기 width·height 는 굽는 쪽(scripts/copy-assets.mjs)만 아니까 여기서는 건드리지 않는다).
 */
function mapSettingsPlugin(): Plugin {
  return {
    name: 'pbl-map-settings',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev/map-settings', (req, res) => {
        const reply = (status: number, body: Json): void => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body));
        };
        if (req.method !== 'POST') return reply(405, { error: 'POST only' });

        // 조각을 바이트로 모았다가 한 번에 utf-8 로 푼다 (문자열로 이어 붙이면 조각 경계에 걸친 한글이 깨진다, 2026-10-21)
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          try {
            const body: unknown = JSON.parse(raw);
            if (!isObject(body)) return reply(400, { error: '설정이 필요합니다' });
            const maps = body.maps;
            if (!isObject(maps)) return reply(400, { error: 'maps 가 필요합니다' });

            for (const [key, entry] of Object.entries(maps)) {
              if (!isMapKey(key)) return reply(400, { error: `맵 키가 잘못됐습니다: ${key}` });
              if (!isObject(entry)) return reply(400, { error: `${key}: 설정 형식이 잘못됐습니다` });
              if (typeof entry.ko !== 'string' || entry.ko.trim() === '' || entry.ko.length > 24) {
                return reply(400, { error: `${key}: 이름은 1~24자여야 합니다` });
              }
              if (!isField(entry.field)) return reply(400, { error: `${key}: 이동 범위가 잘못됐습니다` });
              if (
                typeof entry.viewFraction !== 'number' ||
                entry.viewFraction < VIEW_FRACTION_MIN ||
                entry.viewFraction > VIEW_FRACTION_MAX
              ) {
                return reply(400, {
                  error: `${key}: 확대 비율은 ${VIEW_FRACTION_MIN}~${VIEW_FRACTION_MAX} 여야 합니다`,
                });
              }
            }

            fs.writeFileSync(MAP_SETTINGS_FILE, `${JSON.stringify({ maps }, null, 2)}\n`);

            // 게임이 읽는 목록에도 반영한다 (이미 구워 둔 맵만 — 새 맵 그림은 npm run assets 로 굽는다).
            if (fs.existsSync(MAPS_FILE)) {
              const manifest = JSON.parse(fs.readFileSync(MAPS_FILE, 'utf8')) as { maps?: Json[] };
              for (const map of manifest.maps ?? []) {
                const key = map.key;
                const entry = typeof key === 'string' ? maps[key] : undefined;
                if (!isObject(entry)) continue;
                map.ko = entry.ko;
                map.field = entry.field;
                map.viewFraction = entry.viewFraction;
              }
              fs.writeFileSync(MAPS_FILE, JSON.stringify(manifest));
            }
            reply(200, { ok: true });
          } catch (error) {
            reply(500, { error: String(error) });
          }
        });
      });
    },
  };
}

/**
 * 개발자 모드 저장용 엔드포인트 (개발 서버에서만 동작).
 * POST /__dev/move-settings  { moves, ranges, styles, tuning, dropFrom }
 * -> scripts/move-settings.json 의 해당 항목을 바꿔 쓰고, 게임이 읽는 vfx.json 에도 반영한다.
 */
function moveSettingsPlugin(): Plugin {
  return {
    name: 'pbl-move-settings',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev/move-settings', (req, res) => {
        const reply = (status: number, body: Json): void => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body));
        };
        if (req.method !== 'POST') return reply(405, { error: 'POST only' });

        // 조각을 바이트로 모았다가 한 번에 utf-8 로 푼다 (문자열로 이어 붙이면 조각 경계에 걸친 한글이 깨진다, 2026-10-21)
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          try {
            const body: unknown = JSON.parse(raw);
            if (
              !isObject(body) ||
              !isObject(body.moves) ||
              !isObject(body.ranges) ||
              !isObject(body.styles) ||
              !isObject(body.tuning) ||
              !isObject(body.dropFrom)
            ) {
              return reply(400, { error: 'moves, ranges, styles, tuning, dropFrom 이 필요합니다' });
            }
            // 낙하형의 사출 방향: 기본(하늘)은 적지 않으므로 값은 ground 뿐이다.
            if (!Object.values(body.dropFrom).every((from) => from === 'ground')) {
              return reply(400, { error: '사출 방향이 잘못됐습니다' });
            }
            if (!Object.values(body.styles).every((s) => STYLES.includes(s as string))) {
              return reply(400, { error: '세부 유형이 잘못됐습니다' });
            }
            if (!Object.values(body.tuning).every(isTuning)) {
              return reply(400, { error: '수치 형식이 잘못됐습니다' });
            }
            for (const roles of Object.values(body.moves)) {
              if (!isObject(roles) || !Object.values(roles).every(isVfxRef)) {
                return reply(400, { error: '이펙트 지정 형식이 잘못됐습니다' });
              }
            }
            if (!Object.values(body.ranges).every((r) => r === 'melee' || r === 'ranged')) {
              return reply(400, { error: '사거리는 melee 또는 ranged 여야 합니다' });
            }

            const settings = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')) as Json;
            settings.moves = body.moves;
            settings.ranges = body.ranges;
            settings.styles = body.styles;
            settings.tuning = body.tuning;
            settings.dropFrom = body.dropFrom;
            fs.writeFileSync(SETTINGS_FILE, `${JSON.stringify(settings, null, 2)}\n`);

            const manifest = JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8')) as Json;
            manifest.settings = settings;
            fs.writeFileSync(MANIFEST_FILE, JSON.stringify(manifest));
            reply(200, { ok: true });
          } catch (error) {
            reply(500, { error: String(error) });
          }
        });
      });
    },
  };
}

/**
 * 개발자 모드 '지속시간' 탭 저장용 엔드포인트 (개발 서버에서만 동작).
 * POST /__dev/duration-settings
 *   { durations?: { weatherTicks: 1200, sleepTicks: [180, 360], ... },
 *     damage?:   { burnDamage: 0.0625, confusionSelfPower: 40, ... },
 *     ailmentFx?:{ brn: { enabled: true, mode: 'timed', ticks: 120 }, ... } }
 * -> scripts/duration-settings.json 을 고쳐 쓰고, 게임이 읽는 public/assets/data/durations.json 도 같이 갱신한다.
 *    지속시간 값은 틱이고, 허용된 키·범위만 받는다 (src/game/durations.ts 의 normalizeDuration).
 *    피해량은 비율(0.0625) 또는 위력(40), 상태연출은 { enabled, mode, ticks } 꼴이다.
 *    보내지 않은 묶음은 지금 파일에 있는 값을 그대로 둔다 (빈 객체를 보내면 전부 기본값으로 돌린다).
 */
function durationSettingsPlugin(): Plugin {
  return {
    name: 'pbl-duration-settings',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev/duration-settings', (req, res) => {
        const reply = (status: number, body: Json): void => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body));
        };
        if (req.method !== 'POST') return reply(405, { error: 'POST only' });

        // 조각을 바이트로 모았다가 한 번에 utf-8 로 푼다 (문자열로 이어 붙이면 조각 경계에 걸친 한글이 깨진다, 2026-10-21)
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          try {
            const body: unknown = JSON.parse(raw);
            const hasDurations = isObject(body) && isObject(body.durations);
            const hasDamage = isObject(body) && isObject(body.damage);
            const hasAilmentFx = isObject(body) && isObject(body.ailmentFx);
            if (!hasDurations && !hasDamage && !hasAilmentFx) {
              return reply(400, { error: 'durations·damage·ailmentFx 가운데 하나가 필요합니다' });
            }

            let durations: Partial<Record<DurationKey, DurationValue>> | null = null;
            if (hasDurations) {
              durations = {};
              for (const [key, value] of Object.entries(
                (body as { durations: Record<string, unknown> }).durations,
              )) {
                const normalized = normalizeDuration(key as DurationKey, value);
                if (normalized === null) {
                  return reply(400, { error: `지속시간 값이 잘못됐습니다: ${key}` });
                }
                // 영구는 파일에 -1 하나로 적는다 (다음에 읽을 때 normalizeDuration 이 다시 편다).
                durations[key as DurationKey] = serializeDuration(normalized);
              }
            }

            let damage: Partial<Record<DamageKey, number>> | null = null;
            if (hasDamage) {
              damage = {};
              for (const [key, value] of Object.entries(
                (body as { damage: Record<string, unknown> }).damage,
              )) {
                const normalized = normalizeDamage(key as DamageKey, value);
                if (normalized === null) {
                  return reply(400, { error: `피해량 값이 잘못됐습니다: ${key}` });
                }
                damage[key as DamageKey] = normalized;
              }
            }

            let ailmentFx: Partial<Record<AilmentFxKey, AilmentFxSetting>> | null = null;
            if (hasAilmentFx) {
              ailmentFx = {};
              for (const [key, value] of Object.entries(
                (body as { ailmentFx: Record<string, unknown> }).ailmentFx,
              )) {
                const normalized = normalizeAilmentFx(key as AilmentFxKey, value);
                if (normalized === null) {
                  return reply(400, { error: `상태연출 값이 잘못됐습니다: ${key}` });
                }
                ailmentFx[key as AilmentFxKey] = normalized;
              }
            }

            const settings = JSON.parse(
              fs.readFileSync(DURATION_SETTINGS_FILE, 'utf8'),
            ) as Json;
            if (durations) settings.durations = durations;
            if (damage) settings.damage = damage;
            if (ailmentFx) settings.ailmentFx = ailmentFx;
            fs.writeFileSync(
              DURATION_SETTINGS_FILE,
              `${JSON.stringify(settings, null, 2)}\n`,
            );
            // 게임은 이 파일을 불러온다. 값이 바뀌면 다음에 게임을 열 때 적용된다.
            // 보내지 않은 묶음은 파일에 있던 값을 그대로 다시 적는다.
            const previous = JSON.parse(fs.readFileSync(DURATIONS_FILE, 'utf8')) as Json;
            const game: Json = { durations: durations ?? previous.durations ?? {} };
            const nextDamage = damage ?? previous.damage;
            if (nextDamage) game.damage = nextDamage;
            const nextAilmentFx = ailmentFx ?? previous.ailmentFx;
            if (nextAilmentFx) game.ailmentFx = nextAilmentFx;
            fs.writeFileSync(DURATIONS_FILE, `${JSON.stringify(game, null, 2)}\n`);
            reply(200, { ok: true });
          } catch (error) {
            reply(500, { error: String(error) });
          }
        });
      });
    },
  };
}

/**
 * 개발자 모드 '뉴스' 탭 그림 업로드 (2026-10-22, 개발 서버에서만).
 * POST /__dev/news-image { slot: 'weather:heatwave' | 'news:champion' | 'news:league' | 'news:economy', data: <base64 png> }
 *   -> 자료/news/... (원본)와 public/assets/ui/news/... 에 같이 쓴다. 게임은 고정 경로(ui/news/...)를 읽는다.
 * { slot, remove: true } 면 그 그림을 지운다.
 */
function newsImagesPlugin(): Plugin {
  const readBody = (req: import('node:http').IncomingMessage, limit: number): Promise<string> =>
    new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      let size = 0;
      req.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
        size += chunk.length;
        if (size > limit) reject(new Error('너무 큽니다'));
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  return {
    name: 'pbl-news-images',
    apply: 'serve',
    configureServer(server) {
      // 개발 중 새로 올린 뉴스 그림은 Vite 의 public 목록 캐시에 안 잡힌다.
      // /assets/ui/news/* 를 디스크에서 바로 읽고, 없으면 404 로 끝내 SPA fallback(HTML)이 이미지로 새지 않게 한다.
      server.middlewares.use((req, res, next) => {
        const raw = (req.url ?? '').split('?')[0];
        if (!raw.startsWith('/assets/ui/news/')) return next();
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        let rel = '';
        try {
          rel = decodeURIComponent(raw.slice('/assets/ui/news/'.length));
        } catch {
          res.statusCode = 400;
          return res.end('bad path');
        }
        const out = path.resolve(NEWS_IMAGE_OUT);
        const file = path.resolve(out, rel);
        if (!file.startsWith(out + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
          res.statusCode = 404;
          return res.end('not found');
        }
        const ext = path.extname(file).toLowerCase();
        const types: Record<string, string> = { '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif' };
        res.setHeader('Content-Type', types[ext] ?? 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-store');
        if (req.method === 'HEAD') {
          res.statusCode = 200;
          return res.end();
        }
        fs.createReadStream(file).pipe(res);
      });
      server.middlewares.use('/__dev/news-image', (req, res) => {
        const reply = (status: number, body: Json): void => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body));
        };
        if (req.method !== 'POST') return reply(405, { error: 'POST only' });
        readBody(req, 12_000_000)
          .then((raw) => {
            const body: unknown = JSON.parse(raw);
            if (!isObject(body)) return reply(400, { error: '본문이 없습니다' });
            const slot = String(body.slot ?? '');
            let rel = '';
            if (slot.startsWith('weather:')) {
              const id = slot.slice('weather:'.length);
              if (!(NEWS_WEATHER_IDS as readonly string[]).includes(id)) return reply(400, { error: `날씨 id 가 잘못됐습니다: ${id}` });
              rel = `weather/${id}.png`;
            } else if (slot.startsWith('news:')) {
              const kind = slot.slice('news:'.length);
              if (!(NEWS_KINDS as readonly string[]).includes(kind)) return reply(400, { error: `뉴스 종류가 잘못됐습니다: ${kind}` });
              rel = `${kind}.png`;
            } else {
              return reply(400, { error: `슬롯이 잘못됐습니다: ${slot}` });
            }
            const before = rel.lastIndexOf('/');
            const dirRel = before >= 0 ? rel.slice(0, before) : '';
            const name = rel.slice(before + 1).replace(/\.png$/, '');
            for (const root of [NEWS_IMAGE_SRC, NEWS_IMAGE_OUT]) {
              const dir = dirRel ? path.join(root, dirRel) : root;
              if (!fs.existsSync(dir)) continue;
              for (const file of fs.readdirSync(dir)) if (file.startsWith(`${name}.`)) fs.rmSync(path.join(dir, file));
            }
            if (body.remove === true) return reply(200, { ok: true });
            const data = Buffer.from(String(body.data ?? ''), 'base64');
            if (data.length === 0) return reply(400, { error: '그림 내용이 비었습니다' });
            for (const root of [NEWS_IMAGE_SRC, NEWS_IMAGE_OUT]) {
              const dir = dirRel ? path.join(root, dirRel) : root;
              fs.mkdirSync(dir, { recursive: true });
              fs.writeFileSync(path.join(root, rel), data);
            }
            reply(200, { ok: true, path: `ui/news/${rel}` });
          })
          .catch((error) => reply(400, { error: String(error) }));
      });
    },
  };
}

/**
 * 개발자 모드 '아이템' 탭의 상점 판매가 저장 (2026-10-24).
 * POST /__dev/item-prices { prices: { itemId: price } } -> scripts/item-prices.json + public/assets/data/item_prices.json
 */
/** 개발자 모드 목장 배치(목장 범위·동물 자리·영구 구조물) 저장 (2026-10-24). */
/** 개발자 모드 프리배틀 탭: 무작위로 쓸 맵 목록 저장 (2026-10-24). */
function freeBattleMapsPlugin(): Plugin {
  return {
    name: 'pbl-free-battle-maps',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev/free-battle-maps', (req, res) => {
        const reply = (status: number, body: unknown): void => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body));
        };
        if (req.method !== 'POST') return reply(405, { error: 'POST only' });
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', () => {
          try {
            const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { maps?: unknown };
            if (!Array.isArray(parsed.maps)) return reply(400, { error: 'maps 배열이 없습니다' });
            const maps = parsed.maps.filter((key): key is string => typeof key === 'string');
            const text = JSON.stringify({ maps }, null, 2) + '\n';
            fs.mkdirSync(path.dirname(FREE_BATTLE_MAPS_OUT), { recursive: true });
            fs.writeFileSync(FREE_BATTLE_MAPS_FILE, text, 'utf8');
            fs.writeFileSync(FREE_BATTLE_MAPS_OUT, text, 'utf8');
            reply(200, { ok: true, maps });
          } catch (error) {
            reply(400, { error: String(error) });
          }
        });
      });
    },
  };
}

function homeLayoutPlugin(): Plugin {
  return {
    name: 'pbl-home-layout',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev/home-layout', (req, res) => {
        const reply = (status: number, body: unknown): void => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body));
        };
        if (req.method !== 'POST') return reply(405, { error: 'POST only' });
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', () => {
          try {
            const raw = Buffer.concat(chunks).toString('utf8');
            const parsed: unknown = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object') return reply(400, { error: '설정이 없습니다' });
            const text = JSON.stringify(parsed, null, 2) + '\n';
            fs.mkdirSync(path.dirname(HOME_LAYOUT_OUT), { recursive: true });
            fs.writeFileSync(HOME_LAYOUT_FILE, text, 'utf8');
            fs.writeFileSync(HOME_LAYOUT_OUT, text, 'utf8');
            reply(200, { ok: true });
          } catch (error) {
            reply(400, { error: String(error) });
          }
        });
      });
    },
  };
}

function itemPricesPlugin(): Plugin {
  const readBody = (req: import('node:http').IncomingMessage, limit: number): Promise<string> =>
    new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      let size = 0;
      req.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
        size += chunk.length;
        if (size > limit) reject(new Error('too large'));
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  return {
    name: 'pbl-item-prices',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev/item-prices', (req, res) => {
        const reply = (status: number, body: Json): void => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body));
        };
        if (req.method !== 'POST') return reply(405, { error: 'POST only' });
        readBody(req, 1_500_000)
          .then((raw) => {
            const body: unknown = JSON.parse(raw);
            if (!isObject(body) || !isObject(body.prices)) return reply(400, { error: 'prices가 없습니다' });
            const prices: Record<string, number> = {};
            for (const [id, value] of Object.entries(body.prices)) {
              const price = Math.round(Number(value));
              if (!/^[a-z0-9-]+$/i.test(id) || !Number.isFinite(price) || price < 0) continue;
              prices[id] = Math.min(10_000_000, price);
            }
            const grades: Record<string, string> = {};
            if (isObject(body.grades)) {
              for (const [id, value] of Object.entries(body.grades)) {
                if (!/^[a-z0-9-]+$/i.test(id)) continue;
                if (value === 'normal' || value === 'rare' || value === 'unique') grades[id] = value;
              }
            }
            const priceText = `${JSON.stringify(prices, null, 2)}\n`;
            const gradeText = `${JSON.stringify(grades, null, 2)}\n`;
            fs.mkdirSync(path.dirname(ITEM_PRICES_OUT), { recursive: true });
            fs.writeFileSync(ITEM_PRICES_SRC, priceText, 'utf8');
            fs.writeFileSync(ITEM_PRICES_OUT, priceText, 'utf8');
            fs.writeFileSync(ITEM_GRADES_SRC, gradeText, 'utf8');
            fs.writeFileSync(ITEM_GRADES_OUT, gradeText, 'utf8');
            reply(200, { ok: true, count: Object.keys(prices).length, grades: Object.keys(grades).length });
          })
          .catch((error) => reply(400, { error: String(error) }));
      });
    },
  };
}

/**
 * 개발자 모드 '배경음'·'효과음' 업로드 (2026-10-23, 개발 서버에서만).
 * POST /__dev/audio { kind: 'bgm'|'sfx', category, name, data:<base64> } -> public/assets/audio/<kind>/<category>/<name>
 * POST /__dev/audio { kind, category, name, remove:true } -> 파일 삭제
 * manifest.json 의 files 배열을 갱신한다. 여러 파일이면 게임이 랜덤 재생.
 */
function audioDevPlugin(): Plugin {
  const readManifest = (): { version: 1; categories: Record<string, { files: string[]; volume?: number }> } => {
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(AUDIO_MANIFEST, 'utf8'));
      if (!isObject(parsed)) return { version: 1, categories: {} };
      const categories: Record<string, { files: string[]; volume?: number }> = {};
      const source = isObject(parsed.categories) ? parsed.categories : {};
      for (const [key, value] of Object.entries(source)) {
        if (!isObject(value)) continue;
        const files = Array.isArray(value.files)
          ? value.files.filter((file): file is string => typeof file === 'string')
          : [];
        categories[key] = { files };
        if (typeof value.volume === 'number') categories[key].volume = value.volume;
      }
      return { version: 1, categories };
    } catch {
      return { version: 1, categories: {} };
    }
  };
  const writeManifest = (manifest: { version: 1; categories: Record<string, { files: string[]; volume?: number }> }): void => {
    fs.mkdirSync(AUDIO_OUT, { recursive: true });
    fs.writeFileSync(AUDIO_MANIFEST, JSON.stringify(manifest, null, 2), 'utf8');
  };
  const readBody = (req: import('node:http').IncomingMessage, limit: number): Promise<string> =>
    new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      let size = 0;
      req.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
        size += chunk.length;
        if (size > limit) reject(new Error('파일이 너무 큽니다'));
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  /**
   * 폴더에 직접 넣어 관리하는 칸 (2026-10-28 사용자: bgm/TEMA = 캐릭터 배틀 테마곡, src/app/sound.ts 의 perFile 칸).
   * manifest.json 을 읽을 때마다 폴더의 음원 파일과 files 를 맞춘다 (넣은 곡은 올리고, 지운 곡은 뺀다). 바뀌었을 때만 쓴다.
   */
  const FOLDER_SYNCED = [['bgm', 'TEMA']] as const;
  const AUDIO_EXTS = ['.mp3', '.ogg', '.wav', '.m4a', '.flac', '.aac', '.opus'];
  const syncFolders = (): void => {
    const manifest = readManifest();
    let changed = false;
    for (const [kind, category] of FOLDER_SYNCED) {
      const dir = path.join(AUDIO_OUT, kind, category);
      const disk = fs.existsSync(dir)
        ? fs.readdirSync(dir).filter((name) => AUDIO_EXTS.includes(path.extname(name).toLowerCase()) && fs.statSync(path.join(dir, name)).isFile())
        : [];
      const key = `${kind}:${category}`;
      const entry = manifest.categories[key] ?? { files: [] };
      // 있던 순서는 그대로 두고 새 곡은 뒤에 붙인다
      const files = [...entry.files.filter((name) => disk.includes(name)), ...disk.filter((name) => !entry.files.includes(name)).sort()];
      if (JSON.stringify(files) === JSON.stringify(entry.files)) continue;
      manifest.categories[key] = { ...entry, files };
      changed = true;
    }
    if (changed) writeManifest(manifest);
  };
  return {
    name: 'pbl-audio-dev',
    apply: 'serve',
    configureServer(server) {
      // 새로 올린 음원/manifest 는 Vite public 캐시에 없으므로 디스크에서 바로 읽는다.
      server.middlewares.use((req, res, next) => {
        const raw = (req.url ?? '').split('?')[0];
        if (!raw.startsWith('/assets/audio/')) return next();
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        let rel = '';
        try {
          rel = decodeURIComponent(raw.slice('/assets/audio/'.length));
        } catch {
          res.statusCode = 400;
          return res.end('bad path');
        }
        if (rel === 'manifest.json') {
          try {
            syncFolders();
          } catch (error) {
            console.warn('[pbl-audio-dev] 폴더 맞추기 실패', error);
          }
        }
        const out = path.resolve(AUDIO_OUT);
        const file = path.resolve(out, rel);
        if (!file.startsWith(out + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
          res.statusCode = 404;
          return res.end('not found');
        }
        const ext = path.extname(file).toLowerCase();
        const types: Record<string, string> = {
          '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
          '.flac': 'audio/flac', '.aac': 'audio/aac', '.opus': 'audio/ogg', '.json': 'application/json',
        };
        res.setHeader('Content-Type', types[ext] ?? 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-store');
        if (req.method === 'HEAD') {
          res.statusCode = 200;
          return res.end();
        }
        fs.createReadStream(file).pipe(res);
      });
      server.middlewares.use('/__dev/audio', (req, res) => {
        const reply = (status: number, body: Json): void => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body));
        };
        if (req.method !== 'POST') return reply(405, { error: 'POST only' });
        readBody(req, 35_000_000)
          .then((raw) => {
            const body: unknown = JSON.parse(raw);
            if (!isObject(body)) return reply(400, { error: '본문이 없습니다' });
            const kind = body.kind === 'bgm' || body.kind === 'sfx' || body.kind === 'move' ? body.kind : null;
            const category = String(body.category ?? '');
            if (!kind) return reply(400, { error: 'kind는 bgm, sfx 또는 move' });
            // 대문자 칸(캐릭터 테마곡 TEMA)도 받는다
            if (!/^[A-Za-z0-9-]+$/.test(category)) return reply(400, { error: 'category가 잘못됐습니다' });
            const original = path.basename(String(body.name ?? ''));
            const name = original.replace(/[^\p{L}\p{N}._ -]/gu, '_').trim().slice(0, 120);
            const ext = path.extname(name).toLowerCase();
            if (!AUDIO_EXTS.includes(ext)) {
              return reply(400, { error: '지원하지 않는 음원 형식입니다' });
            }
            const dir = path.join(AUDIO_OUT, kind, category);
            const file = path.join(dir, name);
            const manifest = readManifest();
            const key = `${kind}:${category}`;
            const entry = manifest.categories[key] ?? { files: [] };
            if (body.remove === true) {
              if (fs.existsSync(file)) fs.rmSync(file);
              entry.files = entry.files.filter((item) => item !== name);
              manifest.categories[key] = entry;
              writeManifest(manifest);
              return reply(200, { ok: true, manifest });
            }
            const data = Buffer.from(String(body.data ?? ''), 'base64');
            if (data.length === 0) return reply(400, { error: '음원 내용이 비었습니다' });
            fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(file, data);
            if (!entry.files.includes(name)) entry.files.push(name);
            manifest.categories[key] = entry;
            writeManifest(manifest);
            reply(200, { ok: true, manifest, path: `audio/${kind}/${category}/${name}` });
          })
          .catch((error) => reply(400, { error: String(error) }));
      });
    },
  };
}

/**
 * 개발자 모드 '포켓몬센터'·'배틀' 그림 업로드 (2026-10-23, 개발 서버에서만).
 * POST /__dev/ui-image { slot: 'center:heal' | 'center:hospital' | 'battle:free' | 'battle:title', data: <base64 png> }
 *   -> 자료/ui/<경로> (원본)와 public/assets/ui/<경로> 에 같이 쓴다.
 * { slot, remove: true } 면 그 그림을 지운다.
 */
function uiImagesPlugin(): Plugin {
  const SLOTS: Record<string, string> = {
    'center:heal': 'center/heal.png',
    'center:hospital': 'center/hospital.png',
    'battle:free': 'battle/free.png',
    'battle:title': 'battle/title.png',
  };
  const readBody = (req: import('node:http').IncomingMessage, limit: number): Promise<string> =>
    new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      let size = 0;
      req.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
        size += chunk.length;
        if (size > limit) reject(new Error('너무 큽니다'));
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  return {
    name: 'pbl-ui-images',
    apply: 'serve',
    configureServer(server) {
      // 새로 올린 그림은 Vite public 캐시에 없으므로 디스크에서 바로 읽는다.
      server.middlewares.use((req, res, next) => {
        const raw = (req.url ?? '').split('?')[0];
        if (!raw.startsWith('/assets/ui/center/') && !raw.startsWith('/assets/ui/battle/')) return next();
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        let rel = '';
        try {
          rel = decodeURIComponent(raw.slice('/assets/ui/'.length));
        } catch {
          res.statusCode = 400;
          return res.end('bad path');
        }
        const out = path.resolve(UI_IMAGE_OUT);
        const file = path.resolve(out, rel);
        if (!file.startsWith(out + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
          res.statusCode = 404;
          return res.end('not found');
        }
        const ext = path.extname(file).toLowerCase();
        const types: Record<string, string> = { '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif' };
        res.setHeader('Content-Type', types[ext] ?? 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-store');
        if (req.method === 'HEAD') {
          res.statusCode = 200;
          return res.end();
        }
        fs.createReadStream(file).pipe(res);
      });
      server.middlewares.use('/__dev/ui-image', (req, res) => {
        const reply = (status: number, body: Json): void => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body));
        };
        if (req.method !== 'POST') return reply(405, { error: 'POST only' });
        readBody(req, 12_000_000)
          .then((raw) => {
            const body: unknown = JSON.parse(raw);
            if (!isObject(body)) return reply(400, { error: '본문이 없습니다' });
            const slot = String(body.slot ?? '');
            const rel = SLOTS[slot];
            if (!rel) return reply(400, { error: `슬롯이 잘못됐습니다: ${slot}` });
            const before = rel.lastIndexOf('/');
            const dirRel = rel.slice(0, before);
            const name = rel.slice(before + 1).replace(/\.png$/, '');
            for (const root of [UI_IMAGE_SRC, UI_IMAGE_OUT]) {
              const dir = path.join(root, dirRel);
              if (!fs.existsSync(dir)) continue;
              for (const file of fs.readdirSync(dir)) if (file.startsWith(`${name}.`)) fs.rmSync(path.join(dir, file));
            }
            if (body.remove === true) return reply(200, { ok: true });
            const data = Buffer.from(String(body.data ?? ''), 'base64');
            if (data.length === 0) return reply(400, { error: '그림 내용이 비었습니다' });
            for (const root of [UI_IMAGE_SRC, UI_IMAGE_OUT]) {
              const dir = path.join(root, dirRel);
              fs.mkdirSync(dir, { recursive: true });
              fs.writeFileSync(path.join(root, rel), data);
            }
            reply(200, { ok: true, path: `ui/${rel}` });
          })
          .catch((error) => reply(400, { error: String(error) }));
      });
    },
  };
}

/**
 * 개발자 모드 '리그 설정' 탭 저장용 엔드포인트 (개발 서버에서만 동작, 2026-10-21).
 * POST /__dev/league-settings  { leagues: { junior: { teams: [...] }, ... } }
 *   -> src/app/league.ts normalizeLeagueSettings 로 맞춘 뒤 scripts/league-settings.json(원본)과
 *      public/assets/data/leagues.json(게임이 읽음)에 같이 쓴다. 맞춘 결과를 돌려준다.
 * POST /__dev/league-image  { trainerId: 'trainer-1', ext: 'png'|'webp'|'jpg'|'jpeg'|'gif', data: <base64> }
 *   -> 자료/league/trainers/<trainerId>.<ext>(원본)와 public/assets/league/trainers/ 에 쓰고, 같은 트레이너의 다른 확장자 그림은 지운다.
 *      { trainerId, remove: true } 는 그 트레이너 그림을 지운다.
 *      돌려주는 path(league/trainers/<trainerId>.<ext>)를 트레이너의 image 에 넣어 저장한다.
 */
function leagueSettingsPlugin(): Plugin {
  const readBody = (req: import('node:http').IncomingMessage, limit: number): Promise<string> =>
    new Promise((resolve, reject) => {
      // 조각을 바이트로 모았다가 한 번에 utf-8 로 푼다 (문자열로 이어 붙이면 조각 경계에 걸친 한글이 깨진다, 2026-10-21)
      const chunks: Buffer[] = [];
      let size = 0;
      req.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
        size += chunk.length;
        if (size > limit) reject(new Error('너무 큽니다'));
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  return {
    name: 'pbl-league-settings',
    apply: 'serve',
    configureServer(server) {
      const reply = (res: import('node:http').ServerResponse, status: number, body: Json): void => {
        res.statusCode = status;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(body));
      };
      server.middlewares.use('/__dev/league-settings', (req, res) => {
        if (req.method !== 'POST') return reply(res, 405, { error: 'POST only' });
        readBody(req, 2_000_000)
          .then((raw) => {
            const settings = normalizeLeagueSettings(JSON.parse(raw));
            const text = `${JSON.stringify(settings, null, 2)}\n`;
            fs.writeFileSync(LEAGUE_SETTINGS_FILE, text);
            fs.mkdirSync(path.dirname(LEAGUES_FILE), { recursive: true });
            fs.writeFileSync(LEAGUES_FILE, text);
            reply(res, 200, { ok: true, settings: settings as unknown as Json });
          })
          .catch((error) => reply(res, 400, { error: String(error) }));
      });
      // 개발자 모드 '타이틀 매치' 탭 (2026-10-21): POST /__dev/title-matches { matches: [...] }
      //   -> src/app/titleMatchData.ts normalizeTitleMatches 로 맞춘 뒤 scripts/title-matches.json(원본)과
      //      public/assets/data/title_matches.json(게임이 읽음)에 같이 쓴다. 맞춘 결과를 돌려준다.
      server.middlewares.use('/__dev/title-matches', (req, res) => {
        if (req.method !== 'POST') return reply(res, 405, { error: 'POST only' });
        readBody(req, 4_000_000)
          .then((raw) => {
            const settings = normalizeTitleMatches(JSON.parse(raw));
            const text = `${JSON.stringify(settings, null, 2)}\n`;
            fs.writeFileSync(TITLE_SETTINGS_FILE, text);
            fs.mkdirSync(path.dirname(TITLE_MATCHES_FILE), { recursive: true });
            fs.writeFileSync(TITLE_MATCHES_FILE, text);
            reply(res, 200, { ok: true, settings: settings as unknown as Json });
          })
          .catch((error) => reply(res, 400, { error: String(error) }));
      });
      // 개발자 모드 '온라인 리그' 탭 (2026-10-30): POST /__dev/online-league { seasons: [...] }
      //   -> src/app/onlineLeagueRules.ts normalizeOnlineLeague 로 맞춘 뒤 scripts/online-league.json(원본)과
      //      public/assets/data/online_league.json(게임이 읽음)에 같이 쓴다. 맞춘 결과를 돌려준다.
      server.middlewares.use('/__dev/online-league', (req, res) => {
        if (req.method !== 'POST') return reply(res, 405, { error: 'POST only' });
        readBody(req, 1_000_000)
          .then((raw) => {
            const settings = normalizeOnlineLeague(JSON.parse(raw));
            const text = `${JSON.stringify(settings, null, 2)}\n`;
            fs.writeFileSync(ONLINE_LEAGUE_SETTINGS_FILE, text);
            fs.mkdirSync(path.dirname(ONLINE_LEAGUE_FILE), { recursive: true });
            fs.writeFileSync(ONLINE_LEAGUE_FILE, text);
            reply(res, 200, { ok: true, settings: settings as unknown as Json });
          })
          .catch((error) => reply(res, 400, { error: String(error) }));
      });
      server.middlewares.use('/__dev/league-image', (req, res) => {
        if (req.method !== 'POST') return reply(res, 405, { error: 'POST only' });
        readBody(req, 12_000_000)
          .then((raw) => {
            const body: unknown = JSON.parse(raw);
            if (!isObject(body)) return reply(res, 400, { error: '본문이 없습니다' });
            const trainerId = String(body.trainerId ?? '');
            const ext = String(body.ext ?? '').toLowerCase();
            if (!/^trainer-[1-9][0-9]?$/.test(trainerId)) return reply(res, 400, { error: `트레이너 id 가 잘못됐습니다: ${trainerId}` });
            // { trainerId, remove: true } 이면 그 트레이너 그림을 지운다 (probe 정리·그림 빼기)
            if (body.remove === true) {
              for (const dir of [LEAGUE_IMAGE_SRC, LEAGUE_IMAGE_OUT]) {
                if (!fs.existsSync(dir)) continue;
                for (const file of fs.readdirSync(dir)) if (file.startsWith(`${trainerId}.`)) fs.rmSync(path.join(dir, file));
              }
              return reply(res, 200, { ok: true });
            }
            if (!['png', 'webp', 'jpg', 'jpeg', 'gif'].includes(ext)) return reply(res, 400, { error: `그림 형식이 잘못됐습니다: ${ext}` });
            const data = Buffer.from(String(body.data ?? ''), 'base64');
            if (data.length === 0) return reply(res, 400, { error: '그림 내용이 비었습니다' });
            for (const dir of [LEAGUE_IMAGE_SRC, LEAGUE_IMAGE_OUT]) {
              fs.mkdirSync(dir, { recursive: true });
              for (const file of fs.readdirSync(dir)) if (file.startsWith(`${trainerId}.`)) fs.rmSync(path.join(dir, file));
              fs.writeFileSync(path.join(dir, `${trainerId}.${ext}`), data);
            }
            reply(res, 200, { ok: true, path: `league/trainers/${trainerId}.${ext}` });
          })
          .catch((error) => reply(res, 400, { error: String(error) }));
      });
    },
  };
}


// ---- 스토리 생성기 (2026-10-25, src/ui/story/storyEditor.ts) ----
const STORIES_FILE = path.resolve(__dirname, 'public/assets/data/stories.json');
const STORY_BACKUP_DIR = path.resolve(__dirname, 'scripts/story-backups');
const STORY_CHARACTERS_FILE = path.resolve(__dirname, 'public/assets/data/story_characters.json');
const STORY_CHARACTER_DIR = path.resolve(__dirname, 'public/assets/ui/story/characters');
const STORY_IMAGE_EXT = /\.(webp|png|jpe?g)$/i;
/** 폴더·표정 이름에 쓸 수 없는 글자 */
const STORY_NAME_BAD = /[/\\:*?"<>|\u0000-\u001f]|^\.+$/;

interface StoryCharacterJson {
  id: string;
  name: string;
  color: string;
  expressions: Record<string, string>;
}

/** 캐릭터 폴더를 훑어 표정 목록을 만든다. 이름·색은 기존 목록에서 이어받는다. 폴더에 그림을 넣기만 하면 표정이 생긴다. */
function scanStoryCharacters(): { version: 1; characters: StoryCharacterJson[] } {
  let previous: StoryCharacterJson[] = [];
  try {
    const raw = JSON.parse(fs.readFileSync(STORY_CHARACTERS_FILE, 'utf8')) as { characters?: StoryCharacterJson[] };
    previous = Array.isArray(raw.characters) ? raw.characters : [];
  } catch {
    previous = [];
  }
  fs.mkdirSync(STORY_CHARACTER_DIR, { recursive: true });
  const folders = fs
    .readdirSync(STORY_CHARACTER_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  // 기존 순서를 지키고 새 폴더는 뒤에 붙인다
  const order = [
    ...previous.map((entry) => entry.id).filter((id) => folders.includes(id)),
    ...folders.filter((id) => !previous.some((entry) => entry.id === id)).sort(),
  ];
  const characters = order.map((id) => {
    const before = previous.find((entry) => entry.id === id);
    const expressions: Record<string, string> = {};
    const files = fs.readdirSync(path.join(STORY_CHARACTER_DIR, id)).filter((name) => STORY_IMAGE_EXT.test(name));
    // '기본' 을 맨 앞에
    files.sort((a, b) => (a.startsWith('기본.') ? -1 : b.startsWith('기본.') ? 1 : a.localeCompare(b, 'ko')));
    for (const fileName of files) expressions[fileName.replace(STORY_IMAGE_EXT, '')] = fileName;
    return { id, name: before?.name || id, color: before?.color || '#f3d27a', expressions };
  });
  const manifest = { version: 1 as const, characters };
  fs.writeFileSync(STORY_CHARACTERS_FILE, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return manifest;
}

function storyPlugin(): Plugin {
  const readBody = (req: import('node:http').IncomingMessage): Promise<string> =>
    new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  const reply = (res: import('node:http').ServerResponse, status: number, body: unknown): void => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(body));
  };
  return {
    name: 'pbl-story',
    apply: 'serve',
    configureServer(server) {
      // 스토리 저장: 덮어쓰기 전에 이전 파일을 scripts/story-backups 에 남긴다 (최근 30개)
      server.middlewares.use('/__dev/stories', async (req, res) => {
        if (req.method !== 'POST') return reply(res, 405, { error: 'POST only' });
        try {
          const parsed = JSON.parse(await readBody(req)) as { stories?: unknown };
          if (!Array.isArray(parsed.stories)) return reply(res, 400, { error: 'stories 배열이 없습니다' });
          const ids = new Set<string>();
          for (const story of parsed.stories as { id?: unknown; steps?: unknown }[]) {
            if (!story || typeof story.id !== 'string' || !story.id) return reply(res, 400, { error: '스토리 id 가 비었습니다' });
            if (ids.has(story.id)) return reply(res, 400, { error: `스토리 id 가 겹칩니다: ${story.id}` });
            ids.add(story.id);
            if (!Array.isArray(story.steps)) return reply(res, 400, { error: `${story.id}: steps 가 배열이 아닙니다` });
          }
          fs.mkdirSync(STORY_BACKUP_DIR, { recursive: true });
          if (fs.existsSync(STORIES_FILE)) {
            const stamp = new Date().toISOString().replace(/[:.]/g, '-');
            fs.copyFileSync(STORIES_FILE, path.join(STORY_BACKUP_DIR, `stories-${stamp}.json`));
            const backups = fs.readdirSync(STORY_BACKUP_DIR).filter((name) => name.startsWith('stories-')).sort();
            for (const old of backups.slice(0, Math.max(0, backups.length - 30))) fs.rmSync(path.join(STORY_BACKUP_DIR, old));
          }
          const text = JSON.stringify({ version: 1, stories: parsed.stories }, null, 2) + '\n';
          fs.writeFileSync(STORIES_FILE, text, 'utf8');
          reply(res, 200, { ok: true, count: ids.size });
        } catch (error) {
          reply(res, 400, { error: String(error) });
        }
      });
      // 캐릭터 목록: GET = 폴더를 다시 훑기, POST = 이름·색·순서 저장 (표정은 언제나 폴더에서)
      server.middlewares.use('/__dev/story-characters', async (req, res) => {
        try {
          if (req.method === 'POST') {
            const parsed = JSON.parse(await readBody(req)) as { characters?: StoryCharacterJson[] };
            const list = Array.isArray(parsed.characters) ? parsed.characters : [];
            for (const entry of list) {
              if (typeof entry.id !== 'string' || !entry.id || STORY_NAME_BAD.test(entry.id)) {
                return reply(res, 400, { error: `캐릭터 이름을 쓸 수 없습니다: ${entry.id}` });
              }
              fs.mkdirSync(path.join(STORY_CHARACTER_DIR, entry.id), { recursive: true });
            }
            fs.writeFileSync(STORY_CHARACTERS_FILE, JSON.stringify({ version: 1, characters: list }, null, 2) + '\n', 'utf8');
          }
          reply(res, 200, scanStoryCharacters());
        } catch (error) {
          reply(res, 400, { error: String(error) });
        }
      });
      // 표정 그림 올리기: { character, expression, data: <base64 webp> } → <캐릭터>/<표정>.webp (remove 면 지우기)
      server.middlewares.use('/__dev/story-character-image', async (req, res) => {
        if (req.method !== 'POST') return reply(res, 405, { error: 'POST only' });
        try {
          const parsed = JSON.parse(await readBody(req)) as { character?: string; expression?: string; data?: string; remove?: boolean };
          const character = String(parsed.character ?? '').trim();
          const expression = String(parsed.expression ?? '').trim();
          if (!character || STORY_NAME_BAD.test(character)) return reply(res, 400, { error: '캐릭터 이름이 잘못됐습니다' });
          if (!expression || STORY_NAME_BAD.test(expression)) return reply(res, 400, { error: '표정 이름이 잘못됐습니다' });
          const dir = path.join(STORY_CHARACTER_DIR, character);
          fs.mkdirSync(dir, { recursive: true });
          // 같은 표정의 다른 확장자 파일은 지운다 (webp 하나만 남긴다)
          for (const name of fs.readdirSync(dir)) {
            if (STORY_IMAGE_EXT.test(name) && name.replace(STORY_IMAGE_EXT, '') === expression) fs.rmSync(path.join(dir, name));
          }
          if (!parsed.remove) {
            const data = String(parsed.data ?? '').replace(/^data:image\/\w+;base64,/, '');
            if (!data) return reply(res, 400, { error: '그림이 없습니다' });
            fs.writeFileSync(path.join(dir, `${expression}.webp`), Buffer.from(data, 'base64'));
          }
          reply(res, 200, scanStoryCharacters());
        } catch (error) {
          reply(res, 400, { error: String(error) });
        }
      });
    },
  };
}

export default defineConfig({
  // 빌드마다 바뀌는 id: 그림 캐시 서비스워커(public/sw.js) 버전 (src/app/serviceWorker.ts)
  define: { __BUILD_ID__: JSON.stringify(Date.now().toString(36)) },
  // 상대 경로로 빌드해서 일렉트론(app://)과 웹 호스팅 하위 경로 모두에서 동작하게 한다.
  base: './',
  plugins: [moveSettingsPlugin(), mapSettingsPlugin(), durationSettingsPlugin(), leagueSettingsPlugin(), newsImagesPlugin(), uiImagesPlugin(), audioDevPlugin(), itemPricesPlugin(), homeLayoutPlugin(), freeBattleMapsPlugin(), storyPlugin()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    // 개발자 모드가 저장할 때마다 페이지가 새로 고쳐지지 않게 한다.
    watch: {
      ignored: [
        '**/public/assets/**',
        '**/scripts/move-settings.json',
        '**/scripts/duration-settings.json',
        '**/scripts/league-settings.json',
        '**/scripts/title-matches.json',
        '**/public/assets/ui/center/**',
        '**/public/assets/ui/battle/**',
        '**/public/assets/audio/**',
        '**/public/assets/data/home_layout.json',
        '**/public/assets/data/free_battle_maps.json',
        '**/scripts/story-backups/**',
      ],
    },
  },
});
