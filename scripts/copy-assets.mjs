// ../자료 의 '포켓몬 목록.txt' 에 있는 포켓몬들의 스프라이트·초상화를 public/assets 로 복사하고
// 선택 화면용 roster.json, 기술·타입 데이터, 기술 이펙트 시트를 만든다.
// 사용법: node scripts/copy-assets.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { LARGE_FROM_320, SMALL_FROM_192, writeComposedFence, writeComposedFloor, writeTrimmedFence } from './fence-trim.mjs';
import { copyBraveUi } from './brave-ui.mjs';
import { EXCLUDED_FROM_WILD } from './excluded-dex.mjs';
import { TROPHY_SOURCES, writeResizedPng } from './trophy-resize.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.resolve(ROOT, '..', '자료');
const OUT = path.join(ROOT, 'public', 'assets');

// 출전하려면 반드시 있어야 하는 애니메이션
const REQUIRED = ['Walk', 'Idle', 'Attack', 'Hurt'];
// 있으면 쓰는 애니메이션 (특수기 발사, 변화기 시전)
const OPTIONAL = ['Shoot', 'Charge'];
// 팩에 없는 모션을 그 팩에 있는 다른 그림에 얹어 쓰는 규칙 (앞에 적은 그림을 먼저 본다).
// 피격은 제자리 그림을, 내지르기는 걸음 그림을 빌려 쓴다 — 게임이 그리는 쪽에서 맞은 방향으로 밀며
// 떠는·내지르는 연출을 얹어 주므로 그림을 새로 만들지 않아도 된다 (src/game/pokemon.ts 의 hurt·attack).
const LENT_MOTIONS = [
  { motion: 'Hurt', donors: ['Idle', 'Walk'] },
  { motion: 'Attack', donors: ['Walk', 'Idle'] },
  // 제자리 그림이 없는 팩(걸음 그림 하나만 있는 팩)은 걸음 그림으로 제자리를 대신한다. 게임이 제자리
  // 흔들기(숨쉬기)를 얹어 주므로 그림을 새로 만들지 않아도 되고, 걸음 그림 한 장으로 모션을 짓는
  // 길(oneSheetAnimData)과 같은 모습이 된다 — 화염레오(0668)가 이 팩이다.
  { motion: 'Idle', donors: ['Walk'] },
];


// data/pokemon.json 의 키는 영문명에서 영문·숫자만 남긴 것이다. 표기가 달라 어긋나는 것만 따로 적는다.
const toId = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
const DATA_ID_ALIASES = {
  'Nidoran♀': 'nidoranf',
  'Nidoran♂': 'nidoranm',
  'Tauros-paldea-combat-breed': 'taurospaldeacombat',
  'Tauros-paldea-blaze-breed': 'taurospaldeablaze',
  'Tauros-paldea-aqua-breed': 'taurospaldeaaqua',
  Flabébé: 'flabebe',
};
// 기절 모션은 앞에서부터 있는 것을 쓴다.
const FAINT_CANDIDATES = ['Faint', 'Sleep', 'Hurt'];

// 걸음 그림 한 장만 넣어 둔 포켓몬(견줄 대상이 없는 새 그림)의 기본값.
// 지속시간은 PMD 걸음 모션에서 가장 흔한 네 프레임 값이고, 그림자 크기는 게임이 쓰지 않는다.
const DEFAULT_WALK_DURATIONS = [8, 10, 8, 10];
const DEFAULT_SHADOW_SIZE = '1';
// 걸음 그림 한 장으로 그림자 시트를 만들 때 발밑 표시를 찍을 자리 (칸 크기에 대한 비율).
// PMD 팩의 그림자 시트를 재어 보면 표시가 가로 가운데·세로 57% 쯤에 있다.
const SHADOW_MARKER_CENTER_Y = 0.57;
const SHADOW_MARKER_RADIUS_X = 0.2;
const SHADOW_MARKER_RADIUS_Y = 0.12;

// 목록의 영문명 접미사 -> tracker.json 의 폼 이름 (긴 접미사가 먼저 와야 한다)
const FORM_SUFFIXES = [
  ['-paldea-combat-breed', 'Paldea'],
  ['-paldea-blaze-breed', 'Paldea_Blaze'],
  ['-paldea-aqua-breed', 'Paldea_Aqua'],
  ['-paldea', 'Paldea'],
  ['-alola', 'Alola'],
  ['-galar', 'Galar'],
  ['-hisui', 'Hisui'],
  // 플라엣테(영원의 꽃): 같은 번호의 다른 꽃 폼이 아니라 tracker 폼 폴더 이름이 Eternal 인 한 모습이다.
  // (원작에서는 영원의 꽃 플라엣테만 메가진화할 수 있어서, 메가진화 전 모습으로 이 폼을 쓴다 — 아래 MEGA_BASE_FORMS)
  ['-eternal', 'Eternal'],
  // 루가루암 한밤중·황혼의 모습 (2026-10-26): tracker 폼 폴더 0745/0001 Midnight · 0745/0002 Dusk
  ['-midnight', 'Midnight'],
  ['-dusk', 'Dusk'],
  // 로토무 가전 모습 (2026-10-28 사용자): 로토무 카탈로그로 바꾸는 목장 폼. 폴더 0479/0001 히트 · 0002 워시 · 0003 프로스트 · 0004 스핀 · 0005 커트
  ['-heat', 'Heat'],
  ['-wash', 'Wash'],
  ['-frost', 'Frost'],
  ['-fan', 'Fan'],
  ['-mow', 'Mow'],
  // 목장에서 도구로 바꾸는 모습 (2026-10-28 사용자, 폼 체인지 3단계): 쉐이미 그라시데아꽃 · 테오키스 운석 · 후파 굴레의항아리 ·
  // 랜드로스·러브로스 비추는거울 · 춤추새 꿀 (하늘하늘스타일은 그림이 없다) · 우라오스 연격은 치고마가 물의 족자로 진화
  ['-sky', 'Sky'],
  ['-attack', 'Attack'],
  ['-defense', 'Defense'],
  ['-speed', 'Speed'],
  ['-unbound', 'Unbound'],
  ['-therian', 'Therian'],
  ['-pom-pom', 'Pom_Pom'],
  ['-pau', 'Pa_U'],
  ['-rapid-strike', 'Rapid_Strike'],
  // 합체 (2026-10-29 사용자): 유대의고삐 버드렉스 + 블리자포스(백마) / 레이스포스(흑마) · 유전자쐐기 큐레무 + 제크로무(블랙) / 레시라무(화이트).
  // 백마·흑마 그림은 tracker 폴더가 비어 있어 사용자가 준 8방향 걸음 그림을 scripts/rider-sprites.cjs 로 0898/0001·0002 에 만들어 둔다.
  ['-ice', 'Ice_Rider'],
  ['-shadow', 'Shadow_Rider'],
  ['-black', 'Black'],
  ['-white', 'White'],
];
// 폼 접미사가 가리키는 tracker 폼 이름. 폼마다 스프라이트 폴더가 따로 있어서 기본 모습 그림으로는 쓰지 않는다.
const FORM_NAMES = FORM_SUFFIXES.map(([, name]) => name);

let copied = 0;
// 모션을 채워 넣은 이로치 팩 / tracker 에 없어 폴더 이름으로 찾은 이로치 폴더 (아래 로그에 적는다)
const filledShinyPacks = [];
const shinyFoundByName = new Set();
// 이로치 그림 자리에 얼굴이 없어 색만 바꾼 자리에서 얼굴을 가져온 이로치 (아래 로그에 적는다)
const shinyPortraitElsewhere = [];
// 모자란 모션을 있는 그림으로 채운 이로치 팩 / 일반 모습 팩 (아래 로그에 적는다)
const shinyLentMotions = [];
const baseLentMotions = [];
// 암컷 그림을 갖춰 둔 포켓몬 (아래 로그에 적는다) / 찾았지만 모션을 갖추지 못한 것
const femaleArt = [];
const femaleArtSkipped = [];

function copy(from, to) {
  if (!fs.existsSync(from)) return false;
  const size = fs.statSync(from).size;
  if (fs.existsSync(to) && fs.statSync(to).size === size) return true;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  copied++;
  return true;
}

// 내용이 다를 때만 복사한다. 크기만 보고 건너뛰면(위 copy) 색만 바꾼 시트를 놓칠 수 있어서,
// 그림만 갈아 끼우는 이로치 팩에 쓴다.
function copyExact(from, to) {
  if (!fs.existsSync(from)) return false;
  const data = fs.readFileSync(from);
  if (fs.existsSync(to) && fs.readFileSync(to).equals(data)) return true;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, data);
  copied++;
  return true;
}

// 내용이 다를 때만 쓴다. AnimData 처럼 내용을 손댄 것을 기록할 때 쓴다 (위 copy·copyExact 는 파일을 그대로 옮긴다).
function writeExact(to, data) {
  if (fs.existsSync(to) && fs.readFileSync(to).equals(data)) return true;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, data);
  copied++;
  return true;
}

/**
 * 팩 하나를 게임이 읽을 자리(public/assets/<root>/<경로>)로 옮긴다: 모션 정보(모자란 모션은 빌려 채운 것)와
 * 그 모션이 쓰는 시트. 기본 모습과 암컷 그림이 같은 길로 나오도록 한 곳에 모아 둔다.
 * @param {string} dir 자료의 팩 폴더
 * @param {string} spritePath 자료/sprite 기준 상대 경로 (게임이 읽을 자리 이름도 같다)
 * @param {string} xml 그 팩의 AnimData (lendMotions 로 모자란 모션을 채운 것)
 * @param {boolean} writeXml 파일을 그대로 옮기지 않고 위 xml 을 적을지 (모션을 채웠으면 참)
 * @param {'sprite'|'sprite-shiny'} [root] 게임이 읽는 자리 (이로치 그림은 sprite-shiny 에 놓는다)
 * @returns {{faintAnim: string|null, extraAnims: string[]}}
 */
function copyPackSheets(dir, spritePath, xml, writeXml, root = 'sprite') {
  const out = path.join(OUT, root, spritePath);
  if (writeXml) writeExact(path.join(out, 'AnimData.xml'), Buffer.from(xml));
  else copy(path.join(dir, 'AnimData.xml'), path.join(out, 'AnimData.xml'));
  const hasSheets = (anim) => hasSheetIn(xml, dir, anim);
  const faintAnim = FAINT_CANDIDATES.find(hasSheets) ?? null;
  const extraAnims = OPTIONAL.filter(hasSheets);
  for (const anim of new Set([...REQUIRED, faintAnim, ...extraAnims])) {
    const sheet = resolveSheet(xml, anim);
    for (const kind of ['Anim', 'Shadow']) {
      copy(path.join(dir, `${sheet}-${kind}.png`), path.join(out, `${sheet}-${kind}.png`));
    }
  }
  return { faintAnim, extraAnims };
}


// CopyOf 로 다른 애니메이션을 가리키면 실제 시트 이름을 돌려준다. 없으면 null.
function resolveSheet(xml, name, depth = 0) {
  if (depth > 8) return null;
  for (const block of xml.match(/<Anim>[\s\S]*?<\/Anim>/g) ?? []) {
    if (!block.includes(`<Name>${name}</Name>`)) continue;
    const copyOf = block.match(/<CopyOf>(.*?)<\/CopyOf>/);
    return copyOf ? resolveSheet(xml, copyOf[1], depth + 1) : name;
  }
  return null;
}

/** 모션이 쓰는 그림(Anim·Shadow 둘 다)이 그 폴더에 있는지 */
function hasSheetIn(xml, dir, name) {
  const sheet = resolveSheet(xml, name);
  return (
    sheet !== null &&
    fs.existsSync(path.join(dir, `${sheet}-Anim.png`)) &&
    fs.existsSync(path.join(dir, `${sheet}-Shadow.png`))
  );
}

/** AnimData 에서 <Name>name</Name> 인 <Anim> 블록을 그대로 돌려준다. 없으면 null. */
function animBlock(xml, name) {
  for (const block of xml.match(/<Anim>[\s\S]*?<\/Anim>/g) ?? []) {
    if (block.includes(`<Name>${name}</Name>`)) return block;
  }
  return null;
}

/** 그 AnimData 가 쓰는 줄바꿈 (자료의 파일은 대개 CRLF) */
const eolOf = (xml) => (xml.includes('\r\n') ? '\r\n' : '\n');

/** 옮겨 넣을 블록을 파일 모양에 맞춰 다시 들여쓴다 (<Anim>·</Anim> 은 네 칸, 안쪽은 여섯 칸). */
function indentBlock(block, eol = '\n') {
  const lines = block.trim().split(/\r?\n/).map((line) => line.trim());
  return lines
    .map((line, i) => (i === 0 || i === lines.length - 1 ? `    ${line}` : `      ${line}`))
    .join(eol);
}

/**
 * 이로치 AnimData 에 모자란 모션을 일반판 AnimData 의 정의 그대로 채워 넣는다.
 * 걸음 그림 한 장으로 다른 모션까지 대신하는 팩(CopyOf)은 그림을 새로 만들지 않고도 같은 대체를
 * 이로치 쪽에 적어 줄 수 있다. 그래서 시트 파일은 한 장도 늘지 않는다.
 * 일반판도 전용 시트를 쓴 모션은 이로치 팩에 그 그림이 없으므로 채우지 않는다 (지금처럼 이로치 없음).
 * 다만 피격(Hurt)·내지르기(Attack)는 게임이 흔들기를 얹어 주므로 있는 그림을 빌려 쓰게 한다 (lendMotions).
 * @returns {{xml: string, added: string[]}} 채운 모션 (예: 'Attack←Walk')
 */
function fillMissingMotions(xml, normalXml) {
  const added = [];
  if (!xml.includes('</Anims>')) return { xml, added };
  const names = [...REQUIRED, ...FAINT_CANDIDATES, ...OPTIONAL];
  // A←B, B←C 처럼 이어져 있어도 풀리도록 더 채울 것이 없을 때까지 훑는다.
  for (let pass = 0; pass < names.length; pass++) {
    let filled = false;
    for (const name of names) {
      if (animBlock(xml, name)) continue;
      const block = animBlock(normalXml, name);
      const copyOf = block?.match(/<CopyOf>(.*?)<\/CopyOf>/)?.[1];
      if (!copyOf || !animBlock(xml, copyOf)) continue;
      // </Anims> 앞 들여쓰기는 그대로 두고 그 위에 끼워 넣는다.
      xml = xml.replace(
        /([ \t]*)<\/Anims>/,
        (_, pad) => `${indentBlock(block, eolOf(xml))}${eolOf(xml)}${pad}</Anims>`,
      );
      added.push(`${name}←${copyOf}`);
      filled = true;
    }
    if (!filled) break;
  }
  return { xml, added };
}

/**
 * 팩에 없는 모션을 그 팩에 있는 다른 그림에 얹어 쓰게 한다. 그림을 새로 만들지 않는다 — 게임은 남의
 * 그림을 빌려 쓰는 모션에 맞은 방향으로 밀며 떠는(피격)·내지르는(공격) 연출을 얹어 주고
 * (src/game/pokemon.ts), 어느 모션을 그리고 있는지는 AnimData 의 CopyOf 로 정한다 (src/assets/animData.ts).
 * 그래서 피격 그림이 없는 팩은 제자리 그림을, 내지르기 그림이 없는 팩은 걸음 그림을 빌려 써서 출전할 수
 * 있다 (데덴네의 이로치 팩, 탱탱겔·창파나이트 같은 일반 모습 팩). 걸음 그림까지 없는 팩은 빌려 쓸 그림이
 * 없어서 이 길로는 출전하지 못한다.
 * @param {string} xml 그 팩의 AnimData (모자란 모션을 다른 정의로 채운 뒤)
 * @param {string} dir 그 팩 폴더 (그림이 있는지 볼 곳)
 * @param {{motion: string, donors: string[]}[]} spec 모션마다 빌려 쓸 그림 후보 (앞에 적은 것부터 본다)
 * @param {string|null} [indexFrom] 모션의 <Index> 를 가져올 다른 팩의 AnimData (이로치는 일반판 것을 쓴다).
 *   게임은 이 값을 읽지 않고 팩마다 맞춰 두는 값이라서, 없으면 빼고 적는다
 * @returns {{xml: string, lent: string[]}} 빌려 쓰게 된 모션 (예: 'Hurt←Idle')
 */
function lendMotions(xml, dir, spec, indexFrom = null) {
  const lent = [];
  if (!xml.includes('</Anims>')) return { xml, lent };
  for (const { motion, donors } of spec) {
    // 그릴 그림이 있으면 그대로 쓰고(손대지 않는다), 빌려 쓸 그림이 없으면 못 빌린다.
    if (hasSheetIn(xml, dir, motion)) continue;
    const donor = donors.find((anim) => hasSheetIn(xml, dir, anim));
    if (!donor) continue;
    // <Index> 는 게임이 읽지 않고 팩마다 맞춰 두는 값이라 다른 팩(일반판)의 정의에서 가져온다.
    const index = animBlock(indexFrom ?? xml, motion)?.match(/<Index>(.*?)<\/Index>/)?.[1];
    const block = [
      '<Anim>',
      `  <Name>${motion}</Name>`,
      index ? `  <Index>${index}</Index>` : null,
      `  <CopyOf>${donor}</CopyOf>`,
      '</Anim>',
    ]
      .filter(Boolean)
      .join('\n');
    const existing = animBlock(xml, motion);
    const eol = eolOf(xml);
    xml = existing
      ? xml.replace(existing, indentBlock(block, eol))
      : xml.replace(/([ \t]*)<\/Anims>/, (_, pad) => `${indentBlock(block, eol)}${eol}${pad}</Anims>`);
    lent.push(`${motion}←${donor}`);
  }
  return { xml, lent };
}

const tracker = JSON.parse(fs.readFileSync(path.join(SRC, 'tracker.json'), 'utf8'));

function readLines(file) {
  return fs
    .readFileSync(path.join(SRC, file), 'utf8')
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .filter((line) => line.trim());
}

// 종족값: 영문명(소문자) -> [hp, atk, def, spa, spd, spe]
const baseStats = new Map();
for (const line of readLines('포켓몬_종족값.txt')) {
  const [, , en, stats] = line.split(' - ').map((part) => part.trim());
  const values = stats.split('/').map((part) => parseInt(part.replace(/\D+/g, ''), 10));
  baseStats.set(en.toLowerCase(), values.slice(0, 6));
}

// 기술·타입 데이터 (자료/data). 생성된 데이터라 읽기만 한다.
const readData = (file) => JSON.parse(fs.readFileSync(path.join(SRC, 'data', file), 'utf8'));
const pokemonData = readData('pokemon.json');
// 성비: 알에서 암컷이 나올 확률을 8분의 몇으로 본 값 (-1 = 무성, 0 = 수컷만, 8 = 암컷만).
// scripts/fetch-gender.mjs (npm run fetch-gender) 가 PokeAPI 자료에서 받아 채운 파일을 읽기만 한다.
const genderRates = (() => {
  const file = path.join(ROOT, 'scripts', 'gender-rate.json');
  if (!fs.existsSync(file)) {
    console.log('scripts/gender-rate.json 이 없어 성비를 적지 않습니다 (npm run fetch-gender 를 먼저 실행하세요)');
    return {};
  }
  return JSON.parse(fs.readFileSync(file, 'utf8')).rates ?? {};
})();

const learnsetData = readData('learnsets.json');
const moveData = readData('moves.json');
// 기술별 접촉 여부: contact(접촉) / noncontact(비접촉) / status(변화). 근거리·원거리의 기본값이 된다.
const contactData = readData('move_contact.json');
// 기술 계열 (펀치·소리·물기·베기·파동·탄·가루·춤·바람·반동): 계열이 있는 기술만 들어 있다.
const catFile = path.join(SRC, 'data', 'move_categories.json');
const catData = fs.existsSync(catFile) ? (JSON.parse(fs.readFileSync(catFile, 'utf8')).moves ?? {}) : {};
const abilityData = readData('abilities.json');
const itemData = readData('items.json');
// 특성 칸의 순서: 기본, 두 번째, 숨겨진 특성
const ABILITY_SLOTS = ['0', '1', 'H'];
// 특별 칸(S)의 특성을 두 번째 특성으로 넣는 종 (지가르데 스웜체인지, 2026-10-28). 개굴닌자 유대변화는 그림이 없어 넣지 않는다
const SPECIAL_ABILITY_DATA_IDS = new Set(['zygarde']);

// 한글 기술 설명: "한글명 (영문명) | 분류 | ... | 효과  ※챔피언스 변경: ..."
const moveDescKo = new Map();
for (const line of readLines('data/챔피언스_기술목록.txt')) {
  const match = line.match(/^.* \(([^|]*)\) \| (.*)$/);
  if (!match) continue;
  const desc = match[2].split(' | ').pop().split('※')[0].trim();
  if (desc) moveDescKo.set(toId(match[1]), desc);
}
// 그 목록(챔피언스 기술)에 없는 기술의 한글 설명: PokeAPI 의 공식 설명, 그것도 없으면 직접 옮긴 것.
// scripts/fetch-move-desc.mjs (npm run fetch-desc) 가 채운 파일이고, 여기서는 읽기만 한다.
const extraDescFile = path.join(ROOT, 'scripts', 'move-desc-ko.json');
const extraDesc = fs.existsSync(extraDescFile)
  ? JSON.parse(fs.readFileSync(extraDescFile, 'utf8'))
  : {};
const championDescIds = new Set(moveDescKo.keys());
for (const source of [extraDesc.translated ?? {}, extraDesc.pokeapi ?? {}]) {
  // 나중에 넣는 쪽이 앞선다: 번역 → 공식 순으로 넣고, 챔피언스 목록에 있는 것은 건드리지 않는다.
  for (const [id, desc] of Object.entries(source)) {
    if (!championDescIds.has(id)) moveDescKo.set(id, desc);
  }
}

/**
 * 목록 한 줄의 스프라이트 폴더(자료/sprite 기준 상대 경로)를 구한다. 폼을 못 찾으면 null.
 * 폼 접미사가 없는 포켓몬은 번호 폴더를 쓰는데, 그 폴더로 출전할 수 없으면(그림이 없거나 모자람)
 * tracker 에 적힌 폼 폴더 중 출전할 수 있는 팩이 있는 첫 폴더를 그 모습의 그림으로 쓴다.
 * 모으령(0999 로밍폼)·미라이돈(1008 라이트파워폼)·대여르(0870)·딩루(1003)처럼 기본 모습 그림이
 * 번호 폴더가 아니라 폼 자리에 들어 있는 포켓몬을 출전시키기 위해서다. 폼 폴더로 대신할 수 없으면
 * 번호 폴더 그대로 두어 지금처럼 '스프라이트 없음'으로 남긴다.
 * 폼 접미사가 있는 포켓몬(가라르메더 등)은 tracker 폼 폴더를 쓰고, 그 폴더가 없거나 그림이 모자라면
 * 자료에 직접 만들어 둔 리전폼 폴더(자료/sprite/<번호>/region)를 쓴다.
 */
function findSpritePath(no, en) {
  const formKey = formFolderOf(no, en);
  if (formKey) {
    if (baseArtUsable(`${no}/${formKey}`)) return `${no}/${formKey}`;
    return regionFolder(no) ?? `${no}/${formKey}`;
  }
  if (baseArtUsable(no)) return no;
  return findFormPackPath(no) ?? no;
}

/** 목록의 영문명 접미사(-galar 등)가 가리키는 tracker 폼 폴더 이름. 접미사가 없으면 null. */
function formFolderOf(no, en) {
  const suffix = FORM_SUFFIXES.find(([s]) => en.toLowerCase().endsWith(s));
  if (!suffix) return null;
  const forms = tracker[no]?.subgroups ?? {};
  return Object.keys(forms).find((key) => forms[key].name === suffix[1]) ?? null;
}

