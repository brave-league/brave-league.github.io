// 리그 CPU 트레이너의 빈 리그 로스터를 시작 리그 6마리로 자동 채우기 (2026-10-22, 사용자 지시).
// 개발자 모드 '리그 설정'의 [빈 리그 자동 채우기]가 부른다 (src/ui/leagueEditor.ts). 채운 뒤 [저장]해야 파일에 들어간다.
// 규칙 (사용자 결정, 리그 규칙은 자료/ui/리그json/build_league.py 를 옮겼다):
//  - 레벨: 리그 기준(20/30/40/50/65, LEAGUE_BASE_LEVEL) 차이만큼 옮기고, 그 리그 최대(같은 값)를 넘으면 최대로. 팀 안 레벨 차는 그대로.
//  - 진화: 레벨이 그 종의 최소 레벨(진화 요구 레벨, 도구·통신·친밀도는 약속값 25·30·15, pokemon_exp.json evoReq)보다 낮으면
//    진화 전으로 내리고, 진화할 레벨이 됐으면 진화시킨다. 갈래가 여럿이면 그 트레이너 팀과 타입이 겹치는 쪽, 같으면 도감 번호가 앞선 쪽.
//    폼(리전폼 등 key ≠ 도감번호)은 진화를 바꾸지 않는다.
//  - 특성: 종이 바뀌면 같은 칸(1·2·숨겨진)의 특성, 없으면 첫 특성.
//  - 기술: 내려갈 때는 원래 기술 중 그 종이 배울 수 있고 그 리그 위력 상한(60·80·100·120·없음) 안이며 금지 기술이 아닌 것을 남긴다.
//    올라갈 때는 원래 기술 중 변화기 하나만 남기고 그 리그 기준으로 다시 고른다(약한 기술이 그대로 남지 않게, 사용자 결정).
//    빈 자리는 자기 타입 위주로 강한 기술·변화기로 채운다 (build_league.py pick_moves).
//  - 시작 리그(원래 자료) 로스터도: 레벨이 진화 레벨보다 낮은 포켓몬만 진화 전으로 내리고, 못 배우는 기술만 바꾼다 (사용자 결정).
//    나머지는 그대로 (진화시키지 않는다).
//  - 개체값·노력치: 리그 기준 (주니어 8·0 / 슈퍼 15·40+40 / 하이퍼 24·128+124 / 마스터·브레이브 31·252+252+4).
//  - 도구: 주니어·슈퍼는 없음. 하이퍼부터 원래 도구를 쓰되(메가스톤은 마스터·브레이브에서 그 종 것일 때만) 팀 안 중복 없이,
//    없거나 못 쓰면 리그 도구 목록에서 고른다.
import type { RosterEntry } from '../assets/roster';
import { DATA } from '../game/data';
import { expProfileOf } from '../game/exp';
import { LEAGUE_BASE_LEVEL, LEAGUE_IDS, type LeagueId, type LeagueMember, type LeagueSettings, type LeagueStats } from './league';

const POW_CAP: Record<LeagueId, number> = { junior: 60, super: 80, hyper: 100, master: 120, brave: 999 };
/** 3:3 실시간 전투에서 못 쓰거나 자동 전투에 맞지 않는 기술 (build_league.py BAN) */
const BAN = new Set(
  `uturn voltswitch flipturn partingshot batonpass teleport shedtail chillyreception roar whirlwind dragontail circlethrow
stealthrock spikes toxicspikes stickyweb healingwish lunardance memento finalgambit explosion selfdestruct mistyexplosion
focuspunch dreameater sleeptalk snore bide counter mirrorcoat metalburst uproar lastresort fling belch synchronoise
hyperbeam gigaimpact blastburn frenzyplant hydrocannon roaroftime rockwrecker prismaticlaser eternabeam meteorassault
protect detect endure spikyshield kingsshield banefulbunker obstruct silktrap burningbulwark substitute transform
destinybond perishsong curse trick switcheroo skillswap wish haze
terablast covet thief electroweb hiddenpower return frustration naturalgift snaptrap trumpcard bestow`.split(/\s+/),
);
const CHEAP_STATUS = ['growl', 'leer', 'tailwhip', 'stringshot', 'harden', 'sandattack', 'supersonic', 'sleeppowder', 'stunspore',
  'poisonpowder', 'thunderwave', 'confuseray', 'screech', 'smokescreen'];
