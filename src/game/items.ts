// 지닌 도구의 효과. 효과는 데이터(자료/data/items.json)에 없어서 도구마다 여기에 적는다.
// 특성과 같은 훅(AbilityEffect)으로 적고, abilities.ts 의 effectOf 가 특성의 효과와 하나로 합쳐서 돌려준다.
//
// 원작 개념을 옮긴 방식:
// - 매 턴 → STATS.turnTicks 마다 (onTurn)
// - 한 번만 쓰는 도구 → 한 판에 한 번 (쓰면 없어진다)
// - 먼저 행동 → 그 기술의 발동 시간이 절반, 나중에 행동 → 발동 시간 1.5배
// - 기술 고정(구애 시리즈) → 처음 쓴 기술만 계속 쓴다 (무아지경과 같은 lockMove)
// - HP 가 1/4 이하일 때 먹는 열매는 먹보 특성이면 1/2 이하일 때 먹는다
import { effectOf, type AbilityEffect, type Battle, type HitCtx } from './abilities';
import { NATURES, type StatKey } from './build';
import { DATA } from './data';
import { SAND_IMMUNE_TYPES, terrainNow, type Terrain, type Weather } from './climate';
import { duringText, intervalText, isPermanentSpan, PERMANENT_TEXT, spanText } from './durationText';
import { hasCat, type Ailment, type StageKey } from './moveParser';
import type { BattleStat, Pokemon } from './pokemon';
import { STATS } from './stats';

/** 나무열매: 언제 스스로 먹는지와, 먹었을 때 일어나는 일 */
export interface BerryDef {
  /** 스스로 먹는 조건. 없으면 스스로는 먹지 않는다 (맞았을 때 반응하는 열매 등) */
  when?: (self: Pokemon) => boolean;
  /** 먹었을 때의 효과. scale 은 숙성 특성이면 2, 아니면 1 */
  eat: (self: Pokemon, battle: Battle, scale: number) => void;
}

export interface ItemDef {
  effect: AbilityEffect;
  /** 효과가 한 번 나오면 없어지는 도구 (반감 열매, 노말주얼, 기합의띠 등) */
  single?: boolean;
  /** 이 포켓몬이 지녔을 때만 효과가 있다 (전기구슬은 피카츄 등) */
  only?: (self: Pokemon) => boolean;
  berry?: BerryDef;
  /** 지니면 손해인 도구. AI 가 트릭·바꿔치기로 떠넘길지 판단할 때 본다 */
  harmful?: boolean;
}

const part = (p: Pokemon, f: number): number => Math.max(1, Math.floor(p.maxHp * f));
const pinch = (self: Pokemon): boolean =>
  self.hp * (effectOf(self).gluttony ? 2 : 4) <= self.maxHp;
const half = (self: Pokemon): boolean => self.hp * 2 <= self.maxHp;
const isSpecies = (...ids: string[]) => (self: Pokemon) =>
  ids.some((id) => (self.entry.dataId ?? '').startsWith(id));

// ---- 같은 꼴을 만드는 함수들 ----

/** 이 타입의 기술이 1.2배 */
const typeBoost = (type: string): ItemDef => ({
  effect: { power: (hit) => (hit.type === type ? 1.2 : 1) },
});

/** 이 타입들의 기술이 1.2배 (특정 포켓몬 전용 구슬) */
const speciesBoost = (species: string[], types: string[]): ItemDef => ({
  effect: { power: (hit) => (types.includes(hit.type) ? 1.2 : 1) },
  only: isSpecies(...species),
});

/** 이 능력치가 mult 배 */
const statMult = (key: BattleStat, mult: number): AbilityEffect => ({
  stat: (_self, k) => (k === key ? mult : 1),
});

/** 스스로 먹는 열매 */
const berry = (when: (self: Pokemon) => boolean, eat: BerryDef['eat']): ItemDef => ({
  effect: {
    onTick: (self, _foe, battle) => {
      if (when(self)) battle.eatBerry(self);
    },
  },
  berry: { when, eat },
});

/** 이 상태이상이 걸리면 먹어서 낫는 열매 */
const cureBerry = (...ailments: Ailment[]): ItemDef =>
  berry(
    (self) =>
      (self.ailment !== null && ailments.includes(self.ailment)) ||
      (ailments.includes('confusion') && self.confusionTicks > 0),
    (self) => {
      if (self.ailment && ailments.includes(self.ailment)) self.cureAilment();
      if (ailments.includes('confusion')) self.confusionTicks = 0;
    },
  );

/** HP 가 1/4 이하가 되면 먹어서 이 랭크가 오르는 열매 */
const pinchBerry = (stat: StageKey): ItemDef =>
  berry(pinch, (self, battle, scale) => {
    battle.changeStage(self, stat, scale, self);
  });

/** HP 가 1/4 이하가 되면 먹어서 1/3 을 회복하고, 이 능력치가 내려가는 성격이면 혼란에 빠지는 열매 */
const confuseBerry = (dislikes: StatKey): ItemDef =>
  berry(pinch, (self, battle, scale) => {
    battle.heal(self, self.maxHp * (1 / 3) * scale);
    const nature = NATURES.find((n) => n.id === self.build.nature);
    if (nature?.down === dislikes) battle.tryAilment(self, 'confusion', null);
  });

/** 효과가 굉장한 이 타입의 기술을 한 번 절반으로 줄이는 열매 (anyEff 면 상성과 상관없이) */
const resistBerry = (type: string, anyEff = false): ItemDef => ({
  effect: {
    damage: (hit) => (hit.type === type && (anyEff || hit.eff > 1) ? 0.5 : 1),
  },
  single: true,
  berry: { eat: () => undefined },
});

/** 조건에 맞는 공격기에 맞으면 한 번 발동하고 없어지는 도구 */
const onHitOnce = (
  when: (hit: HitCtx) => boolean,
  react: (hit: HitCtx, battle: Battle) => void,
  isBerry = false,
): ItemDef => ({
  effect: {
    onHit: (hit, battle) => {
      if (!when(hit)) return;
      if (isBerry) {
        battle.eatBerry(hit.target);
      } else {
        battle.useItem(hit.target, true);
        react(hit, battle);
      }
    },
  },
  // 나무열매는 먹었을 때의 효과로 적어 두어야 벌레먹기 등으로 먹혔을 때도 같은 일이 일어난다.
  berry: isBerry ? { eat: () => undefined } : undefined,
});

