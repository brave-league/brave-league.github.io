// 배울 수 있는 기술 가운데 (1) 아예 쓸 수 없는 기술과 (2) 부가효과를 해석하지 못한 기술을
// `parseMove` 결과로 뽑아 Markdown·JSON 으로 적는다. (Node 24 의 타입 제거 기능으로 .ts 를 직접 불러온다)
// 사용법: node scripts/move-gaps.mjs
//   → 검증기록/미구현-기술.md (사람이 읽는 목록), 검증기록/tmp/move-gaps.json (기계용)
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
const usability = (m) => (m.usable ? (m.partial ? 'partial' : 'ok') : 'unusable');

const rows = [];
for (const category of ['Physical', 'Special', 'Status']) {
  const list = parsed.filter((move) => move.category === category);
  rows.push({
    category,
    total: list.length,
    ok: list.filter((m) => usability(m) === 'ok').length,
    partial: list.filter((m) => usability(m) === 'partial').length,
    unusable: list.filter((m) => usability(m) === 'unusable').length,
  });
}
rows.push({
  category: '전체',
  total: parsed.length,
  ok: parsed.filter((m) => usability(m) === 'ok').length,
  partial: parsed.filter((m) => usability(m) === 'partial').length,
  unusable: parsed.filter((m) => usability(m) === 'unusable').length,
});

const byKo = (a, b) => a.ko.localeCompare(b.ko, 'ko');
const unusable = parsed.filter((m) => !m.usable).sort(byKo);
const partial = parsed.filter((m) => m.partial).sort(byKo);

// 쓸 수 없는 이유: 선택 불가로 만든 문구(BLOCKING)와 나머지(효과를 해석하지 못한 변화기)를 나눈다.
const UNUSABLE_GROUPS = [
  ['A1. 잠든 상태에서만 쓸 수 있다', (c) => /^(sleeping target only|user must be asleep)$/i.test(c)],
  ['A2. 조건이 맞아야만 성공한다 (fails if/unless)', (c) => /^fails (if|unless) /i.test(c)],
  ['A3. 앞의 기술을 먼저 써야 한다 (cannot be selected until)', (c) => /^cannot be selected until /i.test(c)],
  ['A4. 공격을 맞은 뒤에만 쓸 수 있다', (c) => /^user must take physical damage before moving$/i.test(c)],
];
const groupOf = (clause) => UNUSABLE_GROUPS.find(([, test]) => test(clause))?.[0] ?? 'A5. 효과를 해석하지 못했다';

const unusableGroups = new Map();
for (const move of unusable) {
  const clauses = move.unparsed;
  // 여러 줄이 걸린 기술은 '쓸 수 없게 만든' 첫 줄로 한 번만 분류하고, 나머지 줄은 함께 적는다.
  const blocking = clauses.find((clause) => groupOf(clause) !== 'A5. 효과를 해석하지 못했다');
  let key = 'A5. 효과를 해석하지 못했다';
  if (blocking) key = groupOf(blocking);
  // 원작에도 쓸모가 없는 기술(튀어오르기·축하)은 효과가 없는 것이 원작과 같다.
  else if (clauses.length === 0 && /^(no competitive use\.?)?$/i.test(move.desc.trim())) key = 'A6. 원작에도 효과가 없어서 뺐다';
  const entry = unusableGroups.get(key) ?? [];
  entry.push({ move, clause: clauses.length > 0 ? clauses.join(' / ') : move.desc || '(원작 설명 없음)' });
  unusableGroups.set(key, entry);
}

const partialGroups = new Map();
for (const move of partial) {
  for (const clause of move.unparsed) {
    const entry = partialGroups.get(clause) ?? [];
    entry.push(move);
    partialGroups.set(clause, entry);
  }
}

const clean = (text) => text.replace(/\s+/g, ' ').trim();
const lines = [];
lines.push('# 미구현 기술 목록');
lines.push('');
lines.push('생성: `node scripts/move-gaps.mjs` (2026-10-18, Node 24 · `parseMove` 결과 기준)');
lines.push('');
lines.push(`- 대상: 배울 수 있는 기술 ${parsed.length}개 (\`public/assets/data/learnsets.json\` 의 기술 전부)`);
lines.push('- **쓸 수 없음** = 선택 화면에서 흐리게 표시되고 배틀에서 고를 수 없다.');
lines.push('- **부가효과 일부 미구현** = 쓸 수는 있지만 설명 문구 가운데 효과를 해석하지 못한 줄이 남아 있다');
lines.push("  (선택 화면에 '부가효과 일부 미구현' 딱지가 붙는다).");
lines.push('- 아래 괄호 안 문구는 원작 영문 설명에서 해석하지 못한 그 줄이다.');
lines.push('');
lines.push('| 분류 | 전체 | 쓸 수 있음 | 부가효과 일부 미구현 | 쓸 수 없음 |');
lines.push('|---|---|---|---|---|');
for (const row of rows) {
  lines.push(`| ${row.category} | ${row.total} | ${row.ok} | ${row.partial} | ${row.unusable} |`);
}
lines.push('');
lines.push(`## 1. 쓸 수 없는 기술 (${unusable.length}개)`);
lines.push('');
for (const [group, entries] of [...unusableGroups].sort((a, b) => a[0].localeCompare(b[0], 'ko'))) {
  lines.push(`### ${group} — ${entries.length}개`);
  lines.push('');
  for (const { move, clause } of entries.sort((a, b) => byKo(a.move, b.move))) {
    lines.push(`- ${move.ko}(\`${move.id}\`, ${move.category}) — ${clean(clause)}`);
  }
  lines.push('');
}
lines.push(`## 2. 부가효과 일부 미구현 (${partial.length}개)`);
lines.push('');
lines.push('같은 효과를 빠뜨린 기술끼리 묶었다. (괄호 안 숫자는 그 효과가 빠진 기술 수)');
lines.push('');
for (const [clause, list] of [...partialGroups].sort((a, b) => b[1].length - a[1].length)) {
  const names = list.sort(byKo).map((move) => move.ko).join('·');
  lines.push(`- **${clean(clause)}** (${list.length}) — ${names}`);
}
lines.push('');
fs.writeFileSync(path.join(ROOT, '검증기록/미구현-기술.md'), lines.join('\n'), 'utf8');
fs.writeFileSync(
  path.join(ROOT, '검증기록/tmp/move-gaps.json'),
  JSON.stringify(
    {
      rows,
      unusable: unusable.map((m) => ({ id: m.id, ko: m.ko, category: m.category, desc: m.desc, unparsed: m.unparsed })),
      partial: partial.map((m) => ({ id: m.id, ko: m.ko, category: m.category, desc: m.desc, unparsed: m.unparsed })),
    },
    null,
    2,
  ),
  'utf8',
);
console.log(rows.map((r) => `${r.category}: total=${r.total} ok=${r.ok} partial=${r.partial} unusable=${r.unusable}`).join('\n'));
console.log(`unusable=${unusable.length} partial=${partial.length} unusable-groups=${unusableGroups.size} partial-groups=${partialGroups.size}`);