const UTIL = ['swordsdance', 'nastyplot', 'calmmind', 'dragondance', 'bulkup', 'quiverdance', 'shellsmash', 'agility', 'recover', 'roost',
  'softboiled', 'synthesis', 'moonlight', 'morningsun', 'slackoff', 'thunderwave', 'willowisp', 'toxic', 'sleeppowder', 'spore',
  'irondefense', 'amnesia', 'coil', 'curse', 'workup', 'rockpolish', 'autotomize', 'hypnosis', 'leechseed', 'taunt'];
const ITEM_POOL: Partial<Record<LeagueId, string[]>> = {
  hyper: ['leftovers', 'sitrusberry', 'lumberry', 'expertbelt', 'scopelens', 'focussash', 'shellbell'],
  master: ['lifeorb', 'leftovers', 'sitrusberry', 'lumberry', 'expertbelt', 'focussash', 'weaknesspolicy', 'rockyhelmet', 'assaultvest'],
  brave: ['lifeorb', 'leftovers', 'assaultvest', 'sitrusberry', 'lumberry', 'focussash', 'expertbelt', 'weaknesspolicy', 'rockyhelmet', 'shellbell'],
};
const TYPE_ITEM: Record<string, string> = {
  Fire: 'charcoal', Water: 'mysticwater', Grass: 'miracleseed', Electric: 'magnet', Ground: 'softsand', Ice: 'nevermeltice',
  Fighting: 'blackbelt', Normal: 'silkscarf', Psychic: 'twistedspoon', Dragon: 'dragonfang', Rock: 'hardstone', Poison: 'poisonbarb',
  Ghost: 'spelltag', Steel: 'metalcoat', Bug: 'silverpowder', Dark: 'blackglasses', Fairy: 'fairyfeather', Flying: 'sharpbeak',
};

interface Stats {
  hp: number;
  atk: number;
  def: number;
  spa: number;
  spd: number;
  spe: number;
}
const statsOf = (entry: RosterEntry): Stats => {
  const b = entry.base ?? [80, 80, 80, 80, 80, 80];
  return { hp: b[0], atk: b[1], def: b[2], spa: b[3], spd: b[4], spe: b[5] };
};

/** 그 종이 존재할 수 있는 최소 레벨 (진화 사슬의 요구 레벨 중 가장 큰 값) */
export function minLevel(no: string, seen = new Set<string>()): number {
  const profile = expProfileOf({ no });
  if (!profile.prevo || seen.has(no)) return 1;
  seen.add(no);
  return Math.max(minLevel(profile.prevo, seen), profile.evoReq ?? 25);
}

export interface FillReport {
  /** 채운 (트레이너 수, 리그 칸 수, 포켓몬 수) */
  trainers: number;
  rosters: number;
  members: number;
  /** 종이 바뀐 기록 (예: '레드 브레이브→주니어: 리자몽 → 리자드') */
  changes: string[];
}

export function fillEmptyRosters(settings: LeagueSettings, roster: RosterEntry[]): FillReport {
  const baseByNo = new Map<string, RosterEntry>();
  for (const entry of roster) if (entry.key === entry.no && entry.available) baseByNo.set(entry.no, entry);
  const byKey = new Map(roster.map((entry) => [entry.key, entry]));
  // 진화 전 → 진화 후 목록
  const children = new Map<string, string[]>();
  for (const no of baseByNo.keys()) {
    const prevo = expProfileOf({ no }).prevo;
    if (!prevo) continue;
    const list = children.get(prevo) ?? [];
    list.push(no);
    children.set(prevo, list);
  }
  const report: FillReport = { trainers: 0, rosters: 0, members: 0, changes: [] };

  for (const trainer of settings.trainers) {
    const from = trainer.startLeague;
    // 시작 리그 로스터: 진화 레벨에 못 미치는 포켓몬만 진화 전으로 (나머지·개체값·노력치·도구는 그대로)
    trainer.rosters[from] = trainer.rosters[from].map((member) => {
      const entry = byKey.get(member.species);
      if (!entry || entry.key !== entry.no || member.level >= minLevel(entry.no)) return member;
      const lower = devolve(entry, member.level, baseByNo);
      if (lower.key === entry.key) return member;
      report.changes.push(`${trainer.name} ${from}(원래): ${entry.ko} → ${lower.ko} (Lv.${member.level})`);
      const megaOk = !member.item || DATA.items[member.item]?.kind !== 'megaStone' || DATA.items[member.item]?.mega?.split('-')[0] === lower.no;
      return {
        ...member,
        species: lower.key,
        ability: sameSlotAbility(member.ability, entry, lower),
        moves: pickMoves(lower, member.moves, from, statsOf(lower)),
        item: megaOk ? member.item : null,
      };
    });
    const source = trainer.rosters[from];
    if (source.length === 0) continue;
    const teamTypes = new Set(source.flatMap((m) => byKey.get(m.species)?.types ?? []));
    let filledAny = false;
    for (const league of LEAGUE_IDS) {
      if (league === from || trainer.rosters[league].length > 0) continue;
      const shift = LEAGUE_BASE_LEVEL[league] - LEAGUE_BASE_LEVEL[from];
      const max = LEAGUE_BASE_LEVEL[league];
      const used = new Set<string>();
      trainer.rosters[league] = source.map((src) => {
        const level = Math.max(1, Math.min(max, src.level + shift));
        const srcEntry = byKey.get(src.species);
        const entry = srcEntry ? adjustSpecies(srcEntry, level, baseByNo, children, teamTypes) : undefined;
        if (srcEntry && entry && entry.key !== srcEntry.key) {
          report.changes.push(`${trainer.name} ${from}→${league}: ${srcEntry.ko} → ${entry.ko} (Lv.${level})`);
        }
        const up = LEAGUE_IDS.indexOf(league) > LEAGUE_IDS.indexOf(from);
        return makeMember(src, entry ?? srcEntry, srcEntry, level, league, used, up);
      });
      report.rosters += 1;
      report.members += source.length;
      filledAny = true;
    }
    if (filledAny) report.trainers += 1;
  }
  return report;
}