/** 이 필드가 깔리면 한 번 발동해서 이 랭크가 오르는 시드 */
const seed = (terrain: Terrain, stat: StageKey): ItemDef => ({
  effect: {
    onClimate: (self, battle) => {
      if (terrainNow() !== terrain || !self.alive) return;
      battle.useItem(self, true);
      battle.changeStage(self, stat, 1, self);
    },
  },
});

/** 자신이 부른 이 날씨가 더 오래 간다 */
const weatherRock = (weather: Weather): ItemDef => ({
  effect: { extendWeather: weather },
});

/** 구애 시리즈: 이 능력치가 1.5배가 되지만 처음 쓴 기술만 쓸 수 있다 */
const choice = (key: BattleStat): ItemDef => ({
  effect: { ...statMult(key, 1.5), lockMove: true },
});

/** 스피드가 절반이 되는 도구 (파워 시리즈) */
const heavy = (): ItemDef => ({ effect: statMult('spe', 0.5), harmful: true });

/** 플레이트가 바꾸는 타입 (멀티타입 특성이 쓴다) */
export const PLATE_TYPES: Record<string, string> = {
  dracoplate: 'Dragon',
  dreadplate: 'Dark',
  earthplate: 'Ground',
  fistplate: 'Fighting',
  flameplate: 'Fire',
  icicleplate: 'Ice',
  insectplate: 'Bug',
  ironplate: 'Steel',
  meadowplate: 'Grass',
  mindplate: 'Psychic',
  pixieplate: 'Fairy',
  skyplate: 'Flying',
  splashplate: 'Water',
  spookyplate: 'Ghost',
  stoneplate: 'Rock',
  toxicplate: 'Poison',
  zapplate: 'Electric',
};

const TYPE_ITEMS: Record<string, string> = {
  blackbelt: 'Fighting',
  blackglasses: 'Dark',
  charcoal: 'Fire',
  dragonfang: 'Dragon',
  fairyfeather: 'Fairy',
  hardstone: 'Rock',
  magnet: 'Electric',
  metalcoat: 'Steel',
  miracleseed: 'Grass',
  mysticwater: 'Water',
  nevermeltice: 'Ice',
  poisonbarb: 'Poison',
  sharpbeak: 'Flying',
  silkscarf: 'Normal',
  silverpowder: 'Bug',
  softsand: 'Ground',
  spelltag: 'Ghost',
  twistedspoon: 'Psychic',
};

const RESIST_BERRIES: Record<string, string> = {
  occaberry: 'Fire',
  passhoberry: 'Water',
  wacanberry: 'Electric',
  rindoberry: 'Grass',
  yacheberry: 'Ice',
  chopleberry: 'Fighting',
  kebiaberry: 'Poison',
  shucaberry: 'Ground',
  cobaberry: 'Flying',
  payapaberry: 'Psychic',
  tangaberry: 'Bug',
  chartiberry: 'Rock',
  kasibberry: 'Ghost',
  habanberry: 'Dragon',
  colburberry: 'Dark',
  babiriberry: 'Steel',
  roseliberry: 'Fairy',
};

const STAR_STATS: StageKey[] = ['atk', 'def', 'spa', 'spd', 'spe'];

// ---- 구현한 도구 ----

