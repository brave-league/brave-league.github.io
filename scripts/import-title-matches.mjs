// 타이틀 매치 자료(자료/ui/타이틀매치/title_matches (1).json) → scripts/title-matches.json (원본, 2026-10-21).
// 사용법: node scripts/import-title-matches.mjs   (한 번만. 그 뒤로는 개발자 모드 '타이틀 매치' 탭에서 고치고 저장한다)
// - 종(species: data id)은 게임 roster key 로 바꾼다. 게임에 없는 폼(rotomheat·lycanrocmidnight·kyuremblack/white·calyrexice)은
//   기본 모습으로 바꾸고, 그 종이 가질 수 없는 특성은 기본 특성(첫 칸)으로 바꾼다 (사용자 결정).
// - 팀원 모양은 리그 로스터(LeagueMember, src/app/league.ts)와 같다. megaForm·megaAbility 는 버린다 (메가는 스톤으로 정해진다).
// - 결과는 copy-assets 가 public/assets/data/title_matches.json 으로 복사한다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.resolve(ROOT, '..', '자료', 'ui', '타이틀매치', 'title_matches (1).json');
const OUT = path.join(ROOT, 'scripts', 'title-matches.json');
const FORM_BASE = {
  rotomheat: 'rotom',
  lycanrocmidnight: 'lycanroc',
  kyuremblack: 'kyurem',
  kyuremwhite: 'kyurem',
  calyrexice: 'calyrex',
};

const roster = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'roster.json'), 'utf8'));
const entries = Array.isArray(roster) ? roster : roster.entries ?? roster.roster;
const byDataId = new Map();
for (const entry of entries) if (entry.dataId && !byDataId.has(entry.dataId)) byDataId.set(entry.dataId, entry);

const raw = JSON.parse(fs.readFileSync(SRC, 'utf8'));
const notes = [];
const matches = raw.map((match) => ({
  id: match.id,
  season: match.season,
  order: match.order,
  name: match.name,
  stars: match.stars,
  kind: match.kind,
  playerCount: match.playerCount,
  enemyCount: match.enemyCount,
  rules: match.rules ?? {},
  desc: match.desc,
  team: match.team.map((mon) => {
    const dataId = FORM_BASE[mon.species] ?? mon.species;
    const entry = byDataId.get(dataId);
    if (!entry) throw new Error(`${match.id}: 게임에 없는 종 ${mon.species}`);
    let ability = mon.ability;
    if (!entry.abilities.some((a) => a.id === ability)) {
      notes.push(`${match.id} ${mon.species}: 특성 ${ability} → ${entry.abilities[0].id}`);
      ability = entry.abilities[0].id;
    }
    if (dataId !== mon.species) notes.push(`${match.id} ${mon.species} → ${dataId} (기본 모습)`);
    return {
      species: entry.key,
      level: mon.level,
      nature: mon.nature,
      ability,
      moves: mon.moves,
      item: mon.item ?? null,
      ivs: mon.ivs,
      evs: mon.evs,
      shiny: false,
      gender: null,
    };
  }),
}));
fs.writeFileSync(OUT, `${JSON.stringify({ matches }, null, 2)}\n`);
console.log(`타이틀 매치 ${matches.length}개를 ${path.relative(ROOT, OUT)} 에 적었습니다`);
for (const note of notes) console.log(`  ${note}`);
