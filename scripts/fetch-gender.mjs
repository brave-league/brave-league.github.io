// 포켓몬 종별 성비(알에서 암컷이 나올 확률)를 PokeAPI 자료에서 받아 scripts/gender-rate.json 에 적는다.
// 게임은 이 값으로 개체의 성별을 뽑는다 (src/game/gender.ts). 인터넷이 필요하고, 자료 한 파일만 받는다.
// 사용법: node scripts/fetch-gender.mjs   (npm run fetch-gender)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.resolve(ROOT, '..', '자료', 'data');
const OUT_FILE = path.join(ROOT, 'scripts', 'gender-rate.json');
// PokeAPI 의 원본 표(pokemon_species): 도감번호와 성비가 한 줄씩 들어 있다.
const CSV_URL = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_species.csv';

const pokemon = JSON.parse(fs.readFileSync(path.join(SRC, 'pokemon.json'), 'utf8'));

const response = await fetch(CSV_URL);
if (!response.ok) throw new Error(`HTTP ${response.status} ${CSV_URL}`);
const csv = (await response.text()).split(/\r?\n/).filter((line) => line.trim());
const header = csv[0].split(',');
const idAt = header.indexOf('id');
const rateAt = header.indexOf('gender_rate');
if (idAt < 0 || rateAt < 0) throw new Error(`CSV 형식이 다릅니다: ${header.join(',')}`);

/** 도감번호 -> 성비 (8분의 몇이 암컷인지, -1 = 무성) */
const rateByNo = new Map();
for (const line of csv.slice(1)) {
  const cells = line.split(',');
  rateByNo.set(Number(cells[idAt]), Number(cells[rateAt]));
}

// pokemon.json 의 키(폼까지)마다 적는다. 폼은 원래 종과 성비가 같아서 도감번호로 찾는다.
const rates = {};
const missingNo = [];
const unknownNo = [];
for (const [id, entry] of Object.entries(pokemon)) {
  if (typeof entry.num !== 'number') {
    missingNo.push(id);
    continue;
  }
  const rate = rateByNo.get(entry.num);
  if (rate === undefined) {
    unknownNo.push(`${id}(No.${entry.num})`);
    continue;
  }
  rates[id] = rate;
}

const file = {
  _comment: [
    '포켓몬 종별 성비 — 알에서 암컷이 나올 확률을 8분의 몇으로 본 값 (PokeAPI 의 pokemon_species.csv 에서 받음).',
    '-1 = 무성, 0 = 수컷만, 8 = 암컷만. 1~7 은 그만큼(8분의 n)이 암컷이다.',
    '키는 자료/data/pokemon.json 의 키(폼 포함)이고, scripts/copy-assets.mjs 가 읽어 roster.json 의 genderRate 에 넣는다.',
    'npm run fetch-gender 로 채운다 (인터넷 필요).',
  ],
  rates,
};
fs.writeFileSync(OUT_FILE, JSON.stringify(file, null, 0) + '\n', 'utf8');

const genderless = Object.values(rates).filter((rate) => rate < 0).length;
const maleOnly = Object.values(rates).filter((rate) => rate === 0).length;
const femaleOnly = Object.values(rates).filter((rate) => rate === 8).length;
console.log(
  `성비 ${Object.keys(rates).length}종 (무성 ${genderless}, 수컷만 ${maleOnly}, 암컷만 ${femaleOnly}) → ${path.relative(ROOT, OUT_FILE)}`,
);
if (missingNo.length > 0) console.log(`도감번호가 없어 건너뜀 ${missingNo.length}개: ${missingNo.slice(0, 10).join(', ')}`);
if (unknownNo.length > 0) console.log(`PokeAPI 표에 없음 ${unknownNo.length}개: ${unknownNo.slice(0, 10).join(', ')}`);
