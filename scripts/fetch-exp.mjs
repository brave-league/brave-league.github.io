// 포켓몬별 경험치표·야생 출현 레벨을 PokeAPI 자료에서 받아 scripts/pokemon-exp.json 에 적는다.
// - experience.csv: 성장률별 레벨 1~100 총 경험치
// - pokemon.csv: 기본 모습의 획득 경험치(base_experience)
// - pokemon_species.csv: 진화 전·성장률·전설/환상 여부·포획률(capture_rate → catchRate)
// - pokemon_evolution.csv: 레벨업 진화의 최소 레벨, 레벨업 진화 대상(evo: 성별·능력치 조건 포함)
// - final: 그 종에서 진화하는 종이 하나도 없으면 true (진화 방법 무관, pokemon_species.csv 의 진화 전 기준)
// - prevo·evoReq: 진화 전 도감번호와, 그 종으로 진화하는 데 필요한 레벨 (2026-10-22, 리그 로스터 자동 채우기 scripts/fill-league-rosters.mjs).
//   레벨업은 그 레벨, 친밀도 15, 도구 사용·지니고 레벨업·기술 배우고 레벨업 등 25, 통신 30 (자료/ui/리그json/build_league.py 의 약속값과 같다).
// 사용법: node scripts/fetch-exp.mjs   (npm run fetch-exp, 인터넷 필요)
//
// 결과는 src/game/exp.ts 가 읽고, copy-assets.mjs 가 public/assets/data/pokemon_exp.json 으로 굽는다.
// 야생은 기본 모습만 쓰고, 전설·환상·울트라비스트(와 그 진화 전)는 scripts/excluded-dex.mjs 로 뺀다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXCLUDED_FROM_WILD } from './excluded-dex.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_FILE = path.join(ROOT, 'scripts', 'pokemon-exp.json');
const CSV = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv';
/** 게임의 LEVEL_MAX(50)보다 넉넉히 100까지 굽는다. */
const MAX_LEVEL = 100;

async function table(name) {
  const response = await fetch(`${CSV}/${name}`);
  if (!response.ok) throw new Error(`HTTP ${response.status} ${name}`);
  const lines = (await response.text()).split(/\r?\n/).filter((line) => line.trim());
  const header = lines[0].split(',');
  return lines.slice(1).map((line) => {
    const cells = line.split(',');
    return Object.fromEntries(header.map((key, i) => [key, cells[i]]));
  });
}

const [pokemon, species, evolution, experience] = await Promise.all([
  table('pokemon.csv'),
  table('pokemon_species.csv'),
  table('pokemon_evolution.csv'),
  table('experience.csv'),
]);

// 1) 성장률별 총 경험치표: growth[rate][level]
const growth = {};
for (const row of experience) {
  const rate = Number(row.growth_rate_id);
  const level = Number(row.level);
  const value = Number(row.experience);
  if (!rate || !level || level > MAX_LEVEL || !Number.isFinite(value)) continue;
  if (!growth[rate]) growth[rate] = Array(MAX_LEVEL + 1).fill(0);
  growth[rate][level] = value;
}
// 표에 빠진 레벨은 앞 레벨 값으로 채운다 (원작 표는 1~100 이 모두 있다).
for (const growthTable of Object.values(growth)) {
  for (let level = 1; level <= MAX_LEVEL; level++) {
    if (!growthTable[level]) growthTable[level] = growthTable[level - 1] ?? 0;
  }
}

// 2) 종(도감번호)별 성장률·전설/환상
const speciesById = new Map();
for (const row of species) {
  const id = Number(row.id);
  if (!id) continue;
  speciesById.set(id, {
    identifier: row.identifier,
    evolvesFrom: Number(row.evolves_from_species_id) || null,
    growth: Number(row.growth_rate_id) || 2,
    legendary: row.is_legendary === '1',
    mythical: row.is_mythical === '1',
    baby: row.is_baby === '1',
    // 원작 포획률 0~255 (사파리 포획의 기본 포획률 = capture_rate ÷ 255 × 0.5, src/app/safariCatch.ts)
    catchRate: Number(row.capture_rate) || 45,
  });
}

// 3) 기본 모습의 획득 경험치 (없으면 다른 모습, 그래도 없으면 50)
const baseExpById = new Map();
for (const row of pokemon) {
  const speciesId = Number(row.species_id);
  const value = Number(row.base_experience);
  if (!speciesId || !Number.isFinite(value) || value <= 0) continue;
  const previous = baseExpById.get(speciesId);
  if (!previous || row.is_default === '1') baseExpById.set(speciesId, value);
}

