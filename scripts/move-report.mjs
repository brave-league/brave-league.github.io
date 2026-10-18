// 기술 효과 해석 결과를 요약해서 보여 준다. (Node 24 의 타입 제거 기능으로 .ts 를 직접 불러온다)
// 사용법: node scripts/move-report.mjs [--unparsed] [--unusable]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseMove } from '../src/game/moveParser.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/data', file), 'utf8'));
const moves = read('moves.json');
const learnsets = read('learnsets.json');

const learnable = new Set(Object.values(learnsets).flat());
const parsed = [...learnable].filter((id) => moves[id]).map((id) => parseMove(id, moves[id]));

const count = (list, test) => list.filter(test).length;
for (const category of ['Physical', 'Special', 'Status']) {
  const list = parsed.filter((move) => move.category === category);
  console.log(
    `${category}: ${list.length}개 / 선택 가능 ${count(list, (m) => m.usable)} ` +
      `(그중 일부 미구현 ${count(list, (m) => m.partial)}) / 선택 불가 ${count(list, (m) => !m.usable)}`,
  );
}
console.log(`전체: ${parsed.length}개 / 선택 가능 ${count(parsed, (m) => m.usable)}`);

if (process.argv.includes('--unparsed')) {
  const clauses = new Map();
  for (const move of parsed.filter((m) => m.usable)) {
    for (const clause of move.unparsed) {
      clauses.set(clause, [...(clauses.get(clause) ?? []), move.id]);
    }
  }
  console.log(`\n해석 못 한 문구 (선택 가능한 기술, ${clauses.size}종):`);
  for (const [clause, ids] of [...clauses].sort((a, b) => b[1].length - a[1].length)) {
    console.log(`  [${ids.length}] ${clause}  <- ${ids.slice(0, 3).join(', ')}`);
  }
}
if (process.argv.includes('--unusable')) {
  console.log('\n선택 불가 기술:');
  for (const move of parsed.filter((m) => !m.usable)) {
    console.log(`  ${move.id} (${move.ko}, ${move.category}): ${move.desc}`);
  }
}