export const ITEMS: Record<string, ItemDef> = {
  // 타입 강화
  ...Object.fromEntries(Object.entries(TYPE_ITEMS).map(([id, type]) => [id, typeBoost(type)])),
  ...Object.fromEntries(Object.entries(PLATE_TYPES).map(([id, type]) => [id, typeBoost(type)])),
  adamantorb: speciesBoost(['dialga'], ['Steel', 'Dragon']),
  adamantcrystal: speciesBoost(['dialga'], ['Steel', 'Dragon']),
  lustrousorb: speciesBoost(['palkia'], ['Water', 'Dragon']),
  lustrousglobe: speciesBoost(['palkia'], ['Water', 'Dragon']),
  griseousorb: speciesBoost(['giratina'], ['Ghost', 'Dragon']),
  griseouscore: speciesBoost(['giratina'], ['Ghost', 'Dragon']),
  souldew: speciesBoost(['latias', 'latios'], ['Dragon', 'Psychic']),
  cornerstonemask: { effect: { power: () => 1.2 }, only: isSpecies('ogerponcornerstone') },
  hearthflamemask: { effect: { power: () => 1.2 }, only: isSpecies('ogerponhearthflame') },
  wellspringmask: { effect: { power: () => 1.2 }, only: isSpecies('ogerponwellspring') },

  // 위력·능력치
  muscleband: { effect: { power: (hit) => (hit.physical ? 1.1 : 1) } },
  wiseglasses: { effect: { power: (hit) => (hit.physical ? 1 : 1.1) } },
  expertbelt: { effect: { power: (hit) => (hit.eff > 1 ? 1.2 : 1) } },
  lifeorb: {
    effect: {
      power: () => STATS.lifeOrbPower,
      // 기술 한 번에 한 번만 깎인다 (연속 공격이 여러 번 맞아도).
      onDealt: (hit, battle) => {
        const user = hit.user;
        if (!user.alive || user.itemState.orb === user.useSerial) return;
        user.itemState.orb = user.useSerial;
        battle.hurt(user, part(user, STATS.lifeOrbRecoil));
      },
    },
  },
  normalgem: { effect: { power: (hit) => (hit.type === 'Normal' ? 1.3 : 1) }, single: true },
  metronome: {
    effect: {
      power: (hit) =>
        1 + 0.2 * Math.min(5, hit.user.itemState.streakMove === moveKey(hit.move.id) ? hit.user.itemState.streak : 0),
      // 같은 기술을 이어서 쓰면 쌓이고, 다른 기술을 쓰면 처음으로 돌아간다.
      onUse: (self, move) => {
        const key = moveKey(move.id);
        self.itemState.streak = self.itemState.lastMove === key ? (self.itemState.streak ?? 0) + 1 : 0;
        self.itemState.lastMove = key;
        self.itemState.streakMove = key;
      },
    },
  },
  lightball: { effect: { stat: (_s, k) => (k === 'atk' || k === 'spa' ? 2 : 1) }, only: isSpecies('pikachu') },
  assaultvest: {
    effect: { ...statMult('spd', 1.5), noStatusMoves: true },
  },
  choiceband: choice('atk'),
  choicespecs: choice('spa'),
  choicescarf: choice('spe'),

  // 급소·풀죽음·명중
  scopelens: { effect: { critStage: 1 } },
  razorclaw: { effect: { critStage: 1 } },
  leek: { effect: { critStage: 2 }, only: isSpecies('farfetchd', 'sirfetchd') },
  kingsrock: { effect: { flinchChance: 0.1 } },
  razorfang: { effect: { flinchChance: 0.1 } },
  widelens: { effect: { accuracy: () => 1.1 } },
  zoomlens: {
    effect: {
      accuracy: (self) => (self.foe && self.stat('spe') < self.foe.stat('spe') ? 1.2 : 1),
    },
  },
  brightpowder: { effect: { evasion: () => 0.9 } },

  // 속도·순서
  quickclaw: { effect: { quickDraw: 0.2 } },
  custapberry: berry(
    pinch,
    (self) => {
      self.quickNext = true;
    },
  ),
  laggingtail: {
    effect: { windup: () => 1.5 },
    harmful: true,
  },
  ironball: {
    effect: { ...statMult('spe', 0.5), grounded: true },
    harmful: true,
  },
  poweranklet: heavy(),
  powerband: heavy(),
  powerbelt: heavy(),
  powerbracer: heavy(),
  powerlens: heavy(),
  powerweight: heavy(),

  // 회복
  leftovers: {
    effect: {
      onTurn: (self, _foe, battle) => {
        if (self.hp >= self.maxHp) return;
        battle.useItem(self);
        battle.heal(self, self.maxHp * STATS.leftoversHeal);
      },
    },
  },
  blacksludge: {
    effect: {
      onTurn: (self, _foe, battle) => {
        if (self.types.includes('Poison')) {
          if (self.hp >= self.maxHp) return;
          battle.useItem(self);
          battle.heal(self, self.maxHp * STATS.leftoversHeal);
        } else {
          battle.useItem(self);
          battle.hurt(self, part(self, STATS.itemChip));
        }
      },
    },
  },
  shellbell: {
    effect: {
      onDealt: (hit, battle) => {
        if (!hit.user.alive || hit.user.hp >= hit.user.maxHp || hit.damage <= 0) return;
        battle.heal(hit.user, Math.max(1, hit.damage / 8));
      },
    },
  },
  bigroot: {
    effect: { drainScale: 1.3 },
  },
  sitrusberry: berry(half, (self, battle, scale) => {
    battle.heal(self, self.maxHp * (1 / 4) * scale);
  }),
  oranberry: berry(half, (self, battle, scale) => {
    battle.heal(self, 10 * scale);
  }),
  figyberry: confuseBerry('atk'),
  wikiberry: confuseBerry('spa'),
  magoberry: confuseBerry('spe'),
  aguavberry: confuseBerry('spd'),
  iapapaberry: confuseBerry('def'),
  enigmaberry: {
    effect: {
      onHit: (hit, battle) => {
        if (hit.eff > 1 && hit.target.alive) battle.eatBerry(hit.target);
      },
    },
    berry: {
      eat: (self, battle, scale) => {
        battle.heal(self, self.maxHp * (1 / 4) * scale);
      },
    },
  },

  // 상태 회복
  cheriberry: cureBerry('par'),
  chestoberry: cureBerry('slp'),
  pechaberry: cureBerry('psn', 'tox'),
  rawstberry: cureBerry('brn'),
  aspearberry: cureBerry('frz'),
  persimberry: cureBerry('confusion'),
  lumberry: cureBerry('par', 'slp', 'psn', 'tox', 'brn', 'frz', 'confusion'),
  whiteherb: {
    effect: {
      onTick: (self, _foe, battle) => {
        const lowered = STAGE_KEYS.filter((stat) => self.stages[stat] < 0);
        if (lowered.length === 0 || !self.alive) return;
        battle.useItem(self, true);
        for (const stat of lowered) self.resetStage(stat);
      },
    },
  },

  // 위기에 발동하는 열매
  liechiberry: pinchBerry('atk'),
  ganlonberry: pinchBerry('def'),
  salacberry: pinchBerry('spe'),
  petayaberry: pinchBerry('spa'),
  apicotberry: pinchBerry('spd'),
  starfberry: berry(pinch, (self, battle, scale) => {
    const stat = STAR_STATS[Math.floor(Math.random() * STAR_STATS.length)];
    battle.changeStage(self, stat, 2 * scale, self);
  }),
  lansatberry: berry(
    pinch,
    (self) => {
      self.critBoost = 2;
      self.critBoostTicks = STATS.stageTicks;
    },
  ),
  micleberry: berry(
    pinch,
    (self, _battle, scale) => {
      self.accuracyNext = 1 + 0.2 * scale;
    },
  ),
  leppaberry: berry(
    (self) => self.pp.some((left, i) => left <= 0 && self.maxPp[i] > 0 && Number.isFinite(self.maxPp[i])),
    (self, _battle, scale) => {
      const index = self.pp.findIndex((left, i) => left <= 0 && Number.isFinite(self.maxPp[i]));
      if (index >= 0) self.pp[index] = Math.min(self.maxPp[index], 10 * scale);
    },
  ),

  // 반감 열매
  ...Object.fromEntries(Object.entries(RESIST_BERRIES).map(([id, type]) => [id, resistBerry(type)])),
  chilanberry: resistBerry('Normal', true),

  // 맞았을 때
  rockyhelmet: {
    effect: {
      onHit: (hit, battle) => {
        if (!hit.contact || !hit.user.alive) return;
        battle.useItem(hit.target);
        battle.hurt(hit.user, part(hit.user, STATS.rockyHelmetDamage));
      },
    },
  },
  weaknesspolicy: onHitOnce(
    (hit) => hit.eff > 1 && hit.target.alive,
    (hit, battle) => {
      battle.changeStage(hit.target, 'atk', 2, hit.target);
      battle.changeStage(hit.target, 'spa', 2, hit.target);
    },
  ),
  airballoon: {
    effect: {
      immune: (hit) => hit.type === 'Ground',
      airborne: true,
      // 공격기에 맞으면 터진다.
      onHit: (hit, battle) => {
        if (hit.target.alive) battle.useItem(hit.target, true);
      },
    },
  },
  // 쓰러질 피해를 HP 1 로 버티는 도구 (기합의띠는 한 번, 기합의머리띠는 그때마다 확률로)
  focussash: {
    // HP 와 상관없이 쓰러질 피해를 받으면 한 번 HP 1 로 버티고 없어진다.
    effect: { endure: () => true },
    single: true,
  },
  focusband: { effect: { endure: () => Math.random() < 0.1 } },
  absorbbulb: onHitOnce(
    (hit) => hit.type === 'Water',
    (hit, battle) => battle.changeStage(hit.target, 'spa', 1, hit.target),
  ),
  cellbattery: onHitOnce(
    (hit) => hit.type === 'Electric',
    (hit, battle) => battle.changeStage(hit.target, 'atk', 1, hit.target),
  ),
  luminousmoss: onHitOnce(
    (hit) => hit.type === 'Water',
    (hit, battle) => battle.changeStage(hit.target, 'spd', 1, hit.target),
  ),
  snowball: onHitOnce(
    (hit) => hit.type === 'Ice',
    (hit, battle) => battle.changeStage(hit.target, 'atk', 1, hit.target),
  ),
  keeberry: {
    ...onHitOnce((hit) => hit.physical && hit.target.alive, () => undefined, true),
    berry: { eat: (self, battle, scale) => void battle.changeStage(self, 'def', scale, self) },
  },
  marangaberry: {
    ...onHitOnce((hit) => !hit.physical && hit.target.alive, () => undefined, true),
    berry: { eat: (self, battle, scale) => void battle.changeStage(self, 'spd', scale, self) },
  },
  jabocaberry: {
    ...onHitOnce((hit) => hit.physical && hit.user.alive, () => undefined, true),
    berry: {
      eat: (self, battle, scale) => {
        if (self.foe?.alive) battle.hurt(self.foe, part(self.foe, (1 / 8) * scale));
      },
    },
  },
  rowapberry: {
    ...onHitOnce((hit) => !hit.physical && hit.user.alive, () => undefined, true),
    berry: {
      eat: (self, battle, scale) => {
        if (self.foe?.alive) battle.hurt(self.foe, part(self.foe, (1 / 8) * scale));
      },
    },
  },
  stickybarb: {
    effect: {
      onTurn: (self, _foe, battle) => {
        battle.useItem(self);
        battle.hurt(self, part(self, STATS.itemChip));
      },
      // 접촉해 온 상대가 도구를 들고 있지 않으면 옮겨 붙는다.
      onHit: (hit, battle) => {
        if (hit.contact && hit.user.alive && !hit.user.item) battle.stealItem(hit.user, hit.target);
      },
    },
    harmful: true,
  },

  // 날씨·필드
  heatrock: weatherRock('sun'),
  damprock: weatherRock('rain'),
  smoothrock: weatherRock('sand'),
  icyrock: weatherRock('snow'),
  terrainextender: {
    effect: { extendTerrain: true },
  },
  electricseed: seed('electric', 'def'),
  grassyseed: seed('grassy', 'def'),
  mistyseed: seed('misty', 'spd'),
  psychicseed: seed('psychic', 'spd'),
  utilityumbrella: {
    effect: { ignoreSunRain: true },
  },
  safetygoggles: {
    effect: { weatherProof: true, powderImmune: true },
  },

  // 그 밖
  flameorb: {
    effect: {
      onTurn: (self, _foe, battle) => {
        if (self.canGetAilment('brn', null)) {
          battle.useItem(self);
          battle.tryAilment(self, 'brn', null);
        }
      },
    },
    harmful: true,
  },
  toxicorb: {
    effect: {
      onTurn: (self, _foe, battle) => {
        if (self.canGetAilment('tox', null)) {
          battle.useItem(self);
          battle.tryAilment(self, 'tox', null);
        }
      },
    },
    harmful: true,
  },
  clearamulet: {
    effect: {
      stage: (self, _stat, amount, source) =>
        amount < 0 && source !== null && source !== self ? 0 : amount,
    },
  },
  covertcloak: { effect: { noSecondaryTaken: true } },
  punchingglove: {
    effect: {
      power: (hit) => (hasCat(hit.move, 'punch') ? 1.1 : 1),
      // 펀치 계열 기술만 접촉으로 치지 않는다 (울퉁불퉁멧·까칠한피부 등이 발동하지 않는다).
      noContact: (move) => hasCat(move, 'punch'),
    },
  },
  throatspray: {
    effect: {
      onUse: (self, move, battle) => {
        if (!hasCat(move, 'sound')) return;
        if (battle.changeStage(self, 'spa', 1, self) !== 0) battle.useItem(self, true);
      },
    },
  },
  protectivepads: {
    effect: { noContact: true },
  },
  abilityshield: {
    effect: { abilityShield: true },
  },
  ringtarget: {
    effect: { ringTarget: true },
    harmful: true,
  },
  blunderpolicy: {
    effect: {
      onMiss: (self, battle) => {
        if (!self.alive) return;
        battle.useItem(self, true);
        battle.changeStage(self, 'spe', 2, self);
      },
    },
  },
  adrenalineorb: {
    effect: {
      onIntimidated: (self, battle) => {
        battle.useItem(self, true);
        battle.changeStage(self, 'spe', 1, self);
      },
    },
  },
  // 교체와 얽힌 도구
  ejectbutton: {
    effect: {
      // 공격기에 맞으면 교체해 나간다 (벤치가 없으면 쓰이지 않는다).
      onHit: (hit, battle) => {
        if (hit.target.alive && battle.switchOut(hit.target)) battle.useItem(hit.target, true);
      },
    },
  },
  ejectpack: {
    effect: {
      // 랭크가 내려가면 교체해 나간다.
      onTick: (self, _foe, battle) => {
        if (!self.alive || !STAGE_KEYS.some((stat) => self.stages[stat] < 0)) return;
        if (battle.switchOut(self)) battle.useItem(self, true);
      },
    },
  },
  redcard: {
    effect: {
      // 공격기에 맞으면 때린 상대를 강제로 교체시킨다.
      onHit: (hit, battle) => {
        if (hit.target.alive && hit.user.alive && battle.forceSwitch(hit.user)) battle.useItem(hit.target, true);
      },
    },
  },
  shedshell: { effect: { freeSwitch: true } },
  heavydutyboots: { effect: { hazardImmune: true } },
  loadeddice: { effect: { loadedDice: true } },
  powerherb: {
    effect: { powerHerb: true },
  },
  gripclaw: {
    effect: { trapScale: 1.5 },
  },
  bindingband: {
    effect: { trapDamage: 4 / 3 },
  },
  boosterenergy: {
    effect: {
      onTick: (self, _foe, battle) => {
        if (self.abilityState.booster) return;
        if (self.ability !== 'protosynthesis' && self.ability !== 'quarkdrive') return;
        self.abilityState.booster = 1;
        battle.useItem(self, true);
      },
    },
  },
  mirrorherb: {
    effect: {
      onFoeBoost: (self, stat, amount, battle) => {
        if (!self.alive) return;
        battle.useItem(self, true);
        battle.changeStage(self, stat, amount, self);
      },
    },
  },
};