/**
 * 자료에 직접 만들어 둔 리전폼 그림 폴더 (자료/sprite/<번호>/region) — 가라르메더가 이 자리에 있다.
 * tracker 에는 이런 폴더가 없어서 이름으로 찾고, 그 폴더로 출전할 수 있을 때만 돌려준다.
 */
function regionFolder(no) {
  return baseArtUsable(`${no}/region`) ? `${no}/region` : null;
}


/**
 * 그 폴더의 그림으로 그 포켓몬을 출전시킬 수 있는지. 출전시키는 길은 둘이고, 아래 루프도 같게 본다:
 * 팩(AnimData.xml)이 있어서 모자란 모션은 있는 그림을 빌려 채울 수 있거나(REQUIRED), 팩 없이 걸음 그림
 * 한 장만 넣어 두어서 그 한 장으로 모션을 지을 수 있을 때 (collectBaseWalkSheetForm).
 * @param {string} spritePath 자료/sprite 기준 상대 경로
 */
function baseArtUsable(spritePath) {
  const dir = spriteDir(...spritePath.split('/'));
  const xmlFile = path.join(dir, 'AnimData.xml');
  if (!fs.existsSync(xmlFile)) return soloWalkFile(dir) !== null;
  const xml = lendMotions(fs.readFileSync(xmlFile, 'utf8'), dir, LENT_MOTIONS).xml;
  return REQUIRED.every((anim) => hasSheetIn(xml, dir, anim));
}

/**
 * tracker 에 적힌 폼 폴더 중 출전할 수 있는 팩이 있는 첫 폴더. 메가진화한 모습과 리전폼은 기본 모습이
 * 아니라서(그리고 리전폼은 목록에 따로 줄이 있어서) 건너뛴다. 없으면 null.
 */
function findFormPackPath(no) {
  const forms = Object.entries(tracker[no]?.subgroups ?? {});
  const found = forms.find(([key, form]) => {
    const name = form.name ?? '';
    if (/^(mega|gigantamax)/i.test(name) || FORM_NAMES.includes(name)) return false;
    return baseArtUsable(`${no}/${key}`);
  });
  return found ? `${no}/${found[0]}` : null;
}

/** tracker.json 을 스프라이트 경로("0006/0001")대로 따라가 그 폴더의 항목을 돌려준다. */
function trackerAt(spritePath) {
  let node = { subgroups: tracker };
  for (const segment of spritePath.split('/')) {
    node = node?.subgroups?.[segment];
    if (!node) return null;
  }
  return node;
}

/**
 * 폴더 안에서 볼 하위 폴더 이름을 모은다.
 * @param {boolean} byFolderName tracker.json 에 적힌 폴더(그 이름을 쓴다)를 볼지,
 *   tracker 에 없지만 자료에 직접 넣어 둔 폴더(폴더 이름을 그대로 쓴다)를 볼지.
 * @returns {string[]} 하위 폴더 키 (스프라이트 경로의 한 칸)
 */
function childFolders(base, byFolderName) {
  const groups = trackerAt(base)?.subgroups ?? {};
  if (!byFolderName) return Object.keys(groups);
  const dir = path.join(SRC, 'sprite', base);
  return (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : [])
    .filter((entry) => entry.isDirectory() && !(entry.name in groups))
    .map((entry) => entry.name);
}

/**
 * 스프라이트 폴더 안에서 이로치 폴더를 찾는다 (자료/sprite/<경로>/…/Shiny).
 * 이로치는 폼·메가진화 폴더 안에 한두 단계 더 들어가 있어서, 가까운 것부터 차례로 훑는다.
 * 시트(AnimData.xml)가 실제로 있는 것만 이로치로 친다.
 */
function searchShinyPath(spritePath, byFolderName) {
  let level = [spritePath];
  for (let depth = 0; depth < 4 && level.length > 0; depth++) {
    const next = [];
    for (const base of level) {
      for (const key of childFolders(base, byFolderName)) {
        const childPath = `${base}/${key}`;
        // tracker 에 있는 폴더는 tracker 이름('Shiny')으로, 직접 넣어 둔 폴더는 폴더 이름('shiny')으로 본다.
        const name = trackerAt(base)?.subgroups?.[key]?.name ?? key;
        if (
          /shiny/i.test(name) &&
          fs.existsSync(path.join(SRC, 'sprite', childPath, 'AnimData.xml'))
        ) {
          return childPath;
        }
        next.push(childPath);
      }
    }
    level = next;
  }
  return null;
}

/**
 * 이로치 폴더를 찾는다. 먼저 tracker.json 에 적힌 폴더 이름으로 보고(원본 배포판 그대로),
 * 없으면 tracker 에 없는 폴더를 이름으로 본다 (자료에 직접 넣어 둔 'shiny' 폴더를 쓰기 위해서).
 */
function findShinyPath(spritePath) {
  const tracked = searchShinyPath(spritePath, false);
  if (tracked) return tracked;
  const byFolderName = searchShinyPath(spritePath, true);
  if (byFolderName) shinyFoundByName.add(byFolderName);
  return byFolderName;
}

/**
 * 이로치 초상화(색만 바꾼 얼굴) 파일을 찾는다. 없으면 null.
 * 이로치 그림을 넣어 둔 자리에 얼굴이 있으면 그것을 쓴다 (자료/sprite/0052/0000/0001 ↔ 자료/portrait/0052/0000/0001).
 * 이로치 그림을 'shiny' 라는 폴더에 넣어 둔 포켓몬은 얼굴이 그 자리에 없고, 원본 배포판이 색만 바꾼 얼굴을
 * 두는 자리에 있다 (기본 폼은 <번호>/0000/0001, 폼은 <번호>/<폼>/0001 — 자료/portrait/0052/0002/0001 가라르나옹).
 * @param {string} shinyPath 이로치 스프라이트 폴더 (자료/sprite 기준 상대 경로)
 */
function shinyPortraitFile(shinyPath) {
  const parts = shinyPath.split('/');
  const candidates = [path.join(SRC, 'portrait', shinyPath, 'Normal.png')];
  // 마지막 칸이 숫자면 그림 자리와 얼굴 자리가 같고, 'shiny' 처럼 이름이면 자리가 다르다.
  if (!/^\d+$/.test(parts[parts.length - 1])) {
    const kind = parts.slice(0, -1);
    candidates.push(
      path.join(SRC, 'portrait', ...kind, '0000', '0001', 'Normal.png'),
      path.join(SRC, 'portrait', ...kind, '0001', 'Normal.png'),
    );
  }
  return candidates.find((file) => fs.existsSync(file)) ?? null;
}

/**
 * 이로치 스프라이트를 sprite-shiny·portrait-shiny 로 복사하고, 목록(roster.json)에 적을 정보를
 * 돌려준다. 이로치 폴더가 없거나 출전에 필요한 모션을 못 갖췄으면 null (그 포켓몬은 이로치로 못 나온다).
 * 모션 구성이 일반판과 다를 수 있어(기절 모션 39종 등) 기절·선택 모션은 이로치 폴더 기준으로 고른다.
 * 이로치 팩에 없는 모션은 일반판 정의(CopyOf)로 채워 넣어서, 시트를 새로 만들지 않고도 출전할 수 있게 한다.
 * 그래도 피격·내지르기 그림이 없으면(일반판은 전용 시트를 쓰는 경우) 있는 그림을 빌려 쓴다 (lendMotions).
 * @param {string} spritePath 일반판 스프라이트 폴더 (자료/sprite 기준 상대 경로)
 */
function collectShiny(entry, spritePath) {
  const shinyPath = findShinyPath(spritePath);
  if (!shinyPath) return null;
  const dir = path.join(SRC, 'sprite', shinyPath);
  // 이로치 팩에 없는 모션은 일반판과 같은 대체(CopyOf)로 채운다. 그림 파일은 그대로 쓴다.
  const normalXmlFile = path.join(SRC, 'sprite', spritePath, 'AnimData.xml');
  const normalXml = fs.existsSync(normalXmlFile) ? fs.readFileSync(normalXmlFile, 'utf8') : '';
  const filled = fillMissingMotions(fs.readFileSync(path.join(dir, 'AnimData.xml'), 'utf8'), normalXml);
  // 그래도 피격·내지르기 그림이 없으면(일반판은 전용 시트를 쓰는 경우) 있는 그림을 빌려 쓴다.
  const lent = lendMotions(filled.xml, dir, LENT_MOTIONS, normalXml);
  const xml = lent.xml;
  const hasSheets = (anim) => hasSheetIn(xml, dir, anim);
  if (REQUIRED.some((anim) => !hasSheets(anim))) return null;
  const faintAnim = FAINT_CANDIDATES.find(hasSheets) ?? null;
  const extraAnims = OPTIONAL.filter(hasSheets);

  const out = path.join(OUT, 'sprite-shiny', shinyPath);
  // 모션을 채워 넣었을 수 있어서 파일을 그대로 옮기지 않고 내용을 적는다.
  writeExact(path.join(out, 'AnimData.xml'), Buffer.from(xml));
  for (const anim of new Set([...REQUIRED, faintAnim, ...extraAnims])) {
    const sheet = resolveSheet(xml, anim);
    for (const kind of ['Anim', 'Shadow']) {
      copy(path.join(dir, `${sheet}-${kind}.png`), path.join(out, `${sheet}-${kind}.png`));
    }
  }

  // 이로치 초상화. 없으면 게임이 일반 초상화를 그대로 쓴다.
  // 이로치 그림은 일반판과 크기가 같고 색만 다른 것이 흔해서 크기만 보고 건너뛰지 않는다.
  const portraitFile = shinyPortraitFile(shinyPath);
  const portrait =
    portraitFile !== null &&
    copyExact(portraitFile, path.join(OUT, 'portrait-shiny', `${entry.key}.png`));
  // 얼굴을 그림 자리가 아닌 곳에서 가져왔으면 아래 로그에 적는다.
  if (portrait && portraitFile !== path.join(SRC, 'portrait', shinyPath, 'Normal.png')) {
    const shown = path.relative(path.join(SRC, 'portrait'), portraitFile).split(path.sep).join('/');
    shinyPortraitElsewhere.push(`${shinyPath} <- ${shown}`);
  }

  const creditFile = path.join(dir, 'credits.txt');
  if (fs.existsSync(creditFile)) {
    credits += `\n[sprite-shiny/${shinyPath}]\n${fs.readFileSync(creditFile, 'utf8').trim()}\n`;
  }
  if (filled.added.length > 0) {
    credits +=
      `\n[sprite-shiny/${shinyPath}]\n` +
      `모션 보강: 이로치 팩에 없던 ${filled.added.join(', ')} 을(를) 일반판(sprite/${spritePath}) 정의로 ` +
      `채워 넣음. 그림은 새로 만들지 않고 같은 시트를 빌려 쓴다.\n`;
    filledShinyPacks.push(`${shinyPath}: ${filled.added.join(', ')}`);
  }
  if (lent.lent.length > 0) {
    credits +=
      `\n[sprite-shiny/${shinyPath}]\n` +
      `모션 보강: 이로치 팩에 없던 ${lent.lent.join(', ')} 을(를) 있는 그림을 빌려 씀. ` +
      `게임이 맞은 방향으로 밀며 떠는·내지르는 연출을 얹어 준다 (그림은 새로 만들지 않는다).\n`;
    shinyLentMotions.push(`${shinyPath}: ${lent.lent.join(', ')}`);
  }
  // 이로치는 일반판과 달리 폼·색 차이 칸이 한두 단계 더 들어가 있어(예: 0001/0000/0001),
  // 게임이 읽을 폴더를 그대로 적어 둔다.
  return { sprite: shinyPath, faintAnim, extraAnims, portrait };
}

// ---- 메가진화한 모습에 따로 준비한 스프라이트 ----
// 메가진화한 모습의 그림은 팩(자료/sprite/<번호>/<폼>) 밖에 따로 준비해 두는 일이 잦다.
//   · 팩    : 자료/sprite/<번호>/mega[/<폼>]               (모션·그림자·credits 까지 갖춘 팩)
//   · 일반 색: 자료/sprite/<번호>/mega[/<폼>]/Walk-Anim.png (그림 한 장만 갈아 끼우려고 놓아 둔 시트)
//   · 이로치 : 자료/sprite/<번호>/mega[/<폼>]/shiny/        (색만 바꾼 시트나 팩)
// 팩 밖이라 collectShiny·collectSprites 가 스스로 찾지 못한다. 그래서 여기서 찾아 쓴다.
// 준비된 것이 없으면 그대로 둔다 (게임은 그 모습을 이로치로도 일반 색으로 그린다).
/** 자료/sprite 안의 경로 조각을 잇는다. */
function spriteDir(...parts) {
  return path.join(SRC, 'sprite', ...parts);
}

/** 자료/sprite 기준 상대 경로 (CREDITS 에 적을 때 쓴다). */
function spriteRelative(full) {
  return path.relative(path.join(SRC, 'sprite'), full).split(path.sep).join('/');
}

/**
 * 메가 폴더(자료/sprite/<번호>/mega) 아래에서 AnimData.xml 을 가진 폴더를 모은다.
 * @returns {{rel: string, dir: string}[]} rel 은 mega 기준 상대 경로 ('' 이면 mega 폴더 자체)
 */
function megaPackDirs(no) {
  const found = [];
  (function walk(dir, rel, depth) {
    if (!fs.existsSync(dir)) return;
    if (fs.existsSync(path.join(dir, 'AnimData.xml'))) found.push({ rel, dir });
    if (depth >= 3) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        walk(path.join(dir, entry.name), rel ? `${rel}/${entry.name}` : entry.name, depth + 1);
      }
    }
  })(spriteDir(no, 'mega'), '', 0);
  return found;
}

/**
 * 이 메가진화한 모습의 그림·모션을 담은 팩을 메가 폴더에서 찾는다. 가까운 자리를 먼저 본다:
 * 이름이 폼 글자(X·Y·Z)인 것 → tracker 폴더 이름(0001·0002)인 것 → 포켓몬 번호(0448)인 것 → mega 폴더 자체.
 * 팩이 통째로 들어 있으면 그림 한 장만 갈아 끼울 수 없어서(모션마다 시트가 따로라서) 이 팩을 그대로 쓴다.
 * 이로치 자리(shiny 폴더, 팩에 딸린 숫자 폴더)는 일반 색이 아니므로 건너뛴다.
 * @param {string} dirKey tracker 가 가리키는 폼 폴더 이름 (예: 0001)
 * @returns {{rel: string, dir: string}|null}
 */
function findMegaPack(no, dirKey, formKey) {
  const parts = formKey.split('_');
  const last = parts[parts.length - 1];
  const letter = parts.length > 1 && /^[a-z]$/i.test(last) ? last.toUpperCase() : null;
  const score = ({ rel }) => {
    const segments = rel ? rel.split('/') : [];
    if (segments.some((segment) => /^shiny$/i.test(segment))) return 0;
    if (letter && segments.length === 1 && segments[0].toUpperCase() === letter) return 100;
    if (segments.length === 1 && segments[0] === dirKey) return 90;
    // 포켓몬 번호 이름의 팩(자료/sprite/0448/mega/0448)은 글자가 없는 모습(메가루카리오)에만 쓴다.
    // 글자가 있는 모습(메가루카리오 Z)은 그 글자의 팩이라야 이 모습의 그림이다.
    if (!letter && segments.length === 1 && segments[0] === no) return 80;
    // 팩에 딸린 숫자 폴더(0001)는 그 팩의 이로치라서 일반 색이 아니다.
    if (segments.some((segment) => /^\d+$/.test(segment))) return 0;
    if (segments.length === 0) return letter ? 60 : 70;
    return 0;
  };
  const packs = megaPackDirs(no)
    .map((pack) => ({ ...pack, score: score(pack) }))
    .filter((pack) => pack.score > 0)
    .sort((a, b) => b.score - a.score);
  return packs[0] ?? null;
}

/**
 * 준비 폴더 안의 시트 목록. 폼별로 한 단계 더 들어간 것(0006/mega/shiny/Y/Walk-Anim-y.png,
 * 0006/mega/Y/Walk-Anim-y.png)도 본다.
 * @returns {{file: string, full: string}[]}
 */
function stagedSheetList(dir) {
  const list = [];
  if (!dir) return list;
  (function walk(current) {
    for (const entry of fs.existsSync(current) ? fs.readdirSync(current, { withFileTypes: true }) : []) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/-Anim(-[a-z])?\.png$/i.test(entry.name)) list.push({ file: entry.name, full });
    }
  })(dir);
  return list;
}

/**
 * 메가 폴더(자료/sprite/<번호>/mega) 아래 시트 목록. 이로치 자리(shiny 폴더 밑)의 것은 나눠서 본다.
 * 폼마다 한 단계 더 들어간 것(0006/mega/Y/Walk-Anim-y.png)도 함께 본다.
 * @param {boolean} shiny 이로치 자리(shiny 폴더 밑)의 시트만 볼지, 일반 색 시트만 볼지
 */
function stagedMegaSheetList(no, shiny) {
  return stagedSheetList(spriteDir(no, 'mega')).filter(
    ({ full }) => full.split(path.sep).some((segment) => /^shiny$/i.test(segment)) === shiny,
  );
}

/** 팩 옆에 통째로 놓아 둔 이로치 팩을 찾는다 (자료/sprite/<번호>/mega/<폼>/shiny 같이). */
function findMegaShinyPack(dir, spritePath) {
  const groups = trackerAt(spritePath)?.subgroups ?? {};
  for (const entry of dir && fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []) {
    if (!entry.isDirectory()) continue;
    // 폴더 이름이 shiny 인 것과, tracker 가 이로치라 적어 둔 폴더(팩에 딸린 색 차이 폴더)를 본다.
    const shiny = /shiny/i.test(entry.name) || /shiny/i.test(groups[entry.name]?.name ?? '');
    if (!shiny) continue;
    const found = path.join(dir, entry.name);
    if (fs.existsSync(path.join(found, 'AnimData.xml'))) return found;
  }
  return null;
}

/** 그림 파일의 크기 (칸 크기·프레임 수를 따질 때 쓴다). */
function pngSize(file) {
  const image = PNG.sync.read(fs.readFileSync(file));
  return { width: image.width, height: image.height };
}

/** 두 그림의 크기가 같은지. */
function sameSize(first, second) {
  const a = pngSize(first);
  const b = pngSize(second);
  return a.width === b.width && a.height === b.height;
}

/** 두 파일의 내용이 같은지 (그림을 그대로 쓰고 있는지 볼 때 쓴다). */
function sameFile(first, second) {
  return fs.existsSync(first) && fs.existsSync(second) && fs.readFileSync(first).equals(fs.readFileSync(second));
}

/**
 * 걸음 시트가 AnimData 의 걸음 격자에 맞는지. 팩의 격자는 옛 그림 기준인데 시트만 새 그림으로
 * 갈아 끼워 두면 칸 수가 안 맞아서 게임이 엉뚱하게 그린다 (그때는 그 한 장으로 모션을 다시 짓는다).
 */
function walkFitsGrid(artFile, xml) {
  const grid = walkGridOf(xml);
  if (!grid) return false;
  const image = pngSize(artFile);
  return (
    image.width === grid.frameWidth * grid.durations.length &&
    image.height % grid.frameHeight === 0 &&
    image.height / grid.frameHeight >= 8
  );
}

/** AnimData 에서 걸음 모션의 격자(칸 크기·지속시간)를 읽는다. 없으면 null. */
function walkGridOf(xml) {
  const block = animBlock(xml, 'Walk');
  if (!block) return null;
  const frameWidth = Number(block.match(/<FrameWidth>(\d+)<\/FrameWidth>/)?.[1] ?? 0);
  const frameHeight = Number(block.match(/<FrameHeight>(\d+)<\/FrameHeight>/)?.[1] ?? 0);
  const durations = [...block.matchAll(/<Duration>(\d+)<\/Duration>/g)].map((match) => Number(match[1]));
  if (frameWidth <= 0 || frameHeight <= 0 || durations.length === 0) return null;
  return { frameWidth, frameHeight, durations };
}

/** AnimData 에 적힌 그림자 크기 (없으면 1). */
function shadowSizeOf(xml) {
  return xml.match(/<ShadowSize>(\d+)<\/ShadowSize>/)?.[1] ?? '1';
}

/** 이 AnimData 로 그릴 수 있는 기절 모션 (앞에서부터 있는 것). */
function faintAnimOf(xml) {
  return FAINT_CANDIDATES.find((anim) => resolveSheet(xml, anim) !== null) ?? null;
}

/** 세로줄이 전부 투명한 구간을 세어 그림의 가로 프레임 수를 센다 (그림이 서로 닿아 있으면 못 센다). */
function detectFrames(file) {
  const image = PNG.sync.read(fs.readFileSync(file));
  let runs = 0;
  let run = 0;
  for (let x = 0; x < image.width; x++) {
    let filled = false;
    for (let y = 0; y < image.height && !filled; y++) {
      if (image.data[(y * image.width + x) * 4 + 3] > 0) filled = true;
    }
    if (filled) run++;
    else if (run > 0) {
      runs++;
      run = 0;
    }
  }
  if (run > 0) runs++;
  return runs;
}

/** 프레임 수에 맞춰 지속시간을 고른다 (같으면 그대로, 다르면 비율대로). */
function durationsFor(base, frames) {
  if (base.length === frames) return [...base];
  return Array.from({ length: frames }, (_, i) => base[Math.floor((i * base.length) / frames)] ?? 4);
}

/**
 * 걸음 그림 한 장으로 이 모습을 그리는 AnimData 를 만든다. 그림이 한 장뿐인 모습은 다른 모션도
 * 그 한 장을 가리키게 해서(모션으로 처리) 출전시킨다. 격자·지속시간·그림자 크기는 견줄 대상
 * (같은 번호의 기본 폼이나 이 모습이 쓰던 팩)의 AnimData 에서 가져온다. 견줄 대상이 없으면
 * (걸음 그림 한 장만 넣어 둔 포켓몬) 그림을 분석해 격자를 정하고 지속시간은 걸음 모션의 흔한 값으로 채운다.
 * @param {string} art 걸음 그림 한 장 (PNG)
 * @param {string|null} referenceXml 격자를 견줄 AnimData (걸음 모션이 있어야 한다). 없으면 null
 * @param {number} [spriteScale] 선택적인 화면 배율 (기본 1). 지금은 새 그림의 칸 크기를 그대로 쓰므로
 *   넘기지 않는다. 그림 크기와 화면 크기를 따로 맞추고 싶을 때만 값이 들어간다.
 * @returns {{xml: string, frames: number, note: string}|null} 격자를 정하지 못하면 null
 */
