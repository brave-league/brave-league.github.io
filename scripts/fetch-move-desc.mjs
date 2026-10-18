// 자료/data/챔피언스_기술목록.txt 에 설명이 없는 기술의 공식 한글 설명을 PokeAPI 에서 받아
// scripts/move-desc-ko.json 의 pokeapi 항목에 저장한다. (기술의 한글 이름을 가져온 것과 같은 출처)
// 인터넷이 필요하다. 이미 받아 둔 기술은 다시 조회하지 않으므로, 다시 실행하면 빠진 것만 받는다.
// 사용법: node scripts/fetch-move-desc.mjs   (npm run fetch-desc)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.resolve(ROOT, '..', '자료', 'data');
const OUT_FILE = path.join(ROOT, 'scripts', 'move-desc-ko.json');
const API = 'https://pokeapi.co/api/v2';
/** 요청 사이의 간격 (ms). 무료 공개 서버라 몰아서 부르지 않는다. */
const DELAY_MS = 120;

/** 우리 데이터와 PokeAPI 의 표기가 다른 기술: 우리 ID → PokeAPI 쪽 ID */
const API_ID_ALIASES = { visegrip: 'vicegrip' };

const toId = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status} ${url}`);
  return response.json();
}

const moves = JSON.parse(fs.readFileSync(path.join(SRC, 'moves.json'), 'utf8'));

// 챔피언스 목록에 이미 설명이 있는 기술 ("한글명 (영문명) | ...")
const covered = new Set();
for (const line of fs.readFileSync(path.join(SRC, '챔피언스_기술목록.txt'), 'utf8').split(/\r?\n/)) {
  const match = line.match(/^.* \(([^|]*)\) \| /);
  if (match) covered.add(toId(match[1]));
}

const saved = fs.existsSync(OUT_FILE)
  ? JSON.parse(fs.readFileSync(OUT_FILE, 'utf8'))
  : { _comment: [], pokeapi: {}, translated: {} };
saved._comment = [
  '챔피언스_기술목록.txt 에 없는 기술의 한글 설명. scripts/copy-assets.mjs 가 읽어서 기술 데이터에 붙인다.',
  'pokeapi: PokeAPI 에서 받은 게임 속 공식 한글 설명 (npm run fetch-desc 로 채운다).',
  'translated: PokeAPI 에 한글 설명이 없어서 영문 효과 요약을 직접 옮긴 것 (공식 문구가 아니다).',
];
saved.pokeapi ??= {};
saved.translated ??= {};

const wanted = Object.keys(moves).filter(
  (id) => !covered.has(id) && !saved.pokeapi[id] && !saved.translated[id],
);
console.log(`받아올 기술 ${wanted.length}개 (챔피언스 목록에 있는 기술 ${covered.size}개는 제외)`);

if (wanted.length > 0) {
  // 기술 주소 목록을 한 번 받아 ID 로 맞춘다 (이름 표기가 조금씩 달라서 직접 만들지 않는다).
  const index = await getJson(`${API}/move?limit=2000`);
  const urlById = new Map(index.results.map((entry) => [toId(entry.name), entry.url]));

  const notFound = [];
  const noKorean = [];
  let done = 0;
  for (const id of wanted) {
    const url = urlById.get(API_ID_ALIASES[id] ?? id);
    if (!url) {
      notFound.push(id);
      continue;
    }
    const data = await getJson(url);
    // 한글 설명 중 가장 최근 버전의 것 (version-group 주소 끝의 번호가 클수록 최신)
    const korean = data.flavor_text_entries
      .filter((entry) => entry.language.name === 'ko')
      .map((entry) => ({
        text: entry.flavor_text.replace(/\s+/g, ' ').trim(),
        version: Number(entry.version_group.url.match(/\/(\d+)\/?$/)?.[1] ?? 0),
      }))
      .sort((a, b) => b.version - a.version)[0];
    if (korean?.text) saved.pokeapi[id] = korean.text;
    else noKorean.push(id);

    // 중간에 끊겨도 받은 것은 남도록 조금씩 저장한다.
    if (++done % 25 === 0) {
      fs.writeFileSync(OUT_FILE, `${JSON.stringify(saved, null, 2)}\n`);
      console.log(`  ${done}/${wanted.length}`);
    }
    await sleep(DELAY_MS);
  }
  fs.writeFileSync(OUT_FILE, `${JSON.stringify(saved, null, 2)}\n`);

  const label = (id) => `${id}(${moves[id].ko})`;
  if (notFound.length > 0) console.log(`PokeAPI 에서 못 찾음 ${notFound.length}개: ${notFound.map(label).join(', ')}`);
  if (noKorean.length > 0) console.log(`한글 설명 없음 ${noKorean.length}개: ${noKorean.map(label).join(', ')}`);
}

const missing = Object.keys(moves).filter(
  (id) => !covered.has(id) && !saved.pokeapi[id] && !saved.translated[id],
);
console.log(
  `저장: 공식 ${Object.keys(saved.pokeapi).length}개, 번역 ${Object.keys(saved.translated).length}개, 아직 없음 ${missing.length}개`,
);
if (missing.length > 0) console.log(`아직 없음: ${missing.join(', ')}`);
