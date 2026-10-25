# 부채꼴형(`fan`) / 일시무적형(`vanish`) 구현 지도

직전 작업에서 추가한 두 유형. 둘 다 개발자 모드에서 `styles[기술ID]` 로 지정한다
(지정하지 않으면 원거리 = `projectile`, 근거리 = `approach`).
**2026-10-25 현재 `scripts/move-settings.json`에 fan 13종·vanish 4종이 배정돼 있다.**
- fan: 파도타기·화염방사·에코보이스·테라버스트·리프스톰·폭음파·파워젬·땅가르기·얼음숨결·얼어붙은바람·콜드플레어·진공파·오물웨이브
- vanish: 공중날기·구멍파기·고스트다이브·뛰어오르기

줄 번호는 이 문서를 쓸 때 기준이니 조금씩 밀릴 수 있다.

## 1. 부채꼴형 `fan`

- 원거리: 쓴 자리를 꼭짓점으로 상대 쪽으로 부채꼴이 뻗는다. 날아가는 시간이 없어서 만드는 순간 안에 있으면 바로 맞고,
  부채꼴이 사라지기 전(0.6초)에 들어와도 맞는다. 한 번의 부채꼴은 한 번만 맞힌다
  (맞은 뒤의 무적 32틱이 거의 끝날 때까지 부채꼴이 남으므로 두 번 맞지 않는다).
- 근거리: 달려드는 것은 접근형과 같고, **달려든 자리(타격 지점)** 를 꼭짓점으로 짧고 넓게 날린다.
  근접 타격으로 맞아서 상대 기술이 끊기고 밀려난다.
- 연속 공격 기술은 타격마다 부채꼴을 하나씩 만든다.
- 판정이 남아 있는 동안 화면에도 부채꼴이 보인다(그 모양이 그대로 판정). 남은 시간이 적으면 흐려진다.

| 위치 | 하는 일 |
| --- | --- |
| `src/game/game.ts:1927` `fireFan()` | 부채꼴 생성. 원거리 = 쓴 자리, 근거리 = `user.strikePoint()`. 각도는 상대 방향이고, 명중 판정에 실패하면 각도만 어긋난 채로 나가 부채꼴째 빗나간다 |
| `src/game/game.ts:1960` `stepFans()` | 매 틱 안을 확인하고, 남은 시간(`life`)이 다하면 사라진다 |
| `src/game/effects.ts:162` `insideFan()` | 판정. 꼭짓점 거리 ≤ `range + 상대 몸 반지름`, 옆으로 벌어짐 ≤ `tan(halfAngle) × along + 몸 반지름` |
| `src/render/renderer.ts:505` `drawFan()` | 부채꼴 채우기 + 테두리. `projectile` 이펙트가 있으면 부채꼴 안쪽에 늘어놓고, 없으면 타입 색 부채꼴로 그린다 |
| `src/game/data.ts:288,295` | `moveRadius()`(fan 이면 `fanRange`/`meleeFanRange`), `moveFanAngle()`(`tuning[기술].angle` 또는 기본값) |
| `src/game/ai.ts:681` | 원거리 부채꼴형은 `moveRadius - fanUseMargin` 안쪽까지 다가와서 쓴다 |
| `src/ui/devTools.ts:711` | 개발자 모드의 '길이' 입력(부채꼴 반지름) |

기본 수치 (`src/game/stats.ts`)
- `fanRange` 400 — 원거리 뻗는 길이. 투사체 사거리(330)보다 조금 길지만 옆으로는 훨씬 좁다
- `fanHalfAngle` 30도 — 원거리, 전체 60도
- `meleeFanRange` 150 / `meleeFanHalfAngle` 45도 — 근거리, 전체 90도
- `fanTicks` 36 — 0.6초 남아 있다(레이저형 18틱의 두 배)
- `fanUseMargin` 20 — AI 가 부채꼴 끝에서 안쪽으로 들어오는 여유
- 기술마다 바꾸려면 `tuning[기술].angle`(각도, 한쪽 기준·상한 89도) / `tuning[기술].radius`(길이)

## 2. 일시무적형 `vanish` (근거리 전용)

- 동작(선딜)을 시작하는 순간 몸을 감춘다. 감춘 동안에는 **어떤 공격으로도 맞지 않는다**(연속 공격의 뒷발 포함).
- 선딜이 끝나 타격할 때 상대 앞(`meleeStopDistance` 70)에 나타나면서 때리고, 그 순간 풀린다.
- 연속 공격은 나타난 채로 이어서 때리고, 맞고 밀려난 상대 앞에 매번 다시 붙는다.
- 순간이동형(`teleport`)과 다른 점: 순간이동형은 보이면서 옮겨 가고 `teleportRange` 300,
  일시무적형은 숨는 대신 더 멀리서 걸어도 된다(`vanishRange` 360).
- 사라지거나 나타난 자리에는 '쓰는 순간' 이펙트(blink)가 남는다.

| 위치 | 하는 일 |
| --- | --- |
| `src/game/pokemon.ts:1428` `beginAction()` | 동작 시작 순간 `vanishTicks = attackWindup` 으로 숨기고 blink 이벤트 |
| `src/game/pokemon.ts:907` `strike()` | 타격 직전 상대 앞으로 이동 → `vanishTicks = 0` 으로 풀고 blink |
| `src/game/pokemon.ts:1595` | 숨은 동안은 달려들지 않고 제자리에서 상대를 바라보며 준비 |
| `src/game/pokemon.ts:350, 1063, 1288, 1732` | 숨김이 풀리는 안전장치(기술 중단·리셋·기절) |
| `src/game/pokemon.ts:889` | `meleeEngageRange()` = `vanishRange` (달려들지 않으므로 돌진 속도와 무관) |
| `src/game/game.ts:1599` `invulnerable()` | `vanishTicks > 0` 이면 무적 (무적을 무시하는 공격에도 통한다) |
| `src/game/game.ts:723` | `blink` 이벤트 → 그 자리에 '쓰는 순간' 이펙트 |
| `src/render/renderer.ts:284, 304` | 숨은 동안 그림자와 몸을 그리지 않는다 |
| `src/game/stats.ts:241` | `vanishRange` 360 |

## 3. 새 유형을 추가할 때 손댈 곳 (참고)

`src/game/data.ts` 의 `RANGED_STYLES` / `MELEE_STYLES` + `src/ui/devTools.ts` 의 `STYLE_LABELS`·`STYLE_HINTS`
→ 발동 방식(`game.ts` 의 `fire*`/`step*` 또는 `pokemon.ts` 의 `strike`) → AI 거리(`src/game/ai.ts` `useRange`)
→ 수치(`src/game/stats.ts`) → `scripts/move-settings.json` 의 `_comment` 설명 갱신.

## 4. 남은 일

- ~~실제 기술에 배정~~ → **2026-10-25 완료**(fan 13 · vanish 4, `scripts/move-settings.json`).
- 일반 배틀에서 AI 가 골라 쓰는지, 거리·수치가 자연스러운지 확인.
- 밸런스 비교 후 `stats.ts` 주석에 근거 남기기.