function oneSheetAnimData(art, referenceXml, spriteScale = 1) {
  const grid = referenceXml ? walkGridOf(referenceXml) : null;
  const image = pngSize(art);
  let frames;
  let durations;
  let shadowSize;
  let note;
  if (
    grid &&
    image.width === grid.frameWidth * grid.durations.length &&
    image.height === grid.frameHeight * 8
  ) {
    frames = grid.durations.length;
    durations = [...grid.durations];
    shadowSize = shadowSizeOf(referenceXml);
    note = '견줄 대상과 시트 크기가 같아 격자 그대로';
  } else if (image.height % 8 === 0) {
    // 견줄 대상이 없거나 크기가 다르면(팩의 시트를 새 그림으로 갈아 끼운 경우) 그림을 분석해 프레임 수를 센다.
    const detected = detectFrames(art);
    if (detected > 0 && image.width % detected === 0) {
      frames = detected;
      note = `그림을 분석해 ${detected}프레임으로 봄`;
    } else if (grid && image.width % grid.durations.length === 0) {
      frames = grid.durations.length;
      note = '견줄 대상의 프레임 수로 나눔';
    } else {
      return null;
    }
    durations = durationsFor(grid?.durations ?? DEFAULT_WALK_DURATIONS, frames);
    shadowSize = grid ? shadowSizeOf(referenceXml) : DEFAULT_SHADOW_SIZE;
  } else {
    return null;
  }
  const frameWidth = Math.round(image.width / frames);
  const frameHeight = Math.round(image.height / 8);
  const lines = [
    '<?xml version="1.0"?>',
    '<AnimData>',
    `  <ShadowSize>${shadowSize}</ShadowSize>`,
  ];
  // 새 그림이 예전 팩보다 큰 해상도면 칸 크기는 새 그림에 맞추고, 화면에 그릴 때는 이 배율을 곱해
  // 예전과 같은 세계 크기로 보이게 한다 (src/assets/animData.ts 가 읽는다).
  if (spriteScale !== 1) {
    lines.push(`  <SpriteScale>${Number(spriteScale.toFixed(6))}</SpriteScale>`);
  }
  lines.push(
    '  <Anims>',
    '    <Anim>',
    '      <Name>Walk</Name>',
    '      <Index>0</Index>',
    `      <FrameWidth>${frameWidth}</FrameWidth>`,
    `      <FrameHeight>${frameHeight}</FrameHeight>`,
    '      <Durations>',
    ...durations.map((duration) => `        <Duration>${duration}</Duration>`),
    '      </Durations>',
    '    </Anim>',
  );
  // 그림 한 장으로 대신하는 모션 (기절까지). 그림은 늘지 않는다.
  for (const [name, index] of [
    ['Attack', 1],
    ['Hurt', 6],
    ['Idle', 7],
    ['Faint', 8],
  ]) {
    lines.push(
      '    <Anim>',
      `      <Name>${name}</Name>`,
      `      <Index>${index}</Index>`,
      '      <CopyOf>Walk</CopyOf>',
      '    </Anim>',
    );
  }
  lines.push('  </Anims>', '</AnimData>', '');
  return { xml: lines.join('\n'), frames, note };
}

/** 팩에 딸린 시트가 아니라 따로 놓아 둔 그림인지 (폴더에 AnimData 가 없으면 따로 놓아 둔 것). */
function isSoloSheet(file) {
  return !fs.existsSync(path.join(path.dirname(file), 'AnimData.xml'));
}

/**
 * 적어 둔 AnimData 가 가리키지 않는 시트를 그 폴더에서 지운다. 걸음 그림 한 장으로 다시 지은 모습은
 * 예전 팩의 시트가 그대로 남아 있으면(게임은 안 읽지만) 헷갈리므로 치운다.
 * @returns 지운 파일 이름들
 */
function pruneUnusedSheets(dir, xml) {
  if (!fs.existsSync(dir)) return [];
  const used = new Set();
  for (const block of xml.match(/<Anim>[\s\S]*?<\/Anim>/g) ?? []) {
    const name = block.match(/<Name>(.*?)<\/Name>/)?.[1];
    if (name) used.add(resolveSheet(xml, name));
  }
  const removed = [];
  for (const file of fs.readdirSync(dir)) {
    const match = file.match(/^(.*)-(Anim|Shadow)\.png$/i);
    if (!match || used.has(match[1])) continue;
    fs.rmSync(path.join(dir, file));
    removed.push(file);
  }
  return removed;
}

/**
 * 그림자 시트(-Shadow.png)를 만든다. 팩의 그림자 시트는 그림이 아니라 '그림자를 놓을 자리 표시'라서,
 * 게임은 프레임마다 표시의 무게 중심만 재어(measureShadow) 그 자리에 그림자를 그린다 (그림 자체는 안 그린다).
 * 그래서 그림과 같은 크기로 칸마다 발밑(가로 가운데, 세로 57%)에 표시를 하나 찍어 둔다 — 팩의 그림자 시트와 같은 자리.
 * @param {string} sourceFile 이 그림자로 쓸 걸음 그림 한 장 (PNG). 크기만 본다
 * @param {string} outFile 만들 그림자 시트
 * @param {number} frameWidth 칸 가로 (AnimData 에 적은 값)
 * @param {number} frameHeight 칸 세로 (AnimData 에 적은 값)
 * @param {number} frames 가로 프레임 수 (AnimData 에 적은 값)
 */
function writeShadowMarker(sourceFile, outFile, frameWidth, frameHeight, frames) {
  const source = PNG.sync.read(fs.readFileSync(sourceFile));
  const shadow = new PNG({ width: source.width, height: source.height });
  const rows = Math.max(1, Math.floor(source.height / frameHeight));
  const centerX = frameWidth / 2;
  const centerY = frameHeight * SHADOW_MARKER_CENTER_Y;
  const radiusX = Math.max(2, Math.round(frameWidth * SHADOW_MARKER_RADIUS_X));
  const radiusY = Math.max(2, Math.round(frameHeight * SHADOW_MARKER_RADIUS_Y));
  for (let row = 0; row < rows; row++) {
    for (let frame = 0; frame < frames; frame++) {
      for (let y = Math.max(0, Math.floor(centerY - radiusY)); y < Math.min(frameHeight, Math.ceil(centerY + radiusY)); y++) {
        for (let x = Math.max(0, Math.floor(centerX - radiusX)); x < Math.min(frameWidth, Math.ceil(centerX + radiusX)); x++) {
          const dx = (x + 0.5 - centerX) / radiusX;
          const dy = (y + 0.5 - centerY) / radiusY;
          if (dx * dx + dy * dy > 1) continue;
          const pixel = ((row * frameHeight + y) * shadow.width + frame * frameWidth + x) * 4;
          shadow.data[pixel] = 0;
          shadow.data[pixel + 1] = 0;
          shadow.data[pixel + 2] = 0;
          shadow.data[pixel + 3] = 255;
        }
      }
    }
  }
  writeExact(outFile, PNG.sync.write(shadow));
}

/**
 * 메가 폴더에 따로 놓아 둔 걸음 그림 한 장을 고른다. X·Y·Z 글자가 붙은 모습은 그 글자 그림이라야
 * 이 모습의 그림이고(메가루카리오 Z ← Walk-Anim-z.png), 글자가 없는 모습은 글자 없는 그림을 쓴다.
 * @returns {{file: string, full: string}|null}
 */
function pickMegaWalkArt(no, formKey, shiny) {
  const list = stagedMegaSheetList(no, shiny).filter(({ file }) => /^(Walk|Wake)-Anim/i.test(file));
  if (list.length === 0) return null;
  const parts = formKey.split('_');
  const last = parts[parts.length - 1];
  const suffix = parts.length > 1 && /^[a-z]$/i.test(last) ? `-${last.toLowerCase()}` : '';
  if (suffix) {
    return list.find(({ file }) => new RegExp(`^(Walk|Wake)-Anim${suffix}\\.png$`, 'i').test(file)) ?? null;
  }
  return list.find(({ file }) => /^(Walk|Wake)-Anim\.png$/i.test(file)) ?? (list.length === 1 ? list[0] : null);
}

/**
 * 격자·그림자 크기를 견줄 AnimData 를 찾는다 (같은 번호의 기본 폼). 걸음 그림 한 장만 있는 모습을
 * 만들 때 기준으로 쓴다. tracker 폴더(spritePath)를 먼저 보고, 없으면 도감 번호 폴더를 본다.
 */
function referenceForm(no, baseSpritePath) {
  for (const rel of [baseSpritePath, no]) {
    if (!rel) continue;
    const dir = spriteDir(...rel.split('/'));
    const xmlFile = path.join(dir, 'AnimData.xml');
    if (!fs.existsSync(xmlFile)) continue;
    const xml = fs.readFileSync(xmlFile, 'utf8');
    const sheet = resolveSheet(xml, 'Walk');
    const shadow = sheet ? path.join(dir, `${sheet}-Shadow.png`) : null;
    if (walkGridOf(xml) && shadow && fs.existsSync(shadow)) return { dir, xml, shadow };
  }
  return null;
}

/**
 * 걸음 그림 한 장으로 이로치 폴더(sprite-shiny/<스프라이트 경로>/0001)를 만든다.
 * 그림자·격자·모션 정보는 일반판(referenceXml·shadowFile) 것을 그대로 쓴다.
 * @param {{path?: string, portrait?: boolean}} [options] 이로치를 놓을 자리와 이로치 초상화를 쓸지.
 *   안 주면 메가진화한 모습처럼 sprite-shiny/<스프라이트 경로>/0001 에 놓고 초상화는 비운다
 *   (기본 폼은 자료의 이로치 자리와 같은 꼴로 <번호>/0000/0001 이고, 색만 바꾼 초상화도 있다).
 * @returns 이로치 스프라이트 정보 (roster.json·mega.json 에 적는 꼴)
 */
function writeOneSheetShiny(entry, art, referenceXml, shadowFile, options = {}) {
  const built = options.built ?? oneSheetAnimData(art.full, referenceXml, options.spriteScale ?? 1);
  if (!built) return null;
  const shinyPath = options.path ?? `${entry.spritePath}/0001`;
  const out = path.join(OUT, 'sprite-shiny', shinyPath);
  writeExact(path.join(out, 'AnimData.xml'), Buffer.from(built.xml));
  copyExact(art.full, path.join(out, 'Walk-Anim.png'));
  if (options.makeShadow) {
    // 새 그림의 칸 크기·프레임 수가 예전 팩과 다르면 그림자 시트도 그 격자로 다시 찍는다.
    const image = pngSize(art.full);
    writeShadowMarker(art.full, path.join(out, 'Walk-Shadow.png'), Math.round(image.width / built.frames), Math.round(image.height / 8), built.frames);
  } else {
    copyExact(shadowFile, path.join(out, 'Walk-Shadow.png'));
  }
  // 걸음 그림 한 장으로 지었으니 예전에 쓰던 시트는 치운다 (게임은 안 읽지만 폴더가 헷갈리지 않게).
  pruneUnusedSheets(out, built.xml);
  credits +=
    `\n[sprite-shiny/${shinyPath}]\n` +
    `이로치 그림: 따로 준비한 걸음 그림 한 장(자료/sprite/${spriteRelative(art.full)})을 그대로 씀. ` +
    `나머지 모션(Attack·Hurt·Idle·Faint)은 그 한 장을 가리키게 해서 그림을 늘리지 않음. ` +
    (referenceXml
      ? `격자(${built.frames}프레임, ${built.note})·그림자 크기는 일반판(sprite/${entry.spritePath}) 정의와 같다.\n`
      : `격자(${built.frames}프레임, ${built.note}).\n`);
  return {
    sprite: shinyPath,
    faintAnim: faintAnimOf(built.xml),
    extraAnims: [],
    // 준비한 그림 한 장에는 이로치 초상화가 따로 없어서 비워 둔다 (게임은 일반 초상화를 그대로 쓴다).
    // 색만 바꾼 초상화가 있으면(자료의 이로치 자리에 있으면) 그것을 쓴다.
    portrait: options.portrait
      ? copyExact(
          path.join(SRC, 'portrait', shinyPath, 'Normal.png'),
          path.join(OUT, 'portrait-shiny', `${entry.key}.png`),
        )
      : false,
  };
}

/**
 * 팩이 아니라 걸음 그림 한 장만 놓아 둔 이로치를 그 한 장으로 만든다. 그림 크기가 이 모습의 걸음
 * 그림과 같아야 같은 그림 계열이라서 쓴다 (메가야도란 ← mega/shiny/Walk-Anim.png). 원본 이로치
 * 폴더의 그림이 이 한 장과 다른 그림이면(그림 계열이 달라서) 이 한 장으로 바꾼다.
 * @returns 만들었는지
 */
function collectWalkSheetShiny(entry, formKey, xml, dir, sheet) {
  if (!xml || sheet === null || !dir) return false;
  const art = pickMegaWalkArt(entry.no, formKey, true);
  const walkFile = path.join(dir, `${sheet}-Anim.png`);
  if (!art || !isSoloSheet(art.full) || !fs.existsSync(walkFile) || !sameSize(art.full, walkFile)) return false;
  // 이미 쓰고 있는 이로치 그림이 같은 그림이면 그대로 둔다 (모션 정의를 다시 쓰지 않는다).
  const current = entry.shiny ? path.join(OUT, 'sprite-shiny', entry.shiny.sprite, 'Walk-Anim.png') : null;
  if (current && sameFile(current, art.full)) return false;
  const shiny = writeOneSheetShiny(entry, art, xml, path.join(dir, `${sheet}-Shadow.png`));
  if (!shiny) return false;
  entry.shiny = shiny;
  return true;
}

/**
 * 메가 폴더에 걸음 그림 한 장만 준비된 모습을 출전시킨다. 원래 폴더가 비었거나 모션이 모자란
 * 모습도 그림 한 장만 있으면 그 한 장을 모든 모션의 그림으로 삼아 출전할 수 있다 (모션으로 처리).
 * 메가 폴더의 팩이 걸음 시트만 새 그림으로 갈아 끼운 것일 때도 이 길로 온다 (art 로 그 한 장을 준다).
 * 이로치도 걸음 그림 한 장만 놓아 두었으면 같은 방식으로 만든다.
 * @param {{file: string, full: string}|null} art 쓸 걸음 그림 한 장 (안 주면 메가 폴더에서 고른다)
 * @returns {string|null} 만들었으면 null, 못 만들었으면 그 까닭
 */
function collectWalkSheetForm(entry, formKey, before, art = null) {
  const picked = art ?? pickMegaWalkArt(entry.no, formKey, false);
  if (!picked) return '준비된 걸음 그림 없음';
  // 팩에 딸린 시트를 그냥 쓰는 경우(art 로 받은 것)가 아니라면, 따로 놓아 둔 한 장이라야 바꿔 끼운다.
  if (!art && !isSoloSheet(picked.full)) return '준비된 걸음 그림이 팩에 딸림';
  const reference = referenceForm(entry.no, before?.spritePath);
  if (!reference) return '기본 폼의 격자·그림자를 못 읽음';
  const built = oneSheetAnimData(picked.full, reference.xml);
  if (!built) return '걸음 그림의 격자를 못 정함';
  const out = path.join(OUT, 'sprite', entry.spritePath);
  writeExact(path.join(out, 'AnimData.xml'), Buffer.from(built.xml));
  copyExact(picked.full, path.join(out, 'Walk-Anim.png'));
  copyExact(reference.shadow, path.join(out, 'Walk-Shadow.png'));
  // 걸음 그림 한 장으로 지었으니 예전에 쓰던 시트(팩이 남겨 둔 것)는 치운다.
  pruneUnusedSheets(out, built.xml);
  entry.available = true;
  entry.faintAnim = faintAnimOf(built.xml);
  entry.extraAnims = [];
  credits +=
    `\n[sprite/${entry.spritePath}]\n` +
    `그림: 따로 준비한 걸음 그림 한 장(자료/sprite/${spriteRelative(picked.full)})을 그대로 씀. ` +
    `나머지 모션(Attack·Hurt·Idle·Faint)은 그 한 장을 가리키게 해서 그림을 늘리지 않음. ` +
    `격자(${built.frames}프레임, ${built.note})·그림자 크기는 기본 폼(sprite/${spriteRelative(reference.dir)}) 정의를 그대로 씀.\n`;
  walkSheetForms.push(`${entry.no}(${entry.en})`);
  const shinyArt = pickMegaWalkArt(entry.no, formKey, true);
  if (shinyArt && isSoloSheet(shinyArt.full) && sameSize(shinyArt.full, picked.full)) {
    const shiny = writeOneSheetShiny(entry, shinyArt, built.xml, reference.shadow);
    if (shiny) {
      entry.shiny = shiny;
      walkSheetShinyForms.push(`${entry.no}(${entry.en})`);
    }
  }
  return null;
}

/**
 * 새 메가 그림 중 손봐야 하는 것 (번호 → 보정). rebuildMegaFromStagedSheet 가 쓴다.
 * - spriteScale: 화면 배율(<SpriteScale>). 새 그림이 너무 커 보이면 줄인다. SPRITE_SCALE(3) 과 곱해 정수가 되는
 *   값이라야 픽셀이 고르게 그려진다 (2/3 → 그림 1px = 2 world px).
 * - dropStrayBits: 칸 가장자리에 몸과 떨어져 붙은 작은 조각(옆 칸 그림이 넘어온 것)을 지운다 (dropStrayBits()).
 *   작은 조각이 진짜 부위(뿔·불꽃)인 종도 있어서 여기 적은 종에만 쓴다.
 */
const MEGA_SHEET_FIXES = {
  // 메가전룡: 새 그림(칸 48×84)이 예전(32×56)의 1.5배라 너무 커 보여 예전 크기로 그린다 (48×84 × 2/3 = 32×56 세계 크기).
  // 프레임 3곳(2행 1열·6행 1·2열)의 칸 가장자리에 2~3px 폭 세로 조각이 있어 배틀에서 막대처럼 보였다.
  '0181': { spriteScale: 2 / 3, dropStrayBits: true },
};

/** 조각으로 볼 덩어리의 최대 픽셀 수 */
const STRAY_MAX_PIXELS = 40;
/** 칸 왼쪽·오른쪽 가장자리에서 이 거리(px) 안(빈칸 STRAY_EDGE-1 개까지)에 붙은 덩어리만 조각으로 본다 */
const STRAY_EDGE = 6;

/**
 * 시트의 칸마다 8방향으로 이어진 덩어리를 찾아, 칸에서 가장 큰 덩어리가 아니면서 작고(STRAY_MAX_PIXELS 이하)
 * 칸 왼쪽·오른쪽 가장자리(STRAY_EDGE 안)에 붙은 것을 투명으로 지운다. png 를 그 자리에서 고친다.
 * @returns {number} 지운 덩어리 수
 */
function dropStrayBits(png, frameWidth, frameHeight) {
  const { width, height, data } = png;
  const label = new Int32Array(width * height).fill(-1);
  let removed = 0;
  for (let cy = 0; cy + frameHeight <= height; cy += frameHeight) {
    for (let cx = 0; cx + frameWidth <= width; cx += frameWidth) {
      /** @type {{pixels: number[], x0: number, x1: number}[]} */
      const blobs = [];
      for (let y = cy; y < cy + frameHeight; y++) {
        for (let x = cx; x < cx + frameWidth; x++) {
          const start = y * width + x;
          if (data[start * 4 + 3] === 0 || label[start] >= 0) continue;
          const blob = { pixels: [], x0: x, x1: x };
          label[start] = blobs.length;
          const stack = [start];
          while (stack.length > 0) {
            const i = stack.pop();
            blob.pixels.push(i);
            const px = i % width;
            const py = (i - px) / width;
            blob.x0 = Math.min(blob.x0, px);
            blob.x1 = Math.max(blob.x1, px);
            for (let dy = -1; dy <= 1; dy++) {
              for (let dx = -1; dx <= 1; dx++) {
                const nx = px + dx;
                const ny = py + dy;
                // 칸 밖으로는 잇지 않는다 (칸마다 따로 본다).
                if (nx < cx || ny < cy || nx >= cx + frameWidth || ny >= cy + frameHeight) continue;
                const j = ny * width + nx;
                if (data[j * 4 + 3] === 0 || label[j] >= 0) continue;
                label[j] = blobs.length;
                stack.push(j);
              }
            }
          }
          blobs.push(blob);
        }
      }
      const biggest = Math.max(0, ...blobs.map((blob) => blob.pixels.length));
      for (const blob of blobs) {
        const atEdge = blob.x0 - cx < STRAY_EDGE || cx + frameWidth - 1 - blob.x1 < STRAY_EDGE;
        if (blob.pixels.length === biggest || blob.pixels.length > STRAY_MAX_PIXELS || !atEdge) continue;
        for (const i of blob.pixels) data.fill(0, i * 4, i * 4 + 4);
        removed++;
      }
    }
  }
  return removed;
}

/**
 * 메가 폴더의 걸음 그림 한 장이 지금 쓰던 팩과 **칸 크기가 다를 때** 그 한 장으로 모습을 다시 짓는다.
 * 새 그래픽은 크기를 일부러 키워 둔 것이라(예전보다 1.2~2배), 칸 크기를 새 그림 그대로 써서
 * 게임에서도 그만큼 크게 보이게 한다. 그림만 갈아 끼울 수 없어 AnimData 의 칸 크기와 그림자 시트도
 * 새 격자에 맞춘다.
 * @param {object} entry roster 에 적을 메가 모습
 * @param {string} formKey 폼 이름 (Mega_Y 등 — 이로치 시트를 고를 때 쓴다)
 * @param {string} referenceXml 지금 쓰던(예전) AnimData. 지속시간의 기준
 * @param {{file: string, full: string}} art 새 걸음 그림 한 장
 * @returns {string|null} 다시 지었으면 null, 못 지었으면 까닭
 */
function rebuildMegaFromStagedSheet(entry, formKey, referenceXml, art) {
  if (!walkGridOf(referenceXml)) return '견줄 걸음 격자 없음';
  const image = pngSize(art.full);
  if (image.height % 8 !== 0) return '그림 높이가 8행으로 나뉘지 않음';
  const frameHeight = Math.round(image.height / 8);
  // 새 그림의 칸 크기를 그대로 쓴다 — 화면 배율(scale)은 1 이라 예전보다 커진 크기로 그려진다.
  // 보정표(MEGA_SHEET_FIXES)에 있는 종은 배율을 바꾸거나 가장자리 조각을 지운다.
  const fix = MEGA_SHEET_FIXES[entry.no];
  const built = oneSheetAnimData(art.full, referenceXml, fix?.spriteScale ?? 1);
  if (!built) return '걸음 그림의 격자를 못 정함';
  const frameWidth = Math.round(image.width / built.frames);
  const out = path.join(OUT, 'sprite', entry.spritePath);
  writeExact(path.join(out, 'AnimData.xml'), Buffer.from(built.xml));
  let fixNote = '';
  if (fix?.dropStrayBits) {
    const png = PNG.sync.read(fs.readFileSync(art.full));
    const removed = dropStrayBits(png, frameWidth, frameHeight);
    writeExact(path.join(out, 'Walk-Anim.png'), PNG.sync.write(png));
    fixNote += ` 칸 가장자리의 떨어진 조각 ${removed}개를 지움.`;
  } else {
    copyExact(art.full, path.join(out, 'Walk-Anim.png'));
  }
  if (fix?.spriteScale) fixNote += ` 화면 배율 ${Number(fix.spriteScale.toFixed(6))} 로 그림.`;
  // 그림자 시트는 그림이 아니라 칸마다 발밑 표시를 찍은 것이라, 새 칸 크기로 다시 찍는다.
  writeShadowMarker(art.full, path.join(out, 'Walk-Shadow.png'), frameWidth, frameHeight, built.frames);
  // 그림 한 장으로 다시 지었으니 팩이 남겨 둔 옛 시트(공격·기절 등)는 치운다.
  pruneUnusedSheets(out, built.xml);
  entry.available = true;
  entry.faintAnim = faintAnimOf(built.xml);
  entry.extraAnims = [];
  credits +=
    `\n[sprite/${entry.spritePath}]\n` +
    `그림: 새로 준비한 걸음 그림 한 장(자료/sprite/${spriteRelative(art.full)})으로 다시 지음. ` +
    `칸 ${frameWidth}×${frameHeight} (${built.frames}프레임, ${built.note}) 을 그대로 써서 예전보다 크게 보임. ` +
    `나머지 모션(Attack·Hurt·Idle·Faint)은 그 한 장을 가리키게 해서 그림을 늘리지 않음.${fixNote}\n`;
  // 이로치 준비 시트도 그 그림 크기 그대로 다시 짓는다.
  const shinyArt = pickMegaWalkArt(entry.no, formKey, true);
  if (shinyArt && isSoloSheet(shinyArt.full)) {
    const shinyBuilt = oneSheetAnimData(shinyArt.full, referenceXml);
    if (shinyBuilt) {
      entry.shiny = writeOneSheetShiny(entry, shinyArt, referenceXml, null, {
        built: shinyBuilt,
        makeShadow: true,
      });
      if (entry.shiny) walkSheetShinyForms.push(`${entry.no}(${entry.en})`);
    }
  }
  grownMegaDone.push(`${entry.no}(${entry.en}) ${frameWidth}×${frameHeight}${fixNote ? ` —${fixNote}` : ''}`);
  return null;
}