/** 레벨에 맞춰 진화 전으로 내리거나 진화시킨다 (폼은 그대로) */
function adjustSpecies(
  entry: RosterEntry,
  level: number,
  baseByNo: Map<string, RosterEntry>,
  children: Map<string, string[]>,
  teamTypes: Set<string>,
): RosterEntry {
  if (entry.key !== entry.no) return entry;
  let no = devolve(entry, level, baseByNo).no;
  // 위로: 진화할 레벨이 됐으면 진화 (갈래는 팀 타입이 겹치는 쪽)
  for (let guard = 0; guard < 4; guard++) {
    const next = (children.get(no) ?? []).filter((child) => baseByNo.has(child) && minLevel(child) <= level);
    if (next.length === 0) break;
    const score = (child: string) => (baseByNo.get(child)!.types ?? []).filter((type) => teamTypes.has(type)).length;
    next.sort((a, b) => score(b) - score(a) || a.localeCompare(b));
    no = next[0];
  }
  return baseByNo.get(no) ?? entry;
}

/** 이 레벨에 있을 수 없는 진화체면 진화 전으로 (있을 수 있을 때까지) */
export function devolve(entry: RosterEntry, level: number, baseByNo: Map<string, RosterEntry>): RosterEntry {
  let no = entry.no;
  for (let guard = 0; guard < 4 && level < minLevel(no); guard++) {
    const prevo = expProfileOf({ no }).prevo;
    if (!prevo || !baseByNo.has(prevo)) break;
    no = prevo;
  }
  return baseByNo.get(no) ?? entry;
}

/** 종이 바뀌면 같은 칸(1·2·숨겨진)의 특성, 없으면 첫 특성 */
export function sameSlotAbility(ability: string, from: RosterEntry | undefined, to: RosterEntry): string {
  if (to.abilities.some((a) => a.id === ability)) return ability;
  const slot = from?.abilities.find((a) => a.id === ability)?.slot;
  return to.abilities.find((a) => a.slot === slot)?.id ?? to.abilities[0]?.id ?? '';
}

function makeMember(
  src: LeagueMember,
  entry: RosterEntry | undefined,
  srcEntry: RosterEntry | undefined,
  level: number,
  league: LeagueId,
  used: Set<string>,
  up: boolean,
): LeagueMember {
  if (!entry) return { ...src, level };
  const bs = statsOf(entry);
  const ability = sameSlotAbility(src.ability, srcEntry, entry);
  // 올라갈 때는 원래 기술 중 변화기 하나만 남기고 그 리그 기준으로 다시 고른다
  const keep = up ? src.moves.filter((id) => DATA.moves[id]?.category === 'Status').slice(0, 1) : src.moves;
  const moves = pickMoves(entry, keep, league, bs);
  const { ivs, evs } = spread(league, bs);
  const item = pickItem(src.item, entry, league, used, bs, moves);
  if (item) used.add(item);
  return { species: entry.key, level, nature: src.nature, ability, moves, item, ivs, evs, shiny: src.shiny, gender: src.gender };
}