const STAGE_KEYS: StageKey[] = ['atk', 'def', 'spa', 'spd', 'spe', 'accuracy', 'evasion'];

/** 기술 ID 를 itemState(숫자만 담는다)에 넣기 위한 값 */
function moveKey(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return hash;
}

// ---- 메가스톤 ----

/** 이 도구가 메가스톤인지 (data 의 kind) */
export function isMegaStone(id: string): boolean {
  return DATA.items[id]?.kind === 'megaStone';
}

/** 메가스톤으로 메가진화했을 때의 모습의 roster 키. 이 게임에 그 모습이 없으면 null */
export function megaFormKey(id: string): string | null {
  return DATA.items[id]?.mega ?? null;
}

/** 이 게임에 메가진화하는 모습(스프라이트)이 없는 스톤을 고를 수 없는 이유 */
export const MEGA_STONE_MISSING = '메가진화 스프라이트 없음';

/**
 * 원래 모습이 아닌 폼만 메가진화하는 스톤 → 그 폼의 한글 이름.
 * 스톤 설명만으로는 어느 모습이 써야 하는지 알 수 없어서, 설명 앞에 이 이름을 붙인다.
 */
const MEGA_STONE_ONLY_FORMS: Record<string, string> = {
  floettite: '플라엣테(영원의 꽃)',
};