// ---- 새로 넣어 둔 걸음 그림 한 장으로 출전시키기 ----
// 팩(모션마다 시트가 따로 있는 것)이 아니라 걸음 그림 한 장(Walk-Anim.png)만 넣어 둔 포켓몬이 있다
// (자료/sprite/0514/Walk-Anim.png 같이). 그런 포켓몬은 그 한 장을 모든 모션의 그림으로 삼아
// 출전시킨다 (모션으로 처리) — 메가 폴더에 준비해 둔 그림 한 장과 같은 방식이다.
// 격자·지속시간·그림자는 같은 번호의 기본 폼이 있으면 그것을 빌리고, 없으면 그림을 분석해 정한다.

/**
 * 폴더 안의 걸음 그림 한 장 (Walk-Anim.png / Wake-Anim.png).
 * @param {boolean} evenInPack 팩이 든 폴더도 볼지. 팩의 걸음 그림은 팩에 딸린 것이라서(모션마다 시트가 따로)
 *   한 장으로 모션을 짓는 데 쓸 수 없다. 번호 폴더는 팩이면서 그 폴더에 따로 넣어 둔 그림일 수 있어서 본다
 *   (가라르메더 ← 자료/sprite/0618/Walk-Anim.png).
 */
function soloWalkFile(dir, evenInPack = false) {
  if (!fs.existsSync(dir)) return null;
  if (!evenInPack && fs.existsSync(path.join(dir, 'AnimData.xml'))) return null;
  for (const file of ['Walk-Anim.png', 'Wake-Anim.png']) {
    const full = path.join(dir, file);
    if (fs.existsSync(full)) return { file, full };
  }
  return null;
}

/**
 * 이 모습의 걸음 그림 한 장(팩이 아니라 따로 넣어 둔 그림)을 찾는다. 트래커가 가리키는 폴더를 먼저 보고
 * (자료/sprite/0514, 자료/sprite/0618/0001), 그 폴더가 없으면 번호 폴더를 본다 (가라르메더 ← 자료/sprite/0618).
 * 번호 폴더가 기본 폼의 팩이면 걸음 모션이 없는 팩일 때만 본다 (그 팩의 그림은 다른 모습의 그림이라서).
 * @returns {{anim: {file: string, full: string}, shiny: {file: string, full: string}|null}|null}
 */
function baseWalkSheetArt(entry) {
  const dir = entry.spritePath ? spriteDir(...entry.spritePath.split('/')) : null;
  if (!dir) return null;
  const anim = soloWalkFile(dir);
  if (anim) return { anim, shiny: soloWalkFile(path.join(dir, 'shiny')) };
  if (entry.spritePath === entry.no) return null;
  const noDir = spriteDir(entry.no);
  const noXmlFile = path.join(noDir, 'AnimData.xml');
  if (fs.existsSync(noXmlFile) && walkGridOf(fs.readFileSync(noXmlFile, 'utf8'))) return null;
  const noArt = soloWalkFile(noDir, true);
  if (!noArt) return null;
  return { anim: noArt, shiny: soloWalkFile(path.join(noDir, 'shiny'), true) };
}

/** 이로치를 놓을 자리 (자료의 이로치 자리와 같은 꼴): 기본 폼은 <번호>/0000/0001, 폼은 <폼>/0001. */
function oneSheetShinyPath(entry) {
  return entry.spritePath === entry.no ? `${entry.spritePath}/0000/0001` : `${entry.spritePath}/0001`;
}

/**
 * 걸음 그림 한 장으로 이 모습을 출전시킨다. 팩이 없거나 모션이 모자란 모습도 그림 한 장만 있으면
 * 이 길로 나온다. 같은 번호의 기본 폼 AnimData 가 격자·그림자까지 맞으면 그걸 빌리고(모션마다 시트가
 * 따로인 폼이라야 그림 한 장을 빌릴 수 있다), 없으면 그림을 분석해 격자를 정하고 그림자 시트를
 * 그림에 맞춰 만든다. 이로치도 같은 자리에 걸음 그림 한 장만 놓아 두었으면 같은 방식으로 만든다.
 * @returns {string|null} 만들었으면 null, 못 만들었으면 그 까닭
 */
function collectBaseWalkSheetForm(entry) {
  const art = baseWalkSheetArt(entry);
  if (!art) return '준비된 걸음 그림 없음';
  const image = pngSize(art.anim.full);
  // 견줄 대상(같은 번호의 기본 폼)의 격자에 이 그림이 맞으면 그 격자·지속시간·그림자를 그대로 쓴다.
  const reference = referenceForm(entry.no, entry.spritePath);
  const grid = reference ? walkGridOf(reference.xml) : null;
  const fits =
    grid && image.width === grid.frameWidth * grid.durations.length && image.height === grid.frameHeight * 8
      ? reference
      : null;
  const built = oneSheetAnimData(art.anim.full, fits?.xml ?? null);
  if (!built) return '걸음 그림의 격자를 못 정함';
  const out = path.join(OUT, 'sprite', entry.spritePath);
  writeExact(path.join(out, 'AnimData.xml'), Buffer.from(built.xml));
  copyExact(art.anim.full, path.join(out, 'Walk-Anim.png'));
  // 그림자: 견줄 대상의 그림자를 그대로 쓰거나, 없으면 그림에 맞춰 발밑 표시를 찍어 만든다.
  const shadowOut = path.join(out, 'Walk-Shadow.png');
  if (fits) copyExact(fits.shadow, shadowOut);
  else {
    const cell = walkGridOf(built.xml);
    writeShadowMarker(art.anim.full, shadowOut, cell.frameWidth, cell.frameHeight, built.frames);
  }
  // 걸음 그림 한 장으로 지었으니 예전에 쓰던 시트(팩이 남겨 둔 것)는 치운다.
  pruneUnusedSheets(out, built.xml);
  entry.available = true;
  entry.faintAnim = faintAnimOf(built.xml);
  entry.extraAnims = [];
  credits +=
    `\n[sprite/${entry.spritePath}]\n` +
    `그림: 따로 넣어 둔 걸음 그림 한 장(자료/sprite/${spriteRelative(art.anim.full)})을 그대로 씀. ` +
    `나머지 모션(Attack·Hurt·Idle·Faint)은 그 한 장을 가리키게 해서 그림을 늘리지 않음. ` +
    `격자(${built.frames}프레임, ${built.note})` +
    (fits
      ? `·그림자 크기는 기본 폼(sprite/${spriteRelative(fits.dir)}) 정의를 그대로 씀.\n`
      : `·그림자는 그림에 맞춰 발밑 표시(그림자 시트)를 찍어 만듦.\n`);
  walkSheetBase.push(`${entry.no}(${entry.en})`);
  if (art.shiny && sameSize(art.shiny.full, art.anim.full)) {
    const shiny = writeOneSheetShiny(entry, art.shiny, fits?.xml ?? null, shadowOut, {
      path: oneSheetShinyPath(entry),
      portrait: true,
    });
    if (shiny) {
      entry.shiny = shiny;
      walkSheetBaseShiny.push(`${entry.no}(${entry.en})`);
    }
  }
  return null;
}

// ---- 성별에 따라 다른 그림 (암컷) ----
// PMD 배포판은 암수 그림이 다른 포켓몬의 암컷 그림을 폼 이름이 'Female'(또는 'Female_Alternate')인 자리에
// 둔다. 그 자리의 조상 폼 이름이 'Shiny' 면 이로치 암컷 그림이다. 자료에 직접 'female' 폴더를 만들어 넣어 둔
// 포켓몬(화염레오 0668)은 그 폴더 아래 그림을 차례로 일반 색 암컷·이로치 암컷으로 본다. 수컷은 기본 그림을
// 그대로 쓴다 — 따로 넣어 둔 'male' 폴더도 그 자리를 대신한 것이라 기본 그림과 같은 그림이다.

/**
 * tracker 폼 중 이름이 Female 인 폴더를 모은다. 이로치 자리(조상 폼 이름에 'Shiny' 가 있는 자리)의 것인지도 본다.
 * @param {string} base 이 포켓몬의 그림 자리 (자료/sprite 기준 상대 경로)
 * @returns {{path: string, shiny: boolean}[]}
 */
function trackedFemaleFolders(base) {
  const found = [];
  (function walk(node, at, shinyAbove) {
    for (const [key, child] of Object.entries(node.subgroups ?? {})) {
      const name = child.name ?? '';
      const childPath = `${at}/${key}`;
      const shiny = shinyAbove || /shiny/i.test(name);
      // Female 이라 적힌 자리에서 멈춘다 (그 안에 또 암컷 그림이 있는 경우는 없다).
      if (/female/i.test(name)) {
        if (baseArtUsable(childPath)) found.push({ path: childPath, shiny });
        continue;
      }
      walk(child, childPath, shiny);
    }
  })(trackerAt(base) ?? { subgroups: {} }, base, false);
  return found;
}

/**
 * 자료에 직접 만들어 둔 암컷 그림 폴더 (자료/sprite/<그림 자리>/female) 아래에서 쓸 수 있는 그림을 모은다.
 * tracker 자리(0000/0000/0002)를 대신해 만든 폴더라서 차례로 일반 색 암컷·이로치 암컷으로 본다.
 * @returns {string[]} 폴더 이름 순 (그래서 0000 이 0001 보다 앞선다)
 */
function directFemaleFolders(base) {
  const start = `${base}/female`;
  if (!fs.existsSync(spriteDir(...start.split('/')))) return [];
  const found = [];
  (function walk(at, depth) {
    if (depth > 0 && baseArtUsable(at)) {
      found.push(at);
      return;
    }
    if (depth >= 3) return;
    for (const entry of fs.readdirSync(spriteDir(...at.split('/')), { withFileTypes: true })) {
      if (entry.isDirectory() && !/^shiny$/i.test(entry.name)) walk(`${at}/${entry.name}`, depth + 1);
    }
  })(start, 0);
  return found.sort();
}

/** 이 포켓몬의 암컷 그림 자리 (tracker 폼을 먼저 보고, 없으면 자료에 직접 만들어 둔 female 폴더를 본다). */
function findFemaleArt(base) {
  const tracked = trackedFemaleFolders(base);
  if (tracked.length > 0) {
    return {
      normal: tracked.find((one) => !one.shiny)?.path ?? null,
      shiny: tracked.find((one) => one.shiny)?.path ?? null,
    };
  }
  const direct = directFemaleFolders(base);
  return { normal: direct[0] ?? null, shiny: direct[1] ?? null };
}

/**
 * 얼굴(초상화)이 있는 자리. 그림 자리와 얼굴 자리가 같은 것이 보통이지만, 자료에 직접 만들어 둔 female
 * 폴더처럼 tracker 자리를 대신한 폴더에는 얼굴이 원래 자리에 남아 있다 (sprite/0668/female/0000/0002 ←
 * portrait/0668/0000/0000/0002). 그때는 꼬리 경로(0000/0002)가 같은 얼굴 폴더를 찾는다.
 * @returns {string|null} 자료/portrait 기준 상대 경로
 */
function portraitFolderOf(spritePath) {
  if (!spritePath) return null;
  if (fs.existsSync(path.join(SRC, 'portrait', spritePath, 'Normal.png'))) return spritePath;
  const parts = spritePath.split('/');
  const at = parts.indexOf('female');
  if (at < 0 || at === parts.length - 1) return null;
  const tail = parts.slice(at + 1);
  const base = parts.slice(0, at).join('/');
  const found = [];
  (function walk(dir, rel, depth) {
    if (depth > 4) return;
    const here = rel.split('/');
    if (tail.every((part, i) => here[here.length - tail.length + i] === part)) {
      if (fs.existsSync(path.join(dir, 'Normal.png'))) found.push(rel);
      return;
    }
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) walk(path.join(dir, entry.name), `${rel}/${entry.name}`, depth + 1);
    }
  })(path.join(SRC, 'portrait', base), base, 0);
  return found.sort((a, b) => a.split('/').length - b.split('/').length)[0] ?? null;
}

/**
 * 암컷 그림을 게임이 읽을 자리로 옮긴다. 팩이면 모자란 모션을 있는 그림으로 빌려 채우고(그림은 늘지 않는다),
 * 걸음 그림 한 장만 있으면 그 한 장으로 모션을 짓는다 (기본 그림과 같은 방식). 초상화도 함께 복사한다.
 * @param {string} spritePath 자료/sprite 기준 상대 경로
 * @param {string} base 이 포켓몬의 기본 그림 자리 (걸음 그림 한 장일 때 격자를 견줄 대상)
 * @param {string} key roster 항목의 키 (초상화 파일 이름)
 * @param {{portraitRoot: string, artRoot: 'sprite'|'sprite-shiny'}} where 초상화·그림을 놓을 자리
 *   (이로치 암컷은 sprite-shiny 에 놓아 다른 이로치 그림과 같은 곳에 모은다)
 * @returns {{sprite: string, faintAnim: string|null, extraAnims: string[], portrait: boolean}|null}
 */
function writeFemaleArt(spritePath, base, key, where) {
  const dir = spriteDir(...spritePath.split('/'));
  const face = portraitFolderOf(spritePath);
  const portrait = Boolean(
    face &&
      copyExact(path.join(SRC, 'portrait', face, 'Normal.png'), path.join(OUT, where.portraitRoot, `${key}.png`)),
  );
  const xmlFile = path.join(dir, 'AnimData.xml');
  if (fs.existsSync(xmlFile)) {
    const lent = lendMotions(fs.readFileSync(xmlFile, 'utf8'), dir, LENT_MOTIONS);
    const hasSheets = (anim) => hasSheetIn(lent.xml, dir, anim);
    if (!REQUIRED.every(hasSheets)) return null;
    const sheets = copyPackSheets(dir, spritePath, lent.xml, lent.lent.length > 0, where.artRoot);
    return { sprite: spritePath, portrait, ...sheets };
  }
  // 걸음 그림 한 장만 넣어 둔 폴더: 그 한 장으로 모션을 짓는다.
  const walk = soloWalkFile(dir);
  if (!walk) return null;
  const referenceFile = path.join(spriteDir(...base.split('/')), 'AnimData.xml');
  const built = oneSheetAnimData(
    walk.full,
    fs.existsSync(referenceFile) ? fs.readFileSync(referenceFile, 'utf8') : null,
  );
  if (!built) return null;
  const out = path.join(OUT, where.artRoot, spritePath);
  writeExact(path.join(out, 'AnimData.xml'), Buffer.from(built.xml));
  copyExact(walk.full, path.join(out, 'Walk-Anim.png'));
  const cell = walkGridOf(built.xml);
  writeShadowMarker(walk.full, path.join(out, 'Walk-Shadow.png'), cell.frameWidth, cell.frameHeight, built.frames);
  return { sprite: spritePath, faintAnim: faintAnimOf(built.xml), extraAnims: [], portrait };
}

/** 이 포켓몬의 암컷 그림(일반 색·이로치)을 옮기고, 옮긴 것을 roster 항목에 적는다. */
function collectFemaleArt(entry, base) {
  if (!base) return;
  const found = findFemaleArt(base);
  if (!found.normal && !found.shiny) return;
  entry.female = found.normal
    ? writeFemaleArt(found.normal, base, entry.key, { portraitRoot: 'portrait-female', artRoot: 'sprite' })
    : null;
  entry.femaleShiny = found.shiny
    ? writeFemaleArt(found.shiny, base, entry.key, { portraitRoot: 'portrait-shiny-female', artRoot: 'sprite-shiny' })
    : null;
  const done = [entry.female ? '일반 색' : null, entry.femaleShiny ? '이로치' : null].filter(Boolean);
  if (done.length === 0) {
    femaleArtSkipped.push(`${entry.no}(${entry.en}): ${found.normal ?? found.shiny}`);
    return;
  }
  const used = entry.female ?? entry.femaleShiny;
  const at = `${spriteRelative(spriteDir(...used.sprite.split('/')))}/`;
  femaleArt.push(`${entry.no}(${entry.en}) ${done.join('·')}`);
  credits +=
    `\n[${entry.female ? 'sprite' : 'sprite-shiny'}/${used.sprite}]\n` +
    `암컷 그림: 자료/sprite/${at} 를 그대로 씀. 수컷은 기본 그림(sprite/${entry.spritePath})을 쓴다. ` +
    `성별은 게임이 종별 성비로 뽑는다 (src/game/gender.ts).\n`;
}

/**
 * 준비된 시트를 고른다. 시트 이름이 일반판과 다를 수 있어(Wake-Anim.png, Walk-Anim-x.png)
 * 그림 크기로 먼저 맞춰 보고, 크기가 같은 것이 여럿이면(리자몽 X·Y 처럼) 폼 이름의 접미사가 같은 것을 쓴다.
 * 크기가 다르면 그 시트는 일반판의 모션 정보(칸 크기·프레임 수)로 그릴 수 없어서 쓰지 않는다.
 * @returns {{path: string|null, file: string|null, reason: string|null}} 못 고르면 까닭을 reason 에 적는다
 */
function findStagedSheet(list, dir, sheet, formKey, loose = false) {
  const walk = path.join(dir, `${sheet}-Anim.png`);
  if (list.length === 0 || !fs.existsSync(walk)) return { path: null, file: null, reason: '준비된 시트 없음' };
  const size = PNG.sync.read(fs.readFileSync(walk));
  // loose 면 크기가 달라도 고른다 (새 그래픽으로 칸 크기가 바뀐 경우 — 부르는 쪽이 격자를 다시 짓는다).
  const fit = loose
    ? list
    : list.filter(({ full }) => {
        const image = PNG.sync.read(fs.readFileSync(full));
        return image.width === size.width && image.height === size.height;
      });
  if (fit.length === 0) return { path: null, file: null, reason: '걸음 그림 크기가 일반판과 다름' };
  const parts = formKey.split('_');
  const last = parts[parts.length - 1];
  const suffix = parts.length > 1 && /^[a-z]$/i.test(last) ? `-${last.toLowerCase()}` : '';
  const named = (file) => file.toLowerCase() === `${sheet}-Anim${suffix}.png`.toLowerCase();
  // 접미사가 있는 폼인데 맞는 시트가 없으면 다른 폼(X·Y·Z)의 시트를 잘못 쓸 수 있으므로 쓰지 않는다.
  const pick = fit.find(({ file }) => named(file)) ?? (suffix ? null : fit[0]);
  if (!pick) return { path: null, file: null, reason: '폼(X·Y·Z)에 맞는 시트가 없음' };
  return { path: pick.full, file: pick.file, reason: null };
}

/** 메가진화한 모습의 이로치 준비 시트 (메가 폴더 안 shiny 폴더 밑). */
function findStagedMegaShiny(no, dir, sheet, formKey) {
  return findStagedSheet(stagedMegaSheetList(no, true), dir, sheet, formKey);
}

/**
 * 메가진화한 모습의 일반 색 준비 시트 (메가 폴더 안, shiny 폴더 밖).
 * 팩 안의 그림 대신 이 그림을 쓴다: 그림 한 장만 갈아 끼우려고 따로 놓아 둔 것이라서,
 * 그 그림만 고치면 게임에 나오는 그림이 바뀐다.
 */
function findStagedMegaNormal(no, dir, sheet, formKey, loose = false) {
  return findStagedSheet(stagedMegaSheetList(no, false), dir, sheet, formKey, loose);
}

/** 이로치 초상화(자료/portrait/<스프라이트 경로>/0001/Normal.png)를 복사한다. 없으면 false. */
function copyShinyPortrait(entry) {
  return copyExact(
    path.join(SRC, 'portrait', entry.spritePath, '0001', 'Normal.png'),
    path.join(OUT, 'portrait-shiny', `${entry.key}.png`),
  );
}

/**
 * 준비된 시트로 이로치 팩을 만든다. 그림만 이로치 시트로 바꾸고 모션 정보(AnimData)와 그림자는
 * 일반판 것을 그대로 쓴다. 걸음 그림 한 장으로 다른 모션까지 대신하는 팩이라야 이렇게 바꿀 수 있다
 * (그런 팩은 이로치도 같은 모션 구성을 갖게 되어 게임이 읽을 시트가 모두 갖춰진다).
 * @returns 이로치 스프라이트 정보 (roster.json·mega.json 에 적는 꼴)
 */
function collectStagedMegaShiny(entry, dir, sheet, staged) {
  const shinyPath = `${entry.spritePath}/0001`;
  const out = path.join(OUT, 'sprite-shiny', shinyPath);
  copyExact(path.join(dir, 'AnimData.xml'), path.join(out, 'AnimData.xml'));
  copyExact(path.join(dir, `${sheet}-Shadow.png`), path.join(out, `${sheet}-Shadow.png`));
  copyExact(staged.path, path.join(out, `${sheet}-Anim.png`));
  // 걸음 그림 한 장으로 지었으니 예전에 쓰던 시트는 치운다.
  pruneUnusedSheets(out, fs.readFileSync(path.join(dir, 'AnimData.xml'), 'utf8'));
  credits +=
    `\n[sprite-shiny/${shinyPath}]\n` +
    `이로치 그림: 따로 준비한 시트(자료/sprite/${spriteRelative(staged.path)})를 그대로 씀. ` +
    `그림자·모션 정보는 일반판(sprite/${entry.spritePath})과 같다.\n`;
  return {
    sprite: shinyPath,
    faintAnim: entry.faintAnim,
    extraAnims: entry.extraAnims,
    // 준비한 시트에는 이로치 초상화가 따로 없어서 비워 둔다 (게임은 일반 초상화를 그대로 쓴다).
    portrait: false,
  };
}

/**
 * 메가 폴더 팩 옆에 통째로 놓아 둔 이로치 팩(자료/sprite/<번호>/mega/<폼>/shiny)을 이로치로 쓴다.
 * 팩이라서 모션 구성이 같고, 그림자·모션 정보도 그 팩 것을 그대로 쓴다. 게임이 읽을 자리는 다른
 * 준비 시트와 같게 둔다 (sprite-shiny/<스프라이트 경로>/0001).
 */
function collectMegaShinyPack(entry, normalDir, shinyPack) {
  const shinyPath = `${entry.spritePath}/0001`;
  const out = path.join(OUT, 'sprite-shiny', shinyPath);
  const normalXmlFile = path.join(normalDir, 'AnimData.xml');
  const filled = fillMissingMotions(
    fs.readFileSync(path.join(shinyPack, 'AnimData.xml'), 'utf8'),
    fs.existsSync(normalXmlFile) ? fs.readFileSync(normalXmlFile, 'utf8') : '',
  );
  const xml = filled.xml;
  const hasSheets = (anim) => {
    const sheet = resolveSheet(xml, anim);
    return (
      sheet !== null &&
      fs.existsSync(path.join(shinyPack, `${sheet}-Anim.png`)) &&
      fs.existsSync(path.join(shinyPack, `${sheet}-Shadow.png`))
    );
  };
  if (REQUIRED.some((anim) => !hasSheets(anim))) return null;
  const faintAnim = FAINT_CANDIDATES.find(hasSheets) ?? null;
  const extraAnims = OPTIONAL.filter(hasSheets);
  // 모션을 채워 넣었을 수 있어서 파일을 그대로 옮기지 않고 내용을 적는다.
  writeExact(path.join(out, 'AnimData.xml'), Buffer.from(xml));
  for (const anim of new Set([...REQUIRED, faintAnim, ...extraAnims])) {
    const sheet = resolveSheet(xml, anim);
    for (const kind of ['Anim', 'Shadow']) {
      copyExact(path.join(shinyPack, `${sheet}-${kind}.png`), path.join(out, `${sheet}-${kind}.png`));
    }
  }
  const creditFile = path.join(shinyPack, 'credits.txt');
  if (fs.existsSync(creditFile)) {
    credits += `\n[sprite-shiny/${shinyPath}]\n${fs.readFileSync(creditFile, 'utf8').trim()}\n`;
  }
  credits +=
    `\n[sprite-shiny/${shinyPath}]\n` +
    `이로치 그림·모션: 메가 폴더의 팩(자료/sprite/${spriteRelative(shinyPack)})을 그대로 씀.\n`;
  return {
    sprite: shinyPath,
    faintAnim,
    extraAnims,
    portrait: copyShinyPortrait(entry),
  };
}

