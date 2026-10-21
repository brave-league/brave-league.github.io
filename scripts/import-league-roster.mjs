// 리그 트레이너 로스터 자료(자료/ui/리그json/league_roster.json) → scripts/league-settings.json (2026-10-21).
// 사용법: node scripts/import-league-roster.mjs  → 그 뒤 npm run assets (게임 public/assets/data/leagues.json 으로 복사)
// 사용자 결정:
//  - 자료는 52명(주니어 8명)인데 게임은 51명(주니어 7명 + 플레이어) → 주니어 8번째 '수영팬티소년'(trainer-8)을 빼고 뒤 번호를 하나씩 당긴다.
//  - 레벨: 자료는 리그 기준 20/35/50/65/80 으로 만들어졌다 → 게임 기준(등급 성장 제한 20/30/40/50/65, LEAGUE_BASE_LEVEL)에 맞춰
//    리그마다 그 차이만큼 옮긴다 (주니어 0, 슈퍼 −5, 하이퍼 −10, 마스터 −15, 브레이브 −15). 포켓몬끼리의 레벨 차는 그대로.
//  - 그 뒤 리그별 최대 레벨(= 등급 성장 제한 20/30/40/50/65)을 넘는 포켓몬만 최대로 내린다 (사용자 지시, 나머지는 그대로).
//    리그 배틀은 시작할 때 Lv.50 을 넘으면 50 으로 맞춰 싸운다(보이는 레벨 50, 2단계 경기 규칙 — src/app/league.ts).
//  - 종은 게임 roster key 로. 게임에 없는 폼(lycanrocdusk 등)은 기본 모습으로, 그 종이 못 가지는 특성은 첫 특성으로 (타이틀 매치와 같은 규칙).
//  - 빈 노력치({})는 비움(=0), 그림은 없음, 트레이너 색은 자료 그대로.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.resolve(ROOT, '..', '자료', 'ui', '리그json', 'league_roster.json');
const OUT = path.join(ROOT, 'scripts', 'league-settings.json');
const LEAGUES = ['junior', 'super', 'hyper', 'master', 'brave'];
const SOURCE_BASE = { junior: 20, super: 35, hyper: 50, master: 65, brave: 80 };
const GAME_BASE = { junior: 20, super: 30, hyper: 40, master: 50, brave: 65 };
const LEAGUE_MAX = { junior: 20, super: 30, hyper: 40, master: 50, brave: 65 };
const DROP = ['trainer-8'];
const FORM_BASE = { lycanrocdusk: 'lycanroc', lycanrocmidnight: 'lycanroc' };

const roster = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'roster.json'), 'utf8'));
const entries = Array.isArray(roster) ? roster : roster.entries ?? roster.roster;
const byDataId = new Map();
for (const entry of entries) if (entry.dataId && !byDataId.has(entry.dataId)) byDataId.set(entry.dataId, entry);

const src = JSON.parse(fs.readFileSync(SRC, 'utf8'));
const notes = [];
const dropped = src.trainers.filter((t) => DROP.includes(t.id));
const kept = src.trainers.filter((t) => !DROP.includes(t.id));

const isEmpty = (stats) => !stats || Object.keys(stats).length === 0;
const trainers = kept.map((t, i) => {
  const rosters = {};
  for (const league of LEAGUES) {
    const shift = GAME_BASE[league] - SOURCE_BASE[league];
    rosters[league] = (t.rosters?.[league] ?? []).map((m) => {
      const dataId = FORM_BASE[m.species] ?? m.species;
      const entry = byDataId.get(dataId);
      if (!entry) throw new Error(`${t.id} ${t.name}: 게임에 없는 종 ${m.species}`);
      if (dataId !== m.species) notes.push(`${t.name} ${m.species} → ${dataId} (기본 모습)`);
      let ability = m.ability;
      if (!entry.abilities.some((a) => a.id === ability)) {
        notes.push(`${t.name} ${entry.ko}: 특성 ${ability} → ${entry.abilities[0].id}`);
        ability = entry.abilities[0].id;
      }
      return {
        species: entry.key,
        level: Math.max(1, Math.min(LEAGUE_MAX[league], m.level + shift)),
        nature: m.nature,
        ability,
        moves: m.moves.slice(0, 4),
        item: m.item ?? null,
        ivs: isEmpty(m.ivs) ? null : m.ivs,
        evs: isEmpty(m.evs) ? null : { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0, ...m.evs },
        shiny: m.shiny === true,
        gender: m.gender ?? null,
      };
    });
  }
  return { id: `trainer-${i + 1}`, name: t.name, image: null, color: t.color, startLeague: t.startLeague, rosters };
});

fs.writeFileSync(OUT, `${JSON.stringify({ trainers }, null, 2)}\n`);
console.log(`트레이너 ${trainers.length}명을 ${path.relative(ROOT, OUT)} 에 적었습니다 (뺀 트레이너: ${dropped.map((t) => `${t.id} ${t.name}`).join(', ')})`);
for (const note of notes) console.log(`  ${note}`);