// 4) 레벨업 진화의 최소 레벨 (버전별 기록이 여럿이면 가장 이른 레벨)
const evolutionMin = new Map();
for (const row of evolution) {
  const evolved = Number(row.evolved_species_id);
  const level = Number(row.minimum_level);
  if (!evolved || !Number.isFinite(level) || level <= 0) continue;
  const previous = evolutionMin.get(evolved);
  if (previous === undefined || level < previous) evolutionMin.set(evolved, level);
}

// 4-1) 레벨업 진화 대상: 진화 전 → [[대상 도감번호, 레벨, 성별(0 무관·1 암컷·2 수컷), 공격-방어 조건(null·1·0·-1)]]
//   성별 조건은 도롱충이·세꿀버리·야도뇽, 능력치 조건은 배루키(공격>방어 시라소몬, < 홍수몬, = 카포에라)에 쓴다.
//   날씨·시간대·뒤집기 같은 나머지 조건은 이 게임에 없으므로 레벨만 본다.
const evoTargets = new Map();
for (const row of evolution) {
  const evolved = Number(row.evolved_species_id);
  const level = Number(row.minimum_level);
  if (!evolved || !Number.isFinite(level) || level <= 0) continue;
  const from = speciesById.get(evolved)?.evolvesFrom;
  if (!from) continue;
  const gender = Number(row.gender_id) || 0;
  const stats = row.relative_physical_stats === '' || row.relative_physical_stats === undefined ? null : Number(row.relative_physical_stats);
  const list = evoTargets.get(from) ?? [];
  const same = list.find((item) => item[0] === evolved && item[2] === gender && item[3] === stats);
  if (same) same[1] = Math.min(same[1], level);
  else list.push([evolved, level, gender, stats]);
  evoTargets.set(from, list);
}

// 4-1-1) 진화 요구 레벨 (진화한 종 → 가장 이른 값). 레벨이 없는 진화는 약속값으로 친다.
const evoReqById = new Map();
for (const row of evolution) {
  const evolved = Number(row.evolved_species_id);
  if (!evolved) continue;
  const trigger = Number(row.evolution_trigger_id);
  const level = Number(row.minimum_level);
  let req;
  if (trigger === 1) req = level > 0 ? level : Number(row.minimum_happiness) > 0 ? 15 : 25;
  else if (trigger === 2) req = 30;
  else req = 25;
  // 레벨이 적힌 레벨업 진화가 하나라도 있으면 그 레벨을 쓴다 (야도란: 가라르 도구 진화 25 보다 레벨 37)
  const byLevel = trigger === 1 && level > 0;
  const previous = evoReqById.get(evolved);
  if (
    previous === undefined ||
    (byLevel && !previous.byLevel) ||
    (byLevel === previous.byLevel && req < previous.req)
  ) {
    evoReqById.set(evolved, { req, byLevel });
  }
}

// 4-2) 아이템(사용)·통신으로 진화하는 종: 그 종으로 진화하는 기록 중 하나라도 evolution_trigger_id 가 2(통신)·3(아이템 사용)이면 참.
//   그 종에서 다시 진화한 종도 이어받는다. 프리배틀 야생에서 뺀다 (레벨대에 비해 너무 강함, 사용자 결정 2026-10-20).
const tradeOrItemDirect = new Set();
for (const row of evolution) {
  const trigger = Number(row.evolution_trigger_id);
  if (trigger === 2 || trigger === 3) tradeOrItemDirect.add(Number(row.evolved_species_id));
}
const tradeOrItemCache = new Map();
function tradeOrItemEvo(id, seen = new Set()) {
  if (tradeOrItemCache.has(id)) return tradeOrItemCache.get(id);
  if (seen.has(id)) return false;
  seen.add(id);
  const pre = speciesById.get(id)?.evolvesFrom;
  const value = tradeOrItemDirect.has(id) || (pre ? tradeOrItemEvo(pre, seen) : false);
  tradeOrItemCache.set(id, value);
  return value;
}