/** 메가스톤의 실제 동작 설명 (수치는 STATS, 흐름은 Game.requestMega 를 따른다) */
function megaStoneText(id: string): string {
  if (megaFormKey(id) === null) {
    return `지니게 해도 이 게임에는 메가진화하는 모습(스프라이트)이 없어서 효과가 없다. 친밀도 200이상인 포켓몬만 사용할 수 있습니다.`;
  }
  const only = MEGA_STONE_ONLY_FORMS[id];
  return (
    (only ? `${only}만 쓸 수 있다. ` : '') +
    '지니게 한 포켓몬이 이 스톤으로 메가진화할 수 있으면, 배틀 중 왼쪽의 메가진화 아이콘으로 ' +
    '한 번 메가진화한다. 모습·타입·종족값·특성이 바뀌고, HP·랭크·상태이상·기술은 그대로 이어진다. ' +
    '한 배틀에서 팀의 한 마리만 메가진화할 수 있고, 스톤은 메가진화한 뒤에도 지니고 있다. ' +
    '친밀도 200이상인 포켓몬만 사용할 수 있습니다.'
  );
}

// ---- 구현하지 않은 도구와 그 이유 ----

const REASONS: Record<string, string[]> = {
  '헤롱헤롱·도발·앵콜이 없음': ['destinyknot', 'mentalherb'],
  '벽(리플렉터·빛의장막)이 없음': ['lightclay'],
  '트릭룸이 없음': ['roomservice'],
  '무게가 없음': ['floatstone'],
  '폼체인지가 없음': ['rustedsword', 'rustedshield'],
  '진화 여부 데이터가 없음': ['eviolite'],
};

/** 구현하지 않은 도구 → 이유 */
export const UNIMPLEMENTED_ITEMS: Record<string, string> = {};
for (const [reason, ids] of Object.entries(REASONS)) {
  for (const id of ids) UNIMPLEMENTED_ITEMS[id] = reason;
}

// ---- 도구 설명 ----
// 데이터의 한글 설명은 원작의 것이라 수치가 없거나 이 게임의 수치와 다르다 (생명의구슬의 반동, 울퉁불퉁멧,
// 먹다남은음식 등은 조정했다). 그래서 선택 화면에는 여기서 실제 수치로 만든 설명을 보여 준다.
// 수치는 STATS 에서 읽어 오므로, 값을 고치면 설명도 따라 바뀐다.

/** 0.0208 → "1/48" */
const frac = (value: number): string => `1/${Math.round(1 / value)}`;
const secs = (ticks: number): string => `${Math.round((ticks / 60) * 10) / 10}초`;
const typeKo = (type: string): string => `${DATA.types[type]?.ko ?? type}타입`;
/** "2.5초" — 뒤에 "마다"·"뒤"가 붙는 값. 턴 간격이 '영구'면 "1년". */
const TURN = (): string => intervalText(STATS.turnTicks);
/** "2.5초" — 랭크 변화가 유지되는 시간. '영구'면 "배틀이 끝날 때까지". */
const STAGE_TIME = (): string => spanText(STATS.stageTicks);
const STAT_KO: Record<string, string> = {
  atk: '공격',
  def: '방어',
  spa: '특수공격',
  spd: '특수방어',
  spe: '스피드',
};
const CHOICE_RULE =
  `처음 쓴 기술만 쓸 수 있다. 대신 그 기술의 쿨타임이 ${Math.round(STATS.lockCooldownScale * 100)}% 로 줄고, 그 기술의 PP 가 떨어지면 교체해 나갈 때까지 발버둥만 쓴다.`;
