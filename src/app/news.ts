// 주간 뉴스 (2026-10-22, 자료/계획/뉴스변동사항 계획.txt).
// - 매주 월요일(계절 1·8일)에 리그·날씨·경제 뉴스 3건. 계절 1일에는 챔피언 뉴스를 더해 4건.
// - 우선순위: 챔피언 > 리그 > 날씨 > 경제.
// - 최신 뉴스가 앞, 최대 10건. 운영 > 뉴스에서 주차별로 다시 본다.
// - 챔피언은 겨울/여름 브레이브 리그가 끝날 때마다 1위로 갱신하고, 첫 챔피언은 레드.
import type { CareerSaveV1, NewsEconomy, NewsItem, NewsState, TeamRecord } from '../shared/types';
import type { LeagueMember, LeagueSettings } from './league';
import { LEAGUE_KO, LEAGUE_ROUNDS, rosterFor } from './league';
import { STANDINGS_PLAYER_KEY, playerLeague } from './standings';
import { joinsLeague } from './leagueEntry';
import { seasonNameOf, weekOf, weekdayOf, yearOf } from './gameTime';
import { withUpdatedAt } from './career';
import { DATA } from '../game/data';
import type { RosterEntry } from '../assets/roster';
import { ensureWeeklyWeather } from './weather';
import { ensureWeeklyEconomy } from './economy';
import { jobById } from './partTime';

export const NEWS_MAX = 10;
export const FIRST_CHAMPION = '레드';

export interface NewsGroup {
  key: string;
  season: number;
  week: number;
  items: NewsItem[];
}

export function newsState(career: CareerSaveV1): NewsState {
  return career.news ?? { items: [], lastWeekKey: '', lastSeenKey: '', champion: FIRST_CHAMPION };
}

export function currentChampion(career: CareerSaveV1): string {
  return newsState(career).champion || FIRST_CHAMPION;
}

/** 브레이브 리그 순위에서 1위를 뽑는다. 아직 경기가 없으면 null (첫 챔피언 레드 유지). */
export function championFromBrave(career: CareerSaveV1, settings: LeagueSettings): string | null {
  const records = career.league.standingsByLeague?.brave;
  if (!records) return null;
  const entries = Object.entries(records).filter(([, record]) => record.played > 0);
  if (entries.length === 0) return null;
  entries.sort(([aId, a], [bId, b]) => compareRanked(aId, a, bId, b));
  const [id] = entries[0];
  if (id === STANDINGS_PLAYER_KEY) return career.player.name;
  const trainer = settings.trainers.find((entry) => entry.id === id);
  return trainer?.name || id;
}

/** 리그 경기가 끝난 뒤 챔피언을 갱신한다 (여름·겨울 경기일마다 호출). */
export function updateChampion(career: CareerSaveV1, settings: LeagueSettings): CareerSaveV1 {
  const champion = championFromBrave(career, settings);
  if (!champion) return career;
  const state = newsState(career);
  if (state.champion === champion) return career;
  return { ...career, news: { ...state, champion } };
}

/**
 * 이번 주 뉴스를 만든다. 날씨·경제는 이번 주 것이 없으면 항상 만들고,
 * 뉴스는 월요일(1·8일)에만, 그 주에 아직 안 만들었을 때만 만든다.
 */
export function ensureWeeklyNews(
  career: CareerSaveV1,
  settings: LeagueSettings,
  byKey: Map<string, RosterEntry>,
  rng: () => number = Math.random,
): CareerSaveV1 {
  let next = ensureWeeklyWeather(career, rng);
  next = ensureWeeklyEconomy(next, rng);
  const season = next.player.season;
  const day = Math.max(0, Math.floor(next.player.day) || 0);
  const week = weekOf(day);
  const key = `${season}:${week}`;
  const state = newsState(next);
  // 날씨·경제만 새로 만들어졌어도 저장은 한다.
  if (state.lastWeekKey === key) return next;
  if (weekdayOf(day) !== '월') return next;

  const fresh: NewsItem[] = [];
  if (day === 1) fresh.push(championItem(next, settings, byKey));
  fresh.push(leagueItem(next, settings, byKey, rng));
  fresh.push(weatherItem(next));
  fresh.push(economyItem(next));

  const items = [...fresh, ...state.items].slice(0, NEWS_MAX);
  return withUpdatedAt({
    ...next,
    news: { ...state, items, lastWeekKey: key },
  });
}

/** 팝업에서 닫았을 때. 이번 주 뉴스를 다시 자동으로 띄우지 않는다. */
export function markNewsSeen(career: CareerSaveV1): CareerSaveV1 {
  const state = newsState(career);
  if (!state.lastWeekKey || state.lastSeenKey === state.lastWeekKey) return career;
  return withUpdatedAt({
    ...career,
    news: { ...state, lastSeenKey: state.lastWeekKey },
  });
}