function pickMoves(entry: RosterEntry, original: string[], league: LeagueId, bs: Stats): string[] {
  const learn = new Set((entry.dataId && DATA.learnsets[entry.dataId]) || []);
  const cap = POW_CAP[league];
  const prefer = bs.atk >= bs.spa ? 'Physical' : 'Special';
  const types = entry.types;
  const ok = (id: string): boolean => {
    const move = DATA.moves[id];
    if (!move || !move.usable || BAN.has(id) || !learn.has(id)) return false;
    return move.category === 'Status' || (move.power || 0) <= cap;
  };
  const chosen: string[] = [];
  for (const id of original) if (!chosen.includes(id) && ok(id)) chosen.push(id);
  const score = (id: string): number => {
    const move = DATA.moves[id];
    const power = move.power || 0;
    if (power <= 0) return 0;
    let s = power * ((move.accuracy || 100) / 100);
    if (types.includes(move.type)) s *= 1.5;
    if (move.category !== prefer) s *= 0.55;
    return s;
  };
  const isAttack = (id: string) => DATA.moves[id].category !== 'Status';
  const attacks = [...learn].filter((id) => ok(id) && isAttack(id) && score(id) > 0 && !chosen.includes(id)).sort((a, b) => score(b) - score(a));
  // 자기 타입 하나씩 먼저, 그다음 다른 타입
  for (const type of types) {
    const pick = attacks.find((id) => DATA.moves[id].type === type && !chosen.includes(id));
    if (pick && chosen.filter(isAttack).length < 3) chosen.push(pick);
  }
  for (const id of attacks) {
    if (chosen.length >= 3) break;
    if (chosen.includes(id)) continue;
    const attackTypes = new Set(chosen.filter(isAttack).map((m) => DATA.moves[m].type));
    if (attackTypes.has(DATA.moves[id].type) && chosen.length < 2) continue;
    chosen.push(id);
  }
  if (chosen.length < 4) {
    const pool = league === 'junior' ? CHEAP_STATUS : league === 'super' ? [...CHEAP_STATUS, ...UTIL] : UTIL;
    const status = pool.filter((id) => ok(id) && !chosen.includes(id));
    if (status.length > 0 && !(league === 'junior' && chosen.length < 3)) chosen.push(status[0]);
  }
  for (const id of attacks) {
    if (chosen.length >= 4) break;
    if (!chosen.includes(id)) chosen.push(id);
  }
  if (chosen.length < 4) {
    for (const id of [...learn].sort()) {
      if (chosen.length >= 4) break;
      if (ok(id) && !chosen.includes(id)) chosen.push(id);
    }
  }
  return chosen.slice(0, 4);
}

function spread(league: LeagueId, bs: Stats): { ivs: LeagueStats; evs: LeagueStats | null } {
  const all = (n: number): LeagueStats => ({ hp: n, atk: n, def: n, spa: n, spd: n, spe: n });
  if (league === 'junior') return { ivs: all(8), evs: null };
  const fast = bs.spe >= 85;
  const off = bs.atk >= bs.spa ? 'atk' : 'spa';
  const iv = { super: 15, hyper: 24, master: 31, brave: 31 }[league];
  const evs = all(0);
  if (league === 'super') {
    evs[off] += 40;
    evs[fast ? 'spe' : 'hp'] += 40;
  } else if (league === 'hyper') {
    evs[off] += 128;
    evs[fast ? 'spe' : 'hp'] += 124;
  } else {
    evs[off] += 252;
    evs[fast ? 'spe' : 'hp'] += 252;
    evs[fast ? 'hp' : 'def'] += 4;
  }
  return { ivs: all(iv), evs };
}

function pickItem(original: string | null, entry: RosterEntry, league: LeagueId, used: Set<string>, bs: Stats, moves: string[]): string | null {
  if (league === 'junior' || league === 'super') return null;
  if (original && DATA.items[original] && !used.has(original)) {
    const info = DATA.items[original];
    if (info.kind !== 'megaStone') return original;
    // 메가스톤은 마스터·브레이브에서, 그 종의 것일 때만
    if ((league === 'master' || league === 'brave') && typeof info.mega === 'string' && info.mega.split('-')[0] === entry.no) return original;
  }
  const candidates: string[] = [];
  const allAttack = moves.every((id) => DATA.moves[id]?.category !== 'Status');
  if ((league === 'master' || league === 'brave') && allAttack) {
    candidates.push(bs.spe >= 100 ? 'choicescarf' : bs.atk >= bs.spa ? 'choiceband' : 'choicespecs');
  }
  if (league === 'hyper' && TYPE_ITEM[entry.types[0]]) candidates.push(TYPE_ITEM[entry.types[0]]);
  candidates.push(...(ITEM_POOL[league] ?? []));
  return candidates.find((id) => DATA.items[id] && !used.has(id)) ?? null;
}