/** 받침에 맞춰 '이' 또는 '가' 를 붙인다 */
const iga = (word: string): string => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return word + (code >= 0 && code % 28 !== 0 ? '이' : '가');
};
const pinchText = (effect: string): string => `HP 가 1/4 이하가 되면 먹어서 ${effect}`;
const cureText = (what: string): string => `${what} 걸리면 먹어서 낫는다.`;
const onceText = (when: string, effect: string): string => `${when} ${effect} 없어진다.`;
const rockText = (weather: string): string =>
  isPermanentSpan(STATS.weatherTicks)
    ? `자신이 기술이나 특성으로 부른 ${weather} ${PERMANENT_TEXT} 이어진다.`
    : `자신이 기술이나 특성으로 부른 ${weather} ${duringText(STATS.weatherTicks * STATS.climateExtend)} 이어진다 (보통은 ${secs(STATS.weatherTicks)}).`;
const seedText = (terrain: string, stat: string): string =>
  onceText(`${terrain}가 깔리면`, `${iga(STAT_KO[stat])} 1랭크 오르고 (${STAGE_TIME()} 유지)`);

const DESCRIPTIONS: Record<string, () => string> = {
  ...Object.fromEntries(
    Object.entries({ ...TYPE_ITEMS, ...PLATE_TYPES }).map(([id, type]) => [
      id,
      () => `${typeKo(type)} 기술의 위력이 1.2배가 된다.`,
    ]),
  ),
  adamantorb: () => '디아루가가 지니면 강철·드래곤타입 기술의 위력이 1.2배가 된다.',
  adamantcrystal: () => '디아루가가 지니면 강철·드래곤타입 기술의 위력이 1.2배가 된다.',
  lustrousorb: () => '펄기아가 지니면 물·드래곤타입 기술의 위력이 1.2배가 된다.',
  lustrousglobe: () => '펄기아가 지니면 물·드래곤타입 기술의 위력이 1.2배가 된다.',
  griseousorb: () => '기라티나가 지니면 고스트·드래곤타입 기술의 위력이 1.2배가 된다.',
  griseouscore: () => '기라티나가 지니면 고스트·드래곤타입 기술의 위력이 1.2배가 된다.',
  souldew: () => '라티아스·라티오스가 지니면 드래곤·에스퍼타입 기술의 위력이 1.2배가 된다.',
  cornerstonemask: () => '오거폰(주춧돌의가면)이 지니면 모든 기술의 위력이 1.2배가 된다.',
  hearthflamemask: () => '오거폰(화덕의가면)이 지니면 모든 기술의 위력이 1.2배가 된다.',
  wellspringmask: () => '오거폰(우물의가면)이 지니면 모든 기술의 위력이 1.2배가 된다.',

  muscleband: () => '물리 기술의 위력이 1.1배가 된다.',
  wiseglasses: () => '특수 기술의 위력이 1.1배가 된다.',
  expertbelt: () => '효과가 굉장한 기술의 위력이 1.2배가 된다.',
  lifeorb: () =>
    `기술의 위력이 ${STATS.lifeOrbPower}배가 되지만, 공격기를 맞힐 때마다 최대 HP 의 ${frac(STATS.lifeOrbRecoil)} 을 잃는다 (연속 공격은 한 번만).`,
  normalgem: () => '노말타입 공격기의 위력이 한 번 1.3배가 되고 없어진다.',
  metronome: () =>
    '같은 기술을 이어서 쓸 때마다 위력이 20% 씩 올라 최대 2배가 된다. 다른 기술을 쓰면 처음으로 돌아간다.',
  lightball: () => '피카츄가 지니면 공격과 특수공격이 2배가 된다.',
  assaultvest: () => '특수방어가 1.5배가 되지만 변화기를 쓸 수 없다.',
  choiceband: () => `공격이 1.5배가 되지만 ${CHOICE_RULE}`,
  choicespecs: () => `특수공격이 1.5배가 되지만 ${CHOICE_RULE}`,
  choicescarf: () => `스피드가 1.5배가 되지만 ${CHOICE_RULE}`,

  scopelens: () => '급소율이 1단계 오른다 (1/24 → 1/8).',
  razorclaw: () => '급소율이 1단계 오른다 (1/24 → 1/8).',
  leek: () => '파오리·창파나이트가 지니면 급소율이 2단계 오른다 (1/24 → 1/2).',
  kingsrock: () => '풀죽음 효과가 없는 공격기에 10% 확률의 풀죽음이 붙는다.',
  razorfang: () => '풀죽음 효과가 없는 공격기에 10% 확률의 풀죽음이 붙는다.',
  widelens: () => '자신이 쓰는 기술의 명중률이 1.1배가 된다.',
  zoomlens: () => '상대보다 스피드가 느릴 때, 자신이 쓰는 기술의 명중률이 1.2배가 된다.',
  brightpowder: () => '상대가 쓰는 기술의 명중률이 0.9배가 된다.',

  quickclaw: () => '기술을 쓸 때마다 20% 확률로 발동 시간이 절반이 된다.',
  custapberry: () => pinchText('다음에 쓰는 기술의 발동 시간이 절반이 된다.'),
  laggingtail: () => '모든 기술의 발동 시간이 1.5배가 된다.',
  ironball: () =>
    '스피드가 절반이 된다. 비행타입이나 부유 특성이어도 땅에 닿은 것으로 쳐서, 땅타입 기술을 보통으로 받고 필드의 효과도 받는다.',
  ...Object.fromEntries(
    ['poweranklet', 'powerband', 'powerbelt', 'powerbracer', 'powerlens', 'powerweight'].map((id) => [
      id,
      () => '스피드가 절반이 된다.',
    ]),
  ),

  leftovers: () => `${TURN()}마다 최대 HP 의 ${frac(STATS.leftoversHeal)} 을 회복한다.`,
  blacksludge: () =>
    `독타입이면 ${TURN()}마다 최대 HP 의 ${frac(STATS.leftoversHeal)} 을 회복하고, 아니면 ${frac(STATS.itemChip)} 을 잃는다.`,
  shellbell: () => '공격기로 준 피해의 1/8 만큼 회복한다.',
  bigroot: () => 'HP 를 빨아들이는 기술·씨뿌리기·아쿠아링·뿌리박기의 회복량이 1.3배가 된다.',
  sitrusberry: () => 'HP 가 절반 이하가 되면 먹어서 최대 HP 의 1/4 을 회복한다.',
  oranberry: () => 'HP 가 절반 이하가 되면 먹어서 HP 를 10 회복한다.',
  ...Object.fromEntries(
    Object.entries({ figyberry: 'atk', wikiberry: 'spa', magoberry: 'spe', aguavberry: 'spd', iapapaberry: 'def' }).map(
      ([id, stat]) => [
        id,
        () => pinchText(`최대 HP 의 1/3 을 회복한다. ${iga(STAT_KO[stat])} 내려가는 성격이면 혼란에 빠진다.`),
      ],
    ),
  ),
  enigmaberry: () => '효과가 굉장한 기술에 맞으면 먹어서 최대 HP 의 1/4 을 회복한다.',

  cheriberry: () => cureText('마비에'),
  chestoberry: () => cureText('잠듦에'),
  pechaberry: () => cureText('독·맹독에'),
  rawstberry: () => cureText('화상에'),
  aspearberry: () => cureText('얼음에'),
  persimberry: () => cureText('혼란에'),
  lumberry: () => cureText('상태이상이나 혼란에'),
  whiteherb: () => onceText('랭크가 내려가면', '내려간 랭크를 전부 원래대로 돌리고'),

  ...Object.fromEntries(
    Object.entries({ liechiberry: 'atk', ganlonberry: 'def', salacberry: 'spe', petayaberry: 'spa', apicotberry: 'spd' }).map(
      ([id, stat]) => [id, () => pinchText(`${iga(STAT_KO[stat])} 1랭크 오른다 (${STAGE_TIME()} 유지).`)],
    ),
  ),
  starfberry: () => pinchText(`공격·방어·특수공격·특수방어·스피드 중 하나가 2랭크 오른다 (${STAGE_TIME()} 유지).`),
  lansatberry: () => pinchText(`${duringText(STATS.stageTicks)} 급소율이 2단계 오른다 (1/24 → 1/2).`),
  micleberry: () => pinchText('다음에 쓰는 기술의 명중률이 1.2배가 된다.'),
  leppaberry: () => 'PP 가 다 떨어진 기술이 생기면 먹어서 그 기술의 PP 를 10 회복한다.',

  ...Object.fromEntries(
    Object.entries(RESIST_BERRIES).map(([id, type]) => [
      id,
      () => `효과가 굉장한 ${typeKo(type)} 기술에 맞으면 먹어서 그 피해를 절반으로 줄인다.`,
    ]),
  ),
  chilanberry: () => `${typeKo('Normal')} 기술에 맞으면 먹어서 그 피해를 절반으로 줄인다.`,

  rockyhelmet: () => `접촉해 온 상대가 최대 HP 의 ${frac(STATS.rockyHelmetDamage)} 을 잃는다.`,
  weaknesspolicy: () => onceText('효과가 굉장한 기술에 맞으면', `공격과 특수공격이 2랭크 오르고 (${STAGE_TIME()} 유지)`),
  airballoon: () => '땅타입 기술을 받지 않고 필드의 효과도 받지 않는다. 공격기에 맞으면 터져서 없어진다.',
  focussash: () => onceText('쓰러질 피해를 받으면', 'HP 1 로 버티고'),
  focusband: () => '쓰러질 피해를 받을 때마다 10% 확률로 HP 1 로 버틴다.',
  absorbbulb: () => onceText(`${typeKo('Water')} 기술에 맞으면`, `특수공격이 1랭크 오르고 (${STAGE_TIME()} 유지)`),
  cellbattery: () => onceText(`${typeKo('Electric')} 기술에 맞으면`, `공격이 1랭크 오르고 (${STAGE_TIME()} 유지)`),
  luminousmoss: () => onceText(`${typeKo('Water')} 기술에 맞으면`, `특수방어가 1랭크 오르고 (${STAGE_TIME()} 유지)`),
  snowball: () => onceText(`${typeKo('Ice')} 기술에 맞으면`, `공격이 1랭크 오르고 (${STAGE_TIME()} 유지)`),
  keeberry: () => `물리 기술에 맞으면 먹어서 방어가 1랭크 오른다 (${STAGE_TIME()} 유지).`,
  marangaberry: () => `특수 기술에 맞으면 먹어서 특수방어가 1랭크 오른다 (${STAGE_TIME()} 유지).`,
  jabocaberry: () => '물리 기술에 맞으면 먹어서, 때린 상대가 최대 HP 의 1/8 을 잃는다.',
  rowapberry: () => '특수 기술에 맞으면 먹어서, 때린 상대가 최대 HP 의 1/8 을 잃는다.',
  stickybarb: () =>
    `${TURN()}마다 최대 HP 의 ${frac(STATS.itemChip)} 을 잃는다. 접촉해 온 상대가 도구가 없으면 그쪽으로 옮겨 붙는다.`,

  heatrock: () => rockText('쾌청이'),
  damprock: () => rockText('비가'),
  smoothrock: () => rockText('모래바람이'),
  icyrock: () => rockText('눈이'),
  terrainextender: () =>
    isPermanentSpan(STATS.terrainTicks)
      ? `자신이 기술이나 특성으로 깐 필드가 ${PERMANENT_TEXT} 이어진다.`
      : `자신이 기술이나 특성으로 깐 필드가 ${duringText(STATS.terrainTicks * STATS.climateExtend)} 이어진다 (보통은 ${secs(STATS.terrainTicks)}).`,
  electricseed: () => seedText('일렉트릭필드', 'def'),
  grassyseed: () => seedText('그래스필드', 'def'),
  mistyseed: () => seedText('미스트필드', 'spd'),
  psychicseed: () => seedText('사이코필드', 'spd'),
  utilityumbrella: () => '쾌청·비로 세지거나 약해진 불꽃·물타입 기술을 보통 위력으로 받는다.',
  safetygoggles: () =>
    '가루·포자 계열 기술과 포자 특성의 효과를 받지 않고, 모래바람의 피해도 받지 않는다.',

  flameorb: () => `배틀이 시작되고 ${TURN()} 뒤에 화상을 입는다.`,
  toxicorb: () => `배틀이 시작되고 ${TURN()} 뒤에 맹독에 걸린다.`,
  clearamulet: () => '상대 때문에 랭크가 내려가지 않는다.',
  covertcloak: () => '상대 공격기의 부가효과(랭크 하락, 상태이상, 풀죽음)를 받지 않는다.',
  punchingglove: () =>
    '펀치 계열 기술의 위력이 1.1배가 되고, 그 기술이 접촉으로 처리되지 않는다 (울퉁불퉁멧·까칠한피부 등이 발동하지 않는다).',
  throatspray: () =>
    onceText('소리 계열 기술을 쓰면', `특수공격이 1랭크 오르고 (${STAGE_TIME()} 유지)`),
  protectivepads: () =>
    '자신의 기술이 접촉으로 처리되지 않는다 (울퉁불퉁멧·까칠한피부·정전기 등이 발동하지 않는다).',
  abilityshield: () => '틀깨기와 화학변화가스가 자신의 특성을 무시하거나 끄지 못한다.',
  ringtarget: () => '타입 상성으로 효과가 없던 기술을 맞게 된다.',
  blunderpolicy: () => onceText('자신의 기술이 빗나가면', `스피드가 2랭크 오르고 (${STAGE_TIME()} 유지)`),
  adrenalineorb: () => onceText('위협을 받으면', `스피드가 1랭크 오르고 (${STAGE_TIME()} 유지)`),
  ejectbutton: () => onceText('공격기에 맞으면', `다음 포켓몬과 교체하고 (교체 쿨타임·봉쇄와 상관없다. 나온 포켓몬은 ${secs(STATS.switchStun)} 경직)`),
  ejectpack: () => onceText('랭크가 내려가면', `다음 포켓몬과 교체하고 (교체 쿨타임·봉쇄와 상관없다. 나온 포켓몬은 ${secs(STATS.switchStun)} 경직)`),
  redcard: () =>
    onceText('공격기에 맞으면', `때린 상대를 벤치의 다른 포켓몬으로 강제로 바꾸고 (나온 포켓몬은 ${secs(STATS.forcedSwitchStun)} 경직)`),
  shedshell: () => '교체 봉쇄(검은눈빛·그림자밟기 등)와 구속을 무시하고 교체할 수 있다.',
  heavydutyboots: () => '설치기(압정·독압정·스텔스록·끈적끈적네트)의 효과를 받지 않는다.',
  loadeddice: () => '2~5번 때리는 기술이 4~5번 때린다.',
  powerherb: () => onceText('모았다 쓰는 기술을', '한 번 모으지 않고 바로 쓰고'),
  gripclaw: () =>
    isPermanentSpan(STATS.trapTicks)
      ? '자신의 구속기가 상대를 배틀이 끝날 때까지 묶는다.'
      : `자신의 구속기가 상대를 1.5배 오래 묶는다 (${secs(STATS.trapTicks)} → ${secs(STATS.trapTicks * 1.5)}).`,
  bindingband: () => '자신의 구속기가 묶인 상대에게 주는 피해가 1.33배가 된다.',
  boosterenergy: () => onceText('고대활성·쿼크차지 특성을', '배틀이 끝날 때까지 켜고'),
  mirrorherb: () => onceText('상대가 스스로 랭크를 올리면', '같은 만큼 따라 올리고'),
};