/** 아직 안 본 이번 주 뉴스. 없으면 빈 배열. */
export function unseenNews(career: CareerSaveV1): NewsItem[] {
  const state = newsState(career);
  if (!state.lastWeekKey || state.lastSeenKey === state.lastWeekKey) return [];
  return state.items.filter((item) => `${item.season}:${item.week}` === state.lastWeekKey);
}

/** 주차별 묶음 (최신 주가 앞). */
export function newsGroups(career: CareerSaveV1): NewsGroup[] {
  const groups: NewsGroup[] = [];
  const index = new Map<string, NewsGroup>();
  for (const item of newsState(career).items) {
    const key = `${item.season}:${item.week}`;
    let group = index.get(key);
    if (!group) {
      group = { key, season: item.season, week: item.week, items: [] };
      index.set(key, group);
      groups.push(group);
    }
    group.items.push(item);
  }
  groups.sort((a, b) => b.season - a.season || b.week - a.week);
  return groups;
}

export function newsGroupLabel(group: NewsGroup): string {
  return `${yearOf(group.season)}년 ${group.week}주차 뉴스`;
}

/** 개발자 모드에서 직접 넣은 뉴스. 최신 앞, 10건 유지. */
export function addManualNews(career: CareerSaveV1, item: NewsItem): CareerSaveV1 {
  const state = newsState(career);
  return withUpdatedAt({
    ...career,
    news: { ...state, items: [item, ...state.items].slice(0, NEWS_MAX) },
  });
}

// ---- 뉴스 만들기 ----

function championItem(career: CareerSaveV1, settings: LeagueSettings, byKey: Map<string, RosterEntry>): NewsItem {
  const champion = currentChampion(career);
  const trainer = settings.trainers.find((entry) => entry.name === champion) ?? null;
  const isPlayer = champion === career.player.name;
  const mon = isPlayer ? playerSpotlight(career, byKey) : null;
  return {
    id: newsId(career, 'champion'),
    kind: 'champion',
    season: career.player.season,
    day: career.player.day,
    week: weekOf(career.player.day),
    title: `트레이너 ${champion}, 챔피언 등극!`,
    lines: [
      `${seasonNameOf(career.player.season)} 시즌이 시작되면서 ${champion} 트레이너가 챔피언 자리에 올랐습니다.`,
      isPlayer ? `${career.player.name}가 직접 브레이브 리그의 왕좌에 올랐습니다!` : '브레이브 리그의 왕좌를 두고 새로운 도전이 시작됩니다.',
    ],
    image: 'ui/news/champion.png',
    fallbackImage: trainer?.image ?? mon?.image ?? null,
    portrait: !trainer?.image && Boolean(mon?.image),
    trainerId: trainer?.id ?? null,
  };
}

