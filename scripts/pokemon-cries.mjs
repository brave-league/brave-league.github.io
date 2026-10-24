// PokemonCries 폴더의 wav 를 public/assets/audio/cries 로 복사하고,
// roster.json 의 dataId 에 맞는 파일을 자동 매칭해 cries.json 을 만든다 (2026-10-24).
// 실행: npm run cries
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = path.resolve(root, '..', '자료', 'sound', 'PokemonCries');
const outDir = path.join(root, 'public', 'assets', 'audio', 'cries');
const rosterPath = path.join(root, 'public', 'assets', 'roster.json');
const manifestPath = path.join(root, 'public', 'assets', 'audio', 'cries.json');

if (!fs.existsSync(sourceDir)) {
  console.error('PokemonCries 폴더가 없습니다:', sourceDir);
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });
const files = [];
for (const name of fs.readdirSync(sourceDir)) {
  if (!/\.wav$/i.test(name)) continue;
  fs.copyFileSync(path.join(sourceDir, name), path.join(outDir, name));
  files.push(name);
}
const norm = (value) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
const byNorm = new Map();
for (const file of files) byNorm.set(norm(file.replace(/\.wav$/i, '')), file);
const roster = JSON.parse(fs.readFileSync(rosterPath, 'utf8'));
const ids = [...new Set(roster.map((entry) => entry.dataId))];
const map = {};
for (const id of ids) {
  const target = norm(id);
  let file = byNorm.get(target);
  // 지역폼·메가 등 이름이 붙은 모습은 가장 긴 기본 종 이름의 울음소리를 쓴다.
  if (!file) {
    let best = '';
    for (const [normalized, candidate] of byNorm) {
      if (normalized.length >= 3 && target.startsWith(normalized) && normalized.length > best.length) {
        best = normalized;
        file = candidate;
      }
    }
  }
  if (file) map[id] = file;
}
fs.writeFileSync(manifestPath, JSON.stringify({ version: 1, files: map }, null, 2), 'utf8');
console.log(`PokemonCries: ${files.length}개 복사 · ${Object.keys(map).length}/${ids.length}종 매칭`);