// ---- 맵(배틀장) ----
// 자료/맵/<이름>.png 한 장이 맵 하나다 (그림 파일 이름이 곧 맵 키). 이름은 한글이나 띄어쓰기여도 되고,
// 그 이름이 그대로 게임에 보이는 이름이 된다 (map-settings.json 에 ko 를 적어 두면 그 값이 우선).
// 경로에 못 쓰는 글자만 막는다 (isMapKey).
// 그림 크기가 곧 맵 크기가 되고, 이동 범위(박스 밖은 벽)와 카메라 기본 배율은 scripts/map-settings.json
// 에서 읽는다 (개발자 모드 '맵' 탭에서 눈으로 보며 고치면 그 파일에 저장된다).
// 설정이 없는 맵은 기본값으로 채우고, 채운 값을 다시 그 파일에 적어 준다 — 손으로 고칠 자리가 한 곳에 모이게.
const MAP_SRC = path.join(SRC, '맵');
// 맵 폴더가 아직 없으면 옛 자리(자료/배경)의 그림을 맵으로 쓴다.
const MAP_FALLBACK_SRC = path.join(SRC, '배경');
const MAP_OUT = path.join(OUT, 'map');
const MAP_SETTINGS = path.join(ROOT, 'scripts', 'map-settings.json');
// 설정이 없는 맵의 기본값. src/config.ts 의 DEFAULT_FIELD(1536×1024 기준)와 CAMERA.viewFraction 과
// 같은 값이고, 이동 범위는 그림 크기에 맞춰 비례해서 늘린다.
const DEFAULT_FIELD_RATIO = { left: 110 / 1536, top: 95 / 1024, right: 1426 / 1536, bottom: 925 / 1024 };
const DEFAULT_VIEW_FRACTION = 0.7;
// 맵 키 = 그림 파일 이름이라 경로에 못 쓰는 문자만 막는다. 한글·띄어쓰기도 되고, 영문은 소문자로 맞춘다.
// 게임은 그림 주소를 인코딩해서 읽으므로 한글·띄어쓰기 이름도 그대로 열린다 (src/game/maps.ts).
// vite.config.ts 도 같은 규칙으로 저장 요청을 거른다.
const MAP_KEY_BAD = /[/\\:*?"<>|\u0000-\u001f]/;
const MAP_KEY_MAX = 60;

/** 이 이름을 맵 키(그림 파일 이름)로 쓸 수 있는지. 앞뒤 공백·맨 앞 점(숨김 파일)·경로 문자를 막는다 */
function isMapKey(key) {
  return (
    key.length > 0 &&
    key.length <= MAP_KEY_MAX &&
    key.trim() === key &&
    !key.startsWith('.') &&
    !MAP_KEY_BAD.test(key)
  );
}

/**
 * 저장해 둔 이동 범위를 그림 안으로 맞춘다. 그림을 갈아 끼워 크기가 바뀌면(1536×1024 → 1299×1211 처럼)
 * 옛 범위가 그림 밖으로 나갈 수 있는데, 못 가는 곳을 알려 주는 박스가 그림 밖까지 가면 배경이 없는 자리를
 * 걸어 다니게 된다. 잘라 낸 자리는 알려 주고(아래), 개발자 모드 '맵' 탭에서 다시 잡으면 된다.
 */
function fitField(field, size) {
  return {
    left: Math.max(0, Math.min(field.left, size.width - 1)),
    top: Math.max(0, Math.min(field.top, size.height - 1)),
    right: Math.max(1, Math.min(field.right, size.width)),
    bottom: Math.max(1, Math.min(field.bottom, size.height)),
  };
}

/** 폴더 안의 맵 그림 (파일 이름에서 맵 키를 만든다). 이름 규칙에 맞지 않는 그림은 알리고 건너뛴다. */
function mapPictures(dir) {
  if (!fs.existsSync(dir)) return [];
  const found = [];
  for (const file of fs.readdirSync(dir).sort()) {
    if (!file.toLowerCase().endsWith('.png')) continue;
    // 한글은 자모가 나뉜 꼴(NFD)로 저장될 수 있어 NFC 로 맞춘다 (맥에서 만든 폴더).
    const key = path.basename(file, path.extname(file)).normalize('NFC').toLowerCase();
    if (!isMapKey(key)) {
      console.log(`맵 이름으로 쓸 수 없는 글자가 있습니다 (건너뜀): ${file}`);
      continue;
    }
    found.push({ key, file: path.join(dir, file) });
  }
  return found;
}

const mapSettings = fs.existsSync(MAP_SETTINGS) ? JSON.parse(fs.readFileSync(MAP_SETTINGS, 'utf8')) : {};
let pictures = mapPictures(MAP_SRC);
if (pictures.length === 0) pictures = mapPictures(MAP_FALLBACK_SRC);
const settingsMaps = {};
const mapList = [];
for (const { key, file } of pictures) {
  const saved = mapSettings.maps?.[key] ?? {};
  const size = PNG.sync.read(fs.readFileSync(file));
  // 저장해 둔 범위가 그림 밖으로 나가 있으면(그림을 갈아 끼운 경우) 그림 안으로 맞추고 알린다.
  const savedField = saved.field ? fitField(saved.field, size) : null;
  if (savedField && JSON.stringify(savedField) !== JSON.stringify(saved.field)) {
    console.log(
      `맵 ${key}: 이동 범위가 그림(${size.width}×${size.height}) 밖으로 나가 있어 안으로 맞췄습니다 ` +
        '— 개발자 모드(F2) 맵 탭에서 다시 잡아 주세요',
    );
  }
  const field = savedField ?? {
    left: Math.round(size.width * DEFAULT_FIELD_RATIO.left),
    top: Math.round(size.height * DEFAULT_FIELD_RATIO.top),
    right: Math.round(size.width * DEFAULT_FIELD_RATIO.right),
    bottom: Math.round(size.height * DEFAULT_FIELD_RATIO.bottom),
  };
  // 게임에 보이는 이름: 설정에 적어 둔 이름이 있으면 그것을, 없으면 그림 파일 이름을 그대로 쓴다
  // (그래서 자료/맵/야간 투기장.png 로 넣으면 게임에도 '야간 투기장'으로 뜬다).
  const entry = {
    ko: saved.ko ?? key,
    field,
    viewFraction: saved.viewFraction ?? DEFAULT_VIEW_FRACTION,
  };
  settingsMaps[key] = entry;
  mapList.push({
    key,
    ko: entry.ko,
    width: size.width,
    height: size.height,
    field,
    viewFraction: entry.viewFraction,
  });
  copyExact(file, path.join(MAP_OUT, `${key}.png`));
}
// 자료에서 뺀 맵의 옛 그림은 치운다 (게임은 maps.json 에 있는 맵만 읽는다).
for (const file of fs.existsSync(MAP_OUT) ? fs.readdirSync(MAP_OUT) : []) {
  if (!file.endsWith('.png') || mapList.some((map) => `${map.key}.png` === file)) continue;
  fs.unlinkSync(path.join(MAP_OUT, file));
}
mapSettings.maps = settingsMaps;
fs.mkdirSync(MAP_OUT, { recursive: true });
fs.writeFileSync(MAP_SETTINGS, `${JSON.stringify(mapSettings, null, 2)}\n`);
fs.writeFileSync(path.join(MAP_OUT, 'maps.json'), JSON.stringify({ maps: mapList }));

copy(path.join(SRC, 'LICENSE.md'), path.join(OUT, 'LICENSE.md'));

// ---- 배틀 HUD (자료/patch code/HP bar patch 의 pokemon-hud-kit) ----
// 위쪽 좌/우 HUD 의 테두리·HP 바 조각·몬스터볼·타입 뱃지 그림과 픽셀 글꼴을 게임이 읽을 자리로 옮긴다.
// 1x(원본 픽셀)만 쓴다. 2x 는 같은 그림을 2배로 늘려 둔 것이라, 화면에서는 CSS 9-slice 가 정수 2배로 만든다.
const HUD_KIT = path.join(SRC, 'patch code', 'HP bar patch', 'pokemon-hud-kit', 'pokemon-hud-kit');
const HUD_SRC = path.join(HUD_KIT, 'assets', '1x');
const HUD_OUT = path.join(OUT, 'hud');
const hudArt = fs.existsSync(HUD_SRC)
  ? fs.readdirSync(HUD_SRC).filter((file) => file.endsWith('.png'))
  : [];
for (const file of hudArt) copy(path.join(HUD_SRC, file), path.join(HUD_OUT, '1x', file));
// HUD·연출 글자는 Galmuri 픽셀 글꼴과 Black Han Sans 만 쓴다 (둘 다 SIL OFL 1.1).
// 고지를 위해 라이선스 파일도 함께 옮긴다.
for (const file of [
  'Galmuri11-Bold.woff2',
  // 긴 설명 글용 기본 굵기 (index.html --font-text)
  'Galmuri9.woff2',
  'GalmuriMono9.woff2',
  'BlackHanSans.woff2',
  'LICENSE.txt',
  'BlackHanSans-OFL.txt',
]) {
  copy(path.join(HUD_KIT, 'fonts', file), path.join(HUD_OUT, 'fonts', file));
}
// 로그인 배경·배틀 UI 리스킨(자료/ui/brave_ui_assets)·기술 버튼·스카이 메뉴 그림 (scripts/brave-ui.mjs)
console.log(`브레이브 UI 에셋 ${copyBraveUi(SRC, OUT)}개를 넣었습니다`);
if (hudArt.length === 0) {
  console.log('배틀 HUD 그림을 찾지 못했습니다 (자료/patch code/HP bar patch/pokemon-hud-kit)');
} else {
  const done = fs.existsSync(path.join(HUD_OUT, '1x')) ? fs.readdirSync(path.join(HUD_OUT, '1x')).length : 0;
  console.log(`배틀 HUD 그림 ${done}장과 Galmuri 글꼴을 public/assets/hud 에 넣었습니다`);
}

let credits =
  'Sprites and portraits: PMD SpriteCollab (http://sprites.pmdcollab.org/)\n' +
  'License: CC BY-NC 4.0 (https://creativecommons.org/licenses/by-nc/4.0/) - see LICENSE.md\n' +
  'Contributor IDs are listed per sprite below (name table: credit_names.txt in the source repository).\n' +
  // 배틀 HUD·연출 그림은 이 게임을 위해 새로 만든 것이라 위 스프라이트 라이선스와 상관없다.
  'Battle HUD art (자료/patch code/HP bar patch/pokemon-hud-kit): made for this project.\n' +
  'Battle HUD font: Galmuri by quiple (SIL Open Font License 1.1) - see hud/fonts/LICENSE.txt\n' +
  'Battle FX font: Black Han Sans (SIL Open Font License 1.1) - see hud/fonts/BlackHanSans-OFL.txt\n';

const roster = [];
const unavailable = [];
const noStats = [];
// 걸음 그림 한 장으로 모션을 채워 출전시킨 포켓몬 (팩이 없거나 모션이 모자랐던 포켓몬) / 그중 이로치까지 만든 것
const walkSheetBase = [];
const walkSheetBaseShiny = [];
// 기본 모습 그림이 번호 폴더가 아니라 폼 자리에 있어 그 폼 그림으로 출전시킨 포켓몬 (모으령 로밍폼 등)
const baseFormPacks = [];
const noData = [];
const learnsets = {};
// 진화해서 된 포켓몬의 도감번호 (목록 줄 끝의 '(…로부터 진화)' 표기). 첫 파트너 무작위 후보에서 뺀다.
const evolvedNos = new Set();
for (const line of readLines('포켓몬 목록.txt')) {
  const [no, ko, en] = line.split(' - ').map((part) => part.trim());
  if (line.includes('로부터 진화')) evolvedNos.add(no);
  const spritePath = findSpritePath(no, en);
  // 리전폼(가라르메더 등)이면 그 모습의 tracker 폼 폴더 이름. 초상화를 그 폼 자리에서 가져올 때 쓴다.
  const formKey = formFolderOf(no, en);
  const key = spritePath ? spritePath.replace('/', '-') : `${no}-${en}`;
  const dataId = DATA_ID_ALIASES[en] ?? toId(en);
  const data = pokemonData[dataId];
  if (!data || !learnsetData[dataId]) noData.push(`${no} ${ko} (${dataId})`);
  else learnsets[dataId] = learnsetData[dataId];
  const entry = {
    key,
    no,
    ko,
    en,
    // data/pokemon.json·learnsets.json 의 키
    dataId: data ? dataId : null,
    // 타입 (영문 키, types.json 참고)
    types: data?.types ?? [],
    // 가질 수 있는 특성 (abilities.json 의 키). slot: 0 = 기본, 1 = 두 번째, H = 숨겨진 특성
    abilities: [
      ...ABILITY_SLOTS.filter((slot) => abilityData[data?.abilities?.[slot]]).map((slot) => ({
        id: data.abilities[slot],
        slot,
      })),
      // 데이터의 특별 칸(S): 지가르데 스웜체인지만 두 번째 특성으로 고를 수 있게 한다 (2026-10-28 사용자, 폼 체인지)
      ...(SPECIAL_ABILITY_DATA_IDS.has(dataId) && abilityData[data?.abilities?.S] && !data?.abilities?.['1']
        ? [{ id: data.abilities.S, slot: '1' }]
        : []),
    ].sort((a, b) => ABILITY_SLOTS.indexOf(a.slot) - ABILITY_SLOTS.indexOf(b.slot)),
    // 종족값 [hp, atk, def, spa, spd, spe]. 종족값 파일에 없으면 null
    base: baseStats.get(en.toLowerCase()) ?? null,
    spritePath,
    portrait: false,
    // 이로치 스프라이트 정보 (없으면 null). 아래에서 채운다
    shiny: null,
    // 성별에 따라 그림이 다른 포켓몬의 암컷 그림 (없으면 null). 수컷은 기본 그림을 쓴다. 아래에서 채운다
    female: null,
    // 암컷 이로치 그림 (없으면 null)
    femaleShiny: null,
    // 성비: 알에서 암컷이 나올 확률(8분의 몇). -1 = 무성, 0 = 수컷만, 8 = 암컷만. 자료가 없으면 null
    genderRate: genderRates[dataId] ?? null,
    available: false,
    faintAnim: null,
    // OPTIONAL 중 이 포켓몬이 가진 애니메이션
    extraAnims: [],
  };
  roster.push(entry);
  if (!entry.base) noStats.push(`${no} ${ko}`);

  // 초상화: 폼 전용이 없으면 기본 폼의 것을 쓴다.
  const portraitOut = path.join(OUT, 'portrait', `${key}.png`);
  entry.portrait =
    (spritePath !== null &&
      copy(path.join(SRC, 'portrait', spritePath, 'Normal.png'), portraitOut)) ||
    // 자료에 직접 만들어 둔 리전폼 폴더(sprite/<번호>/region)는 얼굴이 tracker 폼 자리에 있다 (0052/0002/0001).
    (formKey !== null &&
      spritePath !== null &&
      spritePath.endsWith('/region') &&
      copy(path.join(SRC, 'portrait', no, formKey, 'Normal.png'), portraitOut)) ||
    copy(path.join(SRC, 'portrait', no, 'Normal.png'), portraitOut);

  const dir = spritePath && path.join(SRC, 'sprite', spritePath);
  const xmlFile = dir && path.join(dir, 'AnimData.xml');
  const hasXmlFile = Boolean(xmlFile && fs.existsSync(xmlFile));
  const rawXml = hasXmlFile ? fs.readFileSync(xmlFile, 'utf8') : '';
  // 피격·내지르기 그림이 없는 팩은 있는 그림(제자리·걸음)을 빌려 쓰게 한다. 그림 파일은 늘지 않는다.
  const lent = hasXmlFile ? lendMotions(rawXml, dir, LENT_MOTIONS) : { xml: rawXml, lent: [] };
  const xml = lent.xml;
  const hasSheets = (anim) => dir !== null && hasSheetIn(xml, dir, anim);

  const missing = REQUIRED.filter((anim) => !hasSheets(anim));
  if (!hasXmlFile || missing.length > 0) {
    // 팩이 없거나 모션이 모자란 모습도 걸음 그림 한 장을 넣어 두었으면 그 한 장으로 모션을 채워 출전시킨다.
    const walked = collectBaseWalkSheetForm(entry);
    if (walked === null) continue; // 그림 한 장으로 출전시켰다 (아래 팩 복사는 건너뛴다)
    // 걸음 그림이 아예 없는 것은 원래 까닭(스프라이트 없음·모션 없음)이 더 잘 맞으므로 그대로 적는다.
    const cause = hasXmlFile ? `${missing.join(', ')} 없음` : '스프라이트 없음';
    unavailable.push(`${no} ${ko}: ${walked === '준비된 걸음 그림 없음' ? cause : walked}`);
    continue;
  }
  entry.available = true;
  entry.faintAnim = FAINT_CANDIDATES.find(hasSheets);
  entry.extraAnims = OPTIONAL.filter(hasSheets);

  // 모션을 빌려 쓰게 했으면 파일을 그대로 옮기지 않고 고친 내용을 적는다 (copyPackSheets).
  copyPackSheets(dir, spritePath, xml, lent.lent.length > 0);

  const creditFile = path.join(dir, 'credits.txt');
  if (fs.existsSync(creditFile)) {
    credits += `\n[sprite/${spritePath}]\n${fs.readFileSync(creditFile, 'utf8').trim()}\n`;
  }
  if (lent.lent.length > 0) {
    credits +=
      `\n[sprite/${spritePath}]\n` +
      `모션 보강: 이 팩에 없던 ${lent.lent.join(', ')} 을(를) 있는 그림을 빌려 씀. ` +
      `게임이 맞은 방향으로 밀며 떠는·내지르는 연출을 얹어 준다 (그림은 새로 만들지 않는다).\n`;
    baseLentMotions.push(`${no}(${en}): ${lent.lent.join(', ')}`);
  }
  // 기본 모습 그림이 번호 폴더가 아니라 폼 자리에 있어 그 폼을 기본으로 쓴 경우 (findSpritePath 참고).
  if (spritePath !== no && !FORM_SUFFIXES.some(([suffix]) => en.toLowerCase().endsWith(suffix))) {
    credits +=
      `\n[sprite/${spritePath}]\n` +
      `그림: 번호 폴더(sprite/${no})에는 출전할 수 있는 그림이 없어서 tracker 폼 폴더를 기본 모습 그림으로 씀.\n`;
    baseFormPacks.push(`${no}(${en}) ← sprite/${spritePath}`);
  }

  // 이로치: 같은 폴더 안에 있으면 시트·초상화까지 복사한다.
  entry.shiny = collectShiny(entry, spritePath);
  // 성별에 따라 그림이 다른 포켓몬(피카츄·화염레오 등)은 암컷 그림도 게임이 읽을 자리로 옮긴다.
  collectFemaleArt(entry, spritePath);
}

const shinyCount = roster.filter((entry) => entry.shiny !== null).length;
const shinyPortraits = roster.filter((entry) => entry.shiny?.portrait).length;
console.log(`이로치 스프라이트 ${shinyCount} / ${roster.length}마리 (이로치 초상화 ${shinyPortraits})`);
const noShiny = roster
  .filter((entry) => entry.available && entry.shiny === null)
  .map((entry) => `${entry.no} ${entry.ko}`);
if (noShiny.length > 0) console.log(`이로치가 없어 일반 모습으로만 나오는 포켓몬 ${noShiny.length}마리: ${noShiny.join(', ')}`);
if (baseLentMotions.length > 0) {
  console.log(
    `모자란 피격·내지르기 모션을 있는 그림으로 채워 출전시킨 포켓몬 ${baseLentMotions.length}마리: ` +
      baseLentMotions.join(' '),
  );
}
if (femaleArt.length > 0) {
  console.log(`성별에 따라 암컷 그림이 따로 있는 포켓몬 ${femaleArt.length}마리: ${femaleArt.join(' ')}`);
}
if (femaleArtSkipped.length > 0) {
  console.log(
    `  암컷 그림 자리는 찾았지만 옮기지 못한 포켓몬 ${femaleArtSkipped.length}마리: ${femaleArtSkipped.join(' | ')}`,
  );
}
if (baseFormPacks.length > 0) {
  console.log(
    `기본 모습 그림이 폼 자리에만 있어 그 폼을 기본으로 쓴 포켓몬 ${baseFormPacks.length}마리: ` +
      baseFormPacks.join(' '),
  );
}
if (walkSheetBase.length > 0) {
  console.log(
    `걸음 그림 한 장으로 모션을 채워 출전시킨 포켓몬 ${walkSheetBase.length}마리: ${walkSheetBase.join(' ')}`,
  );
  if (walkSheetBaseShiny.length > 0) {
    console.log(
      `  그중 이로치까지 만든 포켓몬 ${walkSheetBaseShiny.length}마리: ${walkSheetBaseShiny.join(' ')}`,
    );
  }
}

fs.writeFileSync(path.join(OUT, 'roster.json'), JSON.stringify(roster));

// ---- 박스 아이콘 (자료/ui/pokemon box ui/regular·shiny, 68×56) ----
// 파일 이름은 영문 이름 슬러그(bulbasaur, rattata-alola, mr-mime …). roster 항목마다 en 으로 찾아
// assets/box/<regular|shiny>/<roster key>.png 로 굽고, 어느 key 에 아이콘이 있는지(암컷 그림 포함)를 data/box_icons.json 에 적는다.
// 슬러그가 맞지 않는 종은 BOX_ICON_ALIAS 로 잇는다 (냐스퍼·냐오닉스는 ♂/♀ 그림이 따로, 우라오스는 일격의 태세).
// 아이콘이 없는 key 는 게임이 초상화로 대신한다 (src/ui/boxScreen.ts boxIconUrl).
{
  const BOX_DIR = path.join(SRC, 'ui', 'pokemon box ui');
  const BOX_ICON_ALIAS = {
    espurr: { m: 'espurr-m', f: 'espurr-f' },
    meowstic: { m: 'meowstic-m', f: 'meowstic-f' },
    urshifu: { m: 'urshifu-single-strike' },
    // 합체한 버드렉스 (2026-10-29): 목록 이름은 Calyrex-ice/-shadow, 아이콘 파일은 calyrex-ice-rider/-shadow-rider (사용자가 준 아이콘과 같은 그림)
    'calyrex-ice': { m: 'calyrex-ice-rider' },
    'calyrex-shadow': { m: 'calyrex-shadow-rider' },
  };
  const boxSlug = (name) =>
    String(name ?? '')
      .toLowerCase()
      .replace(/♀/g, '-f')
      .replace(/♂/g, '-m')
      .replace(/[.'’:]/g, '')
      .replace(/é/g, 'e')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  if (fs.existsSync(path.join(BOX_DIR, 'regular'))) {
    const icons = {};
    let missing = 0;
    for (const entry of roster) {
      const slug = boxSlug(entry.en);
      const alias = BOX_ICON_ALIAS[slug];
      const base = alias?.m ?? slug;
      const regular = path.join(BOX_DIR, 'regular', `${base}.png`);
      if (!fs.existsSync(regular)) {
        missing++;
        continue;
      }
      copyExact(regular, path.join(OUT, 'box', 'regular', `${entry.key}.png`));
      const shiny = path.join(BOX_DIR, 'shiny', `${base}.png`);
      const hasShiny = fs.existsSync(shiny) && copyExact(shiny, path.join(OUT, 'box', 'shiny', `${entry.key}.png`));
      let female = false;
      if (alias?.f && fs.existsSync(path.join(BOX_DIR, 'regular', `${alias.f}.png`))) {
        copyExact(path.join(BOX_DIR, 'regular', `${alias.f}.png`), path.join(OUT, 'box', 'regular', `${entry.key}-f.png`));
        const fs2 = path.join(BOX_DIR, 'shiny', `${alias.f}.png`);
        if (fs.existsSync(fs2)) copyExact(fs2, path.join(OUT, 'box', 'shiny', `${entry.key}-f.png`));
        female = true;
      }
      icons[entry.key] = { shiny: Boolean(hasShiny), female };
    }
    writeExact(path.join(OUT, 'data', 'box_icons.json'), Buffer.from(JSON.stringify(icons)));
    console.log(`박스 아이콘 ${Object.keys(icons).length}개 (없는 것 ${missing}개는 초상화로 대신)`);
  }
}

// ---- 첫 파트너 (src/ui/starterScreen.ts) ----
// starters: 1~9세대 스타팅 포켓몬 [풀, 불꽃, 물] (roster key).
// randomPool: '나만의 포켓몬'으로 받을 수 있는 포켓몬 — 진화 전(목록에 '…로부터 진화' 표기 없음)이면서
// 전설·환상·울트라비스트가 아닌 종의 기본 모습(같은 번호의 첫 항목). 아기 포켓몬·패러독스는 들어간다.
const STARTERS = [
  ['0001', '0004', '0007'],
  ['0152', '0155', '0158'],
  ['0252', '0255', '0258'],
  ['0387', '0390', '0393'],
  ['0495', '0498', '0501'],
  ['0650', '0653', '0656'],
  ['0722', '0725', '0728'],
  ['0810', '0813', '0816'],
  ['0906', '0909', '0912'],
];
// 무작위 후보에서 빼는 종은 scripts/excluded-dex.mjs 의 EXCLUDED_FROM_WILD 를 쓴다.
const rosterKeys = new Set(roster.map((entry) => entry.key));
const missingStarters = STARTERS.flat().filter((key) => !rosterKeys.has(key));
if (missingStarters.length > 0) throw new Error(`스타팅 포켓몬이 목록에 없습니다: ${missingStarters.join(' ')}`);
const randomPool = [];
const seenNos = new Set();
for (const entry of roster) {
  if (seenNos.has(entry.no)) continue;
  seenNos.add(entry.no);
  if (!entry.available || evolvedNos.has(entry.no) || EXCLUDED_FROM_WILD.has(Number(entry.no))) continue;
  randomPool.push(entry.key);
}
fs.mkdirSync(path.join(OUT, 'data'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'data', 'starters.json'), JSON.stringify({ starters: STARTERS, randomPool }));
console.log(`첫 파트너: 스타팅 ${STARTERS.flat().length}마리, 무작위 후보 ${randomPool.length}마리`);

// ---- 경험치·레벨업 진화표 (src/game/exp.ts) ----
// PokeAPI 에서 한 번 받아 둔 scripts/pokemon-exp.json 을 게임이 읽는 곳으로 그대로 복사한다.
// 없으면 npm run fetch-exp 를 먼저 실행해야 한다 (인터넷 필요).
const EXP_SOURCE = path.join(ROOT, 'scripts', 'pokemon-exp.json');
if (!fs.existsSync(EXP_SOURCE)) {
  throw new Error('scripts/pokemon-exp.json 이 없습니다. 먼저 npm run fetch-exp 를 실행하세요.');
}
const expData = JSON.parse(fs.readFileSync(EXP_SOURCE, 'utf8'));
fs.writeFileSync(path.join(OUT, 'data', 'pokemon_exp.json'), JSON.stringify(expData));
console.log(
  `경험치표: 성장률 ${Object.keys(expData.growth ?? {}).length}종, 종족 ${Object.keys(expData.species ?? {}).length}종`,
);

// ---- 메가진화 ----
// 메가스톤의 megaEvolves 는 data/pokemon.json 의 키다 (예: charizardmegax -> Charizard-Mega-X).
// 그 이름에서 '-' 뒤(Mega_X)를 tracker 의 하위 그룹 이름과 그대로 맞춰 스프라이트 폴더를 찾는다.
// 이름을 맞춰야 한다: 같은 번호에 폼이 여럿이고(리자몽 X·Y, 앱솔 Z) 스프라이트가 없는 폼도 있어서
// (메가뮤츠X, 메가리자몽Y), 번호 순서로 짐작하면 엉뚱한 모습이 나온다.
const normName = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * 스프라이트 폴더에서 출전에 필요한 모션과 초상화를 복사한다. 갖추지 못했으면 그 이유를 돌려준다.
 * 메가 폴더(자료/sprite/<번호>/mega)에 팩이 통째로 있으면 그 팩을 소스로 쓴다: 팩을 옮겨 둔 모습이라
 * 원래 폴더가 비어 있을 수 있고(그때는 이 팩이라야 메가진화를 그릴 수 있다), 그림도 그 팩 것을 쓴다.
 * @param {{spritePath: string, no: string, key: string}} entry
 * @param {string} formKey 폼 이름 (Mega_Y 등). 메가 폴더에서 이 모습의 팩·시트를 찾는 데 쓴다
 * @param {{dir?: string, pack?: object|null}} source 실제로 쓴 소스(폴더·메가 폴더의 팩)를 적어 준다.
 *   이로치를 찾을 때 같은 자리를 보려고 쓴다
 */
function collectSprites(entry, formKey, source) {
  const { spritePath } = entry;
  const portraitOut = path.join(OUT, 'portrait', `${entry.key}.png`);
  entry.portrait = Boolean(
    (spritePath && copy(path.join(SRC, 'portrait', spritePath, 'Normal.png'), portraitOut)) ||
      copy(path.join(SRC, 'portrait', entry.no, 'Normal.png'), portraitOut),
  );
  if (!spritePath) return '스프라이트 없음';
  const ownDir = path.join(SRC, 'sprite', spritePath);
  const dirKey = spritePath.split('/')[1] ?? '';
  const pack = findMegaPack(entry.no, dirKey, formKey);
  let dir = pack ? pack.dir : ownDir;
  /** base 폴더와 xml 기준으로 이 모션의 그림·그림자가 있는지 본다. */
  const sheetMissing = (base, xmlText, anim) => {
    const sheet = resolveSheet(xmlText, anim);
    return (
      sheet === null ||
      !fs.existsSync(path.join(base, `${sheet}-Anim.png`)) ||
      !fs.existsSync(path.join(base, `${sheet}-Shadow.png`))
    );
  };
  const sheetsMissing = (base, xmlText, anims) => anims.filter((anim) => sheetMissing(base, xmlText, anim));
  let xmlFile = path.join(dir, 'AnimData.xml');
  if (!fs.existsSync(xmlFile)) return '스프라이트 없음';
  let xml = fs.readFileSync(xmlFile, 'utf8');
  // 메가 폴더의 팩이 모자란 모션(예: 메가슬로우브로 팩에 없는 Hurt)은 이 모습이 쓰던 팩의 정의
  // (CopyOf)로 채워 본다. 그림은 늘지 않는다. 그래도 안 되면 팩이 있는 원래 자리로 돌아간다.
  let filledMotions = [];
  if (pack && sheetsMissing(dir, xml, REQUIRED).length > 0) {
    const ownXmlFile = path.join(ownDir, 'AnimData.xml');
    const filled = fs.existsSync(ownXmlFile)
      ? fillMissingMotions(xml, fs.readFileSync(ownXmlFile, 'utf8'))
      : { xml, added: [] };
    if (filled.added.length > 0 && sheetsMissing(dir, filled.xml, REQUIRED).length === 0) {
      xml = filled.xml;
      filledMotions = filled.added;
    } else if (fs.existsSync(ownXmlFile)) {
      dir = ownDir;
      xmlFile = ownXmlFile;
      xml = fs.readFileSync(xmlFile, 'utf8');
    }
  }
  const sourcePack = dir === ownDir ? null : pack;
  const missing = sheetsMissing(dir, xml, REQUIRED);
  if (missing.length > 0) return `${missing.join(', ')} 없음`;
  // 메가 폴더의 팩이 걸음 시트만 새 그림으로 갈아 끼운 것이라면(격자가 안 맞으면) 그 한 장을 그림으로 삼아
  // 이 모습을 다시 짓는다. 팩의 옛 격자로는 그 그림을 제대로 그릴 수 없다 (모션으로 처리).
  if (sourcePack) {
    const walkSheet = resolveSheet(xml, 'Walk');
    const walkFile = walkSheet === null ? null : path.join(dir, `${walkSheet}-Anim.png`);
    if (walkFile && fs.existsSync(walkFile) && !walkFitsGrid(walkFile, xml)) {
      const rebuilt = collectWalkSheetForm(entry, formKey, { spritePath: null }, {
        file: path.basename(walkFile),
        full: walkFile,
      });
      if (rebuilt === null) return null;
      unfitPackWalks.push(`${entry.no}(${entry.en}): ${rebuilt}`);
    }
  }
  const hasSheets = (anim) => !sheetMissing(dir, xml, anim);
  source.dir = dir;
  source.pack = sourcePack;

  entry.available = true;
  entry.faintAnim = FAINT_CANDIDATES.find(hasSheets);
  entry.extraAnims = OPTIONAL.filter(hasSheets);
  const out = path.join(OUT, 'sprite', spritePath);
  // 메가 폴더의 팩은 옮겨 둔 자리라서 내용이 같은 크기로 달라졌을 수 있다 (크기만 보고 건너뛰지 않는다).
  const copyInto = sourcePack ? copyExact : copy;
  // 모션을 채워 넣었으면 파일을 그대로 옮기지 않고 채운 내용을 적는다.
  if (filledMotions.length > 0) writeExact(path.join(out, 'AnimData.xml'), Buffer.from(xml));
  else copyInto(xmlFile, path.join(out, 'AnimData.xml'));
  for (const anim of new Set([...REQUIRED, entry.faintAnim, ...entry.extraAnims])) {
    const sheet = resolveSheet(xml, anim);
    for (const kind of ['Anim', 'Shadow']) {
      copyInto(path.join(dir, `${sheet}-${kind}.png`), path.join(out, `${sheet}-${kind}.png`));
    }
  }
  const creditFile = path.join(dir, 'credits.txt');
  if (fs.existsSync(creditFile)) {
    credits += `\n[sprite/${spritePath}]\n${fs.readFileSync(creditFile, 'utf8').trim()}\n`;
  }
  if (sourcePack) {
    const rel = `자료/sprite/${spriteRelative(sourcePack.dir)}`;
    credits +=
      `\n[sprite/${spritePath}]\n` + `그림·모션: 메가 폴더의 팩(${rel}/)을 그대로 씀.\n`;
    if (filledMotions.length > 0) {
      credits +=
        `\n[sprite/${spritePath}]\n` +
        `모션 보강: 메가 폴더의 팩에 없던 ${filledMotions.join(', ')} 을(를) ` +
        `이 모습이 쓰던 팩(sprite/${spritePath})의 정의로 채워 넣음. 그림은 새로 만들지 않는다.\n`;
    }
    megaPackUsed.push(`${entry.no}(${entry.en}) ← ${rel}`);
  }
  // 팩 밖에 따로 준비해 둔 그림(자료/sprite/<번호>/mega)이 있으면 그 그림을 쓴다.
  // 걸음 그림 한 장으로 다른 모션까지 대신하는 팩이라야 그림 한 장만 갈아 끼울 수 있다.
  const walkSheet = resolveSheet(xml, 'Walk');
  const oneSheet = walkSheet !== null && REQUIRED.every((anim) => resolveSheet(xml, anim) === walkSheet);
  if (!sourcePack && oneSheet) {
    const staged = findStagedMegaNormal(entry.no, dir, walkSheet, formKey);
    if (staged.path) {
      copyExact(staged.path, path.join(out, `${walkSheet}-Anim.png`));
      credits +=
        `\n[sprite/${spritePath}]\n` +
        `그림: 따로 준비한 시트(자료/sprite/${spriteRelative(staged.path)})를 그대로 씀. ` +
        `그림자·모션 정보는 팩(sprite/${spritePath})과 같다.\n`;
      stagedNormalDone.push(`${entry.no}(${entry.en})`);
    }
  }
  // 이로치: 같은 폴더 안에 있으면 시트·초상화까지 복사한다.
  entry.shiny = collectShiny(entry, spritePath);
  // 새로 준비한 걸음 그림의 칸 크기가 지금 팩과 다르면(큰 해상도로 다시 그린 그림) 그 한 장으로 모습을
  // 다시 짓는다. 크기가 같으면 위에서 그림만 갈아 끼웠거나(oneSheet) 팩 그림을 그대로 쓴다.
  if (!sourcePack) {
    const newWalkSheet = resolveSheet(xml, 'Walk');
    if (newWalkSheet !== null) {
      const newWalkFile = path.join(dir, `${newWalkSheet}-Anim.png`);
      const staged = findStagedMegaNormal(entry.no, dir, newWalkSheet, formKey, true);
      const sizeChanged =
        staged.path &&
        (!fs.existsSync(newWalkFile) || !sameSize(staged.path, newWalkFile));
      if (sizeChanged && isSoloSheet(staged.path)) {
        const why = rebuildMegaFromStagedSheet(entry, formKey, xml, {
          file: staged.file,
          full: staged.path,
        });
        if (why) scaledMegaFail.push(`${entry.no}(${entry.en}): ${why}`);
      }
    }
  }
  return null;
}

// 메가스톤: 스톤마다 메가진화한 모습(roster 항목과 같은 꼴)을 만들어 둔다. 모습을 갖추지 못한
// 스톤(스프라이트가 없거나, 그 포켓몬이 목록에 없거나, 종족값이 없거나)은 이유와 함께 남기고 뺀다.
// 폼의 키는 스프라이트 경로의 '/' 를 '-' 로 바꾼 것이라 리전폼(0006-0001)과 겹치지 않는다.

// 메가스톤 id -> 메가진화 전 포켓몬의 영문 이름. 대개는 메가진화한 모습의 이름에서 '-Mega' 앞부분을
// 떼면 되지만(메가뮤츠Y -> Mewtwo), 원래 모습이 아닌 폼만 메가진화하는 스톤은 이름만으로 알 수 없어
// 여기에 적는다. 플라엣테나이트는 영원의 꽃 플라엣테만 쓸 수 있다 (원작과 같다 — 보통 플라엣테는 못 한다).
const MEGA_BASE_FORMS = {
  floettite: 'Floette-Eternal',
};
const megaStones = Object.entries(itemData).filter(([, item]) => item.kind === 'megaStone');
const megaForms = {};
const megaSkipped = [];
// 준비된 시트로 이로치를 채운 모습 / 채우지 못한 모습 / 아직 이로치가 없는 모습 (아래 로그에 적는다)
const stagedShinyDone = [];
const stagedShinyUnused = [];
const stagedShinyNone = [];
// 준비된 그림(자료/sprite/<번호>/mega)을 쓴 메가진화한 모습: 시트만 갈아 끼운 것 / 팩을 통째로 쓴 것
const stagedNormalDone = [];
const megaPackUsed = [];
// 걸음 그림 한 장으로 모션을 채워 출전시킨 모습 (원래 폴더가 비었거나 모션이 모자랐던 모습)
const walkSheetForms = [];
const walkSheetShinyForms = [];
// 메가 폴더의 팩과 걸음 시트의 격자가 안 맞아 팩을 그대로 쓴 모습 (그림을 다시 만들 때 참고하도록 적는다)
const unfitPackWalks = [];
// 새 그래픽의 칸 크기를 그대로 써서 다시 지은 메가진화한 모습 (일부러 키운 크기)
const grownMegaDone = [];
const scaledMegaFail = [];
for (const [id, stone] of megaStones) {
  const form = pokemonData[stone.megaEvolves];
  if (!form) {
    megaSkipped.push(`${id}: 폼 데이터 없음`);
    continue;
  }
  // 메가진화 전 포켓몬: 이름에서 '-Mega' 앞까지 (메가뮤츠Y -> Mewtwo, 메가요가램 -> Medicham).
  // 폼만 메가진화하는 스톤은 MEGA_BASE_FORMS 에 적힌 이름을 쓴다.
  const baseEn = MEGA_BASE_FORMS[id] ?? form.name.split('-Mega')[0];
  const before = roster.find((entry) => entry.en.toLowerCase() === baseEn.toLowerCase());
  if (!before || !before.available) {
    megaSkipped.push(`${id}(${form.name}): ${baseEn} 이(가) 출전할 수 없음`);
    continue;
  }
  const no = String(form.num).padStart(4, '0');
  const formKey = form.name.split('-').slice(1).join('_');
  const formDir = Object.entries(tracker[no]?.subgroups ?? {}).find(
    ([, group]) => normName(group.name) === normName(formKey),
  )?.[0];
  const spritePath = formDir ? `${no}/${formDir}` : null;
  const entry = {
    key: spritePath ? spritePath.replace('/', '-') : `${no}-${normName(formKey)}`,
    no,
    ko: form.ko,
    en: form.name,
    // 메가진화한 모습의 타입·특성·종족값도 data 쪽에 그대로 있다.
    dataId: stone.megaEvolves,
    types: form.types ?? [],
    abilities: ABILITY_SLOTS.filter((slot) => abilityData[form.abilities?.[slot]]).map((slot) => ({
      id: form.abilities[slot],
      slot,
    })),
    base: baseStats.get(form.name.toLowerCase()) ?? null,
    spritePath,
    portrait: false,
    // 이로치 스프라이트 정보 (없으면 null). collectSprites 에서 채운다
    shiny: null,
    // 메가진화한 모습은 따로 암컷 그림을 두지 않는다 (성별은 메가진화 전 개체의 것을 그대로 쓴다)
    female: null,
    femaleShiny: null,
    // 성비는 원래 종의 것을 그대로 쓴다 (게임은 메가진화 전 개체의 성별을 이어 간다)
    genderRate: genderRates[stone.megaEvolves] ?? null,
    available: false,
    faintAnim: null,
    extraAnims: [],
  };
  const source = {};
  let reason = collectSprites(entry, formKey, source);
  if (reason !== null) {
    // 걸음 그림 한 장만 준비된 모습은 원래 폴더가 비었거나 모션이 모자라도 그 한 장으로 모션을 채워 출전시킨다.
    const walked = collectWalkSheetForm(entry, formKey, before);
    // 걸음 그림이 아예 없는 것은 원래 까닭(스프라이트 없음)이 더 잘 맞으므로 그대로 둔다.
    if (walked === null) reason = null;
    else if (walked !== '준비된 걸음 그림 없음') reason = walked;
  }
  if (reason !== null || !entry.base) {
    megaSkipped.push(`${id}(${form.name}): ${reason ?? '종족값 없음'}`);
    continue;
  }
  // 메가진화한 모습의 이로치. 원본 팩에 이로치 폴더가 없거나 시트가 모자라면 따로 준비한 것으로 채운다.
  // (걸음 그림 한 장으로 방금 만든 모습은 source.dir 이 없어서 여기서 다루지 않는다 — 그때 이미 이로치까지 만들었다.)
  if (spritePath && source.dir) {
    const dir = source.dir;
    const xmlFile = path.join(dir, 'AnimData.xml');
    const xml = fs.existsSync(xmlFile) ? fs.readFileSync(xmlFile, 'utf8') : '';
    const sheet = xml ? resolveSheet(xml, 'Walk') : null;
    // 걸음 그림 한 장으로 다른 모션까지 대신하는 팩이라야 그림 한 장만 바꿔 넣을 수 있다.
    const oneSheet = sheet !== null && REQUIRED.every((anim) => resolveSheet(xml, anim) === sheet);
    const staged =
      entry.shiny === null && oneSheet
        ? findStagedMegaShiny(no, dir, sheet, formKey)
        : {
            path: null,
            file: null,
            reason: stagedMegaSheetList(no, true).length > 0 ? '일반판이 여러 시트 팩' : '준비된 시트 없음',
          };
    if (entry.shiny === null && staged.path) {
      entry.shiny = collectStagedMegaShiny(entry, dir, sheet, staged);
      stagedShinyDone.push(`${no}(${form.name})`);
    } else if (collectWalkSheetShiny(entry, formKey, xml, dir, sheet)) {
      // 팩이 아니라 걸음 그림 한 장만 놓아 둔 이로치(예: 메가야도란의 mega/shiny/Walk-Anim.png)는
      // 그 한 장을 모든 모션의 그림으로 삼아 이로치를 만든다 (그림을 새로 만들지 않는다).
      stagedShinyDone.push(`${no}(${form.name}): 걸음 그림 한 장`);
    } else if (entry.shiny === null) {
      // 팩을 통째로 놓아 둔 이로치(자료/sprite/<번호>/mega/<폼>/shiny)는 모션·그림자까지 그 팩 것을 쓴다.
      const shinyPack = source.pack ? findMegaShinyPack(dir, spritePath) : null;
      if (shinyPack) entry.shiny = collectMegaShinyPack(entry, dir, shinyPack);
      if (entry.shiny) {
        stagedShinyDone.push(`${no}(${form.name}): 팩`);
      } else {
        // 준비된 시트가 있는데도 못 쓴 경우는 까닭을 적어 둔다 (그림을 다시 만들 때 참고하도록).
        if (staged.reason !== '준비된 시트 없음') stagedShinyUnused.push(`${no}(${form.name}): ${staged.reason}`);
        // 원본(PMD) 이로치 폴더가 있지만 시트가 모자라 못 쓴 것도 알려 준다.
        const why = findShinyPath(spritePath) ? '원본 이로치 폴더에 시트가 모자람' : staged.reason;
        stagedShinyNone.push(`${no}(${form.name}) - ${why}`);
      }
    }
  }
  megaForms[id] = { fromKey: before.key, form: entry };
}

// ---- 폼 체인지 (2026-10-28 사용자: 1단계 특성 · 2단계 지닌 도구) ----
// 배틀 중에만 바뀌는 모습. 메가진화한 모습처럼 목록(roster)에는 넣지 않고 data/forms.json 에
// { 원래 모습 key: [{ id, items, form: 목록 항목 꼴 }] } 로 적는다. 게임은 src/game/forms.ts 가 읽는다.
// - items 가 있으면 그 도구를 지니고 배틀에 나올 때부터 그 모습 (자시안 녹슨검, 아르세우스 플레이트 등)
// - items 가 없으면 특성이 배틀 중에 바꾼다 (킬가르도 배틀스위치 등). 그림이 없는 모습(지우개굴닌자·가라르 달마모드)은 사용자 결정으로 뺀다
// 종족값 파일에 줄이 없는 모습(타입만 다른 아르세우스·실버디·게노세크트·체리꼬)은 원래 모습의 종족값을 쓴다.
const PLATE_IDS = {
  Bug: 'insectplate', Dark: 'dreadplate', Dragon: 'dracoplate', Electric: 'zapplate', Fighting: 'fistplate', Fire: 'flameplate',
  Flying: 'skyplate', Ghost: 'spookyplate', Grass: 'meadowplate', Ground: 'earthplate', Ice: 'icicleplate', Poison: 'toxicplate',
  Psychic: 'mindplate', Rock: 'stoneplate', Steel: 'ironplate', Water: 'splashplate', Fairy: 'pixieplate',
};
const BATTLE_FORMS = [
  { base: 'Aegislash', data: 'aegislashblade', folder: 'Blade', stats: 'Aegislash-blade' },
  { base: 'Darmanitan', data: 'darmanitanzen', folder: 'Zen', stats: 'Darmanitan-zen' },
  { base: 'Wishiwashi', data: 'wishiwashischool', folder: 'School', stats: 'Wishiwashi-school' },
  // 메테노 코어: 색은 개체마다 정해진다 (src/game/forms.ts). 빨간 코어의 데이터 id 는 'minior'
  ...['Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Indigo', 'Violet'].map((color) => ({
    base: 'Minior',
    id: `minior${color.toLowerCase()}`,
    data: color === 'Red' ? 'minior' : `minior${color.toLowerCase()}`,
    folder: color,
    stats: `Minior-${color.toLowerCase()}`,
  })),
  { base: 'Morpeko', data: 'morpekohangry', folder: 'Hangry', stats: 'Morpeko-hangry' },
  { base: 'Palafin', data: 'palafinhero', folder: 'Hero', stats: 'Palafin-hero' },
  { base: 'Zygarde', data: 'zygardecomplete', folder: 'Complete', stats: 'Zygarde-complete' },
  { base: 'Meloetta', data: 'meloettapirouette', folder: 'Pirouette', stats: 'Meloetta-pirouette' },
  { base: 'Mimikyu', data: 'mimikyubusted', folder: 'Busted', stats: 'Mimikyu-busted' },
  { base: 'Eiscue', data: 'eiscuenoice', folder: 'Noice', stats: 'Eiscue-noice' },
  { base: 'Castform', data: 'castformsunny', folder: 'Sunny', stats: 'Castform-sunny' },
  { base: 'Castform', data: 'castformrainy', folder: 'Rainy', stats: 'Castform-rainy' },
  { base: 'Castform', data: 'castformsnowy', folder: 'Snowy', stats: 'Castform-snowy' },
  { base: 'Cherrim', data: 'cherrimsunshine', folder: 'Sunshine', stats: 'Cherrim' },
  { base: 'Zacian', data: 'zaciancrowned', folder: 'Crowned_Sword', stats: 'Zacian-crowned', items: ['rustedsword'] },
  { base: 'Zamazenta', data: 'zamazentacrowned', folder: 'Crowned_Shield', stats: 'Zamazenta-crowned', items: ['rustedshield'] },
  { base: 'Giratina', data: 'giratinaorigin', folder: 'Origin', stats: 'Giratina-origin', items: ['griseousorb', 'griseouscore'] },
  { base: 'Dialga', data: 'dialgaorigin', folder: 'Origin', stats: 'Dialga-origin', items: ['adamantcrystal'] },
  { base: 'Palkia', data: 'palkiaorigin', folder: 'Origin', stats: 'Palkia-origin', items: ['lustrousglobe'] },
  // 원시회귀 (2026-10-28 사용자): 쪽빛구슬·주홍구슬을 지니면 배틀 내내 원시 모습 (시작의바다·끝의대지)
  { base: 'Kyogre', data: 'kyogreprimal', folder: 'Primal', stats: 'Kyogre-primal', items: ['blueorb'] },
  { base: 'Groudon', data: 'groudonprimal', folder: 'Primal', stats: 'Groudon-primal', items: ['redorb'] },
  { base: 'Ogerpon', data: 'ogerponwellspring', folder: 'Wellspring', stats: 'Ogerpon-wellspring-mask', items: ['wellspringmask'] },
  { base: 'Ogerpon', data: 'ogerponhearthflame', folder: 'Hearthflame', stats: 'Ogerpon-hearthflame-mask', items: ['hearthflamemask'] },
  { base: 'Ogerpon', data: 'ogerponcornerstone', folder: 'Cornerstone', stats: 'Ogerpon-cornerstone-mask', items: ['cornerstonemask'] },
  // 아르세우스는 플레이트로, 실버디는 메모리 대신 플레이트로 (사용자 결정) 타입·모습이 바뀐다
  ...Object.entries(PLATE_IDS).flatMap(([type, plate]) => [
    { base: 'Arceus', data: `arceus${type.toLowerCase()}`, folder: type, stats: 'Arceus', items: [plate] },
    { base: 'Silvally', data: `silvally${type.toLowerCase()}`, folder: type, stats: 'Silvally', items: [plate] },
  ]),
  // 게노세크트 카세트 (도구는 자료/data/items.json, 그림은 자료/item/폼체인지)
  { base: 'Genesect', data: 'genesectdouse', folder: 'Douse', stats: 'Genesect', items: ['dousedrive'] },
  { base: 'Genesect', data: 'genesectshock', folder: 'Shock', stats: 'Genesect', items: ['shockdrive'] },
  { base: 'Genesect', data: 'genesectburn', folder: 'Burn', stats: 'Genesect', items: ['burndrive'] },
  { base: 'Genesect', data: 'genesectchill', folder: 'Chill', stats: 'Genesect', items: ['chilldrive'] },
];
const battleForms = {};
const battleFormSkipped = [];
for (const def of BATTLE_FORMS) {
  const before = roster.find((entry) => entry.en.toLowerCase() === def.base.toLowerCase());
  const data = pokemonData[def.data];
  if (!before || !before.available || !data) {
    battleFormSkipped.push(`${def.data}: ${!data ? '데이터 없음' : `${def.base} 이(가) 출전할 수 없음`}`);
    continue;
  }
  const no = before.no;
  const formDir = Object.entries(tracker[no]?.subgroups ?? {}).find(([, group]) => normName(group.name) === normName(def.folder))?.[0];
  const spritePath = formDir ? `${no}/${formDir}` : null;
  const entry = {
    key: spritePath ? spritePath.replace('/', '-') : `${no}-${def.data}`,
    no,
    ko: data.ko ?? before.ko,
    en: data.name ?? def.base,
    dataId: def.data,
    types: data.types ?? before.types,
    abilities: ABILITY_SLOTS.filter((slot) => abilityData[data.abilities?.[slot]]).map((slot) => ({ id: data.abilities[slot], slot })),
    base: baseStats.get(def.stats.toLowerCase()) ?? before.base,
    spritePath,
    portrait: false,
    shiny: null,
    female: null,
    femaleShiny: null,
    genderRate: before.genderRate,
    available: false,
    faintAnim: null,
    extraAnims: [],
  };
  const reason = collectSprites(entry, def.folder, {});
  if (reason !== null || !entry.base) {
    battleFormSkipped.push(`${def.data}: ${reason ?? '종족값 없음'}`);
    continue;
  }
  (battleForms[before.key] ??= []).push({ id: def.id ?? def.data, items: def.items ?? null, form: entry });
}

// 로그인 화면 배경 모션 (자료/ui/web_motion_asset, src/ui/braveMotion.ts): 배경 1672×941 + 가운데 몬스터볼.
for (const name of ['background', 'pokeball']) {
  copyExact(path.join(SRC, 'ui', 'web_motion_asset', 'assets', `${name}.png`), path.join(OUT, 'ui', 'brave', 'motion', `${name}.png`));
}
// 로그인 화면의 타이틀 로고·배경 (자료/ui). 파일 이름의 공백을 피해 하이픈 이름으로 둔다.
copy(
  path.join(SRC, 'ui', 'title logo.png'),
  path.join(OUT, 'ui', 'title-logo.png'),
);
copy(
  path.join(SRC, 'ui', 'title screen.png'),
  path.join(OUT, 'ui', 'title-screen.png'),
);
// 홈 UI 지도 배경 원본 (자료/ui/map screen.png). 1920px 축소본은 scripts/resize-map-bg.mjs 로 만든다.
copy(
  path.join(SRC, 'ui', 'map screen.png'),
  path.join(OUT, 'ui', 'map-screen.png'),
);
// 홈 화면 사계절 지도 (자료/ui/home ui, 2026-10-20 새 그림 각 4320×1320). 가운데 3840×840 이 포켓몬이 다니는 땅이고
// 바깥 240px 둘레는 나무 숲(벽)이다 — src/ui/homeCamera.ts 의 FARM_LAYOUT.
for (const season of ['spring', 'summer', 'autumn', 'winter']) {
  copy(
    path.join(SRC, 'ui', 'home ui', `${season}_4320x1320.png`),
    path.join(OUT, 'ui', 'home', `${season}.png`),
  );
}
// 홈 화면 목장: 울타리 12재질(자료/ui/home ui/fence_asset_pack), 바닥 28테마(floor_theme_pack).
// 2026-10-20 규격: 소형 96px(3칸, 자료 192px 의 모서리·띠·모서리 칸) / 중형 192px(6칸) / 대형 256px(8칸, 자료 320px 의 양쪽 4칸씩).
// 칸을 골라 이어 붙이는 것은 scripts/fence-trim.mjs composeCells. 자료의 512px(16칸)은 쓰지 않는다. 게임은 ×3 으로 그린다 (src/ui/homeFacilities.ts). 바닥 이름은 그룹(types/common)을
// 빼도 겹치지 않아 floor/<이름>/ 으로 평평하게 둔다.
{
  const fenceRoot = path.join(SRC, 'ui', 'home ui', 'fence_asset_pack', 'fence_asset_pack');
  for (const material of fs.readdirSync(fenceRoot)) {
    if (!fs.statSync(path.join(fenceRoot, material)).isDirectory()) continue;
    // 옆 울타리 안쪽으로만 튀어나온 장식(철망 팔·받침 등)은 지워서 쓰고, 바닥을 울타리 모양으로 자를 마스크도 만든다
    // (scripts/fence-trim.mjs).
    const dir = path.join(OUT, 'ui', 'home', 'fence', material);
    writeTrimmedFence(path.join(fenceRoot, material, 'fence_192.png'), path.join(dir, 'fence_192.png'), path.join(dir, 'mask_192.png'));
    writeComposedFence(path.join(fenceRoot, material, 'fence_192.png'), SMALL_FROM_192, path.join(dir, 'fence_96.png'), path.join(dir, 'mask_96.png'));
    writeComposedFence(path.join(fenceRoot, material, 'fence_320.png'), LARGE_FROM_320, path.join(dir, 'fence_256.png'), path.join(dir, 'mask_256.png'));
  }
  const floorRoot = path.join(SRC, 'ui', 'home ui', 'floor_theme_pack', 'floor_theme_pack');
  for (const group of ['types', 'common']) {
    for (const theme of fs.readdirSync(path.join(floorRoot, group))) {
      const out = path.join(OUT, 'ui', 'home', 'floor', theme);
      copy(path.join(floorRoot, group, theme, 'floor_192.png'), path.join(out, 'floor_192.png'));
      writeComposedFloor(path.join(floorRoot, group, theme, 'floor_192.png'), SMALL_FROM_192, path.join(out, 'floor_96.png'));
      writeComposedFloor(path.join(floorRoot, group, theme, 'floor_320.png'), LARGE_FROM_320, path.join(out, 'floor_256.png'));
      // 바닥 타일 (2026-10-27): 32px 칸 4×4 시트. 한 칸씩 깔 때 (칸 열 % 4, 행 % 4) 조각을 써서 무늬를 잇는다 (src/ui/homeDecor.ts)
      copy(path.join(floorRoot, group, theme, 'tiles_32.png'), path.join(out, 'tiles_32.png'));
    }
  }
}
// 가구 (2026-10-27, 자료/가구 — 이름·가격·크기는 src/app/furnitureCatalog.ts): 비밀기지 도트 154개 + 리그 트로피 5개.
// 트로피는 고해상도 자료/가구/트로피2 (887×1774) 를 192×384 로 줄여 trophy_<리그>.png 로 둔다 (scripts/trophy-resize.mjs).
{
  // 가구 원본 폴더는 자료/가구 로 옮겨졌다 (2026-10-28 확인). 예전 자리(자료 옆 가구)도 찾는다.
  const furnitureRoot = [path.join(SRC, '가구'), path.join(SRC, '..', '가구')].find((dir) => fs.existsSync(path.join(dir, '가구'))) ?? path.join(SRC, '가구');
  const furnitureDir = path.join(furnitureRoot, '가구');
  for (const file of fs.readdirSync(furnitureDir)) {
    if (file.endsWith('.webp')) copy(path.join(furnitureDir, file), path.join(OUT, 'ui', 'furniture', 'items', file));
  }
  const trophyDir = path.join(furnitureRoot, '트로피2');
  for (const [league, file] of Object.entries(TROPHY_SOURCES)) {
    writeResizedPng(path.join(trophyDir, file), path.join(OUT, 'ui', 'furniture', 'trophies', `trophy_${league}.png`), 192, 384);
  }
}
// 홈 화면 우측 상단 HUD 옆 바로가기 아이콘 (자료/ui, 2026-10-25): 가방·일정.
// 가방은 HUD 설정 톱니바퀴 아래, 일정은 HUD 왼쪽에 두고 클릭하면 해당 화면을 연다 (src/ui/devHomeScreen.ts).
copy(
  path.join(SRC, 'ui', 'backpack2.webp'),
  path.join(OUT, 'ui', 'home', 'backpack2.webp'),
);
copy(
  path.join(SRC, 'ui', 'calander.webp'),
  path.join(OUT, 'ui', 'home', 'calander.webp'),
);
// 스폰서 (2026-10-27): HUD 아이콘 + 회사 로고는 화면 크기에 맞게 줄여서 쓴다.
// 원본(자료/ui/스폰서회사, 1254×1254 ≈ 300KB × 8)을 그대로 복사하면 강제 계약 팝업이 열릴 때
// 8장(합 2.7MB)이 늦게 떠서 목록이 빈 것처럼 보였다 (2026-10-27 사용자 보고).
// 줄인 그림은 `npm run sponsor-logos`(scripts/sponsor-logos.cjs)로 굽는다 — 여기서 덮어쓰지 않는다.
// 홈 HUD 순위표·뉴스 아이콘 (일정 옆, 2026-10-27)
copy(path.join(SRC, 'ui', '순위표.webp'), path.join(OUT, 'ui', 'home', 'standings.webp'));
copy(path.join(SRC, 'ui', '뉴스.webp'), path.join(OUT, 'ui', 'home', 'news.webp'));
// 도감 아이콘(ui/home/dex.webp)은 scripts/dex-icon.cjs 가 192px 로 줄여 만든다 (원본 520KB, 2026-10-29)
// 스타팅 종류 카드 (브레이브 / 오리지널 / 운명, 2026-10-26). 자료의 오리지널 그림은 이름이 original.webp.webp 다.
for (const [from, to] of [
  ['bravecard.webp', 'bravecard.webp'],
  ['original.webp.webp', 'original.webp'],
  ['unknowncard.png', 'unknowncard.png'],
]) {
  copy(path.join(SRC, 'ui', 'starting', from), path.join(OUT, 'ui', 'starting', to));
}
// 연구소 카드 그림 (훈련 > 연구소, 2026-10-26). 게임 안 경로는 영문 이름으로
copy(path.join(SRC, 'ui', '연구소', '특성.webp'), path.join(OUT, 'ui', 'lab', 'ability.webp'));
copy(path.join(SRC, 'ui', '연구소', '성격.webp'), path.join(OUT, 'ui', 'lab', 'nature.webp'));
copy(path.join(SRC, 'ui', '연구소', '개체값.webp'), path.join(OUT, 'ui', 'lab', 'iv.webp'));
// 엔딩샷 (스토리 생성기 '배경 → assets 그림', 2026-10-28)
for (const [from, to] of [
  ['오로라엔딩.webp', 'aurora.webp'],
  ['유리엔딩.webp', 'yuri.webp'],
  ['카일엔딩.webp', 'kyle.webp'],
]) {
  copy(path.join(SRC, 'ui', '엔딩샷', from), path.join(OUT, 'ui', 'ending', to));
}
// 건축 모드 망치 (2026-10-26)
copy(
  path.join(SRC, 'ui', 'hammer.webp'),
  path.join(OUT, 'ui', 'home', 'hammer.webp'),
);
// 전투 튜토리얼 시험관 캐릭터 (자료/캐릭터, 2026-10-25)
copy(
  path.join(SRC, '캐릭터', 'elete.webp'),
  path.join(OUT, 'ui', 'tutorial', 'elete.webp'),
);
// 홈 화면 우측 상단 HUD (자료/ui/pobre_ui_v2): 글자 없는 크림색 패널과 낮/황혼/밤 원형 아이콘.
// 배치·글자 자리는 자료의 layout.json 을 src/ui/pobreHud.ts 가 옮겨 적어 쓴다.
for (const name of ['panel', 'day', 'dusk', 'night']) {
  copy(
    path.join(SRC, 'ui', 'pobre_ui_v2', 'assets', `${name}.png`),
    path.join(OUT, 'ui', 'pobre', `${name}.png`),
  );
}
/** 투명 여백을 잘라 낸 뒤 factor 분의 1 로 줄인 PNG 를 쓴다 (픽셀 그림용: 각 칸의 가운데 점을 고른다). */
function writeShrunkIcon(from, to, factor) {
  if (!fs.existsSync(from)) return false;
  const src = PNG.sync.read(fs.readFileSync(from));
  let minX = src.width, minY = src.height, maxX = -1, maxY = -1;
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      if (src.data[(y * src.width + x) * 4 + 3] <= 10) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return false;
  const width = Math.max(1, Math.round((maxX - minX + 1) / factor));
  const height = Math.max(1, Math.round((maxY - minY + 1) / factor));
  const out = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sx = Math.min(src.width - 1, minX + Math.floor((x + 0.5) * factor));
      const sy = Math.min(src.height - 1, minY + Math.floor((y + 0.5) * factor));
      src.data.copy(out.data, (y * width + x) * 4, (sy * src.width + sx) * 4, (sy * src.width + sx) * 4 + 4);
    }
  }
  return writeExact(to, PNG.sync.write(out));
}
// 목장 포켓몬 머리 위 말풍선·이모티콘 (자료/ui/pixel_game_icons_v2_webp, 512×512).
// 앞 번호를 떼고 하이픈 이름으로 둔다: 01_speech_bubble.webp → ui/icons/speech-bubble.webp.
{
  const iconDir = path.join(SRC, 'ui', 'pixel_game_icons_v2_webp');
  if (fs.existsSync(iconDir)) {
    for (const file of fs.readdirSync(iconDir)) {
      if (file.endsWith('.webp')) {
        const name = file.replace(/^\d+_/, '').replace(/_/g, '-');
        copyExact(path.join(iconDir, file), path.join(OUT, 'ui', 'icons', name));
      } else if (file.endsWith('.png')) {
        // 큰 PNG(예: 'timer icon.png' 1254×1254, 447KB)는 투명 여백을 잘라 1/4 로 줄여 굽는다 (픽셀 그림이라 가장 가까운 점).
        // 이름은 공백·밑줄을 하이픈으로: timer icon.png → ui/icons/timer-icon.png
        const name = file.replace(/^\d+_/, '').replace(/[ _]+/g, '-');
        writeShrunkIcon(path.join(iconDir, file), path.join(OUT, 'ui', 'icons', name), 4);
      }
    }
  }
}
// 배틀 화면의 메가진화 아이콘 (자료/ui)
copy(
  path.join(SRC, 'ui', 'mega evolution.webp'),
  path.join(OUT, 'ui', 'mega-evolution.webp'),
);
// 메가진화 연출(빛이 감기며 집광 → 흰 구체 → 무지개 마크 → 금빛 섬광 → 진화 후 공개)에 쓰는 시트
// (자료/ui/mega_evolution). 160×160 칸 6열×6행(36칸)이라 그리는 쪽(src/assets/megaFx.ts)이 칸으로
// 잘라 쓴다. 빛 띠·구체·마크·섬광이 이미 한 장에 합쳐져 있어 겹쳐 그릴 레이어가 따로 없다.
// (배틀 화면 아이콘인 자료/ui/mega evolution.webp 와 헷갈리지 않도록 -sheet 를 붙인다.)
copy(
  path.join(SRC, 'ui', 'mega_evolution', 'Mega-Evolution.png'),
  path.join(OUT, 'ui', 'mega-evolution-sheet.png'),
);
// 배틀 중 포켓몬 발밑에 도는 진영 링 (자료/ui/pokemon_selection_rings_fixed).
// 프레임 96×56 을 가로 24칸 이어 붙인 시트라, 그리는 쪽(src/assets/ring.ts)이 칸으로 잘라 쓴다.
copy(
  path.join(SRC, 'ui', 'pokemon_selection_rings_fixed', 'Blue-Ring-Anim.png'),
  path.join(OUT, 'ui', 'ring-blue.png'),
);
copy(
  path.join(SRC, 'ui', 'pokemon_selection_rings_fixed', 'Red-Ring-Anim.png'),
  path.join(OUT, 'ui', 'ring-red.png'),
);
// 교체 연출(볼에서 나오기·볼로 들어가기)에 쓰는 볼·섬광·레이저 시트
// (자료/ui/pokemon_release_recall_fx). 96×96 칸 8열×3행이라 그리는 쪽(src/assets/releaseFx.ts)이
// 칸으로 잘라 쓴다. Release-Combined.png 는 앞/뒤 시트와 겹쳐 쓰지 말라고 안내된 간편형이라 뺐다.
for (const [from, to] of [
  ['Release-Back.png', 'release-back.png'],
  ['Release-Front.png', 'release-front.png'],
  ['Recall-Aura.png', 'recall-aura.png'],
  ['Recall-Beam.png', 'recall-beam.png'],
  ['Ball-Closed.png', 'ball-closed.png'],
]) {
  copy(path.join(SRC, 'ui', 'pokemon_release_recall_fx', from), path.join(OUT, 'ui', to));
}
console.log(
  `메가스톤 ${megaStones.length}개 (폼 있음 ${Object.keys(megaForms).length}, ` +
    `그중 이로치 있음 ${Object.values(megaForms).filter((form) => form.form.shiny).length})`,
);
if (stagedNormalDone.length > 0) {
  console.log(
    `  따로 준비한 그림(자료/sprite/<번호>/mega)을 쓴 메가진화한 모습 ${stagedNormalDone.length}개: ` +
      stagedNormalDone.join(' '),
  );
}
if (grownMegaDone.length > 0) {
  console.log(
    `  새 그래픽 크기 그대로 다시 지은 메가진화한 모습 ${grownMegaDone.length}개: ` +
      grownMegaDone.join(' | '),
  );
}
if (scaledMegaFail.length > 0) {
  console.log(`  새 그래픽으로 다시 짓지 못한 메가진화한 모습 ${scaledMegaFail.length}개: ${scaledMegaFail.join(' | ')}`);
}
if (megaPackUsed.length > 0) {
  console.log(`  메가 폴더의 팩을 그대로 쓴 메가진화한 모습 ${megaPackUsed.length}개: ${megaPackUsed.join(' ')}`);
}
if (walkSheetForms.length > 0) {
  console.log(
    `  걸음 그림 한 장으로 모션을 채운 메가진화한 모습 ${walkSheetForms.length}개: ${walkSheetForms.join(' ')}`,
  );
}
if (walkSheetShinyForms.length > 0) {
  console.log(
    `  걸음 그림 한 장으로 이로치를 만든 메가진화한 모습 ${walkSheetShinyForms.length}개: ` +
      walkSheetShinyForms.join(' '),
  );
}
if (unfitPackWalks.length > 0) {
  console.log(
    `  메가 폴더의 팩과 걸음 시트의 격자가 안 맞아 팩을 그대로 쓴 모습 ${unfitPackWalks.length}개: ` +
      unfitPackWalks.join(' | '),
  );
}
if (stagedShinyDone.length > 0) {
  console.log(
    `  따로 준비한 시트·팩으로 이로치를 채운 메가진화한 모습 ${stagedShinyDone.length}개: ` +
      stagedShinyDone.join(' '),
  );
}
if (stagedShinyUnused.length > 0) {
  console.log(
    `  따로 준비한 시트를 쓰지 못한 메가진화한 모습 ${stagedShinyUnused.length}개: ` +
      stagedShinyUnused.join(' | '),
  );
}
if (stagedShinyNone.length > 0) {
  console.log(
    `  이로치가 아직 없는 메가진화한 모습 ${stagedShinyNone.length}개: ${stagedShinyNone.join(' | ')}`,
  );
}
if (megaSkipped.length > 0) {
  console.log(`  메가진화를 넣지 못한 스톤 ${megaSkipped.length}개: ${megaSkipped.join(' | ')}`);
}
// 이로치 폴더·모션을 어떻게 챙겼는지 (일반판·메가진화 모두 지난 뒤에 적는다)
if (shinyFoundByName.size > 0) {
  console.log(
    `tracker 에 없어 폴더 이름으로 찾은 이로치 폴더 ${shinyFoundByName.size}개: ${[...shinyFoundByName].join(' ')}`,
  );
}
if (filledShinyPacks.length > 0) {
  console.log(
    `이로치 팩에 없던 모션을 일반판 정의로 채운 것 ${filledShinyPacks.length}개: ${filledShinyPacks.join(' | ')}`,
  );
}
if (shinyPortraitElsewhere.length > 0) {
  console.log(
    `그림 자리에 얼굴이 없어 색 자리(<번호>/0000/0001·<폼>/0001)에서 얼굴을 찾은 이로치 폴더 ` +
      `${shinyPortraitElsewhere.length}개: ${shinyPortraitElsewhere.join(' | ')}`,
  );
}
if (shinyLentMotions.length > 0) {
  console.log(
    `이로치 팩에 없던 모션을 있는 그림으로 채운 이로치 ${shinyLentMotions.length}개: ` +
      shinyLentMotions.join(' | '),
  );
}

fs.writeFileSync(path.join(OUT, 'CREDITS.txt'), credits);

// ---- 기술·타입 데이터 ----
const DATA_OUT = path.join(OUT, 'data');
fs.mkdirSync(DATA_OUT, { recursive: true });
const moves = {};
for (const [id, move] of Object.entries(moveData)) {
  const descKo = moveDescKo.get(id);
  const contact = contactData[id]?.contact;
  const cats = catData[id]?.계열키;
  moves[id] = {
    ...move,
    ...(contact ? { contact } : {}),
    ...(cats?.length ? { cats } : {}),
    ...(descKo ? { descKo } : {}),
  };
}
fs.writeFileSync(path.join(DATA_OUT, 'moves.json'), JSON.stringify(moves));

// 레벨업 기술표 (scripts/levelup-moves.json, npm run fetch-levelup 으로 PokeAPI 에서 받은 것).
// roster 의 포켓몬과 이 게임에 있는 기술만 남겨 data/levelup.json 에 쓴다 ({ dataId: [[레벨, 기술ID], ...] }).
// 폼 자료가 없으면 기본 종(같은 도감번호의 첫 항목) 것을 쓴다. 첫 파트너의 기술을 정할 때 쓴다 (src/app/career.ts).
const LEVELUP_FILE = path.join(ROOT, 'scripts', 'levelup-moves.json');
if (fs.existsSync(LEVELUP_FILE)) {
  const levelupSource = JSON.parse(fs.readFileSync(LEVELUP_FILE, 'utf8'));
  const levelup = {};
  const baseIdOfNo = new Map();
  for (const entry of roster) if (entry.dataId && !baseIdOfNo.has(entry.no)) baseIdOfNo.set(entry.no, entry.dataId);
  let missing = 0;
  for (const entry of roster) {
    if (!entry.dataId || levelup[entry.dataId]) continue;
    const list = levelupSource[entry.dataId] ?? levelupSource[baseIdOfNo.get(entry.no)];
    if (!list) {
      missing++;
      continue;
    }
    levelup[entry.dataId] = list.filter(([, move]) => moves[move]);
  }
  fs.writeFileSync(path.join(DATA_OUT, 'levelup.json'), JSON.stringify(levelup));
  console.log(`레벨업 기술표 ${Object.keys(levelup).length}종 (자료 없음 ${missing}종)`);
} else {
  console.log('레벨업 기술표가 없습니다 (npm run fetch-levelup 을 먼저 실행하세요)');
}
const noDescKo = Object.keys(moves).filter((id) => !moves[id].descKo);
if (noDescKo.length > 0) {
  console.log(
    `한글 설명이 없는 기술 ${noDescKo.length}개 (영문 요약으로 표시됨, npm run fetch-desc 로 채울 수 있음): ${noDescKo.join(', ')}`,
  );
}
// 특성: 목록에 있는 포켓몬이 가질 수 있는 것만, 화면에 쓰는 한글 이름과 설명만 내보낸다.
const abilities = {};
for (const entry of roster) {
  for (const { id } of entry.abilities) {
    abilities[id] ??= { ko: abilityData[id].ko, koDesc: abilityData[id].koDesc };
  }
}
// 메가진화한 모습의 특성도 화면에 이름·설명이 나와야 한다 (부자유친, 관통드릴 등).
for (const mega of Object.values(megaForms)) {
  for (const { id } of mega.form.abilities) {
    abilities[id] ??= { ko: abilityData[id].ko, koDesc: abilityData[id].koDesc };
  }
}
fs.writeFileSync(path.join(DATA_OUT, 'abilities.json'), JSON.stringify(abilities));
// 도구: 지닐 수 있는 도구와 나무열매. 메가스톤은 메가진화가 없어서 내보내지 않는다.
// 화면에 쓰는 한글 이름·설명과, 목록을 거르는 데 쓰는 종류·챔피언스 여부만 내보낸다.
const items = {};
// 메가스톤은 '메가스톤' 종류와, 메가진화했을 때의 모습(roster 키)을 함께 내보낸다.
// 이 게임에 그 모습(스프라이트)이 없으면 mega 가 null 이고, 선택 화면에서 고를 수 없다.
for (const [id, item] of Object.entries(itemData)) {
  items[id] = {
    ko: item.ko,
    koDesc: item.koDesc,
    kind: item.kind,
    champions: item.champions,
    ...(item.kind === 'megaStone' ? { mega: megaForms[id]?.form.key ?? null } : {}),
  };
}
fs.writeFileSync(path.join(DATA_OUT, 'items.json'), JSON.stringify(items));
// 메가스톤 -> 메가진화한 모습. 배틀에서 스톤을 지닌 포켓몬을 이 모습으로 갈아 끼운다.
fs.writeFileSync(path.join(DATA_OUT, 'mega.json'), JSON.stringify(megaForms));
// 폼 체인지 모습 (src/game/forms.ts)
fs.writeFileSync(path.join(DATA_OUT, 'forms.json'), JSON.stringify(battleForms));
console.log(
  `폼 체인지 ${Object.values(battleForms).reduce((sum, list) => sum + list.length, 0)}개 (${Object.keys(battleForms).length}종)` +
    (battleFormSkipped.length ? ` · 뺀 것 ${battleFormSkipped.length}개: ${battleFormSkipped.join(', ')}` : ''),
);

// ---- 몸무게 ----
// 자료/data/pokemon_weights.json (PokeAPI 에서 받은 값)을 게임이 이름으로 바로 찾는 표로 바꾼다.
// 키는 data/pokemon.json 의 키와 같은 꼴(dataId)이다: 기본 모습은 영문명, 폼은 영문명+폼 이름
// (메가리자몽X -> charizardmegax, 가라르야도란 -> slowbrogalar).
const weightFile = path.join(SRC, 'data', 'pokemon_weights.json');
if (fs.existsSync(weightFile)) {
  const weightData = JSON.parse(fs.readFileSync(weightFile, 'utf8'));
  // PokeAPI 의 영문명에는 악센트가 붙은 것이 있다 (Flabébé). 붙은 점을 떼고 영문·숫자만 남긴다.
  const fold = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const weights = {};
  for (const entry of weightData.pokemon ?? []) {
    const base = toId(fold(entry.en));
    // 폼 이름(PokeAPI 표기)에서 영문명 부분을 떼고 남은 것만 붙인다.
    // (tauros-paldea-combat-breed -> paldeacombat / mr-mime-galar -> galar)
    const full = toId(fold(entry.form ?? ''));
    let suffix = full.startsWith(base) ? full.slice(base.length) : full;
    // Tauros 의 팔데아 모습은 data 쪽 키에 breed 를 붙이지 않는다.
    // Darmanitan 의 가라르 모습은 standard 를 붙이지 않는다 (darmanitangalar).
    suffix = suffix.replace(/breed$/, '').replace(/standard$/, '');
    // 니드런은 ♀·♂ 로 갈리고 data 쪽 키가 nidoranf·nidoranm 이다.
    if (!entry.form && entry.en.includes('♀')) suffix = 'f';
    if (!entry.form && entry.en.includes('♂')) suffix = 'm';
    const id = base + suffix;
    if (id && (weights[id] === undefined || entry.default)) weights[id] = entry.weight_kg;
  }
  fs.writeFileSync(path.join(DATA_OUT, 'pokemon_weights.json'), JSON.stringify(weights));
  console.log(`몸무게 ${Object.keys(weights).length}종을 data/pokemon_weights.json 에 넣었습니다`);
} else {
  console.log('자료/data/pokemon_weights.json 이 없어 몸무게를 넣지 않습니다');
}

// ---- 도구 아이콘 ----
// 자료/item/<도구 id>.png 를 public/assets/item 으로 복사한다 (32×32 권장). 다른 자료와 마찬가지로
// 이미 있는 파일은 건너뛴다. 그림이 없는 도구는 화면에서 이름만 나온다 (src/assets/itemIcon.ts).
// 2026-10-21: 자료/item/item_images/<id>.webp(내용은 40×40 PNG)도 읽는다. 내용이 PNG 라 <id>.png 로 복사한다.
const ITEM_ICON_SRC = path.join(SRC, 'item');
const ITEM_ICON_OUT = path.join(OUT, 'item');
const itemIconDirs = [ITEM_ICON_SRC, path.join(ITEM_ICON_SRC, 'item_images')].filter((dir) => fs.existsSync(dir));
const unknownItemIcons = [];
for (const dir of itemIconDirs) {
  for (const file of fs.readdirSync(dir)) {
    if (!/\.(png|webp)$/i.test(file)) continue;
    const id = toId(path.basename(file, path.extname(file)));
    if (!items[id]) {
      unknownItemIcons.push(file);
      continue;
    }
    copyExact(path.join(dir, file), path.join(ITEM_ICON_OUT, `${id}.png`));
  }
}
if (unknownItemIcons.length > 0) {
  console.log(`도구 아이콘인데 아는 도구가 아님(무시) ${unknownItemIcons.length}개: ${unknownItemIcons.slice(0, 12).join(', ')}${unknownItemIcons.length > 12 ? ' …' : ''}`);
}
const itemIcons = fs.existsSync(ITEM_ICON_OUT)
  ? fs.readdirSync(ITEM_ICON_OUT).filter((file) => file.endsWith('.png')).length
  : 0;
fs.writeFileSync(path.join(DATA_OUT, 'learnsets.json'), JSON.stringify(learnsets));
copy(path.join(SRC, 'data', 'types.json'), path.join(DATA_OUT, 'types.json'));
copy(path.join(SRC, 'data', 'typechart.json'), path.join(DATA_OUT, 'typechart.json'));

// ---- 훈련 (자료/ui/training) ----
// training bg.png(250×143 배경) → assets/ui/training/training-bg.png, sandback.png(21×22 샌드백) → sandbag.png (src/ui/trainingScreen.ts)
{
  const trainingDir = path.join(SRC, 'ui', 'training');
  if (fs.existsSync(trainingDir)) {
    copyExact(path.join(trainingDir, 'training bg.png'), path.join(OUT, 'ui', 'training', 'training-bg.png'));
    copyExact(path.join(trainingDir, 'sandback.png'), path.join(OUT, 'ui', 'training', 'sandbag.png'));
  } else {
    console.warn('자료/ui/training 이 없습니다: 훈련 그림을 굽지 않았습니다.');
  }
}

// ---- 알 부화장 (2026-10-24, 자료/ui/부화장) ----
// 1024×1536 원본을 변환하지 않고 복사한다. 둥지 그림은 화면에서 CSS로만 자른다.
{
  const hatcheryDir = path.join(SRC, 'ui', '부화장');
  if (fs.existsSync(hatcheryDir)) {
    copyExact(path.join(hatcheryDir, 'egg in.png'), path.join(OUT, 'ui', 'hatchery', 'egg-in.png'));
    copyExact(path.join(hatcheryDir, 'empty.png'), path.join(OUT, 'ui', 'hatchery', 'empty.png'));
  } else {
    console.warn('자료/ui/부화장 이 없습니다: 알 둥지 그림을 복사하지 않았습니다.');
  }
}

// ---- 리그 (2026-10-21, src/app/league.ts) ----
// CPU 팀 데이터 scripts/league-settings.json → data/leagues.json, 트레이너 그림 자료/league/trainers/* → league/trainers/
// (개발자 모드 '리그 설정'이 저장할 때도 둘 다 바로 쓴다, vite.config.ts)
{
  const leagueSettings = path.join(ROOT, 'scripts', 'league-settings.json');
  if (fs.existsSync(leagueSettings)) copyExact(leagueSettings, path.join(OUT, 'data', 'leagues.json'));
  const trainerDir = path.join(SRC, 'league', 'trainers');
  if (fs.existsSync(trainerDir)) {
    for (const file of fs.readdirSync(trainerDir)) {
      if (/\.(png|webp|jpe?g|gif)$/i.test(file)) copyExact(path.join(trainerDir, file), path.join(OUT, 'league', 'trainers', file));
    }
  }
}

// ---- 타이틀 매치 (2026-10-21, src/app/titleMatch.ts) ----
// 매치 데이터 scripts/title-matches.json → data/title_matches.json (개발자 모드 '타이틀 매치' 탭이 저장할 때도 둘 다 쓴다, vite.config.ts)
// 배경·메달은 brave-ui.mjs 가 굽는다.
{
  const titleMatches = path.join(ROOT, 'scripts', 'title-matches.json');
  if (fs.existsSync(titleMatches)) copyExact(titleMatches, path.join(OUT, 'data', 'title_matches.json'));
}

// ---- 아르바이트 (자료/ui/아르바이트) ----
// 아르바이트 배경/0N_<이름>.png(250×143) → assets/ui/parttime/<id>.png (한글 파일 이름 대신 id, 규칙 src/app/partTime.ts)
{
  const jobDir = path.join(SRC, 'ui', '아르바이트', '아르바이트 배경');
  const ids = { '01': 'power', '02': 'construction', '03': 'delivery', '04': 'center', '05': 'pharmacy', '06': 'haunt', '07': 'polar' };
  if (fs.existsSync(jobDir)) {
    for (const file of fs.readdirSync(jobDir)) {
      const id = ids[file.slice(0, 2)];
      if (id && file.endsWith('.png')) copyExact(path.join(jobDir, file), path.join(OUT, 'ui', 'parttime', `${id}.png`));
    }
  } else {
    console.warn('자료/ui/아르바이트 가 없습니다: 아르바이트 배경을 굽지 않았습니다.');
  }
}

// ---- 사파리존 (자료/ui/safari zone) ----
// - 맵 그림 safari map/<번호>_<이름>.webp(4320×2640) → assets/safari/<id>.webp (한글 이름을 주소로 쓰지 않으려고 id 로)
// - map info.json → data/safari_maps.json. 타입은 한글('풀') → 영문 키('Grass'), '전체' → 'all'.
// - 목록 미리보기(assets/safari/thumb/<id>.webp)는 webp 를 줄일 도구가 없어 scripts/safari-thumbs.cjs(Electron)로 따로 굽는다
//   (npm run safari-thumbs). 없으면 경고만 한다.
{
  const safariDir = path.join(SRC, 'ui', 'safari zone');
  const infoFile = path.join(safariDir, 'map info.json');
  if (fs.existsSync(infoFile)) {
    const typeData = JSON.parse(fs.readFileSync(path.join(SRC, 'data', 'types.json'), 'utf8')).types;
    const typeByKo = new Map(Object.entries(typeData).map(([key, value]) => [value.ko, key]));
    const info = JSON.parse(fs.readFileSync(infoFile, 'utf8')).safari_zone_maps;
    const maps = [];
    for (const map of info) {
      const types = map.types.map((ko) => (ko === '전체' ? 'all' : typeByKo.get(ko)));
      if (types.some((type) => !type)) throw new Error(`사파리 맵 ${map.name}: 모르는 타입 ${map.types.join(', ')}`);
      copyExact(path.join(safariDir, 'safari map', map.filename), path.join(OUT, 'safari', `${map.id}.webp`));
      if (!fs.existsSync(path.join(OUT, 'safari', 'thumb', `${map.id}.webp`))) {
        console.warn(`사파리 맵 ${map.name}: 미리보기가 없습니다. npm run safari-thumbs 를 실행하세요.`);
      }
      maps.push({ id: map.id, name: map.name, tier: map.tier, price: map.price, types });
    }
    writeExact(path.join(DATA_OUT, 'safari_maps.json'), Buffer.from(JSON.stringify(maps)));
  }
  // 포획 아이템 그림: ball/·food/·throw/ 의 webp → assets/safari/items/<이름>.webp (pokeball, oranberry, floatstone …)
  for (const folder of ['ball', 'food', 'throw']) {
    const dir = path.join(safariDir, folder);
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir)) {
      if (file.endsWith('.webp')) copyExact(path.join(dir, file), path.join(OUT, 'safari', 'items', file));
    }
  }
  // 포획 규칙 수치 (경계도·포획 보정·행동·볼 배율). 게임은 src/app/safariCatch.ts 가 같은 값을 쓴다.
  const catchFile = path.join(safariDir, 'catch.json');
  if (fs.existsSync(catchFile)) copyExact(catchFile, path.join(DATA_OUT, 'safari_catch.json'));
}

