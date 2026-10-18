// 새로 구현한 기술이 parseMove 에서 어떻게 해석되는지 확인하는 임시 스크립트.
// 실행: node 검증기록/tmp/check-new-moves.mjs
import fs from 'node:fs';
import { parseMove } from '../../src/game/moveParser.ts';

const moves = JSON.parse(fs.readFileSync('public/assets/data/moves.json', 'utf8'));
const ids = [
  'superfang', 'naturesmadness', 'ruination', 'endeavor', 'finalgambit', 'psywave',
  'reversal', 'flail', 'electroball', 'gyroball', 'crushgrip', 'wringout', 'hardpress',
  'counter', 'mirrorcoat', 'metalburst', 'comeuppance',
  'refresh', 'takeheart', 'psychup', 'topsyturvy', 'painsplit', 'clearsmog',
];
for (const id of ids) {
  const m = parseMove(id, moves[id]);
  console.log(
    [
      id,
      m.ko,
      `usable=${m.usable}`,
      `partial=${m.partial}`,
      `damage=${m.damageKind}`,
      `power=${m.powerKind}`,
      `counter=${m.counter ? `${m.counter.kind}x${m.counter.multiplier}` : '-'}`,
      `cure=${Array.isArray(m.cureStatus) ? m.cureStatus.join(',') : m.cureStatus}`,
      `copy=${m.copyStages}`,
      `invert=${m.invertStages}`,
      `clear=${m.clearStages}`,
      `pain=${m.painSplit}`,
      `stages=${m.stages.map((s) => `${s.target}:${s.stat}${s.amount}`).join(',') || '-'}`,
      `self=${m.selfTarget}`,
      `unparsed=${m.unparsed.join(' / ') || '-'}`,
    ].join(' | '),
  );
}