/** 이 게임의 실제 수치로 적은 도구 설명. 효과를 넣지 않은 도구는 null (데이터의 설명을 쓴다) */
export function itemDescription(id: string): string | null {
  if (ITEMS[id]) return DESCRIPTIONS[id]?.() ?? null;
  // 메가스톤은 특성·도구와 같은 훅으로 적을 수 없어서 (배틀 중에 모습이 바뀐다) 설명만 따로 적는다.
  return isMegaStone(id) ? megaStoneText(id) : null;
}

/**
 * 선택 화면에 보여 줄 도구의 상태.
 * - implemented: 효과가 있다
 * - blocked: 원작에는 배틀 효과가 있지만 이 게임에서는 낼 수 없다 (이유가 note 에 있다)
 * - none: 배틀 효과가 원래 없는 도구 (진화용 도구, 몬스터볼 등). 목록에서 뺀다
 */
export function itemStatus(id: string): { state: 'implemented' | 'blocked' | 'none'; note: string | null } {
  const def = ITEMS[id];
  if (def) return { state: 'implemented', note: null };
  const reason = UNIMPLEMENTED_ITEMS[id];
  if (reason) return { state: 'blocked', note: reason };
  // 메가스톤: 이 게임에 그 모습(스프라이트)이 있는 스톤만 쓸 수 있다.
  if (isMegaStone(id)) {
    return megaFormKey(id) === null ? { state: 'blocked', note: MEGA_STONE_MISSING } : { state: 'implemented', note: null };
  }
  return { state: 'none', note: null };
}