function leagueItem(
  career: CareerSaveV1,
  settings: LeagueSettings,
  byKey: Map<string, RosterEntry>,
  rng: () => number,
): NewsItem {
  const league = playerLeague(career);
  const leagueKo = LEAGUE_KO[league];
  const season = seasonNameOf(career.player.season);
  const mon = playerSpotlight(career, byKey);
  // 봄·가을은 정규 리그가 없다. 지난 시즌 순위를 새 소식처럼 쓰지 않고 친선전 안내를 낸다.
  if (season === '봄' || season === '가을') {
    return {
      id: newsId(career, 'league'),
      kind: 'league',
      season: career.player.season,
      day: career.player.day,
      week: weekOf(career.player.day),
      title: `${career.player.name}, ${leagueKo} 승리 노린다!`,
      lines: [
        `${season} ${leagueKo}는 정규 리그 대신 친선전으로 열립니다.`,
        '토요일 낮·황혼에 농장의 경기 버튼으로 3v3 친선전을 치를 수 있습니다.',
        `${career.player.name} 선수, ${leagueKo} 승리를 노리고 있습니다.`,
      ],
      image: playerPortraitPath(career),
      fallbackImage: null,
      portrait: true,
      species: null,
    };
  }
  // 이번 정규시즌 리그에 나가지 않기로 했으면(출전 등록에서 '안 나감') 참가 소식·플레이어 응원 줄을 쓰지 않는다 (2026-10-30 제보)
  const joined = joinsLeague(career, career.player.season);
  const records = career.league.standingsByLeague?.[league] ?? career.league.standings ?? {};
  const ranked = Object.entries(records)
    .filter(([, record]) => record.played > 0)
    .sort(([aId, a], [bId, b]) => compareRanked(aId, a, bId, b));

  if (ranked.length === 0 && !joined) {
    return {
      id: newsId(career, 'league'),
      kind: 'league',
      season: career.player.season,
      day: career.player.day,
      week: weekOf(career.player.day),
      title: `${leagueKo} 개막!`,
      lines: [
        `${leagueKo}의 ${LEAGUE_ROUNDS}라운드 일정이 시작됩니다. 경기일마다 CPU 경기가 자동으로 진행됩니다.`,
        `${career.player.name} 선수는 이번 시즌 리그에 나가지 않습니다.`,
      ],
      image: 'ui/news/league.png',
      fallbackImage: null,
      portrait: false,
      species: null,
    };
  }
  if (ranked.length === 0) {
    return {
      id: newsId(career, 'league'),
      kind: 'league',
      season: career.player.season,
      day: career.player.day,
      week: weekOf(career.player.day),
      title: `${career.player.name}, ${leagueKo} 참가!`,
      lines: [
        `${career.player.name} 선수가 ${leagueKo}에 참가했습니다.`,
        `${leagueKo}의 ${LEAGUE_ROUNDS}라운드 일정이 시작됩니다. 경기일마다 CPU 경기가 자동으로 진행됩니다.`,
        mon ? `${career.player.name}의 ${mon.name}, 첫 승리를 노립니다.` : `${career.player.name}의 첫 승리를 기대해 주세요.`,
      ],
      image: playerPortraitPath(career),
      fallbackImage: null,
      portrait: true,
      species: null,
    };
  }

  const [leaderId, record] = ranked[0];
  const trainer = settings.trainers.find((entry) => entry.id === leaderId) ?? null;
  const leaderName = leaderId === STANDINGS_PLAYER_KEY ? career.player.name : trainer?.name || leaderId;
  const trainerRoster = trainer ? rosterFor(trainer, league).members : [];
  const trainerMon = pickRosterMon(trainerRoster, byKey);
  const playerMon = playerSpotlight(career, byKey);
  const spotlight = leaderId === STANDINGS_PLAYER_KEY ? playerMon : trainerMon ?? playerMon;
  const titleRoll = rng();
  let title: string;
  if (titleRoll < 0.34) title = `${leagueKo} 선두, ${leaderName}!`;
  else if (titleRoll < 0.67) title = `${leaderName}, ${leagueKo} 정상 질주!`;
  else title = `${leaderName}의 ${spotlight?.name ?? '포켓몬'}, 압도적인 플레이!`;

  const playerRecord = records[STANDINGS_PLAYER_KEY];
  const playerRank = Object.keys(records)
    .filter((id) => (records[id]?.played ?? 0) > 0)
    .sort((a, b) => compareRanked(a, records[a], b, records[b]))
    .indexOf(STANDINGS_PLAYER_KEY) + 1;
  const playerLine = !joined
    ? `${career.player.name} 선수는 이번 시즌 리그에 나가지 않고 있습니다.`
    : playerRecord && playerRecord.played > 0 && leaderId !== STANDINGS_PLAYER_KEY
      ? `${career.player.name}는 ${playerRank}위(${recordText(playerRecord)})로 뒤를 쫓고 있습니다.`
      : playerMon
        ? `${career.player.name}의 ${playerMon.name}, 다음 경기에서 반격을 노립니다.`
        : `${career.player.name}의 다음 경기를 기대해 주세요.`;

  return {
    id: newsId(career, 'league'),
    kind: 'league',
    season: career.player.season,
    day: career.player.day,
    week: weekOf(career.player.day),
    title,
    lines: [
      `${leaderName} 트레이너가 ${recordText(record)}로 ${leagueKo} 1위에 올랐습니다.`,
      `최근 5경기 ${formText(record)}.`,
      playerLine,
    ],
    image: 'ui/news/league.png',
    fallbackImage: trainer?.image ?? spotlight?.image ?? null,
    // 트레이너 그림이 없어 포켓몬 초상화를 쓸 때만 정사각형으로 보여 준다.
    portrait: !trainer?.image && Boolean(spotlight?.image),
    trainerId: trainer?.id ?? null,
    species: spotlight?.species ?? null,
  };
}

function weatherItem(career: CareerSaveV1): NewsItem {
  const weather = career.weather;
  const name = weather?.name ?? '맑음';
  const up = weather?.typesUp ?? [];
  const down = weather?.typesDown ?? [];
  return {
    id: newsId(career, 'weather'),
    kind: 'weather',
    season: career.player.season,
    day: career.player.day,
    week: weekOf(career.player.day),
    title: `이번 주는 ${name}입니다!`,
    lines: [
      `${name} 날씨가 이번 주를 덮칩니다.`,
      `${typeText(up)} 타입의 훈련 노력치가 2배가 됩니다.`,
      `${typeText(down)} 타입의 훈련 성공률이 15% 감소합니다.`,
    ],
    image: weather?.image ?? null,
    typesUp: up,
    typesDown: down,
  };
}