// 4-3) 사파리에서 빼는 종 (safariBan, 2026-10-27 사용자 결정): 도구(사용·지니고 레벨업)·친밀도로 진화한 종과 그 다음 진화.
//   단, 진화 전이 아기 포켓몬이면 빼지 않는다 (피추→피카츄, 삐→삐삐, 루리리→마릴 …). 같은 종으로 가는 평범한 레벨업 진화가 있으면 빼지 않는다.
const safariBanDirect = new Set();
const plainLevelUp = new Set();
for (const row of evolution) {
  const evolved = Number(row.evolved_species_id);
  if (!evolved) continue;
  const trigger = Number(row.evolution_trigger_id);
  const held = Number(row.held_item_id) > 0;
  const happy = Number(row.minimum_happiness) > 0 || Number(row.minimum_affection) > 0;
  if (trigger === 1 && Number(row.minimum_level) > 0 && !held && !happy) plainLevelUp.add(evolved);
  const pre = speciesById.get(evolved)?.evolvesFrom;
  if (pre && speciesById.get(pre)?.baby) continue;
  if (trigger === 3 || (trigger === 1 && (held || happy))) safariBanDirect.add(evolved);
}
const safariBanCache = new Map();
function safariBan(id, seen = new Set()) {
  if (safariBanCache.has(id)) return safariBanCache.get(id);
  if (seen.has(id)) return false;
  seen.add(id);
  const pre = speciesById.get(id)?.evolvesFrom;
  const value = (safariBanDirect.has(id) && !plainLevelUp.has(id)) || (pre ? safariBan(pre, seen) : false);
  safariBanCache.set(id, value);
  return value;
}

// 진화 전이 있는 종은 레벨업 진화가 아니어도 야생 최소 레벨을 10 이상으로 둔다
// (예: 레벨 5 강챙이 같은 '존재불가' 개체를 막는다).
const minLevelCache = new Map();
function minWildLevel(id, seen = new Set()) {
  if (minLevelCache.has(id)) return minLevelCache.get(id);
  if (seen.has(id)) return 10;
  seen.add(id);
  const levelEvo = evolutionMin.get(id);
  if (levelEvo !== undefined) {
    minLevelCache.set(id, levelEvo);
    return levelEvo;
  }
  const data = speciesById.get(id);
  const pre = data?.evolvesFrom;
  if (pre) {
    const value = Math.max(minWildLevel(pre, seen), 10);
    minLevelCache.set(id, value);
    return value;
  }
  minLevelCache.set(id, 0);
  return 0;
}

// 5) 종별 항목
const outSpecies = {};
const missingBase = [];
const missingGrowth = [];
for (const [id, data] of speciesById) {
  const no = String(id).padStart(4, '0');
  const baseExp = baseExpById.get(id);
  if (!baseExp) missingBase.push(no);
  if (!growth[data.growth]) missingGrowth.push(no);
  const evolvesTo = [];
  let children = 0;
  for (const [childId, child] of speciesById) {
    if (child.evolvesFrom !== id) continue;
    children++;
    const level = evolutionMin.get(childId);
    if (level !== undefined) evolvesTo.push(level);
  }
  outSpecies[no] = {
    baseExp: baseExp ?? 50,
    growth: growth[data.growth] ? data.growth : 2,
    minLevel: minWildLevel(id),
    nextLevel: evolvesTo.length > 0 ? Math.min(...evolvesTo) : null,
    catchRate: data.catchRate,
    tradeOrItemEvo: tradeOrItemEvo(id),
    // 더 진화하지 않는 종(어떤 방법으로든 진화 대상이 없음) — 지하 투기장은 이 종만 (2026-10-21)
    final: children === 0,
    ...(data.evolvesFrom ? { prevo: String(data.evolvesFrom).padStart(4, '0'), evoReq: evoReqById.get(id)?.req ?? 25 } : {}),
    evo: (evoTargets.get(id) ?? []).map(([to, level, gender, stats]) => [String(to).padStart(4, '0'), level, gender, stats]),
    // 전설·환상·울트라비스트와 그 진화 전은 야생에 나오지 않는다.
    wild: !EXCLUDED_FROM_WILD.has(id) && !data.legendary && !data.mythical,
    // 사파리: 도구·친밀도 진화(아기 진화 제외)는 안 나온다 (4-3)
    safariBan: safariBan(id),
    // 전설·환상·울트라비스트·패러독스(와 그 진화 전): 브레이브 등급부터 사파리에 낮은 확률로 나온다 (2026-10-27)
    special: EXCLUDED_FROM_WILD.has(id) || data.legendary || data.mythical,
  };
}

const out = { growth, species: outSpecies };
fs.writeFileSync(OUT_FILE, JSON.stringify(out));
console.log(`경험치표를 ${path.relative(ROOT, OUT_FILE)} 에 적었습니다`);
console.log(`  성장률 ${Object.keys(growth).length}종 · 종족 ${Object.keys(outSpecies).length}종`);
if (missingBase.length > 0) console.log(`  획득 경험치 없음(50으로 채움) ${missingBase.length}종: ${missingBase.slice(0, 20).join(' ')}`);
if (missingGrowth.length > 0) console.log(`  성장률 없음(2로 채움) ${missingGrowth.length}종: ${missingGrowth.slice(0, 20).join(' ')}`);
console.log('  예) 0001', outSpecies['0001'], '· 0006', outSpecies['0006'], '· 0025', outSpecies['0025']);
