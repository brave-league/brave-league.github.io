// 온라인 리그 가상 플레이어 CPU 30명 (2026-10-30 사용자: 혼자일 때 자기 복제를 만나지 않게 미리 넣어 둔다).
// 매칭 순서는 실제 플레이어 → 플레이어 CPU(예전에 등록한 사람의 로스터, 이름·프로필은 무작위) → 여기 CPU 다 (src/app/onlineLeague.ts pickOpponent).
// - 팀: 리그 설정(public/assets/data/leagues.json)의 마스터·브레이브 로스터(노력치·개체값·도구가 갖춰진 6마리)에서 뽑는다.
// - 지금 시즌 규정(public/assets/data/online_league.json 의 마지막 시즌)에 맞춘다: 금지 종류·같은 포켓몬·같은 도구·금지 도구. 메가스톤은 팀에 하나만.
// - 점수는 820~1400 (20점 간격, 고정). 매칭은 내 점수와 가까운 순이다.
// - 프로필은 팀의 한 마리 표정 초상화(data/portrait_emotions.json).
// 결과: public/assets/data/online_cpu.json. 같은 씨앗이라 다시 돌려도 같다.
// 사용법: node scripts/online-cpu.cjs   (규정이 바뀌었을 때 다시 돌린다)
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'public/assets/data');
const read = (file) => JSON.parse(fs.readFileSync(path.join(DATA, file), 'utf8'));

const leagues = read('leagues.json');
const online = read('online_league.json');
const special = read('special_species.json');
const emotions = read('portrait_emotions.json');
const mega = read('mega.json');
const roster = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/roster.json'), 'utf8'));

const rules = online.seasons[online.seasons.length - 1].rules;
const dexNo = new Map(roster.map((entry) => [entry.key, Number(entry.no)]));
const banned = new Set();
if (rules.banLegendary) special.legendary.forEach((n) => banned.add(n));
if (rules.banMythical) special.mythical.forEach((n) => banned.add(n));
if (rules.banUltraBeast) special.ultraBeast.forEach((n) => banned.add(n));
if (rules.banParadox) special.paradox.forEach((n) => banned.add(n));
const megaStones = new Set(Object.keys(mega));

const NAMES = [
  '새벽의트레이너', '피카츄덕후', '꼬부기사랑', '라이츄는귀여워', '한강트레이너', '도감완성러',
  '전설은금지', '이브이수집가', '불꽃의민수', '물의지혜', '풀숲산책', '번개돌이',
  '고오스트헌터', '드래곤조련사', '야간배틀러', '강철멘탈', '얼음공주', '모래바람',
  '하늘을나는돌', '조용한승부사', '초보탈출중', '랭커지망생', '배틀은즐겁게', '퇴근후한판',
  '주말트레이너', '몬스터볼장인', '진화의돌', '노력치계산중', '개체값31', '마지막한마리',
];

// 씨앗 있는 난수 (mulberry32)
let seed = 20261030;
function random() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (list) => list[Math.floor(random() * list.length)];
function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function allowed(member) {
  const no = dexNo.get(member.species);
  if (!Number.isFinite(no) || banned.has(no)) return false;
  if (member.item && rules.bannedItems.includes(member.item)) return false;
  return Array.isArray(member.moves) && member.moves.length > 0;
}

// 마스터·브레이브 로스터에서 같은 포켓몬·같은 기술 세트는 하나만
const pool = [];
const seen = new Set();
for (const trainer of leagues.trainers) {
  for (const tier of ['master', 'brave']) {
    for (const member of trainer.rosters[tier] ?? []) {
      const sig = `${member.species}|${[...member.moves].sort().join(',')}|${member.item}`;
      if (seen.has(sig) || !allowed(member)) continue;
      seen.add(sig);
      pool.push(member);
    }
  }
}

const used = new Map(); // 여러 팀에 너무 자주 나오지 않게
function buildTeam() {
  const team = [];
  const species = new Set();
  const items = new Set();
  let hasMega = false;
  const order = shuffle(pool).sort((a, b) => (used.get(a) ?? 0) - (used.get(b) ?? 0));
  for (const member of order) {
    if (team.length >= 6) break;
    const no = dexNo.get(member.species);
    if (rules.speciesClause && species.has(no)) continue;
    if (rules.itemClause && member.item && items.has(member.item)) continue;
    const isMega = member.item && megaStones.has(member.item);
    if (isMega && hasMega) continue;
    team.push(member);
    species.add(no);
    if (member.item) items.add(member.item);
    if (isMega) hasMega = true;
  }
  for (const member of team) used.set(member, (used.get(member) ?? 0) + 1);
  return team.map((m) => ({
    species: m.species,
    level: 50,
    nature: m.nature,
    ability: m.ability,
    moves: [...m.moves].slice(0, 4),
    item: m.item ?? null,
    ivs: m.ivs ?? null,
    evs: m.evs ?? null,
    shiny: random() < 0.05,
    gender: m.gender ?? null,
  }));
}

const cpus = NAMES.map((name, index) => {
  const team = buildTeam();
  const faces = team.filter((m) => emotions[m.species]);
  const face = faces.length ? pick(faces).species : '0025';
  return {
    id: `v${String(index + 1).padStart(2, '0')}`,
    name,
    avatarKey: face,
    avatarEmotion: pick(emotions[face] ?? ['Normal']),
    rating: 820 + index * 20,
    team,
  };
});
// 이름 순서와 점수가 엮이지 않게 점수를 섞는다
const ratings = shuffle(cpus.map((c) => c.rating));
cpus.forEach((cpu, i) => (cpu.rating = ratings[i]));

const out = { note: 'scripts/online-cpu.cjs 가 만든다 (손으로 고치지 말 것)', season: online.seasons[online.seasons.length - 1].from, cpus };
fs.writeFileSync(path.join(DATA, 'online_cpu.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`online_cpu.json: ${cpus.length}명, 풀 ${pool.length}마리`);
for (const cpu of cpus) console.log(cpu.id, cpu.name, cpu.rating, cpu.avatarKey, cpu.team.map((m) => `${m.species}@${m.item}`).join(' '));