// ---- 기술 이펙트 ----
// 자료/move_VFX 의 모든 시퀀스("이펙트번호/시퀀스번호")를 프레임들을 한 장에 모은 시트로 만든다.
// 어느 기술이 어느 시퀀스를 쓰는지는 scripts/move-settings.json 에 있고, 개발자 모드에서 바꿀 수 있도록
// 쓰이지 않는 시퀀스도 전부 내보낸다. 이미 만든 시트는 건너뛴다 (다시 만들려면 --force).
const moveSettings = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'scripts', 'move-settings.json'), 'utf8'),
);
const VFX_SRC = path.join(SRC, 'move_VFX');
const VFX_OUT = path.join(OUT, 'vfx');
const VFX_MANIFEST = path.join(DATA_OUT, 'vfx.json');
fs.mkdirSync(VFX_OUT, { recursive: true });
const force = process.argv.includes('--force');
const previousSheets =
  !force && fs.existsSync(VFX_MANIFEST) ? JSON.parse(fs.readFileSync(VFX_MANIFEST, 'utf8')).sheets : {};

const vfxRefs = [];
for (const effect of fs.readdirSync(VFX_SRC).sort()) {
  const effectDir = path.join(VFX_SRC, effect);
  if (!fs.statSync(effectDir).isDirectory()) continue;
  for (const seq of fs.readdirSync(effectDir).sort()) {
    if (/^\d{3}$/.test(seq)) vfxRefs.push(`${effect}/${seq}`);
  }
}