/** 내던지기로 던졌을 때의 위력. 데이터에 없어서 원작의 대표값만 적고, 나머지는 30 (나무열매는 10) 이다. */
const FLING_POWER: Record<string, number> = {
  ironball: 130,
  hardstone: 100,
  stickybarb: 80,
  poisonbarb: 70,
  dragonfang: 70,
  rockyhelmet: 60,
  ...Object.fromEntries(Object.keys(PLATE_TYPES).map((id) => [id, 90])),
};

export function flingPower(id: string | null, isBerry: boolean): number {
  if (!id) return 0;
  return FLING_POWER[id] ?? (isBerry ? 10 : 30);
}

/** 내던졌을 때 맞은 상대에게 걸리는 상태이상 */
export const FLING_AILMENT: Record<string, Ailment> = {
  flameorb: 'brn',
  toxicorb: 'tox',
  poisonbarb: 'psn',
  lightball: 'par',
};

/** 불태우기가 태우는 주얼 */
export const GEMS = new Set(['normalgem']);

/** 한 타입 기술의 위력을 올리는 도구 → 그 타입 (타입 강화 도구·플레이트·주얼). 지하 투기장 도구 고르기가 쓴다 */
export const TYPE_BOOST_ITEMS: Record<string, string> = { ...TYPE_ITEMS, ...PLATE_TYPES, normalgem: 'Normal' };
/** 타입 강화 지닌 도구 18종 (플레이트·주얼 제외): 도구 id → 타입 (스토리 보상 '@스타터타입도구', 2026-10-25) */
export const TYPE_HELD_ITEMS: Readonly<Record<string, string>> = TYPE_ITEMS;

/** 모래바람에 피해를 입지 않는 타입인지 (도구 설명용으로 내보낸다) */
export const sandImmune = (types: readonly string[]): boolean =>
  types.some((type) => SAND_IMMUNE_TYPES.includes(type));
