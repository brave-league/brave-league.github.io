// 포켓몬별 레벨업 기술표를 PokeAPI 자료에서 받아 scripts/levelup-moves.json 에 적는다.
// 자료/data/learnsets.json 은 '배울 수 있는 기술' 목록뿐이라 레벨 정보가 없다. 첫 파트너(Lv.5)가
// 그 레벨까지 배우는 기술을 정할 때 쓴다 (src/app/career.ts). 인터넷이 필요하다.
// 사용법: node scripts/fetch-levelup.mjs   (npm run fetch-levelup)
//
// - 포켓몬마다 레벨업 기록이 있는 버전 그룹 하나만 쓴다 (세대마다 배우는 레벨이 달라서). 스칼렛·바이올렛을 먼저,
//   없으면 새 세대부터 (VERSION_GROUP_ORDER). 번호가 크다고 최신이 아니다 (28·29 는 1세대 일본판).
// - PokeAPI 이름(rattata-alola, thunder-shock)을 소문자·영숫자만 남겨(toId) 이 게임의 dataId·기술 ID 에 맞춘다.
// - 결과: { dataId: [[레벨, 기술ID], ...] } (레벨 → 같은 레벨 안에서는 PokeAPI 의 순서)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_FILE = path.join(ROOT, 'scripts', 'levelup-moves.json');
const CSV = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv';
/**
 * 쓸 버전 그룹의 우선순위 (version_groups.csv 의 id). 25 스칼렛·바이올렛 → 20 소드·실드 → 23 BDSP → 30 레전즈 Z-A →
 * 24 레전즈 아르세우스 → 18~1 (7~1세대, 새 것부터) → 19 레츠고 → 28·29 1세대 일본판. DLC 그룹(21·22·26·27)은 기록이 일부라 뺀다.
 */
const VERSION_GROUP_ORDER = [25, 20, 23, 30, 24, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 19, 28, 29];
/** pokemon_move_methods.csv 의 1 = level-up */
const LEVEL_UP = 1;

const toId = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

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

const [pokemon, species, moves, pokemonMoves] = await Promise.all([
  table('pokemon.csv'),
  table('pokemon_species.csv'),
  table('moves.csv'),
  table('pokemon_moves.csv'),
]);
const speciesName = new Map(species.map((row) => [row.id, toId(row.identifier)]));
const pokemonName = new Map(pokemon.map((row) => [row.id, toId(row.identifier)]));
const moveName = new Map(moves.map((row) => [row.id, toId(row.identifier)]));

/** dataId → 버전 그룹 → [레벨, 기술ID, 순서][] */
const byMon = new Map();
for (const row of pokemonMoves) {
  if (Number(row.pokemon_move_method_id) !== LEVEL_UP) continue;
  const mon = pokemonName.get(row.pokemon_id);
  const move = moveName.get(row.move_id);
  if (!mon || !move) continue;
  const group = Number(row.version_group_id);
  if (!byMon.has(mon)) byMon.set(mon, new Map());
  const groups = byMon.get(mon);
  if (!groups.has(group)) groups.set(group, []);
  groups.get(group).push([Number(row.level) || 0, move, Number(row.order) || 0]);
}

const out = {};
for (const [mon, groups] of [...byMon].sort(([a], [b]) => a.localeCompare(b))) {
  const pick = VERSION_GROUP_ORDER.find((group) => groups.has(group));
  if (pick === undefined) continue;
  const list = groups.get(pick).sort((a, b) => a[0] - b[0] || a[2] - b[2]);
  const seen = new Set();
  out[mon] = list
    .filter(([level, move]) => {
      const key = `${level}:${move}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map(([level, move]) => [level, move]);
}
// 기본 모습의 이름이 종 이름과 다른 포켓몬(basculin-red-striped, frillish-male 등)은 종 이름으로도 적어 둔다.
for (const row of pokemon) {
  if (row.is_default !== '1') continue;
  const name = speciesName.get(row.species_id);
  const mon = pokemonName.get(row.id);
  if (name && mon && !out[name] && out[mon]) out[name] = out[mon];
}
fs.writeFileSync(OUT_FILE, JSON.stringify(out));
console.log(`레벨업 기술표 ${Object.keys(out).length}종을 ${path.relative(ROOT, OUT_FILE)} 에 적었습니다`);