const MAX_SHEET_WIDTH = 4096;
const sheets = {};
let packed = 0;
for (const ref of vfxRefs) {
  const file = `${ref.replace('/', '_')}.png`;
  if (previousSheets[ref] && fs.existsSync(path.join(VFX_OUT, file))) {
    sheets[ref] = previousSheets[ref];
    continue;
  }
  const dir = path.join(VFX_SRC, ...ref.split('/'));
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
  if (files.length === 0) continue;
  packed++;
  const frames = files.map((file) => PNG.sync.read(fs.readFileSync(path.join(dir, file))));
  const w = Math.max(...frames.map((frame) => frame.width));
  const h = Math.max(...frames.map((frame) => frame.height));
  const cols = Math.max(1, Math.min(frames.length, Math.floor(MAX_SHEET_WIDTH / w)));
  const rows = Math.ceil(frames.length / cols);
  const sheet = new PNG({ width: cols * w, height: rows * h });
  frames.forEach((frame, i) => {
    // 크기가 다른 프레임은 칸 가운데에 맞춘다.
    const x = (i % cols) * w + ((w - frame.width) >> 1);
    const y = Math.floor(i / cols) * h + ((h - frame.height) >> 1);
    PNG.bitblt(frame, sheet, 0, 0, frame.width, frame.height, x, y);
  });
  fs.writeFileSync(path.join(VFX_OUT, file), PNG.sync.write(sheet));
  sheets[ref] = { file, w, h, frames: frames.length, cols };
}