function economyItem(career: CareerSaveV1): NewsItem {
  const economy = career.economy;
  const up = economy?.up ?? [];
  const down = economy?.down ?? [];
  const upNames = up.map((move) => jobById(move.jobId)?.name ?? move.jobId);
  const downNames = down.map((move) => jobById(move.jobId)?.name ?? move.jobId);
  const lines: string[] = [];
  if (up[0]) lines.push(`${up[0].cause} ${upNames[0]} 시급이 1.5배 올랐습니다.`);
  if (down[0]) lines.push(`${down[0].cause} ${downNames[0]} 시급이 1.5배 떨어졌습니다.`);
  if (up[1]) lines.push(`${up[1].cause} ${upNames[1]} 시급도 1.5배 올랐습니다.`);
  if (down[1]) lines.push(`${down[1].cause} ${downNames[1]} 시급도 1.5배 떨어졌습니다.`);
  lines.push('나머지 아르바이트도 이번 주 시급이 조정되었습니다.');
  const newsEconomy: NewsEconomy = {
    multipliers: economy?.multipliers ?? {},
    up,
    down,
  };
  return {
    id: newsId(career, 'economy'),
    kind: 'economy',
    season: career.player.season,
    day: career.player.day,
    week: weekOf(career.player.day),
    title: '경제 소식입니다',
    lines,
    image: 'ui/news/economy.png',
    fallbackImage: null,
    economy: newsEconomy,
  };
}

// ---- 작은 도우미 ----

interface Spotlight {
  name: string;
  image: string;
  species: string;
}

/** 뉴스에 쓰는 플레이어 캐릭터 초상화. 옛 세이브는 남주로 둔다. */
function playerPortraitPath(career: CareerSaveV1): string {
  return `ui/character/${career.player.portrait ?? 'male'}-portrait.png`;
}

function playerSpotlight(
  career: CareerSaveV1,
  byKey: Map<string, RosterEntry>,
): Spotlight | null {
  for (const id of career.party) {
    const mon = career.owned.find((entry) => entry.id === id);
    if (!mon) continue;
    const entry = byKey.get(mon.speciesKey);
    if (!entry) continue;
    return { name: mon.nickname || entry.ko, image: portraitPath(entry), species: entry.key };
  }
  return null;
}

function pickRosterMon(
  members: LeagueMember[],
  byKey: Map<string, RosterEntry>,
): Spotlight | null {
  for (const member of members) {
    const entry = byKey.get(member.species);
    if (entry) return { name: entry.ko, image: portraitPath(entry), species: entry.key };
  }
  return null;
}

function portraitPath(entry: RosterEntry): string {
  return `portrait/${entry.portrait ? entry.key : entry.no}.png`;
}

function typeText(types: string[]): string {
  return types.map((type) => DATA.types[type]?.ko ?? type).join('·');
}

function recordText(record: TeamRecord): string {
  return `${record.wins}승 ${record.draws}무 ${record.losses}패(승점 ${record.points})`;
}

function formText(record: TeamRecord): string {
  const form = record.form ?? [];
  if (form.length === 0) return '기록 없음';
  return form.map((result) => (result === 'W' ? '승' : result === 'D' ? '무' : '패')).join(' ');
}

function compareRecord(a: TeamRecord, b: TeamRecord): number {
  if (b.points !== a.points) return b.points - a.points;
  if (b.wins !== a.wins) return b.wins - a.wins;
  if (b.draws !== a.draws) return b.draws - a.draws;
  if (a.losses !== b.losses) return a.losses - b.losses;
  return 0;
}

/** 순위표(standings.ts compareTeams)와 같게 완전 동률이면 플레이어가 위 */
function compareRanked(aId: string, a: TeamRecord, bId: string, b: TeamRecord): number {
  const byRecord = compareRecord(a, b);
  if (byRecord !== 0) return byRecord;
  return (bId === STANDINGS_PLAYER_KEY ? 1 : 0) - (aId === STANDINGS_PLAYER_KEY ? 1 : 0);
}

function newsId(career: CareerSaveV1, kind: string): string {
  return `${career.saveId}-${career.player.season}-${career.player.day}-${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** 테스트/개발 패널에서 쓰는 빈 뉴스 한 건. */
export function emptyNewsItem(career: CareerSaveV1, kind: NewsItem['kind'] = 'league'): NewsItem {
  return {
    id: newsId(career, kind),
    kind,
    season: career.player.season,
    day: career.player.day,
    week: weekOf(career.player.day),
    title: '',
    lines: [],
    image: null,
    trainerId: null,
    species: null,
  };
}