// 설정에서 가리키는 시퀀스가 실제로 있는지 확인한다. ('none' = 없음 은 번호가 아니라서 건너뛴다.)
const missingVfx = new Set();
(function check(value) {
  if (typeof value === 'string') {
    if (/^\d{4}\/\d{3}$/.test(value) && !sheets[value]) missingVfx.add(value);
  } else if (value && typeof value === 'object') {
    Object.values(value).forEach(check);
  }
})(moveSettings);
// 게임이 읽는 파일: 시트 목록 + 기술 설정. 개발자 모드에서 저장하면 vite.config.ts 가 settings 만 갈아 끼운다.
fs.writeFileSync(VFX_MANIFEST, JSON.stringify({ sheets, settings: moveSettings }));

// 대타출동 인형: 5방향 한 장 시트(자료/move_VFX/0300/Substitute.png). move_VFX 의 3자리 시퀀스 폴더가
// 아니라 단일 파일이라 위 VFX 시퀀스 처리에서 빠진다. 스프라이트처럼 따로 복사한다.
const substituteSheet = path.join(SRC, 'move_VFX', '0300', 'Substitute.png');
if (fs.existsSync(substituteSheet)) {
  copy(substituteSheet, path.join(OUT, 'sprite', 'substitute.png'));
}

// ---- 유지 효과의 지속시간 · 피해량 · 상태연출 ----
// 개발자 모드 ('지속시간' · '상태연출' 탭)에서 바꾼 값은 scripts/duration-settings.json 에 있고,
// 게임은 이 파일을 읽는다. 손으로 고친 경우에도 npm run assets 로 여기에 옮겨 준다.
const DURATION_SETTINGS = path.join(ROOT, 'scripts', 'duration-settings.json');
const durationSettings = fs.existsSync(DURATION_SETTINGS)
  ? JSON.parse(fs.readFileSync(DURATION_SETTINGS, 'utf8'))
  : {};
fs.writeFileSync(
  path.join(DATA_OUT, 'durations.json'),
  JSON.stringify({
    durations: durationSettings.durations ?? {},
    damage: durationSettings.damage ?? {},
    ailmentFx: durationSettings.ailmentFx ?? {},
  }),
);

const available = roster.filter((entry) => entry.available);
console.log(`목록 ${roster.length}줄 / 출전 가능 ${available.length} / 출전 불가 ${unavailable.length}`);
for (const anim of FAINT_CANDIDATES) {
  console.log(`  기절 모션 ${anim}: ${available.filter((e) => e.faintAnim === anim).length}`);
}
console.log(`초상화 없음: ${roster.filter((entry) => !entry.portrait).length}`);
console.log(`도구 ${Object.keys(items).length}개 (아이콘 있음 ${itemIcons}개)`);
console.log(`맵 ${mapList.length}개: ${mapList.map((map) => `${map.key} ${map.width}×${map.height}`).join(' · ')}`);
console.log(`새로 복사한 파일: ${copied}`);
console.log(
  `기술 ${Object.keys(moves).length}개 (한글 설명 ${Object.values(moves).filter((m) => m.descKo).length}개), ` +
    `기술 목록 ${Object.keys(learnsets).length}종, 이펙트 시트 ${Object.keys(sheets).length}장 (새로 만든 것 ${packed}장)`,
);
for (const anim of OPTIONAL) {
  console.log(`  ${anim} 모션 보유: ${available.filter((e) => e.extraAnims.includes(anim)).length}`);
}
if (noData.length > 0) console.log(`기술 데이터 없음:\n  ${noData.join('\n  ')}`);
if (missingVfx.size > 0) console.log(`설정에 있지만 없는 이펙트: ${[...missingVfx].join(', ')}`);
if (noStats.length > 0) console.log(`종족값 없음(기본값 사용):\n  ${noStats.join('\n  ')}`);
if (unavailable.length > 0) console.log(`출전 불가:\n  ${unavailable.join('\n  ')}`);
