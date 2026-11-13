# 인수인계 — 다음 대화는 이 폴더부터

포켓몬 배틀 리그(Pokemon Battle League) 작업 인수인계.
다음 대화를 시작할 때 **이 파일 → `검증기록/README.md`(최근 화면 검증) → `fan-vanish.md`(부채꼴·일시무적 기술)** 순서로 읽으면 바로 이어서 할 수 있다.
(이 프로젝트는 코드에 한국어 주석을 자세히 다는 방침이라, 세부 의도는 소스 주석에 더 정확히 적혀 있다.)

> **리그 경영 게임(FM 매니저식) 구조는 [`리그게임.md`](./리그게임.md)를 먼저 읽는다.**
> 이 파일은 2026-10-21 이후 화면·경영·배틀 엔진의 최근 상태를 시간순으로, `리그게임.md`는 저장·메뉴·숙소·리그 루프·웹 구조를 맡는다.

## 작업 규칙: 임시 파일은 반드시 폴더 안에 (사용자 지시, 2026-10-19)
- 코드 조각 덤프(`slice-*.txt`), 검색 결과(`search-*.txt`), 프로세스·포트 확인 결과(`chrome.txt`, `ports.txt`), 중간 캡처·스크립트 같은 **임시 파일을 프로젝트 폴더나 그 상위 폴더(`D:/작업/2026/포켓몬 배틀 리그/`) 맨 위에 흩어 두지 않는다.**
- 임시 파일은 다음 둘 중 한 곳에만 둔다.
  - 세션 scratchpad(대화 환경이 알려 주는 임시 폴더). 가장 먼저 쓴다.
  - 남겨야 할 때만 `D:/작업/2026/포켓몬 배틀 리그/임시파일/<날짜>/` 아래.
- 검증 캡처·probe는 정해진 자리(`검증기록/probe/`, `검증기록/스크린샷/`)에만 둔다.
- 2026-10-19에 상위 폴더에 흩어져 있던 10-18자 임시 txt 54개(`slice-*`·`search-*`·`chrome.txt`·`ports.txt`)를 `임시파일/2026-10-18/`로 옮겼다. 지우지 않았으니 필요 없으면 사용자가 지운다.

> 10-27 저녁~10-28 오전 작업(가구·로스터·사파리 전설·설치기 작전·파워 시리즈·연구소 개체값·병뚜껑·엔딩샷)은 이 파일이 아니라 `검증기록/README.md`의 같은 날짜 절에 적혀 있다.

## 최근 작업 (2026-11-13): 이미 깔린 설치기를 또 쓰던 AI 버그

- 원인: `ai.ts chooseMove` 에서 점수가 0보다 큰 기술이 하나도 없으면(공격기가 상대에게 안 통하는 등) "가장 먼저 쓸 수 있는 기술"(`soonest`)을 고르는데, 이미 깔린 스텔스록·네트도 여기에 들어갔다.
- `wastedHazard(foe, move)`: 변화기 설치기인데 상대 쪽에 이미 다 깔렸거나(스텔스록·네트 1, 압정 3, 독압정 2) 상대 벤치가 없으면 참. `chooseMove` 후보·`soonest` 와 작전 시작 기술(`openerIndex`)에서 뺀다.
- probe `검증기록/probe/hazard-repeat.setup.js` (수정 전 '공격기 안 통함' 4번 반복 → 0), magicbounce-hazard·opener-ai 회귀 통과, typecheck 통과.

## 최근 작업 (2026-11-08): 도감 아래 진화 단계 채우기 · 사파리 도감 표시

- **도감 아래 단계**: 진화한 종을 잡으면 그 아래 진화 단계(진화 전)도 잡은 것으로 친다 (리자몽 → 리자드·파이리, 샤미드 → 이브이만).
  - `evolution.ts preEvolutionMap(byKey)`: 도감 상세와 같은 `evolutionPaths` 표를 거꾸로 묶은 종 key → 진화 전 key.
  - `dex.ts setDexLineage` / `withLowerStages`: main.ts `openFarm` 에서 로스터를 받은 뒤 넣는다. `withDex`(저장할 때마다)·`caughtSpecies`·도감 화면이 아래 단계를 더한다.
  - 예전 세이브(윗단계만 있음)는 업데이트 뒤 첫 저장에서 `career.dex` 에 아래 단계가 채워진다. 그 전에도 도감 화면은 펼쳐서 보여 준다.
- **사파리 도감 표시**: 정보창 이름 옆에 몬스터볼(`item/pokeball.png`). 마우스를 올리면 "도감에 등록된 포켓몬입니다".
  - 게임은 기본 말풍선(title)을 막으므로(`noTooltips.ts`) `data-tip` + CSS `::after` 말풍선 (`monInfoPanel.css .mi-dex-ball`).
  - `DevHomeScreen` 옵션 `isCaught(speciesKey)` → `MonInfoPanel` 옵션 `inDex`. main.ts 사파리는 `caughtSpecies(activeCareer)` (아래 단계 포함).
- probe `검증기록/probe/dex-lower-safari.setup.js` 통과, typecheck 통과.

## 최근 작업 (2026-11-08): 작전 '출전 시 자동 메가진화'

- `Tactics.autoMega` (기본 false, `normalizeTactics` 는 true 일 때만 true). 요약 글에 `자동 메가`.
- 작전 팝업(`tacticsDialog.ts`)·포켓몬 목록 작전 편집(`tacticsForm.ts`)에 **메가진화** 줄: [버튼으로]/[출전 시 자동] (`AUTO_MEGA_OPTIONS`). 개발 선택 화면 작전 탭에는 없음.
- `game.ts` 매 틱 판단: `canMega && (active.tactics.autoMega || (AI 쪽 && chooseMega))`. 사람이 조작하는 쪽(mega 'select')도 나오자마자 하고, AI 쪽은 상성 판단 없이 바로 한다. 한 배틀 한 번 규칙은 그대로.
- 온라인 리그 로스터의 작전에도 같이 실려(normalizeTactics) 상대 CPU 로 나올 때도 적용된다.
- probe `검증기록/probe/auto-mega.setup.js` 7/7 통과, typecheck 통과.

## 최근 작업 (2026-11-05): Supabase 장애 · 로그인이 풀린 기기

- **장애**: DB가 NANO 컴퓨트에서 과부하 → statement timeout(57014) → 토큰 갱신 실패 → 로그인 없이 요청 → `career_saves` 42501. 사용자가 컴퓨트를 **Micro**로 올려 복구(성공률 99%). CPU가 계속 80% 이상이면 SMALL.
- **절대 anon 에 `career_saves` 권한을 주지 말 것** (남의 세이브 노출). 42501 은 권한 문제가 아니라 로그인이 풀린 클라이언트다.
- **로그인이 풀린 기기**: 장애 중 세션을 잃은 기기가 20초마다 로그인 없이 `head()`를 불러 42501 을 쌓았다(진행은 로컬에만, 서버엔 안 올라감).
  - `cloudSave.ts SupabaseCareerStore`: list·load·head·save·delete 모두 먼저 `getSession` → 없으면 요청 없이 `SignedOutError`.
  - `SyncedCareerStore.pushNow`: `SignedOutError` 면 pending 으로 두고 `onSignedOut` (로컬 저장은 계속, 세션이 저절로 돌아오면 다음 올리기부터 다시 올라감).
  - `main.ts askSignInAgain`: 페이지당 한 번 "로그인이 만료되어…" [다시 로그인]/[나중에]. [다시 로그인] = 지금 상태 로컬 저장 → 로그아웃(local) → 새로고침(로그인 화면). 다시 로그인하면 `sync`가 더 최근인 로컬을 올린다. 그 사이 다른 기기가 저장했으면 서버 쪽을 따르고 이 기기 진행은 백업 칸(9).
  - 공장 rpc 의 P0001 `not signed in` 은 그대로 둠(드묾).
- probe `검증기록/probe/cloud-signed-out.setup.js` 6/6 통과. cloud-head·cloud-batch·cloud-reset-sync·cloud-login-skip 통과. cloud-sync 는 `upload-newer-local` 하나가 이번 수정 전(10-29 기록)부터 실패 중 — 별개.

## 최근 작업 (2026-11-05): 바닥 타일이 가구·시설(울타리 띠) 아래에도 깔리게
- 제보: 가구나 시설(울타리 포함)이 놓인 칸에는 바닥 타일이 안 깔린다.
- 재현 결과:
  - 가구(책상·매트) 칸은 데이터상 이미 깔리고 있었다(타일이 가구 그림 밑에 깔려 가려진다).
  - **울타리 띠 칸**은 `paintFloor`의 `regionOf` 검사가 "울타리 위나 땅 밖에는 깔 수 없습니다"로 막고 있었다.
  - 이미 타일이 깔린 칸에 다른 테마를 깔면 바꿔 끼우고 있었다.
- 수정(`src/app/decor.ts`):
  - `paintFloor`·`moveFloor`는 땅 범위만 본다(`onGround`). 가구·시설·울타리 띠 아래에도 깔리고 옮길 수 있다. 타일은 맨 아래 층이라 울타리·가구 그림 밑에 보인다.
  - **이미 바닥 타일이 깔린 칸에는 깔지 않는다**(같은 테마든 다른 테마든). 안내 "이미 바닥 타일이 깔린 칸입니다. [걷기]로 걷은 뒤 깔아 주세요."를 띄우고, 보관함 개수는 그대로다.
  - 가구 놓기(`placeBlock`)는 바뀌지 않았다. 울타리 띠·겹침 규칙은 그대로다.
- `src/ui/homeDecor.ts`: 바닥 깔기·옮기기 미리보기가 이미 타일이 있는 칸에서 빨강(`is-bad`)이 된다.
- 검증: 새 probe `floor-under` 14검사.
  - 실제 마우스 경로(elementFromPoint → pointerdown/up → buildClick)로 확인했다.
  - 빈 땅·책상 2칸·매트·울타리 띠·모서리·울타리 안에 깔림, 개수 차감, 같은/다른 테마 재깔기 막힘, 미리보기 빨강/초록, 울타리 띠로 옮기기 가능, 타일 칸으로 옮기기 막힘.
  - 회귀: `order-nature-fence` 11/11, `decor` 21/30(변경 전과 같은 9개 실패: 가격이 바뀐 뒤의 오래된 기대값), `typecheck`·`build`.

## 최근 작업 (2026-11-05): 스토리가 끝나도 마지막 배경음이 계속 나오던 버그

- 증상(제보): 스토리가 끝나 홈(목장)으로 돌아와도 목장 배경음이 나오지 않고, 스토리에서 마지막으로 튼 곡이 계속 나왔다.
- 원인: `main.ts` `runStory`는 끝난 뒤 목장 일시정지만 풀고 배경음은 건드리지 않았다. 스토리의 `bgm` 스텝과 대사의 `bgm`(story-village·ending 등)이 그대로 남았다. `bgm: 'stop'`이나 페이드로 끝나면 무음으로 남았다.
- 수정: `runStory` 끝에서, 이어지는 스토리(chain)가 없고 목장이 보이고 다른 창이 열려 있지 않으면(`!anyScreenOpen()`) `sound.playBgm('home')`을 부른다.
  - 이미 목장 곡이 나오고 있으면 `playBgm`이 그대로 둔다.
  - 끝난 뒤 바로 다음 스토리가 발동하면(`maybeStartStory`) 그 스토리가 다시 정한다.

## 2026-11-05: Supabase egress 초과 대응 · 매직미러 설치기 반사

- 배경: 11-05 Supabase 메일. 무료 Egress 5.5GB인데 결제 기간(10-18~11-18) 중 13.73GB를 써서, 11-07부터 402로 막힌다.
  - 대시보드 11-03 기준: PostgREST 1.33GB(60%) · Realtime 0.86GB(38%) · Auth 0.04GB.
  - Realtime 동시 연결 최고 204로, 무료 한도 200을 넘었다.
  - 로그(경로별 요청 수)는 `career_saves` 6.9k, websocket 279, auth user/token 203/162, 리그·팩토리 rpc는 수십.
  - 하루 egress가 1.5~2.4GB라 고쳐도 무료 한도 안에는 못 들어온다. 사용자에게 Pro 업그레이드를 권했다.
- **로그인 때 같은 세이브면 받지 않기** (`src/app/cloudSave.ts` `sync`):
  - 로컬 캐시가 있으면 먼저 `head`(revision·saveId·updatedAt)만 받는다.
  - saveId·updatedAt이 같고 초기화한 세이브가 아니면, `matched(slot, head.revision)`만 하고 로컬을 그대로 돌려준다. 세이브 전체 load가 없다.
  - 다르면 예전 길(load)로 간다: 서버가 더 최근, 로컬이 더 최근, 다른 saveId, 초기화.
  - 로그인마다 수백 KB를 받던 것이 PostgREST egress의 대부분으로 보였다.
- **접속자 수 표시** (사용자 결정 B, `src/app/presence.ts`):
  - Realtime Presence 채널 `pbl-online`을 없앴다. 누가 드나들 때마다 명단이 접속자 전원에게 가서, 사람 수의 제곱으로 늘었다.
  - 이제 탭마다 `PING_MS`(90초)마다 rpc `pbl_online_ping(p_key)`를 불러 자기 표를 찍고, 최근 3분 안의 표 수를 받는다. 숫자는 1~2분 늦게 바뀐다.
  - 서버 쪽은 `supabase/migrations/0005_online_count.sql`이다. unlogged 표 `pbl_online`(RLS 켬, 정책 없음)과 security definer 함수이고, 10분 지난 표는 부를 때 지운다.
  - **대시보드 SQL Editor에서 사용자가 직접 실행해야 한다.** 실행 전에는 rpc가 실패해 숫자를 null로 두고, 로그인 화면 표시를 숨긴다. 게임에는 영향이 없다.
  - Realtime은 이제 `playSession`(계정별 채널, 같은 계정 탭·기기 겹침 확인)만 쓴다. 로그인 화면에서 아직 로그인하지 않은 사람은 연결을 열지 않는다.
- **매직미러가 설치기도 되돌린다** (사용자 지시):
  - `src/game/game.ts` 변화기 길: `selfTarget`이고 `switch.hazard`가 있는데 상대가 `blockStatus === 'bounce'`이면, 특성을 알리고 `addHazard(user.side, …)`로 건 쪽 발밑에 깐다. 이미 다 깔려 있으면 '실패'.
  - 스톤액스처럼 공격하며 까는 것은 되돌리지 않는다.
  - `src/game/ai.ts`: 새 `bouncesHazard(foe, move)`. 매직미러 상대에게는 변화기 설치기의 가치를 0으로 보고(`teamValue`), 설치기 우선 작전(`setupMissing`)도 노리지 않는다.
  - 설명(`abilityText.ts`): "…(스텔스록·압정 같은 설치기도 쓴 쪽 발밑에 깔린다)".
  - 매직코트는 그대로다(설치기를 되돌리지 않는다).

## 2026-11-04: 전투 튜토리얼에서 지시 전에 교체하면 안내와 어긋나던 버그

- 증상(제보): 시험 배틀이 시작하자마자 플레이어가 먼저 교체하면, 뒤의 "유리한 포켓몬으로 바꿔 보십시오 / …끌어다 놓아 교체하세요" 안내와 맞지 않았다.
- 원인: `tutorial-exam`의 `t1-012`(`waitFor` battle-switch-ready, `allow: []`)는 입력을 막지 않는다. 가드에서 allow가 비어 있으면 모두 허용이라서, 링이 차는 순간 끌기·숫자키로 바로 교체할 수 있었다.
- 수정:
  - `src/game/game.ts`: 새 `switchLocked: [boolean, boolean]`. `canSwitch`가 이 값을 보고 스스로 하는 교체(끌기·숫자키·AI)를 막는다. 쓰러져서 들여보내는 교체(replace 단계)는 막지 않는다.
  - `src/main.ts`: 새 `runningStory`는 `runStory`가 재생 중인 스토리다. 스토리 배틀 `watchEvents`에서 그 스토리에 `battle-switched`를 기다리는 스텝(guide·waitFor의 until)이 있으면 내 쪽 교체를 잠근다. 그 스텝이 실제로 기다리기 시작하면(`storyListeners`에 battle-switched 구독이 생기면) 푼다. 한 번 풀면 그 배틀이 끝날 때까지 다시 잠그지 않는다.
  - 교체 지시 스텝이 없는 다른 스토리 배틀은 지금과 같다.
  - 링 표시는 그대로 둔다. t1-015 대사가 "지금처럼 링이 차 있으면…"이라서 링은 차 보여야 한다.

## 2026-11-04: 사파리 업그레이드가 새로고침해야 반영되던 버그

- 증상(제보): 사파리존 업그레이드를 사도 볼 종류·볼 개수가 새로고침해야 바뀌었다.
- 원인: 사파리 화면(`DevHomeScreen` safari 모드, 그 안의 `SafariCatchUi`)을 처음 들어갈 때 한 번 만들고 맵마다 다시 쓴다(`main.ts` `enterSafari`). 볼 종류·개수·친화력(`safariConfig`)은 그 생성자에만 넘겨서, 처음 들어갔을 때의 수치로 굳어 있었다.
  - 영향받은 업그레이드: 볼 증량, 볼 업그레이드, 친화력 증가. 서식지 개편(출현 수)은 들어갈 때마다 `safariSpawnCount(now)`를 새로 읽어서 문제가 없었다.
- 수정:
  - `src/ui/safariCatchUi.ts`: 새 `configure(config)`로 `ballType`·`ballLimit`·`fleeReduction`을 바꾼다. 볼 종류가 바뀌면 볼 버튼(그림·이름·`data-item`)과 볼 목록 칸을 새 볼로 바꾼다. 개수는 다음 `reset()`(들어갈 때)에 채워진다.
  - `src/main.ts` `enterSafari`: 화면을 만들었든 다시 쓰든 들어갈 때마다 `catchUi.configure(...)`를 부른다.

## 2026-11-03: 클라우드 저장 몰아서 올리기 (Supabase Disk IO 경고)

- 배경: 11-03 Supabase 메일 "Disk IO Budget을 소진하는 중". 대시보드에서 본 상태(사용자 캡처):
  - 서버는 Nano(RAM 약 0.5GB). 메모리 사용 77%, Memory commitment 1.26GB로 WARNING/SEVERE.
  - Disk IO Balance 96%. 24시간 동안 IOPS·throughput은 바닥이었다.
  - 저녁에 접속이 늘면서 Network in이 약 3MB/s까지 오르고, 같은 때 CPU IOwait가 0%에서 15~20%로 올랐다.
  - `career_saves`가 34.7MB로 데이터베이스(70MB)의 절반이다.
- 원인으로 본 것: 행동마다(main.ts `store.save` 약 100곳) 세이브 전체(최대 512KB jsonb)를 서버에 덮어썼다. 디스크 쓰기, 변경 기록(WAL), 옛 행 정리가 모두 저장 횟수 × 세이브 크기였다.
- 수정 (`src/app/cloudSave.ts` `SyncedCareerStore`):
  - 새 `PUSH_DELAY_MS = 20_000`. `save`는 지금처럼 로컬에는 바로 쓴다. 서버에는 칸별로 마지막 세이브만 들고 있다가, **첫 저장에서 20초가 지나면** 한 번 올린다.
  - 저장할 때마다 타이머를 미루지 않는다. 계속 플레이해도 20초마다 한 번은 올라간다.
  - 새 `flush(slot?)`는 기다리지 않고 바로 올린다. 아래 경우에 부른다.
    - 창을 내릴 때(`visibilitychange` hidden, 모바일 앱 전환 포함)와 닫을 때(`pagehide`): 생성자에서 등록한다.
    - 배틀을 시작할 때: `main.ts` `startBattle`.
  - `sync`·`delete`·`import`·`promote`는 몰아 둔 것을 버린다. sync는 로컬과 서버를 맞추면서 더 최근인 로컬을 직접 올리고, delete는 지우는 세이브를 나중에 올리면 안 된다.
  - 생성자 4번째 인자 `pushDelayMs`가 0이면 예전처럼 저장마다 바로 올린다. 옛 probe 4개(`cloud-head`·`cloud-sync`·`cloud-reset-sync`·`story-reset`)는 이 값을 0으로 넘기도록 고쳤다. 이 probe들은 올리기 확인 규칙(pushNow)을 시험한다.
- 기존 세이브와 형식은 그대로다. 서버 표, 로그인 때 sync, 게스트(로컬 전용)도 그대로다.
- 바뀐 점: 브라우저가 갑자기 꺼지면, 마지막 20초 안의 진행은 그 기기 로컬에만 있다. 같은 기기로 다시 들어오면 sync가 올린다. 그 전에 다른 기기로 들어가면 그 기기는 20초 전 상태에서 시작한다. 그 뒤 원래 기기를 열면 다른 기기 쪽이 우선이고, 원래 기기의 진행은 로컬 백업 칸(9)에 남는다. 다른 기기와 겹칠 때 쓰던 기존 규칙이다.
- 더 할 수 있는 것(안 함):
  - `career_saves`에 `save_id`·`career_updated_at` 칸을 따로 두기. 그러면 저장 전 확인(head)이 512KB를 읽지 않는다. 대시보드에서 SQL을 실행해야 한다.
  - Nano 메모리 부족은 플랜 문제라 코드로는 못 고친다.
- 검증: 새 probe `cloud-batch`, 옛 cloud probe 4개, `tsc`, `build` 통과.

## 최근 작업 (2026-11-03): VS 화면 [기술] 탭 · 작전의 '시작 기술'

- 사용자 요청: VS 화면(친선전·리그 출전 선택, `friendlyScreen.ts`)의 [작전] 옆에 [기술] 탭을 두고, 누르면 작전처럼 팝업으로 배운 기술을 보여 준다. 마우스를 올리거나 손가락으로 꾹 누르면 설명이 나온다. 작전에는 '시작 기술'을 넣는다. 배운 4개 중 처음 쓸 기술을 고르고, 첫 시전에만 영향을 준다.
- [기술] 탭:
  - 새 파일 `src/ui/movesDialog.ts`: `openMovesDialog`와 `movesButtonFor`. 팝업은 작전 팝업과 같은 `.tactics-dialog` 모양이고, 기술마다 타입·이름·분류·위력·명중·PP 한 줄을 보여 준다.
  - 설명 툴팁은 기존 `moveTooltip.ts`를 쓴다. `attachMoveTooltip`에 `{ longPress: true }` 옵션을 새로 넣었다. 터치로 0.4초 누르면 뜨고 떼면 닫힌다. 터치 뒤에 브라우저가 흉내 내는 mouseenter는 무시하고, 길게 누를 때 뜨는 브라우저 메뉴는 막는다. 옵션을 주지 않은 기존 화면은 그대로다.
  - `friendlyScreen.ts`: [작전] 왼쪽에 [기술] 버튼(`.friendly-moves`, right 134px)을 둔다. `.friendly-main`의 padding-right를 46에서 90px로 늘려, 피로 게이지가 버튼과 겹치지 않는다.
  - 프리배틀 로비와 타이틀매치의 출전 카드에는 [기술] 버튼을 넣지 않았다(요청 범위 밖).
- 작전의 '시작 기술':
  - `tactics.ts`: `Tactics.opener`(기술 id, 없으면 null, 기본 null)를 추가했다. `normalizeTactics`가 문자열이면 그대로 둔다. 예전 세이브는 null(맡김)이 된다.
  - `pokemon.ts`: 새 필드 `openerPending`. 작전에 시작 기술이 있으면 참이다. `startMove`에서 방어류가 아닌 기술을 처음 시작하면 거짓이 된다.
  - `ai.ts`:
    - 새 `openerIndex`. `chooseMove`는 맨 앞에서 시작 기술을 고른다(쿨타임이 남았으면 기다린다). `castInOpening`은 시작 기술을 기다리는 동안 계획을 바꾸지 않는다.
    - 시작 기술이 배운 기술에 없거나 지금 쓸 수 없으면 그 판에서는 건너뛰고 평소대로 고른다. 쓸 수 없는 경우는 PP 없음, 사용 조건, 필드 필요, 상대에게 통하지 않는 공격기, 방어류다.
    - 상대의 공격에 반응해 쓰는 방어류는 첫 시전으로 치지 않는다.
  - `tacticsDialog.ts`: `moves` 옵션이 있으면 '시작 기술' 항목을 보여 준다. `tacticsButtonFor`가 `mon.moves`를 넘기므로, 프리배틀·타이틀매치·VS 화면의 작전 팝업 모두에 나온다.
    - [맡김]은 다른 작전과 같은 일반 버튼이다.
    - 기술 4개는 **배틀 화면의 기술 버튼(기술박스 v3)과 같은 그림**이다(2×2, 240×40). 그림은 `movePanel.ts`에서 빼낸 `applyMoveBoxSkin`이 입힌다. 고른 칸은 selected 그림에 노란 빛이 나고, 안 고른 칸은 조금 어둡다. 칸에 마우스를 올리면 설명 툴팁이 뜬다.
    - 지금 배운 기술에 없는 시작 기술(기술을 바꾼 뒤)은 맡김으로 보여 준다.
  - `selectScreen.ts`(개발 모드 선택 화면)의 작전 축 타입에서 opener를 뺐다. 이 화면에는 시작 기술 항목이 없다.
  - 포켓몬 목록의 작전 편집(`tacticsForm.ts`)에도 항목은 없다. 저장할 때 opener 값은 그대로 지킨다.
- 검증: `검증기록/README.md`의 probe 3개, 기존 작전 probe 3개, `tsc`, `build` 모두 통과.

## 최근 작업 (2026-11-02): 도구 건네기 창 넘침 · 탐험/트레이닝 체크 시 스크롤 튐

- 제보 1: 포켓몬 목록에서 [도구를 건네준다] 창에 도구가 많으면 창이 화면 밖으로 넘어가고, 스크롤도 할 수 없다.
  - 원인: `body`는 1280×720 한 장을 창 크기에 맞게 확대(`--app-scale`)한 것이다. 그런데 창의 최대 높이를 `78vh`로 잡았다. `vh`는 실제 브라우저 창 높이라, 창이 720보다 크면(전체화면 등) 창이 720 화면보다 커져 위아래가 잘렸다.
  - 수정: `body`가 이미 크기 컨테이너(`container-type: size`)라서, `vh`를 `cqh`(720 화면 기준)로 바꿨다. 같은 원인이 있던 창도 함께 고쳤다.
    - `pokemonListScreen.css`: `.pl-picker`, `.pl-tactics-editor`, `.pl-move-editor`, `.pl-ev-editor`
    - `bagScreen.css`: `.bag-equip-panel`
    - `tacticsDialog.css`: `.tactics-dialog-panel`
- 제보 2: 탐험 보내기와 트레이닝에서 포켓몬을 체크할 때마다 목록이 맨 위로 올라간다.
  - 원인: 체크할 때마다 화면 전체를 다시 그려서(`render`) 스크롤 상자가 새로 만들어졌다.
  - 수정:
    - `dom.ts`에 새 `keepScroll(root, render)`를 추가했다. 스크롤된 요소를 클래스 이름과 순번으로 기억했다가, 다시 그린 뒤 같은 자리로 되돌린다.
    - `explorationHub.ts`의 포켓몬 칸 클릭과 `trainingScreen.ts`의 `onPick`에서만 이 함수를 쓴다. 화면(단계)이 바뀔 때는 예전처럼 맨 위에서 시작한다.
- 검증: probe 2개는 수정 전에 실패하고 수정 후에 통과했다. `tsc`도 통과했다. 자세한 결과는 `검증기록/README.md`에 있다.

## 최근 작업 (2026-11-02): 지오컨트롤 AI 미사용 버그

- 제보: 제르네아스가 전용기 지오컨트롤을 쓰지 않는다. 파워풀허브를 지녀도, 지니지 않아도 마찬가지.
- 원인: 지오컨트롤은 랭크 변화를 `game.ts` 특수 효과(`specialMove`의 `case 'geomancy'`) 안에서만 올렸다. 그래서 `move.stages`가 비어 있었다. AI의 `ai.ts` `scoreMove`는 `move.stages`만 보고 점수를 매기므로 점수가 늘 0이었고, AI가 이 기술을 고르지 않았다.
- 수정:
  - `moveParser.ts`: 지오컨트롤에 `stages`(자신 특공·특방·스피드 +2)를 넣는다. `special: 'geomancy'`는 남겨서 설명 문구는 해석하지 않는다.
  - `game.ts`: `specialMove`의 `case 'geomancy'`를 지웠다. 랭크는 일반 랭크 변화로 한 번만 오른다.
- 덩달아 바뀐 점: 이제 합계 6랭크를 올리는 기술로 잡힌다. 그래서 시전 대기가 `statusCharge` 59틱(1초)에서 `statusChargeBig` 89틱(1.5초)이 됐다. 칼춤·명상 같은 다른 큰 랭크업과 같다.
- **파워풀허브 (사용자 "응, 고쳐")**: 전에는 허브가 지오컨트롤에 아무 효과가 없었다. 변화기는 발동 시간이 `statusWindup`이라, `pokemon.ts`의 허브 조건 `moveWindup > attackWindup`이 참이 되지 않았다. 이렇게 고쳤다.
  - `stats.ts`: 새 값 `statusChargeTurnScale: 2`.
  - `data.ts` `defaultStatusCharge`: `chargeTurn`인 변화기는 시전 대기가 이 배율만큼 길다. 지오컨트롤은 89 × 2 = 178틱(약 3초).
  - `pokemon.ts` `chargeTicks`: 허브를 지니면 이 배율을 빼서 89틱이 된다. 새 `herbSkipsCharge`가 이 경우를 가린다. 개발자 모드에서 `charge`를 따로 정했으면 허브가 줄이지 않는다.
  - `pokemon.ts` `start`: 시전 대기를 먼저 정한 뒤에 허브를 소모한다. AI의 `castTicks`도 같은 값을 쓰므로, 허브가 있으면 AI가 더 쉽게 지오컨트롤을 쓴다.
  - `moveText.ts`: 설명에 "시전 대기 2배, 파워풀허브면 보통 큰 변화기만큼"을 추가했다.
- 남은 문제 (손대지 않음): **AI 점수가 `move.special`을 보지 않는다.** 그래서 비축하기·저주·필렛어웨이처럼 특수 효과로만 랭크를 올리는 다른 변화기도 AI가 고르지 않을 가능성이 크다.
- 검증:
  - probe `검증기록/probe/geomancy-ai.setup.js` 6/6 통과: 시전 대기 허브 89 / 없음 178, 허브 소모, AI가 두 경우 모두 사용, 설명 문구.
  - `tsc` 통과.
  - 회귀 probe 결과는 `검증기록/README.md`에 적었다.

## 최근 작업 (2026-11-02): 남은 특성·기술 부가효과 마무리

- 사용자 요청: "구현됐는데 설명이 구현 안 됨으로 되어 있는 특성·부가효과와, 아직 구현 안 된 특성·기술 부가효과 마무리".
- **결과**:
  - 선택 화면의 '부가효과 일부 미구현' 딱지가 붙은 기술: 81개 → 0개.
  - '미구현'(고를 수 없음) 기술: 4개 → 1개(`payday`, 돈이 없음).
  - 로스터가 가질 수 있는 특성 가운데 '아직 구현하지 않음': 13개 → 0개.
  - 남은 미구현 특성 23개는 모두 이유가 있다: 더블배틀 18, 이 게임에 요소 없음 3(`ballfetch`·`honeygather`·`runaway`), 그림 없음 2(`gulpmissile`·`hungerswitch`), 테라스탈 1. (`abilities.ts` `REASONS`)
- **설명만 틀렸던 것**: `moveText.ts`가 기술 ID로 정한 효과 필드를 하나도 읽지 않아, 동작하는 효과도 "추가 효과 없음 (원작의 부가효과는 이 게임에 구현되지 않았다)"로 나왔다(132개).
  - 고친 방법: `powerSentences()`(MoveDef 필드 → 문장)와 `ID_TEXT`(기술 ID별 문장)를 넣었다.
  - 해당 필드: 위력 조건 `powerIf*`, `powerPerBoost`, `powerConsecutive`, 계산 방식(바디프레스·속임수·사이코쇼크·프리즈드라이), 랭크·특성 무시, 무게 위력, 친밀도·비축·프레젠트, 칼등치기, 역린류 되풀이, 조건부 기술(기습·기선제압·비장의무기·트랩셸·꿈먹기·코골기), 참기.
  - 그 밖에 '명중 판정 없음'·'우선도 기술' 문장도 넣었다.
  - `moveParser.ts` `HANDLED_MOVES`에 기술들을 더해 남은 문구를 딱지에서 뺐다.
- **파서 보강**(`moveParser.ts`):
  - 줄여 쓴 확률 문구를 읽는다: "30% paralyze"·"20% psn"·"30% confusion"·"sleep foe(s)"·"30% to lower …"·"100% +1 spe"·"raise user Speed".
  - "Hoopa-U:"·"Darkrai:" 머리말을 떼고 읽는다.
  - 이것으로 뛰어오르다·프리즈볼트·콜드플레어·내려찍기·셸암즈·옛노래·에스퍼윙·엄동풍·아우라휠·이차원러시·다크홀의 부가효과가 실제로 붙었다.
- **새로 넣은 기술 효과**:
  - 빗나가면 최대 HP 1/2 반동(`crash`): 무릎차기·점프킥·내려찍기·슈퍼셀슬램. 헛치기·무효·방어에 막혀도 반동이 있다.
  - 몸을 감춘 상대에게 맞는 기술(`hit.ts` `VANISH_HITTERS`): 구멍파기엔 지진·매그니튜드(2배), 다이빙엔 파도타기·바다회오리(2배), 공중날기·뛰어오르다엔 바람일으키기·회오리(2배)와 번개·폭풍·스카이업퍼·떨어뜨리기·사우전드애로.
  - 사용자에 따라 정해지는 타입(`userMoveType`):
    - 각성파워: 개체값 공식이라 전부 31이면 악. 선택 화면의 타입 표시는 노말 그대로다.
    - 레이징불: 팔데아 켄타로스의 모습별 타입.
    - 레볼루션댄스: 자신의 첫 타입.
    - 자연의은혜: 나무열매 표 `NATURAL_GIFT`. 열매가 없으면 실패하고, 쓰면 열매를 소모한다. 이번에 쓸 수 있게 됐다.
  - 위력·상성:
    - 베놈쇼크·독침천본: 독일 때만 2배. 베놈쇼크는 id 오타 `venomshock` 때문에 2배가 아예 없었다.
    - 플라잉프레스: 비행 상성을 곱한다.
    - 액셀브레이크·이너트릭: 효과가 굉장하면 1.33배.
    - 셸암즈·포톤가이저: 물리·특수 중 더 센 쪽으로 친다.
    - 퓨전플레어·퓨전볼트: 짝 기술이 1턴(10초) 안에 나왔으면 2배(`FIELD.fusion`).
    - 전해엑스·아가미물기: 상대가 1턴 안에 기술을 안 썼으면 2배(`recentMoveTicks`).
    - 싱크로노이즈: 같은 타입이 없는 상대에게는 통하지 않는다.
    - 그래스슬라이더: 그래스필드에서 발동 시간 절반.
    - 객기: 화상이어도 피해가 줄지 않는다.
    - 승부굳히기(2배), 마지막일침(쓰러뜨리면 공격 +3, `koBoost`), 연속자르기(최대 160, `powerConsecutive`)를 켰다.
  - 상태·필드:
    - 날개쉬기: 1턴(5초) 동안 비행 타입이 빠진다(`roostTicks`).
    - 떨어뜨리기: 교체할 때까지 땅에 떨어진다.
    - 매혹의보이스·질투의불꽃: 이번 턴에 랭크가 오른 상대에게 혼란·화상(`statRaisedTicks`).
    - 비밀의힘: 필드별 부가효과.
    - 시럽봄: 5초마다 스피드 -1, 3번(`syrupLeft`, linger `syrup`).
    - 플라스마피스트: 이온샤워(`FIELD.ionDeluge`).
    - 불사르기·전광쌍격: 자기 타입이 없으면 실패하고, 쓰면 그 타입을 잃는다.
    - 부리캐논: 모으는 동안 접촉한 상대에게 화상.
    - 블러드문: 거대해머처럼 연속 사용 불가.
    - 맹독: 독 타입이 쓰면 반드시 맞는다.
    - 다크홀: 다크라이만 쓸 수 있다.
    - 파워시프트: 공격·방어 실수치를 맞바꾼다(special `powershift`).
  - 더블 전용으로 분류한 것: 돌림노래·지령발동. 무시하는 문구: 테라스탈·테라파고스·"Doubles:"·"no accuracy check".
- **새로 구현한 특성 25개**(`abilities.ts`·`abilityText.ts`):
  - 증기기관, 파수견(위협을 받으면 공격 +1, 강제교체 무시), 균사의힘(변화기 발동 1.5배, 그동안 상대 특성 무시: `statusIgnoresAbility`), 분노의껍질, 편승, 바위나르기, 흙먹기.
  - 재앙의검·목간·그릇(`foeAttack` 훅 새로 추가), 독조종(`tryAilment`).
  - 틈새포착(장막·대타 무시), 배리어프리, 멸망의바디, 헤롱헤롱바디·투쟁심(성별은 배틀에 이미 있었다), 독치장(`Battle.addHazard`), 전기로바꾸기.
  - 애널라이즈(상대가 1턴 안에 이미 기술을 썼으면 1.3배).
  - 테일아머·비비드바디·여왕의위엄(상대의 우선도 기술 무효), 위험예지·예지몽(알리기만 한다).
  - 괴짜 설명(효과는 원래 있었고 설명만 빠져 있었다).
  - `powerspot`·`costar`는 더블 전용으로 옮겼다.
- **같이 고친 버그**:
  1. 분풀이: `statLoweredTicks`를 설정하는 곳이 없어서 2배가 된 적이 없다. `Pokemon.changeStage`에서 기록한다.
  2. 성스러운칼·DD래리어트: 상대 랭크뿐 아니라 **자신의 공격 랭크까지** 무시하고 있었다(`hit.ts` 공격 쪽 `move.ignoreStages`를 뺐다).
  3. 에코보이스: 연달아 쓸 때 2배씩 최대 32배였다. 원작대로 40씩 늘어 최대 200이다.
- 남긴 근사:
  - 승부근성(payback)은 원래대로 '1턴 안에 맞았으면 2배'다.
  - 애널라이즈·전해엑스는 '1턴(10초) 안에 상대가 기술을 썼는지'로 옮겼다.
  - 아우라휠은 배고픈 모양이 없어 늘 전기다.
- probe `검증기록/probe/move-ability-finish.setup.js` 32/32. 회귀는 `검증기록/README.md` 같은 날짜 절.

## 최근 작업 (2026-11-02): 메가레쿠쟈 (화룡점정) · 델타스트림(난기류)

- 사용자 결정: 원작처럼 **메가스톤 없이 화룡점정(`dragonascent`)을 배우고 있으면** 메가진화한다. 지닌 도구는 무엇이든 된다. 친밀도 200 이상, 한 경기에 한 편 한 번(`megaUsed`)은 다른 메가진화와 같다(이건 원래 시스템 그대로라 손대지 않았다).
- 그림: `자료/sprite/0384/0001`(이로치 `…/0001/0001`)에서 7개 모션(Attack·Charge·Hurt·Idle·Shoot·Sleep·Walk)과 Shadow·AnimData를 `public/assets/sprite/0384/0001`, `sprite-shiny/0384/0001/0001`로 손으로 복사했다. 초상화 `portrait/0384-0001.png`, `portrait-shiny/0384-0001.png`. **copy-assets는 돌리지 않았다.**
- 데이터: `public/assets/data/mega.json`에 키 **`dragonascent`**(기술 id)로 메가레쿠쟈 모습(`0384-0001`, 105/180/100/180/100/115, 특성 deltastream)을 손으로 넣었다. `abilities.json`에 `deltastream`(델타스트림) 이름과 설명을 넣었다.
  - 주의: copy-assets를 다시 돌리면 `mega.json`·`abilities.json`이 새로 만들어져 이 항목이 빠진다. 돌릴 일이 생기면 스크립트에도 넣어야 한다.
- 조건: `main.ts` `MEGA_MOVES = ['dragonascent']`. `megaOf`는 지닌 메가스톤 → 배운 `MEGA_MOVES` 순서로 그 종(`fromKey`)의 모습을 찾는다.
- 델타스트림: 새 날씨 `wind`(난기류, `moveParser.ts` `Weather`)를 원시회귀의 '아주 강한 날씨' 틀(`STRONG_WEATHER`)에 넣었다.
  - 그 포켓몬이 필드에 있는 동안 끝나지 않고, 다른 날씨로 바뀌지 않는다. 끝의대지·시작의바다만 덮어쓸 수 있다(원작).
  - `climate.ts` `strongWindsEff`: 비행 타입이면, 비행에 효과가 굉장한 기술의 배율에서 비행 몫을 나눈다(얼음 ×4 → ×2, 바위 ×2 → ×1, 전기 ×1 → ×0.5). `hit.ts` 상성 계산 끝에서 부른다.
  - 웨더볼은 노말 그대로다(`WEATHER_INFO.wind.type`).
  - 알림 "수수께끼의 난기류가 비행 포켓몬을 지킨다/멎었다", 기술·특성 설명, 화면의 옆바람 줄기(`renderer.ts`), HUD "난기류 영구".
- 메가진화 순간에 `commitMega`가 `onStart`를 불러 난기류가 바로 시작된다. 상대가 깔아 둔 모래바람도 덮어쓴다.
- probe `검증기록/probe/rayquaza-mega.setup.js` 15/15. 화면: `rayquaza-mega-battle.png`(앞에 `window.__rmCase = 'battle'`, `PBL_SHOW_LOGIN` 없이 찍음). 회귀: `mega-sol` 7 · `mega-friendship` 7 · `mega-ampharos` 9 통과, `typecheck`·`build` 통과.
- 안 한 것: 화룡점정 기술 설명에 "레쿠쟈 메가진화" 안내는 넣지 않았다. CPU 팀(리그·타이틀매치)의 레쿠쟈도 화룡점정을 가지고 있으면 메가진화한다.

## 최근 작업 (2026-11-02): 클라우드 저장 egress 줄이기

- 배경: Supabase 무료 플랜 사용량(11-02): **Egress 9.04 / 5 GB**, Log Ingestion 2.25 / 1 GB. File storage 0이라 egress는 전부 DB(PostgREST) 응답이다. Supabase 메일에 따르면 이번 결제 기간은 봐주고, **2026-12-02부터** 공정 사용 정책을 적용한다(egress를 5.5GB 아래로 줄이거나 Pro).
- 원인: `cloudSave.ts` `pushNow`가 **저장할 때마다** `remote.load()`로 서버 세이브 전체(`data`, 최대 512KB)를 내려받았다. 실제로 본 값은 revision·saveId·updatedAt뿐이었다. 저장은 디바운스 없이 행동마다 일어난다(main.ts에 `store.save` 100곳). 그래서 egress ≈ 저장 횟수 × 세이브 크기였다.
- 수정:
  - `RemoteCareerStore.head?(slot)`와 `SupabaseCareerStore.head`를 새로 넣었다. `select('revision, save_id:data->>saveId, career_updated_at:data->>updatedAt')`로 세 값만 받는다(응답 수십 바이트).
  - `pushNow`는 `remoteHead`(head가 없는 가짜 서버는 load로 대신)로 확인한다. 밀렸을 때(다른 세이브로 바뀜·다른 기기가 저장)만 `load`로 전체를 받아 `becameStale`에 넘긴다. 결과는 예전과 같다.
  - `savedElsewhere`·`replacedElsewhere`는 `RemoteHead`를 받는다. `sync`에서는 `headOf(remote)`로 넘긴다.
- 확인: 실서버에 anon으로 같은 select를 보내면 권한 오류(42501)가 난다. 즉 문법은 통과한다. 틀린 문법은 PGRST100 문법 오류가 난다.
- 그대로인 것: 로그인할 때 `sync`의 전체 다운로드 1번, 저장 업로드(ingress라 egress 아님), 온라인 리그 조회.
- 더 줄일 수 있는 것(안 함): 짧은 시간에 몰린 저장을 마지막 하나만 올리기(요청 수·로그 수집량 감소).
- probe `검증기록/probe/cloud-head.setup.js` 8/8. 회귀: `cloud-reset-sync` 11/11. `cloud-sync`는 `upload-newer-local` 1개 실패인데 변경 전 HEAD에서도 같다(10-29 saveId·다른 기기 규칙 뒤의 오래된 기대값). `typecheck` 통과.

## 최근 작업 (2026-11-02): 온라인 리그 W44 2위 상금 보정

- 사고: W44 보상표 2위 상금을 400,000G가 아니라 **40,000G**로 넣어(10-30부터), W44 2위가 40,000G만 받았다. 사용자가 개발자 탭에서 `online_league.json`·`scripts/online-league.json`의 W44·W45 2위 상금을 400,000으로 고쳤다(11-02 09:43).
- 보정(`onlineLeague.ts` `ONLINE_REWARD_FIXES`): `{ id: '2026-W44-rank2', season: '2026-W44', rank: 2, money: 360000 }`. 온라인 리그 화면을 열면 보상 받기 다음에 `main.ts` `applyOnlineRewardFixes`가 돈다. **모두 맞아야** 차액 360,000G를 주고 안내창을 띄운다.
  1. 이 세이브에 `onlineReward:2026-W44` 표시가 있다(그 시즌 보상을 받았다). 세이브를 초기화한 새 세이브에는 없다.
  2. `onlineRewardMoney:2026-W44`(받은 돈 기록)가 **없다** = 예전 빌드(틀린 보상표)로 받았다.
  3. `onlineRewardFix:2026-W44-rank2`가 없다(한 번만).
  4. 서버 `online_league_claims`의 내 W44 줄이 `rank = 2`이고 `games >= minGamesForReward`이다. 새 API `claimRecord(season)`가 RLS로 내 줄만 읽는다. SQL은 바꾸지 않았다.
- 같이 바꾼 것: `claimOnlineReward`가 보상을 줄 때 **실제 준 돈**을 `onlineRewardMoney:<시즌>`에 적는다(구간 없음은 0). 다음에 보상표가 틀린 것을 알게 되면 이 기록으로 "누가 어느 보상표로 받았는지"를 가른다.
- 동점 2위가 여럿이면 모두 40,000G를 받았을 것이라 모두 보정된다.
- **배포해야 적용된다.** 고친 보상표도 같이 나가야 W45 2위가 맞게 받는다. W45가 끝나기 전(11-08 일)에 배포해야 한다.
- 다음에 같은 일이 생기면 `ONLINE_REWARD_FIXES`에 줄을 하나 더 넣는다. 그때는 2번 조건(받은 돈 기록)이 이미 있으니, 받은 돈 기록과 맞는 보상표 금액을 비교하는 식으로 조건을 바꿔야 한다.
- probe `검증기록/probe/reward-fix.setup.js`: `old` 17/17, `new` 17/17.
- 회귀: `online-league` full은 로스터 등록 단계에서 실패하지만(`seventhDisabled`·`rosterSaved` 등 4개), 이번 변경을 빼고 돌려도 똑같이 실패한다(원래 있던 실패, 원인은 아직 안 봄). `typecheck`·`build` 통과.

## 최근 작업 (2026-11-01): 설정 > 엔딩 크레딧 다시 보기 (커밋 941c938d·634a5359)

- 설정 팝업(`settingsPopup.ts/.css`)의 [타이틀로]·[세이브 초기화] 줄 아래에 **[엔딩 크레딧 다시 보기]** 버튼(`settings-ending`)이 있다.
  - 챔피언(`rankOf(rank) === '챔피언'`)일 때만 누를 수 있다. 챔피언이 아니면 흑백·반투명(`is-locked`, `disabled`)으로 "엔딩 크레딧 (챔피언 …)"이라고 보인다.
  - 연결: `main.ts` `canReplayEnding`·`onReplayEnding` → `devHomeScreen.ts` `DevHomeOptions` → `SettingsPopupOptions`. 활성 여부는 팝업을 열 때 한 번 읽는다.
- `main.ts` `replayEndingCredits()`: `ending-credits` 스토리에서 **`credits` 스텝 하나만** 꺼내 `ending-credits-replay`라는 임시 스토리(`repeat`, `manual`)로 재생하고 홈으로 돌아간다. 원본의 배틀·보상·후일담(`chain ending-after`)은 돌지 않는다 (사용자 지시).
  - 스토리가 이미 재생 중이면(`storyRunning`) 아무것도 하지 않는다. 크레딧 스텝을 못 찾으면 "엔딩 크레딧 스토리를 찾지 못했습니다." 안내.
  - 참고: 다 보면 `runStory`가 평소처럼 `finishStoryProgress`를 불러 세이브의 스토리 진행 `done`에 `ending-credits-replay` 기록(횟수)이 하나 생긴다. 다른 스토리 조건에는 쓰이지 않는다.
- 남은 것: `settingsPopup.css` 끝의 주석 한 줄(`/* 챔피언 엔딩 크레딧 다시 보기 (2026-11-01) */`)이 CP949로 저장돼 UTF-8 파일 안에서 글자가 깨져 있다. 주석이라 동작에는 문제가 없다.
- 이 기능의 probe는 없다(화면 검증 기록 없음).

## 최근 작업 (2026-11-01): 스토리 배틀 '양쪽 Lv.50 고정' (커밋 f39eb193·627d3131)

- 스토리 생성기 배틀 스텝에 체크박스 **양쪽 모두 Lv.50 고정**(`level50`, 기본 꺼짐)을 넣었다. 저장 형식: `storyTypes.ts` 배틀 스텝 `level50?: boolean` → `storyRunner.ts` `StoryBattleRequest.level50`.
- 켜진 배틀(`main.ts` `storyBattle`, `fixedLevel`)에서만:
  - 상대 포켓몬은 정해 둔 레벨 대신 50. 대여 포켓몬도 `rentalLevel` 대신 50.
  - 내 포켓몬(목장 출전 포함)은 `battleLevelCopy(mon, 50)` **사본**으로 싸운다. 세이브 원본 레벨·경험치는 그대로이고, HP는 원래 비율대로 새 최대 HP에 맞춘다.
  - 사본은 `exp: 0`으로 만든다. 처음엔 옛 경험치 때문에 `normalizeOwned`가 레벨을 다시 올려 VS 창에 50이 아닌 레벨이 보였다(627d3131에서 고침).
- 생성기 VS 미리보기(`storyEditor.ts`)도 같은 규칙으로 50을 보여 준다.
- 이 기능의 probe는 없다.

## 최근 작업 (2026-10-31 밤): 스토리 출전 수 · 온라인 리그 시즌 복제 · 설정값 (커밋 1e145bcb)

- `stories.json` 목장 출전 배틀의 고르는 수(`select.pick`, 전에는 모두 3):
  - 유리의 점검3 4 · 점검4 6 · 점검5 6
  - 카일의 흑화3 4 · 흑화4 5 · 흑화5 5
  - `ending-after`(엔딩 뒤 · 챔피언) 배틀 3개 6
- 개발자 모드 '온라인 리그' 탭(`onlineLeagueEditor.ts`)에 **[복제]** 버튼(`online-duplicate`)을 넣었다. 고른 시즌 설정을 값 그대로 복사하고, 시작 주만 다음 빈 주로 옮긴다.
- 그 버튼으로 `online_league.json`(그리고 `scripts/online-league.json`)에 **2026-W45** 시즌 설정을 추가했다. 내용은 W44와 같은 '온라인 리그(베타)'다.
- 기술 설정: `scripts/move-settings.json`에서 기습(`suckerpunch`)의 동작을 `teleport`로 정했다. `vfx.json` tuning 값 하나도 바뀌었다.

## 지금 커밋 안 된 것 (2026-11-02 기준)

- `검증기록/probe/friendly-roster.setup.js`와 `검증기록/스크린샷/friendly-roster.*`(png·log·probe.json), `friendly-tab.png`, `friendly-vs.png`: 친선 로스터 등록 probe. 결과는 `saveEnabled`·`registered` 통과, `failed` 없음. 첫 줄 주석은 `friendly-match`에서 복사한 그대로라 실행 경로가 friendly-match로 적혀 있다.
- 커밋하지 않는 것: `.claude/`, `public/assets/ui/furniture/items/133_small_dolls_mew.webp`.

## 최근 작업 (2026-10-31): 온라인 리그 친선전 탭

- 온라인 리그 화면 탭: [도전] [친선전] [순위표] [로스터] [프로필].
- 친선전은 **구글 로그인 전용**이며 기존 온라인 리그와 데이터가 완전히 별개다.
  - 새 테이블 `friendly_rosters`, `friendly_recent_opponents`, `friendly_cpu_pool`.
  - 새 RPC `fl_status`, `fl_register`, `fl_random_opponent`. `ol_*`는 호출/수정하지 않는다.
  - 정식 도전 로스터는 마이그레이션 때 `friendly_cpu_pool`로 **한 번만 복사**하고, 매칭 중에는 `online_league_*`를 읽지 않는다.
  - 점수·순위·전적·보상·서버 매치 기록 없음. 결과 화면만 표시.
- 친선 로스터: 6마리, 현재 시즌 규정 적용, 등록/변경 횟수·시간 제한 없음. 시즌이 바뀌면 규정에 맞는 로스터는 자동 재등록, 아니면 다시 등록 요구.
- 매칭: **친선 CPU 풀**에서 무작위(자기 자신 제외). 풀은 정식 도전 로스터 복사본으로 시작해 최대 100개이며, 친선 로스터가 등록될 때마다 사본을 추가/갱신하고 오래된 것부터 밀어낸다. **최근 상대 3명 제외 → 1명 제외 → 완전 랜덤** 순서.
- 경기: 3판 2선승, 매 판 3마리. 상대 팀은 AI가 조작.
- 시리즈는 이 기기 로컬(`friendlySeries` 플래그)에만 저장하고 시간 제한 없이 이어하기. 로스터를 바꿔도 진행 중 시리즈에는 영향 없음.
- 결과·보상은 로컬 표시만. 온라인 리그 점수/방어 전적/일일 도전/시즌 보상에 반영하지 않는다.
- `0004_friendly.sql`을 Supabase에 실행해야 친선전 서버가 동작한다.
## 최근 작업 (2026-10-31): 게스트 무한 로딩·게스트 복귀 불가 (수정)

- 증상: 게스트 플레이 중 무한 로딩 → 강제 종료 → 게스트 접속 불가. 구글 로그인을 하니 게스트 세이브가 계정으로 이전되어 있었고, 게스트 버튼으로 돌아갈 수 없었다.
- 원인:
  - `enterGame`의 catch가 로그만 남기고 로딩 막/로그인 버튼을 풀지 않아, 부팅 중 예외가 나면 무한 로딩으로 남았다. 특히 배포 직후 옛 청크를 못 받는 상황에서 새로 넣은 배틀팩토리 타임아웃 정리(동적 import)가 예외를 던질 수 있었다.
  - 게스트 세이브가 `movedToAccount`로 표시된 뒤 구글 세션이 살아 있으면 로그인 화면이 게스트 버튼을 숨겼다. 게스트 복귀 확인창은 로그인 판 안에 붙어 다른 막에 가릴 수 있었다.
  - 세이브 이전 대기(pending)가 남아 있으면 다음 구글 로그인에서 자동으로 이전을 이어 갈 수 있었다.
- 수정:
  - 배틀팩토리 부팅 정리를 try/catch로 감싸 **게임 진입을 절대 막지 않게** 했다.
  - `enterGame` 실패 시 로딩 막·검은 막을 걷고 로그인 버튼을 풀며 안내창을 띄운다.
  - 구글 로그인 중에도 **게스트로 플레이** 버튼을 보이게 하고, 누르면 로그아웃 후 게스트로 들어간다. 이동된 게스트 세이브는 기존처럼 두 번 확인 후 `movedToAccount`만 지운다(세이브 내용은 건드리지 않음).
  - 게스트를 고르면 남아 있던 세이브 이전 대기(pending)를 지워 다음 구글 로그인에 자동 이전되지 않게 했다.
- 복구 방법: 로그인 화면에서 **[게스트로 플레이]** → "게스트로 이어하기" 두 번 확인. 세이브는 그대로 남아 있다.
- probe `검증기록/probe/guest-moved-login.setup.js` 통과(`entered`, `movedCleared`).
## 최근 작업 (2026-10-31): 건축 모드 가구 '보유중' 탭 · 목록 스크롤 유지

- 가구 분류 맨 앞에 **보유중** 탭을 넣고 기본으로 보여 준다 (`playerBuildPanel.ts`). 건축 모드에 들어올 때마다 `showPanel`이 보유중으로 맞춘다.
  - 보관함에 있는 가구만 모아 보여 주고, 하나도 없으면 "보유한 가구가 없습니다…" 안내를 낸다.
  - 기존 분류(매트·의자…)는 그대로라서, 안 산 가구는 그 분류에서 [구매]한다.
  - 바닥 탭은 바꾸지 않았다.
- 목록 카드나 바닥 무늬를 골라 다시 그릴 때 판 전체와 가구 목록의 스크롤 위치를 기억한다 (`render(true)`). 탭·분류를 바꿀 때만 맨 위로 간다.
- probe `검증기록/probe/build-owned-scroll.setup.js` 9/9: 첫 탭·기본값·보유중만 표시·카드 선택 뒤 스크롤 유지·다시 열어도 보유중. `decor` 회귀는 예전과 같은 21/30(가격 기대값).

## 최근 작업 (2026-10-31): 잠꼬대 발동 · 메가솔라 특성

- **잠꼬대**: 잠들면 `state = 'stun'`이 되어 기술을 하나도 시작하지 못하던 것을 고쳤다.
  - `pokemon.ts` `stun` 가지에서 `startSleepTalk(intent)`를 먼저 본다. 잠꼬대만 시작하고, PP·공통/기술 쿨타임·고정 기술·`usableNow`는 그대로 지킨다.
  - `ai.ts` `sleepTalkIntent`: 잠든 동안에는 잠꼬대만 지시한다. `think`도 잠들었을 때는 `stun` 상태를 허용한다.
  - probe `probe/sleep-talk.setup.js` 8/8: 잠든 채 잠꼬대를 고르고 시작하며, 1000틱(약 100초) 동안 3회 사용. 그동안 시작한 기술은 전부 잠꼬대였고, 고른 tackle의 PP는 그대로·잠꼬대 PP만 99→96.
- **메가솔라**: 특성 데이터만 있고 효과가 없었다. `AbilityEffect.sunMoves`와 `megasol`을 넣고, `Pokemon.moveWeather()`가 메가솔라면 항상 쾌청을 돌려준다.
  - `hit.ts`: 웨더볼 타입·위력, 불꽃/물 위력 보정.
  - `game.ts`: 번개·폭풍의 날씨 명중, 성장 2랭크, 광합성 같은 날씨 회복량.
  - `pokemon.ts`·`data.ts`·`effects.ts`: 솔라빔·솔라블레이드의 모으기 시간.
  - probe `probe/mega-sol.setup.js` 7/7: 날씨 없음에서 웨더볼 Normal 50 → Fire 150, 솔라빔 모으기 60틱 → 0, 불꽃 40 → 60. 비가 깔려도 웨더볼은 Water가 아니라 Fire, 불꽃 20 → 60, 솔라빔 60틱 → 0. 모래바람·눈에서도 웨더볼 Fire. 성장 +2, 광합성 900 중 600 회복(2/3).
  - 원시회귀의 아주 강한 날씨(끝의대지·시작의바다)는 필드 규칙 그대로다. 메가솔라는 그 포켓몬의 기술 판정만 쾌청으로 바꾼다.
- 회귀: `typecheck`·`build` 통과, `new-moves`·`simple-moves` 통과.

## 최근 작업 (2026-10-30): 리그에 안 나갔는데 '참가!' 뉴스가 나오던 것

- 제보: 플레이어가 리그에 참가하지 않아도 리그 참가 뉴스가 나온다.
- 원인: `news.ts leagueItem`이 정규시즌에 아직 경기 기록이 없으면 무조건 "○○, ◇◇ 리그 참가!"를 냈다. 출전 등록(`leagueEntry.joined`)을 보지 않았다.
- 수정: `joinsLeague(career, 시즌)`(leagueFixtures와 같은 판단)으로 나가지 않으면 이렇게 낸다.
  - 경기 전: "◇◇ 리그 개막!" + "○○ 선수는 이번 시즌 리그에 나가지 않습니다."(리그 그림)
  - 순위가 생긴 뒤: 1위 소식은 그대로, 플레이어 줄만 "이번 시즌 리그에 나가지 않고 있습니다."

## 최근 작업 (2026-10-30): 회복기·지속 데미지 다시 맞춤 (피해 배율 0.5 기준)

- 사용자: 조정된 딜량에 맞게 회복기와 맹독 같은 지속 데미지를 올리고 싶다.
- **딜 확인**:
  - 한 방은 원작의 정확히 0.5배다(`build.ts baseDamage` 원작 공식 · 난수 85~100% · HP 원작 공식 × `STATS.damageScale` 0.5).
  - 사용자가 기억한 "0.75배" 변경은 코드·커밋·지난 대화 기록 어디에도 없었다.
  - 실시간이라 5초(원작 1턴)에 평균 1.07번 맞힌다. 그래서 같은 시간 딜은 원작의 약 0.54배이고, 한 판은 약 19초(3.8턴)다(`probe/damage-vs-original`).
- **측정 방식** (`probe/residual-balance`, stats.ts 주석의 예전 방식): 같은 포켓몬끼리(Lv.50 잠만보·거북왕·라이츄) 붙여 A 4번째 칸에 효과 기술(또는 먹다남은음식), B 4번째 칸에 박치기를 넣고 150판 승률을 잰다. 오차는 ±8%, 예전 목표는 55% 안팎이다.
  - 알아낸 것:
    - 지속 피해 간격 `turnTicks`가 개발자 설정(durations)에서 10초로 늘어 있어, 한 판에 1~2번만 들어갔다.
    - 맹독은 평균 7.4초에 걸린 뒤 1.3번만 들어가 '늘어나는' 효과가 없었다.
    - HP회복은 PP 5라 한 번 쓰면 7.5초를 기다려야 해서 판을 거의 못 늘린다. AI 기본 작전은 HP 50% 아래에서야 회복한다.
    - 사용자 지적대로 맹독은 회복기와 함께 쓰는 기술이라 '맹독+HP회복' 조합도 쟀다.
- **바꾼 값** (사용자 결정):

  | 항목 | 전 | 후 |
  |---|---|---|
  | `turnTicks` | 600 | 300 (5초) |
  | `healScale` (HP회복류 25%) | 0.5 | 1 (50%, 씨뿌리기 회복량도) |
  | 독 | 1/16 | 1/8 |
  | 맹독 | 1/16씩 | 그대로 |
  | 화상 | 1/16 | 1/32 |
  | 씨뿌리기 | 1/8 | 1/16 |
  | 소금절이 | 1/48 | 1/20 |
  | 아쿠아링·뿌리박기·그래스필드 `regenScale` | 2/3 (1/24) | 1 (1/16) |
  | 먹다남은음식·검은오물 | 1/40 | 1/48 |

  - `turnTicks`·독·씨뿌리기는 `scripts/duration-settings.json`·`public/assets/data/durations.json`(개발자 설정)에, 나머지는 `src/game/stats.ts`에 있다.
- **결과 승률**: 독 47% · 맹독 42~52% · 씨뿌리기 53% · 소금절이 60% · 아쿠아링 50% · 먹다남은음식 62% · 구속 42% · 화상 70%(공격 반감 탓, 예전에도 62~71%) · 맹독+HP회복 35%(전 17~21%) · HP회복 35%.
- `turnTicks`는 매 턴 특성(가속 등)·바라는기술·모래바람·그래스필드·저주·씨뿌리기 간격에도 쓰여, 이것들도 10초 → 5초로 돌아왔다(stats.ts 기본값과 같다).
- **회복기 쿨타임·시전·AI 판단** (사용자: 회복기 쿨타임도 손보기 → AI 회복 판단도 개선)
  - 측정해 보니 쿨타임(7.5/6/5/4초)도 시전 시간(1.5/1/0.5초)도 AI 대결 승률을 바꾸지 못했다(전부 오차 안).
  - 진짜 원인은 AI 판단이었다. 기본 작전은 HP 50% 아래에서야 회복을 고려해, 판이 거의 끝나 갈 때 한 판에 0.13번만 썼다.
  - 새 조절값:
    - `STATS.healMoveCooldown`: 최대 HP 절반을 채우는 회복기 9개는 PP와 상관없이 이 쿨타임을 쓴다. 생명의물방울(1/4)은 PP대로다(`data.ts defaultCooldown`).
    - `STATS.healCharge`: 회복기 시전 대기다. 예전에는 `statusChargeBig`(1.5초)를 함께 썼다(`data.ts defaultStatusCharge`).
    - `TACTIC_TUNING.autoHealThreshold`: 기본 작전의 회복 기준. 예전에는 `ai.ts`에 0.5가 박혀 있었다.
  - 값:
    - 회복기 쿨타임 7.5초 → **6초**(360)
    - 회복기 시전 1.5초 → **1초**(59, 보통 변화기와 같다)
    - AI 회복 기준: 기본 HP 50% → **70%** 아래, 신중하게 60% → **75%**, 회복기 우선 65% → **80%**
    - 측정: 기본 기준 0.5는 32%, 0.4는 36%, 0.3은 36~43%, 0.2는 35%. 회복 우선 기준은 0.35/0.25/0.2 모두 34~38%로 차이가 없어서, 이름대로 가장 먼저 회복하게 0.2로 했다.
  - 결과(최종): HP회복 36~43%(전 24%), 맹독+HP회복 36~37%(전 17~21%). 다른 효과는 그대로였다(화상 68 · 독 52 · 맹독 50 · 씨뿌리기 44 · 소금절이 56 · 아쿠아링 45 · 먹다남은음식 67 · 구속 42).
  - 여전히 50% 아래인 까닭: 실시간에서는 공격 칸 하나를 빼면 쿨타임 사이에 쓸 공격이 줄어 딜이 바로 떨어진다. 회복은 1초 시전 동안 맞으면 끊긴다.
  - 사람이 직접 조작하면 틈을 보고 쓰므로 시전 1초·쿨타임 6초가 체감에 더 크게 작용한다.
- **'회복기 우선' 작전 = 회복형 운영** (사용자 선택: 지속 데미지 먼저 걸기 · 틈 보이면 바로 회복 · 지속 회복 먼저 깔기. 거리 두기는 넣지 않음)
  - `TACTIC_TUNING.stallDotFavor` 3: 상대에게 아직 없는 맹독·독·화상·씨뿌리기 점수에 더한다(`ai.ts` 변화기 점수의 `dot` 몫). 소금절이는 공격 점수(`attackWeight`)에 곱한다.
  - `stallRegenFavor` 3: 아쿠아링·뿌리박기 점수에 곱한다.
  - `healOpeningThreshold` 0.15: `castInOpening`에서 틈(끊기지 않을 때)이면, 잃은 HP가 15%만 넘어도 회복기를 먼저 쓴다.
  - 다른 작전의 AI는 그대로다.
  - 측정('회복기 우선' 작전, 끔 → 켬): HP회복 31→38% · 도깨비불+HP회복 36→47% · 씨뿌리기+HP회복 37→34% · 맹독+HP회복 31→29% · 아쿠아링+HP회복 24→26%. 회복형은 판이 25~30초로 길어진다.
  - 같은 포켓몬끼리(잠만보·거북왕·라이츄) 재면 회복형이 공격 4개를 못 이긴다. 공격기가 줄면 기술마다 최소 5초 쿨타임 탓에 딜이 줄기 때문이다. 하지만 아래처럼 실제로 회복형을 쓰는 단단한 포켓몬으로 재면 다르다.
- **회복할 틈 만들기** (사용자: 본가처럼 방어를 섞어 버틴다 · 셋 다 넣기)
  - 진단: 맹독+방어+HP회복 빌드는 한 판 24초 중 16초를 HP 20% 넘게 깎인 채, 14초를 회복기 준비된 채로 보냈다. 그런데 HP회복은 0.33번만 시작했다(1초 시전이 끊길 것 같다고 계속 미룸).
  - `ai.ts stallHeal`(회복기 우선만): 잃은 HP가 `healThreshold`를 넘고 회복기가 준비됐으면, 다음 셋 중 하나일 때 바로 쓴다.
    - 방어로 막은 직후: `Pokemon.lastGuardBlockAge`를 `game.ts blockedByGuard`가 적는다. `guardHealWindow` 45틱 안이면 된다.
    - HP가 많이 줄었을 때: 잃은 HP가 `stallRiskHeal` 0.5를 넘으면 위험을 감수한다.
    - 끊기지 않을 틈일 때.
  - 그 밖에는 `stallBackOffDistance` 360까지 물러나 틈을 만든다.
- **단단한 회복형 포켓몬으로 측정** (사용자: 회복형은 블래키·어써러셔·누오 같은 탱탱한 포켓몬이 쓴다) — `probe/stall-pool`
  - 방식: 같은 포켓몬을 배치만 바꿔 공격형 8마리(한카리아스·갸라도스·후딘·팬텀·괴력몬·리자몽·마기라스·보만다, Lv.50 야생 기본 기술)와 80판씩 붙였다(오차 ±11%).
  - 블래키: 공격 4개 63% · 본가식 회복형(공격1+맹독+방어+달빛) 70% · 공격2+맹독+달빛 68%
  - 어써러셔(0977): 공격 4개 69% · 본가식 72% · 공격2+맹독+HP회복 80%
  - 누오: 공격 4개 59% · 본가식 40% · 공격2+맹독+HP회복 45%. 덜 단단하고 자속 지진을 뺀 탓으로 보인다. 본가에서 누오의 값어치인 '천진'은 랭크업 상대가 없어 드러나지 않았다.
  - 회복형은 판이 25~34초로 길어진다(공격형은 15~18초).
  - 같은 회복형 배치를 기본 작전으로 둔 것(70/74/43%)과 차이가 없다. 기본 AI도 이제 HP 70% 아래면 회복하기 때문으로 보인다.

## 최근 작업 (2026-10-30): 엔딩·스토리도 새 배포로 건너뛰어지지 않게

- 원인: 스토리 스텝에서 화면 파일(크레딧·스토리 배틀 VS 창 등)을 못 받으면, `StoryRunner.run`이 그 스텝을 건너뛰고 끝까지 간다. 그러면 main `runStory`가 **끝낸 것으로 기록**해서 다시 볼 수 없었다.
- `src/app/chunkError.ts isChunkLoadError`: 새 배포로 옛 파일이 사라진 import 오류를 가려낸다(크로미움 "Failed to fetch dynamically imported module" 등).
- `StoryRunner.run`
  - 스텝에서 이 오류가 나면 건너뛰지 않고 멈추고 `'stale'`을 돌려준다.
  - 바깥 오류도 같은 오류면 `'stale'`이다.
- main `runStory`
  - `'stale'`이면 **끝낸 것으로 적지 않는다**. 진행·체크포인트가 남아 새로고침 뒤 이어지고, 엔딩은 기존 `endingMissed` 재시도로 다시 나온다.
  - 목장으로 돌아가 `STALE_BUILD_TEXT`("새 버전이 올라와 화면을 불러오지 못했습니다. 새로고침하면 이어서 진행됩니다.")를 띄운다.
  - 스토리 코드 자체를 못 받았을 때도 같은 안내를 띄운다.
  - `staleBuild`가 켜지면 새로고침할 때까지 스토리·못 본 시상식을 다시 시도하지 않는다(안내가 되풀이되지 않게).
- 미리 받기(`warmHomeAssets`): 시상식·승급 팝업에 더해 `storyRunner`·`storyCredits`·`storyData`·`friendlyScreen`·`skyDialog`도 받는다. 접속할 때 받아 두면 그 뒤 배포가 나가도 메모리에 있는 코드를 쓴다.
- 시상식을 못 열었을 때 안내도 배포 오류와 다른 오류를 나눈다.

## 최근 작업 (2026-10-30): 결승 뒤 시상식이 새 배포로 건너뛰어지던 것

- 제보: 슈퍼리그 결승 뒤 배포 알림이 뜨고 시상식이 스킵됐다(보상은 들어옴).
- 원인: 새 배포가 나가면 옛 빌드의 시상식 화면 파일(`leagueAwardScreen-<해시>.js`)이 404가 된다. `openLeagueAward`가 그 오류를 삼키고 목장으로 갔고, 시상식은 결승 직후 한 번뿐이라 다시 볼 길이 없었다. 알림 자체는 새로고침하지 않는다(`updateNotice.ts`).
- 방지책은 세 가지다.
  1. **미리 받기**: `warmHomeAssets`가 접속할 때 `leagueAwardScreen`·`promotionPopup` 코드를 미리 import해 둔다.
  2. **못 본 시상식 표시**: `finishLeagueFinal`이 보상과 함께 `flags.pendingLeagueAward`(`{league, winnerId, runnerUpId, promotion, ending}`)를 저장한다. 시상식을 닫을 때 `clearPendingAward`로 지운다.
  3. **다시 열기**: 시상식을 못 열면 "새로고침하면 시상식이 이어집니다" 안내를 띄운다. 표시가 남은 세이브로 목장이 조용해지면 `maybeStartStory` → `resumePendingAward`가 스토리보다 먼저 같은 시상식(`buildLeagueAward`)을 연다. 승급 팝업과 브레이브 엔딩도 그대로 이어진다. 접속마다 한 번만 시도한다.

## 최근 작업 (2026-10-30): 포켓몬이 많을 때 출전·훈련 목록 깨짐

- 제보 1 (프리배틀 출전 고르기): 목장이 9마리를 넘으면 판 전체가 스크롤되고, 카드가 아래 [뒤로]·[출전] 줄(sticky) 밑으로 깔렸다.
  - `battleLobby.css` `.sky-scene-body:has(> .sky-party)`: 난이도 화면처럼 몸통만 스크롤하고 풋터는 판 바닥에 둔다.
  - `.sky-party-grid`에 `grid-auto-rows: max-content`를 줬다.
- 제보 2 (트레이닝 고르기): 12마리면 그리드가 판 높이에 맞춰 줄을 눌러(91px) 글씨가 칸 밖으로 나갔다.
  - `stageScene.css` `.stage-pick-grid`에 `grid-auto-rows: max-content`·`flex: 1 1 auto`·`min-height: 0`을 줬다.
  - 이제 줄은 내용 높이 그대로이고, 넘치면 그리드가 스크롤한다(아르바이트 등 같은 그리드도 함께).

## 최근 작업 (2026-10-30): 트레이닝 노력치 꽉 찬 포켓몬

- 사용자: 훈련 목록에서 노력치 510을 다 채운 포켓몬은 흑백·못 고르게 하고 "노력치 꽉참!"을 표기한다.
- `trainingScreen.ts` 고르기 목록의 `disabledReason`
  - 행동불가(입원·탐험·피로 100)를 먼저 보고, 그다음 `evTotal(evsOf(mon)) >= EV_TOTAL_MAX`이면 '노력치 꽉참!'을 띄운다.
  - 흑백·못 누름·사유 알약은 `stageScene.ts pickMonList`의 기존 is-blocked 모양을 그대로 쓴다.

## 최근 작업 (2026-10-31): 포켓몬 순서 · 연구소 성격 설명 · 타일 위 울타리

- **포켓몬 고르는 순서** = 박스 화면 목장 칸 순서(`career.party`), 즐겨찾기 먼저 (`career.ts ranchOrder`).
  - 트레이닝·아르바이트·배틀 등 `partyMons`를 쓰던 곳은 원래 이 순서였다. 잡은 순서(`career.owned`)로 늘어놓던 탐험·연구소·도구 사용이 이제 같은 순서를 쓴다.
  - 온라인 리그 로스터 고르기도 레벨순 대신 목장 순서 → 박스 1번부터 칸 순서.
  - 가나다순으로 정렬하는 곳은 원래 없었다. 다르게 보였던 것은 잡은 순서 때문이다.
- **포켓몬 목록 [▲][▼]**: 고른 포켓몬 카드 오른쪽에 나온다. 보이는 순서에서 바로 앞/뒤와 자리를 바꾸고 바로 저장한다(`moveInRanch`, 턴·돈 없음).
  - 즐겨찾기 묶음과 아닌 묶음 사이는 넘지 않는다(즐겨찾기가 늘 앞이므로). `career.party`에서는 두 자리만 맞바꿔 박스 화면 목장 칸의 나머지는 그대로다.
- **연구소 성격**: 포켓몬 줄과 결과 창에 `고집 (공격 업, 특공 다운)`. 업은 빨강(`#e0473a`), 다운은 파랑(`#2f7fd8`), 무보정 성격은 `(변화 없음)`.
  - 결과 창은 바꾸기 전 / `→ 바뀐 뒤`를 두 줄로. 그래서 `alertSky`가 글 대신 요소도 받는다.
- **타일 위 울타리**: `homeDecor.ts blocksFence`가 바닥 타일은 막지 않는다(가구는 여전히 막는다). 띠 밑 타일은 그대로 남고 [걷기]로 걷을 수 있다(`eraseFloor`에는 울타리 제한이 없다).
- probe `검증기록/probe/order-nature-fence.setup.js` 11/11 통과, typecheck 통과.

## 최근 작업 (2026-10-30): 온라인 프로필 무작위 + [변경]

- 사용자: 프로필 고르기를 귀찮아할 테니 처음 들어오면 무작위로 정해 주고, [변경] 버튼으로 바꾸게.
- 아직 등록하지 않은 사람이 화면을 열면 표정 초상화 중 하나(`onlineLeagueScreen.ts randomFace`)를 무작위로 골라 둔다. 이름은 트레이너 이름. 로스터를 등록할 때 함께 저장된다.
- [프로필] 탭은 평소엔 지금 초상화(96px) + [변경]만 보인다. [변경]을 누르면 검색·표정 고르기(AvatarPicker)가 열리고, 저장하면 닫힌다.
- probe full: `randomProfile`(첫 등록 프로필이 기본 피카츄가 아님) · `pickerClosed`(고르기는 [변경]을 눌러야 열림) 추가, 모두 통과.

## 최근 작업 (2026-10-30): 온라인 리그 [매칭]

- 사용자: 상대 목록·새로고침을 없애고, [매칭] 한 번에 비슷한 점수의 상대 한 명을 불러와 바로 VS 창으로 간다.
  - 새로고침으로 상대를 고르는 것을 막는다. 매칭이 잡히면 곧바로 시리즈가 시작되고 도전 1번으로 센다.
- **만나는 순서** (`onlineLeague.ts pickOpponent`): 실제 플레이어 → 플레이어 CPU → 미리 넣은 CPU.
  - 순서가 먼저다. 실제 플레이어가 한 명이라도 남아 있으면 점수 차가 커도 그 사람을 만난다.
  - 같은 순서 안에서는 내 점수와 가까운 순이다(±100 안은 무작위). 가까운 사람이 없으면 점수 차가 큰 상대도 고른다.
  - 로스터가 지금 규정에 안 맞거나 3마리보다 적으면 건너뛴다.
- **실제 플레이어**: 이번 시즌 로스터를 등록한 사람. 서버 `ol_match_pool`의 `players`.
- **플레이어 CPU**: 예전에 등록했지만 이번 시즌엔 아직 안 온 사람의 마지막 로스터. 서버 `ol_match_pool`의 `ghosts`.
  - 이름은 무작위 한글 닉네임(`randomNickname`), 프로필은 무작위 표정 초상화. 점수는 그 사람의 마지막 시즌 점수.
  - 같은 상대 제한은 실제 플레이어와 같은 `u:<id>`로 센다(같은 사람의 로스터를 이름만 바꿔 계속 만나지 않게).
  - 시리즈 기록은 `cpu_id = 'ghost'`, K=16, 방어 전적 없음. 나 자신은 빠지므로 내 복제는 만나지 않는다.
  - 이번 시즌에 다시 들어오면(화면을 열면 자동 재등록) 실제 플레이어로 돌아간다.
- **미리 넣은 CPU 30명**: `public/assets/data/online_cpu.json`. `node scripts/online-cpu.cjs`가 만든다.
  - 리그 설정의 마스터·브레이브 로스터에서 지금 시즌 규정(전설 등 금지·같은 포켓몬·같은 도구)에 맞게 6마리씩 뽑는다. 메가스톤은 팀에 하나만.
  - 점수는 820~1400(20점 간격, 고정). 같은 씨앗이라 다시 돌려도 같다. **규정이 바뀌면 다시 돌린다.**
  - 예전의 브레이브 트레이너 CPU 채우기(`cpuPool`·`fillWithCpu`)는 지웠다.
- VS 창은 상대가 누구든 `n점`으로 보인다(예전엔 CPU면 'CPU').
- SQL: `ol_candidates`를 지우고 `ol_match_pool`을 새로 만들었다. `ol_start`는 `p_ghost`·프로필·점수 인자를 더한 새 꼴이다(예전 꼴은 drop).
  - **아직 실행 전이다.** 이 파일을 통째로 실행하면 된다.
- 검사: online-league full 통과(매칭 순서 단위 검사·CPU 30명 규정 검사·실제→플레이어 CPU→CPU 실전 흐름·하루 제한), locked·guest 통과, typecheck·build 통과.
  - 화면: `검증기록/스크린샷/online-league-match.png`

## 최근 작업 (2026-10-30): 동점 순위

- **온라인 리그**: 점수가 같으면 공동 순위다(승수로 가르지 않는다). 승수는 같은 순위 안의 표시 순서만 정한다.
  - SQL `ol_status`·`ol_claim`의 내 순위는 `x.rating > r.rating`만 센다. `ol_board`는 `rank() over (order by rating desc)`.
  - 가짜 서버(`onlineLeague.ts seasonRows`)도 같고, status 순위도 공동 순위를 쓴다.
  - 그래서 공동 1위는 둘 다 1위 보상 구간을 받는다.
  - SQL은 아직 실행 전이라 마이그레이션 파일을 그대로 고쳤다(이미 실행했다면 바뀐 함수 셋만 다시 실행하면 된다).
- **CPU 리그 순위표**: 승점·승·무·패가 모두 같으면 플레이어가 그 안에서 맨 위, CPU끼리는 가나다순(`standings.ts compareTeams`).
  - 결승 진출(`leagueFinal topTwo`)도 이 순위표를 쓴다. 뉴스(`news.ts compareRanked`)의 1위·내 순위도 같은 규칙으로 맞췄다.
  - 승강(`leagueFixtures`)은 플레이어를 옮기지 않으므로 그대로다.
- 검사: typecheck 통과, online-league full 통과, 동률 정렬은 esbuild 스크립트로 확인.

## 최근 작업 (2026-10-30): 보상 구간에 가구 여러 개

- 사용자: 1~3위에 트로피와 견고라스 동상을 같이 주고 싶은데, 가구는 구간마다 하나뿐이었다.
- `RewardBracket.furniture`를 `string`에서 `RewardItem[]`(`{id, qty}`)으로 바꿨다. 도구와 같은 방식이다.
  - 종류는 `MAX_REWARD_KINDS` = 10까지(도구도 6 → 10).
  - 같은 id는 개수를 합친다.
  - 예전 파일의 문자열 하나도 읽는다(`normalizeBracket rewardList`).
- 개발자 탭: 구간마다 '가구·트로피' 줄에 [가구 ×개수 ✕] 칩을 늘어놓고 '+ 가구·트로피'로 더한다. 돈 칸이 좁아 큰 금액이 잘리던 것도 고쳤다.
- 지급(main `claimOnlineReward`)은 목록을 돌며 `addDecorOwned(id, qty)`로 넣는다. 화면 보상표에는 가구 이름이 보인다.
- 데이터 두 파일(`scripts/online-league.json`·`public/assets/data/online_league.json`)을 새 꼴로 옮겼다. 사용자가 정한 값(금액·병뚜껑 수·규정·4~10위/1200점 동상)은 그대로다.

## 최근 작업 (2026-10-30): 온라인 리그 시즌 보상 가구 (비매품)

- 사용자가 `자료/item/시즌보상`에 넣은 그림 4개(온라인 1·2·3등 트로피, 견고라스 동상)를 가구로 넣었다.
  - `scripts/season-reward-furniture.cjs`(Electron 캔버스)로 리그 트로피처럼 줄였다: 트로피는 192×384(1×2칸), 동상은 384×768(2×4칸). 결과는 `public/assets/ui/furniture/trophies/online_*.png`다.
- 가구 목록: `furnitureCatalog.ts ONLINE_REWARD_ROWS`
  - `online_trophy_1~3`: 분류 '트로피'
  - `online_statue`: 분류 '장식품', 큰 장애물
  - 모두 price 0이라 상점에 안 나오고, 건축 모드에는 가졌을 때만 '입상 기념'으로 보인다.
- `homeDecor.ts fitsCells`: `trophies/` 그림은 분류와 상관없이 칸에 맞춰 그린다(동상이 ×6 도트 배율로 커지지 않게).
- 보상표(사용자가 개발자 탭에서 고친 값은 그대로 두고 가구만 넣음): 1위 1등 트로피 · 2위 2등 트로피 · 3위 3등 트로피. **견고라스 동상은 아직 어느 구간에도 넣지 않았다** — 개발자 모드 '온라인 리그' 보상표의 '가구·트로피' 칸에서 고르면 된다.
- 개발자 모드 탭이 열려 있던 상태라면, 저장하기 전에 [되돌리기]나 새로 열기로 파일을 다시 읽어야 이 가구 설정이 덮이지 않는다.

## 최근 작업 (2026-10-30): 온라인 리그 (엔드 콘텐츠)

계획: `C:\Users\Yakotako\.claude\plans\golden-soaring-acorn.md`. 사용자 결정은 아래와 같다.

- **입구·잠금**
  - 홈 HUD 도감 바로 밑에 **[온라인 리그]** 아이콘을 둔다. 그림은 `자료/ui/online_league_icon.webp`를 `scripts/dex-icon.cjs <원본> <결과>`로 192px로 줄인 `ui/home/online_league.webp`다.
  - 브레이브 트레이너(챔피언 포함) 전에는 흑백(`setOnlineLeagueLocked`, main `refreshMenuLocks`)이고, 누르면 "브레이브 트레이너부터 참가할 수 있습니다!"가 뜬다.
  - 게스트에게는 구글 로그인 안내(세이브 이전 안내 포함)가 뜬다. 구글 계정만 참가할 수 있다.
- **대전 방식**
  - 비동기다. 각자 등록한 **로스터 6마리의 사본**(등록하는 순간의 모습, Lv.50 기준)을 남이 상대하고, 상대는 AI가 조종한다.
  - 3판 2선승이고 판마다 3마리를 고른다. 시리즈는 **게임의 VS 창(friendlyScreen, main `showOnlineVs`)을 그대로** 쓴다(사용자 지시).
  - 상대 AI는 내 로스터 6마리를 보고 첫 3마리를 고르고(`counterSquad`), 진 판 뒤에는 다시 고른다(`cpuSeriesSquad`).
  - **턴·피로도·부상·경험치·친밀도를 쓰지 않는다.** 일요일·경기일과도 상관없다.
- **도전 제한**: 하루 5번(한국 날짜). 같은 상대는 **하루 1번, 시즌 3번까지**이고, 그 뒤로는 매칭에 안 나온다. 상대 고르기는 위 절 [매칭]으로 바뀌었다(실제 플레이어 → 플레이어 CPU → 미리 넣은 CPU 30명).
- **로스터**
  - 바꾸기는 **하루 1번**이다. 바꾸기 화면은 지금 로스터가 골라진 채로 시작한다.
  - 다음 경우는 바꾸기로 세지 않는다: 첫 등록, 새 시즌 재확인, 프로필만 바꿀 때.
  - 새 시즌에 열면 지난 로스터를 새 규정으로 검사한다. 맞으면 저절로 재등록하고, 안 맞으면 [로스터] 탭으로 보낸다.
- **안전장치**: 로스터 포켓몬은 **놓아주기·합체만** 막는다(`src/app/onlineRoster.ts` `flags.onlineRoster` → `release.ts`·`fusion.ts`). 키우기·도구·진화는 자유롭다.
- **점수·시즌**
  - 엘로 점수다. 시즌마다 1000에서 시작하고, K=32(CPU 상대는 1000점 · K=16)다.
  - 점수는 도전한 쪽만 바뀌고, 상대는 방어 전적만 쌓인다.
  - 시즌은 **한국 시간 ISO 주**(`2026-W44`)이고 월요일 0시에 바뀐다.
  - 60분 안에 끝내지 않은 시리즈는 패배로 마감한다. 기권하면 패배다.
- **시즌 보상**
  - 다음 시즌에 처음 열 때 받는다(`ol_claim`, 한 번만, 세이브에 `flags['onlineReward:<시즌>']`).
  - 그 시즌에 도전을 5번 이상 했어야 받는다.
  - 판마다 주는 보상은 없다.
- **프로필**: 포켓몬 초상화·표정 초상화 중에서 검색해 고른다. `scripts/portrait-emotions.cjs`가 `../자료/portrait`에서 포켓몬마다 표정 줄 그림 `public/assets/portrait-emotion/<key>.webp`(1,104마리, 8.4MB)와 목록 `data/portrait_emotions.json`을 만든다. **copy-assets는 쓰지 않는다.** 이름은 12자까지다.
- **개발자 모드 '온라인 리그' 탭** (`src/ui/onlineLeagueEditor.ts`)
  - 저장: `POST /__dev/online-league`가 `scripts/online-league.json`과 `public/assets/data/online_league.json`에 쓴다.
  - 시즌 설정: 시작 주부터 다음 설정 전까지 적용되므로 미리 예약할 수 있다.
  - 규정: 전설·환상·울트라비스트·패러독스 금지(`data/special_species.json`, 전국도감 번호), 같은 포켓몬·같은 도구 금지, 금지 도구.
  - 보상표: 구간별로 순위 구간과 점수 구간을 섞어 쓸 수 있다. 위에서부터 처음 맞는 구간 하나를 주고, 구간마다 돈·아이템·가구를 정한다.
  - 저장한 뒤 배포해야 반영된다.
- **서버**: `supabase/migrations/0002_online_league.sql`
  - **사용자가 Supabase SQL 편집기에서 한 번 실행해야 한다.**
  - 표: `online_league_*`. RLS는 읽기만 열고, 쓰기는 `ol_*` 함수(security definer)로만 한다.
  - 함수가 하는 일: 하루 수·같은 상대·시리즈 표(시작해야 보고·한 번만·60분)·엘로 계산.
  - 하루 도전 수 등 숫자는 `online_league_settings` 한 줄에서 바꾼다.
  - 승패는 클라이언트가 보고한다. 엔진에 시드가 없어 서버가 다시 돌려 볼 수 없으므로, 조작을 완전히 막지는 못한다.
- **코드**
  - `src/app/onlineLeague.ts`: API, 가짜 서버(`window.__pblOnlineFake`, 개발 서버 probe 전용), 잠금, 로스터 사본, CPU 채움, 시리즈 기록 `flags.onlineSeries`.
  - `src/app/onlineLeagueRules.ts`: 시즌·규정·보상. vite.config가 같이 쓰므로 DATA에 기대지 않는다.
  - `src/ui/onlineLeagueScreen.ts`: 프로필·시즌 정보, [도전]·[순위표]·[로스터]·[프로필] 탭.
  - `src/ui/avatarPicker.ts`
  - `battleResultScreen` `online` 옵션: 시리즈 점수와 점수 변화.

## 최근 작업 (2026-10-30): 카일 탐험 튜토리얼이 안 뜨던 것

- 사용자: 첫 봄 2일에 떠야 할 카일 탐험 튜토리얼이 안 뜬다. 원인은 탐험 선택 방식이 아니라 **순서 막힘**: 2026-10-26 생성기 수정으로 유리 훈련 튜토리얼(`tutorial-training`)이 봄 3일 목장으로 옮겨졌는데, 카일(`tutorial-explore`, 봄 2일 dayStart)은 `requires: tutorial-training` 이라 2일에 조건이 영영 안 맞았다.
- 사용자 선택: 카일은 봄 2일 그대로, 조건만 **`tutorial-village` 뒤**로 (유리 3일은 그대로). 그래서 순서는 카일(2일) → 유리(3일).
- 카일 안내 te-013 문구: "포켓몬 한 마리를 골라 탐험에 내보냅니다." → **"포켓몬을 체크하고 [보내기]를 누르세요."** (체크 → [보내기], `exploration-sent` 를 기다리는 건 그대로. [보내기]는 `.explore-team` 안이라 가이드가 누르게 둔다.)
- `stories.json` 은 이 두 곳만 고쳤다. 같이 들어 있는 사용자 작업 중 수정(유리 마무리 기술머신 ×3 · 퀴즈)은 손대지 않음.
- 이미 봄 2일을 지난 세이브는 카일 튜토리얼이 다시 오지 않는다(2일 하루만).

## 최근 작업 (2026-10-30): 도감 그림 바로 도감 아이콘으로

- 사용자: 도감을 열면 칸 그림이 초상화 → 도감 아이콘으로 두 번 바뀌어 렉이 심하다. 원인: `box_icons.json` 이 오기 전에 칸을 그려서 초상화를 먼저 불러왔다. `dexScreen.ts`: `iconsReady` 가 될 때까지 칸 대신 "도감을 불러오는 중…" 만 보이고, 아이콘 표가 오면 그때 한 번만 그린다(칸 그림은 처음부터 `/assets/box/...`).
- 포켓몬 박스도 같은 까닭이라 `boxScreen.ts` 도 `iconsReady` 전에는 칸에 그림을 넣지 않는다(칸·이름·선택은 그대로, 그림만 아이콘 표가 온 뒤 한 번). 박스 아이콘이 깨졌을 때 초상화로 돌아가는 것은 그대로.

## 최근 작업 (2026-10-30): 노력치 재분배

- 포켓몬 목록 정보창 버튼 줄에 [노력치 재분배] (노력치가 0이면 흐림). 창은 훈련 [투자] 화면의 줄·막대·버튼(`trainingScreen.css` training-alloc-*)을 그대로 쓴다: 능력치마다 [-10][-5][-1](빨강)로 빼면 "남은 노력치"로 모이고 [+1][+5][+10]으로 다시 넣음 · [초기화] = 모두 빼기 · [되돌리기] = 처음 값 · 남은 노력치를 다 넣어야 [완료]("남은 N을(를) 넣어 주세요").
- 규칙 `training.ts redistributeEvs`: 합계는 처음보다 늘 수 없고(옮기기만) 능력치당 252 그대로. 턴·돈 안 씀. 최대 HP 가 바뀌면 지금 HP 도 그만큼. main `onChangeEvs` 저장.

## 최근 작업 (2026-10-30): 아르바이트 결과별 기본급

- 사용자: 아르바이트 돈 효율이 너무 낮다(평균 약 490G/턴) · 턴을 날렸다는 느낌이 없게. `partTime.ts PART_TIME_GRADES`: 대실패 **300G** / 실패 **500~570G** / 성공 **1,000~1,300G** / 대성공 **1,500~1,800G** (결과마다 최소값 = 사용자가 정한 기본급, 위 흔들림 폭은 예전과 같음). 평균 약 1,100G/턴(예전 약 490G).
- 우대 타입 ×1.2 · 경력 업그레이드 · 주간 경제 배율(×1.5 / ÷1.5 등)은 지금처럼 곱한다 — 경제 ÷1.5 인 주에는 대실패가 200G.
- 알바 카드 금액 "하루 0 ~ 최대" → "하루 최소 ~ 최대".

## 최근 작업 (2026-10-29): 즉시 귀환은 모두 함께 · 접속자 수 표시 on/off

- 탐험 업그레이드 빠른 발걸음(즉시 귀환): `exploration.ts resolveExplorations` 가 아직 돌아올 날이 아닌 탐험마다 굴려 **한 마리라도 당첨되면 탐험 중인 포켓몬 전부 함께 귀환**(`resolveExploration` `forceEarly`). 업그레이드 설명에도 적음.
- 설정 > 접속자 수 [ON/OFF] (홈 설정·로그인 화면 설정 둘 다, `settingsPopup onlineToggle`): 끄면 이 기기의 로그인 화면에서 "N명 접속 중"을 숨긴다. 기기마다 localStorage `pbl.show-online`(로그인 화면은 세이브를 읽기 전이라), `src/app/displayPrefs.ts`. 접속 채널에는 그대로 들어가 남의 숫자에는 센다. 로그인 화면 설정 제목 "사운드 설정" → "설정".

## 최근 작업 (2026-10-29): 도감

- 홈 가방 밑 [도감] 아이콘(`devHomeScreen` `onOpenDex`, 그림 `자료/ui/도감.webp` 1254px·520KB → `scripts/dex-icon.cjs` 가 192px webp 12KB 로 `public/assets/ui/home/dex.webp`. copy-assets 는 이 그림을 복사하지 않는다).
- `src/ui/dexScreen.ts`·`.css` (박스 UI 배치를 화이트/레드로 — 사용자가 흑백 → 화이트/레드로 바꿈): 모든 포켓몬(available, 지역폼은 한 칸씩) 도감 번호순 · 잡은 것은 오른쪽 위 몬스터볼·선명, 못 잡은 것은 흐리게 · 위 "잡은 수 n / 1104" · 이름(한/영)·번호 검색 · [타입 · 전체 ▼] 18타입 칸 · [잡은 것만]. 누르면 오른쪽에 그림·번호·타입·종족값·**진화 전 / 진화(조건)**, 진화 줄을 누르면 그 포켓몬으로.
- 진화 조건 글: `evolution.ts evolutionPaths` — evolutionTarget 과 같은 표(도구·특수 규칙·급소·레벨, 레벨·성별·시간대·친밀도·기술·돈·함께 있기·공격/방어, 개체마다 하나, 껍질몬)를 읽어 게임 판정과 어긋나지 않는다. 조사는 받침에 맞춰(`withObject`).
- 잡은 기록: `CareerSaveV1.dex`(종 key). `src/app/dex.ts withDex` 를 LocalCareerStore.save·SyncedCareerStore.save 가 저장할 때마다 불러 지금 가진 포켓몬(합체 상대 포함)을 더한다. 기존 세이브는 지금 가진 포켓몬부터 쌓인다. 도감은 저장된 기록 + 지금 가진 것.

## 최근 작업 (2026-10-29): 피로도 게이지 · 입원은 부상만 · 탐험 체크해서 보내기 · 트로피 미리보기

- **피로도 게이지** `src/ui/fatigueGauge.ts`·`.css` (`피로 [막대] N`, 색 단계 센터·튼튼밀크와 같음): 피로도를 쓰는 메뉴의 포켓몬 고르기 카드 밑 — 프리배틀(`battleLobby`) · 친선전/리그 공식전/결승 경기 카드·스쿼드 카드(`friendlyScreen` 둘 다) · 타이틀매치 · 아르바이트·훈련(`stageScene pickMonList` `showFatigue`) · 탐험(예전 "피로도 N" 글자 대신).
- **센터 입원 목록**(`centerScreen renderService`): 부상당한 포켓몬만. 입원 중이어도 부상은 퇴원 때 나으므로 그대로 보임. 없으면 "부상당한 포켓몬이 없습니다."
- **탐험 보내기**(`explorationHub team`): 누르면 체크만(✓) → [보내기 (N마리)]. 위에 "보낼 포켓몬을 체크하세요 · n / 남은마리" (+ 동시에 몇 마리·탐험 중). 남은 마리 수까지만 체크(다 차면 나머지 잠김). 차례로 `onSend`, 중간 실패면 보낸 만큼 남기고 알림. [보내기]는 `.explore-team` 안이라 탐험 튜토리얼 안내(te-013, 대상 .explore-team) 그대로 됨.
- **트로피 놓을 때 큰 그림**(`homeDecor.ts sizeImage`): 미리보기 img 하나를 여러 가구에 돌려 쓰는데, 일반 가구가 걸어 둔 `onload`(원본 px ×6)가 남아 트로피 그림(192×384)이 1152×2304 로 커졌다 → 매번 onload 를 지운다.

## 최근 작업 (2026-10-29): 도구 진화도 원래 진화 레벨

- 사용자: 원래 레벨로 진화하는 종은 도구를 지녀도 그 레벨이 돼야 진화. `ITEM_EVOLUTION_LEVEL` 에 이미 지역의 돌 9종(탕구리 28·또가스 35·히스이 6종)이 있었고, 데스마스·가라르데스마스 + 가라르의돌 → 데스판을 Lv.34 로 더했다(일반 데스마스가 34 에 데스니칸).
- 원래 레벨 진화가 없는 도구 진화(진화의 돌·통신교환 대체 등)는 원작처럼 레벨 상관없음. 야돈+왕의징표석·킬리아/눈꼬마+각성의돌도 원작대로 레벨 상관없음.

## 최근 작업 (2026-10-29): 남은 특수 진화 17종 (대체 조건)

- 사용자 지정: 스라크 + 히스이의돌 → 사마자르 · 절각참 + 대장의징표(새 도구 leaderscrest, rare·5,000G, 그림 `자료/item/폼체인지/대장의징표.webp`) → 대도각참 · 모으령: **100,000G 이상 가지고 있으면** 타부자고.
- 대체 조건: 노라키(배리어러시)·히스이침바루(독침천발)·성원숭(분노의주먹)·과미르(드래곤옐) 기술을 알면(배리어러시·드래곤옐은 기술머신) · 타입:널·마빌크 친밀도 160 · 멜탄 Lv.50 · 배쓰나이 Lv.40 · 빠모트·그푸리·구르데 Lv.30 · 데스마스·가라르데스마스 + 가라르의돌 → 데스판 · 타만타: 총어를 데리고 있으면(목장·박스) · 토중몬 → 아이스크로 진화할 때 목장에 빈칸이 있으면 껍질몬도 생김(`EvolveResult.extra`, main 이 목장에 세우고 "빈칸에 껍질몬이 나타났다!").
- 돈·데리고 있는 종 조건: `evolution.ts setEvolutionCareer`(main `hudStateOf`·`evolveOwned` 가 부름, 예전 setEvolutionPeriod 를 감쌈). `SpecialEvolution.money`·`withSpecies`.
- 이제 진화형이 있는데 진화 못 하는 포켓몬은 없다 (붉은달다투곰은 명단에 없어 제외).

## 최근 작업 (2026-10-29): 지역의 돌 3종 · 피트블록

- 사용자: 지역 전용 진화형은 지역의 돌을 지니면 진화. 새 도구(rare·5,000G·상점 진화 탭, 그림 `자료/item/폼체인지` 알로라의돌.png·가라르의돌.png·히스이의돌.webp·피트블록.webp → `form-item-icons.cjs`, png 도 받게 고침):
  - 알로라의돌(alolastone): 피카츄 → 알로라라이츄 · 아라리 → 알로라나시 · 탕구리 → 알로라텅구리(Lv.28)
  - 가라르의돌(galarstone): 또가스 → 가라르또도가스(Lv.35) · 흉내내 → 가라르마임맨
  - 히스이의돌(hisuistone): 마그케인(36) · 쌍검자비(36) · 치릴리 · 수리둥보(54) · 미끄메라(40) · 꽁어름(37) · 빼미스로우(34) → 히스이 진화형
  - 피트블록(peatblock): 링곰 → 다투곰 (원작의 보름달 조건 없음)
- 원래 레벨로 진화하던 종은 그 레벨도 닿아야 한다(`ITEM_EVOLUTION_LEVEL`). 돌이 없으면 예전처럼 일반 진화형.
- 붉은달다투곰: 게임 명단(roster)에 아직 없다(스프라이트 팩 0901 에 Bloodmoon 폼은 있음).

## 최근 작업 (2026-10-29): 기술 알기·통신교환 진화 21종 + 진화 도구 4종

- **기술을 알고 있으면 진화** (`SPECIAL_EVOLUTIONS` `knowsMove`, 레벨 조건 없음, 모두 레벨업으로 배우는 기술): 흉내내·꼬지지(흉내내기) · 에이팜(더블어택) · 내루미(구르기) · 덩쿠리·왕자리(원시의힘) · 달무리나(짓밟기) · 베베놈(용의파동) · 때때무노(도발) · 키링키(트윈빔) · 노고치(하이퍼드릴).
- **통신교환 → 지니면 진화** (`ITEM_EVOLUTIONS`): 연결의끈 — 암트르·토쇠골·나목령·호바귀·딱정곤·쪼마리(원작의 서로 교환 대신 각자). 새 도구: 심해의이빨(진주몽 → 헌테일)·심해의비늘(→ 분홍장이)·향기주머니(슈쁘 → 프레프티르)·휘핑팝(나룸퍼프 → 나루림).
- 새 도구 4종: `자료/data/items.json`·`public/assets/data/items.json`(기존 순서 유지하고 끼워 넣음, copy-assets 안 돌림) · 등급 rare · 5,000G(`scripts/item-grades·prices.json` + public) · 상점 진화 탭(`itemPrices.ts EVOLUTION_ITEM_IDS`) · 그림 `자료/item/폼체인지/*.webp` → `scripts/form-item-icons.cjs` → `public/assets/item/<id>.png` 40×40. 배틀 효과는 없음(원작 진주몽 능력 2배는 안 넣음).
- 남은 진화 불가: 지역 전용 진화 12종 · 그 밖의 특수 조건 18종(검증기록 참고).

## 최근 작업 (2026-10-29): 지역폼 진화 원작대로

- 문제: 진화 자료(pokemon_exp.json evo)가 도감 번호 하나에 묶여 지역폼도 일반 진화형으로 진화했다(알로라꼬렛 → 레트라 등). 번호에 진화형이 둘이면 개체마다 아무거나 골라 나옹 → 나이킹, 우파 → 토오 같은 진화도 났고, 일반 직구리·마임맨·코산호가 가로막구리·마임꽁꽁·산호르곤으로 진화했다.
- 고침 `evolution.ts SPECIAL_EVOLUTIONS` 지역폼 블록(이 종은 여기 규칙만): 알로라꼬렛 → 알로라레트라(Lv.20 밤) · 알로라디그다 → 알로라닥트리오(26) · 나옹 → 페르시온(28) · 알로라나옹 → 알로라페르시온(친밀도) · 가라르나옹 → 나이킹(28) · 알로라꼬마돌 → 알로라데구리(25) · 알로라질퍽이 → 알로라질뻐기(38) · 가라르포니타 → 가라르날쌩마(40) · 가라르마임맨 → 마임꽁꽁(42) · 우파 → 누오 · 팔데아우파 → 토오(20) · 가라르코산호 → 산호르곤(38) · 가라르지그제구리 → 가라르직구리(20) · 가라르직구리 → 가로막구리(35 밤) · 히스이조로아 → 히스이조로아크(30) · 히스이미끄네일 → 히스이미끄래곤(50). 일반 마임맨·코산호·직구리는 진화 없음.
- 도구로만: 알로라데구리 연결의끈 → 알로라딱구리, 히스이가디 불꽃의돌 → 히스이윈디, 히스이찌리리공 리프의돌 → 히스이붐볼(새로 넣음). 알로라모래두지·알로라식스테일·가라르달막화(얼음의돌)·가라르야돈(가라두구팔찌·머리장식)은 레벨업 진화를 막았다(도구는 원래 됨).
- 가라르데스마스 → 데스판은 원작 조건이 아직 없어 진화 없음(예전엔 데스니칸으로 잘못 진화).

## 최근 작업 (2026-10-29): 메꾸리 → 맘모꾸리 원시의힘 진화

- 예전엔 진화 방법이 없었다(0221 evo 비어 있음). 원작처럼 **원시의힘을 기술 칸에 알고 있으면** 진화(레벨 조건 없음). `evolution.ts SPECIAL_EVOLUTIONS.piloswine` + 새 조건 `knowsMove`. 원시의힘은 메꾸리 레벨업 기술(Lv.1·떠올리기)이라 기본 기술에 있으면 바로 진화 알림이 뜬다.

## 최근 작업 (2026-10-29): 가라르파오리 → 창파나이트 급소 진화

- 예전엔 진화 방법이 없었다(0083 evo 비어 있음, 창파나이트는 야생 Lv.10+ 만). 사용자: 원작처럼 **한 판 안에서 급소 3번**. 상대가 쓰러져도 그 판이 안 끝났으면 계속 센다. 채우면 진화 조건 달성.
- 배틀: `Pokemon.critsLanded`(급소 맞힐 때마다 +1, `game.ts applyDamagingHit`) — 판마다 새로 만들어지는 배틀 포켓몬이라 교체·메가진화·상대 기절에도 판 끝까지 쌓인다. 세이브 개체 id 는 `Pick.ownedId`(main `pickOf`) → `Fighter.ownedId` → `Pokemon.ownedId`.
- 판이 끝나면 main `withCritEvolution`(타이틀·친선·리그 공식전·결승·스토리·야생 배틀 결과 처리 맨 앞, 승패 상관없음) → `evolution.ts recordCritEvolution`: `CRIT_EVOLUTIONS`(farfetchdgalar → sirfetchd, 3번) 이상이면 `OwnedPokemon.critEvolveReady = true` + 진화 알림. 한 번 채우면 진화할 때까지 남고, 진화하면 지운다. 레벨 조건 없음. 그냥 파오리는 해당 없음.

## 최근 작업 (2026-10-29): 자폭기 피해 없이 기절 수정 · 망치·가방 글자 · 튼튼밀크 피로도 게이지

- 제보: 대폭발 같은 자폭기를 쓰자마자 상대 체력은 그대로인 채 기절(1대1). 원인: 파동형 자폭기(자폭·대폭발·미스트버스트)는 파동이 상대까지 퍼질 때 맞는데, 그 몇 틱 사이(HP 25% 미만이라야 AI 가 자폭한다) 자신이 상대 공격에 먼저 쓰러지면 `checkFaints` 가 파동을 지웠다. 실제 AI 배틀 재현: 꼬마돌→리자몽 12번 중 0번, 또가스→개굴닌자 15번 중 1번만 피해.
- 고침 `src/game/game.ts fireWave → detonate`: 자폭기(selfDamage ≥ 1) 파동은 터지는 순간 상대가 폭발 범위(파동 최대 반경 + 맞는 반경) 안이고 무적이 아니면 바로 맞히고(명중 실패면 빗나감) 그다음 대가(기절). 범위 밖·무적(회피 중)이면 예전처럼 파동이 퍼지며 닿을 때 맞는다. 깜짝헤드(투사체·절반)는 그대로.
- 홈 왼쪽 망치·가방 그림 밑에 '건축모드'·'가방' (`devHomeScreen.ts`, HUD 바로가기와 같은 `.home-hud-shortcut-label`). 그림 48px 그대로, 가방은 글자만큼 내림(top 130→140, `playerBuildPanel.css`).
- 튼튼밀크 대상 목록: '피로도 N / 100' + 게이지(포켓몬센터 회복 목록과 같은 색 단계 0~19 초록·20~49 노랑·50~79 주황·80~ 빨강, `consumablePanel.ts`·`.css`). 쓰면 바로 줄어든다.

## 최근 작업 (2026-10-29): 같은 세이브 동시 실행 막기 (다른 기기·창)

- 문제: 같은 계정을 기기 2대(또는 브라우저 2개)에서, 또는 같은 브라우저 탭 2개에서 켜면 저장할 때마다 세이브 전체를 서로 덮어써 한쪽 진행이 사라졌다(합쳐지지 않음, 마지막 저장만 남음).
- 사용자 결정: 들어갈 때 '다른 기기(창)에서 이미 실행 중입니다. 끊고 접속할까요?' [끊고 접속/취소] + 저장 번호 확인 안전망. 세이브는 어떤 경우에도 지우지 않고, 밀린 쪽은 저장을 멈출 뿐.
- **들어갈 때** (`src/app/playSession.ts claimPlay`, main `claimEntry`): [게스트로 플레이]·[이어하기](계정은 동기화보다 먼저)에서 확인.
  - 같은 브라우저: BroadcastChannel 'pbl-play' 로 '실행 중인 탭?' 물음(350ms, 살아 있는 탭만 답함) → 들어가면 'takeover' + localStorage `pbl.play-owner.<guest|acct:id>` = 이 페이지 id.
  - 같은 계정 다른 기기: Supabase Realtime 채널 `pbl-play-<userId>` presence(키 = 페이지 id, 값 tab = 탭 id(sessionStorage) — 방금 새로고침한 내 옛 페이지는 남아 있어도 나로 봄) → 들어가면 track + broadcast 'takeover'. 접속 못 하면(2.5초) 묻지 않고 들어감. 다른 곳이 있었으면 0.8초 기다린 뒤 동기화.
  - [취소]면 로그인 화면 그대로(`LoginScreen.release`). 게스트 세이브 이전 복귀 중 취소는 이전 취소와 같이 처리.
- **밀린 쪽** (`main disconnect` → `src/ui/disconnectScreen.ts`): 'takeover' 를 받거나, 저장하려는데 주인이 바뀌어 있거나(신호를 놓친 잠든 탭 — `stillOwner`), 서버가 그 사이 바뀌었으면 → `stopSaving` + 게임을 덮는 '…연결이 끊겼습니다' [새로고침](닫을 수 없음, 키·클릭 막음, 소리 멈춤). 멈춘 뒤 저장은 세이브 칸 대신 **백업 칸 9**(계정 로컬 캐시·게스트 DB)에만.
- **저장 번호 확인** (`cloudSave.ts SyncedCareerStore`, 신호를 놓친 다른 기기용): 이 기기가 마지막으로 맞춘 서버 revision + 최근 올리려던 updatedAt 5개(`SyncMark`, 메모리 + localStorage `pbl.sync-mark.<accountDb>.<slot>`).
  - 올리기: 서버 revision 이 맞춘 값과 다르고 내가 올리던 세이브도 아니면(응답만 끊긴 내 저장은 통과) → 덮어쓰지 않고 `becameStale`: 이 기기 진행은 백업 칸 9, 계정 캐시는 서버 세이브로, 저장 멈춤, `onReplaced`(끊김 화면). 읽고 올리는 사이 충돌(SaveConflictError)도 예외 대신 같은 처리. 올리기는 한 줄로 세운다(겹쳐 올려 revision 이 엇갈리면 내 저장을 남의 것으로 오판).
  - 동기화: 이 기기에 못 올린 진행이 더 최근이어도 그 사이 다른 곳이 서버에 저장했으면 서버를 따르고 이 기기 진행은 백업 칸 9. 서버가 더 최근이라 내려받을 때 캐시가 다르면 덮기 전에 백업 칸 9.
- 확인 못 하는 경우(첫 동기화 실패 등)는 예전처럼 올린다. 백업 칸 9 를 되살리는 화면은 없다(복구 코드·관리자).
- 검증용 `resetPlaySessionForTests`(개발 서버만): 끊김(저장 멈춤)은 페이지 전체에 걸려 같은 페이지 검사 사이에 푼다.

## 최근 작업 (2026-10-29): 탐험 업그레이드 '냄새 탐지' 상향

- 사용자: 알 발견 확률 +3/6/9% → **+10/20/30%**. `src/app/explorationUpgrades.ts` 단계 글 · `explorationEggBonus` = 단계 × 0.1. 가격(5,000/10,000/15,000G)은 그대로.
- 기본 알 확률(간단한 5%·보통 10%·어려운 탐험 15%, `exploration.ts eggRate`)에 더하므로 3단계면 35/40/45%.

## 최근 작업 (2026-10-29): 게스트 세이브 → 구글 계정 이전 (+ 세이브 덮어쓰기 방지 보강)

- 사용자: 게스트로 하던 세이브를 나중에 구글 계정으로 옮기고 싶다. 목장 설정(톱니바퀴) [세이브 초기화] 위에 [구글 계정으로 세이브 이전]. **게스트일 때만** 보이고 구글 로그인 계정·Electron·서버 미설정이면 숨는다(`main.ts` openFarm `onTransferToGoogle`).
- 흐름: 버튼 → 확인창(세이브 요약) [구글로 로그인] → 지금 세이브 저장 + '이전 중' 표시(`localStorage pbl.guest-transfer-pending` = 게스트 saveId, 30분 유효) → 구글 로그인(페이지를 떠남) → 돌아오면 로그인 화면이 버튼을 잠그고 바로 `onSignedIn` → 부팅 로딩이 걷힌 뒤(`bootLoadingHidden`) `src/ui/guestTransferFlow.ts runGuestTransfer`.
  - 먼저 `sync()` 로 계정을 맞추고, **서버 세이브(revision 포함)를 기준**으로 판단한다. 이 기기 계정 캐시에 서버에 못 올린 진행이 있으면 멈춘다.
  - 계정 세이브 없음: [옮기기/취소] → 옮김.
  - 계정 세이브 있음: [계정]/[게스트] 요약을 나란히 → [게스트 세이브로 덮어쓰기] → 한 번 더 확인 → 본 그 세이브를 클라우드 **슬롯 9(`BACKUP_SLOT`)에 백업**(못 남기면 덮어쓰지 않음) → `promote(…, expectedRevision)` 로 **본 그 revision 일 때만** 덮어씀. 그 사이 다른 기기가 저장했으면 '그 사이 바뀌었어요' → 바뀐 세이브로 다시 비교(최대 3번). 덮어쓴 계정 세이브 id 는 `pblResetSaveIds` 에 적는다. [계정 세이브 유지] → [계정으로 플레이 / 게스트로 돌아가기].
  - 게스트가 계정 세이브와 같은 세이브(내보낸 파일을 불러옴)이거나 계정의 초기화 기록에 있는 id 면 새 saveId 로 올린다.
  - 취소·실패·게스트 세이브 못 찾음: 아무것도 안 바꾸고 **이 기기만** 로그아웃 → 로그인 화면에 안내(`sessionStorage pbl.login-notice`). 구글 로그인을 안 하고 돌아오면 '이전을 멈췄어요'. `main.ts transferStarted` 로 이전·평소 입장이 같이 돌지 않게 막는다.
- 옮긴 게스트 세이브는 지우지 않고 `flags.movedToAccount`(시각)만 적는다. [게스트로 플레이] → '옮겨졌어요, 구글 로그인 추천' [게스트로 이어하기/닫기] → 한 번 더 확인하면 표시를 지우고 게스트로 이어 한다(구글 계정 세이브와 따로 진행).
- 게스트 저장소는 `GuestCareerStore`(guestTransfer.ts): 저장된 세이브가 '옮겨짐'인데 같은 세이브를 표시 없이 저장하려 하면(다른 탭에 게스트 게임이 켜져 있음) 쓰지 않고 '다른 탭에서 옮겼어요' [새로고침].
- 세이브 덮어쓰기 방지 (`cloudSave.ts`, 이전 기능 검토에서 나온 구멍. 평소 여러 기기 플레이에도 적용):
  - **올리기(push)**: 서버 세이브가 다른 saveId 인데 초기화한 세이브가 아니면 덮어쓰지 않고 `onReplaced` → main 이 '다른 기기에서 세이브가 바뀌었어요' [새로고침]. 서버가 비었는데 올리려는 게 초기화한 세이브여도 같다. 예전엔 최신 revision 을 받아 그대로 덮어써, 켜 둔 다른 기기가 방금 옮긴 세이브(또는 초기화)를 되돌렸다.
  - **동기화(sync)**: 로컬·서버가 서로 다른 saveId 이고 어느 쪽도 초기화한 세이브가 아니면 **서버를 따르고** 밀린 로컬은 계정 로컬 캐시 슬롯 9(`LOCAL_BACKUP_SLOT`)에 남긴다(예전엔 더 최근 것이 이김 — 옛 캐시·오프라인 새 시작이 서버를 덮어쓸 수 있었다).
  - **초기화 표시** `pbl.save-reset-pending`: '1' 대신 지운 saveId 목록(`{"ids":[…]}`). 그 세이브만 버린다(예전엔 브라우저 전체에 걸려, 초기화 뒤 게스트로만 하다 다른 계정·새로 시작한 계정에 로그인하면 그 계정 클라우드 세이브까지 지웠다). 이미 남아 있는 예전 값 '1' 은 옛 규칙 그대로.
  - `promote`: 클라우드에 먼저 올리고 성공해야 계정 로컬 캐시에 쓴다.
- `auth.ts signOut`: `scope: 'local'` — 로그인 화면 [로그아웃]도 이제 이 기기만 로그아웃(예전엔 같은 계정의 모든 기기).
- 새 파일 `src/app/guestTransfer.ts`(표시·요약·GuestCareerStore), `src/ui/guestTransferFlow.ts`(확인 흐름). `career.ts newId`·`loginScreen.ts isElectronApp` export, `bootLoading.ts bootLoadingHidden`.
- 실제 구글 로그인·Supabase 쓰기(슬롯 9 포함, RLS 는 본인 행 전체 허용)는 배포 뒤 실제 계정으로만 확인할 수 있다. 백업 칸은 하나라 덮어쓰기를 두 번 하면 앞 백업이 바뀐다. 되살리기 화면은 없다(관리자가 Supabase 에서).

## 최근 작업 (2026-10-29): 기술머신 목록 타입 분류

- 사용자: 기술머신 목록 위 [분류]를 누르면 18타입 중 하나를 골라 그 타입 기술만.
- `src/ui/consumablePanel.ts`·`.css` moveList: 목록 위 [분류 · 전체 ▼] → 6열 칸(전체 + 18타입, 타입색 테두리·배울 수 있는 수, 0개 타입은 흐리게 못 고름) → 고르면 그 타입만·칸 닫힘·버튼 '분류 · 불꽃'. [전체]로 되돌림. 대상 다시 고르면 분류 초기화.

## 최근 작업 (2026-10-29): 튜토리얼 투기장 새로고침 막힘 · 행동 직후 자동 저장

- 제보: 튜토리얼 투기장에서 새로고침하면 진행 불가. 원인: [예측 시작] 순간 '오늘 카지노 씀'(casinoDay)이 저장되는데 진행 표시는 '카지노' 체크포인트라, 새로고침하면 카지노에 다시 들어가라는 안내 → 카지노가 잠겨(흑백) 영영 막힘(튜토리얼 날은 날짜도 안 넘어감).
- 고침 1 `src/main.ts` `casinoOpenToday`: 스토리가 판돈을 내 주는 동안(`storyRules.arenaSponsor > 0`) 하루 1회 잠금을 안 본다(메뉴 칸·카지노 판·[예측 시작] 모두). `setRules` 때 `refreshMenuLocks`. → **이미 막힌 세이브도 업데이트 뒤 새로고침하면 그대로 풀린다**(세이브 손댈 것 없음).
- 고침 2 (원초적 방지, 사용자 결정 — 3번 '건너뛰기 탈출구'는 빼기로) `src/ui/story/storyRunner.ts` `autoCheckpoint`: 사건을 기다리는 waitFor 스텝이 그 사건으로 끝나면(투기장 결과·프리배틀·탐험 보냄·회복·사파리 끝 등) 진행을 `@auto:<스텝 id>` 체크포인트로 저장(vars 포함 — @arena-done 등 갈래 값도). 이어하기는 그 스텝 다음부터(restoreAt → 목장). 배틀 안 사건(battle-switch-ready·battle-switched·battle-done)·기다리지 않는 배틀 진행 중·미리보기는 저장 안 함. 사용자가 짓는 체크포인트 이름과 안 겹치게 '@auto:' 앞머리.

## 최근 작업 (2026-10-29): 이름 바꾸기 (포켓몬 별명)

- 사용자와 정함: 정보창 이름 옆 버튼(처음 ✏ → '별명짓기' → 최종 **[이름바꾸기]**) · 최대 8글자 · 비우거나 [원래 이름]이면 종 이름으로(진화하면 새 종 이름) · 언제든 무료.
- 규칙 `src/app/nickname.ts` (`NICKNAME_MAX` 8, `cleanNickname` 공백·제어 문자 정리, `setNickname` 종 이름과 같으면 별명 지움). 별명은 원래 있던 `OwnedPokemon.nickname` 이라 표시(배틀·박스·목록 등 26곳)는 그대로 따라온다. 개체 id 에 붙어 진화·합체에도 유지.
- 창 `src/ui/nicknameDialog.ts`·`.css` (확인 창 판 + 입력칸 n/8, [확인][원래 이름][취소], Enter·Esc, 한글 조합 중 Enter 무시). 버튼은 이름·성별·레벨 자리를 그대로 두고 그 오른쪽에 띄움(`.mi-title-main` 묶음 + 절대 위치, 사용자 지시). `MonInfoPanel` 옵션 `onRename` (`src/ui/monInfoPanel.ts`·`.css` `.mi-rename`) — 목장(`devHomeScreen` `onRenameMon`→main 저장)·박스(`boxScreen.rename`)·포켓몬 목록(`onRename`→main) 세 곳.

## 최근 작업 (2026-10-29): 사파리존 '챔피언의 들판'

- 사용자: 사파리존 마지막 칸에 챔피언이 되면 열리는 '챔피언의 들판' · 넘치면 스크롤 · 챔피언 승급 팝업에 해금 줄 · 야생의 들판과 같은 맵, 모든 타입, 전설·환상·울트라비스트·패러독스 5%(보통 3%). 결정: 해금 전엔 잠긴 칸('챔피언 트레이너부터') · 금색 테두리·배지 · 레벨은 다른 맵과 같음.
- `src/app/safari.ts` `CHAMPION_FIELD`(id map_champion, image map_01, rank 챔피언, specialRate 0.05): 자료 맵 목록(map info.json)에 없어 `loadSafariMaps` 가 덧붙인다. `isSafariUnlocked` 는 등급으로(flags 안 씀), `unlockSafari` 는 등급 맵을 돈으로 안 엶, `sortSafariMaps` 는 등급 맵을 맨 끝, 그림·미리보기는 `map.image ?? map.id`, `rollSafariMons` 의 전설 확률 기본값이 `map.specialRate ?? 3%`. 종족값 제한 없음(`SAFARI_MAP_RULES.map_champion` 은 안내 문구만).
- 로비 `src/ui/safariLobby.ts`·`.css`: `.is-champion` 금색 테두리 + 이름 옆 '챔피언' 배지, 잠기면 '챔피언 트레이너부터'(해금 버튼 없음). 목록은 원래 스크롤(11칸 1104px / 보이는 484px).
- 승급 팝업 `src/ui/promotionPopup.ts` 챔피언 줄에 "• 사파리존의 '챔피언의 들판'이 해금되었다!".

## 최근 작업 (2026-10-29): 박스에서 놓아주기 · 백마/흑마 이로치

- 사용자: 흑마·백마 이로치 스프라이트 추가 · 박스에서만 놓아주기('정말로 놓아주시겠습니까?') · 로스터 안전장치 · 남는 데이터가 문제 안 되게 · 엔딩에 안 나오게 · 스타팅은 '스타팅 포켓몬은 놓아줄 수 없습니다!'(진화해도).
- 이로치: 사용자 그림 `자료/sprite/백마버드렉스|흑마버드렉스/shiny/Walk-Anim.png` → `scripts/rider-sprites.cjs` 가 보통 그림과 같은 변환(줄 순서 · 백마 1.31배)으로 `자료/sprite/0898/000x/shiny/Walk-Anim.png` → copy-assets 가 이로치로 굽는다(roster shiny 0898/0001/0001 · 0898/0002/0001).
- 규칙 `src/app/release.ts`: `starterIdOf`(flags.starterId, 없으면 owned[0] — owned 순서는 아무 데서도 안 바꿈, 개체 id 는 진화·폼 체인지·합체에도 그대로) · `releaseBlock`(스타팅 → '스타팅 포켓몬은 놓아줄 수 없습니다!' · 합체한 포켓몬 · 리그 로스터/벤치 등록(`registeredIds`, 프리시즌 미리 등록 포함) · 탐험 · 입원 · 목장에 있는 포켓몬) · `releaseMon`(owned·박스 칸('')·목장·리그 등록·퇴원 대기·탐험 기록에서 그 id 를 지우고 지닌 도구는 가방으로). 합체 상대 막기(`fusion.ts`)도 `starterIdOf` 로.
  - 남겨 두는 것: flags 의 친선전·결승 스쿼드·시리즈 기록(읽는 쪽 `friendlySquad`·`finalSquad` 가 없는 id 를 건너뜀), 목장 포켓몬 위치 localStorage(개체 id 키 — 찌꺼기만). 엔딩 크레딧·리그 MVP 는 그때의 owned·목장에서 고른다 → 놓아준 포켓몬은 안 나옴.
- 화면 `src/ui/boxScreen.ts`·`.css`: 아래 줄 [리스트][검색] 옆 **[✕ 놓아주기]** — 포켓몬을 고르면 켜지고, 막힌 까닭은 알림 창(목장의 스타팅도 스타팅 문구). 확인 '○○를 정말로 놓아주시겠습니까? 놓아준 포켓몬은 다시 돌아오지 않습니다. (지니고 있던 ○○은 가방으로 돌아옵니다)' [놓아준다][그만둔다] → 저장 → '○○를 놓아주었습니다. 잘 지내!'. 확인 창이 떠 있으면 Esc 로 박스가 닫히지 않게.

## 최근 작업 (2026-10-29): 합체 — 유대의고삐(버드렉스) · 유전자쐐기(큐레무)

- 사용자: 흑마·백마 버드렉스 그림과 유대의고삐(·유전자쐐기) 아이템을 넣었으니 버그 없이 합체, 블랙·화이트큐레무도. 결정: 걸음 그림으로 모든 모션 · 도구는 써도 안 없어짐 · 분리 때 목장이 꽉 차면 박스로 · 리그 로스터·벤치에 등록하면 합체·분리 못 함 · 백마/흑마 키 맞추기는 후보 A(백마 1.31배).
- 규칙 `src/app/fusion.ts` (`FUSIONS`·`fuse`·`unfuse`): 상대(블리자포스·레이스포스·제크로무·레시라무)는 owned·목장·박스에서 빠져 합체한 포켓몬의 **`fusedWith`**(OwnedPokemon 통째, `src/shared/types.ts`)에 들어가고, 분리하면 레벨·기술·도구·별명·id 그대로 목장(자리 없으면 박스)으로. 합체한 쪽은 자리·레벨·개체값 그대로 모습만(0898-0001 백마 · 0898-0002 흑마 · 0646-0001 블랙 · 0646-0002 화이트).
  - 기술(원작): 버드렉스 합체 → 블리자드랜스/아스트랄비트 배움(4칸이면 잊을 기술 고름), 분리 → 잊음(없으면 염동력). 큐레무 얼어붙은세계↔프리즈볼트/콜드플레어 · 겁나는얼굴↔크로스썬더/크로스플레임(알 때만).
  - 특성: 합체 모습 특성(혼연일체·테라볼티지·터보블레이즈), 분리하면 원래 같은 칸. **혼연일체** `src/game/abilities.ts` = 긴장감 + 백의울음/흑의울음.
  - 막기: 탐험중·입원중 · 첫 파트너를 상대로 · **리그 로스터·벤치 등록**(`leagueEntry.registeredIds` — 프리시즌에 미리 등록한 것 포함, 합체하는 쪽·상대 모두, 분리도) · 이미 합체한 것.
- 가방 `src/ui/consumablePanel.ts`: 도구 [사용] → 버드렉스·큐레무(함께할 수 있는 수 표시) → 함께할 포켓몬(목장·박스, 막힌 까닭 표시) → (전용기 칸 없으면) 잊을 기술 → 결과 문구. 합체한 포켓몬을 고르면 [분리하기]. 상점 진화 탭에서 판다(5000G, 레어). `consumables.useConsumable` 이 합체 도구는 moveId 에 상대 id(분리는 `FUSION_SPLIT`), 막히면 까닭을 Error 로.
- 그림: 사용자 그림 `자료/sprite/백마버드렉스|흑마버드렉스/Walk-Anim.png`(40×72 칸) → `scripts/rider-sprites.cjs` 가 방향 줄을 게임 순서로(사용자 그림은 좌우 반대) + 백마 1.31배 → `자료/sprite/0898/0001|0002/Walk-Anim.png` → copy-assets '걸음 그림 한 장' 방식. 목록에 4줄 추가(`자료/포켓몬 목록.txt`), `FORM_SUFFIXES` 에 -ice/-shadow/-black/-white. 큐레무 폼은 PMD 그림 그대로. 아이콘 `form-item-icons.cjs`.
  - 남은 것: 백마·흑마 이로치 그림 없음(이로치여도 보통 색) · 흑마 초상화 없음(기본 버드렉스 얼굴).
  - 박스 아이콘 (같은 날): 사용자가 준 아이콘 2장이 `자료/ui/pokemon box ui/regular/calyrex-ice-rider·calyrex-shadow-rider.png` 와 픽셀까지 같아서(2배·여백만 다름) copy-assets `BOX_ICON_ALIAS` 로 이름만 이었다 → 이로치 아이콘까지 붙음. 박스 아이콘 1104/1104. copy-assets 뒤 items.json·durations.json·linkingcord.png 는 백업으로 되돌림(늘 하던 대로). copy-assets 가 같이 복사한 `public/assets/ui/furniture/items/133_small_dolls_mew.webp`(사용자 가구 원본에 새로 생긴 것)는 커밋하지 않음.

## 최근 작업 (2026-10-29): 스폰서 창 빈 화면 = 광고 차단기 (클래스 이름 바꿈)

- 사용자 계정(크롬)에서 스폰서 계약 탭 몸통이 계속 빔. 콘솔에서 뽑은 DOM: 카드 8장·글자는 다 있는데 `.sponsor-left`·`.sponsor-right` 가 **`display: none`**. 우리 CSS 에는 그런 규칙이 없음 → **광고 차단기**. EasyList 일반 숨김 규칙에 `##.sponsor-left` · `##.sponsor-right` · `##.sponsor-box` 등이 그대로 있다(광고 차단기 대부분이 씀). 일렉트론 probe·인앱 브라우저엔 차단기가 없어 재현이 안 됐던 것.
- 고침: 스폰서 창의 클래스 접두사 `sponsor-` → **`spn-`** (`src/ui/sponsorScreen.ts`·`.css`, `data-spn-detail`, data-action 값도 `spn-…`). probe·홍보 장면 스크립트의 선택자도 같이 바꿈. `data-sponsor`·그림 경로(`ui/sponsor/`)·HUD `home-hud-sponsor` 는 EasyList 에 안 걸려 그대로.
- 앞으로: 클래스·id 이름에 `sponsor`·`ad`·`banner`·`promo` 같은 광고 단어를 붙이지 말 것. 확인법은 `검증기록` 같은 날짜 절(EasyList 일반 규칙을 넣고 우리 클래스 1,908개를 전부 대 봄 → 걸리는 것 0).
- 바로 아래 절의 '빈 화면 방어'(안내 + 다시 시도)는 그대로 둔다(그리다 오류가 날 때용).

## 최근 작업 (2026-10-29): 세이브 초기화 점검 · 다른 기기 부활 막기 · 스폰서 창 빈 화면 방어

- 사용자: 세이브 초기화가 정말 모든 수치를 새로 하는지 검사 + 스폰서 목록이 안 뜨는 문제 해결책.
- **초기화 점검(게스트)**: 진행이 잔뜩 쌓인 세이브 → 설정 > 세이브 초기화 → 새 게임 세이브가 막 만든 새 세이브와 같음(`검증기록` 같은 날짜 절). 게임 진행 값은 전부 세이브(`career_saves` / 게스트 IndexedDB slot 0) 한 곳에만 있다.
- **Google 계정 구멍 고침** `src/app/cloudSave.ts`: 초기화(`SyncedCareerStore.delete`)가 지우는 세이브의 `saveId`(로컬·클라우드)를 **계정 user_metadata `pblResetSaveIds`**(최근 20개, `auth.updateUser`)에 적는다. `sync()` 는 계정 기록을 읽어(`auth.getUser`) 그 id 인 로컬 캐시는 지우고 안 올리며, 이미 되살아난 클라우드 행도 지운다. 새로 시작한 세이브·가져온 게스트 세이브는 id 가 달라 그대로. 기록을 못 읽거나 못 적어도 예전 동작(이 기기 표시 `pbl.save-reset-pending`)은 그대로. 새 표·RLS 변경 없음.
- **스폰서 창 빈 화면 방어** `src/ui/sponsorScreen.ts`·`.css`: 탭 내용을 그리다 오류가 나거나 아무것도 안 그려지면 빈 판 대신 '스폰서 목록을 불러오지 못했습니다' + [다시 시도](`.sponsor-fail`), 콘솔에 탭·스폰서 상태·오류. 창을 붙인 뒤 몸통이 비었거나 높이 0이면 한 번 다시 그리고 콘솔 경고. 원인은 아직 미확인 — 다시 생기면 콘솔의 `스폰서 창 …` 줄로 찾는다.

## 최근 작업 (2026-10-29): 엔딩을 놓친 챔피언은 목장에서 엔딩 다시 재생

- 제보: 브레이브 리그 1위 → 시상식 뒤 엔딩 크레딧·후일담이 안 나옴 (테스터 때부터 쓰던 계정, 엔딩은 처음).
- 실제 경로 재현(`probe/brave-ending-real`: 결승 3연승 → 결과 [확인] → 트로피 안내 → 시상식 닫기)은 두 세이브 상태 모두 정상(크레딧 시작). 그래서 그 계정에서는 **시상식 뒤 한 번뿐인 엔딩 재생이 실패**했다고 본다 — 가장 유력한 건 오늘 여러 번 배포하는 동안 켜 둔 탭이 처음 부르는 크레딧·스토리 파일을 못 받음(404, `runStory` 가 오류를 삼키고 목장으로). 엔딩 기록이 안 남아 다시 볼 길이 없었다.
- 고침 `src/main.ts` `maybeStartStory` 앞머리 `endingMissed`: **챔피언 + 브레이브 트로피 + 엔딩 크레딧 끝낸 기록 없음 + 진행 중 스토리 없음**이면 목장이 조용할 때 시상식 뒤와 똑같이(검은 막 → `playEndingStory(veil, null)`, 챔피언 팝업은 '엔딩 뒤' 스토리가 띄움) 엔딩을 재생. 실패가 되풀이되지 않게 접속마다 한 번만(`endingRetried`). 엔딩을 이미 본 세이브는 안 나옴.
  - 주의: 엔딩이 생기기 전에 챔피언이 된 옛 세이브(트로피 보충 `backfillTrophies` 로 브레이브 트로피 표시가 있는 세이브)도 다음 접속 때 엔딩을 한 번 보게 된다.

## 최근 작업 (2026-10-29): 시험(전투 튜토리얼)은 다시 들어오면 늘 처음부터

- 제보(사용자 계정): 시험 VS 화면 도중 새 배포를 받은 뒤, 새로고침·이어하기를 해도 VS 화면 없이 '출전할 포켓몬 3마리를 고른 뒤…' 안내만 뜨고 멈춤. 콘솔 오류 없음.
- 원인: 세이브의 `story.active` 가 `tutorial-exam`·체크포인트 '시험'·**끝낸 스텝에 시험 배틀(t1-010)** 인 상태. 이어하기가 끝낸 배틀을 건너뛰고(STATEFUL), 다음 스텝(가이드 → '교체 가능' 사건 대기)이 오지 않을 배틀을 영영 기다렸다. 시험 배틀은 기다리지 않는 배틀이라 이 상태가 생기면 빠져나올 길이 없었다.
- 고침 `src/main.ts` `enterGame`: 시험이 안 끝났는데 진행 중 스토리가 `tutorial-exam` 이면 진행 표시를 지우고 **시험을 처음부터**(`startExamStory`) — 원래 규칙('시험 도중 껐으면 처음부터', 2026-10-25)을 진행 표시가 남은 경우에도 적용. 대여는 세이브에 없으니 잃는 것 없음. 마을 등 다른 스토리는 그대로 체크포인트 이어하기.
- 같이 알게 된 것: 게임을 켠 채 새 배포가 나가면 옛 빌드의 지연 로딩 파일이 404 가 되어 그 뒤 화면이 멈출 수 있다.
  → **새 버전 알림** `src/app/updateNotice.ts`·`.css` (main.ts 시작 때 `watchForUpdates()`): 서버 `index.html` 의 메인 스크립트(`assets/index-<해시>.js`)가 지금 켜진 것과 다르면 위쪽 가운데에 사용자 지정 문구 '새 버전이 업데이트되었습니다. 배틀 중이거나 메뉴창이 열려있다면 끝내고 안전한 곳에서 새로고침 해주세요.'를 **2초** 띄우고 사라진다(자동 새로고침 없음, 클릭 통과, z-index 5000 — 스토리 암전 막 위).
  - 확인 시점: 3분마다 · 탭으로 돌아올 때 · `vite:preloadError`(파일 못 받음 — 이때는 같은 버전이어도 다시 띄움). 같은 새 버전엔 한 번만. 배포본에서만(개발 서버엔 메인 스크립트가 없어 꺼짐).

## 최근 작업 (2026-10-29): 시험 대여 포켓몬에 자기 타입 공격기

- 사용자: 첫 튜토리얼(시험)에서 빌려주는 브케인·리아코·치코리타도 자기 타입 공격기를 갖게.
- Lv.5 레벨업 기술이 노말뿐이었다(불꽃세례 Lv.10 · 물대포 Lv.6 · 잎날가르기 Lv.6). `src/main.ts` `storyBattle` 의 대여 생성에서, 자기 타입 공격기가 없으면 레벨업 표에서 가장 먼저 배우는 자기 타입 공격기를 넣는다(4칸이 차 있으면 변화기 자리). → 브케인 몸통박치기·째려보기·**불꽃세례**, 리아코 할퀴기·째려보기·**물대포**, 치코리타 몸통박치기·울음소리·**잎날가르기**. 이상해씨·파이리·꼬부기는 원래 있어서 그대로. 모든 스토리 대여 경기에 똑같이 적용(대여는 세이브에 안 들어감).
- 시험관 첫 포켓몬 변화기만(`leadStatusOnly`)은 사용자가 스토리에서 켰다(906ab9d1).

## 최근 작업 (2026-10-28 밤): 스토리 이벤트 배틀 VS 화면에서 껐다 '이어하기' 하면 검은 화면 (유저 제보)

- 제보: 스토리 이벤트 배틀 VS 화면에서 나갔다 들어온 뒤 이어하기를 하면 계속 검은 화면.
- 원인: 이어하기(`enterGame` → `runStory(..., { startVeiled: true })`)는 스토리 암전 막(`.story-veil`, z-index 1650 · 클릭도 받음)을 덮고 시작하고, **체크포인트를 되살릴 때만**(`restoreAt`) 막을 걷었다. 유리의 점검 같은 **이벤트 스토리는 체크포인트가 없어서** 이어하기가 처음부터 재생되는데 막을 걷는 곳이 없었다 → 대사창(1500)·VS 화면(1100)이 막 아래에 깔리고, 클릭은 막에 걸려 첫 대사가 영영 안 넘어감. `story.active` 가 그대로라 접속할 때마다 반복.
- 고침 `src/ui/story/storyRunner.ts`: **`NEEDS_SIGHT`**(say·system·choice·itemChoice·battle·promotion·guide) 스텝이 올 때 막이 덮여 있으면 먼저 걷는다(0.3초). 체크포인트 없는 이어하기는 이것이 첫 대사 직전에 걷는다(기록 안 남김). 그 밖의 경우엔 `host.log`(게임: console.warn · 생성기 미리보기: 기록 칸)로 알린다.
  - 지금 스토리들은 막을 덮은 채 이런 스텝을 쓰지 않는다(전 스토리 훑어봄: 암전 중엔 chain·setDate·scene·bgm·credits 만) → 기존 연출은 그대로.
- 이미 막힌 세이브는 따로 고칠 필요 없다: 새 배포를 받으면 다음 이어하기 때 그 스토리가 처음부터(목장 위 첫 대사 → VS 화면) 다시 나온다.

## 최근 작업 (2026-10-28 밤): 홍보 사이트 (public/promo)

- 사용자: 홍보용 사이트, 움직이는 WebP 를 많이, 게임 캡처 적극 활용, 소개는 맡김. → **`public/promo/`**(index.html · promo.css · promo.js · media/) — 빌드하면 `dist/promo/`, 배포 주소 `https://brave-league.github.io/promo/`. 게임은 `../`.
  - 구성: 첫 화면(로그인 화면의 움직이는 배경 + 로고 + '턴을 기다리지 마라. 실시간으로 싸우는 포켓몬 리그.' + 플레이·디스코드) → 숫자(1,025종 · 기술 793 · 메가 89 · 폼 67 · 등급 6) → 실시간 배틀 → 메가진화·폼 체인지 → 목장 → 리그(등급 사다리 Lv.20~100 + 시상식) → 스토리 → 친구 카드·스타팅 → 그리고 더 → 마지막 권유 → 고지(비상업적 팬 게임 · PMD SpriteCollab · 상표 고지).
  - 움직이는 WebP 7개 + 정지 2개(`media/`, 합 약 14MB, 첫 화면 배경 0.4MB 말고는 `loading="lazy"`). 사이 띠마다 **게임의 걸음 그림으로 걷는 포켓몬 행렬**(promo.js 가 `assets/sprite/<번호>/AnimData.xml`·`Walk-Anim.png` 를 읽어 오른쪽 보는 줄로 걷게 함). 스크롤하면 섹션이 떠오르고 숫자가 올라간다. 글꼴은 게임 것(Galmuri11/9 · Black Han Sans). `prefers-reduced-motion` 이면 움직임 끔. 모바일 375px 가로 넘침 없음.
- **캡처 도구 `scripts/promo-capture.cjs`**: vite 를 띄워 게임을 화면 밖 일렉트론으로 열고 `scripts/promo/<장면>.setup.js` 로 장면을 만든 뒤, 화면 밖 그리기의 **paint 이벤트**로 프레임을 받아(capturePage 는 한 장에 150ms+ 라 뚝뚝 끊겼다) 크로미움 캔버스로 WebP 를 굽고, **RIFF(VP8X·ANIM·ANMF)를 직접 엮어 움직이는 WebP** 로 만든다(외부 도구 없음).
  - `npx electron scripts/promo-capture.cjs <setup.js> <out.webp> [장수] [간격ms] [가로] [품질] [대기ms] [크롭]` · 로그인 화면이 필요한 장면은 `PBL_SHOW_LOGIN=1` · `PROMO_PREVIEW=1` 이면 가운데 장 PNG.
  - 장면: login(배경만, 판·로고 가림) · battle(리자몽·루카리오 vs 갸라도스·님피아) · mega(메가리자몽X `requestMega`) · legend(원시그란돈 vs 검왕 자시안) · ranch(브레이브 세이브 19마리, 스폰서 결정됨으로 — 아니면 '스폰서 기능이 업데이트' 창이 가림) · story(튜토리얼 마을 대사, 1.7초마다 넘김) · award(브레이브 시상식) · cards(`window.__promoStop='cards'` 를 앞에 붙인 story) · starting(새 게임 스타팅 화면).
- 마지막 권유의 [갤러리 소개글] 링크는 사용자 지정 글 https://gall.dcinside.com/mgallery/board/view/?id=rayquaza&no=244341&page=1 (처음엔 로그인 화면 운빨더전 아이콘과 같은 236366 을 잘못 걸었다 — 로그인 화면 아이콘은 그대로 236366).
- 함께 고침 **`public/sw.js`**: 화면 이동이면 무엇이든 응답을 게임 `index.html` 캐시 자리에 넣었다 → 홍보 페이지를 연 뒤 오프라인으로 게임을 켜면 홍보 페이지가 떴을 것. 게임 주소(`/`·`/index.html`)만 다루게.
- 검증: 브라우저 창에서 데스크톱·모바일(375) 확인(콘솔 오류 없음, 행렬 29마리 걷기, 섹션 나타남), `build` 에 `dist/promo` 포함.

## 최근 작업 (2026-10-28 밤): 폼 체인지 3단계 · 치고마 족자 · 원시회귀

- 사용자 '제안대로 구현':
  - **목장 도구 5개**(써도 안 없어짐, 상점 진화 탭 5,000G·레어, kind consumable): 그라시데아꽃(쉐이미 랜드↔스카이) · 운석(테오키스 노말·어택·디펜스·스피드) · 굴레의항아리(후파) · 비추는거울(랜드로스·러브로스 화신↔영물) · 꿀 `oricorionectar`(춤추새 이글이글·파칙파칙·훌라훌라 — 하늘하늘은 그림 없음). 로토무 카탈로그와 같은 틀 `consumables.ts FORM_TOOLS`·`formMovesFor`(전용기는 로토무만)·`consumablePanel` 모습 단계. 바꿀 때 **특성은 같은 칸**(기본·두 번째·숨겨진)의 것, 그 칸이 없으면 그 모습의 첫 특성(랜드로스 영물 = 위협, 러브로스 영물 = 노가드코트). 쉐이미 '밤이면 랜드폼'은 넣지 않음(제안대로 단순하게).
  - **치고마 족자**: `evolution.ts ITEM_EVOLUTIONS` scrollofdarkness → 우라오스, scrollofwaters → 우라오스(연격의 태세, 로스터 0892-0001). 전엔 치고마가 진화할 길이 없었다. 상점 진화 탭.
  - **원시회귀**: 주홍구슬(그란돈)·쪽빛구슬(가이오가)을 지니면 2단계처럼 배틀 내내 원시 모습(forms.json). 특성 **끝의대지·시작의바다** 구현 — `CLIMATE.strong`(climate.ts): 그 특성만 부를 수 있고 다른 날씨로 못 덮으며(`setWeather`), 그 포켓몬이 필드에 없으면 바로 끝나고(`stepClimate`), 쾌청이면 물·비면 불꽃 공격기가 통하지 않는다(`hit.ts strongWeatherBlocks`). 날씨 표시는 '영구'.
- 로스터 추가 10모습(`자료/포켓몬 목록.txt` 줄 + `FORM_SUFFIXES`): 0386-0001~3 · 0492-0001 · 0645-0001 · 0720-0001 · 0741-0001/2 · 0892-0001 · 0905-0001.
- 도구 9개(위 5 + 족자 2 + 구슬 2)를 items.json(자료·public)·가격·등급에. 아이콘 14개 모두 사용자가 `자료/item/폼체인지` 에 넣은 그림으로(`scripts/form-item-icons.cjs`, 그라시데아꽃 파일 이름은 `그라데시아꽃.webp`). 검증 `form-item-icons`(14개 모두 40px 로 읽힘, 캡처).
- 검증: `form-change-3` 21 · 회귀 `form-change` 25 · `rotom-catalog` 14 · `build`.

## 최근 작업 (2026-10-28 밤): 폼 체인지 1·2단계 · 로토무 카탈로그

- 사용자 결정: 1단계(특성으로 배틀 중) + 2단계(지닌 도구로 배틀 내내) 구현, 테라파고스는 테라스탈이 없어 제외, **그림이 없는 폼은 빼기**(지우개굴닌자·가라르 달마모드 — 모르페코 배고픈 모양도 Attack 모션이 없어 같이 뺐다), 게노세크트 카세트는 플레이트와 같게(5,000G·레어·상점 배틀 탭), **실버디는 메모리 대신 플레이트**, 지가르데 스웜체인지는 두 번째 특성으로, **로토무 카탈로그**: 상점(진화 탭) 5,000G·레어·써도 안 없어짐, 5가전 + 보통 로토무, 원작처럼 전용기 교체.
- 자료: `scripts/copy-assets.mjs`
  - `BATTLE_FORMS` 표 → `public/assets/data/forms.json` ({ 원래 key: [{ id, items, form }] }, 65모습·20종). 메가처럼 `collectSprites` 로 그림·이로치·초상화를 복사. 종족값 줄이 없는 모습(아르세우스·실버디·게노세크트·체리꼬)은 원래 종족값.
  - 로토무 5모습은 **로스터 항목**(세이브에 남는 모습): `자료/포켓몬 목록.txt` 에 `Rotom-heat/-wash/-frost/-fan/-mow` 줄 + `FORM_SUFFIXES`(폴더 0479/0001 히트 ~ 0005 커트). key `0479-0001`… (야생·스타터 후보는 key===no 만이라 안 나온다).
  - 지가르데: 데이터의 특별 칸(S) 스웜체인지를 두 번째 특성으로(`SPECIAL_ABILITY_DATA_IDS`). 개굴닌자 유대변화(S)는 넣지 않음.
  - 도구 5개(`dousedrive`·`shockdrive`·`burndrive`·`chilldrive`·`rotomcatalog`)를 `자료/data/items.json`·`public/assets/data/items.json`·가격/등급(scripts + public)에. 아이콘은 `scripts/form-item-icons.cjs`(자료/item/폼체인지 → 40px PNG, item_images 와 public 에).
  - **주의**: copy-assets 를 다시 돌리면 `public/assets/data/items.json`(자료 판을 통째로 넣어 둔 것, name·desc 등 필드 포함)·`durations.json`(손으로 고친 것)·`item/linkingcord.png` 가 덮인다 — 이번엔 돌린 뒤 git 판으로 되돌렸다. 가구 원본 폴더가 `자료/가구` 로 옮겨져 스크립트가 멈추던 것도 고쳤다(두 자리 다 찾음).
- 게임: `src/game/forms.ts`(자료 · `heldItemForm` · `abilityForms`(메테노 코어 색은 개체값·성격으로 개체마다 고정) · `STICKY_FORMS` · `itemMoveType`)
  - 2단계: `main.ts withHeldItemForm` — 팀을 만들 때 그 모습의 항목·종족값으로 내보낸다. 지금 특성을 그 모습이 못 가지면 첫 특성(오리진 기라티나 → 부유, 가면 오거폰). 심판의뭉치·멀티어택(플레이트)·테크노버스터(카세트)·덩굴방망이(가면) 타입은 `hit.ts` 에서 `itemMoveType`.
  - 1단계: `Pokemon.setForm(id|null)` (메가진화처럼 모습·타입·종족값 교체, 특성·랭크·기술은 그대로, 최대 HP 가 늘면 HP 도 늘음) + `Battle.setForm`(머리 위 알림). 특성: 배틀스위치(공격기 블레이드 · 킹실드 실드) · 달마모드(HP ½) · 어군(Lv20↑ & HP ¼ 초과) · 리밋실드(HP ½, 유성일 때 상태이상 면역) · 스웜체인지(HP ½, 퍼펙트폼) · 마이티체인지(교체해 나갔다 오면) · 메로엣타 옛노래(`game.ts` 기술 사용 때) · 탈(들킨 모습) · 아이스페이스(나이스페이스, 눈이면 되돌림) · 캐스퐁 날씨 모습 · 체리꼬 포지폼. 교체해 나가면 원래대로(마이티·퍼펙트·들킨·나이스는 유지, `game.ts place`).
  - 특성 설명(`abilityText.ts`)·구현 안 함 이유 갱신(배고픔스위치 = 그림에 공격 모션 없음, 테라체인지 = 테라스탈 없음).
  - 로토무 카탈로그: `consumables.ts ROTOM_FORMS·rotomMovesFor`(다른 가전 전용기 자리에 새 전용기 / 없으면 빈 칸 / 4칸이면 잊을 기술 선택 / 보통으로 돌아가면 전용기 잊음, 기술이 0개면 전기쇼크) · `consumablePanel` '모습' 단계 · 상점 진화 탭.
- 검증: `form-change` 25 · `rotom-catalog` 14, 회귀 `explosion` 10 · `mega-ampharos` 9 · `mega-friendship` 7, `build`.

## 최근 작업 (2026-10-28 밤): 리그 트로피는 리그마다 한 번만

- 사용자: 트로피는 한 번 받으면 다시 안 받게. 전엔 `awardTrophy` 가 이길 때마다 +1(챔피언이 브레이브를 또 이기면 트로피가 쌓였다).
  - `decor.ts hasTrophy(career, league)`: 받은 표시 플래그 `trophyGot:<league>` 가 있거나(팔거나 치워도 남음), 표시 전 세이브는 보관함·목장에 그 트로피가 있으면 '받음'. `awardTrophy` 는 받은 리그면 그대로 돌려주고, 처음이면 1개 + 표시.
  - `main.ts` 리그 결승: 이미 받은 리그면 트로피도 '○○ 리그 트로피를 받았습니다!' 안내도 없다. 병뚜껑 보상·시상식은 그대로 매번.
  - `backfillTrophies`(트로피 기능 전에 올라온 세이브 보충)도 등급으로 이긴 리그에 받은 표시를 남긴다.
- 검증: `trophy-once` 7(처음 1개 · 또 이겨도 1개 · 목장에 놓아 둬도 · 팔아 없어져도 · 표시 전 세이브 · 다른 리그는 따로 · 보충도 표시).
- 참고(사용자 질문 답): 챔피언 리그는 없다. 챔피언이 된 뒤에도 브레이브 리그를 계속 치르고, 다시 1위를 해도 승급 팝업·엔딩(once)은 다시 나오지 않는다(등급이 그대로라 팝업을 만들지 않음, `ending-credits` 는 한 번만).

## 최근 작업 (2026-10-28 밤): 로그인 화면 접속자 수 · 게스트 세이브 내보내기/불러오기

- **지금 접속자 수** ([전체화면] 왼쪽, 초록 원 + 'N명 접속 중'): `src/app/presence.ts` — Supabase Realtime **Presence** 채널 `pbl-online`(DB 표 없음). 탭마다 무작위 키로 `track`, `sync` 때 표 수 = 접속자 수(같은 사람이 탭 둘이면 2). `main.ts` 시작할 때 `startPresence()`(로그인 화면을 건너뛰는 접속도 셈), 로그인 화면은 `watchOnlineCount` 로 표시만, 닫을 때 듣기만 멈춘다(게임 안에서도 접속으로 남음). Supabase 설정이 없거나 연결이 끊기면 표시를 숨긴다. 오른쪽 위는 `.login-topbar`(접속자 수 · 전체화면 한 줄, 전체화면 단추가 없는 기기도 오른쪽 끝).
- **게스트 세이브 내보내기 · 불러오기** (로그인 판 [게스트로 플레이] 아래 글자 버튼 두 개): `save.ts` 에 있던 `export`·`downloadSaveFile`·`readSaveFile`·`import` 를 처음으로 화면에 연결.
  - 내보내기: 게스트 세이브(슬롯 0)를 `브레이브리그-게스트-<이름>-<날짜>.json`(kind `pbl-save`, formatVersion 1)으로. 없으면 '내보낼 게스트 세이브가 없습니다.'
  - 불러오기: 파일 고르기 → 형식·내용 검사(아니면 'POKEMON BRAVE LEAGUE 세이브 파일이 아닙니다.'·'JSON을 읽지 못했습니다.' 등) → 확인창(지금 세이브 · 불러올 파일 각각 이름·등급·포켓몬 수·저장 시각, '지금 세이브는 사라집니다') → 슬롯 0 을 바꾸고 '[게스트로 플레이]를 누르면 이어서 합니다.'
  - `LocalCareerStore.import` 가 쓰기 완료(트랜잭션 complete)를 기다린 뒤 돌려주게 보강(불러오자마자 플레이를 눌러도 새 세이브를 읽게).
- 검증: `login-online` 5(실서버: 1명 → 다른 접속 붙이면 2명 → 떼면 1명 · 전체화면 바로 왼쪽 같은 높이 · 초록 원), `login-guest-save` 9(세이브 없을 때 내보내기 오류 · 파일 내용·이름 · 확인창 두 세이브 설명 · 취소면 그대로 · 불러오기로 바뀜 · 엉뚱한 JSON·깨진 JSON 막힘 · 게스트로 플레이하면 불러온 세이브).
  - 참고: probe 도 실서버 접속 채널에 잠깐 들어가므로 그동안 배포본의 접속자 수에 1~2명이 더 보일 수 있다.

## 최근 작업 (2026-10-28 밤): 로그인 바로가기 아이콘 · 좌하단 고지 문구

- 로그인 화면 오른쪽 아래 **바로가기 아이콘 2개**(`loginScreen.ts` `.login-shortcuts`/`.login-shortcut`, 새 탭 `noopener`):
  - 디스코드 왕관(`자료/ui/discord_crown.webp`) → https://discord.gg/vKxQPScEBj
  - 운빨더전 로고(`자료/ui/luckytitle.png`) → https://gall.dcinside.com/mgallery/board/view/?id=rayquaza&no=236366
  - 그림은 `scripts/login-link-icons.cjs`(Electron 캔버스, 투명 여백 잘라 높이 160/168px)로 줄여 `public/assets/ui/links/` 에(9KB·19KB). 개발 서버에선 DEV 버튼을 피해 왼쪽으로(`.has-dev`). 처음 붙인 클래스 `login-link` 는 로그인 판의 글자 링크 단추가 이미 쓰던 이름이라 바꿨다.
- **좌하단 고지 문구**: **로그인 화면에만**(사용자: 게임 전체가 아님) `loginScreen.ts` `.login-fan-notice` "비상업적 팬 게임 · 스프라이트: PMD SpriteCollab (CC BY-NC 4.0)" — 하얀 11px, 그림자, 누름 통과. 처음엔 `index.html` 에 넣어 모든 화면에 떴던 것을 되돌렸다.
- 검증: `login-links` 11(주소·새 탭·그림·오른쪽 아래·DEV/로그인 판과 안 겹침·가운데 누르면 그 링크·문구 글·왼쪽 아래·하얀 작은 글씨·누름 통과) · 목장에선 문구·아이콘 없음.

## 최근 작업 (2026-10-28 밤): 프리배틀 마스터·브레이브·챔피언 배틀

- 사용자 지시: 마스터 배틀 40~45/45~50/50~55 · 브레이브 배틀 55~60/60~65/65~70 · 챔피언 배틀 70~75/…/95~100(6단계), 그 등급 트레이너가 되어야 해금, 승급 팝업에도.
  - `src/app/freeBattle.ts`: `FREE_BATTLE_GROUPS`(묶음 id·이름·여는 등급 — 해금·로비·팝업이 모두 여기서 읽음) · `stagesOf` 로 12단계 추가(설명은 기존과 같은 'LV.x~y 야생과 대결합니다.') · `freeBattleUnlockedBy(rank)` = 승급 팝업의 '프리배틀에서 ○○배틀이 해금됐다!'. 티어 id `master-1`·`brave-1`·`champion-1…6`.
  - `battleUpgrades.ts battleGroupUnlocked`: 등급 순서로 일반화. `main.ts` 로비 해금 목록·승급 팝업 3곳(결승 승급·스토리 승급 팝업·엔딩 뒤 챔피언)·`storyPreview` 가 같은 함수를 씀. **챔피언 팝업에도 해금 줄**을 넣었다(전엔 챔피언 팝업은 해금 줄을 안 그렸다).
  - 로비: 잠긴 묶음 제목에 여는 등급('브레이브 배틀 · 잠김 (브레이브 트레이너부터)'). 묶음이 늘어난 만큼 난이도 화면 몸통이 **스크롤**(`.sky-scene-body:has(> .sky-tier-groups)`, [뒤로] 줄은 고정) — 전엔 몸통에 overflow 가 없어 넘치면 잘렸다.
  - 스토리 생성기 가이드 선택자 목록도 21단계 모두.
- 설정 팝업의 '음원이 없으면 조용히 넘어갑니다. 개발자 설정에서 올릴 수 있습니다.' 문구 삭제(사용자).
- 검증: `free-tiers-rank` 9(등급별 해금 · 팝업 문구 · 12단계 범위 · 단계마다 야생 3마리×15번 레벨 범위 안 · 마스터 세이브 로비 21단계 중 브레이브·챔피언 9개 잠김·제목 · 챔피언 모두 열림 · 끝까지 스크롤하면 챔피언 6단계가 맨 위 요소). 참고: 배틀 메뉴는 이제 배틀 팝업(`.battle-hub-overlay [data-action="free"]`)을 거친다 — 옛 `free-tiers` probe 는 이걸 몰라 못 연다.

## 최근 작업 (2026-10-28 밤): 엔딩 뒤 스토리 다시 점검 · 선택지 카드 트레이너 그림

- 사용자가 생성기에서 `ending-after` 를 마저 채움(48스텝: 승급 팝업 → 대사 → '누구와 배틀할까?' → 고른 친구 엔딩샷·대사 → 6대6 배틀(테마곡, 노을 언덕) → '배틀끝' → 마을 대사(엔딩 곡) → 금색병뚜껑 6 · 10만 G → 끝)과 다른 스토리 배틀 배경음을 캐릭터 테마곡으로 바꿈, TEMA 세 곡은 같은 길이로 다시 넣음(음량 조절로 보임). 그대로 커밋.
- 점검에서 남아 있던 두 곳을 **고침**(사용자 '고쳐졌는지 다시 점검'):
  - 분기 변수 `choice` → **`friend`**(선택지가 적는 변수). 전에는 늘 '그 밖'으로 흘러 누구를 골라도 오로라전.
  - '유리전' 표지 바로 뒤에 있던 '배틀끝' 이동을 표지 **앞**(카일 배틀 뒤)으로. 전에는 유리를 고르면 배틀 없이 끝으로.
- **생성기 검사에 경고 2개 추가** (`storyCheck.ts`, 같은 실수를 사용자가 바로 보게):
  - 분기가 읽는 변수를 이 스토리에서 정하는 스텝(선택지·아이템 선택지·변수 넣기·게임 상태 확인·배틀)이 없으면 경고 + 이 스토리에서 정하는 변수 목록. '@' 변수는 게임이 넣으니 제외.
  - 무조건 넘어가는 스텝(표지로 이동·끝·다른 스토리로 이어서·'그 밖'이 있는 분기) 바로 뒤가 표지/체크포인트가 아니면 '실행되지 않습니다' 경고(덩어리마다 첫 스텝에 한 번).
  - 지금 `stories.json` 전체에서 이 두 경고는 고치기 전 ending-after 의 두 곳만 잡았다(다른 스토리 오탐 없음).
- **선택지 카드 트레이너 그림이 안 보이던 진짜 원인**(10-26 '튜토리얼2 친구 선택 카드 그림' 제보의 재현 실패 건): 카드가 `<button>` 이라 크롬 기본값 `align-items: flex-start` → 세로 flex 의 그림칸(`.story-choice-art`, 내용이 절대 위치 그림뿐)이 **폭 0** 으로 줄어 그림이 통째로 잘렸다. 그때 검사는 그림 상자 크기(258×388)만 봐서 통과했다. → `.story-choice-card { align-items: stretch }`. 튜토리얼2 친구 선택·엔딩 뒤 선택 모두 고쳐짐. `tutorial2-flow` 의 그림 검사에 그림칸 폭도 넣었다 — 단 이 probe 는 새 세이브의 '어떤 스타팅으로 시작할까?' 화면을 몰라 처음에서 멈추므로(이번과 무관) 손봐야 다시 쓸 수 있다.
  - 남은 모양 문제(고치지 않음): 카드 아래 포켓몬 도트는 PMD 프레임 아래 여백 때문에 발판보다 위에 떠 보이고, 갸라도스처럼 큰 도트는 트레이너 그림 가슴께를 가린다.
- 검증: `ending-after-branch` 7(오로라·카일·유리 각각 그 친구와만 배틀 · 보상 2 · 끝 · 새 경고 없음 · 일부러 틀린 사본은 두 경고 · 카드 그림 보임). `검증기록/README.md`.

## 최근 작업 (2026-10-28 저녁): 캐릭터 배틀 테마곡 (bgm/TEMA)

- 사용자가 `public/assets/audio/bgm/TEMA/` 에 **오로라테마·유리테마·카일테마.mp3** 를 넣음 → 스토리 생성기의 모든 배경음 선택칸(배경음 스텝·대사 '배경음 바꾸기'·배틀 '배틀 배경음'·엔딩 크레딧 등)에 **'캐릭터 테마곡 · 오로라테마'** 처럼 곡마다 한 줄. 값은 `TEMA/<파일 이름>`(예 `TEMA/카일테마.mp3`) — 칸 안 랜덤이 아니라 **그 곡**을 튼다.
  - `sound.ts`: 칸 `TEMA`('캐릭터 테마곡', `perFile: true`) · `splitSoundId`(id → 칸/파일) · `pickFile`·`filesFor`·소리 크기가 `칸/파일` id 를 안다(크기는 TEMA 칸 크기) · `knownFiles`(받아 둔 목록, 선택칸용). 게임 쪽 스토리 배경음·배틀 배경음(`request.bgm`)도 같은 `playBgm` 이라 그대로 된다.
  - 생성기: 열 때(·다시 읽기) 소리 목록을 새로 받아 테마곡 목록을 채운다(`bgmOptions`·검사용 `bgmIds`). 없는 곡을 고르면 검사에서 '없는 배경음'.
  - **폴더에 넣기만 하면 된다**: 개발 서버가 `manifest.json` 을 줄 때마다 `bgm/TEMA` 폴더 파일과 목록을 맞춘다(넣은 곡은 올리고 지운 곡은 뺌, `vite.config.ts` `FOLDER_SYNCED`). 개발자 설정 → 배경음 의 '캐릭터 테마곡' 칸에서 올려도 된다(업로드 API 가 대문자 칸 이름을 받도록 고침). 빌드본은 커밋된 `manifest.json` 을 쓰니 곡을 넣은 뒤 개발 서버에서 게임·생성기를 한 번 열고 커밋한다.
- 같이 커밋: 사용자가 생성기에서 채운 `ending-after`(8 → 28스텝: 승급 팝업 뒤 오로라·유리·카일 대사 → '누구와 배틀할까?' 선택 → 배틀). 작업 중이라 고치지 않았다 — 확인된 점: 선택지는 변수 `friend` 에 적는데 갈림길은 `choice` 를 읽어 **항상 갈림길을 지나쳐 오로라 → 카일 → 유리 배틀을 차례로 다 한다**, 표지 '오로라전' 이 오로라 배틀 뒤에 있고 배틀마다 끝으로 가는 이동이 없다, 상대 팀은 아직 잉어킹 Lv.5.
  - 그래서 `ending-after` probe(게임 흐름)는 팝업 뒤 첫 대사에서 멈춰 `bothDone`·`backHome`·`homeBgm` 3개가 실패한다(내용 때문 — 흐름은 그대로). `ending-preview-veil` 은 ending-after 의 앞(마을·팝업)과 끝만 남긴 사본으로 이어 보도록 고쳤다.

## 최근 작업 (2026-10-28): 엔딩 크레딧 · 엔딩 뒤 스토리 (브레이브 리그 우승)

- **흐름**: 브레이브 리그 결승 1위 → 결과 창 → 시상식을 닫는 순간 검은 막(목장이 비치지 않게) → 사건 **`brave-champion`** 스토리 **`ending-credits`**(once) → 크레딧 → 검은 화면 그대로 `chain` → **`ending-after`**(manual, once): 마을 맵 + 마을 배경음 → 밝아짐 → **챔피언 승급 팝업**(스토리 '승급 팝업' 스텝, promote 끔 — 승급은 결승 처리에서 이미 됨) → *(여기에 사용자가 엔딩 뒤 이야기를 채운다)* → 암전 → 목장 + 목장 배경음.
  - `main.ts` `playEndingStory`: 스토리가 없거나(꺼 둠·이미 봄) 스토리가 챔피언 팝업을 못 띄우고 끝나면 평소처럼 목장에서 승급 팝업(`storyPromotionShown` 으로 판단 — 팝업이 두 번 뜨지 않는다). `ending-after` 를 지워도 chain 이 그냥 끝나고 팝업은 목장에서 뜬다.
  - DEV 훅 `window.__pbl.playEnding()` = 시상식을 닫은 직후와 같은 경로.
- **새 스텝 '엔딩 크레딧'** (`credits`, 생성기 '연출'; `src/ui/story/storyCredits.ts`·`.css`):
  - 액자(사용자 선택: **폴라로이드**, 좌우 번갈아·번갈아 기울기, 크기 = 게임 화면 1280×720 의 0.39배 ≈ 499×281)에 **스토리 장면 그대로**(배경 맵/그림 + 대사창 인물 + 대사창, `.tutorial-dialog-*` 를 1280×720 으로 그려 줄임)를 담아 세피아로. 대사를 비우면 그림만(엔딩샷). 한 장씩 아래에서 올라와(1.6초) 머물고(기본 3.5초) 흐려지며 위로, 0.5초 틈 뒤 다음 장.
  - 기본 액자 **19장**(약 107초, 사용자 지시로 늘림): 시험관(기본 맵 · "71점…") → 오로라·유리·카일(마을) → 목장 이야기 12장(계절 목장 지도 `ui/home/spring|summer|autumn|winter.png` 로 봄 → 여름 → 가을 → 겨울 → 다시 봄: 카지노·카일 낙방·알·체육관 꿈·황금 잉어킹·카일 흑화·갸라도스·유리 인정·카일 화해·유리 '챔피언이 되어 줘'·오로라 '기다릴게, 미래의 챔피언!', 대사는 실제 스토리에서) → 엔딩샷 오로라·유리·카일. 생성기에서 장면 추가·순서·배경·인물·표정·대사를 고친다('넣어 둔 그림'에 목장 지도 4장 추가). 액자 모양(금색·나무·폴라로이드)도 고를 수 있다. 그림은 장마다 최대 1.5초 기다렸다 올린다(목장 지도가 장당 6MB라 빈 액자 방지).
  - 그동안 화면 아래로 포켓몬이 **잡은 순서(acquiredAt)** 대로 왼쪽 밖에서 걸어 나와 오른쪽으로 사라진다(원래 색, Walk 시트의 오른쪽 줄, 간격 190px). 기본 '박스까지 전부'(목장만·없음 선택 가능). **속도는 행렬이 액자가 나오는 동안 내내 걷도록 맞춘다**(사용자 지시 '장면이 늘어난 만큼 더 느리게': 22~64px/초, 6마리면 약 23px/초 · 8초 간격, 걷는 모션도 최대 2.5배 천천히). 64px/초로도 다 못 지나가면 액자가 그만큼 오래 머물고, 배경음 길이(약 4분 12초)를 넘으면 간격을 좁히고 그래도 넘으면(수백 마리) 더 빨리 걷는다(`creditsTimeline`).
  - 그 뒤 검은 화면에 글자 장면 한 장씩(각 1.5초 + 앞뒤 0.35초 흐림): 제작 무너33 / 테스터 Reska·본게·이민경·망치 / Special Thanks 무근깨·행복개·왕재덕. 생성기에서 빈 줄로 장면 구분, 첫 줄 = 제목.
  - 맨 끝 **큰 글자 'THE END'**(120px, 가운데, 1.2초 나타남 · 3.5초 · 1.2초 사라짐). 생성기 '맨 끝 큰 글자'(비우면 없음)·'큰 글자 시간'. 칸이 없는 예전 스텝도 THE END.
  - 오른쪽 위 **[건너뛰기 ▶▶]**(가드가 막지 않음 `.story-credits`). 끝나면(건너뛰기 포함) 배경음을 2.5초 동안 줄여 끈다(`sound.fadeOutBgm`).
- **배경음**: 카테고리 `ending`('엔딩 크레딧') = `자료/sound/bgm/THE END.mp3` → `public/assets/audio/bgm/ending/`, manifest 등록.
- 생성기 검사: 크레딧 스텝(없는 맵·캐릭터·빈 그림 경로·없는 배경음) 확인. 사건 이름 칸 도움말에 `brave-champion`.
- 검증: `ending-credits` 22 · `ending-flow` 22 · `ending-after` 27 · `ending-theend` 2 · `ending-frames`(액자 후보 3개) 4 통과, `typecheck`·`build`. 산출물·실행 명령은 `검증기록/README.md`.
- 참고: 스토리 생성기 창을 열어 둔 채였다면 다시 불러온 뒤 저장한다(이번에 `stories.json` 에 두 스토리를 직접 넣었다 — 예전 화면으로 저장하면 사라진다).
- **미리보기에서 엔딩 배경음이 안 나던 문제** (사용자 제보, 같은 날): 소리 목록(`audio/manifest.json`)을 창을 연 때 한 번만 받아 두어서, 그 뒤에 넣은 `bgm:ending` 을 몰랐다(새 창에서는 정상). → `sound.pickFile` 이 목록에 없는 칸이면 **칸마다 한 번만** 목록을 다시 받아 본다(정말 빈 효과음 칸이 배틀 중 계속 받아 오지 않게). 생성기 크레딧 폼의 배경음 칸을 맨 아래에서 **맨 위 '엔딩 배경음'**(▶ 들어 보기)으로 옮김. 미리보기에서 곡이 없는 배경음이면 막대·기록에 `⚠ 배경음 'id' 에 넣은 곡이 없습니다` 로 알린다.
- **엔딩 크레딧 미리보기 뒤 다른 미리보기가 전부 검은 화면** (사용자 제보, 같은 날): `ending-credits` 는 검은 화면으로 `chain ending-after` 를 하고 러너는 그 검은 막(`.story-veil`, z 1650)을 떼어 넘기는데(`handoffVeil`), 게임(`main.ts runStory`)만 받아 걷고 **미리보기는 chain 을 몰라 막이 body 에 영영 남았다**(생성기 창 z 1700 은 막 위라 멀쩡해 보임). → `StoryPreview` 가 게임처럼 chain 을 따라 **이어서 재생**(생성기에서 고치는 중인 목록 `stories` 에서 찾음, 막은 이어지는 스토리가 받아 걷음, 최대 8번, 없으면 ⚠ 후 막을 걷고 끝) · 끝날 때 남은 막은 반드시 걷는다. 미리보기 막대 제목도 이어지는 스토리로 바뀐다.
  - 함께 고침: 크레딧 도중 [■ 멈추기]를 누르면 크레딧 화면(z 1700)이 몇 분 동안 남던 것 → `StoryRunner.stop()` 이 `AbortController` 로 `playCredits(view, signal)` 를 건너뛰기처럼 바로 걷고, 멈춘 뒤에는 배경음을 줄여 끄지 않는다(다음 미리보기 곡을 건드리지 않게).

## 최근 작업 (2026-10-27): 스폰서 강제 팝업의 로고가 안 뜨던 문제

- **증상**: 기존 세이브가 정규 시즌이면 `ensureSponsorBundle` 이 `lateAllowed` 로 한 번 계약할 수 있게 하고 강제 팝업을 띄우는데, 팝업의 스폰서 버튼(로고)이 빈 채로 보였다.
- **원인**: 로고 원본이 1254×1254(장당 289~398KB, 8장 합 2.7MB)인데 화면에는 58px 로만 쓴다. 팝업이 열린 뒤에야 8장을 받기 시작해, 게임의 다른 큰 그림(맵·스프라이트)에 밀려 로고가 늦게 떴다. 세이브/스폰서 상태 로직 문제가 아니었다(실제 배포본 Chrome 155 + 기존 정규시즌 세이브로 재현: 팝업 직후 `img.complete=false`, 10초 뒤 전부 표시).
- **수정**: `npm run sponsor-logos`(`scripts/sponsor-logos.cjs`, Electron 캔버스)로 로고를 256px(장당 10~13KB, 합 94KB)·HUD 아이콘을 128px(4.5KB)로 굽는다. `src/main.ts` 는 목장을 열 때·스폰서 창을 열 때 로고를 미리 받고(`sponsorLogoUrls`), `public/sw.js` 가 로고를 미리 캐시한다. `scripts/copy-assets.mjs` 는 원본을 다시 덮어쓰지 않는다(로고를 바꾸면 위 스크립트를 다시 실행).
- 검증: 기존(스폰서 이전) 정규시즌 세이브 probe 로 강제 팝업이 열리는 **순간** 8장 모두 `complete=true`·자연 크기 256px·표시 폭 58px, 재열기/업그레이드 탭도 정상. `typecheck`·`build` 통과. 산출물 `검증기록/probe/sponsor-images.*`, `sponsor-contract-popup.*`.

## 최근 작업 (2026-10-26 밤): 기술 설명 툴팁 · 목장에서 쉬는 포켓몬

- **기술 툴팁** (`src/ui/moveTooltip.ts`·`.css`, `attachMoveTooltip(row, moveId)`): 포켓몬 정보창(`monInfoPanel` 의 기술 칸 — 목장·박스·포켓몬 목록)에 마우스를 올리거나 포커스하면 타입·이름·분류, 위력/명중/PP, 설명(`moveDescription`, 기술 배우기 창과 같은 글). 화면 안으로 자리 잡고, 끌기·휠·칸이 사라지면 닫힌다(전역 리스너 하나).
- **목장에서 쉬는 포켓몬** (`devHomeScreen.ts` `isResting`): 입원 중(`hospitalTurns>0`)이거나 피로도 100 이면 걷지 않고 제자리에서 그 종의 쓰러짐 모션(`anims.Faint` = Faint/Sleep/Hurt 중 있는 것). 잠(loop)은 되풀이, 쓰러짐(once)은 마지막 칸(누운 채)에서 멈춘다. 끌면 평소처럼 Hurt, 나으면 일어나 쉬었다 다시 걷는다.
- 검증: probe `rest-tooltip.setup.js` 8(입원·피로100 제자리 Faint·건강한 개체는 걷기·나으면 일어남·툴팁 내용/화면 안/닫힘). `typecheck`·`build`.

## 최근 작업 (2026-10-26 밤): '하루 시작' 스토리가 그날 사라지던 문제 · 투기장 항복 · 시험 대여 6마리

- **봄 1일 뉴스 뒤 훈련 튜토리얼이 안 뜨던 원인** (세이브 초기화·구글 계정과는 무관 — 새 게스트 세이브에서도 재현): 생성기에서 `tutorial-training`(그리고 탐험·카일/알/유리 스토리)의 발동 시점이 '하루 시작(dayStart)'으로 바뀌어 있었다. dayStart 는 날이 바뀐 뒤 목장이 **처음 보일 때 한 번만** 확인했는데, 그때는 뉴스를 아직 안 닫아 `newsSeen` 조건이 안 맞고, 뉴스를 닫은 뒤의 확인은 목장(home) 스토리만 봐서 그날 영영 뜨지 않았다.
  - 근본 수정: `maybeStartStory` 가 dayStart 스토리를 **그날 내내** 본다(목장 스토리보다 먼저, 조건이 맞는 첫 순간). `pendingDayStart` 플래그는 없앴다. 한 번만/하루 한 번은 `storyEligible` 이 그대로 막는다. 생성기 선택지 글도 '하루 시작 (그날 조건이 맞는 첫 순간…)'.
- **지하 투기장 항복**: `game.surrender()` 가 늘 오른쪽(1)을 이기게 했다(플레이어 = 왼쪽 가정) → 블루에 걸고 항복하면 적중. 이제 `surrender(loser)` 로 항복하는 편을 받고, 투기장에서는 내가 건 편(`arenaPickSide`)이 진다 = 판돈 잃음. 확인 문구에 '예측한 ○○ 팀이 진 것으로…'.
- **전투 튜토리얼 대여**: 대여 경기 설정 `select.withStarter=false`(생성기 '첫 파트너도 후보에 넣기' 끔)면 스타터를 빼고 대여만. 시험은 무엇을 골랐든 파이리·꼬부기·이상해씨·브케인·리아코·치코리타 6마리, 시험관 대사 '여섯 마리'.
- 검증: `tutorial2-flow` 56(대여 6마리 고정·스타터 없음·**뉴스 닫으면 유리 훈련 튜토리얼**), `arena-surrender` 5(블루에 걸고 항복 → 레드 승·빗나감·판돈 -500). `typecheck`·`build`.
- 참고: probe 를 돌리는 중에 `src/main.ts` 를 고치면 개발 서버가 페이지를 다시 불러 probe 가 중간에 깨진다(이번에 '프리배틀 뒤 8개 실패'로 보였던 것).

## 최근 작업 (2026-10-26): 전투 튜토리얼(시험)을 스토리 엔진으로

- 손으로 짠 `runTutorial`·`runTutorialBattle`·`startTutorialRun`(main.ts)과 `src/ui/tutorialDialog.ts`를 없애고, 스토리 **`tutorial-exam`**(stories.json, 발동 event `new-game` = 스타터를 고른 직후)으로 옮겼다. 끝의 **`chain`** 스텝이 검은 화면을 그대로 넘겨 튜토리얼2(`tutorial-village`, 이제 trigger manual)로 이어진다. `src/app/tutorial.ts`는 타입 상성 점수만 남았다(스토리 배틀 공용). 대사창 모양 `tutorialDialog.css`는 그대로 쓴다.
- **엔진 확장** (생성기에서도 고칠 수 있음):
  - 배틀 스텝 `select`: VS 출전 선택 화면 + **대여 포켓몬**(메모리에만 — 세이브에 절대 안 들어가므로 예전의 '대여 저장 누수' 걱정이 구조적으로 없어짐). 고른 작전은 그 배틀에 적용(예전에는 버려졌다).
  - `counterLead`(상대 첫 포켓몬 = 내 1번에게 유리한 타입) · `leadStatusOnly`(그 첫 포켓몬은 변화기만) · `wait: false`(배틀을 띄워 둔 채 다음 스텝 — 배틀 중 대사·교체 실습) · `resultScreen: false`.
  - 배틀 중 사건 `battle-switch-ready`·`battle-switched`·`battle-done`, 변수 `{@foeLead}`·`{@counter}`·`{@counterSlot}`. 가이드 대상 선택자에도 변수 사용 가능(`#team-left .strip-slot:nth-child({@counterSlot})`).
  - 가이드·기다리기 `timeoutMs`(그냥 넘어가기) · `freeze`(기다리는 동안 배틀 시간 정지).
  - `chain` 스텝(다른 스토리로 이어서).
- **시험 흐름 (개선 포함)**: 어두운 기본 맵 + 시험관 대사 4줄(대여 안내 1줄 추가) → VS에서 3마리 고르기(가이드, 작전 선택 가능) → 배틀(항복 숨김) → 교체 가능해지는 순간 멈추고 설명(링이 **사이드바 맨 위**로 옮겨진 것에 맞춰 문구 수정) → 상대가 왜 유리한지 한 줄 + **추천 벤치 아이콘을 노란 테두리로 강조**한 채 교체 실습(시간 정지, 20초 지나면 그냥 진행) → "좋습니다" → **배속 버튼 위치 안내(사용자 지시: 강제 없음 — 버튼을 테두리로 강조하고 4초 뒤 혼자 넘어감, 눌러도 넘어감)** → 자유 진행 → 결과(71점 고정) → `tutorialDone` → 암전 → 튜토리얼2.
- 도중 종료: 시험 스토리 체크포인트 `시험`부터 다시(=처음부터, 사용자 결정 유지). 스토리가 없거나 오류면 `tutorialDone`을 적고 목장으로.
- 함께 고친 것: 가이드는 대상이 화면에 뜰 때까지 먼저 기다린다(화면을 불러오는 사이 '사라짐' 조건이 바로 참이 되던 문제). 모든 곳을 허용한 기다리기(배틀 자유 진행)에서는 숫자키를 막지 않는다(교체·쓰러진 뒤 대체 투입이 키로 안 되던 문제).
- 검증: probe `tutorial2-flow` **52검사 통과**(시험 대여 미저장·VS 6마리·교체 가능 시점 설명·추천 벤치 강조·교체 실습·배속 안내 위치·자동 진행·숫자키 대체 투입·결과·튜토리얼2 전체). `typecheck` 통과.

## 최근 작업 (2026-10-26 밤): 스토리 '한 번만' · 세이브 초기화

- **원인**: 스토리 완료 기록은 `career.story.done`(세이브 안)에만 있는데, 로그인 사용자가 세이브를 초기화하면 `SyncedCareerStore.delete`가 **클라우드 삭제 실패를 삼키고**, 다음 로그인 `sync()`가 **로컬이 비어 있으니 클라우드의 옛 세이브를 그대로 복원**했다. 그래서 once 스토리의 `done`이 되살아나 다시 뜨지 않았다(전체 세이브도 함께 되살아남).
- **수정**: 초기화할 때 `localStorage['pbl.save-reset-pending']` 표시를 남긴다. `sync()`는 이 표시가 있으면 `local 없음 + remote 있음`이어도 **복원하지 않고 remote 삭제를 다시 시도한 뒤 null**을 돌려준다. 새 세이브를 저장하면 표시를 지운다. `createCareer`도 이제 `story: { active: null, done: {} }`로 시작한다.
- 검증: probe `story-reset.setup.js` **9검사**(새 세이브 story 비어 있음·once 발동/완료 차단·초기화 뒤 재발동·클라우드 복원 차단·표시 유지/해제·정상 복원), `typecheck`·`build` 통과.

## 최근 작업 (2026-10-26 밤): 날짜 넘기기 뒤 스토리 · 아이템 선택지 · VS 미리보기 · 생성기 입력 막힘

- **날짜 넘기기(그리고 훈련·아르바이트) 뒤 '하루 시작'·목장 스토리가 안 뜨던 버그**: 스토리 확인은 목장이 다시 '보일 때'(`onShown`)만 했는데, 목장이 이미 보이는 흐름은 다시 보이지 않았다. `advanceDayTransition` 이 날짜가 바뀐 뒤 목장이 보이면 `maybeStartStory()` 를 직접 부른다(뉴스보다 먼저).
- **스텝 '아이템 선택지'** (`itemChoice`: title·style cards/list·variable·popup·items[{item, qty, confirm?}]): 카드엔 큰 도구 그림, 목록엔 작은 그림+설명. 고르면 그 도구를 받고(획득 팝업) 스텝을 끝낸 것으로 함께 저장(이어하기 때 두 번 받지 않음). 변수 = 도구 id, `변수:label` = 이름.
- **배틀 스텝 [VS 화면 미리보기]**: 생성기에서 실제 출전 고르는 화면(상대 그림·상대 포켓몬·판 수·출전 수)을 띄운다. 내 쪽은 미리보기 설정의 첫 파트너(+대여). 출전·기권은 막힘, Esc 나 오른쪽 아래 [미리보기 닫기].
- **생성기 입력 막힘**: ① 포켓몬·기술·도구 검색 칸을 브라우저 `datalist` 대신 직접 그린 목록으로(일렉트론에서 휠 스크롤·입력이 안 먹었다; 휠·↑↓·Enter·Esc) ② `window.confirm/prompt` 9곳을 생성기 안 창(`ask`·`askText`)으로 — 일렉트론(윈도우)에서 닫힌 뒤 입력칸에 글자가 안 들어가는 문제 ③ 스토리 가드가 `.story-editor` 안은 막지 않음.
- 검증: probe `skipday-story-itemchoice` 6(3일엔 안 뜸·날짜 넘기기 뒤 시작·도구 카드 2·획득 팝업·이름 변수·가방), `story-vs-preview` 5, `tutorial2-flow` 53. `typecheck`·`build`.

## 최근 작업 (2026-10-26 밤): 생성기 포켓몬 복사·붙여넣기

- 포켓몬 칸 머리에 [복사]·[붙여넣기](덮어쓰기), 배틀 스텝 '+ 상대 포켓몬' 밑에 [+ 복사한 포켓몬 붙여넣기 (이름 Lv.)](새 칸). 다른 스토리·스텝에도 붙는다. 복사 값은 `localStorage['pbl.story.monClipboard']` 에도 남아 생성기를 다시 열어도 쓸 수 있다.
- 복사는 편집이 아니라 폼을 다시 그리지 않고 붙여넣기 버튼만 켠다. 붙여넣을 때마다 따로 사본. 복사한 게 없으면 버튼은 꺼짐.
- 검증: probe `story-mon-copy.setup.js` 9검사(처음엔 꺼짐·복사하면 켜짐·이름/레벨 표시·다른 스토리에 새 칸·덮어쓰기·사본 독립·저장소, stories.json 저장 안 함).

## 최근 작업 (2026-10-26 밤): 생성기 상대 포켓몬 칸 — 세부 설정 기본 꺼짐 · 종 바꾸면 특성/기술 갱신

- 상대 포켓몬(그리고 같은 `monForm` 을 쓰는 포켓몬 보상)은 기본으로 **종·레벨·이로치만**. [세부 설정(특성·성격·성별·지닌 도구·기술·개체값) — 끄면 자동] 체크박스는 기본 꺼짐, 이미 값을 바꾼 포켓몬은 켜진 채 열린다. 끄면 자동으로 되돌린다(첫 특성·무작위 성격/성별·도구 없음·레벨 기술·개체값 31).
- 원인(특성 그대로): 종 입력이 값만 바꾸고 폼을 다시 그리지 않아 특성 목록이 옛 종 것으로 남았다. 이제 **있는 번호가 되면** 다시 그리고(입력 중엔 그대로 — 타자 끊김 방지), 새 종에 없는 특성·못 배우는 기술은 지운다. 기술 후보는 그 종이 배울 수 있는 것만(`learnableMoveIds` = learnset + 레벨업 기술표, `storyData.ts`).
- 실행 쪽 안전장치: `storyMonOwned` 가 종에 없는 특성은 첫 특성으로, 못 배우는 기술은 빼고 쓴다(옛 데이터 보호).
- 검증: probe `story-mon-form.setup.js` 9검사(실행 쪽 옛 특성/기술 무시·세부 설정 기본 꺼짐·파이리→피카츄 특성 목록·불꽃세례 지워짐·기술 후보·끄면 되돌림, stories.json 저장 안 함).

## 최근 작업 (2026-10-26 밤): 생성기 배틀 스텝 설정 정리

- 배틀 폼을 네 묶음으로: **상대**(이름·그림·상대 포켓몬·첫 포켓몬 옵션) / **내 출전** / **경기 방식**(판 수·맵·배경음·결과창·기다리기) / **결과·보상**(경험치·피로도·친밀도·결과 변수).
- '내 출전' + '출전 선택 화면' 체크박스 + '고를 포켓몬'을 **출전 방식** 하나로: VS 화면에서 내 포켓몬 / 바로 시작: 목장 앞에서부터 N마리(1~6) / 바로 시작: 첫 파트너만 / VS 화면에서 스타터 + 대여. 고른 방식에 맞는 칸만 보인다. 데이터 형식(`player`·`count`·`select`)은 그대로라 옛 스토리도 그대로 열린다.

## 최근 작업 (2026-10-26 밤): 기권하기 · 날짜 넘기기

- **[기권하기]** (`FriendlyScreen.onForfeit`): 출전 고르는 화면 오른쪽 위(상대 초상화 왼쪽·이름 위 — 이름을 가리지 않음). 누르면 "기권하면 이 경기는 패배로 처리됩니다. (남은 판도 모두 패배…) 정말 기권하시겠습니까?" → 예.
  - 친선전: `finishFriendly(..., forfeit=true)` — 시리즈가 끝날 때까지 남은 판을 'L' 로 적고 평소 마무리(패배 결과창·친밀도/피로도·저녁까지).
  - 리그 결승: `finishLeagueFinal(..., forfeit=true)` — 남은 판 'L', KO 기록은 남기지 않음, 준우승 처리·승급/시상 흐름 그대로.
  - 스토리 배틀(내 포켓몬 경기): 기본 허용(`select.allowForfeit=false` 로 끔). 배틀 없이 lose, 시리즈면 남은 판 모두 L, 변수 `@forfeit = yes`. 전투 튜토리얼(대여)에는 없음.
- **운영 > [날짜 넘기기]** (`skipDay()`): "아무것도 하지 않고 하루를 넘깁니다. 진행하시겠습니까?" → 예면 남은 턴을 하나씩 넘겨(입원 턴 등이 평소처럼) 다음 날 낮, 날짜 전환·CPU 리그·뉴스 평소대로. 경기일(친선전·결승)에는 포켓몬센터처럼 잠김(`MATCH_BLOCKED_ITEMS`).
- 검증: probe `forfeit-skipday.setup.js` — friendly 12(날짜 넘기기 경기일 잠금·버튼 위치·아니오 유지·문구·패배 결과창·L,L·저녁·목장 복귀), skip 6(문구·아니오 유지·다음 날 낮·입원 턴 0·저장·퇴원 팝업), `story-party-battle` `__spCase='forfeit'` 11(lose·배틀 없음·경험치 그대로).

## 최근 작업 (2026-10-26 밤): 스토리 배틀 — 내 포켓몬 골라 출전 · 몇 판 몇 선 · 최대 6마리

- **배틀 스텝 '출전 선택 화면'에 고를 포켓몬 종류** (`StoryBattleSelect.source`): `party` = 내 목장 포켓몬(친선전처럼 VS 화면) / `rental`(기본, 옛 데이터) = 스타터 + 대여(전투 튜토리얼).
  - party: 최소~최대 출전 수(`pickMin`·`pick`, 1~6). 입원·탐험·피로 100 은 못 고름. 목장이 6마리를 넘으면 스쿼드(최대 6)부터 — 이 배틀에만, 저장 안 함. 나가기·Esc 막힘. 작전은 개체에 저장. 결과(경험치·피로도·친밀도)는 세이브에 남는다.
- **판 수** (`games`: 1 단판 · 3 = 3판 2선 · 5 = 5판 3선 · 7 = 7판 4선): `storyRunner.battle()`이 한 판씩 `host.battle()`을 다시 부른다. 판 사이 VS 화면에 시리즈 칸(승/패/무). 과반을 먼저 이기면 끝, 다 해도 안 갈리면 승수, 같으면 무승부. 결과 변수 = 시리즈 결과, `@game` = 마지막 판, `@seriesWins`·`@seriesLosses`. **시리즈가 끝나는 판에서만** 스텝을 끝낸 것으로 적는다(중간에 끄면 시리즈를 처음부터). 시리즈 2판째부터는 1판에서 고른 스쿼드를 그대로 쓴다. 기다리지 않는 배틀(교체 실습)은 단판.
- `FriendlyScreen` 옵션 추가: `pickMin`·`pickMax`(1~6) · `noExit` · `singleMatch` · `seriesGames` · `metaText`. 스쿼드 제목은 화면 제목을 따른다(`<제목> 스쿼드`). 친선전·결승·튜토리얼은 그대로.
- 생성기: 배틀 스텝에 [고를 포켓몬] · 최소/최대 출전 수 · [판 수] 칸, 요약에 `· 3판 · 내 포켓몬 선택`.
- 검증: probe `story-party-battle.setup.js` — 단판 12(스쿼드부터·입원 차단·나가기/Esc 막힘·1마리 출전·결과·경험치 저장·다른 포켓몬 그대로), `window.__spCase='series'` 13(6칸·시리즈 칸·1판 뒤 VS 복귀 '승'·스텝 미완료·2승으로 win). 

## 최근 작업 (2026-10-26 밤): 부상 팝업 옛 문구 · 메가스톤 '메가진화 모습 없음' 오표시

- **부상 팝업**: "회복 수단은 아직 없습니다…"(센터 생기기 전 문구) → "포켓몬센터에서 입원시키면 퇴원할 때 부상이 낫습니다." (`src/ui/injuryPopup.ts`, 주석도 고침)
- **메가스톤 설명**: 원인 = 커밋 f0db9877 에서 `public/assets/data/items.json` 을 다른 형식(`name`·`desc`·`sv`·`megaEvolves` 있는 판)으로 바꾸며 게임이 읽는 **`mega`(메가 모습 roster 키)** 가 빠졌다. `megaFormKey()` 가 늘 null → 모든 메가스톤 설명이 "이 게임에는 메가진화하는 모습(스프라이트)이 없어서 효과가 없다", 상태 'blocked'. 배틀 메가진화는 `mega.json` 을 써서 실제로는 됐다.
  - 고침: `items.json` 메가스톤 89개에 `mega` 를 `mega.json` 기준으로 되돌림 + `loadGameData` 가 `mega.json` 을 읽어 빠진 `mega` 를 채움(같은 일 재발 방지).
  - 지금도 '없음'으로 나오는 건 스프라이트가 없는 3개뿐: 마기라스나이트(magearnite)·냐오닉스나이트(meowsticite)·싸리용나이트(tatsugirinite).
- 검증: probe `mega-injury-text` 5검사, `bugfix-1026` 24 통과. `typecheck`·`build`.

## 최근 작업 (2026-10-26 밤): 훈련·탐험 튜토리얼 (스토리 데이터)

> 계획: `자료/계획/훈련탐험튜토.txt`. 스토리 생성기에서 대사·조건을 고칠 수 있다.

- **`tutorial-training` (유리)**: 발동 = 목장(home) · 첫 봄(1년차) · 1일부터 · `tutorial-village` 끝난 뒤 · **이번 주 뉴스를 닫은 뒤**. 대사 4줄 → 훈련 가능 확인(없으면 짧은 대사로 건너뜀) → 훈련 탭·트레이닝 가이드 → 고르고 훈련 시작(그만두기·업그레이드 막음) → 결과에서 "노력치" 안내 → 노력치 투자·닫기 → 유리 마무리 3줄. 체크포인트 '훈련'·'훈련 뒤'.
- (2026-10-26 생성기에서 유리는 **봄 3일 목장**으로 옮겨졌고 뉴스 조건은 빠졌다. 2026-10-30 카일은 봄 2일 그대로 · 조건은 `tutorial-village` 뒤 — 아래 '최근 작업' 참고.)
- **`tutorial-explore` (카일)**: 발동 = 목장 · 첫 봄 · 2일부터 · `tutorial-training` 끝난 뒤. 탐험해 본 적 있으면 설명으로 바로, 없으면 "오로라가 안 가르쳐 줬다고?" → 외출·탐험·간단한 탐험 가이드 → 포켓몬 골라 보내기(`exploration-sent`). 보낼 포켓몬이 없으면(입원·피로 100 등) 카일 대사로 넘어간다. 마무리 4줄.
- **엔진 추가**:
  - 발동 조건 `newsSeen`(이번 주 뉴스를 닫은 뒤에만) — 생성기 체크박스. 주간 뉴스를 닫으면 `maybeStartStory()`를 다시 부른다.
  - 스텝 **게임 상태 확인** `{ kind: 'check', check, variable }`: `explored`·`canExplore`·`canTrain`(yes/no)·`partyCount`(숫자) → [변수로 분기]와 함께.
  - 사건 `exploration-sent`, 세이브 플래그 `exploredOnce`(탐험을 보내면 켜짐).
  - 일요일 휴일 잠금은 스토리 재생 중에는 걸지 않는다(일요일에 탐험 가이드가 막히지 않게).
- 스토리 데이터는 scratchpad 의 `build-train-explore-story.cjs` 로 만들어 `stories.json` 의 마을 튜토리얼 뒤에 넣었다.
- 검증: probe `tutorial-train-explore.setup.js` 4경우 — training 11(뉴스 먼저·뉴스 뒤 시작·그만두기 막힘·결과·노력치 안내·노력치 증가·마무리·턴 사용), explore 7, explored 6, noMon 6 통과. `tutorial2-flow` 53 · `bugfix-1026` 24 통과. `typecheck`·`build`.

## 최근 작업 (2026-10-26 밤): 시간대·친밀도 진화 · 루가루암 한밤중/황혼

- **루가루암 폼 추가**: `../자료/포켓몬 목록.txt`에 `Lycanroc-midnight`·`Lycanroc-dusk` 두 줄, `scripts/copy-assets.mjs` `FORM_SUFFIXES`에 `-midnight`→Midnight(`0745/0001`), `-dusk`→Dusk(`0745/0002`). 로스터 키 `0745-0001`(한밤중, 의기양양/노가드)·`0745-0002`(황혼, 단단한발톱). 스프라이트·이로치·초상화·박스 아이콘 포함.
- **진화 규칙** (`src/app/evolution.ts` `SPECIAL_EVOLUTIONS`, 이 표에 있는 종은 레벨 진화 자료 대신 이 표만 본다):
  - 암멍이 Lv.25: 낮 → 한낮 · 밤 → 한밤중 · 황혼 → 황혼의 모습.
  - 이브이 친밀도 160: 페어리 기술 → 님피아 / 낮·황혼 → 에브이 / 밤 → 블래키. 진화의 돌이 먼저.
  - 코스모움 Lv.53: 낮·황혼 → 솔가레오 · 밤 → 루나아라 (전엔 개체별 고정).
  - 친밀도 160 진화: 피츄·삐·삐삐·골뱃·럭키·토게피·루리리·이어롤·또르박쥐·두르쿤·먹고자·리오르(낮)·꼬몽울(낮)·랑딸랑(밤)·누니머기(밤).
  - 시간대는 `setEvolutionPeriod()` — HUD 갱신(`hudStateOf`)·진화 실행(`evolveOwned`, 세이브 시간대) 때 맞춘다.
- **주의 (npm run assets)**: 스크립트는 `public/assets/data/items.json`을 줄인 형식(이름·영문 설명 없음)으로 다시 쓰고, `item/linkingcord.png`를 `../자료/item/item_images`의 옛 그림으로 덮는다. 이번에는 두 파일과 `durations.json`(같은 내용, 줄바꿈만 다름)을 git 의 것으로 되돌렸다. 경험사탕 항목은 `../자료/data/items.json`에도 넣어 두었다.
- 검증: probe `time-evolution` 19검사(폼 로스터·시간대별 진화·친밀도·님피아·돌 우선·세이브 시간대로 진화·그림), `bugfix-1026` 24, `tutorial2-flow` 53 통과. `typecheck`·`build`.

## 최근 작업 (2026-10-26 밤): 버그 목록 12건

- **가방 소모품 사용 결과 팝업**: `alertSky()`(`src/ui/skyDialog.ts`, 확인 버튼 하나 + 아이템 아이콘). 사용 대상 목록 이름 옆에 `Lv.`.
- **입원·탐험중 포켓몬**: 경기(친선전·결승) 출전 불가 — 화면 카드 차단에 더해 `main.ts` 시작 함수에서도 `canParticipate` 검사, 스쿼드에 새로 넣기도 막음(이유 표시). 박스로 옮기기 불가(`boxStorage.ts` `boxBlockReason`, 맞바꾸기 포함).
- **1마리 출전**: `FRIENDLY_SQUAD_MIN = 1`, `FRIENDLY_TEAM_MIN = 1`(친선전·결승 1~3마리). 튜토리얼 시험만 3마리 그대로(`FriendlyScreen.minPick`).
- **센터 피로도 게이지 잘림**: 스크롤 목록에서 줄이 눌리던 것 → `.center-row { flex: none }`.
- **배틀 뒤 가을 낙엽숲 맵**: ① 원래 맵 되돌리기를 결과 창 뒤가 아니라 전환 막 안에서(타이틀 매치·프리배틀) ② 기억한 맵이 없으면 가나다 첫 맵 대신 `기본`(`maps.ts loadMaps`).
- **카지노 그림 받기 실패**: 개발 서버에선 투기장 후보 439종×이로치·암컷 1,756개 스프라이트·초상화 모두 정상. 배포본 네트워크 끊김 대비로 `loadImage` 3번 시도(캐시 회피), 투기장 배틀을 못 세우면 **판돈·오늘 횟수 환불** 후 안내.
- **입원 부상**: 입원할 때 지우지 않고 **퇴원할 때** 지운다(`center.ts`).
- **경기일 턴 쓰는 세부 항목 잠금**: `MATCH_BLOCKED_ITEMS = ['포켓몬센터']`(탭째 잠기는 훈련·배틀·외출 외). 잠긴 줄 표시 + 누르면 경기 안내.
- **일정 [나가기] 무반응**: 불러오는 사이 두 번 눌러 창이 두 개 뜨던 경쟁 → 여는 중 플래그, 나가기는 자기 창을 닫는다.
- **도구 빼기**: 포켓몬 목록 상세에 [도구 빼기](`inventory.ts unequipItem`, 가방으로).
- **진화 도구**: 진화의 돌 등 23종 도구 진화표(`evolution.ts ITEM_EVOLUTIONS`, 새벽의돌 성별 조건). 지니면 별 알림(건넬 때 새 알림), 진화하면 도구 소모.
- 검증: probe `bugfix-1026` 24검사, `center-gauge` 3, `schedule-exit` 4, `casino-images`·`casino-portraits`·`casino-sprites`, `exp-candy` 21, `tutorial2-flow` 53(2회 연속) 통과. `typecheck`·`build`.

## 최근 작업 (2026-10-26 저녁): 튜토리얼2 친구 선택 카드 트레이너 그림 재발 방지

- 사용자 보고: 튜토리얼2 배틀 상대 선택지에 트레이너 그림이 안 나옴. 개발 서버·배포본(체크포인트 '마을' 이어하기) 모두에서 재현되지 않았다(그림 3장 1024px 정상).
- 찾은 약점: `loadStoryCharacters()`가 `story_characters.json`을 **한 번이라도 못 받으면 빈 목록을 세션 내내 기억** → 모든 트레이너 그림 주소가 null. 같은 문제가 `loadStories()`에도 있었다.
- 보강 (`src/app/story/storyData.ts`, `src/ui/story/storyStage.ts`):
  - 목록 받기 3번 시도(마지막은 캐시 회피), **실패는 기억하지 않음**(다음 호출 때 다시 받음).
  - `characterImageUrl`: 목록에 없어도 폴더 규칙 `<이름>/기본.webp`로 주소를 만든다.
  - 선택지 카드 그림은 `storyImage()`(실패 시 캐시 회피 재시도 2번, 끝내 실패하면 깨진 아이콘 대신 숨김). 겹은 바로 붙이되 그림을 미리 받은 뒤(최대 2.5초) 보여 준다. 대사창 초상화도 실패 시 1번 재시도.
- 검증: probe `story-image-robust` 7검사(목록 2번 실패 후 성공·실패 비기억·폴더 규칙·미리 받기·선택 동작·깨진 그림 숨김), `tutorial2-flow` 53검사(친구 카드 그림 3장 실제 표시 검사 추가) 통과. `typecheck`·`build`.

## 최근 작업 (2026-10-26 오후): 스타터→시험 화면 비침 수정 · 경험사탕 · 레벨 업! · 목장 생산물

- **스타터 → 배틀 튜토리얼 사이 개발 배틀 시뮬레이터가 잠깐 보이던 문제**: 원인은 검은 막 `.tutorial-fade`의 CSS(`src/ui/tutorialDialog.css`)가 옛 `tutorialDialog.ts` 삭제 뒤 스토리 모듈(동적 import)과 함께 **늦게** 불려, 스타터 화면을 닫는 순간 막이 투명했던 것. `main.ts`에서 CSS를 정적으로 불러오고, 막은 `blackVeil()`로 만들어 **CSS 없이도 인라인으로 검게 덮이게** 했다. 바꾸기 직전 불투명도 1을 강제. probe `starter-flash` (프레임마다 맨 위 요소 기록, 막이 0.98 미만일 때 선택 화면·#stage가 보이면 실패) 통과.
- **결과창 '레벨 업!'**: 레벨이 오른 줄에만 주황 배지(`.sky-result-levelup`, `src/ui/battleResultScreen.ts`).
- **경험사탕** XS/S/M = 경험치 100/800/3000 (`expcandyxs/expcandys/expcandym`, `src/app/consumables.ts` `EXP_CANDY`). 가방 소모품 탭에서 사용, 등급 성장 제한까지만 오르고 제한에 닿은 포켓몬은 고를 수 없다(사탕 낭비 방지). 레벨업 사이 기술 대기열·목장 알림은 배틀과 같은 `gainExp`(`src/app/freeBattle.ts`, `grantExp`)를 쓴다. 그림은 `자료/item/item_images/expcandy*.webp` → `public/assets/item/expcandy*.png`. `items.json`(자료·public 둘 다) 항목 추가.
- **탐험 확정 보상**: 간단 경험사탕XS 3개 · 보통 S 1개 · 어려운 M 1개 (`EXPLORATIONS[].candy`). 무작위 보상 후보에서는 경험사탕을 뺐다. ? 보상 정보 맨 앞에 "확정: …", 귀환 팝업에 사탕 줄.
- **목장 탭 카드**: 생산물 이름 왼쪽에 아이템 아이콘, 밑에 아이템 설명(`koDesc`, 두 줄 높이 확보로 카드 정렬 유지).
- 검증: probe `exp-candy` 21검사, `starter-flash` 3검사, `tutorial2-flow` 52검사(첫 대사 검사는 글자가 찍힐 때까지 기다리게 보완) 통과. `typecheck`·`build` 통과.

## 최근 작업 (2026-10-26): 사파리 볼 바로 들기 · 미니게임 범위 · 승급 뒤 N일 예시

- **사파리 몬스터볼 버튼**: 누르면 볼 목록을 펼치지 않고 **바로 지금 볼을 마우스에 든다**(다시 누르면 내려놓음). `src/ui/safariCatchUi.ts` ballToggle 클릭. 볼이 0개거나 던지는 중이면 무시.
- **포획 미니게임 범위**: 대성공(30%) 칸 ×1.2(`coreHalf 0.025×1.2`), 성공(50%) 칸 ×1.3(`midHalf 0.11×1.3`). 화면 폭 기준 대성공 5.36% · 성공 25.5%.
- **스토리 생성기 '승급 뒤 N일'**: 입력한 날수로 계산 예시를 바로 보여 준다(예: 24 → "봄 1일 월요일에 승급했다면 → 여름 4일 목요일부터"). `src/ui/story/storyForms.ts`.
- 검증: probe `검증기록/probe/safari-ball-direct.setup.js` 6검사 통과(바로 듦·목록 안 열림·is-held·고스트·다시 눌러 내려놓기·범위 비율). `typecheck` 통과.

## 최근 작업 (2026-10-26): 배틀 사이드바 배치

- 교체 쿨타임 링과 남은 초/교체 가능 글자를 **양쪽 사이드바 맨 위**로 올렸다(`index.html` `#stage .strip-cooldown` 절대 위치 top 8u). 흐름에서 빼고 사이드바 아래쪽 104u 를 비워 두어 **포켓몬 아이콘 위치는 예전 그대로**(3마리 기준 왼쪽 191/285/379, 오른쪽 238/332px, 원래 레이아웃과 같은 값으로 확인).
- 항복 버튼을 **오른쪽 사이드바 맨 아래**(링이 있던 자리, 84×44u)로 옮겼다(`.battle-surrender`, `#field` 기준 오른쪽으로 사이드바 폭만큼 내보냄). 튜토리얼 배틀에서는 여전히 숨긴다.
- 검증: probe `검증기록/probe/battle-sidebar-layout.setup.js` 5검사 통과, 캡처 `battle-sidebar-layout.png`.

## 최근 작업 (2026-10-26): 배경음 정리

- **원칙 (사용자 지시)**: 목장에서 여는 팝업(포켓몬센터·훈련·아르바이트·상점·가방·프리배틀 로비·사파리 맵 고르기·카지노 판 등)은 배경음을 바꾸지 않는다. **홈 UI 곡이 끊기지 않고 이어진다.** 지하투기장·타이틀매치 화면과 배틀·사파리 맵 안에서만 따로 튼다.
- **배경음 칸** (`src/app/sound.ts` `SOUND_CATEGORIES`): 로그인창 · 홈 UI · 사파리존 맵 · 지하투기장 예측 화면 · **지하투기장 배틀 중(신설 `arena-battle`)** · 타이틀매치 목록·선택 · 타이틀매치 배틀 중 · 프리배틀 배틀 중 · 리그·친선전 출전 선택 · 리그·친선전 배틀 중 · 리그 결승 출전 선택 · 리그 결승 배틀 중 · 승리 결과 · 시상식 · 스토리 6종.
- **없앤 칸**: 겹치던 `리그 배틀 배틀중`(→ `league-select`로 합침)·`프리배틀 배틀중`·`결승전 배틀 배틀중`, 팝업 칸 `포켓몬센터`·`훈련장`·`아르바이트`.
- **고친 것**: 프리배틀 로비가 닫히면서 배틀 곡을 홈 곡으로 덮던 문제(프리배틀 곡이 안 나오던 원인), 결승전 선택·배틀 곡이 칸만 있고 재생되지 않던 문제, 승리 곡이 재생되지 않던 문제(내가 싸운 배틀에서 이기면 결과 창과 함께), 친선전·결승 화면을 나가거나 투기장 결과를 닫아도 홈 곡으로 돌아오지 않던 문제.
- **올린 파일 옮김**: `프리배틀 배틀중`에 올려 둔 `24. Battle_ _Trainer_.mp3`는 실제 배틀 칸 `free-battle`로 옮겼다. 센터·훈련장·아르바이트 칸 파일(모두 홈 곡과 같은 `1-09. Iki Town _Day_.mp3`)은 지우지 않고 `자료/sound/미사용브금-2026-10-26/`로 옮겼다. `public/assets/audio/manifest.json`도 맞췄다.
- 검증: 인앱 브라우저에서 목장 → 센터·훈련 팝업(곡 그대로) → 프리배틀 로비(그대로) → 배틀(`free-battle`, 덮어쓰기 없음) → 승리(`victory`) → 목장(`home`) → 사파리 맵 고르기(그대로) → 맵(`safari`) → 퇴장(`home`) → 카지노 판(그대로) → 투기장(`arena`) → 배틀(`arena-battle`) → 결과 닫기(`home`). 개발자 모드 배경음 탭 목록 확인. `typecheck` 통과.

## 최근 작업 (2026-10-25 밤): 스토리 시스템 · 튜토리얼2 · 스토리 생성기

> 계획: `자료/계획/튜토리얼2.txt`. 사용자와 정한 것: ① 스토리 엔진을 먼저 만들고 튜토리얼2를 그 엔진의 **스토리 데이터**로 작성(생성기에서 대사 수정 가능) ② 오로라 기본 표정 = 잉어킹 가방 멘 `오로라.png` ③ 주니어 승급 팝업은 **마을 장면 직전** ④ 튜토리얼 카지노는 **실제 결과대로 + 대사 분기**(판돈은 오로라가 내고 이기면 배당은 플레이어 몫) ⑤ 도중 종료 시 **끊긴 구간(체크포인트)부터** ⑥ 시험(전투 튜토리얼) 도중 종료 시 **시험을 처음부터 다시** ⑦ "스토리 대화창이 뜨면 다른 시퀀스를 모두 멈춰 안정성을 올린다".

### 구조
- **데이터**: `public/assets/data/stories.json`(스토리 목록), `public/assets/data/story_characters.json`(캐릭터·표정 목록). 캐릭터 그림은 `public/assets/ui/story/characters/<이름>/<표정>.webp` — **폴더에 그림을 넣으면 표정이 생긴다**(생성기 [캐릭터] → [폴더 다시 읽기], 또는 생성기에서 올리면 webp 로 바꿔 넣음). 지금: 오로라(기본·기본2), 유리, 카일, 시험관.
- **형식** `src/app/story/storyTypes.ts`: 스토리 = 발동 조건(trigger) + 스텝 목록. 스텝 28종 — 대사·시스템 안내·선택지(카드/목록)·표지·표지로 이동·변수 분기·변수·세이브 플래그·배경음·효과음·기다리기·암전/밝아짐·화면 효과·배경(맵/그림/목장/검은 화면)·날짜 연출·날짜 바꾸기·다음 날로·턴 넘기기·배틀·보상(도구/돈/포켓몬/알/경험치/친밀도/피로도)·승급 팝업·가이드(버튼 강조)·조건 기다리기·예외 규칙·목장 생산품 준비·체크포인트·창 닫고 목장으로·끝.
- **대사 치환**: `{플레이어}` `{스타터}` `{상대}` `{아이템}` `{var:이름}` + 조사 `(이)가 (을)를 (은)는 (과)와 (으)로 …`는 받침에 맞춰 자동(따옴표 건너뜀: `'목탄'을`). `src/app/story/storyData.ts` `renderStoryText`.
- **발동 조건**: 시점(home = 목장이 조용할 때 / dayStart = 날짜가 바뀐 뒤 / event = 코드가 부를 때 / manual), 등급·계절·년차·날·요일·때, **승급 뒤 N일**(`player.promotedAt`, 리그 승급 `promotePlayerRank`도 기록), 다른 스토리 끝낸 뒤 N일, 돈·포켓몬 수·세이브 플래그, 선행 스토리, 한 번만/하루 한 번 반복, 우선순위.
- **재생** `src/ui/story/storyRunner.ts`(순서·분기·변수·체크포인트·가드) + `storyStage.ts`(배경·대사창·선택지 카드·아이템 팝업·암전·효과, 대사창은 전투 튜토리얼과 같은 `.tutorial-dialog-*`) + `storyGuard.ts`(입력 막기·강조 테두리·안내 배너). 게임 동작은 `src/main.ts`의 `storyHost`(배틀·날짜·목장·저장)가 맡는다.
- **세이브**: `CareerSaveV1.story = { active: { id, checkpoint, vars, doneSteps }, done: { id: { at, count } } }`, `player.dayLabel`(요일 대신 글자, 튜토리얼 날 '튜토리얼'), `player.promotedAt`.

### 안정성 (사용자 의견 반영)
- **대사·선택지·팝업이 떠 있으면 전부 정지**: 배틀 틱(`storyFrozen`)·목장 입력·숫자키 교체·Esc/R/Tab 을 막고, 뉴스·탐험 귀환·알 부화·퇴원 팝업과 경기일 버튼은 스토리가 끝날 때까지 기다린다. 우선순위 **스토리 > 승급 > 뉴스 > 탐험 귀환 > 알 부화 > 퇴원**. 스토리가 끝나면 다음 스토리 → 밀린 팝업 순.
- **입력 막기**: `storyGuard`를 부팅 때 가장 먼저 만들어 창 캡처 단계에서 허용 안 된 누름·클릭·휠·Esc를 끊는다. 스토리 동안 기본은 전부 막고, 가이드는 대상(+allow)만, 기다리기는 allow/deny 대로. 대사창·선택지·아이템 팝업·승급 팝업 확인은 항상 누를 수 있다.
- **보상 중복 방지**: 상태를 바꾸는 스텝(선택지·보상·배틀·승급·날짜·턴·플래그·목장 생산품)은 '바꾼 세이브 + 끝낸 스텝 id'를 **한 번에 저장**한다. 체크포인트부터 이어해도 끝낸 스텝은 건너뛴다(선택지도 저장해 다른 갈래로 가서 보상을 두 번 받는 구멍을 막음).
- **막힘 방지**: 가이드 대상이 15초 동안 화면에 없으면 잠금을 풀고 넘어간다. 스텝 오류는 기록하고 다음 스텝으로, 스토리 전체 오류면 완료로 적고 규칙을 풀고 목장으로.
- **기존 전투 튜토리얼 버그 수정**: ⓐ 배틀 중 배속 버튼을 누르면 대여 5마리가 세이브에 저장되던 누수(`tutorialRentals` 동안 저장 안 함) ⓑ 튜토리얼 오류 시 목장을 안 열어 화면이 멈추던 문제(`startTutorialRun`) ⓒ 설명 대사 중 숫자키로 교체가 예약되던 문제 ⓓ 0일 세이브를 1일로 옮기는 코드가 튜토리얼 날 이어하기를 깨던 문제(dayLabel·진행 중 스토리면 그대로) ⓔ 시험 도중 종료 → 다음 접속에 **시험부터 다시**(`flags.tutorialStarted`, 이 표시가 없는 옛 세이브는 그대로).

### 튜토리얼2 (스토리 `tutorial-village`, 발동: event `tutorial-battle-done`)
- 시험 결과 암전에서 바로 이어진다(목장 대신): **마을.png(배틀 맵) 배경 → 주니어 승급 팝업 → 오로라·유리·카일 대사 → '누구와 배틀할까?' 카드 3장**(캐릭터 그림 + 정면 도트 + 난이도) → 확인 → **1:1 배틀(마을 맵)** → 결과창(경험치) → 캐릭터별 대사 → **스타터 첫 타입의 1.2배 도구**(`@스타터타입도구`, 플레이트 제외) 팝업.
- 상대: 오로라 잉어킹 Lv5 0V 수컷 쓱쓱 튀어오르기 고집 / 카일 눈꼬마 Lv5 0V 수컷 정신력 눈싸라기·째려보기 고집 / 유리 이브이 Lv5 6V 암컷 적응력 몸통박치기·울음소리 조심.
- 암전 → **봄 0일 '튜토리얼'**(HUD 요일 칸, 뉴스·일요일 잠금·경기일 없음) → 목장 안내: 지도 끌기(`home-pan`) → 밀탱크 말풍선(튼튼밀크 1개 미리 준비) → 외출 > 사파리존 > 야생의 들판(출현 **이브이·파치리스·귀뚤뚜기·우파·총어** 고정, **첫 포획 확정**, 볼을 다 쓸 때까지 **퇴장 잠금**) → 퇴장(턴 → 황혼) → 배틀 > 프리배틀 > 초급 1단계(**부상 없음**) → 밤 → 외출 > 카지노 > 지하 투기장(**오로라가 판돈 1,000G 한도**, 적중/빗나감/무승부 대사 분기) → 운영 > 포켓몬센터 > 회복(**턴 안 씀**) → 마무리 대사 → **봄 1일**(이때부터 평소대로, 월요일 뉴스는 스토리 뒤).
- 체크포인트: 마을(배경 되살림) · 목장 · 사파리 · 배틀 · 카지노 · 센터.
- 대사 원문에서 바꾼 것: 배틀은 외출 하위가 아니라 독립 탭이라 "배틀 탭을 클릭하세요", 투기장 버튼 이름에 맞춰 "[예측 시작]을 누르세요", 카지노 승리·무승부 대사를 새로 넣음(원문은 패배 대사만).
- 다시 만들기: 생성기에서 고치면 된다. 처음 만든 스크립트는 `build-tutorial-story.cjs`(세션 scratchpad, 저장소에는 없음) — 생성기로 고친 뒤에는 쓰지 않는다.

### 스토리 생성기 (개발 서버 · 로그인 화면 DEV > 스토리 생성기)
- `src/ui/story/storyEditor.ts`·`storyForms.ts`·`storyCheck.ts`·`storyPreview.ts`·`storyEditor.css`. 왼쪽 스토리 목록(새로·복제·삭제) · 가운데 단계 목록(끌어서 순서, ▲▼, 복제, 삭제, + 단계 추가 팔레트) / 발동 조건 / 검사 · 오른쪽 스텝 고치기(+ 대사창 미리보기, 배경음·효과음 ▶ 듣기).
- **미리보기**: ▶ 여기부터 / ▶ 처음부터. 세이브를 쓰지 않는 가짜 세이브로 대사·선택지·배경·소리·연출을 그대로 재생하고, 배틀은 결과(승/패/무)를 고르는 창, 가이드·기다리기는 위 막대의 [다음 ▶]·[사건 보내기]로 넘긴다. 미리보기 이름·스타터·등급을 고를 수 있다.
- **검사**: 없는 표지·체크포인트·캐릭터·표정·배경음·효과음·맵·포켓몬·도구, 잘못된 선택자, 겹치는 id 등. 저장 전에도 검사하고 오류가 있으면 묻는다.
- **안정성**: Ctrl+Z/Ctrl+Y 되돌리기(80단계), 브라우저 임시 저장(창이 닫혀도 다음에 되살릴지 묻기), 저장할 때마다 이전 파일을 `scripts/story-backups/`에 남김(최근 30개, git 제외).
- 개발 서버 엔드포인트(`vite.config.ts` `storyPlugin`): `POST /__dev/stories`, `GET/POST /__dev/story-characters`(폴더 훑기·이름/색 저장), `POST /__dev/story-character-image`(표정 webp 올리기/지우기, 이름 검사).
- 새 소리 카테고리(파일 올리기 전엔 무음, 스토리 배경음은 파일이 없으면 목장 배경음으로 대신): 배경음 `story-village`·`story-calm`·`story-cheerful`·`story-tense`·`story-sad`·`story-tutorial`, 효과음 `item-get`·`story-surprise`·`story-laugh`.

### 검증
- 브라우저(인앱)로 새 세이브 → 시험 → 마을 → 친구 배틀 → 목장 안내 전체 → 봄 1일까지 실제로 돌려 확인: 배속 누수 없음, 시험 재시작, 체크포인트 이어하기(승급·배틀·보상·선택지 중복 없음), 가이드 차단(외출·아르바이트·해금·타이틀매치·뒤로·센터 닫기/입원·투기장 나가기), 사파리 고정·첫 포획·퇴장 잠금, 턴(황혼→밤), 부상 없음, 판돈 대납·승리 분기, 회복 턴 무소모, 봄 1일 뒤 뉴스. 생성기: 편집·되돌리기·팔레트·검사·미리보기·멈추기·캐릭터 올리기/지우기, 'home' 발동 테스트 스토리가 뉴스보다 먼저 재생(테스트 뒤 stories.json 원상복구).
- probe `검증기록/probe/tutorial2-flow.setup.js` (전체 흐름 자동, 배틀은 게임 틱을 직접 돌림) **36검사 모두 통과**. `typecheck`·`build` 통과.

## 최근 작업 (2026-10-24~25): 탐험 · 알 부화 · 목장 · 친밀도 · 리그 결승/시상 · 승급

> 2026-10-24에 경영 루프의 큰 조각(탐험·알·목장·친밀도·소모품·리그 결승/시상/승급)이 한 번에 들어갔고, 10-25에는 그 화면들의 버그를 잡았다. 화면별 요약은 `검증기록/README.md` 맨 위 두 절에 같은 순서로 있다.

### 리그 2단계 후반 — 내 경기 자동 시뮬 · 결승 · 시상식 · 승급 (2026-10-24)
- **정규 7라운드**: 경기일 CPU 시뮬은 그대로 두고, **20일이 되면 `ensureLeagueFinal()`이 내 경기 7라운드를 한꺼번에 자동 판정**한다(`src/app/leagueFinal.ts`). 내 파티 상위 3마리 평균 레벨 vs 상대 로스터 상위 3마리 평균 레벨로 승률 `0.5 + 차이×0.045`(0.12~0.88), 진 판에서 `roll > 0.94`면 무승부. 끝난 뒤 상위 2명으로 결승을 만든다.
- **결승(20일)**: 내가 결승에 들면 농장 오른쪽 아래 버튼이 `ㅇㅇ리그 결승`으로 바뀐다. `friendlyScreen` E안을 그대로 써서 3마리 출전(최대 6마리 스쿼드, 시즌별 `leagueFinalSquad:<season>`), **5판 3선**(`leagueFinalSeries:<season>`에 승/패/무 기록). 3승/3패에서 결과 화면 → 시상식.
- **시상식** (`src/ui/leagueAwardScreen.ts`): 02_charcoal_gold 배경·색종이·MVP/우승/준우승/승격/브레이브(챔피언) 연출. 상금 주니어 10/5천 · 슈퍼 20/10천 · 하이퍼 30/15천 · 마스터 40/20천 · 브레이브 50/25천 G, MVP 5,000G.
- **승급** (`src/app/leagueFinal.ts` `promotePlayerRank`, `src/ui/promotionPopup.ts`): 시상식 뒤 홈에서 `ㅇㅇ 트레이너로 승급했다!` 팝업. **플레이어가 일반 리그 상위 2명이면 다음 등급, 브레이브 우승이면 챔피언**. 레벨 상한·목장 수용·땅 확장·슈퍼=중급/하이퍼=고급 프리배틀 해금. 수치는 `src/app/ranks.ts` `RANK_TABLE` 하나(레벨 20/30/40/50/65/100, 목장 6/9/12/15/18/18, 카지노 배팅 1/2/3/4/5/10천).
- 내가 결승에 없으면 CPU 결승만 자동으로 치르고 시상식은 열지 않는다. 플레이어 리그 소속은 `playerLeague()`가 `player.rank`를 읽으므로 승급 즉시 바뀐다(CPU 트레이너는 `startLeague` 고정).
- 검증: `league-award` 6 · `league-final-screen` 6 · `promotion-popup` 6 · `promotion-champion` 4 · `promotion-logic` 7. 캡처 `league-award-final.png`·`league-award-mvp-final.png`·`league-final-screen-final.png`·`promotion-popup-final.png`·`promotion-champion-final.png`.

### 탐험 (외출 > 탐험, 2026-10-24)
- **간단한 탐험(숲) 1일** 일반 85 · 레어 12 · 유니크 3% · 알 5% / **보통 탐험(동굴) 2일** 70 · 22 · 8% · 알 10% / **어려운 탐험(화산) 3일** 56 · 32 · 12% · 알 15%.
- 보낸 날을 1일로 세고 날짜가 바뀔 때마다 하루씩 줄어든다(2일에 어려운 탐험 → 5일 귀환). 한 번에 한 마리, **피로도 +20**(수분 보충으로 15/10/5), 탐험 중에는 `canParticipate`가 막는다.
- 귀환하면 등급 확률로 아이템 1개를 가방에 넣고, 알 확률이면 알도 함께 준다. 귀환 팝업에 아이템·알 카드(`src/ui/explorationReturnPopup.ts`).
- **업그레이드** (`src/app/explorationUpgrades.ts`): 탐사 장치 강화(레어 이상 +5/10/15%p, 레어 4 : 유니크 1, 10/20/30k) · 빠른 발걸음(날짜가 바뀔 때 즉시 귀환 +10/20/30%, 5/10/15k) · 수분 보충(피로도 증가 -5/-10/-15, 5/10/15k) · 냄새 탐지(알 +3/6/9%p, 5/10/15k).
- 코드: `src/app/exploration.ts`·`explorationUpgrades.ts`, `src/ui/explorationHub.ts`·`explorationReturnPopup.ts`, `src/main.ts` 날짜 전환 훅.
- 검증: `exploration-upgrade` 35 · `exploration-return` 15 · `exploration-tooltip-fix` 6. 캡처 `exploration-final.png`·`exploration-return-final.png`·`exploration-upgrade-final.png`·`exploration-tooltip-final.png`.

### 알 시스템 · 알 부화장 (2026-10-24)
- 탐험에서 얻은 알은 **가방 > 알** 탭에 쌓이고, 운영 ▸ **알 부화장**의 둥지에 넣으면 하나를 소모한다. **부화 3일**(온도 조절 LV.1/2 → 2일/1일), 둥지 1→3칸.
- 종·개체값·이로치는 **알을 넣을 때가 아니라 부화할 때** 뽑는다. 부화환경 조성 3V 70 · 4V 15 · 5V 10 · 6V 5% → LV.3 55/23/15/7%, **이로치 1/256**(사파리 1/512의 2배).
- 부화 팝업(`src/ui/eggHatchPopup.ts`) → 목장/박스에 추가. 2026-10-25부터 **알 부화장은 목장 화면의 탭이 아니라 운영 하위 메뉴의 별도 항목**이다(목장은 동물만, 부화장은 둥지·업그레이드만).
- 코드: `src/app/hatchery.ts`, `src/ui/hatcheryScreen.ts`·`eggHatchPopup.ts`·`bagScreen.ts`, `src/ui/homeMenu.ts`.
- 검증: `egg-hatch` 8 · `hatchery-ui` 27 · `manage-hatchery-split` 7. 캡처 `hatchery-final.png`·`egg-bag-final.png`·`egg-hatch-final.png`·`manage-hatchery-split-final.png`.

### 목장 (운영 > 목장, 2026-10-24)
- **기본 밀탱크 1마리**, 종별 최대 3마리. 다음 가격은 `5,000×(보유+1)`G → 밀탱크 기본 1마리 때문에 다음은 10,000G, 그다음 15,000G.
- **홀수 날(1·3·5…)** 에 한 번 생산하고, 받기 전에는 다음 생산을 하지 않는다(1개 대기). 오른쪽 아이콘 또는 머리 위 말풍선을 눌러 수령한다.
- 생산품: 밀탱크 `튼튼밀크`, 메리프 `푹신한털`, 폴리곤 `기술머신`. 동물은 포켓몬 개체가 아니고, 자리는 개발자 모드 목장 배치 좌표를 쓴다.
- 코드: `src/app/ranch.ts`, `src/ui/ranchScreen.ts`·`homeAlerts.ts`. 검증: `ranch-home` 12 · `ranch-ui` 17 · `ranch-bubble-view` 4. 캡처 `ranch-home-final.png`·`ranch-ui-final.png`·`ranch-bubble-final.png`.

### 친밀도 · 소모품 (2026-10-24)
- **친밀도 0~255**: 새 개체는 0, 기존 세이브 값 유지. 배틀 승리 +10 / 패배 -5(출전 개체, 무승부 0). 정보창에 수치 표시. 지하 투기장은 **친밀도 100 고정·표시하지 않음**. **메가진화는 친밀도 200 이상**이고, 모든 메가스톤 설명에 조건을 적었다.
- **소모품** (`src/app/consumables.ts`): 튼튼밀크 = 피로도 -20, 푹신한털 = 친밀도 +20, 기술머신 = 그 종 learnset 중 아직 안 배운 기술 1개(4칸이면 교체).
- 코드: `src/app/friendship.ts`·`consumables.ts`, `src/ui/consumablePanel.ts`·`monInfoPanel.ts`, `src/main.ts`(배틀 시작 친밀도 검사).
- 검증: `friendship-items` 15. 캡처 `bag-all-recent-final.png`.

### 배치 편집 · 프리배틀 맵 · PWA (2026-10-24)
- **배치 편집**: 개발자 모드에서 등급별(주니어~챔피언) 목장/카메라 범위, 96px 칸 동물 자리, 기존 설치 울타리·바닥 구조물, 설치 탭 **이동** 모드, 기본 카메라 위치를 저장한다(`public/assets/data/home_layout.json`). 플레이어 목장에서 드래그한 포켓몬 위치는 개체 id별 `localStorage(pbl-player-home-positions-v1)`에 남아 배틀·사파리·상자에 다녀와도 유지된다.
- **프리배틀 맵**: 개발자 모드 `프리배틀` 탭에서 맵을 여러 개 고른다. 0개면 선택 화면의 맵, 1개면 고정, 2개 이상이면 프리배틀 시작마다 무작위. `public/assets/data/free_battle_maps.json`.
- **오프라인/PWA**: `index.html`의 `#boot-loading`이 가장 먼저 덮고, `public/sw.js`가 첫 실행에 `index.html`·해시 JS/CSS·핵심 데이터/UI를 캐시한다. 페이지 이동은 network-first+캐시 fallback, `assets/`는 cache-first. 657MB 전체를 미리 받지 않고 방문/사용한 맵·스프라이트·음원만 런타임 캐시하며, 로그인·Supabase 동기화만 온라인 기능이다.
- **오디오**: BGM `시상식`(`award`), SFX `승급 팝업창`(`promotion`)·`탐험 복귀`(`exploration-return`)·`퇴원`(`discharge`)·`알 부화`(`egg-hatch`) 추가. 새 효과음은 파일을 올리기 전까지 무음.
- 검증: `home-layout-editor` 17 · `free-map-panel` 6 · `home-position-persist` 5 · `sound-sfx-new` 7 · `sound-popup-hooks` 5.

### 피로도 수치 변경 (2026-10-24)
- 배틀 **+10**, 아르바이트 **+10**, 훈련 **+5**, 탐험 **+20**. (2026-10-23의 20/20/10에서 내려갔다.)
- 포켓몬센터 회복은 **50 + 시설 LV×5**(최대 3마리·1턴), 입원은 부상 치료 + 기본 3턴(간호순 LV.4는 2턴)·턴 소모 없음. 입원 기간이 끝나면 `퇴원했습니다!` 팝업(`pendingNormalDischarges`), 조기 퇴원은 전용 팝업.
- 배틀 업그레이드에서 **중급·고급 해금 카드를 삭제**했다. 중급/고급은 슈퍼/하이퍼 승급으로만 열리고, 업그레이드에는 `효율적인 싸움`만 남는다.
- 검증: `fatigue-costs` 7 · `center-heal-batch` 6 · `early-discharge` 13 · `normal-discharge` 11 · `battle-hub-ui` 12. 캡처 `center-heal-scene-final.png`·`normal-discharge-final.png`·`early-discharge-final.png`.

### 2026-10-25 버그 수정
- **탐험 정보창**: 카드 `overflow:hidden`에 물음표 툴팁이 잘리던 문제 → 카드를 넘쳐 표시, 클릭·Enter로 고정/해제, 바깥 클릭·Esc·포커스 이동 시 닫힘.
- **목장 생산 말풍선**: 전용 레이어(`z-index:100000`)로 옮겨 울타리·다른 동물 위에 보이게 하고, `pointerdown preventDefault`를 없애 실제 클릭으로 수령된다.
- **가방**: 1200×690, 설명 14px 줄바꿈(말줄임 제거), 상단 탭 40px·17px. 기본 탭 `모두`·정렬 `최신순`.
- **포켓몬 정보**: `hospitalTurns > 0`이면 이름 옆에 분홍 `입원중` 태그.
- **사파리 초상화**: 스프라이트 로드 실패가 `artCache`에 null로 굳던 경로를 고쳐 실패 시 캐시를 지우고 3회+2회 재시도, 끝까지 실패할 때만 초상화. 현재 사파리 5마리 fallback 0.
- **친선전 잠금**: 일요일→월요일처럼 턴이 넘어간 직후 `refreshMatchDay()`를 불러 다른 탭에 다녀오지 않아도 외출 잠금이 즉시 풀린다.
- **회복 연출**: 회복 선택 후 `hospital.png` 배경 위 3초 진행 바, 닫아야 1턴이 넘어간다(훈련 결과창과 같은 전체 화면). 같은 날이면 센터, 날짜가 바뀌면 목장으로.
- **뉴스 초상화**: 300×300 정사각 프레임 + `object-fit: cover`(상단 기준).
- **운영 메뉴**: `알 부화장`을 목장 탭에서 빼고 운영 하위 메뉴로 옮겨 6칸이 됐다. `expanded_6` 패널을 기존 그림의 흰 줄을 복제해 만들고(늘리기 없음) `skyArt.ts`·서비스워커 캐시에 넣었다.
- **검증**: `exploration-tooltip-fix` 6 · `bag-all-recent` 9 · `mon-info-hospital` 5 · `news-portrait-square` 5 · `friendly-monday-unlock` 6 · `normal-discharge` 11 · `center-heal-scene` 14 · `home-position-persist` 5 · `safari-sprite-fallback` 전 항목 · `manage-hatchery-split` 7 · `typecheck`·`build`. 캡처 `*-final.png` 다수.

### 2026-10-25 HUD 바로가기 · 운영 메뉴 5칸
- **가방**: 왼쪽 위 설정 톱니바퀴(54px) 아래 10px, 가운데 맞춤으로 `backpack2.webp` 48px 아이콘. 누르면 가방이 열린다. `src/ui/devHomeScreen.ts` `createHudShortcuts`, `devHomeScreen.css`, `src/main.ts` `onOpenBag`.
- **일정**: HUD 왼쪽에 `calander.webp`를 두고 흰 부분에 `일정` 글자(17px)를 얹었다. 누르면 기존 `ScheduleScreen`이 열린다. `onOpenSchedule`.
- **운영 메뉴**: `일정`을 빼 5칸(순위표·뉴스·포켓몬센터·목장·알 부화장)이 됐고 `expanded_5` 패널을 쓴다.
- 두 아이콘은 **플레이어 목장에만** 만든다. 개발 홈은 커리어 세이브가 없어 열 대상이 없으므로 숨긴다.
- 검증: `hud-shortcuts` 13 · `home-menu` 23 · `manage-hatchery-split` 8. 캡처 `hud-shortcuts.png`·`home-menu.png`·`manage-hatchery-split.png`.

### 2026-10-25 전투 HUD 정리 · BGM 단일 재생
- 배틀 타이머 아래 흰색 조작 안내 문구(교체·R·Esc·F1 카메라 정보)를 `renderer.ts`에서 전부 제거했다(그리기 함수·`HELP_Y` 포함).
- 교체 실습 안내는 "**맵(필드)에 끌어다 놓아** 교체하세요"로 바꾸고, 교체가 감지되면 **기다리지 않고 즉시** 전투를 재개한다(3초 정지·성공 배너 제거).
- 교체 링 위 시간초/문구에 검정 테두리(`-webkit-text-stroke` + `paint-order`)를 넣어 가시성을 높였다.
- 기술 패널 윗줄의 특성 옆 작전명(`〔붙어서〕`) 표시를 없앴다(`movePanel`). VS 하단 오른쪽 `승리 보상 … G` 표시도 삭제(친선전 공용이라 튜토리얼·친선전·리그·결승 전부).
- 항복 버튼을 오른쪽 사이드바 위(132px)로 올리고 100×44px·18px로 키웠다(튜토리얼 배틀에서는 숨김).
- **일요일 잠금 확대**: `HOLIDAY_BLOCKED_MENUS`에 `battle` 추가로 배틀·외출 탭이 함께 흑백 잠금. 팝업 문구는 `일요일에는 배틀과 외출을 할 수 없습니다!`.
- `sound.playBgm`이 새 요청 때 이전 곡을 무조건 pause하고 `bgmToken`으로 경쟁 요청을 막는다. 새 카테고리에 파일이 없으면 이전 곡을 멈춘 채 침묵한다(홈 복귀·프리배틀에서 이전 BGM이 계속 나던 버그 수정, 배경음은 항상 하나 이하).
- 검증: `tutorial-battle` 23 · `tutorial-pick` 18 · `find-tactics-label` 5 · `holiday-block` 7 · `bgm-single` 5. 캡처 `검증기록/probe/tutorial-practice.png`·`tutorial-pick.png`·`holiday-block.png`·`bgm-single.png`.

### 2026-10-25 변화기 효과음 통일
- `SOUND_CATEGORIES`에 SFX **`변화기`**(id `status`)를 신설했다. 개발자 모드 `효과음 (SFX)` 탭에 카드가 생기고, 기본은 파일이 없어 **무음**이다.
- `sound.playMoveSfx(type, category)`가 `category === 'Status'`면 타입과 무관하게 `playSfx('status')` 하나만 쓴다. 배틀 시작 콜백이 `move.category`를 넘긴다. `src/app/sound.ts`·`src/main.ts`.
- 검증: `status-sfx` 5. 캡처 `검증기록/probe/status-sfx.png`.

### 2026-10-25 전투 튜토리얼 (새 세이브 1회)
- 계획: `자료/계획/전투 튜토리얼.txt`. 스타터 선택 직후 **짧은 페이드아웃/인**(`.tutorial-fade.is-fast`, 0.22s)으로 전환해 잡다한 화면이 비치지 않는다. **목장을 열지 않고** 어두운 `기본.png` 맵 배경 위에서 시험관 대화로 시작한다(브금 `league-battle`). 대사는 3페이지로, 마지막에 **"배틀은 포켓몬들에게 맡기는 식으로 진행되며, 트레이너는 교체에만 관여할 수 있습니다."**가 들어간다.
- 대사창: **1.3배**(`transform: scale(1.3)`, 실효 폭 1274px), **높이 고정 150px(실효 195px)**로 텍스트 줄 수와 무관하게 항상 같은 크기, 화면 아래(16px)에 붙임. 대사 **24px Galmuri9(얇게)**, `시험관` 이름표 왼쪽 위 **26px(2배)**, elete 캐릭터는 **테두리 없이** 대사창과 안 겹치게 창 위에 올리고(하단만 창 테두리에 닿음, `object-fit: contain`) 실측 **504px**, 오른쪽 아래에 위아래로 둥실거리는 노란 삼각형. 스타터의 `목장으로` 버튼은 **`다음으로`**로 바뀌었다(튜토리얼로 진행, 목장으로 가지 않음).
- 대여 6마리 VS에서 **3마리 선택** 후 출전(작전은 "[작전]을 설정해 줄 수도 있습니다" 안내만 하고 선택 사항). 3v3 단판은 **기본 맵**에서 진행하고 끝나면 원래 맵으로 되돌린다. 작전 팝업이 열리면 안내 배너는 숨고(`z-index` 1350 < 1400), 팝업을 가리지 않는다.
- 시험관은 **파이리/꼬부기/이상해씨**로 고정하되, **플레이어가 1번으로 고른 포켓몬에게 유리한 타입**을 리드로 낸다. 교체 안내는 플레이어 팀에서 그 리드에게 가장 유리한 벤치를 계산해 추천한다.
- **배틀 시작**: 처음부터 시간을 멈추지 않고 그대로 보여 주다가, **교체 가능해지는 순간** 멈추고 링 설명 → 교체 실습을 띄운다(그래픽이 안 보이고 효과음만 나던 문제 수정). 20초 안에 교체하지 않으면 풀어 주고, 그 전에 배틀이 끝나면 설명을 건너뛴다.
- **화면 노출 방지**: 인트로 대화가 끝나도 VS 화면을 붙일 때까지 어두운 `기본` 맵 backdrop을 유지하고 `screen.show()` 직후 같은 작업에서 걷는다. 그 사이 dev 배틀시뮬레이터가 0.몇 초 비치지 않는다(probe `noUncoveredFrame`).
- 결과는 승패와 무관하게 **71점 합격 고정** → 암전 → 목장 → 주니어 승급 팝업. 대여 5마리는 반납되어 스타터만 남고 `flags.tutorialDone`이 저장된다. 도중 종료 시 다음 접속엔 목장에서 시작(스킵).
- **대여 저장 안 함**: 대여 6마리는 메모리에만 두고 세이브에 쓰지 않는다. 튜토리얼 도중 앱을 꺼도 다시 접속하면 스타터 1마리만 남는다(예전에는 대여 5마리가 목장에 추가되던 버그).
- **무한 로딩 버그 수정**: 출전을 `switchScreen`(로딩 막)으로 감싸지 않는다. 막이 설명 창을 덮어 진행이 막히고 효과음만 들리던 문제가 없어졌다.
- 코드: `src/app/tutorial.ts`(대여·시험관 로스터), `src/ui/tutorialDialog.ts`·`.css`(대화창·가이드 배너·어두운 맵 배경), `src/ui/friendlyScreen.ts`(tutorial 옵션), `src/main.ts`(`runTutorial`·`runTutorialBattle`, `tutorialHold`, 맵 전환/복원). 에셋 `public/assets/ui/tutorial/elete.webp`.
- 검증: `tutorial-intro` 25 · `tutorial-pick` 17 · `tutorial-battle` 22(로딩 막 없음·쿨타임 후 설명·대여 미저장 포함) · `starter-flow` 34. 캡처 `검증기록/probe/tutorial-*.png` 5장.

### 2026-10-25 배틀 교체 쿨타임 링형
- 사이드바 맨 아래 교체 게이지를 **58px 원형 링**으로 교체했다. 84px 칸 안에서 링이 아래쪽에 오고, 남은 초(`4.6초`)는 **링 위 19px**에 표시한다.
- `교체 가능`이면 링이 초록으로 가득 차고 같은 자리에 **15px 금색 `교체 가능`** 텍스트. `교체 불가`는 빨간 링·텍스트.
- `src/ui/teamBar.ts`가 `--cd`(0~100)를 같이 넘기고, `index.html`의 `#stage .strip-cooldown`·`.strip-cd-bar` 규칙이 `conic-gradient` 링을 그린다. 기존 `.strip-cd-fill` 바는 링 모드에서 숨긴다.
- 검증: 왼쪽 4.6초·오른쪽 교체 가능 상태를 한 화면에 캡처. 링 58px, 텍스트 19px/15px 금색, 링 위 배치, 사이드바 안, `typecheck`·`build` 통과. 캡처 `검증기록/probe/switch-hud-ring.png`.

### 2026-10-25 개체별 작전 (커리어) · 선택 화면 [작전] 버튼
- **저장**: `OwnedPokemon.tactics?: Tactics`를 추가했다. `normalizeOwned()`가 없음·잘못된 값을 기본값(`맡김·맡김·보통`)으로 보정하고, `buildOfOwned()`가 `Build.tactics`로 넘긴다. `src/shared/types.ts`·`src/game/tactics.ts`·`src/app/career.ts`·`src/app/tacticsEdit.ts`.
- **포켓몬 목록**: 상세의 `기술 변경`·`도구를 건네준다` 아래에 **`작전`** 버튼을 넣었다. 모달에서 거리·기술 선택·태도를 고르고 `기본값으로`/`저장`할 수 있으며, 상세에 `작전: 붙어서 · 큰 기술 · 신중` 요약이 보인다. `src/ui/tacticsForm.ts`·`src/ui/pokemonListScreen.ts`·`src/main.ts`(`onChangeTactics`).
- **적용 범위**: 모든 커리어 배틀이 `main.ts`의 `pickOf()` → `buildOfOwned()`를 거치므로 프리배틀·친선전·타이틀매치·리그 결승에 자동 적용된다. 세 축이 모두 기본이면 예전과 똑같이 움직인다.
- **개발 선택 화면**: 각 `pick-card` 오른쪽 끝에 **`작전`** 버튼(`.pick-tactics-button`)을 달았다. 누르면 아래 작전 탭으로 이동하고, 고른 값은 그 팀원의 `Build.tactics`에 남아 탭·포켓몬을 바꿔도 유지된다. `src/ui/selectScreen.ts`·`index.html`.
- **프리배틀·타이틀매치·친선전/리그 출전 화면**: 카드 **안** 오른쪽 끝에 `[작전]`을 넣었다(카드를 `<div role=button>`으로 바꿔 중첩 버튼을 피함). 공용 팝업은 `src/ui/tacticsDialog.ts`이고 저장은 세이브에 남는다. 카드 글자는 버튼 폭만큼 줄어들며 말줄임되어 겹치지 않는다.
- **친선전/리그 화면 (2026-10-25)**: 트레이너 아이콘 88px을 화면 끝(20px)에 붙이고 이름을 옆에 30px로 키웠다. `[작전]`은 초상화 왼쪽 아래. 하단 `나가기` 제거, 게이지+`스쿼드 바꾸기`를 400px 카드 폭에 정렬(게이지 글자 12px), `오늘 출전할 수 있습니다` 숨김, `주니어 리그 리그` 중복 수정.
- 검증: `career-tactics` 11 · `select-tactics-button` 13 · `free-battle-tactics` 14 · `title-tactics` 11 · `friendly-screen` 39. 캡처 `career-tactics.png`·`select-tactics-button.png`·`free-battle-tactics.png`·`title-tactics.png`·`friendly-screen.png`.

### 검증 · 문서 정정
- 2026-10-25에 `home-menu` probe를 새 메뉴(포켓몬 3행·상점 도구·외출 4행·운영 5행)에 맞춰 갱신해 23검사가 통과한다. 이전의 "10건 실패" 부채는 없다.
- `fan-vanish.md`의 "현재 어느 기술에도 지정돼 있지 않다"는 2026-10-25에 틀린 내용이 됐다. `scripts/move-settings.json`에 fan 13종·vanish 4종이 배정돼 있어 문서도 함께 고쳤다.

## 이전 작업 (2026-10-21~24): 리그 6→3 출전 화면 · 봄·가을 친선전 · 경기일 · 운영 > 일정·순위표·뉴스

### 리그 CPU 시뮬레이션 + 날짜 전환 (2026-10-22, 리그 2단계 1/2)
- **픽스처**: 여름·겨울이 시작되면 5개 리그(주니어 8·슈퍼 8·하이퍼 12·마스터 12·브레이브 12명)의 7라운드 일정을 만든다. 경기일은 계절 **2·4·6·9·11·13·16일**, 라운드 순서대로 하루에 한 라운드. 12팀 리그는 11라운드 중 앞 7라운드.
- **날짜 전환**: 밤→다음 날(또는 21일 밤→다음 계절 1일)에 검은 페이드(인 0.56초·아웃 0.72초) + 중앙 두 줄(`여름` / `5일`)을 띄우고, 그 안에서 그날 CPU 경기만 실제 배틀 엔진 `Game.step()`으로 초고속 시뮬한다. 25경기 기준 **기본 단판** 워밍 후 약 **0.50초**, 첫날 **0.76초**(3판 2선 옵션은 워밍 0.93초·첫날 1.26초). CPU 시뮬은 화면에 그리지 않으므로 PNG·그림자 픽셀 측정을 빼고 `AnimData.xml` 메타만 읽는 헤드리스 스프라이트를 쓴다(`loadHeadlessSpriteSet`). 화면 배틀은 기존 `loadSpriteSet` 그대로.
- **경기 규칙**: CPU는 상대 로스터 6마리의 타입을 보고 공격·방어 상성이 가장 좋은 3마리를 고른다(선봉도 상성 순). Lv.50 상한, **3v3 단판이 기본**(3판 2선은 `format` 옵션), 양쪽 AI·도구·메가. 승 3 / 무 1 / 패 0, tiebreak 승점→승→무→패 적은 순→이름.
- **내 경기 제외**: 내 리그 픽스처에서 `player`가 낀 경기는 `played=false`로 남고 CPU 팀도 그 경기만큼 덜 치른다. 내 행은 **0-0-0 · 0점 · 변동 – · 최근 5 없음** + "내 경기는 직접 치면 반영됩니다" 안내.
- **순위표**: 5탭이 `standingsByLeague`를 읽는다(내 리그는 기존 `standings` 폴백). `previousRank`는 그날 라운드 시작 전 순위, `form`은 최근 5경기.
- **연결 지점**: 프리배틀·친선전·타이틀 매치·훈련·아르바이트·사파리 퇴장 등 날짜를 넘기는 모든 finish → 결과 [확인] → 날짜 전환 → 목장. (`advanceDayTransition` 하나로 모음)
- 코드: `src/app/leagueFixtures.ts`(픽스처·시즌 초기화), `src/app/leagueSim.ts`(헤드리스 시리즈·기록), `src/ui/dayTransition.ts`·`.css`, `src/shared/types.ts`(`LeagueFixture`·`standingsByLeague`·`fixturesByLeague`·`simulatedDays`), `src/app/standings.ts`(5리그 읽기), `src/main.ts`(`advanceDayTransition`·`buildCpuTeam`).
- 검증: `league-sim` 43검사 · `day-transition` 16검사 · `standings` 19검사 · `typecheck` · `build`. 캡처 `league-sim.png`, `day-transition.png`.

### 2026-10-23: 글씨 2배 · UI 재배치
- **본문/설명 24px**: `var(--font-text)` 설명·본문과 표/라벨 핵심 글씨를 최소 24px로 (82개 선택자). 아주 작은 보조 글씨는 최소 12px, **제목·버튼은 기존 크기 유지**. `src/ui/fontScale.css` 하나로 모았다.
- **패널 확대/스크롤**: 일반 스카이 940~1040px, 뉴스 1040×650, 뉴스 목록 1120×650, 순위표 1200×700, 일정 1240×680. 풋터는 sticky로 패널 안에 남긴다.
- **순위표**: 표 글씨는 18px로 살짝 줄여 8행이 모두 보이게 하고, 탭은 20px·나가기 버튼은 2배(60px)로 키웠다. 최근 5경기의 W/D/L 알파벳은 빼고 색 점만 남겼다. 라운드/승점 줄과 제목이 탭에 가리지 않게 헤더 간격을 늘렸다.
- **일정**: 헤더 메타(1년차·계절/3주·21일/오늘)를 분리하고 보드를 아래로 내렸다. `WEEK 2`·`WEEK 3`은 한 줄 고정, 경기 이름은 두 줄로 나눠 자르지 않는다. 범례는 하단, 나가기는 2배.
- **트레이닝**: 이름 24px > 레벨 18px로 바꿔 위계를 바로잡고, 날씨 배너를 세로 3줄로 풀었다. 투자 화면 라벨/수치/버튼 간격도 24px 글씨에 맞게 넓혔다. 2/3마리 박스는 이름>레벨, 300×330/206×330 유지.
- 새 파일: `src/ui/fontScale.css`. 캡처: `training-upgrade-screen.png`, `news-weekly.png`, `standings.png`, `schedule-spring.png`, `free-tiers.png`, `multi-training-2-actual.png`, `multi-training-3-actual.png`, `training-upgrade-button.png`.

### 2026-10-23: 친선전 토요일 · 리그 화목토 · 일요일 휴일
- **친선전**: 봄·가을 1·2·3주차 **토요일(6·13·20일)** 낮·황혼. `schedule.ts` 일정, 농장 경기 버튼, 친선전 화면 날짜, 뉴스 문구 모두 토요일로 통일.
- **리그**: 화·목·토 7라운드 **2·4·6·9·11·13·16일** + 결승 20일(토)·시상 21일(일). 경기 형식 상수 `LEAGUE_MATCH_FORMAT='best-of-3'`·`LEAGUE_FINAL_FORMAT='best-of-5'`(2026-10-23), CPU `SeriesFormat`에 `best-of-5` 지원. 내 리그 경기 진행 UI는 이때까지 없었고 **2026-10-24에 자동 시뮬+결승으로 들어갔다**(위 새 절). `LEAGUE_MATCH_DAYS`·`LEAGUE_ROUND_DAYS`·CPU 시뮬 트리거 모두 변경.
- **빨강**: 달력과 오른쪽 위 HUD의 빨간 요일은 **일요일만**. 토요일은 일반 색. 달력 범례 "빨강 = 일요일".
- **일요일 외출 잠금**: `isHoliday`면 외출 버튼만 흑백(`is-blocked`)으로 잠그고, 누르면 **"휴일에는 외출을 할 수 없습니다!"** 팝업. 훈련·배틀은 일요일에 열려 있다. 턴은 소모하지 않는다.
- **일정 글씨**: 경기 이름이 칸을 넘지 않게 20px로 살짝 줄이고 두 줄 유지.
- 검증: `holiday` 14검사(일요일 HUD 빨강·외출 흑백·팝업 문구·달력 일요일 3칸·토요일 비빨강·턴 없음), `schedule-spring` 17·`schedule-summer` 17·`match-day` 19·`friendly-screen` 26·`friendly-result` 18·`game-time` 24·`league-sim` 43. 캡처 `holiday.png`, `schedule-spring.png`, `schedule-summer.png`.

### 2026-10-23: 피로도 · 부상 시스템
- **피로도**: 0~100. 배틀(3판2선도 1회) +20, 아르바이트 +20, 훈련 선택 N마리 각각 +10. 100이면 그 포켓몬만 배틀·훈련·아르바이트 선택이 잠긴다(다른 포켓몬은 가능). **2026-10-23부터 운영 > 포켓몬센터에서 회복(1턴)·입원(턴 없음)**할 수 있다(아래).
- **단계**: <20 흰색 부상 3%, 20+ 노랑 5%, 50+ 주황 8%, 80+ 빨강 15%, 100 행동불가.
- **부상 판정**: 행동 완료 후 참여 포켓몬마다, **행동 전** 피로도 단계 확률로 1회. 종류별 1회까지(다리·머리·몸통·등·팔·허리).
- **부상 효과**: 전투 시작부터 끝까지 다리=스피드, 머리=특공, 몸통=방어, 등=특방, 팔=공격 **-2랭크** / 허리=전투 최대 HP **-20%**. 정보창 기본 능력치는 그대로, 부상 배지만 표시.
- **UI**: 정보창에 경험치·피로도 게이지를 가운데 정렬(피로도 아래, 왼쪽 라벨·부상 확률). 박스 칸에 얇은 피로도 바 + 반창고 배지. 부상 포켓몬은 머리 위 반창고 말풍선, 홈 오른쪽 반창고 알림, 클릭 시 부상 팝업(확인하면 말풍선만 내려가고 오른쪽 알림은 유지).
- 코드: `src/app/fatigue.ts`, `src/ui/injuryPopup.ts`·`.css`, `monInfoPanel`·`boxScreen`·`homeAlerts`·`devHomeScreen`·`evolution`·main 액션 훅, `game/pokemon`·`game/game`의 전투 랭크/HP 보정.
- 검증: `fatigue` **22검사**(단계·중첩·100 잠금·정보창 게이지/배지·박스 바·말풍선/알림/팝업) + 기존 `training` 69·`parttime` 41·`news-weekly` 38·`league-sim` 43 통과. 캡처 `fatigue-info.png`.

### 2026-10-23: 리그별 맵 설정
- 개발자 모드 **리그 설정** 탭 상단에 `주니어/슈퍼/하이퍼/마스터/브레이브 맵` 셀렉트 5개를 추가했다. 맵 목록은 `public/assets/map/maps.json`을 `loadMaps()`로 읽어 채운다.
- `LeagueSettings.maps: Record<LeagueId, string>`에 저장하고, 빈 값은 **현재 맵**을 쓴다. 편집기 [저장]이면 `scripts/league-settings.json`과 `public/assets/data/leagues.json`에 함께 기록된다.
- 기존 `leagues.json`에 `maps`가 없으면 자동으로 빈 값 5개로 맞춘다(`normalizeLeagueSettings`).
- 검증: `league-maps` 8검사 — 셀렉트 5개·기본 옵션·맵 목록·변경 dirty·저장/복원·파일 반영. 캡처 `league-maps.png`.

### 2026-10-23: 포켓몬센터 · 아르바이트/사파리/배틀 업그레이드 · 배틀 팝업
- **포켓몬센터** (`src/app/center.ts`, `src/ui/centerScreen.ts`·`.css`): 운영 ▸ 포켓몬센터. **회복/입원 카드(큰 정사각 그림 + 가운데 이름 + 설명) 중 하나를 누른 뒤, 다음 화면에서 포켓몬을 고른다.** 회복은 1턴, 입원은 턴 없이 3턴 뒤 퇴원(`advanceTime`은 회복에만).
  - 카드 설명: 회복 `포켓몬의 피로도를 회복합니다.` / 입원 `포켓몬의 부상을 치료합니다.` 이전 화면으로 [돌아가기].
  - **회복**: 피로도 `80 + 시설 LV×5` 회복(80/85/90/95). 시설 LV.1~3 5,000/10,000/15,000G.
  - **입원**: 부상을 모두 치료하고 3턴 입원(간호순 LV.4는 2턴). 간호순 LV.1~4 5,000/10,000/20,000/30,000G, 즉시 퇴원 10/20/30/35%. 입원 중에는 `canParticipate`가 막고, 화면에는 `입원 N턴`으로 이유를 보여 준다. `advanceTime`이 플레이어 행동마다 `tickHospital`을 호출하며 **매 턴 즉시 퇴원 판정** 후 1턴 감소.
- **아르바이트 업그레이드** (`src/app/partTimeUpgrades.ts`, `src/ui/partTimeScreen.ts`): 경력 시급 +10/20/30%(5/10/15k), 기술 성공률 +5/10/15%p(5/10/15k), 노하우 피로도 -5/-10/-15(10/20/30k). **우대 타입은 성공률이 아니라 시급 +20%**로 바뀌었고, 시급은 `기본 × (1 + 우대 0.2 + 경력 0.1/0.2/0.3) × 경제 배율` 합산이다. 성공률은 `기술` 보너스만 더한다.
- **사파리 업그레이드** (`src/app/safariUpgrades.ts`, `src/ui/upgradeDialog.ts`): 기본 **몬스터볼 3개·모든 맵 5마리**. 볼 증량 +1/+2/+3(5/10/15k), 볼 등급 슈퍼볼 15k·하이퍼볼 30k(현재는 그 등급 볼 하나를 쓴다), 서식지 +1/+2/+3(5/10/15k), 친화력 도주 -5/-10/-15%p(5/10/15k). 로비 풋터 [업그레이드] → 공용 `UpgradeDialog`.
  - 카드가 2배 글씨로 넘쳐 5×2가 스크롤되던 것을 **썸네일 3:1·설명 18px·이름 21px**로 줄여 10장이 스크롤 없이 들어간다.
- **배틀 팝업** (`src/ui/battleHub.ts`·`.css`): 홈 **배틀**을 누르면 하위 메뉴 대신 바로 팝업. **프리배틀·타이틀매치 카드(큰 정사각 그림 + 가운데 이름, 설명 없음)** 를 가로로 나란히 두고, [업그레이드] 탭에서 중급 해금 10,000G·고급 해금 20,000G·효율적인 싸움 EXP +10/20/30%(10/20/30k)·체력 배분 피로도 -5/-10/-15(10/20/30k)를 산다. 두 팝업 모두 공용 `choiceCards.css`(아이보리 판·흰 카드·둥근 그림·가운데 정렬)를 쓴다. 로비의 잠긴 중급/고급은 흑백·비활성 + 제목에 해금 가격, 배틀 EXP는 `applyBattleResult(..., mult)`, 피로도는 `battleFatigueCost`로 적용한다.
- **턴 아이콘·Tab 차단(2026-10-23)**: `public/assets/ui/icons/timer-icon.png` 모래시계를 **회복·프리배틀·타이틀매치** 글자 앞에 붙였다(입원 제외). Tab 키는 입력칸이 아니면 `preventDefault`+blur로 버튼 포커스/선택을 막는다.
- **개발자 모드 그림 탭**: `포켓몬센터`(`center:heal`·`center:hospital` → `ui/center/*.png`), `배틀`(`battle:free`·`battle:title` → `ui/battle/*.png`). 드래그/클릭 → PNG 변환 → `POST /__dev/ui-image`가 `자료/ui`와 `public/assets/ui`에 같이 쓰고, 삭제도 지원. 화면은 `ASSET_BASE`를 쓴다.
- 검증: `parttime` 43검사(우대 시급·기술 성공률·확률), `safari` 64검사(5마리·3볼·5×2 무스크롤), `safari-catch` 50검사(슈퍼볼 1종·3개), `economy-parttime` 12검사(×1.8 시급), `home-menu` 23검사(배틀 직결), `battle-hub-ui` 11검사(카드 2·이름 가운데·정사각 그림·모래시계·업그레이드), `center-ui` 18검사(2단계·회복/입원·회복 1턴·입원 무턴·회복 아이콘/입원 아이콘 없음)·`center-turn` 5검사(밤→다음 날·팝업 닫힘), `fatigue` 22·`holiday` 14, `typecheck`·`build`. 캡처 `battle-cards.png`, `battle-upgrade.png`, `battle-lobby-lock.png`, `center-cards.png`, `center-heal-detail.png`, `center-upgrade.png`, `parttime-upgrade.png`, `safari-upgrade.png`, `safari-lobby-now.png`, `dev-center-images.png`.

### 2026-10-23: 첫 시작 캐릭터 선택 (남주/여주)
- 세이브가 없을 때 로그인 뒤 **스타팅 선택 전**에 `src/ui/characterSelectScreen.ts`가 뜬다. 로그인 배경 위에 **"당신은 어느 쪽?"**을 가운데 큰 글씨로 띄우고, `자료/캐릭터`의 남주/여주 전신도트를 왼쪽·오른쪽에 그림 버튼으로 둔다(별도 버튼 없음). 사용자가 고른 **A 대칭형**(전신도트 height 56vh(0.7배)로 조정).
- 그림을 누르면 그 캐릭터만 가운데에 크게 보이고 **"이쪽을 선택하시겠습니까?"** + `예`/`아니오`. `아니오`는 선택 화면으로, `예`는 **"당신의 이름은?"** 이름 입력(최대 12자)으로.
- 이름 입력 후 `확인` → **"이 이름이 맞습니까?"** + `예`/`아니오`. `아니오`는 이름 입력으로 돌아가고, `예`면 **기존 로딩 막**을 먼저 덮고 스타팅 선택으로 넘어간다(로그인 화면이 비치지 않음). 입력한 이름이 세이브의 `player.name`이 된다(로그인 이름은 기본값).
- 고른 값은 `CareerPlayer.portrait('male'|'female')`에 저장. 친선전·순위표의 플레이어 트레이너 그림은 `ui/character/<portrait>-portrait.png`(남주/여주 초상화)를 쓰고, 옛 세이브만 로그인 프로필 그림으로 돌아간다.
- 에셋: `public/assets/ui/character/{male,female}-full.png`·`{male,female}-portrait.png`.
- 검증: `character-select` **15검사**(표시·제목·그림 2·확인 문구·아니오 복귀·이름 입력/확인/복귀·로딩 막·예→스타팅·reveal·목장·portrait·player.name), 캡처 `character-select.png`·`character-confirm.png`·`character-name.png`·`character-name-confirm.png`·후보 `character-layout-a/b/c.png`, `typecheck`·`build`.

### 2026-10-24: 연결의끈·진화 아이템 가격/등급
- 나무열매 전체 **일반 2,000G**, 특정 포켓몬 진화 아이템 **레어 5,000G**, 실크스카프류 18종 **일반 3,000G**, 메가스톤 **유니크 15,000G**.
- **연결의끈**을 아이템 데이터·아이콘에 추가하고, 윤겔라/근육몬/데구리/고우스트를 각각 후딘/괴력몬/딱구리/팬텀으로 진화시킨다(진화 시 끈 소모).
- 검증: 4종 진화 대상/아이템 소모, 진화 아이템 레어5000·열매 일반2000·타입 강화 일반3000, `typecheck`·`build`.

### 2026-10-24: 뉴스 플레이어 이름/아이콘
- 리그 참가 뉴스(정규 리그 시작, 경기 기록 없음)의 제목·본문을 `직접 지은 이름`으로 쓰고, 이미지도 `ui/character/<portrait>-portrait.png`(남주/여주 초상화)로 바꿨다.
- 다른 리그·챔피언·순위 뉴스의 `플레이어` 표현도 모두 `career.player.name`으로 교체.
- `fallbackImage` 대신 플레이어 초상화를 직접 쓰고 `portrait:true`로 정사각 표시.

### 2026-10-24: 포켓몬 목록 (A안)
- 홈 `포켓몬 > 포켓몬 목록`: A안(왼쪽 목록 + 오른쪽 상세). 목장 포켓몬을 고르면 박스 정보창과 같은 **경험치·피로도 게이지·육각형 능력치·기술 4칸·특성 설명**을 흰 판으로 보여 준다.
- 각 카드 왼쪽 위 **☆/★ 즐겨찾기** 버튼(title '즐겨찾기'). 즐겨찾기는 `OwnedPokemon.favorite`에 저장되고, `partyMons`가 즐겨찾기를 앞으로 정렬해 모든 선택 화면 최상단에 노출한다.
- [기술 변경]: 배웠던 기술(`learnedMoves`) 목록에서 골라 4칸을 교체. 기술칸은 **드래그 앤 드롭으로 순서 변경**(`setOwnedMoves`, PP도 함께 이동).
- [도구를 건네준다]: 가방 도구 목록에서 골라 목장 포켓몬에게 지니게 한다. 기존 도구는 가방으로 반환.
- 상세 재배치: 초상화·이름/레벨/성격을 왼쪽, **경험치·피로도 바**를 그 오른쪽에 두고, 기술 4칸은 왼쪽에 좁게, **[기술 변경]·[도구를 건네준다]**는 기술칸 오른쪽에 세로로 배치.
- 타입/성격 아래에 **지닌 도구 아이콘+이름**을 표시하고, 설명은 마우스 오버 `title` 팝업으로만 보여 준다.
- 피로도 게이지 옆에 **부상확률 %**를 표시(정보창·센터 공통). 후보 `pokemon-list-layout-a/b/c.png`, 적용 `pokemon-list-final.png`.
- `typecheck`·`build`.

### 2026-10-24: 가방·상점 도구
- 홈 `포켓몬 > 가방`: **A안 2열 목록**, 분류 탭(배틀/진화/나무열매/메가스톤), 정렬(최신순/가격순/가나다순). 보유 수량·상점가, [지니게 한다]·[판매] 버튼. 판매는 확인 팝업(`ㅇㅇ을 ㅇㅇG에 판매할까요?` 예/아니오) 후 `floor(상점가/2)`.
- [지니게 한다] → 목장 포켓몬 목록에서 선택, 아이템을 지니게 하고 기존 도구는 가방으로 반환.
- 홈 `상점 > 도구`: **B안 2열 목록**, 탭 배틀/진화/나무열매/메가스톤, 정렬 가격순/가나다순. 메가스톤 가격순은 **도감번호순**. 구매 시 돈 차감 → 가방에 수량 추가.
- 가방 데이터: `CareerSaveV1.inventory`(id→수량)·`inventoryOrder`(최신순). 상점 구매/판매는 `src/app/inventory.ts`.
- 후보 스크린샷 `bag-layout-a/b/c.png`, `shop-layout-a/b/c.png`; 적용 `bag-final.png`·`shop-final.png`.
- `typecheck`·`build`.

### 2026-10-24: 개발자 아이템 판매가 탭
- 개발자 설정에 **아이템** 탭 신설. 하위 탭 **일반 도구 / 나무열매 / 메가스톤**으로 분류하고, 메가스톤은 별도 하위 탭에서 92종을 따로 본다.
- 몬스터볼류 25종은 개발자 아이템 목록·가격/등급 파일에서 제외한다.
- 각 아이템 가격을 0~10,000,000G로 입력, 0은 판매 안 함. 이름 검색 지원. **등급(일반/레어/유니크)** 배지를 고를 수 있고 일반=흰색·레어=파랑·유니크=노랑.
- 메가스톤 92종은 기본 **유니크·15,000G**, 진화 아이템은 **레어·5,000G**, 나무열매는 **일반·2,000G**, 실크스카프류 18종은 **일반·3,000G**로 기본값을 기록한다.
- **연결의끈** 신설: `특정한 포켓몬을 진화시킨다.` 윤겔라→후딘, 근육몬→괴력몬, 데구리→딱구리, 고우스트→팬텀. 진화 시 연결의끈을 소모한다. 아이콘 `public/assets/item/linkingcord.png`.
- [저장] → `scripts/item-prices.json`과 `public/assets/data/item_prices.json`에 저장 (`POST /__dev/item-prices`). 상점 화면은 추후 이 가격을 읽는다.
- 검증: 일반 도구 172행(몬스터볼류 25종 제외)·메가스톤 92행·기본 유니크/15000, 저장 1234G 테스트 후 파일 초기화, `typecheck`·`build`.

### 2026-10-24: 접촉·설치기 피해 배율 보정
- 피해 배율이 **0.19 → 0.5**로 오른 만큼, 그때 그대로 두었던 접촉·설치기 피해도 **×0.5/0.19(약 2.63배)**로 맞췄다.
- 울퉁불퉁멧·까칠한피부·철가시(contact chip) = `1/48 × 2.63 ≈ 5.48%`.
- 스텔스록·압정은 `hazardScale`에 같은 배율을 적용: 기존 유효 10% → **26.3%** (중립 기준, 상성 배수는 그대로).
- AI의 설치기 가치·기술 설명·개발자 피해 수치도 같은 STATS 값을 읽으므로 함께 반영된다.
- `typecheck`·`build`.

### 2026-10-24: 앙코르 수정 (10초·쿨타임 단축)
- `STATS.encoreTicks`와 `public/assets/data/durations.json`/`scripts/duration-settings.json`을 **300틱(10초)**으로 조정.
- 앙코르에 걸린 기술을 기술 id로 비교해 **그 기술은 사용 가능**하게 하고, 다른 기술만 막는다.
- 앙코르 대상 기술은 걸리는 순간 이미 돌던 쿨타임을 `lockCooldownScale(0.5)`로 줄이고, 이후 사용 쿨타임도 0.5배(스카프처럼)로 계산한다.
- 검증: `new-moves` Encore 검사(ticks 300·cooldown 1000→500·대상 사용 가능·다른 기술 차단), `typecheck`·`build`.

### 2026-10-24: 센터 회복 홈 반영 · 백그라운드 무음 · 항복
- 포켓몬센터 회복/입원 뒤 `home.refreshPartners(partyMons(...))`로 목장 포켓몬을 다시 세워 **홈 UI 피로도가 즉시 갱신**된다.
- `visibilitychange`/`pagehide`에서 `sound.suspendAll()`, 복귀 시 `resumeAll()` — 모바일 홈 버튼으로 백그라운드에 가면 BGM·효과음·울음소리가 모두 멈추고, 돌아오면 BGM만 이어진다.
- 배틀 우측 상단(오른쪽 HUD·사이드바 아래) **[항복]** 버튼. 누르면 `정말로 항복하시겠습니까?` + 예/아니오. 예 → `game.surrender()`(플레이어 패배). 팝업 중 승부가 나면 AbortSignal로 팝업을 강제로 닫고 결과 표시.
- 검증: `center-ui` 19검사(`homeFatigue` 포함), 항복 확인/취소/패배·버튼 영역, `typecheck`·`build`.

### 2026-10-24: 배틀 선택/로비 BGM 3종 추가
- 기존 `리그 배틀 중`·`프리배틀 중`·`결승전 배틀 중`은 **실제 배틀 씬** BGM으로 유지.
- 새 `리그 배틀 배틀중`(`league-battle-select`), `프리배틀 배틀중`(`free-battle-select`), `결승전 배틀 배틀중`(`final-battle-select`)은 **포켓몬 선택/로비** BGM.
- 훅: 프리배틀 로비 → `free-battle-select`, 실제 배틀 → `free-battle`; 친선전 선택 → `league-battle-select`, 실제 배틀 → `league-battle`. 결승전 항목은 결승전 화면 연결 준비.
- 배경음 탭 18종. `typecheck`·`build`.

### 2026-10-24: 사파리 볼 흔들림/멈춤 · 이로치 출현 효과음
- 효과음 탭에 `볼 흔들림`(`ball-shake`), `볼 멈춤`(`ball-stop`) 추가. 흔들림마다 `ball-shake`, 흔들림이 끝나면 `ball-stop` 1회.
- 기존 `이로치`(`shiny`) 카테고리를 사파리 맵 입장 시 **이로치가 출현했을 때 1회** 재생.
- 효과음 탭 18종. `safari-catch` 50검사, `typecheck`·`build`.

### 2026-10-24: 배틀 효과음 동시재생 · 볼 등장/회수 효과음
- 배틀 중 기술효과음(`playMoveSfx`)은 큐에 넣지 않고 **매 발동마다 새 Audio 로 동시 재생**한다.
- 효과음 탭에 `볼에서 나올 때`(`ball-open`), `볼로 들어갈 때`(`ball-return`) 카테고리를 추가했다.
- `Game`의 교체 연출 `swap`이 **wait 가 끝나 실제로 시작되는 순간** `onBall('release'|'recall')`을 호출한다. 시작 시 양쪽 방출, 교체 시 회수→방출, 기절 후 재등장 시 방출. demo(CPU)는 무음.
- 효과음 탭 16종, 기술효과음 탭 18종. 검증: `casino` 45검사, `typecheck`·`build`.

### 2026-10-24: 기술효과음 (18타입) 개발자 탭
- 개발자 설정에 **기술효과음** 탭을 새로 만들었다(기존 효과음 목록과 분리). 18타입 카드마다 드래그/클릭 업로드·여러 파일 랜덤·개별 볼륨·미리듣기/삭제.
- 업로드는 `POST /__dev/audio` kind `move`, 경로 `public/assets/audio/move/<type>/`. manifest 키 `move:<type>`.
- 재생 시점은 **시전 시작(act 이전)이 아니라 실제 발동 `act` 이벤트**다. `Game.onMove` → `sound.playMoveSfx(move.type)`. CPU demo에서는 재생하지 않는다.
- 검증: `기술효과음` 탭 18카드, 업로드 200(move/fire), `typecheck`·`build`.

### 2026-10-24: 포켓몬 울음소리 자동 매칭
- 개발자 효과음 탭의 `포켓몬 울음소리` 항목은 삭제했다. 울음소리는 설정의 울음소리 볼륨만 쓴다.
- `npm run cries`(`scripts/pokemon-cries.mjs`)가 `자료/sound/PokemonCries/*.wav`를 `public/assets/audio/cries/`로 복사하고, `roster.json`의 `dataId`와 파일명을 맞춰 `public/assets/audio/cries.json`을 만든다. 지역폼·메가 등은 가장 긴 기본 종 울음소리로 대체한다.
- 868개 파일 / 859종 매칭. 파일이 없는 224종(토게피·9세대 일부 등)은 조용히 넘어간다.
- `Game`의 `onEntry` 콜백으로 **배틀 시작 시 양쪽 등장**과 **교체·강제교체·기절 후 재등장** 때만 재생한다. 울음소리는 겹치지 않게 큐로 순서 재생. CPU 헤드리스 시뮬(demo)에서는 재생하지 않는다.
- 검증: cries.json 200·859종, bulbasaur.wav 200, `typecheck`·`build`.

### 2026-10-24: 카지노(지하투기장) 카드 밀림 수정
- 카드의 **특성·도구 설명 영역만** 남는 높이에 맞춰 스크롤한다. 내용이 카드 UI 안에 들어오면 스크롤바가 뜨지 않고 전부 보이며, 넘칠 때만 스크롤된다.
- 육각형 능력치를 **2개씩 3줄**(HP·공격 / 방어·특공 / 특방·스피드)로 바꿔 세로 공간을 줄였다. 능력치·기술·팀 선택은 카드 아래에 고정.
- 특성·도구 설명을 같은 크기 **16.8px(기존 1.2배)**로 키웠다. 도구 이름 18px·아이콘 26px.
- 게임 전체 스크롤바를 스타팅 화면과 같은 **10px 라운드 블루 썸**으로 통일(스크롤이 필요할 때만 표시).
- 검증: `casino` **45검사**(cardsInfo·pickFits·startFits·descScroll 포함), 캡처 `arena-layout.png`, `typecheck`·`build`.

### 2026-10-23: 사운드 시스템 · 개발자 배경음/효과음 · 로그인 사운드 설정
- `src/app/sound.ts`: 카테고리별 BGM/SFX, `public/assets/audio/manifest.json`, 여러 파일이면 **랜덤 재생**. 전역 볼륨(`pbl-audio-settings`) × 카테고리 볼륨(`pbl-audio-mix`). 울음소리는 별도 PokemonCries 자동 매칭으로 재생한다.
- 개발자 설정에 **배경음/효과음/기술효과음 탭**: 카테고리 카드마다 드래그/클릭 업로드(여러 개), 파일 목록·미리듣기·삭제, 개별 볼륨 슬라이더. 업로드는 `POST /__dev/audio`가 `public/assets/audio/<kind>/<category>/`와 manifest를 갱신.
- 카테고리: BGM 로그인·홈·센터·사파리·훈련·아르바이트·지하투기장·**프리배틀 중·타이틀매치 탭·타이틀매치 배틀 중·리그 포켓몬 선택·리그 배틀 중·결승전 포켓몬 선택·결승전 배틀 중**·승리 / SFX 클릭·회복·레벨업·성공·대성공·실패·패배·구매·포획·볼·도망·이로치·부상·턴.
- 로그인 왼쪽 위 톱니 → **사운드 설정만**(배경음/효과음/울음소리 0~100). 홈 설정 팝업은 같은 슬라이더 + 타이틀/세이브 초기화.
- 재생 연결: 로그인·홈·센터·사파리·훈련·아르바이트·투기장·타이틀·배틀 BGM, 회복/레벨업/성공/대성공/실패/패배/포획/도망/부상/턴/클릭 SFX. 음원이 없으면 조용히 넘어간다.
- 검증: `sound-dev` 6검사(탭·15 BGM 카드·볼륨·드롭존), `login-settings` 5검사(사운드만·타이틀/초기화 없음), 업로드 200·manifest 1파일 확인 후 테스트 파일 삭제. 캡처 `dev-bgm-panel.png`·`dev-sfx-panel.png`·`login-sound-settings.png`, `typecheck`·`build`.

### 2026-10-23: 홈 설정 팝업 (톱니바퀴)
- 홈 왼쪽 위 모서리에 `gear.png`(→ `public/assets/ui/home/gear.png`) 버튼. 기존 '세이브 초기화 후 타이틀로' 버튼은 없애고 설정 안으로 옮겼다.
- 설정 팝업: **배경음·효과음·울음소리** 0~100 슬라이더 + 옆 숫자. 값은 사운드 매니저에 연결되고 localStorage에도 보관된다. 아래 `타이틀로`(세이브 유지, 로그인/타이틀로), 맨 아래 `세이브 초기화`.
- 세이브 초기화는 **두 번 확인**: '세이브를 초기화하면 다시 되돌릴 수 없습니다. 정말로 하시겠습니까?' → '세이브 초기화에 동의하십니까?' 둘 다 `예`여야 삭제·타이틀. `아니오`면 설정 유지.
- 검증: `settings` 9검사(톱니·슬라이더 3·0~100·문구·예/아니오·두 번째 확인·취소 유지), 캡처 `settings-popup.png`·`settings-confirm.png`, `typecheck`·`build`.

### 2026-10-23: 박스 게이지·스크롤바 통일·타입 알약·A/C 레이아웃
- 박스 아이콘 아래 피로도 게이지(`.box-fatigue`)를 없앴다. 정보창에서만 피로도를 본다.
- 게임 내 스크롤바는 **스타팅 화면의 네이티브 기본 모양**으로 통일한다(2026-10-23부터). CSS `scrollbar-width`·`scrollbar-color`·`::-webkit-scrollbar` 커스텀을 지웠고, 앞으로도 스크롤바를 꾸미지 않는다. 의도적으로 숨긴 스테이지/타이틀 목록만 예외.
- **아르바이트 A안**: 4×2 카드(2026-10-23 이름 19px·타입 13px·가격 15px로 확대). `우대` 라벨 아래에 타입 알약, 가격 아래에 `×n 상승/÷n 하락`. 타입은 **타입색 둥근 테두리 + 타입 아이콘 + 이름**(전기·강철·불꽃 등). 모든 7장이 스크롤 없이 들어간다.
- **사파리존 C안**: 3열 큰 그림 + **글씨 1.5배**(이름 24px·타입 알약 15px·설명 15px·수 15px), 10장은 스크롤. 사파리 타입도 타입색 테두리+아이콘 알약으로 바꿨다.
- 검증: `parttime` **47검사**(타입이 우대 아래·배율이 가격 아래·스크롤 없음 포함), `safari` **65검사**(3열·스크롤·타입 알약). 캡처 `parttime-layout-a-final.png`, `safari-layout-c-final.png`, `safari-layout-a/b/c.png`, `box-no-gauge.png`.

### 2026-10-23: 1일 시작 · 순위표 문구 · 박스 나가기 · 외출 잠금 버그
- 새 세이브는 **봄 1일(월) 낮**부터 시작한다. 옛 0일 세이브는 불러올 때 1일로 옮겨 HUD에 '0일'이 남지 않는다. 0일이 일요일이라 첫날부터 외출이 잠기던 버그도 사라진다.
- 순위표의 `아직 이 리그 경기가 없습니다…`·`내 경기는 직접 치면 반영됩니다` 안내문을 뺐다.
- 박스 오른쪽 위 닫기 버튼을 순위표 '나가기'와 같은 **흰 알약(999px)**으로 바꾸고, UI와 겹치지 않게 **42px(2배의 0.7배)**로 줄였다. 글자는 '나가기'.
- 검증: `day1-outing`(1일·외출 열림·사파리 입장), `owned-data` 19(봄 1일 HUD), `standings` 19(안내문 제거), `box-close.png`. `typecheck`·`build`.

### 2026-10-23: 훈련장 업그레이드
- 훈련 팝업 풋터의 **[업그레이드]**(일반 스카이 버튼과 같은 높이 59px) → 레이아웃 **B**(왼쪽 시설 3개 세로 목록 + 오른쪽 LV 목록). 사용자 요청대로 왼쪽 버튼 높이를 **128px(후보의 약 0.7배)** 로 줄이고 글자를 가운데 정렬했다.
- **기구 추가**: LV.1~4 성공 시 노력치 +5/+10/+15/+20, 가격 5,000/10,000/15,000/**20,000G**. 대성공·성공에만 붙고 **`(기본+기구)×날씨`** 로 계산한다. 실패에는 붙지 않는다.
- **안전 교육**: LV.1~3 훈련 성공률 +5/+10/+15%p, 5,000/10,000/15,000G. 대성공 20%는 유지하고 성공(GOOD) 확률에 더해 실패가 줄어든다. 날씨 -15%p와 상쇄된다.
- **시설 확장**: LV.1~2 동시 훈련 2/3마리, 5,000/10,000G. 한 번의 3초 훈련으로 선택한 N마리가 **각자 roll**을 받고, 투자 화면은 한 마리씩 넘어간다. 한 세션 = 턴 1회.
- **2/3마리 훈련 화면**: 한 칸일 때는 기존 600×343 장면 그대로. 2마리는 **300×330 세로 박스 2개**, 3마리는 **206×330 세로 박스 3개**를 가로로 나열하고, 각 박스에 포켓몬·샌드백·이름표·순번을 넣는다. 훈련 중에는 각자 바운스/샌드백 흔들림.
- 저장: `career.training { gear, safety, space }` (기존 세이브는 0). 구매 즉시 `onSave` 로 저장해 훈련을 취소해도 업그레이드는 남는다.
- 코드: `src/app/trainingUpgrades.ts`, `src/ui/trainingScreen.ts`·`.css`, `src/app/training.ts`(안전 보너스 인자), `src/app/career.ts`·`src/shared/types.ts`.
- **2026-10-23 수정**: 2배 글씨에서 왼쪽 시설 카드 3장이 150px씩이라 셋째 카드가 잘리고, 오른쪽 LV 목록이 판을 넘어 **[구매]와 [닫기]가 겹치던 문제**를 고쳤다. 카드는 판 높이를 3등분(최대 132px), LV 목록은 20px·32px 줄로 5줄이 스크롤 없이 들어가며, 상세 배경을 불투명하게 해 밑 화면이 비치지 않는다.
- **훈련 창 스크롤 제거(2026-10-23)**: 준비·훈련 화면에서 장면(343px)+날씨+풋터가 640px를 넘어 생기던 내부 스크롤바를 없앴다. 훈련 판을 **684px**로 키우고 본문 간격을 4px로 줄여 1280×720에서 장면이 잘리지 않는다. `training` **74검사**(`readyNoScroll` 포함) 통과, 캡처 `training-ready-noscroll.png`.
- **화면 배율 UI 수정(2026-10-23)**: body는 1280×720을 `--app-scale`로 확대·축소하므로 `94vh`는 실제 창 높이(예: 920)가 되어 판이 720 밖으로 커졌다. 모든 스카이/센터/배틀/업그레이드 판 상한을 **684px(720-36)**로, 순위표·일정은 660px로 낮췄다. 훈련 투자 화면은 **6줄이 판 안에 한 번에 보이고**(48px·border-box), 넘칠 때만 목록이 스크롤되며 초기화/완료는 판 바닥 static, 날씨는 한 줄, 업그레이드 왼쪽 카드는 남는 높이에 맞춰 줄어들게 했다.
- 검증: `training-upgrade` **39검사**(B 레이아웃·132px·구매 3종·2마리 각자 결과·투자·저장), `training-upgrade-view` 6검사, 기존 `training` **74검사**(투자 4: 목록 스크롤·풋터 아래·버튼 분리·판 안), `typecheck`·`build`. 캡처 `training-upgrade.png`, `training-upgrade-screen.png`, `training-upgrade-button.png`, 후보 `upgrade-layout-a/b/c.png`, 동시 훈련 `multi-training-2.png`·`multi-training-3.png`(후보) 및 `multi-training-2-actual.png`·`multi-training-3-actual.png`(실제).

### 2026-10-22 추가: 기술 중 교체 · 프리배틀 9단계 · 뉴스 그림
- **기술 시전 중 교체**: `Game.canSwitch(side, allowMidMove = false)`·`requestSwitch(side, index, allowMidMove = false)`. 사람의 **드래그·1~6 단축키**는 true, AI 는 false 로 기술 중 교체를 계속 막는다. 교체하면 `switchOut → leaveField` 가 시전 중 기술과 날아가던 투사체를 취소한다. `switch-midmove` 11검사(공격 중 drop-ok·교체 성공, AI는 거절).
- **프리배틀 9단계**: 초급 1~3단계 Lv.1~5/5~10/10~15, 중급 1~3단계 Lv.15~20/20~25/25~30, 고급 1~3단계 Lv.25~30/30~35/35~40. 로비는 초급·중급·고급 3묶음 × 1~3단계 그리드. `free-tiers` 7검사, `free-battle` 42검사.
- **뉴스 그림 업로드**: 개발자 모드 뉴스 탭에 **날씨 9종 + 챔피언·리그·경제** 슬롯. 드래그/클릭 → PNG 변환 → `자료/news/...` + `public/assets/ui/news/...` 저장, [지우기]. 개발 서버는 `/__dev/news-image` 업로드와 `/assets/ui/news/*` 무캐시 미들웨어(없으면 404)를 쓴다. `news-dev` 34검사.
- **포켓몬 초상화 정사각형**: `NewsItem.portrait` 인 뉴스는 그림 칸을 정사각형으로 하고 `object-fit: contain` 으로 늘리지 않는다. 트레이너 그림은 기존처럼 채운다.
- **경제 1상승·1하락**: ×1.5 1개, ÷1.5 1개, 나머지 5개 ×0.7~1.3. 뉴스 표·아르바이트 카드·결과 금액에 그대로 반영.

### 주간 뉴스 · 날씨 · 경제 + CPU 타입 라인업 (2026-10-22, 리그 2단계 1/2 보강)
- **CPU 라인업**: 리그 CPU끼리 경기할 때 양쪽 모두 **상대 로스터 6마리의 타입**을 본다. 내 타입으로 상대에게 가장 잘 통하는 공격 배율에서 상대 타입에게 맞을 때 가장 아픈 방어 배율을 뺀 평균이 높은 3마리를 고르고, 선봉도 점수 순으로 세운다. 타입 정보가 없으면 예전처럼 레벨 높은 3마리. 상대마다 라인업이 달라져 스프라이트 캐시 미스가 늘어, 그날 그 리그의 팀을 먼저 병렬로 만든다.
- **뉴스**: 매주 월요일(계절 1·8·15일) 목장 위에 박스 UI 팝업이 뜬다. `1 / N` · [이전으로] · [다음 뉴스] · [닫기]. 기본 3건(리그·날씨·경제), **계절 1일에는 챔피언 뉴스가 더해 4건**. 우선순위는 챔피언 > 리그 > 날씨 > 경제. 최신 10건 보관, 운영 > 뉴스에서 `n년 n주차 뉴스` 묶음으로 다시 본다.
- **리그 뉴스**: 내 리그 순위·최근 5경기·플레이어 파티 포켓몬으로 문장을 만든다. 봄·가을은 정규 리그가 없으므로 지난 순위를 쓰지 않고 친선전 안내를 낸다.
- **챔피언**: 첫 챔피언은 **레드**. 여름·겨울 마지막 경기일(15일)이 끝나면 브레이브 1위가 다음 챔피언이 되고(플레이어 1위면 플레이어 이름), 다음 계절 1일 뉴스에 "트레이너 ○○, 챔피언 등극!"이 뜬다.
- **날씨**: 9종(폭염·폭풍·뇌우·한파·황사·안개·스모그·맑음·오로라)을 매주 새로 뽑는다(같은 날씨 연속 방지). 상승 타입 2개는 **훈련 노력치 2배**, 하락 타입 2개는 **훈련 성공률 -15%p**(대성공 20% 유지 → 성공 45%·실패 35%). 훈련 화면 위에 날씨·타입 칩·이번 포켓몬 적용 여부를 띄운다.
- **경제**: 7개 아르바이트 시급을 매주 1.0에서 새로 뽑는다. 1개 ×1.5, 1개 ÷1.5, 나머지 5개 ×0.7~×1.3. 뉴스 본문에 상승·하락 이유, 표에 7개 전부. 아르바이트 카드에 `하루 0 ~ nG`와 `×1.5 상승`/`÷1.5 하락`, 결과 금액에도 배율 적용(예: 300G ×2 = 600G).
- **그림**: 개발자 모드 뉴스 탭에서 **날씨 9종 + 챔피언·리그·경제** 슬롯에 드래그/클릭으로 넣는다(PNG 변환 → `자료/news/...` + `public/assets/ui/news/...`). 안 넣은 칸은 점선 빈 칸. 리그·챔피언은 업로드 그림이 없으면 트레이너 초상화/플레이어 파티 포켓몬으로 대체하고, 포켓몬 초상화는 정사각형·비율 유지(`contain`). 경제는 그림이 없으면 텍스트+시급표만, 있으면 그림 칸을 편다.
- **개발자 모드**: 로그인 화면의 `DEV` → **배틀 시뮬레이터** → 오른쪽 위 **개발자 모드(F2)** → **뉴스** 탭. 유형·제목·본문을 넣고 [미리보기]·[주간 4건 예시]로 팝업을 확인하고, 아래 그림 슬롯(날씨 9 + 챔피언/리그/경제)에 이미지를 끌어다 넣거나 [지우기]로 뺀다.
- 코드: `src/app/news.ts`·`weather.ts`·`economy.ts`, `src/ui/newsPopup.ts`·`newsArchive.ts`·`newsDevPanel.ts`(+css), `src/main.ts`(주간 생성·팝업·챔피언 갱신·시급 적용), `src/ui/trainingScreen.ts`·`partTimeScreen.ts`, `src/ui/homeMenu.ts`(운영 > 뉴스), `src/ui/devTools.ts`(뉴스 탭).
- **경기 형식(2026-10-22)**: CPU끼리는 **단판이 기본**이다. 25경기/일 기준 콜드 **0.76초**·웜 **0.50초**, 3판 2선 옵션은 콜드 **1.26초**·웜 **0.93초**. 세트 스코어 기록표는 현재 UI에 없어서 가짜 기록은 넣지 않았다. `simulateCpuDay(..., format)`의 `'single'`(기본)/`'best-of-3'`로 바꿀 수 있다.
- 검증: `cpu-lineup` 13 · `news-weekly` 38 · `news-economy` 8 · `news-dev` 34 · `economy-parttime` 12 · `training` 69(날씨 9 포함) · `parttime` 41 · `home-menu` 24 · `league-sim` 43 · `standings` 19 · `cpu-single` 8. 캡처 `news-weekly.png`, `news-economy.png`, `news-dev.png`, `economy-parttime.png`, `cpu-lineup.png`, `cpu-single.png`.

### 친선전 (경기일 농장 버튼만 — 배틀 메뉴의 친선전은 삭제, 2026-10-22)
- **일정**: 봄(여름 대회 전)·가을(겨울 대회 전) 1·2·3주차 **토요일 낮·황혼** 1회. 1주 1회, 지면 그 주 종료. 경험치 없음, 승리 **1,000G**.
- **형식**: 양쪽 6마리 → 3마리 선택, **3판 2선**(2승 선취). 플레이어는 **친선전 전용 3~6마리 스쿼드**를 현재 파티에서 고르고, 그중 3마리를 낸다(리그 등록 로스터와 별개, 시즌별 `friendlySquad:<season>` 플래그). 6마리를 다 채우지 않아도 **3마리부터 확정 가능**.
- **상대**: 플레이어의 현재 리그 CPU 트레이너 중 저장 ID+시즌 시드 셔플로 3명(같은 세이브·시즌이면 같은 상대). 화면에는 상대 6마리의 **이름·레벨·타입만**, 어느 3마리를 낼지는 `?`로 가린다. 실제 출전은 레벨 높은 3마리(임시 AI 선택; 리그 AI 규칙이 생기면 교체).
- **주니어~마스터**: 상대 로스터 레벨 −10(1주차)/−5(2주차)/0(3주차). 레벨 미달 진화는 전 단계로 퇴화, 그 레벨에 못 배우는 기술은 제거(전부 지워지면 `struggle`). 특성은 같은 칸, 메가스톤은 종이 바뀌면 제거.
- **브레이브~챔피언**: 본게임 로스터 그대로, 양쪽 Lv.50 상한만. 퇴화·기술 삭제 없음.
- 화면은 **E안**: 왼쪽 내 6카드(400px, 초상화 72) · 오른쪽 상대 6카드(같은 400px·같은 높이·초상화 72) · 출전 버튼은 하단 가운데. 배경은 `ui/brave/motion` 움직이는 배경(`createBraveMotion`, ballOpacity 0.08).
- **위 트레이너 (2026-10-22 사용자 지시)**: 양쪽 위에 **트레이너 초상화 + 밑에 이름**. 왼쪽은 플레이어(로그인 프로필 `avatarUrl`, 없으면 이름 첫 글자 placeholder), 오른쪽은 리그 설정 `trainer.image`(없으면 이름 첫 글자). **VS 는 두 초상화 가운데(상단 중앙)**, 안내문 "싸울 포켓몬을 3마리..."는 **가운데 아래(예전 상대 초상화 자리)** 로 이동. 위쪽 보라/빨강 게이지바와 `상대 Lv.−10`·`상대 선택 미공개` 표시는 삭제.
- **시리즈 기록(2026-10-23)**: 팀 선택 화면(가운데 VS 아래)에 `3판 2선 · 0승 0패`와 경기별 `승/패/무` 칸 3개를 보여 준다. 1차전이 끝나면 결과 창 대신 팀 선택 화면으로 돌아와 `1승 0패`를 갱신하고, 2승/2패에서 끝나면 그때 1,000G·피로도(시리즈 참가 전원 1회)·저녁 진행을 적용한다. 아이템 이름은 2배 글씨에서 **12px(절반)**, 레벨은 이름 크기의 **0.7em**.
- **포켓몬 초상화**: 폼·이로치·암컷 초상화가 없으면 기본 모습 초상화로 재시도하고 그래도 없으면 깨진 아이콘을 숨긴다(`portraitUrl` + `friendlyScreen.portrait`). 트레이너 그림은 편집기 저장 시 `pbl:league-settings-saved` 로 리그 데이터 캐시를 비우고 `?v=` 캐시 방지. 캡처 `friendly-screen.png`, `friendly-trainer-image.png`.
- 코드: `src/app/friendly.ts`, `src/ui/friendlyScreen.ts`·`.css`, `src/main.ts`(`openFriendly`/`startFriendly`/`finishFriendly`), `src/ui/battleResultScreen.ts`(`friendly` 결과 모드), `src/app/leagueFill.ts`(`minLevel`·`devolve`·`sameSlotAbility` export).

### 경기일 흐름 (2026-10-22)
- **농장 경기 버튼**: 경기일(친선전 토요일) **낮·황혼**에 오른쪽 아래에 뜬다. `ui/brave2/<색>/sidebar_left.png` 를 **90° 눕혀 가로 버튼 몸체**로 쓰고, **스카이 말판 없이 그 위에 직접** "MATCH DAY / 친선전(30px) / 봄 1주차 · 승리 1,000G" 글자를 얹는다(2026-10-22 사용자 지시).
- **색 확정**: **`02_charcoal_gold`(차콜+골드)**. 후보였던 `04_blue_red`·`03_coral_cyan` 캡처도 같은 글자 배치로 갱신해 둠. 바꾸려면 `src/main.ts` 의 `MATCH_BUTTON_THEME` 만 바꾼다.
- **세이브 초기화 버튼**: 오른쪽 아래 → **왼쪽 위 모서리**(`.home-reset` top 10 / left 12). 오른쪽 아래 자리는 경기 버튼이 쓴다.
- **낮·황혼 잠금**: 경기일 낮/황혼에는 **훈련·배틀·외출 탭이 흑백(회색)으로만** 잠긴다 — 배지/추가 글씨 없음(`HomeMenu.setBlocked`). 누르면 두꺼운 팝업 "경기를 먼저 진행해야 합니다!"(`DevHomeScreen.showMatchNotice`). 포켓몬(박스)·운영(일정)·상점은 그대로.
- **경기 뒤 저녁**: 경기 버튼으로 출전 → 배틀 → 결과 [확인] → **그날 저녁(밤)**까지 진행한다(낮에서 2턴, 황혼에서 1턴; `advanceToEvening`). 저녁에는 경기 버튼이 사라지고 탭 잠금이 풀린다.
- **상태**: `src/app/matchDay.ts` — `friendlyStatus`(토요일 밤은 missed), `friendlyMatchInfo`, `MATCH_BLOCKED_MENUS`, `advanceToEvening`. `friendly.ts` 가 다시 export. `DevHomeScreen` 의 `setMatchDay`/`setMenuBlocked`/`showMatchNotice`, `HomeMenu` 의 `setBlocked`/`onBlocked`, `main.ts` 의 `refreshMatchDay`/`onShown`/`onMenuBlocked`.
- **2단계 리그 버튼(ㅇㅇ리그 n차전)은 이때까지 없었다** — 2026-10-24에 정규 7라운드 자동 시뮬 + 결승 5판 3선으로 들어갔다(위 새 절).

### 운영 > 일정 (2026-10-21, 2026-10-25에 HUD 달력 아이콘으로 이동)
- `운영` 하위 메뉴에 **일정**. 지금 계절 **21일 달력 7칸×3줄**, 앞에 1·2·3주차, 칸 오른쪽 위에 작은 월~일.
- **흰 테마**: 포켓몬 박스와 같은 밝은 회보라 바탕 + 초록 사선. 화면 전체가 아니라 **화면의 70%(896×504) 팝업**, 뒤에 목장이 보인다. 바깥을 누르면 닫힘.
- **바로 뜨는 팝업 (2026-10-22)**: HUD 왼쪽 달력 아이콘(2026-10-25 이전에는 `운영 > 일정`)을 누르면 로딩 막 없이 즉시 팝업. 봄·가을 친선전 상대 이름만 리그 데이터가 준비돼 있으면 바로, 없으면 달력이 먼저 뜨고 뒤에서 `ScheduleScreen.setEvents` 로 이름만 채운다. 닫을 때도 로딩 막 없음.
- **머리 (2026-10-22)**: "1년차 · 봄"을 **윗줄 가운데에 34px**로 크게, 그 아래 "3주 · 21일"과 "▶ 오늘". 왼쪽은 작은 "일정" 제목, 오른쪽은 나가기.
- **일요일만 빨강**, 일정 칸(친선전·리그 1~7차전·결승·시상) **파란 테두리 + 내용**, **오늘은 초록 ▶ + 초록 안쪽 테두리**. 칸 안 일정 글자는 **세로 두 줄 12px** — "친선전"/"상대 이름", "주니어리그"/"1차전"처럼 나눠 크게 보여 준다.
- 봄·가을은 친선전 3회(상대 이름), 여름·겨울은 내 리그 **7라운드(2·4·6·9·11·13·16일) + 결승(20일)·시상(21일)**. 2026-10-22부터 여름·겨울 경기일에는 CPU 경기가 실제로 돌아가 순위표가 채워진다. 내 경기·승급·결승/시상은 2026-10-24에 들어갔다(위 새 절).
- 코드: `src/app/schedule.ts`, `src/ui/scheduleScreen.ts`·`.css`, `src/main.ts`(`openSchedule`/`leaveSchedule`/`leagueSettingsValue`), `src/ui/devHomeScreen.ts`(HUD 달력 아이콘), `src/ui/homeMenu.ts`(2026-10-25 이전 운영 > 일정).

### 운영 > 순위표 (2026-10-22, A안 클래식 표)
- `운영` 하위 메뉴에 **순위표**. 레이아웃 후보 A/B/C 중 **A안(클래식 표)** 선택. `standings-layout-a/b/c.png` 참고, 실제 화면은 `standings.png`.
- **70% 흰 팝업(896×504)**, 목장 위에 뜬다. **주니어/슈퍼/하이퍼/마스터/브레이브 5개 리그 탭** — 탭을 누르면 그 리그 순위표로 바로 전환(로딩 없음).
- **내 순위 띠**: `게스트 · 2위 · 승점 16 (5-1-1) ▼1` + 최근 5경기. 표에서 내 팀 행은 파란 강조 + `나` 배지.
- 표 열: **순위 · 트레이너 · 승-무-패 · 승점 · 변동 · 최근 5경기**. 변동은 ▲/▼(지난 라운드 순위 대비), 최근 5는 W/D/L 점. 1~3위 금/은/동 색.
- 데이터: `src/app/standings.ts` — 리그 설정의 `startLeague` 로 팀을 나누고, **`career.league.standingsByLeague`** (내 리그는 기존 `standings` 폴백)의 승점/전적을 읽는다. `previousRank?`·`form?` 은 CPU 시뮬이 채운다. 내 경기는 시뮬하지 않아 내 행은 **0-0-0 · 0점 · 변동 –** 이고, 표 아래에 "내 경기는 직접 치면 반영됩니다" 안내가 붙는다. 기록이 전혀 없으면 "아직 이 리그 경기가 없습니다" 안내.
- 코드: `src/app/standings.ts`, `src/ui/standingsScreen.ts`·`.css`, `src/main.ts`(`openStandings`/`leaveStandings`), `src/ui/homeMenu.ts`(운영 > 순위표), `src/shared/types.ts`(`TeamRecord` 선택 필드).

### 검증 (모두 통과)
- `friendly-screen` **26검사** · `friendly-squad` 11검사 · `friendly-result` **18검사** — 레벨 −10 상대(Lv.7~10), 3마리 선택/1·2·3 순서, 위 트레이너 2명/VS 상단/안내 아래/상단 게이지·규칙 없음, **3판 2선 기록칸(0승 0패·3칸)**, 아이템 이름 12px, 1차전 뒤 `1승 0패` 화면 복귀, 2차전 승리 뒤 1,000G·`friendlyDone:1:1`·저녁(밤), 3마리 스쿼드 확정.
- `friendly-trainer-image` 11검사 — 리그 설정 트레이너 초상화가 위(오른쪽)에 뜨고(로드 width>0), 플레이어 초상화 자리, 이름 2명, VS 상단, 브레이브 양쪽 Lv.50.
- `match-day` 19검사 — 경기 버튼(오른쪽 아래·가로 sidebar·스카이 말판 없이 30px 글자), 초기화 버튼 왼쪽 위, 훈련/배틀/외출 3탭 잠금, 안내 팝업, 친선전 화면 왕복.
- `match-after` 11검사 — 결과 [확인] 뒤 경기 버튼 숨김·3탭 잠금 해제·밤·1,500G·완료 플래그.
- `match-button-blue`/`match-button-coral` 4검사 — 색 후보의 sidebar·말판.
- `schedule-spring` 17검사 · `schedule-summer` 16검사 — 21칸·3주차·일요일 3칸·일정 칸(봄 3/여름 9)·오늘 1칸·리그 라벨·시상 일요일·시즌 문구 34px·일정 글자 두 줄.
- `standings` 19검사 — 운영 > 순위표, 5탭, 주니어 8행, 내 팀 2위/승점 16/▼1/최근 5, 하이퍼 12행·빈 리그 안내, 다시 주니어.
- `league-sim` 43검사 — 여름 5개 리그 픽스처(7라운드·경기일), 내 경기 제외, 3일+5일 CPU 시뮬, 승점/폼/변동 일관성, 멱등성, 순위표 5탭 반영·내 행 0-0-0·안내문. 워밍 후 약 1.7초(첫날 2.9초).
- `day-transition` 16검사 — 검은 화면 페이드 인 0.56초/아웃 0.72초, 중앙 `여름`/`5일` 두 줄·흰색·날짜 글자 크기·화면 덮음·입력 차단.
- `cpu-lineup` 13검사 — 상대 물 6마리에 풀·전기·물 선택/불꽃 제외, 선봉 상성 순, 타입 없으면 레벨 순, 챔피언(플레이어/트레이너/경기 전) 결정.
- `news-weekly` 38검사 — 월요일 자동 팝업 4건(계절 1일), 챔피언 레드, 1/4 페이저, 날씨 타입 칩·경제 7행, 닫기 후 확인 저장, 운영 > 뉴스 1주차 묶음·다시 보기.
- `news-economy` 8검사 — 날씨 이미지 빈 칸·타입 칩 4, 경제 7행 1상승/1하락, 경제 그림 표시, 표가 스크롤 없이 다 보임.
- `news-dev` 34검사 — 로그인 DEV → 배틀 시뮬레이터 → 개발자 모드(F2) → 뉴스 탭, 폼 미리보기, 주간 4건 예시, 그림 슬롯 12개·실제 드롭 업로드/미리보기/지우기(챔피언·날씨).
- `economy-parttime` 12검사 — ×1.5/÷1.5 카드·금액, 성공 300G→450G, 저장 1,450G.
- `free-tiers` 7검사 — 9단계 그리드·묶음·레벨 범위·스크롤 없음. · `switch-midmove` 11검사 — 기술 중 드래그 교체·AI 거절.
- `training` 74검사(날씨 9 포함) · `parttime` 43검사 · `home-menu` 23검사(배틀 직결·운영 일정/순위표/뉴스/센터) · `battle-result` · `battle-speed` 11검사 · `title-match` 31검사 · `typecheck` · `build`.
- 캡처: `검증기록/probe/friendly-screen.png`, `friendly-squad.png`, `friendly-result.png`, `friendly-trainer-image.png`, `match-day.png`, `match-button-blue.png`, `match-button-coral.png`, `match-after.png`, `schedule-spring.png`, `schedule-summer.png`, `standings.png`, `league-sim.png`, `day-transition.png`, `news-weekly.png`, `news-economy.png`, `news-dev.png`, `economy-parttime.png`, `cpu-lineup.png`, `free-tiers.png`, `switch-midmove.png`, `standings-layout-a/b/c.png`(순위표 초기 후보), `league-layout-*.png`(친선전 초기 후보).

### 남은 것
- **경기 버튼 색**: **차콜+골드(`charcoal-gold`) 확정**(2026-10-22). 블루+레드·코랄+시안은 후보 캡처만 남아 있다.
- **리그 정규 경기**: 2026-10-24부터 **20일에 내 7라운드를 자동 시뮬**하고(파티 상위 3마리 평균 레벨 vs 상대 상위 3마리), **결승(5판 3선)만 직접** 치른다. 경기일마다 'n차전' 버튼으로 직접 치르는 방식은 쓰지 않는다.
- **승급**: 플레이어만 대상이다. 일반 리그 **결승 진출(상위 2명)이면 다음 등급**, 브레이브는 **우승해야 챔피언**. 플레이어 리그 탭은 `playerLeague()`가 `player.rank`를 읽어 승급 즉시 바뀌고, CPU 트레이너는 `startLeague` 고정이다. 강등은 없다.
- **날씨 그림**: `public/assets/ui/news/weather/<id>.png` 9장은 사용자가 넣기 전까지 뉴스 팝업에 점선 빈 칸으로 나온다.
- 친선전 CPU 상대 3마리는 아직 레벨 높은 3마리(플레이어와 싸우는 경기라 별도 결정). CPU끼리 리그 경기는 `pickCpuLineup()`으로 타입 상성을 본다.
- 친선전 경험치 보상은 없다(1,000G만). 필요하면 별도 결정.
- **남은 큰 것**: 리전폼 야생, 도망(지금은 항복만), 화려한 진화 연출(지금은 흰 빛 1회), 사파리 상점/재고.

## 지금 상태 한눈에 (2026-10-26, 다른 AI 도구로 이어받을 때 먼저 읽기)
- **Git**: 2026-10-26 스토리 생성기 작업(포켓몬 복사·붙여넣기, 상대 포켓몬 세부 설정, 배틀 스텝 정리, 기권·날짜 넘기기, 내 포켓몬 파티 배틀)을 이번 커밋으로 `main`에 배포한다.
  - 사용자 규칙: 커밋은 요청할 때만, push(배포)도 요청할 때만 한다.
- **화면 흐름** (2026-10-25 밤 기준):
  - 로그인 화면에서 '게스트로 플레이' 또는 로그인 후 '이어하기'를 누른다(`src/main.ts` `enterGame`).
  - 세이브에 `flags.starterChosen`이 없으면 → 캐릭터·이름 → '어떤 파트너를 고를까?' → **전투 튜토리얼(시험)** → **튜토리얼2 스토리(마을 → 봄 0일 목장 안내)** → 봄 1일.
  - 시험 도중에 껐으면(`flags.tutorialStarted` 있고 `tutorialDone` 없음) → 시험부터 다시.
  - 진행 중 스토리가 있으면(`story.active`) → 목장을 열고 그 체크포인트부터 다시 재생.
  - 그 밖에는 바로 플레이어 목장. 목장이 보일 때마다 조건이 맞는 스토리가 있으면 뉴스보다 먼저 재생한다.
  - 목장 **왼쪽 위 톱니바퀴** → 설정(배경음·효과음·울음소리, `타이틀로`, `세이브 초기화`(2회 확인)). 오른쪽 아래는 경기일 친선전/리그 결승 버튼 자리다.
  - 개발 서버에서만 로그인 화면 오른쪽 아래 `DEV` 메뉴가 뜬다: 배틀(예전 선택 화면 → 배틀), 홈 UI 편집(개발 홈).
- **세이브**: IndexedDB `pbl-career`(게스트) / `pbl-career-user-<id>`(계정, Supabase 동기화), slot 0, `CareerSaveV1`(`src/shared/types.ts`).
  - 소유 포켓몬은 개체값·노력치·성격·특성·성별·기술·PP·HP를 가진다(`src/app/career.ts`).
  - 개발 홈 배치·시설·HUD 설정은 localStorage(`pbl-dev-home-*`)에만 둔다(세이브와 섞지 않음).
- **연결된 것**:
  - 목장 `외출 > 배틀` → 스카이 로비 → `프리배틀`(초급 1~3단계 Lv.1~5/5~10/10~15 · 중급 1~3단계 Lv.15~20/20~25/25~30 · 고급 1~3단계 Lv.25~30/30~35/35~40) → 파티에서 최대 3마리 출전 → 야생도 같은 수만큼 등장.
  - 승리하면 야생별 `floor(baseExperience × 레벨 / 7) × 3` 을 합산한 뒤 출전 마리 수로 나눠 한 마리씩 받는다 (나누어떨어지지 않는 나머지는 출전 순서가 빠른 쪽부터 1씩). 결과 창에서 경험치 게이지·레벨업·새 기술을 보여 주고 `확인` 으로 목장에 돌아온다.
  - **시간(2026-10-20)**: 배틀 한 판(승패 무관) = 행동 한 번 → 낮 → 황혼 → 밤 → 다음 날 낮. 한 계절 **21일**, 21일 밤을 넘기면 다음 계절 1일(봄·여름·가을·겨울 반복, 겨울 다음 봄은 다음 년차). 첫 시작은 봄 1일(2026-10-23부터 0일 없음).
    - HUD 계절 옆에 작게 '(n년차)'. 목장 지도는 황혼 = 보랏빛 저녁, 밤 = 밝은 달밤 조명(말풍선·HUD·메뉴는 조명 없음).
  - 배틀 뒤 파티 전원 HP·PP·상태이상 회복. 세이브에는 총 경험치(`OwnedPokemon.exp`)·레벨·기술 대기열(`pendingMoves`)이 남는다.
  - 목장 알림(2026-10-20): 레벨업 기술이 있으면 **전구**, 레벨업 진화 레벨에 닿으면 **별** 말풍선. **한 마리에 말풍선 하나**('나중에'를 안 누른 알림 중 가장 최근 것). 말풍선은 지도 줌과 상관없이 화면 52px.
    - 전구 → `배운다`/`그만두기`/`나중에`(Esc), 4칸이면 교체. 별 → 진화 창 `진화시킨다`/`나중에`(Esc). 진화하면 종만 바뀌고 개체값·성격·기술·경험치 유지, 특성은 같은 칸.
    - '나중에'를 누른 알림은 말풍선에서 내려가고 **목장 오른쪽 세로 아이콘(별·전구, 숫자 = 마릿수)** 목록에서 연다(목록에 '나중에' 표시).
    - 세로 아이콘은 그 알림을 가진 포켓몬이 있을 때만 보인다. 알림이 하나도 없으면 아이콘도 없다(사용자 지시).
  - 야생은 기본 모습만 쓰고 전설·환상·울트라비스트(와 진화 전)·패러독스는 나오지 않는다. 프리배틀은 아이템·통신 진화체도 안 나온다. `minLevel`/`nextLevel` 로 "낮은 레벨 진화체"와 "진화 가능 레벨인데 진화 전인 개체"를 막는다. 타이틀 매치는 연결됨. 친선전은 배틀 메뉴가 아니라 **경기일 농장 버튼**으로 연다(봄·가을 토요일 낮·황혼).
  - 야생 기술은 그 레벨에 배우는 사용 가능 기술 중 무작위 4개. 4개가 모두 변화기가 되면 공격기 하나로 바꾼다.
  - 배틀 아래 중앙(양옆 교체 쿨타임과 같은 세로값)에 타이머 그림 배속 박스. 누를 때마다 1 → 1.5 → 2 → 2.5 → 1배, 값은 세이브 `player.battleSpeed` 에 남는다.
  - **사파리존(2026-10-20, 2026-10-23 수정)**: `외출 > 사파리존` → 맵 10개(가로 5×2, 가격순, 미리보기, 돈으로 해금) → 입장 → 야생 구경(**모든 맵 기본 5마리**, 업그레이드 +1/+2/+3, 1/512 이로치)·[정보] → [퇴장]할 때 턴 1. 풋터 [업그레이드]. 휠 축소 됨.
  - **포획(2026-10-20, 2026-10-23 수정)**: 사파리 아래 [현재 볼][먹이][돌]을 포켓몬에 끌어 놓는다. 기본 **몬스터볼 3개**(업그레이드 최대 6개), 먹이·돌은 무한. 볼 등급 업그레이드로 슈퍼볼/하이퍼볼 하나를 쓴다. 볼 → 게이지 미니게임 → 흔들림 → 포획(목장/박스) 또는 도망.
- **연결된 화면**:
  - 홈 메뉴 6칸: `포켓몬 > 박스·가방·포켓몬 목록`(목록 상세에서 **작전** 편집), `훈련 > 트레이닝`, `운영 > 순위표·뉴스·포켓몬센터·목장·알 부화장`, `상점 > 도구`, `배틀`(팝업에서 프리배틀·타이틀 매치), `외출 > 사파리존·아르바이트·카지노·탐험`. **가방은 왼쪽 위 설정 톱니바퀴 아래, 일정은 HUD 왼쪽 달력 아이콘**(2026-10-25). 친선전·리그 결승은 경기일 농장 오른쪽 아래 버튼. 카지노의 포켓몬 레이싱만 준비중.
  - **작전**: 목록 상세에서 개체별 거리·기술 선택·태도를 정하고 세이브에 유지한다. `buildOfOwned()`를 거쳐 모든 배틀의 AI가 따른다. 세 축이 기본이면 예전과 동일(2026-10-25).
  - 리그: 정규 7라운드 자동 시뮬 + 결승 5판 3선 + 시상식 + 상금/MVP + 승급(2026-10-24).
  - 진화는 레벨업 진화 + **연결의끈 4종**(윤겔라·근육몬·데구리·고우스트). 돌·친밀도 진화는 아직. 연출은 흰 빛 한 번뿐.
  - 플레이어 목장 포켓몬 위치는 개체 id별로 `localStorage(pbl-player-home-positions-v1)`에 저장된다(2026-10-25).
- **아직 없는 것**: 도망(항복만), 리전폼 야생, 사파리 상점/재고, 화려한 진화 연출.
- **열린 질문(사용자 답 없음, 2026-10-20에 다시 물었더니 '입력까지 대기')**: 배틀 위 HUD(hud07) 입자가 판과 타이머 사이 틈이 좁아 두세 개만 보인다. 두 안을 제안해 두었다.
  - ① 판 배율 1.3 → 1.2
  - ② 입자를 판 위 대각선 근처까지 얹기
- **크기 단위 (1280×720 한 장을 통째로 확대·축소)**:
  - `body`는 1280×720 고정이고 `--app-scale`로 창에 맞춘다(`src/ui/dom.ts` `appScale()`로 포인터 좌표를 나눈다).
  - 배틀 `#stage`: `--u` = 720 기준 1px, `--r` = 2/3u(1920 기준 에셋).
  - 기술 패널: `--cu0` = 캔버스 1px(0.703u), `--mp` 1.3배 → `--mu`·`--cu`.
  - 위 HUD: `--h7` = 2/3u × 1.3(판), `--h7t` = 2/3u(타이머·입자).
  - 스카이 UI: `--sky`(0.825px, 확인창 1px).
- **글꼴**: `--font-ui` Galmuri11B(메뉴·버튼·이름·숫자), `--font-text` Galmuri9(긴 설명).
  - 예외: 배틀 연출 큰 글자 Black Han Sans, 구글 버튼 Roboto.
  - 화면 어디서도 드래그 선택이 되지 않는다(입력칸만 예외).
- **검증 방식**: 화면을 바꾸면 `검증기록/probe/<이름>.setup.js`를 Electron으로 돌린다.
  - 실행: `npx electron scripts/shot-main.cjs <png> 1280 760 <setup.js> <대기ms>`.
  - 결과 `.probe.json`의 `failed`가 비어야 한다. 로그인·DEV 메뉴를 거치는 probe는 앞에 `PBL_SHOW_LOGIN=1`을 붙인다.
  - shot-main은 vite를 5174번부터 띄운다(5173은 사용자 개발 서버).
  - 실행 명령 목록은 `검증기록/README.md`에 있다.
  - 순서가 있는 probe: `starter-flow`(게스트 세이브 삭제) → `starter-return` → `starter-reset`.
    - `owned-data`도 게스트 세이브를 지우고 새로 만든다.
    - `mon-info`는 돌 때마다 개발 홈에 리자몽을 한 마리 더 불러온다.
- **사용자 작업 방식**:
  - 모양을 정하는 일은 **후보 여러 개를 캡처로 보여 주고 고르게** 한다.
  - 애매하면 먼저 묻는다.
  - 화면 글자는 모두 한국어이고, 코드 주석도 한국어로 자세히 적는다.
  - 끝나면 이 파일과 `검증기록/README.md`를 갱신한다.
- **환경 메모(Windows)**:
  - bash heredoc으로 긴 스크립트를 넘기면 따옴표 때문에 깨진다. 긴 수정은 스크립트 파일(scratchpad)로 만들어 실행한다.
  - 몇몇 파일은 CRLF다. 고칠 때 줄 끝을 그대로 둔다.
  - 레벨업 기술표·성비처럼 인터넷이 필요한 자료는 `npm run fetch-*`로 한 번 받아 `scripts/*.json`에 둔다.

## 최근 작업 (2026-10-22): 리그 빈 로스터 자동 채우기 (시작 리그 6마리 → 나머지 4리그)
- 개발자 모드 '리그 설정'에 **[빈 리그 자동 채우기]**(`src/app/leagueFill.ts` `fillEmptyRosters`). 누른 뒤 [저장]해야 파일에 들어간다. 지금 51명 × 5리그 × 6마리 = 1,530마리를 채워 저장했다.
- 규칙(사용자 결정, 리그 규칙은 `자료/ui/리그json/build_league.py` 를 옮김):
  - 레벨: 리그 기준(20/30/40/50/65) 차이만큼 옮기고 최대를 넘으면 최대로.
  - 진화: 그 레벨에 있을 수 없는 진화체는 진화 전으로, 진화할 레벨이 되면 진화(갈래는 팀 타입이 겹치는 쪽, 같으면 번호 앞). 최소 레벨은 진화 사슬의 요구 레벨 중 최대(레벨업은 그 레벨, 친밀도 15, 도구 등 25, 통신 30). 폼(key≠번호)은 그대로.
  - 특성은 같은 칸. 기술: 내려갈 때는 원래 기술 중 배울 수 있고 위력 상한(60·80·100·120) 안·금지 아닌 것 유지, 올라갈 때는 원래 변화기 하나만 남기고 그 리그 기준으로 다시 고른다. 개체값·노력치·도구도 리그 기준(주니어·슈퍼 도구 없음, 메가스톤은 마스터·브레이브에서 그 종 것만).
  - 시작 리그(원래 자료) 로스터도 진화 레벨에 못 미치는 23마리만 진화 전으로(예: 마기라스 Lv50 → 데기라스).
- 진화 데이터: `scripts/fetch-exp.mjs` 가 `prevo`(진화 전 번호)·`evoReq`(요구 레벨, 레벨업 기록이 있으면 그 레벨 — 야도란 37)를 `pokemon_exp.json` 에 더 굽는다(`ExpSpecies`, src/game/exp.ts). 다른 값은 그대로(확인).
- 주의: `scripts/import-league-roster.mjs` 로 자료를 다시 넣으면 채운 리그가 비워진다 → 다시 [빈 리그 자동 채우기] 후 [저장]. 잉어킹은 배우는 기술이 3개뿐이라 3개.
- 확인: 1,530마리 레벨이 리그 최대 이하·진화 레벨 이상, 채운 리그의 위력 상한·주니어/슈퍼 도구 없음·공격기 있음, 편집기 경고 0, 저장한 두 파일 같음·깨진 글자 없음. `league-editor`·`free-battle`·`evolve-bubble`·`build`.

## 최근 작업 (2026-10-21): 타이틀 매치 맵 지정 · 목록 레벨 · 개발 서버 저장 한글 깨짐 수정
- **매치별 배틀장**: `TitleMatch.map`(맵 키, src/app/titleMatchData.ts, 비우면 지금 고른 맵). 개발자 모드 '타이틀 매치' 탭에 '맵' 칸("(지금 고른 맵)" + 맵 목록, 없는 맵이면 경고). 경기는 `startTitleMatch` 가 그 맵으로 바꾸고(`chooseMap`), 끝나면(`finishTitleMatch`)·시작 실패하면 원래 고른 맵으로 되돌린다(`titleMapRestore`). 지금 140개 매치에는 맵이 비어 있다.
- **목록 얼굴 밑 경기 레벨**: `.title-mon-cell` > 얼굴 + `.title-mon-lv`(`battleLevel`: 레벨 고정·Lv.50 보정 뒤).
- **버그 수정(vite.config.ts)**: 개발 서버 저장 엔드포인트 4곳(기술·맵·지속시간·리그/타이틀 매치)이 요청 본문을 문자열로 이어 붙여, 네트워크 조각 경계에 걸친 한글이 깨졌다(타이틀 매치 저장 때 '파르셀' → '파�셀'). 바이트로 모았다가 한 번에 utf-8 로 풀게 고쳤다. 지금 데이터 파일들에 깨진 글자(U+FFFD)는 없다(확인).
- 검증: 새 `title-map` 8(편집기 맵 칸·저장·그 매치 배틀은 그 맵·끝나면 원래 맵·목록 레벨·얼굴 밑 위치·원래 파일 복구), `title-editor`·`league-editor`(저장·복구 뒤 파일 그대로), `build`.

## 최근 작업 (2026-10-21): 리그 CPU 트레이너 로스터 자료 넣기
- 자료 `자료/ui/리그json/league_roster.json`(52명, 시작 리그 로스터 6마리씩, 생성기 build_league.py·설명 txt) → `scripts/import-league-roster.mjs` → `scripts/league-settings.json` → `npm run assets` → `public/assets/data/leagues.json`. 개발자 모드 '리그 설정'에 그대로 보인다.
- 사용자 결정:
  - 게임은 51명(주니어 7 + 플레이어)이라 주니어 8번째 **수영팬티소년(자료 trainer-8)을 뺐다**. 뒤 번호는 하나씩 당겨 trainer-8 = 등산가 … trainer-51 = 네모.
  - 레벨은 자료 기준(20/35/50/65/80)에서 **게임 기준(20/30/40/50/65)으로 리그마다 옮긴 뒤**(슈퍼 −5·하이퍼 −10·마스터 −15·브레이브 −15), **리그 최대 레벨(20/30/40/50/65)을 넘는 포켓몬만 최대로 내렸다**(사용자 지시). 결과 주니어 17~20 · 슈퍼 27~30 · 하이퍼 37~40 · 마스터 47~50 · 브레이브 62~65(최대 레벨인 포켓몬이 팀마다 절반쯤).
  - 리그 경기 규칙(2단계에서 구현): 시작할 때 Lv.50 을 넘는 포켓몬은 50 으로 맞춰 싸운다(보이는 레벨 50, 양쪽) — src/app/league.ts 머리 주석.
- 게임에 없는 폼 lycanrocdusk(영태) → 루가루암 기본, 특성 toughclaws → 첫 특성(keeneye). 빈 노력치는 비움, 그림 없음, 색은 자료 그대로. nameEn·source(출처)는 버렸다.
- 확인: 51명·시작 리그 7/8/12/12/12·306마리, 편집기 경고 0개(모르는 종·기술·도구·배울 수 없는 기술 없음). `league-editor` probe 는 차 있는 자료에서도 돌도록 편집 대상 트레이너를 메모리에서만 비우고 시작하게 고쳤다(끝에 원래 파일 복구 확인).

## 최근 작업 (2026-10-21): 그림 캐시 서비스워커 (웹에서 스카이 UI 가 글자보다 늦게 뜨던 문제)
- 원인: GitHub Pages 는 모든 파일에 `Cache-Control: max-age=600`(10분)만 준다. 10분이 지나면 브라우저가 그림을 쓰기 전에 서버에 다시 물어서(재검증), 그동안 CSS 배경 조각으로 그리는 스카이 UI 가 글자만 먼저 보였다. 배포마다 ETag 가 바뀌어 전부 다시 받는다. 헤더는 바꿀 수 없다.
- `public/sw.js`: `assets/` 아래 같은 사이트 GET 만 **캐시 먼저**(있으면 바로, 없으면 받아 저장). 캐시 이름 `pbl-assets-<빌드 id>`, 설치 때 스카이 조각 24장·로그인 배경·로고를 미리 넣고(큰 계절 지도는 처음 쓸 때), 활성화 때 옛 버전 캐시를 지운다. index.html·로그인·Supabase 요청은 건드리지 않는다.
- `src/app/serviceWorker.ts` `registerAssetCache()`(main.ts 시작): 배포본(PROD)·https 또는 localhost 에서만 `./sw.js?v=__BUILD_ID__` 등록. 개발 서버·일렉트론(app://)은 안 한다. `__BUILD_ID__` 는 vite.config.ts `define`(빌드 시각), 타입은 src/vite-env.d.ts.
- 주의: 데이터 json 도 버전별 캐시라 다음 배포 전까지 바뀌지 않는다(개발자 모드 저장은 개발 서버라 영향 없음). 끄려면 sw.js 를 지우고 등록 호출을 빼고, 이미 깔린 기기는 sw.js 를 '모두 지우고 unregister' 하는 판으로 한 번 배포한다.
- 확인: 빌드본(vite preview)을 일렉트론(크로미움)으로 열어 등록·캐시(스카이 조각)·두 번째 열 때 스카이 24장 모두 서비스워커에서 옴, 다시 빌드하면 새 버전으로 바뀌고 옛 캐시 삭제. (앱의 미리보기 창은 서비스워커를 막아 거기선 확인 불가.) 회귀 `home-menu`·`title-match`·`free-battle`·`fullscreen`·`build`.

## 최근 작업 (2026-10-21): 목장 지도·스카이 UI 미리 받기 (웹)
- 웹에서 처음 목장에 들어가면 지도(4320×2640, 계절마다 ~6MB)와 스카이 UI 조각이 늦게 떠 어색했다(사용자 지시).
- `src/ui/preload.ts`(`preloadImages`·`preloadWithin`): 받아서 decode 하고 Image 를 붙잡아 둔다.
- main.ts 시작 때(로그인 화면 동안): 스카이 조각 24장(`skyArtUrls()`, skyArt.ts) + **지난번 계절** 지도(`seasonMapUrl`, mapBackground.ts, localStorage `pbl:lastSeason`, 없으면 봄) + 목장 화면 코드(`import('./ui/devHomeScreen')`).
- `openFarm`: 로딩 막 뒤에서 이 세이브 계절의 지도·스카이 조각을 다 받을 때까지 기다린다(최대 8초). 나머지 계절은 원래대로 첫 지도가 뜬 1.5초 뒤 받는다.
- 확인: 개발 서버에서 로그인 화면만 띄운 상태로 스카이 24장·spring.png·목장 코드가 받아진 것. 회귀 `free-battle`·`home-menu`·`safari`·`title-match`·`game-time`·`dev-home-hud`·`build`.

## 최근 작업 (2026-10-21): 아이패드 홈 화면 앱에서 위아래 띠가 초록으로 칠해지던 문제
- 아이패드 사파리(새 iPadOS, 홈 화면 앱)는 위 상태 표시줄·아래 홈 바 띠를 **화면에 고정된(position: fixed) 요소의 배경색**으로 칠한다. 게임판 `body`(fixed)를 목장에서 초록(#6cbf3a)으로 칠해서 띠가 초록이 됐다(다른 화면은 남색 #0b1530). 갤럭시·옛 아이폰은 영향 없음.
- 고침: fixed 요소의 **배경색은 검정**으로 두고, 보이는 바탕색은 안쪽 한 겹(::before, z-index -1)에 칠한다.
  - `body`: background #000, 바탕은 `body::before` 의 `--game-bg`(기본 #0b1530, 목장이면 devHomeScreen 이 #6cbf3a 로 바꿈).
  - `.dev-home-screen`: 초록을 `::before` 로. 로딩용 `#dev-home-pending`·카지노·타이틀 매치·로그인·스타터·로딩 막은 그림이 다 덮으므로 바탕색만 #000.
  - 앞으로 화면 전체를 덮는 fixed 요소를 만들 때도 배경색은 검정(또는 투명)으로 두고 색은 안쪽 층에 칠한다.
- 실제 아이패드에서는 아직 확인하지 않았다(사용자 확인). 검증: `dev-home`(--game-bg)·`home-menu`·`title-match`·`free-battle`·`safari`·`box`·`mobile-input`·`fullscreen`·`battle-speed` 화면 그대로.

## 최근 작업 (2026-10-21): 웹 배포본에서 스카이 UI 그림이 전부 빠지던 문제
- 원인: 그림 주소를 `url("./assets/...")` 처럼 **상대 주소로 CSS 변수**에 넣는데(skyArt·movebox·카지노/타이틀 배경 등), CSS 변수 안의 상대 url 은 그 변수를 쓰는 **CSS 파일 기준**으로 풀린다. 빌드본은 CSS 가 `assets/index-*.css` 라 `assets/assets/...`(404)가 됐다. 개발 서버는 CSS 가 문서에 붙어 멀쩡했다.
- 고침: `ASSET_BASE`(src/assets/roster.ts)를 `new URL(BASE_URL + 'assets/', document.baseURI)` 로 **절대 주소**로. 빌드본을 vite preview 로 띄워 스카이 대화창·메뉴 버튼·사파리 판 그림이 다시 나오는 것(그림 200)을 확인.
- 앞으로 CSS 변수에 그림 주소를 넣을 때도 ASSET_BASE 를 쓰면 된다.

## 최근 작업 (2026-10-21): 전체화면(주소창 숨기기) · 홈 화면 앱(PWA)
- **로그인 화면 오른쪽 위 끝 [전체화면]**(`src/ui/loginScreen.ts`·`.css` `.login-fullscreen`, 사용자 지시):
  - PC 웹·모바일 모두 누르면 전체화면(+가로 고정 시도), 다시 누르면 원래대로. 글자는 '전체화면' ↔ '창 모드'.
  - 전체화면 API 가 없는 브라우저(아이폰)나 홈 화면 앱으로 열렸으면 숨긴다.
- **모바일 자동**(`src/ui/fullscreen.ts` `installMobileFullscreen`, main.ts): 터치 기기에서 처음 손가락을 떼는 순간 전체화면(주소창 숨김)·가로 고정. 브라우저가 사용자 동작 없이는 허락하지 않아 '처음 터치'에 건다. 풀리면(뒤로가기 제스처) 로그인 화면 [전체화면]으로 다시 켠다(왼쪽 위 다시 켜기 버튼은 사용자 지시로 없앴다). PC·일렉트론은 아무것도 안 한다.
- **PWA**: `public/manifest.webmanifest`(display fullscreen·orientation landscape)와 아이콘 `public/icons/`(`scripts/app-icons.mjs` 가 타이틀 로고로 만든다. 전용 그림은 `자료/ui/app-icon.png` 를 두고 다시 실행), index.html 의 manifest·theme-color·apple-mobile-web-app 메타·apple-touch-icon.
  - 크롬 메뉴 / 사파리 공유의 "홈 화면에 추가"로 열면 처음부터 주소창 없이 가로 전체화면(아이폰도). 서비스워커(오프라인 캐시)는 넣지 않았다.
- 검증: 새 `fullscreen` 8(버튼 오른쪽 위 18px·누르면 전체화면/'창 모드'·다시 누르면 해제·manifest·아이콘·iOS 메타·PC 에선 모바일 버튼 없음, 일렉트론 userGesture), 브라우저 창 모바일 흉내로 터치 경로·아이콘 200 확인, `mobile-input`·`free-battle`·`build`. 실제 휴대폰은 사용자 확인.

## 최근 작업 (2026-10-21): 모바일(터치) 조작 대응
- **끌어서 스크롤**(`src/ui/dragScroll.ts`, main.ts 가 `installDragScroll()`):
  - 스크롤되는 목록은 마우스·펜으로 눌러 끌어도 움직인다(타이틀 매치·사파리·박스 정보·편집기 등, 넘치는 상자를 위로 찾아 올라감).
  - 6px 넘게 움직이면 끌기이고, 끌고 놓은 뒤의 click 은 삼킨다.
  - 손가락은 브라우저 기본 스크롤에 맡긴다(같이 움직이면 두 배).
  - 빼는 곳: 입력칸·`[data-no-drag-scroll]`·자기 끌기가 있는 `.box-slot`·`.dev-home-mon`·`.strip-slot`.
- **터치 공용**(`src/ui/touchInput.ts`):
  - `installTouchSupport()`: 길게 누르기 메뉴(contextmenu)를 막는다. 입력칸은 예외.
  - `hoverPopup()`: 마우스는 올리기, 손가락은 탭으로 열고 다른 곳을 누르면 닫힌다. 턴 모래시계(`turnCostIcon`)·카지노 (정보)가 쓴다.
- **지도 집기**(`devHomeScreen.ts` `touches`·`pinch`): 목장·사파리 지도에서 두 손가락을 벌리고 모으면 확대·축소하고(휠 대신), 가운데가 움직인 만큼 시점도 옮긴다. 줌 한계는 카메라 그대로(목장은 줌 고정이라 무반응).
- **문서**(index.html):
  - viewport: `maximum-scale=1, user-scalable=no, viewport-fit=cover`.
  - html: `overscroll-behavior: none`(당겨서 새로 고침 막기)·`touch-action: manipulation`(두 번 탭 확대 지연 없앰)·탭 강조/길게 누르기 그림 메뉴 끔.
- **박스 화면 터치**(`src/ui/boxScreen.ts`): 처음엔 길게 눌러 집기였는데 사용자 지시로 **홈 UI 처럼 바꿨다**(2026-10-21).
  - 마우스·손가락 모두 누른 채 6px 넘게 움직이면 바로 집어 끈다. 포켓몬이 있는 칸은 `touch-action: none` 이라 손가락으로 끌어도 목록이 스크롤되지 않는다(빈 칸·틈에서 끌면 스크롤). 짧게 탭하면 정보.
  - 칸 위 검은 '이름 Lv.n' 표시는 **마우스로 올릴 때만**(손가락은 누르는 순간 pointerenter 가 와서 뜨던 것을 막음).
- **남은 것**: 실제 휴대폰에서는 아직 확인하지 않았다(검증은 합성 터치 이벤트).
- 검증:
  - `box-touch` 6(포켓몬 칸 touch-action none·탭 선택·손가락은 이름 표시 없음·누른 채 끌면 바로 집기·옮김 저장·마우스 올리면 이름 표시), 새 `mobile-input` 13: viewport·html 터치 설정 / contextmenu / 마우스 끌기 스크롤·끈 뒤 클릭 삼킴·손가락은 기본·그냥 누르면 열림 / 모래시계 마우스·탭 / 사파리 두 손가락 집기 축소.
  - 회귀: `home-menu`·`mon-info`·`safari`·`safari-catch`·`box`·`casino`·`turn-cost`·`title-match`·`evolve-bubble`·`training`(메뉴 6칸으로 기대값 고침)·`parttime`·`free-battle`·`dev-home-camera`·`tsc`·`build`.

## 최근 작업 (2026-10-21): 타이틀 매치 (배틀 > 타이틀 매치) + 개발자 모드 '타이틀 매치' 탭
- **자료**: `자료/ui/타이틀매치/` — `title_matches (1).json`(140개: 봄·여름·가을·겨울 35개씩, ★1~5), `02_charcoal_blue.png`(배경), `medal.png`(클리어 표시), 라인업 txt.
  - `scripts/import-title-matches.mjs`(한 번 실행) → **`scripts/title-matches.json`(원본)** → copy-assets → `public/assets/data/title_matches.json`. 종은 roster key, 팀원 모양은 리그와 같은 `LeagueMember`.
  - 게임에 없는 폼 5마리(히트로토무·한밤 루가루암·블랙/화이트 큐레무·백마 버드렉스)는 **기본 모습**으로, 못 가지는 특성은 첫 특성으로 바꿨다(사용자 결정). 그래서 그 4매치(summer_17·winter_32·33·34)에는 '배울 수 없는 기술' 경고가 남는다(배틀은 그 기술 그대로 쓴다).
  - 배경 → `ui/title/title-bg.png`, 메달 → `ui/title/medal.png`(96²) (`scripts/brave-ui.mjs`).
- **규칙**(`src/app/titleMatch.ts`, 데이터 모양·정규화는 `src/app/titleMatchData.ts` — vite.config 도 쓰므로 DATA 에 기대지 않는다):
  - 지금 계절의 매치만, ★ 탭으로 나눠 보인다.
  - **첫 클리어 승리만 보상**: 골드 ★1 500 · ★2 1,000 · ★3 2,000 · ★4 3,000 · ★5 4,000(`TITLE_REWARD`) + 경험치(프리배틀 공식 `applyBattleResult`, 등급 성장 제한 그대로). 클리어 기록 `career.flags['titleClear:<id>']`.
  - 다시 이기면 연습 경기(골드·경험치 없음), 지거나 비기면 보상 없음. **승패와 상관없이 턴이 흐르고** 목장으로 간다. [나가기]는 턴을 안 쓴다.
  - **규정 강제**(`ineligibleReason`): 허용/금지 타입·Lv 이하·메가스톤 금지·전설·환상 금지(`exp wild === false`)는 회색으로 못 고름. 도구 금지는 경기에서 도구만 뺀다. 출전은 playerCount 마리 **이하**.
  - 레벨: 레벨 고정은 양쪽, 아니면 Lv.50 초과를 50으로(양쪽, `battleLevel`). 경기용 사본만 바꾸고(`playerBattleOwned` — 경험치도 그 레벨 시작값으로 맞춰야 normalizeOwned 가 레벨을 되돌리지 않는다) 세이브는 그대로.
  - 상대는 AI(교체 허용, 메가 자동).
- **화면**(`src/ui/titleMatchScreen.ts`·`.css`, 사용자가 고른 A안):
  - 테마: 기본은 어두운 테마(02_charcoal_blue, 사용자 결정). 밝은 테마 후보(08_monochrome → `ui/title/title-bg-light.png`, `data-theme="light"` CSS)는 `TitleMatchScreen.theme = 'light'` 로 켤 수 있게 남겨 두었다(캡처 `title-match-light-list/detail.png`).
  - 1280×720 한 장, 위 '타이틀 매치 · 봄' · [★1]~[★5](기본 ★1) · 오른쪽 위 [나가기].
  - 카드 세로 목록(스크롤바 숨김): ★·제목·형식 태그·규정 / 설명 / 상대 얼굴(박스 아이콘은 종마다 크기가 들쭉날쭉해 초상화) / 보상(클리어하면 '연습 경기') · 메달(오른쪽 위).
  - 카드를 누르면 그 매치만 크게(상대 초상화·경기 Lv·규정·설명·보상) + 아래 출전 선택(위반은 회색+이유, 순서 번호) + [뒤로]·[출전 (n/N)], 제목 앞 턴 모래시계.
  - 결과창은 `BattleResultScreen` 의 `title` 옵션: 이기면 제목 '<매치 이름> 클리어!', 그 밑에 보상 정보만('보상 500 G' / '연습 경기 — …', 경험치는 아래 게이지에 보이므로 글에서 뺐다 — 사용자 지시), 지면 '패배…' + '보상 없음 — …'.
  - 클리어 메달 크기: 목록 카드 96px(처음 48의 2배, 사용자 지시)·상세 88px. 메달 자리만큼 보상 글을 왼쪽으로 민다.
  - main.ts: `openTitleMatch` · `startTitleMatch` · `finishTitleMatch`. 홈 메뉴 '타이틀 매치'는 이제 ACTIONABLE.
- **개발자 모드 '타이틀 매치' 탭**(`src/ui/titleMatchEditor.ts`·`.css`):
  - 계절 탭(개수)·★ 거르기·목록([+ 추가]·[삭제]·▲▼ 순서).
  - 이름·설명·★·형식·내 쪽/상대 쪽 수·규정(Lv 이하·양측 Lv 고정·메가/도구/전설 금지·허용/금지 타입 체크)·상대 멤버 카드.
  - 경고(이름 없음·팀 수≠상대 수·같은 종·메가스톤 2개 이상·허용/금지 겹침·종/기술/도구)는 저장을 막지 않는다.
  - [저장] → `POST /__dev/title-matches`(vite.config.ts) → 원본·게임 파일 둘 다. [되돌리기].
  - 멤버 카드·검색 고르기는 리그 설정에서 **`src/ui/memberEditor.ts`**(`MemberKit`·`buildPickLists`·`memberWarnings`)로 꺼내 둘이 같이 쓴다.
- 검증:
  - 새 `title-match` 30: 데이터 140·35×4·종/기술/도구·폼 기본형·레벨 보정·도구/메가 금지·고정 레벨 / 배경·제목·★1 기본·탭·스크롤·카드 / 규정 회색·수 제한 / 첫 승 +500 G·경험치·flag·턴 / 메달·연습 경기 / 패배 / [나가기] 턴 없음.
  - 새 `title-editor` 15: 탭·계절·거르기·폼·저장 → 파일·다시 읽기·추가 경고·되돌리기·원래 파일 복구.
  - 회귀 `league-editor` 36(공용 부품으로 바꾼 뒤)·`home-menu`·`free-battle`·`battle-speed`·`casino`·`tsc`·`build`.
  - 캡처 `title-match-list/detail/result.png`·`title-editor-shot.png`.

## 최근 작업 (2026-10-21): 홈 메뉴에 [배틀] (상점과 외출 사이)
- 홈 메뉴(`src/ui/homeMenu.ts`)가 포켓몬 / 훈련 / 운영 / 상점 / **배틀** / 외출 여섯 칸. 배틀을 누르면 위로 **프리배틀 · 타이틀 매치** 두 칸이 펼쳐진다(사용자 지시). 외출은 사파리존 · 아르바이트 · 카지노.
  - 프리배틀 → `openBattleLobby`(main.ts `menuId === 'battle'`). 타이틀 매치는 준비중(`SOON`, 화살표 커서·무반응).
- 프리배틀 로비(`src/ui/battleLobby.ts`)는 예전 첫 화면(프리배틀/타이틀 매치 고르기, `hub`)을 지우고 **난이도부터** 연다. 난이도에서 [뒤로]·Esc 는 로비를 닫는다. 턴 모래시계는 로비 제목 '프리배틀' 앞(`.battle-title`).
- probe: `home-menu` 25(여섯 칸·배틀 하위 두 칸 세로·타이틀 매치 무반응·외출 세 칸, 흔들리던 `boxTrainingNoop` 을 요소 수 비교로 고침), `free-battle` 42, `turn-cost` 14(제목 모래시계로 다시 씀), `casino`·`parttime`(외출 세 칸), `battle-team`·`battle-speed`·`battle-result`·`battle-hub`·`transition`(배틀 > 프리배틀 길로), `tsc`·`build`. 캡처 `home-menu-battle.png`.

## 최근 작업 (2026-10-21): 포켓몬 클릭 → 바로 정보창 (머리 위 [정보] 버튼 없앰)
- 목장·사파리(`src/ui/devHomeScreen.ts`): 포켓몬을 클릭(6px 안·350ms 안에 뗌, `CLICK_MOVE`·`CLICK_MS`)하면 `selectMon` 이 곧바로 오른쪽 아래 정보창을 연다(사용자 지시). 끌기·길게 누르기는 열지 않는다. 지도의 다른 곳·Esc 로 닫는 것은 그대로, 휴지통으로 지운 포켓몬이면 정보창도 닫힌다. `.home-info-button`·`placeInfoButton` 은 지웠다.
- 검증: `mon-info` 21(DEV·플레이어 목장: 끌기·길게 누르기는 안 열림, 클릭 → 정보창, 버튼 없음, 빈 땅·Esc 닫기, 다시 클릭하면 열림), `safari` 64, `evolve-bubble` 40, `box` 36, `tsc`·`build`.

## 최근 작업 (2026-10-21): 프리배틀 야생은 스스로 교체하지 않는다
- `TeamSetup.noSwitch`(`src/game/game.ts`, `TeamPick` 에도 같은 칸, `main.ts` `loadTeam` 이 넘긴다): 참이면 AI 의 주기적 교체 판단(`chooseSwitch`)을 건너뛴다. 프리배틀 야생 팀만 `noSwitch: true`(사용자 지시). 쓰러진 뒤 다음 포켓몬 내보내기와 유턴·날려버리기 같은 기술로 인한 교체는 그대로다. 지하 투기장(1:1)·개발용 선택 화면 AI 는 그대로.
- 검증: 새 `wild-no-switch`(AI 대 AI 3:3 18판: noSwitch 쪽 살아 있는 교체 0번, 대조군 기본 AI 37번 / main.ts 야생 팀 설정), `free-battle`, `tsc`·`build`.

## 최근 작업 (2026-10-21): 지하 투기장은 최종진화형만 + 무작위 지닌 도구
- `rollArenaPair` 후보에 `expProfileOf(entry).final !== false` 를 더했다(사용자 지시). `final` 은 `scripts/fetch-exp.mjs` 가 새로 굽는다: 그 종에서 진화하는 종이 하나도 없으면 true(진화 방법 무관, 진화 없는 종 포함). 게임 화면에는 표시하지 않는다(사용자 지시 — 코드·자료에만). 다시 받은 `pokemon-exp.json` 은 `final` 말고 바뀐 값이 없다(확인함).
- 측정(1,000쌍): 큰 쪽 승률 평균 78.2% → 78.0%, 75% 넘는 쌍 63.5% → 62.6%, 90%(상한) 37.8% → 34.9% — 진화 단계보다 상성·한 방 타수 차가 승률 차를 만든다.
- **무작위 지닌 도구(변수, 사용자 지시)**: `arenaItem`/`arenaItemPool`(`src/app/casino.ts`)이 두 마리에게 도구 하나씩. 뺀 것: 메가스톤·특정 종 전용(`only`)·나무열매 전부·날씨(바위류·만능우산·방진고글)·필드(시드·그라운드코트)·구속(조임밴드·끈기갈고리)·소리(목스프레이)·교체(탈출버튼·탈출팩·레드카드·아름다운허물)·부스트에너지·통굽부츠. 타입 강화 도구(타입 도구·플레이트·주얼, `TYPE_BOOST_ITEMS`)는 그 포켓몬 타입과 같은 것만, 나머지는 같은 확률(73종 남짓). 카드 특성 줄 밑에 아이콘·이름·설명이 보이고(배팅 전 공개), **예상 승률·배당에는 넣지 않는다** — 승률 띠 밑에 `지닌 도구는 승률계산에 포함되어 있지 않습니다.` 설명이 길면 육각형이 줄어든다(`.arena-hex` flex).
- 검증: `casino` 42(`finalOnly`·`arenaItems`·`typeItemsOwnType`·`oddsIgnoreItem`·`itemNote`·`cardFits` 추가), `tsc`·`build`.

## 최근 작업 (2026-10-21): 마스터 등급·리그 추가 + 등급별 수치 표 하나로 (`src/app/ranks.ts`)
- **등급 6개**(사용자 지시): 주니어 → 슈퍼 → 하이퍼 → **마스터(새로, 하이퍼와 브레이브 사이)** → 브레이브 → 챔피언. `RANK_TABLE` 한 곳에서 모든 수치를 읽는다(`rankColumn`):

  | 등급 | 성장 레벨 제한 | 배팅 상한 | 사파리 야생 최대 Lv | 목장 수용량 |
  |---|---|---|---|---|
  | 주니어 | 20 | 1,000 | 10 | 6 |
  | 슈퍼 | 30 | 2,000 | 20 | 10 |
  | 하이퍼 | 40 | 3,000 | 30 | 15 |
  | 마스터 | 50 | 4,000 | 40 | 20 |
  | 브레이브 | 65 | 5,000 | 50 | 25 |
  | 챔피언 | 100 | 10,000 | 65 | 30 |

  - 읽는 곳: `POBRE_RANKS`(HUD·HUD 설정), `BET_LIMITS`·`BET_RANKS`(카지노, (정보) 팝업 6줄), `SAFARI_MAX_LEVEL`, `RANCH_CAPACITY`. 모르는 등급·옛 세이브는 주니어(`rankOf`).
  - **이름**: 챔피언만 '챔피언'(뒤에 '트레이너' 없음, UI·설명 모두), 나머지 'n 트레이너'(`rankLabel`).
- **성장 레벨 제한**: 게임 최대 레벨 50 → **100**(`LEVEL_MAX`, `EXP_LEVEL_MAX`). `applyBattleResult` 가 경험치 상한을 `expForLevel(no, levelCapOf(등급))` 로 둔다 — 제한에 닿으면 **넘친 경험치는 버려지고**, 등급이 오르면 그때부터 다시 쌓인다. 이미 제한보다 높은 포켓몬은 레벨을 깎지 않고 경험치만 0. 결과창: `Lv.20 (제한)` · `레벨 제한 (주니어 Lv.20)`.
- **리그**: 5개(주니어 8 · 슈퍼 8 · 하이퍼 12 · **마스터 12** · 브레이브 12) − 플레이어 = **CPU 트레이너 51명**(trainer-1~7 주니어, 8~15 슈퍼, 16~27 하이퍼, 28~39 마스터, 40~51 브레이브), 리그별 로스터 5칸. 빈 로스터 레벨 옮김은 임시값 `LEAGUE_LEVEL_STEP` 대신 **리그 기준 레벨 = 등급 성장 제한(20·30·40·50·65, `LEAGUE_BASE_LEVEL`)** 차이. 빈 뼈대 json 두 개를 51명으로 다시 만들었다. 챔피언 리그는 여전히 없다(브레이브 1등 = 챔피언 등급).
- **사파리 야생의 들판(map_01)은 종족값 합 350 이하만**(사용자 지시, `SAFARI_MAP_RULES`): `safariPool` 이 거르고, 맵 목록 설명에 `약한 포켓몬들만 출현합니다.` 를 붙인다(map info.json 은 그대로). 두 문장이 되며 목록이 2px 넘쳐 `.safari-list` 줄 간격 10 → 8.
- 검증: 새 `rank-table` 12(표·이름·제한·버림·승급 후 재성장·결과창 문구), 갱신 `casino` 36·`safari` 64(570마리·들판 ≤350)·`safari-catch` 50·`dev-home-hud` 22·`league-editor` 36·`free-battle` 39, 회귀 `box`·`move-learn`·`evolve-bubble`·`training`·`parttime`·`tsc`·`build`.
- **아래 2026-10-21 이전 항목의 등급 수치(배팅 1000~5000, 사파리 10~50, 목장 6~25, 리그 4개·39명, 최대 Lv.50)는 이 표로 바뀌었다.**

## 최근 작업 (2026-10-21): 리그 1단계 — 21일·주차·요일 달력 + 리그 데이터 + 개발자 모드 '리그 설정'
- **리그 결정(사용자)**: 여름·겨울에 리그, 그 전 계절(봄·가을) 3주차에 로스터(최대 6) 등록. 리그 4개(주니어 → 슈퍼 → 하이퍼 → **브레이브가 마지막**, 챔피언 리그는 없음 — 사용자 지시. **트레이너 등급 '챔피언'은 남는다: 브레이브 리그 1등이면 챔피언 등급**, `CHAMPION_RANK`) × 인원 **주니어 8 · 슈퍼 8 · 하이퍼 12 · 브레이브 12**(하이퍼부터 12명, 사용자 결정, `LEAGUE_SIZES`)(**이 게임에서 팀 = 트레이너**, 사용자 지시 — 팀 이름 칸 없이 트레이너 이름 하나), 모든 리그 같은 달력 월·수·금 7라운드(1주 월수금·2주 월수금·3주 월, `LEAGUE_ROUNDS`) — 8명 리그는 풀리그, **12명 리그는 스위스 방식**(1라운드 무작위, 이후 승점 비슷한 사람끼리·이미 만난 상대 피함, 사용자 결정 C안), 1·2위 결승 5판 3선, 정규 3판 2선(판마다 6마리 중 3마리), 상위 2명 승급·하위 2명 강등(주니어 강등 없음). **내가 없는 리그도 돌고 승강이 일어나며 뉴스로 들린다**(2단계).
- **달력**(`src/app/gameTime.ts`): 한 계절 **21일 = 3주**. `weekOf`(1~3)·`weekdayOf`(1일 = 월)·`isWeekend`(토·일). 옛 세이브의 날은 그대로.
- **HUD**(`src/ui/pobreHud.ts`·`.css`, 사용자가 고른 C3안 + 손봄): 계절 이름(24px) 아래 작게 `1년차 · 1주`(12px, 주차의 '차'는 뺌), 날은 크게 `6일`(29px) + `(토)`(15px). 토·일 요일 글자는 빨강(#d0261b). 후보 캡처 `hud-day-A/B-*.png`, `hud-day-C1~3.png`, 확정 `hud-day-final.png`.
- **리그 데이터**(`src/app/league.ts`): 8+8+12+12 = 40칸 − 플레이어 = **CPU 트레이너 39명(trainer-1~39, `LeagueTrainer`)** 한 목록. 트레이너: 이름·그림·색·**시작 리그**(주니어 7·슈퍼 8·하이퍼 12·브레이브 12명: trainer-1~7·8~15·16~27·28~39)·**리그별 로스터 4칸**(최대 6마리: 종·Lv·성격·특성·기술 4·도구·개체값·노력치·이로치·성별). 빈 로스터는 `rosterFor` 가 가까운 아래(없으면 위) 리그 로스터를 리그 차이 × `LEAGUE_LEVEL_STEP`(15, 임시값) 만큼 레벨을 옮겨 쓴다. `normalizeLeagueSettings` 가 39명·6마리·기술 4·Lv 0~100 으로 맞춘다(브라우저 자료에 기대지 않아 vite.config.ts 도 쓴다).
  - 원본 `scripts/league-settings.json`(빈 39명 뼈대, `{ trainers: [...] }`) → 게임 `public/assets/data/leagues.json`(copy-assets 도 복사). 트레이너 그림 원본 `자료/league/trainers/<트레이너id>.<확장자>` → `public/assets/league/trainers/`.
  - 개발 서버 `POST /__dev/league-settings`(정규화해 두 파일에 씀), `POST /__dev/league-image`({trainerId, ext, data base64} / {trainerId, remove:true}).
- **개발자 모드 '리그 설정' 탭**(`src/ui/leagueEditor.ts`·`.css`, `devTools.ts` 탭, `main.ts` 가 roster 넘김·`__pbl.devTools`/`toggleDevTools`): 위 리그 탭(시작 리그 정원 `n/정원`, 안 맞으면 노랑) → 왼쪽 그 리그에서 시작하는 트레이너 목록 → 오른쪽 트레이너 이름·트레이너 색·시작 리그·그림(눌러 고르기/끌어 놓기, 미리보기) + 리그별 로스터 탭 4개(빈 로스터는 '○○ 리그 로스터를 레벨만 맞춰 씀' 안내) + 멤버 카드(포켓몬 검색·Lv·성격(한글 ↑↓)·특성(그 종)·도구 검색·성별·이로치·기술 4(그 종이 배우는 기술 목록)·접은 개체값/노력치). 포켓몬·기술·도구 칸은 **검색 고르기 칸**(datalist 는 앱 창에서 휠 스크롤이 안 돼 바꿈): 누르면 목록(최대 300개, 휠 스크롤), 이름·번호·영문 id·타입으로 거르기, 클릭 또는 ↑↓ Enter, 기술 목록은 그 종이 배우는 기술만(타입·위력 표시). 경고(트레이너 이름 없음, 모르는 종·기술·도구, 배울 수 없는 기술, 노력치 510 초과, 시작 리그 정원)는 저장을 막지 않는다. [저장]은 새 그림을 먼저 올리고 데이터를 쓴다, [되돌리기]는 마지막 저장본.
- **2단계로 미룬 것(제안, 사용자 확인 필요)**: 결승 3주차 토(5판 3선)·시상 3주차 일, 경기는 경기일 밤 1턴(안 하고 넘기면 기권패), 다른 경기는 헤드리스 즉시 계산(한 판 ~50ms), 강등 시 등급 하락이지만 목장 수용량은 '도달한 최고 등급' 유지, 리그 레벨대(`LEAGUE_LEVEL_STEP`) 확정, 뉴스.
- 검증: `game-time` 24(21일·주차·요일·HUD), `dev-home-hud` 22, `owned-data`, 새 `league-editor` 36(검색 고르기: 목록 스크롤·이름/번호로 거르기·Enter·클릭·배울 수 없는 기술은 목록에 없음 / 데이터 39명·리그 4개·인원 8·8·12·12·하이퍼 목록 12명·팀 이름 칸 없음·정원·정규화·rosterFor / 탭·정원 표시·시작 리그 목록·편집·로스터 탭·빈 로스터 안내·6마리 상한·정원 경고·그림·저장 두 파일·다시 읽기·되돌리기·원래 파일로 복구·그림 삭제), 회귀 `home-menu`·`free-battle`·`casino`·`training`·`tsc`·`build`. 캡처 `league-editor-filled.png`.

## 최근 작업 (2026-10-21): 사파리 아이템 '눌러 들기'
- `src/ui/safariCatchUi.ts`: 끌어 놓기 대신 아이템을 **한 번 누르면 손에 들린다**(그림이 커서를 따라옴, 메뉴 칸은 `is-held`). 들고 있을 때 포켓몬을 누르면 그 포켓몬에 쓰고, **빈 땅(지도)을 누르면 내려놓는다**(사용자 지시). 다른 아이템 누르면 바꿔 들기, 같은 것 다시 누르면·Esc·우클릭도 내려놓기. 들고 있을 때의 지도 누르기는 캡처 단계에서 받아 지도 끌기·포켓몬 정보로 이어지지 않는다. `ui.holding` 으로 지금 든 것을 본다.
- 검증 `safari-catch` 50(+ 눌러 들기·따라옴·바꿔 들기·다시 누르면/Esc 내려놓기·빈 땅 누르면 내려놓기·지도 안 끌림·들고 포켓몬 누르면 시작·정보창 안 뜸), `safari` 61.

## 최근 작업 (2026-10-21): 도구 그림 연결
- `자료/item/item_images/<id>.webp`(내용은 40×40 PNG, 341장)를 `copy-assets` 가 `public/assets/item/<id>.png` 로 복사한다(`자료/item/*.png` 도 그대로). items.json 342개 모두 그림이 있다(통굽부츠는 나중에 넣은 진짜 webp 160×160 — 이름만 .png 로 복사해도 브라우저가 내용으로 읽는다). 기존 통로(`src/assets/itemIcon.ts`)라 선택 화면 도구 목록·카드와 배틀 기술 패널 도구 이름 앞에 바로 나온다.
- 그림이 매끈해서 `index.html` `.item-icon`·`.move-item` 을 `image-rendering: auto` 로 바꿨다(예전 도트 가정 pixelated). 배틀 패널 아이콘은 12 → 24(사용자: 너무 작다), 위아래 음수 여백으로 줄 높이는 그대로.
- 검증 새 `item-icons` 4(대표 5종 40×40·없는 그림 null·배틀 양쪽 아이콘·보간), `tsc`·`build`. 캡처 `item-icons-panel.png`.

## 최근 작업 (2026-10-21): 정보창 이름 밑 타입·성격
- `MonInfoPanel`(목장 [정보]·박스 오른쪽 공통): 이름 밑 한 줄 `.mi-type-row` 에 타입 배지(타입 아이콘 + 한글, 타입 색 바탕)를 가로로, 그 오른쪽에 성격. 타입 칸을 두 개 폭(132px)으로 고정해 타입이 하나든 둘이든 성격 자리가 같다(사용자 지시). 검증 `mon-info` 20(+ 타입·이름 아래·성격 자리 140px), `box` 36(+ 박스 성격 자리·넘침 없음), `mon-info-ev` 22. 캡처 `mon-info-type-farm.png`, `mon-info-type-box.png`.

## 최근 작업 (2026-10-21): 외출 > 카지노 (지하 투기장 예측)
- **메뉴**: 외출 ▸ 배틀 · 사파리존 · 아르바이트 · **카지노**. 카지노 판(`src/ui/casinoLobby.ts`·`.css`): 제목 위 빨간 `하루 1회 제한`, 지하 투기장 / 포켓몬 레이싱(준비중). 오늘 이미 했으면 투기장 막힘. 턴은 흐르지 않는다(모래시계 없음).
- **규칙**(`src/app/casino.ts`): Lv.50 무작위 둘(레드·블루, 다른 종, 전설·환상·울트라비스트·패러독스 제외 = `wildEligible`, `createWildOwned` + 노력치 510 무작위, 공격기 있음).
  - 예상 승률(사용자 결정 '능력치·상성 공식'): 서로 쓰러뜨리는 타수(상대 HP ÷ 가장 큰 한 방, `baseDamage`×자속×상성) 비 s, 빠른 쪽 ×1.1, `s²/(1+s²)` 를 10~90% 로. 배당 `0.9 ÷ 승률`, 1.1~5배.
  - 판돈 500 단위·최소 500·최대 min(등급 한도 1000/2000/3000/4000/5000, 가진 돈). 적중 = 판돈×배당(원금 포함), 무승부 = 반환.
  - 하루 1회: `player.casinoDay = "계절-날"`(새 선택 필드). [예측 시작]에서 판돈을 빼고 그날을 적어 **먼저 저장**, [나가기]는 횟수 그대로.
- **화면**(`src/ui/arenaScreen.ts`·`.css`, 배경 `02_charcoal_gold.png` → `assets/ui/casino/arena-bg.png`, `brave-ui.mjs`): 사용자가 고른 C안을 세로로 키운 배치 — 양쪽 카드(얼굴·이름·타입·특성·지닌 도구·**능력치 2개×3줄**·기술 4·팀 선택), 가운데 승률·배당 큰 숫자·띠·판돈 −/+·(정보) 등급 한도 팝업·[예측 시작], **[나가기]는 오른쪽 위**(사용자 지시). 팀 미선택 시 `먼저 팀을 골라 주세요` 토스트.
- **흐름**(`main.ts` `openCasino`/`openArena`/`finishArena`): 막 뒤 투기장 → [예측 시작] → 막 뒤 배틀(양쪽 AI, 왼쪽 레드) → 결과 창(`showArenaResult`: 적중!/빗나감/무승부·돈) → 정산 저장 → 막 뒤 목장(HUD 돈).
- **공식 점검**: 헤드리스 배틀 70쌍×4판(280판 14초)으로 맞춰 보니 지수 2 가 가장 잘 맞았다(최적 2.1). 39% 쌍이 90/10 에 걸리는데 실제로도 그만큼 한쪽으로 기운다(예상 90% → 실제 ~100%). 그래서 **90% 쪽 배당 1.10 은 기대값이 +8% 쯤 플레이어 유리** — 바꿀지는 사용자 결정 대기.
- 검증: 새 `casino` 45(규칙 200쌍·승률/배당·판돈·하루 1회·정산 / 메뉴·판·투기장·카드·−/+·정보·토스트·나가기 횟수 유지·예측 시작 저장·양쪽 AI·결과 강제·정산·턴 그대로·같은 날 막힘), 회귀 `home-menu`·`parttime`(외출 4줄)·`free-battle`·`transition`·`mon-info-ev`·`training`·`tsc`·`build`. 캡처 `casino-arena/info/toast.png`, 배치 후보 `arena-layout-A/B/C/C2.png`.

## 최근 작업 (2026-10-20): 피해 배율 0.19 → 0.5 (초반 전투 늘어짐)
- `STATS.damageScale`(`src/game/stats.ts`)을 0.5 로 올렸다(사용자 결정: 전체 배율, 초반 Lv.5 기본기 대면 8~10타 목표). `healScale` 0.5·상태이상/접촉 비율·혼란 위력은 그대로. 원작 피해 기술(`fullDamage.ts`)은 `1/damageScale` 이라 자동.
- 계산(`damage-scale` probe, 성격 노력·IV31): Lv.5 파이리 할퀴기 → 이상해씨 **약 21타 → 9.4타**(평균 2.31 피해/HP 21), Lv.50 피카츄 10만볼트 미러 약 19타 → 8타.
- 실제 판 시간(`damage-scale-battle` probe, 화면 없이 `Game.step()` AI 대 AI 6판 중앙값): Lv.5 파이리 vs 이상해씨 35초 → 13초, Lv.5 꼬부기 vs 피카츄 51초 → 18초, Lv.50 피카츄 미러(야생 기술 무작위라 들쭉날쭉) 81초 → 41초.
- 회귀 `full-damage-moves`·`simple-moves`·`free-battle`·`battle-speed`·`move-learn`·`tsc`·`build`.

## 최근 작업 (2026-10-20): 새 홈 지도(4320×1320) · 세로 고정 카메라 · 대형 목장 8칸
- **지도**: 자료가 `자료/ui/home ui/<계절>_4320x1320.png` 로 바뀌었다(둘레 240px 나무, 위·아래 가운데 길 틈). 땅은 240,240~4080,1080(3840×840).
- **카메라**(`src/ui/homeCamera.ts`): 지도마다 `MapLayout`(world·field·줌 범위·`lockY`)을 넘긴다. `HOME_WORLD`·`HOME_FIELD` 는 없앴다.
  - `FARM_LAYOUT`(목장): 줌 **0.72 고정**(휠 줌 없음), **세로 고정**(y=660, 가로로만 끌기·관성·키보드). 화면에 위·아래 나무 띠가 각 1/3(80px)만 보인다(사용자 결정). 화면 가로는 세계 1778px.
  - `SAFARI_LAYOUT`(사파리): 예전 그대로 4320×2640, 줌 2/3~0.46, 세로 이동 됨.
  - `DevHomeScreen` 이 mode 로 layout 을 고르고, 땅 붙잡기(`clampX/Y`)·`constrainOutside(…, field)`·사파리 자리 뽑기가 각자 땅을 쓴다. 포켓몬 그림 크기 기준 `HOME_DEFAULT_ZOOM`(2/3)은 그대로라 목장에선 8% 크게 보인다.
  - 옛 저장 시점의 세로는 무시되고, 옛 포켓몬 자리는 새 땅 안으로 붙잡힌다.
- **대형 목장 8칸**(땅 세로 8칸에 맞춤, 사용자 결정): `FACILITY_SIZES.l = 8칸·안쪽 6·256px`. 그림은 `fence-trim.mjs` `LARGE_FROM_320`(자료 320px 의 칸 0~3·6~9)로 `fence_256`·`mask_256`·`floor_256` 을 굽는다. 320·512px 는 더 굽지 않는다.
- 검증: `dev-home-camera` 26(세계 4320×1320·줌 0.72·나무 80px·휠 무시·가로만 끌기·양 끝 경계·키보드 세로 없음·땅 벽(위 240·아래 1080)·저장 시점 y=660·옛 배치·계절 그림), `dev-home-build` 46(+ 대형 768·땅 세로에 꼭 맞음·256px 그림), 회귀 `safari` 61·`safari-catch`·`evolve-bubble`·`home-menu`·`box`·`training`·`parttime`·`transition`·`game-time`·`starter-flow`·`tsc`·`build`. 캡처 `home-new-map.png`. `dev-home-camera` 의 포켓몬 끌기 검사는 포켓몬이 걷는 중에 잡히면 가끔 한 번 틀린다(다시 돌리면 통과).

## 최근 작업 (2026-10-20): 카메라 최대 축소 고정 · 목장 규격 바꾸기
- **카메라**: 목장·사파리(같은 `HomeCamera`) 모두 가장 넓게 보는 줌을 `HOME_ZOOM_MIN = 0.46`(세계 약 2780×1565)으로 고정했다(사용자 스크린샷 배율). 예전엔 지도 가로 전체(0.296)까지 넓어졌다. `dev-home-camera` 26·`safari` 61(+ 끝까지 줄여도 0.46).
- **목장 규격**(`src/ui/homeFacilities.ts` `FACILITY_SIZES`): 소형 3×3칸(96px, 안쪽 1칸) / 중형 6×6칸(192px, 옛 소형) / 대형 10×10칸(320px, 옛 중형). 옛 대형 16칸은 없앴다(사용자 결정).
  - 새 소형 그림은 `scripts/fence-trim.mjs` `composeCells` 가 자료 192px 의 칸 [0,1,5](모서리·띠·모서리)를 이어 붙여 `fence_96`·`mask_96`·`floor_96` 으로 굽는다(`copy-assets`). 512px 는 더 굽지 않는다.
  - 저장된 개발용 배치는 `pbl-dev-home-facilities-size` 가 '2' 가 아니면 옛 배치로 보고 옛 소형→중형, 옛 중형→대형, 옛 대형→대형(10칸)으로 옮겨 읽는다(`LEGACY_SIZE`).
  - 검증 `dev-home-build` 44(+ 규격 글·288/576/960·소형 96px 그림·옛 배치 옮기기). 캡처 `home-facility-sizes.png`, `home-zoom-min.png`.

## 최근 작업 (2026-10-20): 아르바이트 + 훈련 손보기
- **메뉴**: `훈련 ▸ 트레이닝`(다시 펼침 메뉴, `direct` 지움), `외출 ▸ 배틀 · 사파리존 · 아르바이트`.
- **공용 조각** `src/ui/stageScene.ts`·`.css`: `pickMonList`(목장 포켓몬 카드에서 한 마리, 배틀 로비 `.sky-mon-card` 모양, 표시·셋째 줄 선택) + `StageView`(테두리 600×343 배경·캔버스 스프라이트·rAF, 모션 `idle`/`attack`(걸어가 공격 반복)/`pace`(좌우 왕복, 오른쪽 행 2·왼쪽 행 6), 결과 글자는 배틀 기술명과 같은 `BattleFX.announce`). CSS 클래스는 `training-frame/stage/canvas/gauge*` 그대로.
- **훈련 바뀐 점**: 제목 `⌛ 트레이닝`. 먼저 카드 목록에서 고르고(◀▶ 없앰, 카드에 `노력치 n / 510`) [다음] → 장면 [훈련 시작]/[뒤로]. **훈련 중에는 아래 버튼 줄이 아예 없다.** Esc: 목록=그만두기, 장면=뒤로. 나머지 규칙·투자·턴은 그대로.
- **아르바이트**(`src/ui/partTimeScreen.ts`·`.css`, 규칙 `src/app/partTime.ts`, 그림 `자료/ui/아르바이트/아르바이트 배경/0N_*.png` → `assets/ui/parttime/<id>.png`):
  - 7곳 발전소(power)·공사현장(construction)·택배 서비스(delivery)·포켓몬센터(center)·약제실(pharmacy)·심령스팟(haunt)·극지 탐험(polar). 우대 타입은 roster 와 같은 대문자 영문 키(`Electric` …).
  - 확률: 기본 대성공 20%(600~800G)·성공 60%(200~400G)·실패 10%(50~100G)·대실패 10%(0G), **우대 타입이면 실패 5·대실패 5·성공 70**(사용자 결정, 카드에 '(성공률 +10%)'). 돈은 10G 단위.
  - 흐름: 4+3 카드(배경 미리보기·우대 타입·수당) → 포켓몬 카드(우대면 초록 '우대') → 시설 배경 장면 → [아르바이트 시작] 5초: 좌우 왕복 + 게이지 + `아르바이트 중...`, 버튼 없음, 게이지 밑에 0.5·1.5…4.5초마다 문구 한 줄(실패=빨강 흔들림, 좋은 일=초록) → 멈추고 `대성공!/성공!/실패.../대실패...` + `+NG` 팝업 → [닫기] 에서 돈 + 턴 1 + HUD.
  - 결과는 시작할 때 정하고 문구를 맞춘다: 5줄 중 실패 문구 대성공 0 / 성공 1~2 / 실패 3 / 대실패 4~5 (좋은 일: 대성공 2·성공 1). 시설마다 보통 6·좋은 일 4·실패 6줄, `{이가}`·`{을를}` 등은 받침에 맞춘 조사(`battleFx.ts` `josa`).
  - 시작 전 [뒤로]·Esc 는 턴 없음. probe 는 `__pbl.partTime` 의 `rng`(첫 값=결과)·`workMs`.
- 검증: 새 `parttime` 41검사(7곳·문구 수·우대 판정·경계 난수 기본/우대·2만 번 비율·수당 범위·결과별 실패 줄 수·5줄 겹침 없음·조사 / 외출 셋째·760 판·모래시계·4+3·미리보기·우대 글 / 포켓몬 목록·우대 표시 / 배경·이름표 / 버튼 없음·Esc 무시·5.0초·문구 1초 간격·왕복(행 2·6, x 160↓·440↑)·성공·팝업 글자 / 돈·턴·HUD / 뒤로·Esc 턴 없음 / 심령스팟 배경·대실패). `training` 59(목록 고르기·뒤로·훈련 중 버튼 없음), `home-menu` 21, 회귀 `box`·`safari`·`free-battle`·`transition`·`tsc`·`build`. 캡처 `parttime-jobs/pick/working/result.png`, `training-pick.png`.

## 최근 작업 (2026-10-20): 훈련(노력치) · 홈 메뉴 재배치 · 스카이 버튼 실금
- **홈 메뉴**: `[포켓몬][훈련][운영][상점][외출]` — 운영 자리에 훈련, 일정은 뺐고 운영은 그 다음 자리(준비중). 포켓몬 하위는 `박스`만. 훈련은 하위 판 없이 누르면 바로 열린다(`MenuEntry.direct`).
- **훈련**(`src/ui/trainingScreen.ts`·`.css`, 규칙 `src/app/training.ts`, 그림 `자료/ui/training` → `assets/ui/training/training-bg.png`·`sandbag.png`):
  - 로비와 같은 760 스카이 판, 제목 앞 모래시계. 테두리 친 배경(250×143 → 600×343, 픽셀 그대로), 오른쪽 샌드백(×3.6), 왼쪽 내 포켓몬(PMD 시트 **오른쪽 행 = 샌드백 쪽**을 본다 — 사용자 확인 2026-10-20).
  - 발 아래 `◀ 이름 Lv ▶` 로 목장 포켓몬을 고른다(시작 전만). [그만두기](턴 없음, Esc 도) / [훈련 시작].
  - 시작: 샌드백 앞까지 걸어가 공격 모션 반복(맞을 때 샌드백 흔들림), 아래 게이지 3초 + `훈련중...` → 모션 멈춤, `대성공!`(20%, +30)·`성공!`(60%, +10)·`실패...`(20%, +5).
  - [다음] → `노력치를 어떤 능력치에 투자할까요?` 여섯 능력치 세로, `[+1][+5][+10]`, [초기화] [완료]. 받은 점수는 다 나눠야 완료. 한도(능력치 252·합계 510) 때문에 넣을 곳이 없으면 '남은 노력치 N은(는) 사라집니다' 알림 뒤 완료 가능.
  - [완료] → 세이브(최대 HP 가 늘면 지금 HP 도) → `ㅇㅇ의 훈련이 끝났다!` + 노력치·능력치 변화 → [닫기] 에서 `advanceTime` 턴 1 + HUD·목장 갱신.
  - probe 는 `__pbl.training` 의 `rng`·`gaugeMs` 를 바꿔 결과·시간을 정한다.
- **스카이 버튼 실금**: 9조각 두께(`skyArt.css` `--skyT/R/B/L`, 펼친 판 `--skyPL/PR`)와 버튼 높이(`.sky-button`·`.home-menu-button`)를 `round(..., 1px)` 로 정수 px 에 맞췄다. 사파리 `--sky` 0.7·0.62 처럼 소수 배율이면 조각 경계가 소수 픽셀에 걸려 창 배율에 따라 실금이 보였다(캡처 1280·1700 폭에선 재현 안 됨 — 사용자 화면에서 다시 확인 필요). 크기는 그대로(반올림 차이 ≤0.5px).
- 검증: 새 `training` 56검사(규칙·경계 난수·비율 2만 번 / 메뉴 순서·바로 열림 / 760 판·모래시계·배경·샌드백·오른쪽 행·왼쪽에 그림·◀▶ / 걷기→공격·맞음·게이지 3.0초·버튼 막힘·Esc 무시·멈춤·대성공 / 여섯 줄·+1·+5·+10·초기화·남은 점수·완료 조건 / 끝 문구·변화·세이브·닫기 전 턴 없음·닫으면 황혼 / 그만두기·Esc 턴 없음 / 한도 6 넣고 4 사라짐·밤 / 실패 글자). 회귀 `home-menu` 22(기대값 갱신)·`box` 34·`safari` 60·`safari-catch` 44·`mon-info-ev` 22·`free-battle` 39·`transition` 28·`tsc`·`build`. 캡처 `training-ready/training/result/allocate/done.png`.

## 최근 작업 (2026-10-20): 패러독스 제외 · 프리배틀에서 아이템/통신 진화체 제외
- **패러독스**(984~995, 1005·1006, 1009·1010, 1020~1023)를 `scripts/excluded-dex.mjs` `EXCLUDED_FROM_WILD`에 더했다 → **운명의 포켓몬 후보(randomPool, 423마리)·사파리·프리배틀** 모두에서 빠진다(운명의 포켓몬 확인창 문구는 그대로, 사용자 지시).
- **프리배틀만**: 아이템 사용·통신으로 진화하는 종(과 그 뒤 진화)은 야생으로 안 나온다(레벨대에 비해 너무 강함, 사용자 결정 — 친밀도·기타 특수 진화는 그대로). `fetch-exp.mjs`가 `pokemon_evolution.csv`의 `evolution_trigger_id` 2(통신)·3(아이템 사용)으로 종마다 `tradeOrItemEvo`를 적고(90종), `freeBattle.ts` `rollWildTeam`이 뺀다. 사파리 `safariPool`은 그대로.
- 자료를 다시 받았다(`npm run fetch-exp` → `npm run assets`).
- 검증: `free-battle` 39(+ 표본에 패러독스·아이템/통신 진화체 없음, 라이츄·나인테일·후딘·괴력몬·팬텀 깃발 true / 리자드·버터플·에브이 false), `safari` 60(+ 패러독스 없음·라이츄는 사파리에 나옴), `starter-flow` 35(+ 운명의 포켓몬 후보에 패러독스 없음), `safari-catch` 44, `build`.

## 최근 작업 (2026-10-20): 화면 전환 로딩 막 + 로그인 화면 볼 빼기·후광 2배
- **로딩 막**(`src/ui/loadingCurtain.ts`·`.css`): 화면이 통째로 바뀌는 5곳 — ① 로그인/파트너 받기 → 목장 ② 목장 → 배틀 ③ 배틀 결과 확인 → 목장 ④ 목장 → 사파리 ⑤ 사파리 → 목장. 로비·박스·기술/진화 창은 지금처럼 바로(사용자 결정).
  - 리듬: 페이드인 0.25초 → 덮인 뒤 최소 0.45초 → 페이드아웃 0.35초(≈1.1초, 실제 측정 1.08~1.18초). 로딩이 더 길면 그만큼 더 머문다(`runTransition`).
  - 그림: 로그인과 같은 움직이는 배경 + 가운데 몬스터볼(높이 70%)이 **2초에 한 바퀴** + 아래 `Loading…`. 모션은 한 번만 만들어(부팅 1.2초 뒤 `preloadLoadingCurtain`) 숨길 때 멈춘다. z-index 2000, 덮인 동안 아래로 입력이 새지 않는다. OS '동작 줄이기'면 페이드·회전 없이.
  - `main.ts` `switchScreen(work)`: 막으로 덮고 work 로 화면을 바꾼 뒤 **아직 덮인 채로 돌려준다** — 그래서 결과 창·로비·사파리 맵 목록처럼 콜백이 끝난 뒤 스스로 닫히는 창이 막 뒤에서 닫힌다(안 그러면 막이 걷힌 뒤 잠깐 보였다 사라진다). 막은 최소 시간을 채우고 혼자 걷힌다. 전환이 겹치면 줄 세운다.
- **로그인 화면**(사용자 지시): 가운데 돌아가는 몬스터볼을 뺐다(`ballOpacity: 0` → `braveMotion.ts`가 볼을 그리지 않음, 줄·입자만). 로고 금빛 후광은 **2배 밝게**(알파 2배·1 상한, 넘치는 겹은 번짐 반경을 키움). 이어서 가장 밝을 때(high)의 바깥 두 겹(중간 14px·1 → 11px·0.72, 먼 30px·0.9 → 24px·0.5)을 낮춰 로고 아래 영문 'POKÉMON BRAVE LEAGUE'가 빛에 묻히지 않게 했다(사용자 요청). 글자에 붙는 가까운 빛은 그대로.
- 검증: 새 `transition` 28검사(다섯 곳 각각 나타남→불투명→걷힘·덮이기 전엔 이전 화면 그대로·리듬 0.95~2.5초·걷히면 모션 멈춤, 전환 뒤 화면 상태, 막 모양, 연달아 두 번 줄 세우기). `login-motion` 16(볼 없음·가운데 그대로·줄 움직임). 회귀 `starter-flow`·`starter-return`·`home-menu`·`free-battle`·`move-learn`·`evolve-bubble`·`safari`·`safari-catch`·`box`·`game-time`·`turn-cost`·`battle-speed`·`owned-data`·`mon-info`·`build` 통과. 캡처 `transition-covered.png`, `login-motion-0.png`(후광 가장 밝을 때).

## 최근 작업 (2026-10-20): 로그인 화면 움직이는 배경 (web_motion_asset)
- 자료 `자료/ui/web_motion_asset/`: Canvas 2D 모션 클래스 `brave-motion.js`(의존성 없음, `README_KO.md`) + `assets/background.png`(1672×941, 로그인 정지 그림과 같은 그림) + `assets/pokeball.png`. `assets-data.js`(2MB 데이터 번들)는 오프라인 데모용이라 쓰지 않는다.
- `copy-assets.mjs`: 두 그림 → `public/assets/ui/brave/motion/`. 클래스는 `src/ui/braveMotion.ts`(`createBraveMotion`)로 옮겼다(레이어 분리·이동·회전 수치 그대로).
- 로그인 화면(`loginScreen.ts`): 루트 안 `<canvas class="login-motion">`(z-index −1 — 루트가 쌓임 맥락이라 배경 위·내용 아래, 클릭 통과). 파랑 줄·입자는 위로, 보라는 아래로 대각선을 따라 흐르고 가운데 몬스터볼이 8초에 한 바퀴. **몬스터볼 지름 = 화면 높이 70%**(사용자 결정, 미리보기 슬라이더 최대). 준비 전·실패 시에는 기존 정지 그림(login.png)이 보이고, 준비되면 서서히 나타난다. OS '동작 줄이기'면 첫 장면만. 로그인 화면이 닫힐 때 `destroy()`.
  - 처음 시작이면 로그인 화면은 파트너 고르기 화면 밑에 남아 있다가 목장이 열릴 때 닫힌다 → 그동안 모션도 밑에서 돈다(보이지 않음).
- **로고 금빛 후광**(같은 날 사용자 요청): `.login-logo`에 금색 `drop-shadow` 세 겹(그림의 불투명 모양 = 글자 테두리를 따라 번짐). `login-logo-breathe` 3.2초 주기로 약함(`--login-logo-glow-low`) ↔ 강함(`--login-logo-glow-high`)을 오가 숨쉬듯 보인다. OS '동작 줄이기'면 강함으로 고정. 캡처 `login-glow.png`(약함/강함 나란히).
- 검증: 새 `login-motion` 16검사(+ 로고 후광 애니메이션·drop-shadow 금색·0%/50% 세기 다름)(캔버스 1672×941·화면 꽉 채움·뒤/클릭 통과·준비·70%·재생·0초/3초 장면 다름(볼·줄)·시간 흐름·목장 열면 destroy·캔버스 제거). 회귀 `starter-flow` 34·`home-menu` 20·`dev-home` 34·`typecheck`·`build`. 캡처 `login-motion-0.png`·`login-motion-3.png`.

## 최근 작업 (2026-10-20): 포켓몬 박스 화면 (포켓몬 > 박스)
- **자료**(`자료/ui/pokemon box ui/`): `preview.jfif`(소드·실드 박스 레이아웃 예시), `regular/·shiny/`(박스 아이콘 68×56, 영문 이름 슬러그 파일명 1540장씩), `IMAGE_NAMING.md`·`MAPPING_REPORT.md`.
  - `copy-assets.mjs`: roster 항목마다 `en`을 슬러그로 바꿔(♀→-f, ♂→-m, 마침표·따옴표 제거) 찾고 `assets/box/<regular|shiny>/<roster key>.png`로 굽는다. 맞지 않는 종은 `BOX_ICON_ALIAS`(냐스퍼·냐오닉스 ♂/♀ 따로 → `<key>-f.png`, 우라오스 → 일격의 태세). 어느 key 에 아이콘(이로치·암컷)이 있는지 `data/box_icons.json`. **roster 1083개 전부 있음.** 없으면 게임이 초상화로 대신한다.
- **보관 규칙**(`src/app/boxStorage.ts`): 박스는 30칸 배열(빈칸 `''`, 옛 짧은 배열은 30칸으로 늘림), **차면 늘어남**(모든 박스가 차면 빈 박스를 하나 붙인다). `moveMon(from, to)`: 차 있으면 서로 바꾸기, 목장 빈칸으로 넣기는 등급 수용량까지(`목장이 가득 찼습니다 (n마리)`), 목장 마지막 한 마리는 박스로 못 뺀다(`목장에는 한 마리 이상 있어야 합니다`). 사파리 `addCaught`도 이 규칙(`putInBox`)으로 박스 빈칸을 채운다.
- **화면**(`src/ui/boxScreen.ts`·`.css`, `main.ts` `openBoxScreen`): 사용자 결정
  - 레이아웃은 예시처럼 밝은 회보라 바탕·왼쪽 위 초록 사선·흰 알약 머리. **왼쪽 세로 줄 = 목장**(`목장 n/수용량`, 칸 2열, 넘치면 그 줄만 스크롤) · 가운데 `◀ 박스n ▶`(n/30) + 6×5 · 아래 `[리스트]`(준비중) `[검색]` · 오른쪽 = **목장 [정보] 창을 박스 색으로**(`.box-info .mi-panel` 덮어쓰기, 저지 문구는 정보창 그대로).
  - **칸은 정사각형**(박스 102×102, 목장 74×74). 아이콘은 박스 **1.5배**(102×84, 사용자 요청)·목장 1.05배, 칸 밖으로 안 나간다. 그림이 프레임 아래에 앉아 있어 조금 올려 가운데로(사용자 요청: 오른쪽 판을 줄이고 박스를 넓힘).
  - **끌어다 놓기**로 옮긴다(목장↔박스·목장 순서·박스끼리). 끄는 그림이 따라오고 놓을 칸이 노랗게. 끌고 `◀ ▶` 위에 0.55초 머물면 박스가 넘어간다. 그냥 누르면 오른쪽에 정보. 칸 위에 마우스를 올리면 '이름 Lv.n' + 빨간 ▼.
  - 옮길 때마다 바로 저장(`onChange`). 닫기(버튼·Esc)하면 목장 포켓몬을 새 목록으로 다시 세운다.
  - `[검색]`: 이름(닉네임)으로 목장 → 박스1 → … 순서 첫 포켓몬, 그 박스로 가서 칸을 반짝이고 정보. 없으면 '찾는 포켓몬이 없습니다'.
- **검증**: 새 `box` 34검사(규칙: 30칸·옛 배열·차면 새 박스·박스→목장·목장 가득·최소 1마리·바꾸기·찾기 / 화면: 목장 3/6·박스1 30/30·아이콘 68×56·이로치 아이콘·리스트 준비중·아이콘 키움·칸 안·목장 가로 스크롤 없음·정사각형·검색 줄 화면 안·커서·누르면 정보·정보 판 밝은 판·끌기 그림·박스→목장 저장·29/30·목장 순서 바꾸기·◀▶·끌고 ▶ 머물러 넘기기·다른 박스 칸에 놓기·검색 찾음/없음·Esc 두 번 닫기·목장 4마리). 회귀 `home-menu`·`safari-catch`·`safari`·`free-battle`·`mon-info`·`mon-info-ev`·`evolve-bubble`·`build` 통과.
  - 캡처 `box-open.png`, `box-drag.png`.
- 게이지 미니게임 TS 이식(`src/ui/gaugeMinigame.ts`)은 '사파리 포획' 때 이미 끝났다.
- **아직**: `[리스트]`, 박스 이름 바꾸기, 놓아주기, 박스 배경.

## 최근 작업 (2026-10-20): 사파리 포획 (볼·먹이·돌 → 미니게임 → 흔들림 → 포획/도망)
- **자료**(`자료/ui/safari zone/`): `catch.json`(경계도 기본 20·0~100, 포획 보정 1.0·0.5~2.0, 볼 실패 경계 +10 / 먹이 경계 −35·보정 −0.2 / 돌 경계 +30·보정 +0.4, 볼 배율 1.0/1.5/2.0), `ball/·food/·throw/`(몬스터볼·슈퍼볼·하이퍼볼·오랭열매·가벼운돌 webp), `미니게임 가이드/`(게이지 타이밍 미니게임 패키지).
  - `copy-assets.mjs`: 아이템 → `public/assets/safari/items/<이름>.webp`, `catch.json` → `data/safari_catch.json`.
  - `fetch-exp.mjs`: `pokemon_species.csv`의 `capture_rate`를 종마다 `catchRate`로 더 적는다(`npm run fetch-exp` → `npm run assets`).
- **규칙**(`src/app/safariCatch.ts`, 난수는 `rng`로 받는다): 사용자 결정
  - 기본 포획률 = capture_rate ÷ 255 × 0.5(캐터피 50%·스타터 8.8%). 최종 = 기본 × 볼 배율 × 포획 보정 + 미니게임 보너스(**대성공 +50%p · 성공 +30%p · 손이 떨렸다 0**, 더하기), 최대 100%.
  - 흔들림: 성공 3번, 실패 1~3번 무작위. 볼 실패·먹이·돌 **모든 행동 뒤** 도망 판정(`random(0,100) < 경계도`). 경계도·보정은 야생 한 마리마다, 사파리 안에서만(세이브 안 함). `loadCatchRules()`가 `safari_catch.json`으로 수치를 맞춘다.
  - 볼별 미니게임 편도 시간: 몬스터볼 320ms / 슈퍼볼 400 / 하이퍼볼 480(원본 250은 너무 어렵다고 가이드에 적혀 있다).
  - **목장 수용량 = 트레이너 등급별**(주니어 6·슈퍼 10·하이퍼 15·브레이브 20·챔피언 25, `RANCH_CAPACITY`). 넘치면 박스(30칸씩). `career.party`의 뜻을 '목장에 있는 포켓몬'으로 넓혔다(배틀 출전은 그중 최대 3). 잡은 개체는 HP 가득·친밀도 70·받은 때 지금, 개체값·성격·기술·이로치는 그대로.
- **미니게임**: 가이드의 `gaugeMinigame.js`를 `src/ui/gaugeMinigame.ts`(`createGaugeMinigame`)로 옮겼다. 판정 수치·연출 그대로, CSS는 원본 그대로(`gaugeMinigame.css`). 원본 트랙 폭이 `vmin`이라 사파리에서는 `.safari-gauge`가 380px로 못박는다. 게이지 위 글은 끄고 판정 글은 포켓몬 머리 위 팝업으로 낸다.
- **화면**(`src/ui/safariCatchUi.ts`·`.css`, `DevHomeScreen` safari 모드가 `catchUi`로 만든다):
  - 아래 가운데 스카이 버튼 [몬스터볼 ▾][먹이][돌], 각 ∞. 몬스터볼을 누르면 위로 3종. 아이템을 누른 채 끌면 그림이 따라오고(포켓몬 위면 빛남) 포켓몬 위에서 놓으면 시작, 빈 곳이면 취소.
  - 볼: 게이지 → 팝업 '대성공! 포획률 +50%!' / '성공! 포획률 +30%!' / '손이 떨렸다!' → 볼이 포물선으로 날아가 포켓몬이 볼로 바뀜 → 흔들림 → 성공(별 8개 + '포획 성공!', 맵에서 사라짐, 세이브 저장, 박스면 '박스로 보냈다!') / 실패(볼이 열리고 다시 나옴 → 도망 판정).
  - 먹이 '먹이에 정신이 팔렸다!', 돌 '화가 났다!' → 도망 판정. 도망: VFX `0172/000`(14프레임)을 1초 + '도망쳤다!' → 사라짐. 안 도망치면 다시 걷는다.
  - 팝업은 배틀의 `BattleFX`를 사파리에 하나 더 만들어 쓴다(`.safari-fx`, `--u: 1px`). 기술명과 같은 글자로 아무 글을 띄우는 `BattleFX.announce(target, text, color)`를 더했다.
  - 상호작용 중에는 `setPaused(true)`로 지도 입력을 막고 그 포켓몬을 세워 둔다. 포획은 턴을 쓰지 않는다.
- `main.ts`: 사파리 화면 `onCaught` → `addCaught` → 저장. 퇴장하면 목장을 새 파티로 다시 세운다.
- **검증**: 새 `safari-catch` 44검사(규칙: 기본 포획률·볼 배율·보너스·상한·먹이/돌/자르기·흔들림·도망·수용량/박스·잡은 개체 상태 / 화면: 메뉴 3개·볼 3종·∞·자리, 빈 곳 취소, 끌어 놓기 시작·빛남, 돌 팝업·경계/보정, 미니게임 마커=슈퍼볼, core/mid/outer 멈춤과 팝업 3가지, 볼로 바뀜, 별·'포획 성공!'·사라짐·세이브 목장, 실패+안 도망 2번·경계 +10, 실패+도망 1번·VFX 0172·'도망쳤다!'·사라짐, 먹이 경계 0·보정 0.8, 퇴장 후 목장 2마리). 캡처 `safari-catch-menu/gauge/shake/caught/flee.png`, 한 장에 `safari-catch-stages.png`.
- **아직**: 볼·먹이 재고·돈(재고 무한), 포획 기록·도감. (박스 화면은 같은 날 '포켓몬 박스 화면' 절에서 넣었다.)

## 최근 작업 (2026-10-20): 정보창 개체값 저지 등급·nV 배지 + [노력치 확인] 보기
- **육각형이 무엇을 그리나**(사용자 질문에 답한 내용): 실제 능력치(레벨·개체값·노력치·성격 반영)를 **그 포켓몬의 가장 높은 능력치 × 1.1**을 축 끝으로 그린다(`monInfoPanel.ts` `statHexagon`). 그래서 모양은 '그 포켓몬 안에서의 강약'이고 다른 포켓몬과 크기 비교는 안 된다.
- **개체값**: 능력치 숫자 밑에 원작 저지 등급(31 최고 / 30 훌륭함 / 26~29 꽤 좋음 / 16~25 괜찮음 / 1~15 그럭저럭 / 0 별로, `ivJudge`). 이름·레벨 옆에 'nV' 배지(31인 능력치 수, `perfectIvCount`, 6V 금색·그 밖 은색, 0V면 없음). 개체값이 없는 옛 세이브는 31로 본다.
- **노력치**: 육각형은 **평소엔 예전 그대로**이고, 오른쪽 아래 **[노력치 확인]**을 누르면 원작 소드·실드식으로 바뀐다(사용자 지시): 능력치 면이 옅어지고 그 위에 노력치 면(진한 노랑, 축 끝 = 252), 252를 채운 축 끝엔 반짝이. 버튼 글자는 '능력치 보기'로 바뀌고, 다시 누르면 돌아온다. 창을 새로 열면 늘 원래 보기. 노력치가 모두 0이면 '아직 노력치가 없습니다'.
  - 노력치 면·반짝이는 늘 만들어 두고 CSS(`.mi-hex-box.is-ev`)로만 보인다.
  - **지금은 모든 개체의 노력치가 0이다**(얻는 규칙 없음 — 사용자 결정: 표시만 먼저). 얻는 규칙(배틀 승리·훈련 등)을 넣으면 그대로 보인다.
- 검증: 새 `mon-info-ev` 22검사(평소 보기 = 예전 색·노력치 면 숨김, 버튼 자리·글자, 켜기/끄기, 노력치 면 반지름 HP 126 → 절반·공격/스피드 252 → 끝, 반짝이는 252 축만, 능력치 면 옅어짐, 6V 금색·1V 은색·0V 없음, 저지 6단계·색, 노력치 0 문구, 다른 포켓몬을 열면 원래 보기, 창이 화면 안). 회귀 `mon-info`·`safari`·`evolve-bubble`·`build`.
  - 캡처: `mon-info-ev-default.png`(평소), `mon-info-ev.png`(노력치 보기), `mon-info-ev-zoom.png`(둘을 확대해 나란히).

## 최근 작업 (2026-10-20): 사파리존 1차 (맵 목록·해금·입장·야생 구경·퇴장)
- **자료**(`자료/ui/safari zone/`): `map info.json`(맵 10개·tier·가격·타입), `safari map/*.webp`(4320×2640, 2.5MB 안팎, 홈 지도처럼 둘레가 벽), `catch.json`(포획 규칙 — **아직 안 씀**).
  - `copy-assets.mjs`: 맵 그림 → `public/assets/safari/<id>.webp`(한글 이름 대신 id), 정보 → `data/safari_maps.json`(타입 한글 → 영문 키, '전체' → `all`).
  - 미리보기: webp를 줄일 도구가 node 에 없어 **`npm run safari-thumbs`**(`scripts/safari-thumbs.cjs`, Electron 캔버스)가 320×196 webp(≈18KB)를 `public/assets/safari/thumb/`에 굽는다. 맵 그림을 바꾸면 다시 돌린다(없으면 copy-assets 가 경고).
- **규칙**(`src/app/safari.ts`):
  - 레벨 5 ~ 등급별 상한: 주니어 10 / 슈퍼 20 / 하이퍼 30 / 브레이브 40 / 챔피언 50(사용자 지정).
  - `safariPool`: 기본 모습만 + `wildEligible`(전설·환상·울트라비스트 제외, 진화 레벨이 지났는데 진화 전·레벨이 안 됐는데 진화체 둘 다 막음) + 맵 타입이 하나라도 걸치면(`all`이면 제한 없음).
  - `rollSafariMons`: 마리마다 레벨을 뽑고 그 레벨 후보에서 종을 고른다. 개체는 `createWildOwned`(개체값·성격·특성·성별 랜덤, 노력치 0, 그 레벨 기술 중 무작위 4개·전부 변화기 금지).
  - 해금: `career.flags['safari:<id>'] = true`, 돈 차감(`unlockSafari`). 가격 0(야생의 들판)은 처음부터 열림.
- **목록 창**(`src/ui/safariLobby.ts`·`.css`): 스카이 판, 제목 앞 모래시계, 제목 줄 오른쪽 보유 금액. 카드 = 미리보기 · 이름 · '풀·벌레 타입이 등장합니다.'('전체'는 '모든 타입이 등장합니다.') · `입장` / `해금 1,500G`(확인창) / 돈이 모자라면 빨간 '5,000G 필요'.
  - 배치 후보 세로 목록(A)·가로 5×2(B) 비교(`검증기록/probe/safari-lobby-candidates.png`) 뒤 사용자가 **B**를 골랐다. 세로 CSS는 지웠다.
- **사파리 화면**: `DevHomeScreen` `mode: 'safari'`(루트 `#safari-screen.is-safari`, 클래스에 `is-player`도 붙여 개발 UI·개발 저장 없음).
  - 지도: `setBackground(key, url)`로 일반화(계절 그림·사파리 맵 공용, 캔버스 `data-map`). HUD·스카이 메뉴·알림·말풍선·초기화 없음. 오른쪽 위 `[퇴장]`.
  - 카메라: 가운데 · `HOME_DEFAULT_ZOOM`(1920×1080 보임) 고정. 휠·+/- 줌 무시. 빈 땅 끌기·관성·WASD는 그대로.
  - 포켓몬: 땅 안 무작위 자리(`safariSpot`, 서로 320px 이상 떨어지게 몇 번 다시 뽑음)에 세우고 홈처럼 걷는다. `startDrag`가 safari 면 누른 자리만 기억해 **끌어 옮길 수 없고**, 떼면 클릭 판정 → [정보] → 목장과 같은 자리 정보창.
  - 지금 때의 조명을 그대로 받는다(낮에 들어가면 낮).
  - **화면은 한 번 만들어 맵마다 `enterSafari()`로 다시 쓴다**: `DevHomeScreen`은 창(window) 리스너를 붙이고 떼지 않아서, 들어갈 때마다 새로 만들면 리스너가 쌓인다.
- **턴**: 입장할 때는 시간이 그대로이고, **[퇴장]할 때 `advanceTime` 1번**(사용자 지시: 낮에 들어가면 안은 낮 조명). 사파리 안에서 창을 닫으면 턴은 쓰이지 않는다. `main.ts` `enterSafari`/`leaveSafari`, 다른 창과 겹치지 않게 `safariLobby`·`inSafari` 가드.
- **메뉴**: `homeMenu.ts` 외출 하위가 `['배틀', '사파리존']`(펼친 판 `expanded_2`). `home-menu` probe 기대값도 바꿨다.
- **검증**: `safari` 46검사(규칙 표본 500마리: 레벨·기본 모습·wildEligible·타입 걸침·기술 / 비행·노말이 번개 골짜기에 / 캐터피 Lv.10·버터플 Lv.5 없음 / 전설 없음 · 목록 10장·가격순·5×2·썸네일 320·모래시계·문구·해금 확인창·돈/플래그/HUD·돈 부족 · 입장 시간 그대로·낮 조명·맵 그림·10마리 풀/벌레 Lv.5~10·HUD/메뉴 없음·퇴장 버튼 자리 · 휠 줌 안 됨·빈 땅 끌기 이동·포켓몬 안 끌림·클릭 정보창·목장과 같은 자리 · 퇴장 → 황혼 저장·HUD · 다시 들어가면 같은 화면·황혼 조명·나오면 밤). 회귀 `home-menu` 20·`free-battle` 36·`turn-cost` 17·`evolve-bubble` 40·`game-time` 21·`dev-home` 34·`dev-home-camera` 26·`mon-info` 18·`starter-flow` 34·`typecheck`·`build` 통과.
  - 캡처: `safari-lobby.png`, `safari-inside.png`, `safari-info.png`, `safari-lobby-candidates.png`.
- **후속 조정(같은 날, 사용자 요청)**:
  - **휠 축소 허용**: 사파리도 홈과 같은 줌 범위(가장 크게 = 처음 1920×1080 값, 가장 작게 = 지도 가로 전체). 처음 들어갈 때·다시 들어갈 때는 처음 값으로.
  - **맵별 등장 수**: `safariMonCount(map)` — 야생의 들판(map_01)만 5마리, 나머지 10마리. 카드에 '등장 포켓몬 수 n마리'.
  - **미리보기 원래 색**: 잠긴 맵도 어둡게 하지 않는다. 카드가 한 줄 늘어 썸네일을 2:1로 조금 잘라 10장이 스크롤 없이 들어간다(probe `noScroll`).
  - **이로치 1/512**: `SAFARI_SHINY_RATE`, `rollSafariMons`가 마리마다 굴린다. `DevHomeScreen.loadMonSprite(entry, shiny, female)`가 **개체의 색·성별에 맞는 그림**을 읽는다(캐시 키도 종|이로치|암컷). 그래서 목장·개발 홈에서도 이로치·암컷 그림이 따로 있는 개체는 그 그림으로 보인다(예전엔 늘 일반 그림).
  - 검증: `safari` 58검사(+ 들판 5·카드 문구·원래 색·스크롤 없음·휠 확대는 그대로/축소는 됨·다시 들어가면 줌 원래대로·이로치 확률/전부/없음·이로치 그림 sprite-shiny·정보창 ★). 캡처 `safari-shiny.png`.
- **(포획은 위 '사파리 포획' 절에서 넣었다)** 처음 계획 메모: `catch.json`의 볼/먹이/돌·도망률·타이밍 미니게임. 포켓몬을 누르면 [정보] 옆에 [잡기]를 붙이는 자리가 `selectMon`/`infoButton` 근처다.

## 최근 작업 (2026-10-20): 턴을 쓰는 행동에 모래시계 + '이 행동은 턴을 소모합니다' 팝업
- 아이콘: `자료/ui/pixel_game_icons_v2_webp/timer icon.png`(1254×1254, 447KB). `copy-assets.mjs` `writeShrunkIcon`이 투명 여백을 잘라 1/4(가까운 점)로 줄여 `public/assets/ui/icons/timer-icon.png`(158×237)로 굽는다. 그 폴더의 `.png`는 모두 이 길로 간다(이름의 공백·밑줄 → 하이픈).
- 외출 > 배틀 로비 첫 화면의 **프리배틀·타이틀 매치** 제목 **앞**에 30px 모래시계(`battleLobby.ts` `turnCostIcon`, `choiceButton(…, turnCost = true)`). 난이도 칸에는 없다. 후보 A(제목 뒤·글자 높이)/B(제목 앞·크게)/C(동그란 칩) 비교(`검증기록/probe/turn-cost-candidates.png`) 뒤 사용자가 **B**를 골랐다. 후보 CSS는 지웠다.
- 팝업: 모래시계에 마우스를 올리면 위에 '이 행동은 턴을 소모합니다'. 브라우저 title 말풍선은 게임 전체에서 막혀 있어(`noTooltips.ts`) 직접 그린다. `pointerenter/leave` → `.is-open`. 판(`.sky-scene`)이 스크롤 영역이라 바깥이 잘려서 팝업은 왼쪽 정렬이다.
- **타이틀 매치(준비중)는 `disabled` → `aria-disabled`로 바꿨다**: disabled 버튼 안에는 마우스 이벤트가 오지 않아 팝업이 안 떴다. 클릭은 `choiceButton`이 aria-disabled 도 보고 막는다. 호버 강조도 `.is-soon`이면 안 한다. `free-battle` probe의 `titleSoon`도 이에 맞췄다.
- 앞으로 턴을 쓰는 행동 메뉴(훈련·상점 등)가 생기면 같은 `turnCostIcon()`을 붙인다.
- 검증: `turn-cost` 17검사(아이콘 두 곳·158×237·제목 앞·30px·팝업 처음엔 숨김·준비중 위에서도 뜸·떠나면 닫힘·준비중 클릭 무반응·난이도 칸엔 없음·팝업이 판 안), `free-battle` 36. 캡처 `turn-cost.png`.

## 최근 작업 (2026-10-20): 첫 파트너 '운명의 포켓몬'
- 무작위 한 마리 칸의 이름을 '나만의 포켓몬' → **'운명의 포켓몬'**으로 바꿨다(`starterScreen.ts`·css·`starters.ts` 주석·probe).
- 한 줄(20px, 128px)이면 이름 칸(카드 220 - 테두리·여백 32 - 그림 80 - 틈 14 = 94px)을 넘어 카드 밖으로 튀어나왔다. 그래서 '운명의 / 포켓몬' 두 줄로 나눴다(`white-space: normal; word-break: keep-all`). 모든 이름에 `min-width: 0; overflow: hidden`을 걸어, 넘쳐도 카드 밖으로는 나가지 않는다.
- `starter-flow` 34검사(+ 모든 카드 이름이 카드 안·운명의 포켓몬 두 줄). 캡처 `검증기록/probe/starter-destiny.png`.

## 최근 작업 (2026-10-20): 게임 시간(낮·황혼·밤 · 20일 계절 · 년차) + 목장 때별 조명
- **규칙**(`src/app/gameTime.ts`): `advancePlayerTime` — 낮 → 황혼 → 밤, 밤 → 다음 날 낮. `DAYS_PER_SEASON` 21, 21일 밤 → `season + 1`·1일. 첫 시작 0일 밤 → 1일.
  - 계절은 세이브 `player.season` '차례'(1 = 첫 봄, 5 = 2년차 봄)라 `seasonNameOf`·`yearOf`가 거기서 이름·년차를 낸다. 세이브 필드는 늘리지 않았다.
  - `main.ts` `finishFreeBattle`가 `applyBattleResult` 뒤에 `advanceTime`을 부른다(승리·패배·무승부 모두). 결과 창 `확인` 때 `farm.setHudState(hudStateOf(…))`로 HUD를 고친다.
  - 다른 '행동'(훈련·상점 등)이 생기면 그 자리에서도 `advanceTime`을 부르면 된다.
- **HUD**(`src/ui/pobreHud.ts`): `PobreHudState.year` 추가. 계절 칸에 `<계절 이름><작은 (n년차)>`(10px). 둘을 합쳐 칸 폭 74에 들어가도록 계절 글자만 줄인다('겨울'은 19px, '봄'은 27px).
- **조명**(`src/ui/homeLight.ts`, css `devHomeScreen.css` '때별 조명'):
  - HUD `onChange` → `setPeriodLight` → 루트 `data-period`(day/dusk/night).
  - 지도 캔버스·시설·포켓몬 그림(`.dev-home-mon-art`)에 SVG `feColorMatrix` 필터(채도를 조금 빼고 채널별 곱하기)를 건다. 지도 캔버스 위·세계 층 아래에 화면 고정 막(`.home-light-veil`)을 깐다.
  - **CSS `hue-rotate`는 쓰지 말 것**: 첫 후보를 hue-rotate로 만들었더니 밤에 풀이 보라, 파이리가 청록이 됐다.
  - 후보 황혼 A/B/C·밤 A/B/C 비교(`game-time-light-candidates.png`) 뒤 사용자가 **황혼 C(보랏빛 저녁)·밤 A(밝은 달밤)**를 골랐다. 고르지 않은 후보 CSS는 지웠다(값은 캡처와 이 문서에만 남음).
  - 말풍선은 포켓몬 그림과 형제라 필터를 받지 않는다. HUD·메뉴·세로 아이콘도 마찬가지.
  - 개발 홈에서는 HUD 톱니로 때를 바꾸면 조명도 바뀐다.
- **검증**: `game-time` 검사(규칙: 0일 → 1일·19 → 20일·봄 20일 → 여름 1일·겨울 20일 → 2년차 봄·옛 세이브. HUD '겨울(1년차)'·년차 글자 작음·칸 안. 밤 필터·말풍선/HUD 필터 없음. 2년차 봄 1일 낮 → 필터 없음·지도 봄. 황혼 필터). `free-battle`에 '배틀 뒤 낮 → 황혼, 목장 HUD 황혼·조명 dusk' 추가. `dev-home-hud`는 계절 칸이 '<계절>(n년차)'가 되어 계절 이름 요소(`.pobre-hud-season-name`)만 비교하도록 고치고 년차 검사를 더했다(22). 회귀 `free-battle` 36·`evolve-bubble` 40·`move-learn` 22·`home-menu` 20·`starter-flow` 32·`mon-info` 18·`dev-home` 34·`owned-data` 19·`typecheck`·`build` 통과.
  - 캡처: `game-time.png`(2년차 봄 1일 황혼), `game-time-dusk.png`, `game-time-night.png`, `game-time-light-candidates.png`.

## 최근 작업 (2026-10-20): 목장 알림(별·전구 말풍선 · 오른쪽 세로 아이콘) + 레벨업 진화
- **아이콘**: `자료/ui/pixel_game_icons_v2_webp`(512×512 webp 7장: 말풍선·별·느낌표·전구·반창고·하트·해골) → `copy-assets.mjs`가 앞 번호를 떼고 `public/assets/ui/icons/<이름>.webp`로 굽는다. `07_skull.webp`는 156바이트라 그림이 비어 있을 수 있다(안 씀).
- **말풍선**(`devHomeScreen.ts` `updateBubble`, css `.home-bubbles`/`.home-bubble`):
  - 말풍선 그림 위에 이모티콘(폭 66%, 위 41% 자리). 크기 후보 A36/B44/C52/D60px 비교 캡처(`검증기록/probe/evolve-bubble-candidates.png`) 뒤 사용자가 **C 52px**를 골랐다(`--home-bubble-size`). 남은 기술 수 배지는 크기에 비례.
  - **줌과 무관한 크기**: 말풍선은 지도(세계) 안 포켓몬 요소에 붙어 카메라 배율만큼 커진다. `applyCamera`가 루트에 `--home-zoom`을 넣고 `.home-bubbles`가 `scale: calc(1 / var(--home-zoom))`, `transform-origin: 50% 100%`로 되돌린다(꼬리 끝은 머리 위 그대로).
  - **한 마리에 하나**: `src/app/evolution.ts` `bubbleNotice` — '나중에'를 안 누른 알림 중 `at`이 가장 늦은 것, 같으면 진화 먼저. 기록 없는 알림(옛 세이브)은 at 0.
- **알림 상태**: `OwnedPokemon.notices?: { learn?, evolve? }` = `{ at: Date.now(), snoozed }`(`src/shared/types.ts`). 알림이 '있는지'는 `pendingMoves`·진화 조건으로 정하고, 여기엔 순서와 '나중에'만 둔다.
  - 배틀 보상(`applyBattleResult`): 새 기술이면 learn(at = now), 이번 레벨업으로 **처음** 진화 가능해지면 evolve(at = now + 1 → 진화 말풍선이 먼저).
  - '나중에': 기술 창 `나중에`/Esc(`MoveLearnPanel` `onClose(later)`), 진화 창 `나중에`/Esc → `main.ts` `snoozeAndRefresh` → `snoozeNotice` 저장(창이 닫힌 뒤 비동기).
- **오른쪽 세로 아이콘**(`src/ui/homeAlerts.ts`, css `.home-alerts`): 위 HUD 아래(right 16, top 200). 별/전구 스카이 버튼 + 마릿수. 해당 알림을 가진 포켓몬이 없으면 버튼이 `hidden`.
  - 누르면 왼쪽으로 목록(먼저 생긴 순, '나중에' 표시). 포켓몬을 누르면 그 창이 열린다. Esc·바깥 클릭으로 닫힌다.
  - **함정**: 목록 판에 `.sky-scene` 클래스를 붙이면 안 된다. 로비·기술 창을 `.sky-scene`으로 찾는 코드와 probe가 숨은 목록을 먼저 잡는다(free-battle probe가 그렇게 깨졌다). 판 그림은 `skyArt.css` 공용 규칙에 `.home-alerts-list`를 넣어 깐다.
- **진화**:
  - 자료: `fetch-exp.mjs`가 `pokemon_exp.json` 종마다 `evo: [[대상 도감번호, 레벨, 성별 0/1암/2수, 공격-방어 null/1/0/-1]]`를 더 적는다(`npm run fetch-exp` → `npm run assets`). **assets를 다시 안 돌리면 게임에 evo가 없다**(이번에 겪음).
  - `evolutionTarget`: 레벨·성별(도롱충이·세꿀버리·야도뇽 등)·공격/방어(배루키) 조건. 둘 이상 남으면(개무소) 개체 id 해시로 고정.
  - `evolveOwned`: 종만 바꾸고 나머지 유지, 특성 같은 칸, 최대 HP가 늘어난 만큼 HP 증가, 진화 기술(레벨 0)·지금 레벨 기술은 대기열(→ 전구), 진화한 종이 또 진화 가능하면 새 별.
  - 창(`src/ui/evolvePanel.ts`, css `battleLobby.css` `.is-evolve`): '어라…!? ○○의 모습이…!' '진화시킬까?' + 지금 모습 ▶ '?' + `나중에`/`진화시킨다` → 흰 빛 → '축하합니다! ○○가 △△로 진화했다!' + `확인`. 목장에서는 그 포켓몬만 같은 자리에 다시 세운다(`DevHomeScreen.replaceOwned`).
- **검증**: `evolve-bubble` 40검사(보상 알림·말풍선 하나·세로 아이콘 수/자리·줌 0.667/0.296 모두 52px·꼬리 자리·나중에→전구·목록 '나중에'·진화 문구·리자드·개체 유지·같은 자리·기술 나중에·목록에서 다시 열기·알림 없으면 아이콘 숨김). `move-learn` 22검사(Esc = 나중에 → 말풍선 내림·전구 아이콘 유지로 기대값 변경). 회귀 `free-battle` 34·`mon-info` 18·`starter-flow` 32·`starter-return` 4·`owned-data` 19·`home-menu` 20·`dev-home` 34·`dev-home-camera`·`typecheck`·`build` 통과.
  - 캡처: `evolve-bubble-bubbles.png`·`-list.png`·`-ask.png`·`-evolved.png`·`-candidates.png`, `evolve-bubble.png`(알림을 모두 지운 끝 상태: 말풍선·아이콘 없음).

## 최근 작업 (2026-10-19): 외출 > 배틀 프리배틀 · 경험치 · 기술 습득
- **화면 흐름**: `src/ui/homeMenu.ts` 의 `외출 > 배틀` → `src/ui/battleLobby.ts` 스카이 씬(프리배틀/타이틀 매치 → 난이도 → 출전 선택) → 기존 배틀 무대 → `src/ui/battleResultScreen.ts` 결과 → 목장.
  - 판·버튼은 `skyArt.ts`/`skyDialog.ts` 의 스카이 9조각을 그대로 쓴다(`battleLobby.css`).
  - 로비가 떠 있는 동안 목장은 `DevHomeScreen.setPaused(true)` 로 키보드·휠·드래그만 막고 배경 산책은 계속한다. 배틀 중에는 목장을 숨긴다.
  - 출전 카드는 파티 순서, 누른 순서대로 1·2·3. 야생 수 = 출전 수. 플레이어는 직접 조작, 야생은 AI.
- **경험치 자료**:
  - `scripts/fetch-exp.mjs`(`npm run fetch-exp`, 인터넷 1회)가 PokeAPI `experience.csv`·`pokemon.csv`·`pokemon_species.csv`·`pokemon_evolution.csv` 를 받아 `scripts/pokemon-exp.json` 을 만든다.
  - `copy-assets.mjs` 가 `public/assets/data/pokemon_exp.json` 으로 굽는다. `src/game/exp.ts` 가 성장률별 총 경험치표·종족 획득 경험치·야생 최소/다음 진화 레벨을 읽는다.
  - `scripts/excluded-dex.mjs` 의 전설·환상·울트라비스트 제외 범위를 첫 파트너와 야생이 함께 쓴다.
- **규칙**:
  - 경험치 = `floor(baseExperience × 야생 레벨 / 7) × 3`. 여러 야생이면 합산한 뒤 출전 마리 수로 나눠 받는다 (나머지는 앞 순서부터 1씩). 패배/무승부는 0.
  - 레벨은 `levelForExp`, 상한 `LEVEL_MAX` 50. 옛 세이브의 `exp: 0` 은 현재 레벨 시작 경험치로 보정한다(`normalizeOwned`).
  - 레벨업 기술은 `levelUpMovesBetween` 로 그 사이 레벨의 사용 가능 기술만 대기열에 넣는다. 이미 아는 기술·사용 불가 기술은 제외.
  - 4칸이면 교체, 새 기술 PP 는 최대. `pendingMoves` 는 세이브에 남아 새로고침해도 말풍선이 유지된다.
  - 야생은 기본 모습(`key === no`)만. `minLevel`/`nextLevel` 로 레벨에 맞는 진화 단계만 나온다. 기술은 그 레벨에 배우는 기술 중 무작위 4개이며 전부 변화기가 되지 않게 공격기를 섞는다. 도구·메가·이로치 없음.
- **파일**: `src/app/freeBattle.ts`(야생 팀·보상·기술 습득), `src/ui/battleLobby.ts`, `src/ui/battleResultScreen.ts`, `src/ui/moveLearnPanel.ts`, `src/ui/battleLobby.css`, `src/ui/battleSpeedBox.ts`·`.css`, `src/game/exp.ts`, `src/app/career.ts`(`createWildOwned`·`normalizeOwned`·`healParty`), `src/main.ts`(로비/배틀/결과/말풍선/배속 연결).
- **검증**: `free-battle` 34검사(티어 문구·뒤로가기·출전 2·야생 2·표본 720마리 레벨/진화/전설/기술 랜덤·전부 변화기 아님·승리 보상 나눠 받기·게이지·회복·저장·말풍선), `battle-speed` 11검사(아래 중앙·타이머 그림·1.5/2/2.5 순환·세이브 유지·실제 틱 2.5배), `move-learn` 20검사(추가/교체/다중/그만두기/Esc/저장) 통과. `home-menu`(외출=배틀), `starter-flow`, `starter-return`, `owned-data`, `mon-info`, `dev-home`, `dev-battle`, `typecheck`, `build` 통과. 캡처 `검증기록/probe/free-battle.png`·`battle-hub.png`·`battle-team.png`·`battle-result.png`·`battle-speed.png`·`move-learn-open.png`.

## 최근 작업 (2026-10-19): 소유 포켓몬 개체 데이터 · 첫 시작 규칙 · 목장 [정보] 창
- **레벨업 기술표**:
  - `scripts/fetch-levelup.mjs`(`npm run fetch-levelup`, 인터넷 1회)가 PokeAPI `pokemon_moves.csv`·`pokemon.csv`·`pokemon_species.csv`·`moves.csv`를 받아 `scripts/levelup-moves.json`(`{ dataId: [[레벨, 기술ID], …] }`)을 만든다.
    - 버전 그룹은 스칼렛·바이올렛(25)을 먼저 쓰고, 없으면 새 세대부터 고른다(`VERSION_GROUP_ORDER`). 번호가 크다고 최신이 아니다: 28·29는 1세대 일본판.
    - 기본 모습 이름이 다른 종(basculin-red-striped 등)은 종 이름으로도 적는다.
  - `copy-assets.mjs`가 roster·게임 기술만 남겨 `public/assets/data/levelup.json`을 쓴다(1083종 전부).
  - 게임 쪽: `DATA.levelup`, `levelUpMovesAt(dataId, level)`(진화 기술 레벨 0은 뺀다).
- **개체값**: `Build.iv`(없으면 31)를 추가했고 `calcStat`이 그 값을 쓴다.
- **소유 포켓몬**(`src/app/career.ts`): 모든 필드(개체값·노력치·성격·특성·성별·기술·PP·HP)를 세이브에 적는다.
  - `createStarterOwned`: Lv.5 · 6V · 성격·성별 랜덤 · 첫 특성 · Lv.5까지 레벨업 기술의 마지막 4개.
  - `createDevOwned`: Lv.50 · IV 0~31 · 성격·성별·특성(숨겨진 특성 포함) 랜덤 · learnset에서 기술 4개 랜덤 · EV 0.
  - 보조 함수: `ownedStats`/`buildOfOwned`, `normalizeOwned`(옛 세이브는 IV 31로 채움), `partyMons`.
- **첫 시작**: `createStarterCareer` = 봄(season 1) **1일** · 낮 · 500G · 주니어. 옛 0일 세이브는 불러올 때 1일로 옮긴다.
  - `CareerPlayer`에 `period`·`rank`(선택 필드)를 추가했다.
  - 목장 HUD는 세이브 값으로 채운다(`DevHomeOptions.hudState`). `pobreHud`의 날은 0부터 허용한다.
- **목장 [정보]**(`devHomeScreen.ts` + `monInfoPanel.ts/.css`): 플레이어 목장과 개발 홈 모두에서 쓴다.
  - 포켓몬을 6px 이하로 움직이고 350ms 안에 떼면 클릭이다. 머리 위(화면 좌표)에 `[정보]` 버튼이 뜨고 걸으면 따라간다.
  - 누르면 오른쪽 아래 정보창이 뜬다. 플레이어 목장에서는 초기화 버튼 위에 둔다.
  - 빈 땅을 누르거나 Esc를 누르면 닫히고, 다른 포켓몬을 클릭하면 그 포켓몬으로 바뀐다.
  - 개발 홈 포켓몬은 `DevHomeMon.owned`에 개체를 저장한다(옛 배치는 불러올 때 랜덤으로 채움). 플레이어 목장은 세이브 파티의 개체를 쓴다.
- **정보창**: 후보 5개 중 사용자가 **E(배틀 UI 어두운 판)**를 골랐다.
  - 특성 설명은 생략하지 않고 판이 위로 늘어난다.
  - 내용: 얼굴 · 이름/성별/Lv/성격 · 실제 능력치 육각형(HP 위 → 공격 → 방어 → 스피드 → 특수방어 → 특수공격, HP 현재/최대, 성격 ↑ 빨강 · ↓ 파랑) · 특성 · 기술 2×2(배틀 기술박스 v3 3조각 그림 + PP).
- **검증**:
  - `owned-data` 19검사(스타터 규칙·첫 시작 값·HUD '봄 1일'·개발 랜덤·능력치 공식)
  - `mon-info` 18검사(개발 홈·플레이어 목장 각각: 끌기≠클릭·버튼 머리 위·창 자리·육각형 값·성격 색·특성·기술·PP·설명 생략 없음·닫기)
  - 회귀: `starter-flow` 32·`dev-home` 34·`dev-home-build` 39·`home-menu` 18·`dev-battle` 11·`simple-moves` 25·`build`
  - 캡처: `mon-info-candidates.png`(후보 5개), `mon-info-open*.png`

## 최근 작업 (2026-10-19): 위 HUD(hud07) 1.3배
- **후속 조정(사용자 요청)**: 타이머는 이전 크기(2/3배, `--h7t`)로 되돌렸고, 입자를 다시 넣었다. HP 판은 위로 올렸다(위 여백 layout 24 → 12, 판 배율 기준).
  - 입자는 판 뒤(먼저 붙는 div, 배경 그림 2/3배)에서 타이머 바로 앞까지 깔고, 타이머 쪽 끝을 맞췄다. 판이 덮지 않는 틈(판 끝 대각선 바깥 삼각형 + 판과 타이머 사이 약 25u)으로만 보인다.
  - 캔버스: `CLIMATE_Y` 122, `HELP_Y` 170. `hud07` probe 24검사(타이머 크기·판 올림·입자 자리/순서 포함).
- 비교 캡처(`hud13-compare.png`: 1배 / 그대로 1.3배 / 1.3배 + 판 양끝)를 본 뒤 사용자가 1.3배로 정했다.
  - 그대로 키우면 판이 타이머에 붙어서 **판을 필드 양끝(left/right 0)에 붙이는 안**으로 넣었다.
- `--h7 = 2/3u × 1.3`(판 451×95, 타이머 166×83).
- 판과 타이머 사이에 자리가 없어 **입자 층(particles_left/right)은 뺐다**. 그림은 `public/assets/ui/hud07`에 그대로 복사돼 있다.
- 캔버스: 날씨·필드 표시 `CLIMATE_Y` 156, 조작 안내 `HELP_Y` 204(타이머 아래, 양쪽 몬스터볼 줄 사이)로 내렸다.
- 검증: `hud07` 22검사(판 451×95·양끝 붙음·판과 타이머 안 겹침·입자 없음 포함), `ui-theme` 29, `move-ui-scale` 5, `mega-graphics`, `dev-battle`, `aspect`, `build`.

## 최근 작업 (2026-10-19): 최대 HP 비례 대가 공격기 4개는 원작 피해
- 점검 결과, 일반 반동(이판사판태클 33%·양날박치기 1/2 등)은 준 피해에 비율을 곱하므로(`game.ts` 반동 처리) 피해 배율(0.19)을 이미 따라간다. 상대 하나를 쓰러뜨릴 때까지 잃는 반동 총량이 원작과 같아서 그대로 뒀다.
- 철제광선·클로로블라스트·깜짝헤드(최대 HP 50%)와 발버둥(1/4)은 대가(`paySelfDamage`)가 원작 그대로인데 피해만 0.19배였다. 그래서 대가가 약 5배 무거웠다.
- **사용자 결정: 이 4개는 피해를 원작처럼.**
  - `src/game/fullDamage.ts`의 `dealsFullDamage`를 두고, `hit.ts` `hitInfo`의 modifier에 `1 / STATS.damageScale`을 곱한다. 실제 판정과 AI 예상에 함께 적용된다.
  - 설명 문구(`moveText.ts`)에 "원작 그대로의 피해" 문장을 넣었다. 대가·일반 반동·변화기 비용(배북 등)은 그대로다.
- 검증: 새 probe `full-damage-moves` 5검사(4개 modifier = 같은 타입 보통 기술 × 5.263·이판사판태클은 그대로·대가 50%/25% 그대로·설명 문구). 회귀 `simple-moves` 25·`dev-battle`·`build`.

## 최근 작업 (2026-10-19): 기술 UI 1.3배 (기술명 말줄임 방지)
- **가로로 넓히고 양 끝에 붙임(사용자 요청)**: `PANEL_BOX_W` 164 → 230, `PANEL_MARGIN` 60 → 20(config.ts). 칸은 210×38.4u이다.
  - 그림은 `scripts/brave-ui.mjs`가 3조각(`<타입>_<상태>-l/m/r.png`, 왼쪽 원 0~44 · 가운데 단색 44~130 · PP 칸 130~212)으로 자른다.
  - CSS가 원·PP 칸은 원본 비율(`--mvs` = 칸 높이/44)대로, 가운데만 늘려 깐다(1px 겹침).
  - 자리: 아이콘 중심 x23, 기술명 x43 ~ 오른쪽에서 81, PP 오른쪽에서 10~58.
  - 기술명은 **12px**로 가장 긴 8자까지 그대로 들어간다(`NAME_FIT_CHARS` 8). 메가진화 아이콘 left는 227u.
  - 검증: `move-ui-scale` 6검사(칸 크기·3조각·양끝 여백·말줄임 없음·12px·메가 아이콘), `ui-theme` 29(조각 기준으로 고침), `hud07` 24, `dev-battle`, `aspect`, `build`.
- **후속 조정**: 사용자 요청으로 1.5배 → **1.3배**(`--mp: 1.3`, 칸 150×38.4u). 기술명 11px 그대로 5자까지, 6자 이상은 `--name-fit = 5/글자수`(`NAME_FIT_CHARS` 5, 8자는 약 6.9px). 메가진화 아이콘 left 194.8u · bottom 126.7u. 아래 1.5배 기록은 그 전 단계.
- `index.html` `.move-panel`에 `--mp: 1.5`를 두고 패널 안 길이를 모두 `--mu`(1.5u)·`--cu`(1.5 × 캔버스 px)로 쓴다.
  - 화면 가장자리에서의 자리(`--panel-margin`·`--panel-bottom`)만 원래 눈금 `--cu0`이다. 칸은 115×29.5u에서 173×44.3u가 됐다.
- 기술명은 도트 글꼴이 또렷한 11px로 고정이다(칸만 1.5배) → 6자까지 그대로 들어간다.
  - 7자 이상(최장 '라이트닝드라이브' 8자)은 `movePanel.ts`가 `--name-fit = 6/글자수`로 글자를 줄여 말줄임 없이 넣는다(`NAME_FIT_CHARS`).
- 메가진화 아이콘 자리를 1.5배 패널 가운데 위로 다시 계산했다(left 218.3u · bottom 142.7u).
- 검증: 새 probe `move-ui-scale` 5검사(칸 1.5배·긴 이름 말줄임 없음·긴 이름만 축소·짧은 이름 11px·메가 아이콘 가운데 위). 회귀 `ui-theme` 29·`hud07` 21·`mega-graphics` 8·`dev-battle`·`aspect`·`build`.

## 최근 작업 (2026-10-19): 배틀 위 HUD → hud07 (평행 대각선 + 입자 + 검은 타이머)
- **자료**: `자료/ui/hud07_parallel_particles` 부품 13장(판·입자·타이머·HP 트랙/채움)을 `scripts/brave-ui.mjs`가 `public/assets/ui/hud07/`로 복사한다(통합본 hud_overlay는 안 씀).
- **사용자 결정**: 후보 4개 중 **④ 2/3배 · 타입 배지는 판 아래**. 몬스터볼 줄은 판 아래에 작게, 입자는 은은하게 반짝임.
  - 타입 배지는 사용자 시안(둥근 타입 색 판 + 흰 한글)을 CSS로 그렸다: `.hud7-type[data-type]` 색 18종(+스텔라), 글자는 `DATA.types[*].ko`.
  - 초상화에 팀 색 테두리(왼쪽 #1685E9·오른쪽 #E93535 + 바깥 검은 선)를 두른다.
  - 판 아래 배치는 후보 2개 중 **1번**이다: 타입 배지는 안쪽(x100), 몬스터볼 줄은 바깥 끝(왼쪽 판 오른쪽 44 / 오른쪽 판 왼쪽 44)이다. 타입이 1·2개여도 볼 자리가 고정이다.
- **`src/ui/battleHud.ts`**(다시 씀): `.hud7-layer`(필드 위 z 100, pointer-events 없음) 안에 다음을 둔다.
  - 좌/우 `.hud7`: 판, 초상화 아이콘(뒤판·테두리 없음, 오른쪽은 뒤집음), 이름(★·성별, 말줄임), `Lv.`, HP, HP 숫자, 판 아래 타입·볼.
  - 입자 `.hud7-particles`, 가운데 `.hud7-timer`(남은 초 ceil, 10초 이하 붉게).
  - HP 채움은 그림을 찌그러뜨리지 않고 `clip-path: inset`으로 자른다(왼쪽 판은 오른쪽을, 오른쪽 판은 왼쪽을). 색 단계 green >50% / yellow >20% / red, 0이면 숨김.
  - 줄 때는 160ms 끊어 줄고, 채움 모양 마스크를 씌운 흰 잔상이 450ms 뒤 따라오고, 숫자를 400ms 동안 센다(옛 킷과 같음). 맞으면 아이콘이 흔들린다.
- **CSS**(`index.html` `.hud7*`):
  - `layout.json`(1920 기준) 좌표에 `--h7 = 2/3u`를 곱한다. 판은 필드 좌우 48, 타이머는 가운데.
  - 입자는 판 끝과 타이머 사이 폭만큼 가운데를 잘라 보인다(`object-fit: cover`). 반짝임은 `hud7-twinkle` 2.6s, 좌우 반 박자 엇갈림.
- **지운 것**: 옛 킷 HUD 규칙(`.hud*`·얼굴 테두리·트레이너 자리·팀 태그)과 `setTrainer`, 캔버스 `drawTimer`.
  - 날씨·필드 표시는 타이머 판 아래(`CLIMATE_Y` 122 캔버스 px)로 내렸다.
  - 킷 볼 그림(`hud/1x/ball_*`)은 계속 쓴다.
- **검증**: 새 probe `hud07` 21검사(초상화 테두리·볼 줄 고정 자리 포함) — 부품 로드·판 347×73·좌우 대칭·타이머 가운데·이름/레벨/HP/타이머 글자·초상화 아이콘(테두리 없음)·볼 수·배지 수/글자/색·입자 애니메이션·HP clip 비율(좌우 기준)·색 단계·0 숨김·옛 킷 없음.
  - 회귀: `ui-theme` 29(HUD 검사를 hud07 기준으로 바꿈)·`dev-battle` 11·`mega-graphics` 8·`mega-ampharos` 9·`no-tooltips` 6·`ui-polish` 19·`aspect`·`typecheck`·`build`.
  - 캡처: `hud07.png`, 위 부분 확대 `hud07-top.png`, 후보 비교 `hud07-candidates.png`.

## 최근 작업 (2026-10-19): 드래그 선택 막기 · 도트 글꼴 통일 · 스카이 UI 틈새
- **드래그 선택**: `index.html` 전역 규칙으로 정리했다.
  - 모든 요소 `user-select: none`, `img`는 `-webkit-user-drag: none`.
  - 입력칸(`input`·`textarea`·contenteditable)만 선택된다.
- **글꼴 통일**:
  - `:root`에 `--font-ui`(Galmuri11B: 메뉴·버튼·제목·이름·기술 칸)와 `--font-text`(Galmuri9 기본 굵기: 긴 설명)를 둔다.
  - body와 버튼·입력칸(`font-family: inherit`)이 `--font-ui`를 쓴다. `font-synthesis: none`으로 가짜 굵게를 막는다.
  - 긴 설명 클래스 목록(`.move-desc`·`.ability-desc`·`.dev-hint`·`.login-note`·`.sky-dialog-message` 등)은 `index.html` 한곳에서 `--font-text`.
  - `--brave-font`는 `--font-ui`로 바꿨다. Pretendard는 `@font-face`·복사·CREDITS에서 모두 뺐다.
  - 캔버스 글자: `renderer.ts`의 `FONT`를 Galmuri11B로 바꿨다(`bold` 접두 제거). `main.ts`의 `gameReady`가 글꼴을 미리 받는다.
  - Galmuri9는 HUD 킷 폴더에서 `copy-assets.mjs`가 복사한다.
  - 예외: 배틀 연출 큰 글자(Black Han Sans), 구글 로그인 버튼(Roboto).
  - 기술 칸 기술명은 9u로 줄였다(도트 글꼴이 넓어 '테라버스트'까지 한 줄).
- **스카이 UI 틈새**:
  - 원인: `border-image` 9-slice를 0.825배와 창 배율(소수)로 그려 조각 사이가 비쳤다.
  - `scripts/brave-ui.mjs`가 `button-{tl..br}.png` 9조각과 `expanded_<N>-{l,m,r}.png` 3조각을 미리 자른다.
  - `src/ui/skyArt.ts`(`useSkyArt`·`useSkyPanelArt`가 조각 주소를 넣음)와 `skyArt.css`가 조각을 여러 겹 background로 깐다. 가운데·변 조각을 이웃 밑으로 1px씩 더 깔아 틈이 없다.
  - 대상: `.sky-button`·`.sky-dialog`·`.home-menu-button`·`.home-menu-panel`. 테두리 두께는 padding으로 옮겼다.
- **검증**:
  - 새 probe `ui-polish` 19검사: 글꼴 로드·기본/버튼/설명 글꼴·Pretendard 없음·선택 안 됨·입력칸 선택 가능·조각 겹침·조각 로드.
  - 틈새 픽셀 검사: 1500×650·1000×600·1280×760 창에서 홈 메뉴 버튼 안쪽에 지도 색 0픽셀.
  - 회귀: `home-menu` 18·`starter-flow` 32·`dev-home` 34·`dev-home-build` 39·`dev-home-hud` 21·`no-tooltips` 6·`ui-theme`·`dev-battle` 11·`aspect`·`typecheck`·`build`.

## 최근 작업 (2026-10-19): 첫 시작 — 파트너 고르기 → 받기 연출 → 플레이어 목장
- **흐름**(`src/main.ts` `enterGame`):
  - 게스트로 플레이 / 로그인 '이어하기' → 세이브 저장소를 정한 뒤 `careerStore.load(0)`.
  - `flags.starterChosen` 이 있으면 바로 목장, 없으면 '어떤 파트너를 고를까?'.
  - 로그인은 클라우드 동기화가 끝난 뒤 판단한다. 맵·로스터·기술 로딩은 `gameReady` 로 기다린다.
- **파트너 화면**(`src/ui/starterScreen.ts` + `.css`):
  - 08_monochrome 배경에 1~9세대 스타팅 27마리를 세대 순서로 한 줄 3마리(풀·불꽃·물). 초상화는 80px, 목록만 세로 스크롤.
  - 맨 밑 '운명의 포켓몬'(물음표).
  - 스타터 → 스카이 확인창 'ㅇㅇ을(를) 파트너로 고를까요?'. 운명의 포켓몬 → 경고창(`MYSTERY_MESSAGE`) YES → `randomPool` 에서 무작위.
  - 받기 연출: 초상화 160px(2배)·도는 빛줄기+빛 후광·'ㅇㅇ을(를) 받았다!'(`josa()` 받침 판별)·오른쪽 아래 '목장으로'.
- **스카이 확인창**(`src/ui/skyDialog.ts` + `.css`): `confirmSky(message)` → YES/NO Promise. 판·버튼은 `ui/home/sky/button.png` 9-slice. Esc·바깥 클릭은 NO. `.sky-button` 은 다른 화면도 쓴다.
- **자료**:
  - `scripts/copy-assets.mjs` 가 `public/assets/data/starters.json` 을 만든다(`src/assets/starters.ts` `loadStarters`).
  - `randomPool` 443마리: 같은 번호의 첫 항목만, 목록 줄에 '로부터 진화'가 없는 종. `EXCLUDED_FROM_RANDOM` 의 전설·환상·UB(타입:널·코스모그 계열·쿠루마·멜탄·베베놈 포함)는 뺀다. 아기·패러독스는 들어간다.
- **세이브**(`src/app/career.ts`):
  - `ownedFromEntry`: defaultBuild 레벨 50·기본 기술·PP·성비 성별·HP 가득.
  - `createStarterCareer`: `owned`/`party` 1마리, `flags.starterChosen`.
  - `hasChosenStarter` / `partySpecies`. 이름은 게스트면 '게스트', 아니면 프로필 이름.
- **플레이어 목장**(`DevHomeScreen({ mode: 'player', partners, onReset })`, 동적 import):
  - 개발용 UI(DEV 막대·불러오기·설치·HUD 톱니·휴지통)를 숨긴다. 개발용 localStorage 배치(포켓몬·시설·시점)는 읽지도 쓰지도 않는다.
  - 세이브 파티의 포켓몬만 세운다. 파트너는 휴지통으로 버릴 수 없다.
  - **왼쪽 위** '세이브 초기화 후 타이틀로'(확인 없음, 테스트용) → `careerStore.delete(0)` → 새로고침. 오른쪽 아래는 경기일 친선전 버튼.
  - DEV 메뉴의 홈 편집 화면은 그대로다.
- **검증**: `starter-flow` 32(목록·순서·3열·스크롤·확인창 NO·조사·경고창 문구·무작위 후보·2배 초상화·후광·문구·목장·개발 UI 숨김·세이브), `starter-return` 4(다음부터 바로 목장), `starter-reset` 3(초기화 → 로그인 → 다시 파트너 화면).
  - 회귀: `home-menu` 18, `dev-home` 34, `dev-home-build` 39, `dev-home-hud` 21, `no-tooltips` 6, `aspect-battle`, `typecheck`·`build` 통과.
  - 캡처: `starter-list.png`·`starter-dialog.png`·`starter-reveal.png`·`starter-flow.png`(목장).

## 최근 작업 (2026-10-19): 메가전룡 그래픽 보정
- 새 그림(`자료/sprite/0181/mega/Walk-Anim.png`, 칸 48×84)의 칸 가장자리에 2~3px 폭 세로 조각 3개(2행 1열·6행 1·2열)가 있었다. 배틀에서는 옆 칸 그림이 막대처럼 같이 보였다.
- `scripts/copy-assets.mjs` `MEGA_SHEET_FIXES['0181'] = { spriteScale: 2/3, dropStrayBits: true }`:
  - `dropStrayBits()` 가 칸마다 가장 큰 덩어리가 아니면서 40px 이하이고 칸 좌우 6px 안에 붙은 덩어리를 지운다(49px).
  - AnimData 에 `<SpriteScale>0.666667</SpriteScale>` → 그림 1px = 2 world px. 세계 크기 96×168 = 예전·이로치와 같다.
  - 다른 종에는 적용하지 않는다(헤라크로스·마폭시 등의 작은 조각은 진짜 부위일 수 있음).
- 검증: `mega-ampharos` 9검사(조각 0·배율·세계 크기·전투 메가진화), `mega-graphics` 8(메가전룡 기대 배율 2/3 반영). 캡처 `mega-ampharos.png`.

## 최근 작업 (2026-10-19): 기술 버튼 v3 (move_box_v3) + 쿨타임은 '칸이 어두워졌다 차오름'
- 자료: `자료/ui/move_box_v3/move_box_v3` (212×44, neutral + 타입 18색 × normal/selected). `scripts/brave-ui.mjs` 가
  `public/assets/ui/movebox/` 로 38장 복사.
- 사용자 결정: 버튼은 **항상 그 기술의 타입 색**(`<타입>_normal`, 쓰는 중 `_selected`, 그림이 없는 타입은 neutral) → 개발자 모드
  'UI 테마' 탭의 '기술 칸' 줄과 `--bm-*` 변수·`pbl-brave-theme-moves` 저장 키를 없앴다(`braveTheme.ts` 의 `BraveArea` 는 'side' 뿐).
  크기는 **기존 칸 115×29.5u 그대로**(그림을 칸에 맞춰 늘림), 왼쪽 원 위에 기존 **네모 타입 아이콘**(`ui/brave/types/`).
- `src/ui/movePanel.ts`: 칸마다 `data-type`·`--mv-normal`/`--mv-selected`. PP 는 `10/10` 꼴(PP 칸 흰 글자, 발버둥은 빈칸).
  쿨타임 게이지 막대는 없앴고, `.move-fill` 이 칸 전체를 덮는 어두운 막(`clip-path: inset(0 0 0 진행%)`)이 되어 왼쪽부터 걷힌다.
  다 차면 hidden. 쌓는 순서: 그림 → 아이콘·PP → 막 → 기술명. **쿨타임 중엔 흰 PP 숫자도 어두워진다**(사용자 요청), 기술명은 막 위.
  PP 소진(`.off`)은 흑백+어둡게(v3 에 disabled 그림 없음).
- CSS: `index.html` `.move-box*` (자리는 v3 README 배치 비율: 아이콘 중심 10.85%, 기술명 20.28%~61.79%, PP 72.64%~95.28%).
- 검증: `ui-theme` 30검사(교체 줄 테마만·기술 칸 타입 스킨/로드·아이콘 위치·PP 형식·쿨타임 막 덮음/왼쪽부터 걷힘/PP 덮음·
  게이지 없음·HUD 원래대로), `dev-battle` 11, `mega-graphics` 8, `aspect-battle` 7, `no-tooltips` 6, `typecheck`·`build` 통과.
  캡처 `검증기록/probe/move-box-v3.png` + 확대 `move-box-v3-left.png`·`move-box-v3-right.png`.

## 최근 작업 (2026-10-19): 흑백 반전 배틀 테마 + 홈 하단 스카이 메뉴
- 자료: `자료/ui/sky_menu_and_battle_inverse/sky_menu_and_battle_inverse`(battle_inverse 16종 + home_sky button/expanded).
  `scripts/brave-ui.mjs` 가 반전 세트를 `public/assets/ui/brave2/09_inverse/`, 스카이 메뉴를 `public/assets/ui/home/sky/` 로 복사하고,
  펼친 메뉴를 칸 수별로 잘라 `expanded_<1~5>.png`(위 N칸 + 아래 테두리 25px)를 만든다.
- **09 흑백 반전** 테마(`braveTheme.ts`): 검은 판 흰 글자, 흰 '쓰는 중' 버튼·사이드 아래 흰 띠 위는 검은 글자. 개발자 모드 UI 테마 탭 카드 9개.
- **홈 스카이 메뉴**(`src/ui/homeMenu.ts`, CSS 는 `devHomeScreen.css` `.home-menu*`): 왼쪽 아래(left 16·bottom 10)에
  포켓몬 / 훈련 / 운영 / 상점 / 외출(2026-10-20). 원본 1px = 0.825px(높이 59.4px, 글자 Galmuri 22px), 버튼·펼친 판 모두 **가로만 9-slice** 해
  글자 길이에 맞춘다(버튼 양끝 28/36, 판 양끝 62(▶)/54). 누르면 위로 펼침: 포켓몬 = 박스, 훈련 = 트레이닝, 운영 = 일정·준비중, 상점 = 준비중(무반응), 배틀 = 프리배틀·타이틀 매치·친선전, 외출 = 사파리존·아르바이트·카지노.
  다른 버튼·같은 버튼·메뉴 밖·Esc 로 접힘. 목장 철거 알림(토스트)은 메뉴 위(bottom 84)로 옮김.
- 검증: `검증기록/probe/home-menu.setup.js` 18검사(다섯 버튼·왼쪽 아래·높이 1.5배·글자 맞춤 폭·9-slice·펼침·박스/훈련·무반응·준비중·
  토글/Esc/밖 클릭·휴지통과 안 겹침·판 폭 맞춤), `ui-theme` 14(테마 수 9 기준으로 고침), 홈·배틀·aspect·no-tooltips probe,
  `typecheck`·`build` 통과. 캡처 `home-menu.png`, `brave-v2-themes/09_inverse.png`, `ui-theme-panel.png`.

## 최근 작업 (2026-10-19): 오른쪽 교체 줄 초상화가 상대를 보게
- 오른쪽 팀 교체 줄의 대기 포켓몬 초상화를 좌우로 뒤집어 상대(왼쪽)를 보게 했다 (`index.html` `.team-strip-right img.strip-face`
  `scaleX(-1)`, 위 HUD 오른쪽 얼굴과 같은 방식). 글자 대체 칸은 그대로, 끌 때 따라오는 아이콘도 같은 방향(`teamBar.ts`).
  캡처 `검증기록/스크린샷/battle-right-faces.png`, `dev-battle` 11검사 통과.

## 최근 작업 (2026-10-19): 배틀 UI v2 — 교체 줄·기술 칸 테마(개발자 모드에서 선택)
- 자료: `자료/ui/brave_ui_v2_1920x1080/brave_ui_v2`(1920×1080 규격 벡터 UI, 부품 16종 × 컬러 8종: 01 흑백·02 차콜골드·03 코랄·
  04 블루·05 민트·06 바이올렛·07 차콜·08 라벤더). `scripts/brave-ui.mjs` 가 PNG 를 `public/assets/ui/brave2/<테마>/` 로 복사.
- 적용 범위(사용자 결정): **양옆 교체 줄**(사이드 패널 한 장·초상화 테두리 normal/selected·HP·교체 게이지)과 **기술 칸**(버튼
  normal/selected/disabled)만. **위 체력 UI(킷 HUD)와 남은 시간(캔버스 숫자)은 원래대로** — v2 상태 카드·타이머는 시안만 찍고 되돌렸다.
- 크기: README 의 1920×1080 값을 2/3 로(`#stage --r = --u × 2/3`). 기술 칸 2×2·양끝 배치 유지, 버튼 높이 `PANEL_BOX_H` 42(캔버스 px),
  메가진화 아이콘 아래 102.7u.
- 테마: `src/ui/braveTheme.ts` 가 `#stage` 에 CSS 변수로 넣는다 — 교체 줄 `--bs-*`(+`--bs-text`·`--bs-strip-text`·`--bs-face`),
  기술 칸 `--bm-*`(+`--bm-text`·`--bm-text-dim`·`--bm-selected`). 글자색은 부품 실제 색을 뽑아 테마별로 정함(02·07 은 흰 글자).
  저장(개발용 localStorage) `pbl-brave-theme-side` / `pbl-brave-theme-moves`, 기본 01 흑백.
- **개발자 모드(F2) 'UI 테마' 탭**(`src/ui/uiThemePanel.ts`): 교체 줄·기술 칸 각각 8테마 카드(실제 부품 미리보기), 누르면 바로 적용·저장,
  '기본값으로'. 콘솔: `__pbl.setBraveTheme('side' | 'moves', '04_blue_red')`.
- 시안 캡처: `검증기록/probe/brave-v2-themes/`(8테마 전체 리스킨 + `compare.png`).
- 검증: `검증기록/probe/ui-theme.setup.js` 14검사(탭·카드 8×2·미리보기 로드·따로 적용/저장·배틀 교체 줄/기술 칸 반영·HUD 원래 크기/글꼴·
  DOM 타이머 없음), `dev-battle` 11·`aspect` 7·`no-tooltips` 6·`mega-graphics`, `typecheck`·`build` 통과.
  캡처 `ui-theme.png`(배틀: 교체 줄 04·기술 칸 02), `ui-theme-panel.png`(개발자 모드 탭).
- 참고: 이 작업 중 파이썬으로 고친 `src/main.ts`(원래 CRLF/LF 섞임)는 LF 로 통일됨. `movePanel.ts` 는 원래대로 CRLF 유지.

## 최근 작업 (2026-10-19): 브레이브 UI 팩 — 로그인 배경 + 배틀 기술 버튼
- 자료: `자료/ui/brave_ui_assets/brave_ui_pack`(README_KO.md: 필드·카메라·스프라이트는 그대로, 기존 UI 자리 안에서만 교체).
  `scripts/brave-ui.mjs`(copy-assets 가 부름, 단독 `node scripts/brave-ui.mjs`)가 `public/assets/ui/brave/{login.png,ui/,types/}` 로 복사
  (전기 타입 아이콘 648 → 153 축소). 글꼴 **Pretendard Bold**(OFL, jsDelivr `pretendard@1.3.9` 에서 받음, 원본 `자료/fonts/pretendard/`)
  → `public/assets/hud/fonts/Pretendard-Bold.woff2`(+`Pretendard-LICENSE.txt`), `@font-face 'PretendardBold'`, `--brave-font`.
- 로그인 배경: `08_monochrome`(흑백+파랑·보라)으로 교체(`loginScreen.ts`). 로고·로그인 판은 그대로.
- 배틀: **기술 버튼만** 리스킨(사용자 결정 — 위 HUD·양옆 교체 줄·남은 시간은 새 에셋을 받을 때까지 기존 그대로).
  - 2×2 배치, 버튼 하나 115×42u(캔버스 164×60), 왼쪽 팀은 왼쪽 끝·오른쪽 팀은 오른쪽 끝 쪽(여백 `PANEL_MARGIN` 60 유지).
    `config.ts` `PANEL_COLS`/`PANEL_BOX_H`/`PANEL_BOTTOM`(`PANEL_TOP` 삭제).
  - 알약 그림 9-slice(`move_normal` 보통 / `move_selected` 쓰는 중 / `move_disabled` PP 없음), 왼쪽 원에 팩 타입 아이콘
    (`movePanel.ts` 가 `.move-type-icon` 을 넣음, 데이터 타입 'Fire' → 'fire.png'), 쿨타임은 버튼 아래 가는 타입 색 막대,
    글자 Pretendard Bold(이름 12u·PP 9.5u, 다섯 글자 이름까지 안 잘림). 윗줄(이름·특성·도구)도 Pretendard + 어두운 번짐.
  - 메가진화 아이콘(`.mega-evo`)을 새 패널 가운데 위로 옮김(159.6u, 아래 128u).
  - 팩의 `move_focus`·status·sidebar·portrait·hp·cooldown·timer 부품은 아직 안 씀.
- 후보 캡처: `검증기록/probe/brave-candidates/brave-{1,2,3}.png`(전체 리스킨 시안, 사용자가 3안 배치 + 2안 너비 선택),
  `strip-candidates/`(교체 줄에 타이틀 끝단 깔기 시안 — 리스킨으로 대체되어 미적용).
- 검증: 캡처 `검증기록/스크린샷/battle-brave-moves.png`(+`-zoom`), `검증기록/probe/login-brave.png`.
  `dev-battle` 11·배틀 `aspect` 7검사, `mega-graphics`, `login-guest`, `typecheck`·`build` 통과.

## 최근 작업 (2026-10-19): 목장 바닥을 울타리 모양으로 자르기
- 바닥 PNG 는 정사각형을 꽉 채우지만 울타리 그림은 띠 바깥 몇 px(옆 0~6, 위아래 0~19: 철제 창살 사이·밧줄 처짐)이 비어 있어
  바닥이 울타리 밖으로 삐져나와 보였다.
- `scripts/fence-trim.mjs` 의 `fenceFloorMask`: 다듬은 울타리에서 줄마다 좌우·열마다 위아래의 가장 바깥 불투명 픽셀을 윤곽으로
  잡아(빈 줄/열은 이웃 값) 그 안쪽만 불투명인 마스크 `public/assets/ui/home/fence/<재질>/mask_<px>.png` 를 만든다
  (`node scripts/fence-trim.mjs`·`copy-assets.mjs` 가 울타리와 함께 생성).
- `homeFacilities.ts` 의 `maskFloorToFence`: 바닥 img·설치 미리보기 바닥에 `mask-image`(+`-webkit-`)로 그 울타리의 마스크를 씌운다.
  바닥 변경 모드에서도 울타리 재질 기준이라 그대로 맞는다.
- 확인: 36장 모두 안쪽 사각형 구멍 없음·바닥 시작선이 울타리 픽셀에 덮임·바깥 윤곽 밖 바닥 없음. 캡처
  `검증기록/probe/floor-mask-before.png`(전)·`floor-mask.png`(후, `floor-mask.setup.js`). `dev-home-build` 39검사(마스크 확인 추가)·
  `dev-home` 34, `typecheck`·`build` 통과.

## 최근 작업 (2026-10-19): 목장 울타리 옆 띠 안쪽 돌출 지우기
- 자료 울타리의 좌우 옆 띠에서 기둥 안쪽(목장 안)으로만 튀어나온 장식(철망 팔, 철제 점, 벽돌·콘크리트 받침, 밧줄 팔, 돌담 혹)을
  지운다. `scripts/fence-trim.mjs` 의 `trimFenceSides`: 옆 띠(모서리 제외)에서 덮임 50% 이상 열로 기둥 중심을 잡고,
  줄마다 "중심에서 바깥쪽으로 나온 만큼 + 1px" 까지만 안쪽에 남긴다(대칭 기둥머리는 유지). 모서리·위아래 띠는 그대로.
- `copy-assets.mjs` 가 울타리를 이 함수로 다듬어 쓴다. 단독 재생성: `node scripts/fence-trim.mjs`(재질별 지운 픽셀 출력).
  원본 자료는 그대로. 지운 픽셀(192): 철망 458·벽돌 164·철제 162·밧줄 104·콘크리트 76·돌담 26·흰목책 4, 나머지 5종 0.
- 확인: 옆 띠 밖 픽셀은 원본과 같고 옆 띠 안에서는 지우기(알파 0)만 일어남, 깔끔한 5종은 원본과 완전히 같음.
  캡처 `검증기록/probe/fence-trim-before.png`(전)·`fence-trim.png`(후, `fence-trim.setup.js`). `dev-home-build` 38검사·`build` 통과.

## 최근 작업 (2026-10-19): 목장 바닥 기본값 '없음' · 울타리 아이콘 투명 · 바닥 변경 모드
- 설치 판 바닥 기본값 = **없음**(`homeBuildPanel.ts` `DEFAULT_SELECTION`). 예전 선택(잔디)이 남지 않게 선택 저장 키를
  `pbl-dev-home-build-v2` 로 올림.
- 울타리 아이콘의 초록 배경 제거 → 울타리 PNG 안쪽이 투명하게 보임.
- 모드 3개 `[설치] [바닥 변경] [철거]`. **바닥 변경**: 바닥(또는 없음)을 고르고 놓아 둔 목장을 클릭하면 그 목장의 바닥만 바뀜
  (노란 강조, 울타리·자리·포켓몬 그대로, 저장). 바닥 변경 중 바닥을 골라도 모드 유지, 크기·울타리를 고르면 설치 모드로.
  `homeFacilities.ts` `createFloorPart`, `devHomeScreen.ts` `setFacilityFloor`.
- 검증: `dev-home-build` 38검사(기본 없음·미리보기 바닥 없음·아이콘 투명·바닥 변경/없음/모드 유지/설치로 복귀 추가) 통과.
  나머지 홈·no-tooltips·aspect probe, `typecheck`·`build` 통과.

## 최근 작업 (2026-10-19): 홈 UI 목장(울타리 + 바닥) 설치/철거
- 자료: `자료/ui/home ui/fence_asset_pack`(울타리 12재질 × 192/320/512 완성 PNG, 바깥 32px 띠·안 투명, 출입구용
  `tiles_32.png`+`atlas.json`), `floor_theme_pack`(바닥 28테마 = 타입 18 + 공용 10 × 3규격). `copy-assets.mjs` 가
  `public/assets/ui/home/fence/<재질>/fence_<px>.png`, `floor/<테마>/floor_<px>.png` 로 복사(120장).
- 규격: 소형 6×6칸(안쪽 4×4) / 중형 10×10(8×8) / 대형 16×16(14×14). **×3 배율**로 그려 격자 1칸 = 96 세계 px
  (소형 576 · 중형 960 · 대형 1536 세계 px). 격자는 땅 왼쪽 위(240,240) 기준, 40×22칸.
- 조작: 좌측 상단 `설치` 버튼 → 왼쪽 설치 판(포켓몬 목록 판과 하나만 열림): 설치/철거 모드, 크기 3·울타리 12·바닥 29(없음 포함).
  설치 모드 = 반투명 미리보기가 커서 아래 격자에 붙음(초록 = 가능, 빨강 = 땅 밖·다른 목장과 겹침, 맞닿기는 허용),
  **클릭 = 설치(연속)**, 드래그 = 시점 이동, 휠 = 줌, 판 위에선 미리보기 숨김.
  철거 모드 = 커서 아래 목장 빨간 강조, 클릭 = 철거 + 5초 '되돌리기' 알림. Esc·우클릭·× = 끝내기.
- 충돌(울타리 = 벽, 배틀처럼 위치 점을 붙잡음): 목장 안쪽의 포켓몬은 안쪽(울타리 띠 제외)에서만 산책, 밖의 포켓몬은 목장 사각형에
  못 들어가고 막히면 그 자리에서 쉼. 손으로 들면 울타리를 넘겨 안/밖 어디든 놓을 수 있고, 띠 위에 놓으면 가까운 쪽(안/밖)으로.
  목장을 새로 놓거나 불러올 때도 같은 규칙으로 자리를 맞춘다(`settle`). 새 포켓몬은 목장 밖에 풀어 놓는다.
- 그리기: 포켓몬 층·목장 층이 쌓임 맥락을 만들지 않아 같은 세계 층에서 z 로 앞뒤를 다툼. 바닥(z 1) → 울타리 위·옆(윗변 높이) →
  포켓몬(z = 세계 y) → 울타리 아래 띠(안쪽 아랫변 높이). 울타리는 완성 PNG 를 두 장 깔고 `clip-path` 로 나눔.
- 코드: `src/ui/homeFacilities.ts`(규격·목록·격자·`canPlace`·충돌 `settle`/`constrainInside`/`constrainOutside`·DOM·저장),
  `src/ui/homeBuildPanel.ts`(설치 판), `devHomeScreen.ts`(설치 버튼·미리보기·클릭·철거·되돌리기·포켓몬 벽 처리).
- 저장(개발용): 목장 `pbl-dev-home-facilities-v1` = `[{id,size,fence,floor,col,row}]`(불러올 때 땅 밖·겹침은 버림),
  마지막 고른 크기·재질 `pbl-dev-home-build-v1`.
- 출입구(한 변 비우기)는 아직 없음 — 타일 시트로 나중에 붙일 수 있게 남김. 포켓몬 위치 점 기준 벽이라 울타리 옆에 선 포켓몬
  그림이 띠에 반쯤 걸쳐 보일 수 있다(배틀 벽과 같은 방식).
- 검증: `검증기록/probe/dev-home-build.setup.js` 29검사 통과. 나머지 홈(`dev-home` 34·`dev-home-camera` 26·`dev-home-hud` 21·
  `home-sprite-scale` 3)·`no-tooltips` 6·`dev-battle` 11·`aspect` 13×2, `typecheck`·`build` 통과.

## 최근 작업 (2026-10-19): 홈 지도 4320×2640 + 숲 둘레 벽
- 지도 4장을 `자료/ui/home ui/{season}_4320x2640.png` 로 교체(각 약 10MB). 가운데 **정확히 3840×2160**
  (`HOME_FIELD` = 세계 (240,240)~(4080,2400), `src/ui/homeCamera.ts`)만 포켓몬이 다니는 땅이고, 바깥 240px 나무 숲은
  **배틀의 `Pokemon.clampToField` 처럼 위치 점(그림 가운데)을 박스 안으로 붙잡는 벽**이다. 산책 목표·드래그·가장자리 흐름 모두 막힌다.
  (위아래 숲의 빈 길목도 구역 밖이라 벽.)
- 카메라 세계 = 4320×2640 전체(숲까지 보임). 기본·최대 줌 2/3(1920×1080 보임), 최소 줌 = 가로 전체(1280/4320 ≈ 0.296,
  세로는 지도가 16:9 보다 길어 조금 잘림).
- 저장: 배치 `pbl-dev-home-v3`(v2 는 +240 밀어서, v1 은 지도 가운데 기준으로 자동 이전), 시점 `pbl-dev-home-view-v2`(새로 시작).
- 검증: `dev-home-camera` 26검사(기본 시점 지도 가운데 (2160,1320), v2 이전, 최소 줌 가로 전체·빈틈 없음, 들고 구석까지 가면
  (240,240) 벽에서 멈춤·카메라는 지도 구석까지, 놓은 뒤 산책도 땅 안, 저장된 배치 모두 땅 안 등). 나머지 홈·aspect·
  no-tooltips probe, `typecheck`·`build` 통과.

## 최근 작업 (2026-10-19): 홈 UI 3840×2160 사계절 지도 + 마우스 시점 이동/줌
- 지도: `자료/ui/home ui/{spring,summer,autumn,winter}_3840x2160.png` → `public/assets/ui/home/{season}.png`
  (`copy-assets.mjs`). **HUD 의 계절(톱니바퀴 설정)을 따라 지도 그림이 바뀐다**(0.45초 겹쳐 바꿈, 나머지 계절은 미리 받음).
- 조작(사용자 결정): **휠 = 커서 아래 지점을 고정한 채 줌**, **빈 땅 왼쪽 드래그 = 시점 이동**(가운데/오른쪽 드래그도),
  포켓몬 위 드래그 = 포켓몬 이동. 보조: 포켓몬을 들고 화면 가장자리 60px 안 → 지도가 그쪽으로 흐름, 놓을 때 약한 관성,
  4px 미만 움직임 무시, WASD/방향키 이동, +/− 줌, Space/Home = 기본 시점. 엣지 스크롤은 넣지 않음.
- 줌: **기본 = 최대 = 2/3**(세계 1920×1080 이 화면에 보임, 그 이상 확대 불가), 최소 1/3(지도 전체). 지도 밖은 안 보이게 clamp.
- 구조: `src/ui/homeCamera.ts`(`HomeCamera`: 중심·줌, 커서 고정 줌 보간, 관성, clamp, `screenToWorld`/`transform`).
  `devHomeScreen.ts` — 배경은 **화면 크기 `<canvas>`** 에 보이는 부분만 그림(확대 땐 보간 끔·축소 땐 부드럽게, 큰 그림을
  합성 층으로 두지 않아 선명·번쩍임 없음). 포켓몬은 3840×2160 **세계 층** div 에 세계 px 로 두고 transform 하나로 움직임.
  포켓몬 크기·걸음은 `WORLD_PER_SCREEN`(1.5)을 곱해 **기본 시점에서 예전과 같은 크기(배틀과 같은 2.55배)**.
- 저장(개발용): 배치 `pbl-dev-home-v2`(세계 px, v1 화면 % 는 기본 시점 기준으로 자동 이전), 시점 `pbl-dev-home-view-v1`.
- 검증: `검증기록/probe/dev-home-camera.setup.js` 21검사(기본 1920×1080·가운데, v1 이전, 2.55배, 확대 막힘, 커서 고정 줌,
  1/3 = 전체·이동 없음, Space, 드래그 정확·경계, 포켓몬 드래그는 시점 고정, 가장자리 흐름·손에 붙음, 키보드, HUD 고정,
  사계절 그림, 시점 저장) — 1280×760·1920×1080 창 모두 통과. `dev-home` 34·`dev-home-hud` 21·`home-sprite-scale` 3·
  `aspect` 13×3·`no-tooltips` 6·`dev-battle` 11검사, `typecheck`·`build` 통과.

## 최근 작업 (2026-10-19): 홈 UI 우측 상단 HUD (pobre_ui_v2) + 설정 톱니바퀴
- `자료/ui/pobre_ui_v2` 의 크림색 계단형 패널 + 낮/황혼/밤 원형 아이콘을 DEV 홈 UI 우측 상단(예전 '포켓몬 불러오기' 자리)에 넣었다.
  그림은 `scripts/copy-assets.mjs` 가 `public/assets/ui/pobre/{panel,day,dusk,night}.png` 로 복사한다.
- `src/ui/pobreHud.ts`(+`.css`): 자료의 hud.js 는 캔버스지만, 화면 전체가 1280×720 을 확대·축소하는 구조라 캔버스는
  흐려지므로 그림은 `<img>`, 글자는 DOM 으로 같은 좌표(layout.json 의 246×152 로컬, 글자 기준점·크기·최대 폭)에 놓았다.
  글꼴은 게임 픽셀 글꼴 Galmuri11B, 긴 글자는 칸에 맞게 줄인다(최소 9px). 상태는 `setState({season, day, period, rank, money})`,
  자리는 `setLayout({scale, right, top})`. 클릭은 통과(`pointer-events: none`).
- 기본 자리·크기: 사용자가 준 스타듀밸리풍 스크린샷의 우측 상단 UI(1280×720 환산 약 280×168, 모서리에 붙음) 기준
  → **배율 1.12, 오른쪽·위 여백 4px**.
- `src/ui/pobreHudSettings.ts`: HUD 바로 밑 작은 톱니바퀴 → 설정 판(계절·일·시간대·등급·돈, 크기 배율·오른쪽/위 여백, 기본값으로).
  개발용 `localStorage['pbl-dev-home-hud-v1']` 에만 저장(커리어 세이브와 별개). 나중에 커리어 화면으로 옮길 때 수치는 세이브에서 받는다.
- '포켓몬 불러오기'는 좌측 상단 줄(나가기 옆)로 옮기고 목록 판도 왼쪽에 열린다.
- 검증: `검증기록/probe/dev-home-hud.setup.js` 21검사(자리·기본 크기·그림 로드·클릭 통과·픽셀 글꼴·수치/아이콘 변경·긴 금액 축소·
  범위 보정·배율/여백 변경·톱니바퀴 따라감·저장·기본값·버튼/목록 왼쪽) 통과. `dev-home` 34·`no-tooltips` 6·`aspect` 13검사, `build` 통과.

## 최근 작업 (2026-10-18): 앱 전체 1280×720 통째 확대·축소
- 창 크기·비율과 무관하게 게임 전체를 **1280×720 한 장**으로 그리고, 그 한 장을 창에 맞춰 **통째로 확대·축소**한다.
  창을 극단적으로 줄이거나 키워도 글자·버튼·판의 비율이 1280×720 때와 같고, 남는 부분은 검은 띠다.
- 방식: `index.html` 의 body 가 `1280px × 720px` 고정 + `transform: translate(-50%,-50%) scale(var(--app-scale))`.
  `--app-scale = min(창너비/1280, 창높이/720)` 은 head 의 인라인 `<script>` 가 첫 그림 전에 정하고 resize 때 다시 잰다.
  body 는 `contain: layout paint`·`container-type: size` 라서 안의 `position: fixed` 화면(로그인·DEV 홈·선택·
  배틀 무대·도구 창)도 이 한 장을 기준으로 깔린다. html 배경 `#000`(띠), body 배경 `#0b1530`. 배틀 무대 `--u` = 1px.
- **새 화면 규칙**: 1280×720 기준 px 로 쓴다. `vw/vh`·`@media` 너비/높이 질의·`innerWidth` 는 창 크기라 쓰지 않는다
  (`cqw/cqh`·`@container` 는 이 한 장 기준). `clientX/Y`·`getBoundingClientRect` 는 배율이 곱해진 창 좌표라,
  비율로 바꿔 쓰거나 style px 로 넣을 때 `appScale()`(`src/ui/dom.ts`)로 나눈다. 크기는 `offsetWidth` 로 잰다.
- **홈 포켓몬 크기 = 배틀과 같은 배율**: 예전에는 종족마다 칸 크기로 정수 배율(최대 4)을 따로 골라서
  큰 종족·작은 종족의 크기 차이가 배틀과 달랐다. 이제 `battleSpriteScreenScale()`
  (`SPRITE_SCALE × VIEW_H/(맵 높이×viewFraction) × 1080/VIEW_W`, 지금 맵들은 약 2.55) × `meta.scale` 을 모든 종족에 쓴다.
  산책 반경·속도만 `HOME_MON_RATIO = 1280/1920` 을 곱해 예전 움직임을 유지한다.
  **배틀 스프라이트 비율은 사용자가 만족한 값이라 건드리지 않는다**(캔버스라 화면 배율과 무관).
  검증: `검증기록/probe/home-sprite-scale.setup.js`(피카츄·리자몽·이상해꽃·아르세우스가 모두 2.55배) 4검사 통과.
- **마우스 말풍선 금지**: 마우스를 올려도 브라우저 기본 말풍선이 어디에서도 뜨지 않는다. `src/ui/noTooltips.ts` 의
  `disableTooltips()` 를 `main()` 첫 줄에서 부르고, MutationObserver 가 붙는 `title` 을 즉시 `aria-description` 으로 옮긴다
  (설명 글은 낭독기용으로 남음). 화면 코드의 `el.title = …` 는 그대로 둬도 되지만 **새 코드는 title 을 쓰지 않는다.**
  검증: `검증기록/probe/no-tooltips.setup.js` 6검사 통과.
- 바꾼 곳: `index.html`(배율 스크립트·html/body/#stage, 배틀장 목록 62cqh, 선택 화면 @container),
  `loginScreen.css`·`devHomeScreen.css`(cqw/cqh·@container), `devHomeScreen.ts`(100%, 화면 기준 산책·드래그,
  HOME_MON_RATIO, html 초록 칠 제거), `teamBar.ts`(교체 드래그 고스트 좌표·크기), `dom.ts`(`appScale()`),
  `scripts/shot-main.cjs`(캡처용 vite 를 5174+ 포트로 띄워 `npm run dev` 창과 같이 돌 수 있게).
- 검증: `검증기록/probe/aspect-frame.setup.js` — 330×260·1500×650·900×1000·1920×1080 창(로그인→홈) 각 13검사,
  1500×650 배틀 7검사 통과. 로그인 판의 화면 대비 크기·위치(`uiRatio`)가 모든 창에서 소수 넷째 자리까지 같다.
  `dev-home` 34·`dev-battle` 11검사, `login-guest`·`login-continue`, `typecheck`·`build` 통과.

## 최근 작업 (2026-10-18): DEV 런처 + 홈 UI 편집 화면
- 개발 서버에서만 보이는 로그인 화면 우측 하단 `DEV` 버튼 → **배틀 시뮬레이터** /
  **홈 UI 개발중** 선택. 빌드본에는 버튼이 없다.
- 홈 UI: `src/ui/devHomeScreen.ts`·`devHomeScreen.css`. 지도 배경 위 우측 상단
  `포켓몬 불러오기`(1083마리 검색·스크롤 목록), 우측 하단 휴지통. 고른 포켓몬은 지도에 놓이고
  배틀 `SpriteSet`의 Idle/Walk/Hurt 모션으로 **주변을 천천히 산책하다가 가끔 멈춰 대기**한다.
  잡고 있는 동안은 정면 Hurt 모션 + 흔들기, 놓으면 산책/대기로 복귀한다. 클릭/드래그 때
  네모 테두리는 없다. 좌측 상단 `나가기`는 새로고침으로 로그인 화면에 돌아간다.
- **로그인 씬 삭제**: 게스트/이어하기는 로그인 화면을 유지하고(무반응) 저장소만 준비한다.
  로그인 후 빈 지도로 넘어가던 `MapScreen`은 삭제했고, 지도 배경은
  `src/ui/mapBackground.ts`의 1920px 축소본을 홈 UI가 직접 쓴다. DEV 화면은 동적 import라
  프로덕션 엔트리 번들에 포함되지 않는다.
- 배치는 `localStorage['pbl-dev-home-v1']` 에만 저장하는 **개발용 데이터**다. 로그인/게스트의
  커리어 IndexedDB·Supabase 세이브와 섞이지 않는다.
- 검증: `probe/dev-home.setup.js` 34검사, `probe/dev-battle.setup.js` 11검사,
  `login-guest`·`login-continue` probe, `npm run typecheck`·`npm run build` 통과.
  자세한 내용은 `리그게임.md`·`검증기록/README.md`.

## 최근 작업 (2026-10-18): 클라우드 세이브 계층 + 빈 지도 화면 (이후 로그인 씬 삭제)
> 아래 빈 지도 씬은 이후 삭제됐다. 지금은 게스트/이어하기 후에도 로그인 화면을 유지한다.
- `src/app/cloudSave.ts`: `SupabaseCareerStore`(revision 충돌 감지)와 `SyncedCareerStore`
  (로컬 캐시+클라우드, 최신 updatedAt, 오프라인 pending, 게스트 승격). 로그인 시 계정별
  `pbl-career-user-<id>` 로컬 DB와 Supabase를 연결하고 `sync()`를 시작한다.
- `src/ui/mapScreen.ts`·`mapScreen.css`: 로그인/게스트 후 `자료/ui/map screen.png` →
  `public/assets/ui/map-screen-1920.png`(1920px 축소본)를 깔고 **UI 없는 빈 지도 화면**을 보여 준다.
  `#stage`·`.select`는 `body.map-open`으로 숨긴다. “게임 시작” 버튼은 아직 없다.
- 검증: `typecheck`·`build` 통과, `cloud-sync.setup.js` 9검사, `save-layer.setup.js` 7검사,
  `login-guest`·`login-continue` probe 통과(빈 지도 화면). 실제 Supabase 읽기/쓰기는
  새 게임/커리어 UI를 붙일 때 Google 세션으로 확인한다.
- 커밋 `81fe1b14`, GitHub Pages 배포 성공(run 39122170926). 라이브에서 게스트 → 빈 지도 화면 확인.

## 최근 작업 (2026-10-18): brave-league.github.io 주소 변경 + Google 로그인 배포
- GitHub 계정 `killerdooly-source` → **`brave-league`**, 저장소 →
  **`brave-league/brave-league.github.io`** (비공개, GitHub Pro 유지).
- 공개 주소: **https://brave-league.github.io/** (옛 `killerdooly-source.github.io/...`는 404).
- 로컬 git remote를 새 저장소로 변경했고, Pages workflow도 새 주소에서 성공했다.
- GitHub Actions secrets `VITE_SUPABASE_URL`·`VITE_SUPABASE_PUBLISHABLE_KEY` 설정.
- Google-only 로그인·개인정보/약관 페이지·Supabase 연결을 새 주소에 배포했다.
  Electron으로 새 주소를 열어 로그인 화면·`authConfigured=true`·배경/법적 링크를 확인했다.
- Google 로그인은 새 주소에서 성공 확인. 게스트 세이브는 출처가 바뀌므로 내보내기/가져오기 필요.

## 최근 작업 (2026-10-18): Google 로그인 + 저장 계층 초안
- 로그인 방식은 **Google OAuth 하나**로 정했다. 아이디/비밀번호·복구 코드는 쓰지 않는다.
  설정 방법은 **`인수인계/구글로그인.md`** 에 따로 적었다.
- `src/ui/loginScreen.ts`·`loginScreen.css`: 사이트 진입 시 로고·Google 로그인·게스트·
  `이어하기`·`다른 계정`·개인정보/약관 링크를 덮는 오버레이. 배경은
  `자료/ui/title screen.png`(→`public/assets/ui/title-screen.png`), 로고는
  `자료/ui/title logo.png`(→`title-logo.png`). 로고 금빛 후광은 뺐다.
- `src/app/supabase.ts`·`auth.ts`: Supabase 클라이언트, Google OAuth, 세션 복원/로그아웃,
  OAuth 오류 파싱. 환경 변수가 없으면 게스트만 동작한다.
- `src/shared/types.ts`·`src/app/save.ts`·`career.ts`: `CareerSaveV1`/`OwnedPokemon` 타입,
  IndexedDB 저장/불러오기/내보내기/가져오기, 새 게임 생성. 아직 게임 화면과 연결하지 않았다.
- `src/app/cloudSave.ts`: `SupabaseCareerStore`(revision 기반 읽기/쓰기)와 `SyncedCareerStore`(로컬 캐시+클라우드, 충돌·게스트 승격). `cloud-sync.setup.js` 9검사 통과.
- `supabase/migrations/0001_init.sql`: `profiles`·`career_saves`·RLS·가입 트리거.
- `public/privacy.html`·`terms.html`: Google OAuth 동의 화면용 문서 초안.
- `scripts/shot-main.cjs`는 기본으로 `?skipLogin=1`을 붙여 기존 probe를 보호한다.
  로그인 화면 캡처는 `PBL_SHOW_LOGIN=1`로 한다.
- 검증: `typecheck`·`build` 통과, 로그인/게스트/이어하기 화면 probe 통과,
  1672×941/1280×720/390×844 캡처 확인. Google OAuth는 테스트 사용자로 로그인 성공 확인.
- **아직 안 된 것**: 클라우드 세이브 동기화(`SupabaseCareerStore`), 게스트 세이브 업로드,
  계정 삭제, 로그인 후 메인 메뉴/커리어 화면. Electron은 Google OAuth를 막고 게스트만 허용.

## 최근 작업 (2026-10-18): 로그인 화면 (비주얼)

## 최근 작업 (2026-10-18): 웹 배포 + 맵 지연 로딩
- 공개 주소: https://brave-league.github.io/
  저장소: https://github.com/brave-league/brave-league.github.io (**private**, GitHub Pro)
- 저장소는 비공개지만 Pages 사이트는 공개다. 링크를 아는 사람은 플레이·에셋 다운로드가 가능하다.
- GitHub Pages + Actions(`.github/workflows/deploy.yml`)로 `main` push 시 자동 배포한다.
  빌드는 312MB / 37,184파일이라 Cloudflare Pages(2만 파일)·Vercel(1.5만 파일/100MB)은 못 쓰고,
  GitHub Pages(1GB / 월 100GB soft)가 현재 빌드를 그대로 받는 무료 호스팅이다.
- `src/game/maps.ts`: `loadMaps()`가 지금 맵 그림 하나만 받고, 나머지는 `ensureMapImage()`로
  배틀장을 고를 때 받는다. 선택 화면의 배틀장 목록 썸네일도 창을 열 때 처음 `src`를 붙인다.
  첫 로딩에서 맵 26장(≈51MB)을 받지 않는다.
- `src/ui/moveDemo.ts`·`src/main.ts`도 맵 그림이 필요할 때 `ensureMapImage()`를 거친다.
- 검증: `npm run typecheck`·`npm run build` 통과, `검증기록/probe/map-lazy.setup.js` 5검사 통과,
  배포 주소를 Electron으로 열어 초기 맵 요청 1장·콘솔 오류 없음 확인(`검증기록/probe/live-deploy.png`).

## 최근 작업 (2026-10-18): POKEMON BRAVE LEAGUE 이름 변경 + 리그 게임 인수인계
- Electron 프로그램 표시 이름을 **POKEMON BRAVE LEAGUE**로 바꿨다:
  `electron/main.cjs`의 `app.setName`·창 title, `index.html`의 `<title>`, `package.json`의 `productName`.
  npm 패키지 `name`(`pokemon-battle-league`)은 저장 경로·스크립트 호환을 위해 그대로 두었다.
- 리그 경영 게임으로 확장하기 위한 인수인계를 **`인수인계/리그게임.md`** 에 새로 적었다.
  목표·현재 상태·절대 결정·목표 구조·저장 모델 초안(`CareerSaveV1`/`OwnedPokemon`/`BattleRequest`/
  `BattleResult`)·0~4단계 로드맵·수직 슬라이스·화면 초안·코드 지도·다음 시작점이 들어 있다.
- 웹을 본체로 두고 Electron은 선택적 껍데기로 유지한다. 배틀은 `BattleScene` 한 장면으로 분리하고,
  메뉴/커리어/숙소/리그가 저장 데이터를 공유하는 구조를 목표로 한다.
- 다음 대화는 새로 시작하는 것을 권장한다(배틀 수정 이력이 길어 컨텍스트가 무거움).
  경영/아키텍처 대화와 배틀 엔진 대화 두 갈래로만 운용하고, 각 작업이 끝나면 이 폴더를 갱신한다.

## 최근 작업 (2026-10-18): 메가진화 그래픽 21종 교체
- 요청: `자료/sprite/<번호>/mega` 에 새로 넣은 메가 그래픽으로 `public` 의 옛 메가 그림을 교체.
  대상 21종 = 캥카·대여르·마폭시·픽시·메가니움·번치코·쁘사이저·아쿠스타·칼라마네로·헤라크로스·눈설왕·대짱이·
  보스로라·야도란·이상해꽃·장크로다일·전룡·찌르호크·피죤투·히드런·뮤츠X.
- **새 그림의 크기는 일부러 키운 것**이라, 칸 크기를 새 그림 그대로 써서 게임에서도 커진 크기로 그린다
  (예전 대비 1.2~2배. 대여르·야도란은 그대로, 뮤츠X는 새 그림이 0.7배로 작다).
- `scripts/copy-assets.mjs`: 준비된 시트의 **칸 크기가 팩과 다르면** 그 한 장으로 모습을 다시 짓는다.
  AnimData 의 칸 크기·그림자 시트를 새 그림에 맞추고, 옛 팩의 개별 모션 시트는 `pruneUnusedSheets()` 로 지운다.
  화면 배율 `<SpriteScale>` 통로는 남겨 두었지만 지금 굽는 자료에는 쓰지 않는다(값이 없어 1).
- 게임 쪽: `src/assets/animData.ts` 가 `<SpriteScale>` 을 읽고, `src/game/pokemon.ts`(머리 위치·그림자),
  `src/render/renderer.ts`(몸·흔들기·교체 연출), `src/game/megaFx.ts`(연출 크기)가 `meta.scale` 을 함께 곱한다.
  지금은 모두 1 이라 새 그림의 칸 크기가 그대로 화면 크기가 된다.
- 새 그림은 Walk 한 장이라 19종의 Attack·Hurt·Idle·Faint 는 절차 모션으로 그린다(옛 개별 모션 그림은 안 씀).
  이로치는 자료에 새 그림이 없어 **옛 이로치 그림**을 그대로 쓴다(칸 높이는 예전 그대로).
- 검증: `npx electron scripts/shot-main.cjs 검증기록/probe/mega-graphics.png 1280 760 검증기록/probe/mega-graphics.setup.js 800`
  — 21종 로드·칸/이미지 일치·새 크기 그대로(scale 1)·18종이 예전보다 큼·이로치(눈설왕)·전투 속 메가캥카가
  기본캥카보다 큼 **8검사 전부 통과**. `npm run typecheck`·`npm run build` 통과. 산출물은 `검증기록/probe/mega-graphics.*`.
- 2026-10-18 01:30 에 자료가 한 번 더 갱신되어(크기는 같고 그림 내용이 바뀜) public 의 21종 메가 폴더와
  이로치 19종 폴더를 지우고 다시 구웠다. 21/21 의 `Walk-Anim.png` 가 자료 원본과 해시까지 일치한다.

## 최근 작업 (2026-10-18): 자폭기 판정 수정
- 증상: 자폭·대폭발·미스트버스트·깜짝헤드가 자신의 기절을 먼저 처리해서, `checkFaints()` 가 날아가던
  파동·투사체를 지워 버렸다. 그래서 상대에게 피해를 주지 못하고 자신만 기절했다.
- 수정: `Game.paySelfDamage()` / `settleSelfDamage()` 를 추가해, 투사체·파동·부채꼴·낙하로 나가는 자폭 기술은
  그 효과가 **맞거나 사라질 때** 자신의 대가(기절 포함)를 낸다. `checkFaints()` 는 다른 이유로 상대가 먼저
  쓰러져 효과를 지워야 할 때, 지우기 전에 아직 남은 자폭 기술의 대가를 먼저 낸다.
  근거리·레이저·변화기·목숨걸기처럼 즉시 판정하는 기술은 예전처럼 바로 낸다.
- 검증: `npx electron scripts/shot-main.cjs 검증기록/probe/explosion.png 1280 760 검증기록/probe/explosion.setup.js 500`
  — 자폭·대폭발·미스트버스트가 상대를 때린 뒤 자신이 기절, 범위 밖이면 상대 피해 없이 자신만 기절,
  깜짝헤드 정상/저HP, 일반 기술 대조군, 1500틱 시뮬레이션 **10검사 전부 통과**.
  `npm run typecheck`·`npm run build` 통과.

## 최근 작업 (2026-10-18): 벽 파괴·HP/PP/회복 봉인·턴/반동 묶음 구현
- 사용자 요청: 앞서 정리한 3번(벽 파괴·맹세)·4번(능력치·HP·PP·회복 봉인)·5번(턴·반동·기타)을 전부 구현.
  **원작의 1턴은 10초(600틱)** 로 옮긴다. 기존 상태이상 피해의 `turnTicks`(5초)는 건드리지 않고,
  새 효과용 `STATS.moveTurnTicks`(600)를 따로 두었다.
- 벽 파괴: 깨뜨리다·사이코팽·레이징불이 피해 전에 리플렉터·빛의장막을 부순다. 맹세 콤보·불꽃튀기기·
  꽃가루경단·노려맞히기는 1v1에서 성립하지 않아 선택 화면에 `더블 전용` 으로 표시한다.
- 능력치·HP·PP·회복 봉인: G의힘(방어 -1·중력 1.5배), 힘흡수(상대 실효 공격만큼 회복·공격 -1),
  섀도스틸(올라간 랭크만 훔침), 사이코노이즈(20초 회복 봉인), 지옥찌르기(20초 소리 봉인),
  섬뜩한주문(마지막 기술 PP -3), 코어퍼니셔(최근 10초 안에 움직였으면 특성 봉인).
- 턴·반동·기타: 거대해머(10초 재선택 불가), 로켓박치기(등장 첫 10초 방어 +1), 메테오빔(특수공격 +1),
  스케일샷(마지막 타격 뒤 방어 -1·스피드 +1), 3연화살(50% 방어 -1·30% 풀죽음), 땅고르기(스피드 -1),
  사우전드애로(비행·부유 관통·10초 지면화), 대검돌격(10초 피해 2배·확정 명중), 분노(10초 피격 시 공격 +1),
  분노의주먹(피격당 +50, 최대 6), 소란피기(30초 수면 방지), 잠깨움뺨치기·정신차리기(2배·상태 회복),
  물거품아리아(화상 회복), 휘적휘적포(50% 흡수·20% 화상·해동), 트라이어택·페이탈클로(상태이상),
  변덕레이저(30% 위력 2배), 받아던지기(우선도 -1).
- 고양이돈받기는 돈 시스템이 없어 선택 화면에서 **미구현**으로 막았다.
- `moveParser.ts` 의 `HANDLED_MOVES` 로 이번에 구현한 기술의 남은 영문 문구를 지워, 선택 화면의
  `부가효과 일부 미구현` 딱지도 함께 없앴다 (레이징불의 폼 타입처럼 아직 남은 것은 유지).
- 최신 목록: **780개 중 쓸 수 있음 700 / 부가효과 일부 미구현 77 / 쓸 수 없음 3**
  (`검증기록/미구현-기술.md`, 2026-10-18 재생성).
- 검증: `npx electron scripts/shot-main.cjs 검증기록/probe/special-effects.png 1280 760 검증기록/probe/special-effects.setup.js 500`
  — 벽 파괴·섀도스틸·회복/소리/PP 봉인·코어퍼니셔·사우전드애로(부유 포함)·G의힘·힘흡수·상태 회복·
  스케일샷·3연화살·땅고르기·트라이어택/페이탈클로·변덕레이저·거대해머·로켓박치기/메테오빔·분노/분노의주먹·
  대검돌격·소란피기·더블 전용/미구현 표시까지 **22검사 전부 통과**.
  `npm run typecheck`·`npm run build` 통과.

## 최근 작업 (2026-10-18): 변신 기술·괴짜 특성 개편
- 기준 문서: `자료/data/변신.json` (챔피언스/9세대 규칙). `src/game/pokemon.ts` 의 `transformInto()` 와
  `src/game/game.ts` 의 변신 판정·괴짜 발동을 다시 짰다.
- **복사**: 현재 모습·폼(`entry`·스프라이트·이름), 타입·기본 타입, 특성, HP 외 최종 능력치, 기술 4개(PP 각 5,
  원래 최대 PP가 5보다 작으면 그 값), 랭크(명중·회피 포함)·랭크 타이머, 급소율 상승(기충전)·확정 급소(레이저포커스),
  분노의주먹 피격 횟수, 현재 몸무게(오토마이즈 weightScale 포함), 성별, 이로치 여부.
- **유지**: HP·최대 HP, 레벨, 지닌 도구, 친밀도, 상태이상. 교체·기절하면 원래 메타몽 모습·기술·PP·능력치로 돌아간다
  (기절 모션도 메타몽 것). 특성 봉인(위액)은 ID만 복사하고 봉인은 풀린다.
- **실패 조건**: 대타 뒤, 이미 변신한 상대/자신, 일루전 중, 구멍파기·공중날기 등으로 사라진 턴,
  트릭가드·방어 태세, 황금몸.
- **기술 하나를 지목한 상태**: 사슬묶기는 즉시 해제, 트집은 유지(직전 기술=변신), 앙코르도 유지.
  앙코르가 가리키는 기술이 새 목록에 없으면 앙코르가 끝날 때까지 **발버둥만** 쓰고, 끝나면 복사 기술이 돌아온다.
  구애 시리즈로 변신에 잠겨 있었으면 잠금을 풀어 첫 복사 기술을 고를 수 있게 한다.
- **괴짜**: `abilities.ts` 에 구현체를 넣고 '폼체인지·변신이 없음' 이유 목록에서 뺐다. 등장 즉시(설치기 피해 전)
  앞의 상대에게 변신하며, 베낀 특성의 등장 효과는 같은 등장에서 다시 발동하지 않는다.
- 검증: `npx electron scripts/shot-main.cjs 검증기록/probe/transform.png 1280 760 검증기록/probe/transform.setup.js 500`
  — 변신 복사 항목·HP/레벨/도구 유지·사슬묶기/트집/앙코르·교체 복귀·기절 복귀·괴짜 자동 발동·실패 조건
  **12검사 전부 통과**. `npm run typecheck`·`npm run build` 통과.

## 최근 작업 (2026-10-18): 대타출동 인형 그래픽·이동 잠금
- 사용자 요청: `자료/move_VFX/0300/Substitute.png`(107×30, 5방향)를 넣고, 대타출동을 쓰면 포켓몬이
  인형 모습이 되어 대타 HP가 깨질 때까지 제자리에서 방향만 바꾸게 한다.
- 자산: `copy-assets.mjs` 가 `public/assets/sprite/substitute.png` 로 복사한다 (move_VFX 의 3자리
  시퀀스 폴더가 아닌 단일 파일이라 VFX 시퀀스 처리에서 빠지므로 따로 복사).
- 그림: `src/assets/substitute.ts` 가 알파 경계로 5프레임(앞·앞측·옆·뒤측·뒤)을 자르고, 8방향으로
  매핑한다 (오른쪽 계열은 좌우 미러). `Renderer.drawSprite()` 가 `subHp > 0` 이면 포켓몬 대신 인형을
  원본 픽셀 밀도(SPRITE_SCALE 3배)로 그리고, 항상 상대 쪽을 바라보게 한다. HUD 이름·HP·초상화는 원래
  포켓몬을 유지하고, 머리 위 표시(대타 HP 등)는 인형 키에 맞춰 낮춘다.
- 이동: `Pokemon.immobile`(뿌리박기 또는 subHp > 0)을 두고 이동·대쉬·공격 중 접근/유턴/순간이동을
  막는다. 넉백도 막고, 제자리에서 상대를 바라본다. 기술은 그대로 쓸 수 있고, 근접기는 인형 자리에서
  손이 닿는 거리에만 닿는다. 강제 교체는 기존 규칙대로 허용한다.
- 복귀: 대타 HP가 0이 되면 즉시 원래 모습·이동으로 돌아온다. 교체하면 대타가 사라지고, 기절하면
  인형도 사라진다.
- 검증: `npx electron scripts/shot-main.cjs 검증기록/probe/substitute.png 1280 760 검증기록/probe/substitute.setup.js 500`
  — 시트 로드·5→8방향·대타 생성·이동/대쉬/넉백 잠금·기술 사용·깨짐 후 이동 복귀·교체/기절 소멸
  **9검사 전부 통과**. `npm run typecheck`·`npm run build` 통과.

## (예전) 다음 대화 시작점 (2026-10-18) — 최신 상태는 맨 위 '지금 상태 한눈에'
- 먼저 `검증기록/README.md` 의 **복구·추가 검증 (2026-10-18)** 을 읽는다.
- 이번 대화에서 끝낸 것: `src/game/game.ts`·`pokemon.ts`·`hit.ts` 의 한글 깨짐/줄 손실 복구,
  `moveParser.ts` 의 `if (special)` 블록 닫힘 위치 수정(역린류 repeat·구르기·각종 기술 플래그가 모든 기술에 적용),
  잠듦 피해·연속 공격 중단·고정 기술·친밀도/레벨·저주 두 종류를 확인하는 `probe/lock-sleep.setup.js` 추가.
- **역린류 되풀이 수정**: 첫 사용에서 PP 1만 깎고, `outrageActive` 동안 `STATS.repeatInterval`(60틱 = 1초) 간격으로
  같은 기술을 강제 시전한다. 되풀이는 PP·공통 쿨타임·기술 쿨타임을 보지 않으며, 마지막 타격이 끝난 뒤에만
  쿨타임과 혼란을 건다. 진행 중에는 `takeHit`·`flinch`·`interruptMove` 가 기술을 끊지 않는다.
  `probe/lock-sleep.setup.js` 가 이 동작 5가지를 포함해 13검사를 확인한다.
- 확인 명령: `npm run typecheck`, `npm run build`,
  `npx electron scripts/shot-main.cjs 검증기록/probe/lock-sleep.png 1280 760 검증기록/probe/lock-sleep.setup.js 500`.
- 복구용 임시 스크립트·`recovered/` 폴더는 지웠다. 원본이 필요하면 이 대화의 복구 기록을 참고한다.
- 남은 후보: 조건부 위력 2배 묶음(눈사태·리벤지 등), 타입/폼 의존 기술(멀티어택·심판의뭉치 등),
  더블 전용 31기술·15특성 표시 정리, 이유 없는 미구현 특성 19개(증기기관·파수견·재앙 3종 등).

## 프로젝트 요약
- 포켓몬 1:1 실시간(틱 기반) 배틀 게임. TypeScript + Vite + Canvas, Electron 으로 포장.
- 게임 로직: `src/game/` — `game.ts`(전체 진행), `pokemon.ts`(개체 행동), `ai.ts`(컴퓨터 조작),
  `data.ts`(설정 읽기·유형 판정), `stats.ts`(모든 수치), `effects.ts`(판정·이펙트), `maps.ts`(맵: 이동 범위·맵 크기)
- 그림: `src/render/renderer.ts` · 배틀 카메라: `src/render/camera.ts` / 개발자 모드 UI: `src/ui/devTools.ts` ·
  맵 설정 UI: `src/ui/mapPanel.ts`
- 게임이 읽는 데이터: `public/assets/data/*.json`, 맵: `public/assets/map/*` (자료 폴더의 원작 데이터·그래픽을
  `scripts/` 로 가공해 굽는다)

## 명령
| 명령 | 하는 일 |
| --- | --- |
| `npm run dev` | 개발 서버. 로그인 화면 오른쪽 아래 `DEV` 메뉴(배틀·홈 UI 편집), 배틀 선택 화면에 '개발자 모드'(F2) |
| `npm run dev:web` | 개발자 모드 없이 웹만 |
| `npm run assets` | 자료를 다시 굽는다. `scripts/move-settings.json`·`scripts/map-settings.json`·`scripts/duration-settings.json` 을 **손으로** 고쳤거나 `자료/맵` 에 맵 그림을 넣었으면 반드시 이것 |
| `npm run fetch-gender` | 포켓몬 성비를 PokeAPI 에서 받아 `scripts/gender-rate.json` 을 채운다 (인터넷 필요) |
| `npm run fetch-levelup` | 레벨업 기술표를 PokeAPI 에서 받아 `scripts/levelup-moves.json` 을 만든다 (인터넷 필요, 그 뒤 `npm run assets`) |
| `npx electron scripts/shot-main.cjs <png> 1280 760 <setup.js> <ms>` | probe 실행·캡처 (로그인을 거치면 앞에 `PBL_SHOW_LOGIN=1`) |
| `npm run typecheck` | 타입 검사 (`tsc --noEmit`) |
| `npm run build` | 타입 검사 + 배포 빌드 |
| `npm start` | Electron 실행 |

개발자 모드에서 바꾼 값은 자동 저장된다: `scripts/move-settings.json` 에 쓰고, 게임이 읽는
`public/assets/data/vfx.json` 의 `settings` 도 같이 갈아 끼운다(`vite.config.ts` 의 `/__dev/move-settings`).
맵 탭도 같은 식이다: `scripts/map-settings.json` 과 `public/assets/map/maps.json` (`/__dev/map-settings`).

## 개발자 모드 '지속시간' 탭 (2026-10 추가)
- F2 또는 선택 화면의 '개발자 모드' 버튼 → **지속시간** 탭에서 날씨·필드·설치기·장막·순풍·트릭룸·도발·앙코르·
  매직룸·하품·멸망의노래·페어리록·록온/마음의눈·구속/속박·랭크·급소확정·잠듦·얼음·혼란·잠자기·1턴(상태이상 피해 간격)의
  지속시간을 정한다. 화면에는 초, 파일에는 틱(1/60초)으로 적는다. 잠듦·얼음·혼란은 최소~최대 범위다.
- 일격기(가위자르기·뿔드릴·땅가르기·절대영도)는 지속 효과가 아니라 고정 30% 판정이라 이 탭에 없고,
  `STATS.ohkoAccuracy`(30)·`STATS.ohkoAccuracyNonIce`(20)로 동작한다. 록온·마음의눈은 다음 기술 한 번을
  확정 명중으로 바꾸며, 조준이 남아 있는 시간만 여기서 정한다 (기본 10초 = `lockOnTicks` 600).
- 바꾼 값은 바로 `STATS` 에 적용된다(다음에 거는 효과부터). 초기화는 항목별 '기본값' 또는 '전부 기본값으로'.
- 각 줄의 **'영구'** 체크를 켜면 그 효과의 시간이 다 되지 않는다. 저장 파일에는 `-1` 로 적고, 게임 안에서는
  `PERMANENT_TICKS`(1년)로 풀어 쓴다. **교체하면 사라지는 효과(랭크 변화·도발·앙코르·록온·하품·멸망의노래 등)는
  영구여도 교체하는 순간 `leaveField()` 가 지운다** — 영구는 "시간이 다 되지 않는다"는 뜻이지 교체를 막는 뜻이 아니다.
- 저장: `scripts/duration-settings.json` (바뀐 항목만) + 게임이 읽는 `public/assets/data/durations.json`
  (`vite.config.ts` 의 `/__dev/duration-settings`). 다음 실행 때 `loadGameData()` 가 읽어 `applyDurations()` 로 적용한다.
  영구는 저장할 때 `serializeDuration()` 이 `-1` 로 바꾸고, 읽을 때 `normalizeDuration()` 이 다시 편다.
- 목록·검증·기본값 스냅샷은 `src/game/durations.ts`, 화면은 `src/ui/durationPanel.ts`, 스타일은 `devTools.css`.
  HUD의 남은 시간 표시는 `renderer.ts` 의 `leftSeconds()` 와 `game.ts` 의 `hazardLabels()` 가 영구를 처리한다.

## 이번 작업 (완료, 2026-10-17) — 지속시간 '영구' · 교체 모션 중 시전 금지 · 시작 거리 2배

### 1) 개발자 모드 '지속시간'에 '영구' 추가
- `src/game/durations.ts`
  - 저장 파일에는 `-1`(`PERMANENT_SAVED`)로 적고, 게임 안에서는 `PERMANENT_TICKS`
    (1년 = 1,892,160,000틱)로 편다. 기존 타이머는 전부 `> 0` 판정과 1틱 감소를 그대로 쓰므로
    날씨·필드·설치기·장막·순풍·트릭룸·도발·앙코르·매직룸·하품·멸망의노래·페어리록·구속·랭크·급소확정·록온·
    잠듦·얼음·혼란·잠자기·1턴 간격 모두 영구로 둘 수 있다.
  - `normalizeDuration()` 이 `-1`·`"permanent"`·`[영구, 영구]`를 받아 양 끝을 영구로 편다.
    `serializeDuration()` 은 메모리 값을 저장용 `-1` 로 되돌린다. `vite.config.ts` 의
    `/__dev/duration-settings` 도 이 함수를 거쳐 저장한다.
- `src/ui/durationPanel.ts` / `devTools.css`
  - 각 줄에 **영구** 체크 상자를 넣었다. 켜면 초 입력이 잠기고, 끄면 켜기 직전의 마지막 초 값으로 돌아간다.
  - 머리말에 "영구여도 교체하면 사라지는 효과는 교체하는 순간 풀린다"는 주석을 넣었다.
- **교체와의 관계**: 영구는 시간이 다 되지 않는다는 뜻뿐이다. `Pokemon.leaveField()` 가 지우는
  랭크 변화·도발·앙코르·록온·하품·멸망의노래·구속 등은 영구로 두어도 교체하면 그대로 사라진다.
  (씨뿌리기·소금절이처럼 교체로 풀리는 것도 같은 원리다.)
- HUD: `renderer.ts` 의 `leftSeconds()` 가 `영구`를 적고, 설치기 이름표는 `Game.hazardLabels()` 가 처리한다.
  날씨·필드·장막·순풍·트릭룸·멸망·하품·도발·앙코르가 `영구`로 보인다.

### 2) 교체 모션 동안 공격 시전 금지
- `Pokemon.swapping`(= `swap !== null`)을 추가하고, `update()` 의 기술 시작 조건에 `!this.swapping` 을 넣었다.
- `pursuitIndex` 도 교체 연출 중에는 -1 을 돌려 따라가때리기를 쓰지 않는다.
- 개전 때 양쪽이 볼에서 나오는 90틱(1.5초) 동안에도 이제 기술을 시작하지 않는다. 교체해 들어온 뒤의
  기존 `switchStun` 150틱 경직은 그대로라, 일반 교체는 연출(90틱)이 끝난 뒤에도 60틱을 더 기다린다.
- 이동·대쉬는 막지 않았다(요청이 "공격 시전"이라 기술 시작만 잠갔다). 필요하면 같은 방식으로
  `!this.swapping` 을 이동·대쉬 조건에도 붙이면 된다.

### 3) 처음 시작할 때 등장 거리 2배
- `src/game/game.ts` 의 `START_GAP` 을 460 → **920** 으로 바꿨다. `Game.reset()` 의 시작 좌표와
  `src/ui/mapPanel.ts` 의 시작 자리 미리보기가 같은 값을 쓰므로 미리보기도 함께 2배가 된다.
- 맵 이동 범위가 좁으면 미리보기의 `half` clamp 와 첫 틱의 `clampToField()` 가 벽 안쪽으로 당긴다.
- 기술시연(demo)은 기존처럼 기술 종류에 맞는 거리로 따로 세운다 (`START_GAP` 을 쓰지 않는다).

### 4) 검증 (2026-10-17 완료)
- `npm run typecheck` → **통과** (`TYPECHECK_EXIT=0`).
- `npm run build` → **통과** (`BUILD_EXIT=0`, Vite 51 modules, 기존 HUD 폰트·그림 경고만 있음).
- `검증기록/probe/permanent-swap-gap.setup.js` → **9개 검사 전부 통과**
  (`normalize.scalar`·`normalize.range`·`serialize.scalar`·`serialize.range`·`panel.permanent`·
  `stats.permanent`·`start.gap`·`swap.release`·`swap.blocks-attack`). 결과는 같은 이름의 `.probe.json`,
  화면은 `.png`.
  - `START_GAP` 실제 시작 좌표: `(186.5, 602)` ↔ `(1106.5, 602)` = **920px**.
  - 교체 연출 중 같은 기술 지시를 주면 `state !== 'attack'`, 연출을 지우면 `state === 'attack'` 이 되는 것까지 확인.
  - 지속시간 파일은 건드리지 않았다(프로브가 STATS 값을 직접 바꿨다가 원래 값으로 되돌림).
- 눈으로 볼 것: ① 지속시간 탭 각 줄의 '영구' 체크 ② 영구로 둔 날씨/설치기 HUD가 `영구`
  ③ 개전 1.5초 동안 기술명·공격 모션이 나오지 않는지 ④ 시작 자리가 화면에서 2배로 벌어졌는지.

### 5) 지속시간 '영구' 설명 문구 (2026-10-17 완료)
- 개발자 모드에서 지속시간을 '영구'로 두면 값이 `PERMANENT_TICKS`(1년)가 되어, 설명에 그대로 적으면
  "525600초"가 됐다. `src/game/durationText.ts` 를 새로 두고 `moveText.ts`·`abilityText.ts`·`items.ts`·`game.ts` 가
  그 함수로 지속시간을 적게 바꿨다.
  - "~동안" 자리 → `배틀이 끝날 때까지`
  - "~마다"·"~뒤"·"~안에" 자리 → `1년` ("배틀이 끝날 때까지마다"처럼 말이 겹치지 않도록)
  - 그 밖의 자리 → `배틀이 끝날 때까지`
- 페어리록 공지(`game.ts`)도 `${duringText(STATS.fairyLockTicks)} 아무도 교체할 수 없다` 로 바꿨다.
- `npm run typecheck` → **통과**. `npm run build` → **통과**.
- `검증기록/probe/permanent-text.setup.js` → **9개 검사 전부 통과**.
  문구 함수 3종, 보통 값(30초)일 때 그대로인지, 기술 666·특성 242·도구 168개를 모두 영구로 두고
  5자리 초와 겹친 말(`…동안`·`…마다`·`…뒤`)이 없는지, 자리별 기대 문구 약 30곳,
  되돌린 뒤 설명이 글자 하나까지 같은지(`restore.identical`)까지 확인했다.
  결과는 `검증기록/probe/permanent-text.probe.json`, 화면은 `permanent-text.png`.
  - 지속시간 파일은 건드리지 않았다(프로브가 STATS 값을 바꿨다가 되돌림, `restore.identical` 로 확인).
- 남은 것: 일격기 확률(30%·절대영도 20%)은 아직 개발자 설정에 없다. 원하면 지속시간 탭 옆에 '확률' 탭을 따로 만든다.

### 6) 미구현 기술 목록과 쉬운 23종 구현 (2026-10-17 완료)
- `scripts/move-gaps.mjs`: 배울 수 있는 기술 780개를 `parseMove()` 로 해석해
  `검증기록/미구현-기술.md`(사람용)·`검증기록/tmp/move-gaps.json`(기계용)을 만든다.
  지금은 **쓸 수 있음 559 / 부가효과 일부 미구현 117 / 쓸 수 없음 104**다.
- 이번에 채운 23종 (선택 화면에서 바로 고를 수 있다):
  - HP 비례 피해: 분노의앞니·자연의분노·카타스트로피(상대 현재 HP 의 1/2), 죽기살기, 목숨걸기, 사이코웨이브
  - 가변 위력: 기사회생·바둥바둥(내 HP), 일렉트릭볼(스피드 비), 자이로볼(느릴수록), 묵사발·쥐어짜기·하드프레스(상대 HP)
  - 카운터: 카운터(물리 2배)·미러코트(특수 2배)·메탈버스트·앙갚음(1.5배)
  - 상태·랭크·HP: 리프레시·브레이브차지·자기암시·뒤집어엎기·아픔나누기·클리어스모그(공격기 부가효과)
- 새로 생긴 `MoveDef` 값: `damageKind`·`powerKind`·`counter`·`cureStatus`·`copyStages`·`invertStages`·`clearStages`·`painSplit`.
  위력 계산은 `data.ts` 의 `movePower(move, user, target)`·`damageKindOf(...)`, 판정은 `game.ts` 의
  `applyDamagingHit()`·`applyEffects()`·`resolveStrike()` 가 맡는다. 설명은 `moveText.ts`, 선택 화면의 위력 표기는
  `selectScreen.ts` 의 `moveNumbers()` 가 'HP 비례'·'가변'·'되돌려줌' 등으로 적는다.
- 카운터 계열은 `Pokemon.lastTaken`(마지막으로 맞은 피해·분류)과 `counterTicks`(`STATS.counterTicks` = 1턴 300틱)로
  판정한다. 맞은 기록이 없거나 분류가 다르면 '실패'를 띄우고, 한 번 돌려주면 그 기록을 지운다
  (카운터로 받은 피해는 다시 돌려주지 않는다).
- 목숨걸기는 쓰는 순간 자신이 쓰러지는 기술이라, 기절하면 쏘아 둔 투사체가 지워지는 규칙(`checkFaints`)에 걸린다.
  그래서 `resolveStrike()` 에서 그 자리에서 판정한 뒤 `selfDamage` 로 자신을 쓰러뜨린다.
- 검증: `npm run typecheck`·`npm run build` 통과, `검증기록/probe/simple-moves.setup.js` **25개 검사 전부 통과**
  (해석·위력·피해·카운터·상태/랭크/HP·설명 문구·1500틱 시뮬레이션. 결과 `simple-moves.probe.json`, 화면 `simple-moves.png`).
- 남은 것: `은혜갚기`·`화풀이`(친밀도 시스템 없음), `프레젠트`(무작위 회복), `참기`·`원한`(별도 상태/PP),
  `가드셰어`·`파워셰어`·`스왑` 계열(능력치 실수치 교환)은 아직 쓸 수 없다.

## 직전 작업 (완료) — 메가 그래픽 최신화 · 몸무게(무게 기술·특성) · 체감 큰 변화기 11종

### 1) 메가 그래픽 최신화 (`npm run assets` 로 public 반영)
- 요청한 메가진화 21종을 모두 `public/assets/data/mega.json` 에서 확인했다:
  캥카·대여르(Falinks)·마폭시·픽시·메가니움·번치코·쁘사이저·아쿠스타(Starmie)·칼라마네로·
  헤라크로스·눈설왕·대짱이·보스로라·야도란·이상해꽃·장크로다일·전룡·찌르호크·피죤투·히드런·뮤츠X.
- 새로 넣은 메가 폴더(`자료/sprite/<번호>/mega`)도 `copy-assets.mjs` 가 그대로 집어 간다.
  캥카(`0115/mega/Walk-Anim.png`)는 mega 폴더 한 장짜리 그림으로 모션을 채웠고,
  장크로다일은 **입을 닫은 폼** 그림(`0160/mega/Walk-Anim.png`)을 쓴다.
- `npm run assets` 결과: 메가스톤 89개 = 폼 89개(모두 출전 가능), 그중 이로치 87개. 요청한 21종 모두
  `mega.json` 에 있고 스프라이트 폴더(`AnimData.xml`·`Walk-Anim.png`)도 존재한다.
- (참고) 스톤 ID가 이름과 다른 것이 있다: 아쿠스타 `starminite`, 찌르호크 `staraptite`.

### 2) 몸무게 자료와 무게 기반 기술·특성
- `자료/data/pokemon_weights.json`(PokeAPI, 1351종)을 `npm run assets` 가
  `public/assets/data/pokemon_weights.json` 으로 굽는다. 키는 `data/pokemon.json` 의 `dataId` 꼴
  (`kangaskhanmega`, `slowbrogalar`, `darmanitangalar`). 로스터+메가 1172개 항목 **전부** 값이 있다.
- `src/game/data.ts` 의 `DATA.weights` 로 읽고, `Pokemon.weightKg` 가
  `자료 값 × 바디퍼지 배율 × 헤비메탈/라이트메탈` 로 계산한다. 모르는 포켓몬은 50kg 로 본다.
- 무게로 위력이 정해지는 기술 4종을 구현했다 (`src/game/hit.ts` 의 `weightPowerOf`):
  - 풀묶기·안다리걸기: 상대 10/25/50/100/200kg 경계에서 20/40/60/80/100/120.
  - 헤비봄버·히트스탬프: 내 몸무게 ÷ 상대 몸무게가 2/3/4/5 경계에서 40/60/80/100/120.
- 헤비메탈(2배)·라이트메탈(0.5배)을 `abilities.ts` 에 넣고 '해당 요소 없음' 목록에서 뺐다.
  바디퍼지(오토마이즈)는 +2 스피드에 더해 몸무게를 절반으로 줄인다 (여러 번 쓰면 계속 줄어든다).

### 3) 체감 큰 변화기 11종 구현
| 기술 | 이 게임에서의 동작 |
| --- | --- |
| 잠자기 | HP 를 가득 채우고 `STATS.restTicks`(10초) 동안 잔다. HP 가 가득이고 상태이상도 없으면 실패. 상태이상·신비의부적을 무시하고 스스로 잔다 |
| 잠꼬대 | 잠들어 있을 때만 사용 가능. PP 가 남은 다른 기술 하나를 골라 **그 효과를 바로** 낸다 (고른 기술의 PP 는 쓰지 않는다) |
| 대타출동 | 최대 HP 1/4 을 깎아 같은 양의 대타를 세운다. 공격 피해를 대신 받고, 상대가 거는 랭크·상태이상·도발·앙코르·씨뿌리기·하품·강제 교체를 막는다 (소리 계열은 통과) |
| 도발 | 상대가 `STATS.tauntTicks`(15초) 동안 변화기를 쓰지 못한다 |
| 앙코르 | 상대가 마지막에 쓴 기술만 `STATS.encoreTicks`(15초) 동안 되풀이한다. 그 기술의 PP 가 떨어지면 풀린다 |
| 순풍 | 이 쪽 스피드가 2배 (`stat('spe')`), 이동 속도와 기술 발동이 같이 빨라진다. `STATS.tailwindTicks`(15초) |
| 트릭룸 | 상대와의 빠르기를 뒤집어 **느린 쪽이 먼저** 기술을 낸다 (`attackTimingOf(..., reverse, foeSpe)`). `STATS.trickRoomTicks`(15초), 이미 켜져 있으면 실패 |
| 리플렉터 / 빛의장막 | 이 쪽이 받는 물리/특수 피해가 절반 (`hit.ts` 의 `screenReduction`). `STATS.screenTicks`(15초) |
| 신비의부적 | 이 쪽 포켓몬이 상대에게서 상태이상을 받지 않는다 (`canGetAilment`, 잠자기는 예외). `STATS.screenTicks` |
| 흑안개 | 양쪽의 랭크 변화를 전부 0 으로 되돌린다 |
- 상태는 `src/game/field.ts` 의 `FIELD`(쪽별 장막·순풍 + 트릭룸)에 모았고, `Game.reset` 이 비운다.
  `Game.stepTeam` → `stepField` 가 시간을 세고, 끝나면 화면 위 공지로 알린다.
- AI: `ai.ts` 의 `scoreMove` 가 HP·랭크·지속 시간·상대 변화기 수를 보고 새 기술을 고른다.
  `usableNow` 가 도발·앙코르·잠꼬대 조건을 거르고, 앙코르 중에는 그 기술만 후보가 된다.
- 화면: 포켓몬 위 상태 줄에 `대타·도발·앙코르`와 이 쪽의 장막·순풍·트릭룸 남은 초를 표시한다
  (`renderer.ts` 의 `drawStatusRow`).
- 개발용 확인 훅: `window.__pbl` 에 `field`(FIELD)와 `hitInfo` 를 추가했다.

### 4) 검증
- `npm run typecheck` 통과, `npm run build` 통과.
- `검증기록/probe/new-moves.setup.js` 로 한 판에서 직접 확인: **19개 검사 전부 통과**
  (몸무게·헤비메탈/라이트메탈·바디퍼지·풀묶기/안다리걸기·헤비봄버/히트스탬프·잠자기·대타출동·도발·앙코르·
  장막 피해 1/2·신비의부적·순풍 2배·트릭룸 순서 역전·흑안개·잠꼬대·1500틱 무예외).
  결과: `검증기록/probe/new-moves.probe.json`, 화면: `new-moves.png`.
- AI 가 실제 배틀 1500틱 안에서 잠자기·대타출동·트릭룸·흑안개·리플렉터·빛의장막·신비의부적·순풍을
  모두 골라 쓴 것을 `seenMoves` 로 확인했다.
- `node scripts/move-report.mjs`: Status 선택 가능 154개(일부 미구현 4) / Physical 292(66) / Special 202(48).
  이번 11종과 무게 4종·바디퍼지는 `partial` 표시가 사라졌다.

### 5) 남은 일 (기술 커버리지 2순위)
- 조건부 위력 2배 기술 약 20종을 `hit.ts` 에서 한 번에 처리하는 것이 다음으로 효율이 좋다
  (`--unparsed` 의 `if ...` 문구 묶음). 그다음이 13개 이유 없는 미구현 특성, 더블배틀 전용 15특성·31기술의
  의도적 미구현 표시 순서다.

## 직전 작업 (완료) — 플라엣테(영원의 꽃) 폼 분리 · 메가진화는 영원의 꽃만

플라엣테를 폼 두 가지로 나눴다. 보통 플라엣테(`0670`)와 **영원의 꽃 플라엣테(`0670-0005`)** 는 같은 도감
번호지만 종족값이 달라서 선택 화면에서 각각 골라야 하고, 플라엣테나이트는 **영원의 꽃만** 메가진화한다
(원작과 같다). 영원의 꽃은 플라베베에서 진화해 오는 모습이 아니라 단일 포켓몬이라 목록에서도 진화 관계
없이 한 줄로 둔다.

- `자료/포켓몬 목록.txt` — 플라엣테 줄 바로 뒤에 한 줄을 넣었다:
  `0670 - 플라엣테(영원의 꽃) - Floette-eternal - 페어리 - 1 (단일 포켓몬, 진화하지 않음)`
  (영문 이름의 대소문자는 `baseStats`·`toId` 가 무시한다. `자료/포켓몬_종족값.txt` 는 `Floette-eternal`,
  `자료/data/pokemon.json` 은 `Floette-Eternal` 로 표기가 갈리는데, 목록은 종족값 파일 쪽을 따랐다.)
- `scripts/copy-assets.mjs`
  - `FORM_SUFFIXES` 에 `['-eternal', 'Eternal']` — tracker 의 폼 폴더 `0670/0005`(name `Eternal`)를 쓴다.
    `FORM_NAMES` 에도 들어가므로, 보통 플라엣테의 번호 폴더 그림이 모자라도 이 폼 그림으로 대신하지 않는다.
  - `MEGA_BASE_FORMS = { floettite: 'Floette-Eternal' }` — 메가진화한 모습 이름(`Floette-Mega`)만으로는
    메가진화 전이 보통 플라엣테로 풀린다. 이 스톤만 폼 이름을 직접 적어 `mega.json` 의 `fromKey` 가
    `0670-0005` 가 되게 했다. 이제 보통 플라엣테가 스톤을 지녀도 그 개체의 `mega` 가 null 이라
    메가진화 아이콘·연출이 아예 뜨지 않는다(선택 화면 도구 줄에는 '이 포켓몬은 메가진화할 수 없음').
- 굽기 결과 (`npm run assets` — 목록 1083줄 / 출전 가능 1083 / 출전 불가 0)
  - `0670-0005` 플라엣테(영원의 꽃): 종족값 74/65/67/125/128/92, 그림 `0670/0005`, 초상화·이로치
    (`sprite-shiny/0670/0005/0001`)까지 있고 성비는 암컷(8).
  - `mega.json` floettite: `fromKey` `0670-0005` → form `0670-0006` 메가플라엣테
    (종족값 74/85/87/155/148/102, 특성 `fairyaura`). `items.json` 의 `floettite.mega` 는 `0670-0006`.
- 검사 (헤드리스 일렉트론 `scripts/shot-main.cjs`, 임시 스크립트는 지웠다)
  - 선택 화면: 1083칸이고 영원의 꽃이 보통 플라엣테 **바로 뒤**에 있다. 도구 탭의 스톤 줄은 이름이
    **플라엣테나이트**, 설명 첫머리가 `플라엣테(영원의 꽃)만 쓸 수 있다.`, 아래 줄이 `메가진화 →
    메가플라엣테` 다. 영원의 꽃을 고르면 '이 포켓몬은 메가진화할 수 없음' 이 **숨고**, 보통 플라엣테를
    고르면 **뜬다** (`검증기록/스크린샷/floette-eternal-select.png` = 보통 플라엣테,
    `floette-eternal-select-eternal.png` = 영원의 꽃, `검증기록/probe/floette-eternal-select*.probe.json`).
  - 배틀: 영원의 꽃 + 플라엣테나이트는 `megaState 'ready'` → `requestMega true` → 연출 1.68초에 이름·
    종족값·특성이 메가플라엣테로 바뀐다(연출은 2.88초에 끝난다). 보통 플라엣테 + 플라엣테나이트는
    `mega` 가 null 이라 `megaState 'none'`·`requestMega false`
    (`검증기록/스크린샷/floette-eternal-mega.png`).
  - `npm run typecheck` 통과.
- 도구 이름·설명도 고쳤다
  - `자료/data/items.json` 의 `floettite.ko` 가 `플라베베나이트` 였던 것을 **`플라엣테나이트`** 로,
    `koDesc` 도 `플라엣테(영원의 꽃)에게 지니게 하면 배틀 중 메가플라엣테로 메가진화할 수 있다.
    보통 플라엣테는 메가진화할 수 없다.` 로 고쳤다. 이 파일은 이 저장소에서 만드는 원본이라
    `npm run assets` 를 다시 돌리면 `public/assets/data/items.json` 에 그대로 들어간다.
  - 선택 화면의 메가스톤 설명은 데이터의 `koDesc` 가 아니라 `src/game/items.ts` 의 `megaStoneText` 가
    만든다(이 게임의 실제 수치·흐름으로 적으려고). 그래서 `MEGA_STONE_ONLY_FORMS =
    { floettite: '플라엣테(영원의 꽃)' }` 를 두고, 이 스톤만 설명 앞에 `플라엣테(영원의 꽃)만 쓸 수
    있다.` 를 붙이게 했다. 다른 메가스톤 설명은 그대로다.

## 직전 작업 (완료) — 양쪽이 함께 메가진화 · 기술명은 발동 순간에 (글자 + 팝업)

두 가지를 바꿨다. ① **양쪽이 서로 기다리지 않고 각자 메가진화한다** (전에는 `megaFx` 가 한 칸이라
한쪽이 연출 중이면 `canMega` 가 막혀 다른 쪽은 누를 수 없었다). ② **기술명은 시전 준비(기를 모으는
동안)가 아니라 기술이 발동하는 순간** 포켓몬 머리 위에 뜬다 — 타입색 링이 터지고 글자가 튕겨 나와
위로 떠오르며 잔상처럼 사라진다(킷의 `moveCast`). 시전 대기 중에는 그 기술의 이름이 **어디에도 없다**
(직전에 쓴 기술의 팝업이 950ms 동안 떠오르며 사라지는 중일 수는 있다).

- `src/game/game.ts`
  - `megaFx` 가 **쪽마다 한 칸**이 됐다: `[MegaFxState | null, MegaFxState | null]`.
    `stepMegaFx()` 가 `SIDES` 를 돌며 각 쪽의 `tick`·`committed`·해제를 **따로** 처리하므로, 늦게 누른
    쪽이 먼저 누른 쪽 연출에 끼어들지 않고 두 연출이 겹쳐 흐른다(그리는 쪽은 `renderer.drawMegaFx`).
  - 얼림은 `megaFx[0] || megaFx[1]`. 한쪽 연출이 끝나도 다른 쪽이 도는 동안 배틀 시계·판정은 계속 멈춰 있다
    (교체는 `canSwitch` 가 두 칸을 모두 보고 막는다).
  - `canMega(side)` 는 이제 **그 쪽이 아직 안 썼는지(`!megaUsed[side]`)만** 본다 — 상대 연출과 무관하므로
    같은 순간에 둘 다 누를 수 있다. 쪽마다 한 번인 것은 그대로다(연출 중에 다시 누르면 `false`).
  - 기술명은 `case 'start'`(시전 준비)가 아니라 **`case 'act'`(발동)** 에서 `moveNameFx()` 로 낸다.
    따라가때리기(교체를 노려 동작 없이 곧바로 발동)도 그 자리에서 같은 함수를 부른다.
  - `moveNameFx()` 는 `fx.moveCast(at(who), { name, type })`. 연출이 없는 **기술시연 창**(`fx === null`)에서는
    예전처럼 캔버스 글자(`float`)로 기술명을 대신 띄운다.
  - 지운 것: `labelMoves()`·`showMoveLabel()`·`hideMoveLabel()`·`FX_SIDE` 와 `tickVisuals()` 의 이름표 내리기.
- `src/game/pokemon.ts` — `shownMove`·`shownMoveTicks`·`MOVE_TAG_LINGER` 를 지웠다(몸 위에 붙어 있던 이름표).
- `src/render/renderer.ts` — `drawMoveTag()` 와 그 호출을 지웠고, `hiddenByMega` 가 **`Set<Pokemon>`** 이 됐다
  (두 연출이 동시에 돌 수 있으므로). `drawMegaFx()` 안에서 `drawOneMegaFx()` 가 양쪽을 각각 그린다.
- `src/ui/battleFx.ts` — 킷의 HUD 이름표(`moveStart`/`moveEnd`)는 **이 게임이 쓰지 않는다**는 주석만 남겼다
  (지우지 않은 것은 킷과 대조할 때 쓰기 위해서다). 기술명은 2) `moveCast` 하나로 통일됐다.
- 검사 (헤드리스 일렉트론 `scripts/shot-main.cjs`, 임시 스크립트는 지웠고 그림·진단값은 `검증기록/스크린샷` 에 남겼다)
  - `mega-both.png` — 둘 다 `requestMega -> true`, `megaFx` 두 칸 모두 서고 구체 두 개가 나란히 그려지며
    두 몸이 함께 감춰진다. 다시 누르면 둘 다 `false`.
  - `mega-both-done.png` — 7초 뒤 `megaed = [true, true]`, 연출 두 칸 모두 비었다(둘 다 끝까지 간다).
  - `mega-one-side.png` — 한 쪽만 누르면 감추는 대상이 `[0]` 하나뿐이고 상대 몸은 그대로 보인다.
  - `move-pop.png` — 발동 순간 `.fx-text` 에 기술명, `.fx-ring` 에 타입색 링(오물폭탄 = 보라).
  - `move-pop-charge.probe.json` — 솔라빔: **시전 대기 58틱 동안에는 그 기술의 이름이 없고**, `act`(charging=false)에만
    팝업이 뜬다(`.fx-text` 는 기술명 말고 상태이상·랭크 변화 같은 글자도 쓰는 레이어라, 대기 중에 잡힌 1개는
    직전 글자의 잔상이다 — 그 내용은 `테라버스트` 였다).
  - `charge-nolabel.png` — 기를 모으는 중(차지 27틱) 화면: 포켓몬 위에 기술명이 없다.
  - `demo-castname.png` — 기술시연 창도 발동 순간 캔버스 글자로 기술명이 뜬다.
  - `npm run typecheck` 통과.
- 조정 손잡이: 팝업 크기·수명·등장 곡선은 `battleFx.ts` 의 `_moveCast`(`size: 40`·`life: 950`·`enter: 'cast'`),
  색은 같은 파일의 `TYPE_COLORS`, 연출 길이는 `game/megaFx.ts` 의 `TOTAL_MS`·`SWAP_MS`.

## 직전 작업 (완료) — 메가진화 연출 (집광 → 흰 구체 → 무지개 마크 → 금빛 섬광 → 공개)
`자료/ui/mega_evolution` 의 합본 시트 한 장을 메가진화에 붙였다. 아이콘을 누르면 **그 순간 지금 쓰던 기술이
취소되고**(아직 발동 전이면 PP·쿨타임은 그대로다 — 스스로 그만둔 것이라 그 기술을 잠그지도 않는다),
곧바로 2.88초 연출이 시작된다. 연출이 흐르는 동안에는 **양쪽 다 제자리에서 기다린다** — 판정·기술
쿨타임·상태이상·날씨·배틀 시계가 전부 멈추고(phase 'replace' 와 같은 얼림이다), 보여 주기만 하는 것
(떠오르는 글자·빔·시전 대기 이펙트)만 계속 흐른다. 1680ms 에 숨겨진 채로 모습·타입·종족값·특성이 갈아
끼워지고, 1840ms 에 메가진화한 모습으로 나온다(`메가진화!` 글자도 그때 뜬다).
- 새 파일 두 개 (자료 폴더가 `mega_evolution_fx` 에서 `mega_evolution` 으로 바뀌며 레이어 4장 → 합본
  시트 1장으로 다시 맞췄다. 2026-10-17)
  - `src/game/megaFx.ts` — 자료의 `animation.json`·`mega-evolution.mjs`(화면 좌표 샘플러)를 이 게임의
    **틱·월드 좌표**로 옮긴 순수 계산(`swapFx.ts` 와 같은 자리). 시간표는 원본 그대로다:
    0~560 빛이 위로 감김 / 560~800 흰 구체 / 800~1040 무지개 마크 팝업 / 1040~1440 유지 /
    1440~1680 마크 소멸 / 1680 금빛 섬광 / 1840 메가 공개 / 2720 효과 소멸 /
    **800~1840 몸 감춤** / **1680 모습 교체(101틱)** / 2880 끝(173틱). `megaFrame`(그릴 시트 칸),
    `megaPokemonVisible`(몸이 보이는지), `megaBoxOf`(모습 하나가 차지하는 사각형), `megaPlacement`
    (이펙트 중심·크기)가 있다.
    크기는 가이드의 식 그대로다 — 진화 전/후가 **실제로 그려지는 부분**(투명 여백을 뺀 alpha > 16)을 같은
    자리에 놓고 합친 사각형의 대각선으로 `max(0.5, 1.15·hypot(W,H)/56)`, 한 변은 시트 칸 160×그 배율
    (눈설왕 426px — 칸 크기 160 으로 바꾸기 전 678px 은 몸보다 훨씬 컸다). **자리와 크기는 누를 때 정해
    끝까지 고정**하므로 1680ms 에 모습이 바뀌어도 이펙트가 튀며 커지지 않는다.
  - `src/assets/megaFx.ts` — 합본 시트 한 장(`ui/mega-evolution-sheet.png`)을 `ring.ts` 처럼 지연 로드하고,
    160×160 칸 6열×6행(36칸) 규격을 적어 둔다. 마지막 두 칸이 투명이라 저절로 사라진다(반복 재생 없음).
    자료가 "포켓몬 위에 출력하고 추가 마크나 이전 레이어를 겹치지 마세요"라고 한 대로 **한 장만** 그린다.
    배틀 화면 아이콘(`자료/ui/mega evolution.webp` → `ui/mega-evolution.webp`)과 다른 그림이라 `-sheet`
    를 붙여 이름을 갈랐다.
  - `src/assets/spriteSet.ts` — `visibleBoxOf()` 추가: 모션의 첫 칸에서 alpha > 16 인 사각형을 한 번 재서
    담아 둔다(`measureShadow` 와 같은 방법). 메가진화 연출 크기의 근거이며, 투명 여백이 넉넉한 이 팩
    (눈설왕 Idle 40×56 칸에 실제 그림 29×28)에서는 이 값이 없으면 연출이 1.6배 커진다.
- 이어 붙인 곳
  - `src/game/game.ts` — `megaFx: { side, tick, committed, x, y, size } | null` 한 칸 (위 절에서 **쪽마다 한 칸**으로 바뀌었다). `requestMega()` 가
    기술을 취소(`who.cancelMove()`)하고 **누른 순간 `megaUsed` 를 세운 뒤**(연출 중에 다시 누를 수 없다)
    연출을 건다. `step()` 맨 앞에서 연출이 흐르면 `stepMegaFx()` 만 돌리고 나머지를 전부 건너뛰므로
    시계(`tick`)도 그동안 멈춘다. 101틱(1680ms)에 `commitMega()` 가 `megaEvolve()` 를 부르고 새 모습의
    특성(가뭄·위협·트레이스 등)을 발동시키며, 173틱(2880ms)에 연출만 지운다(모습은 그대로 남는다).
    연출 중에는 교체를 못 한다(`canSwitch`). 메가진화는 위 절에서 **그 쪽이 아직 안 썼는지만** 보도록
    바뀌어(`megaUsed`), 상대가 연출 중이어도 누를 수 있다.
  - `src/game/pokemon.ts` — `cancelMove()`(쓰던 기술 취소: 발동 전이면 PP·쿨타임은 그대로고 그 기술을
    잠그지도 않는다. 이미 발동한 뒤면 남은 후딜만 접는다)와 `standStill()`(연출 동안의 한 틱: `update`
    를 부르지 않으므로 제자리에서 기다리고, 서 있는 모습만 계속 흘려보내 멈춘 그림처럼 보이지 않게 한다.
    기술·맞음·대쉬 도중이거나 잠들어 있으면 그 자세 그대로 멈춘다 — 상대가 기술을 쓰는 중이면 그 자세로
    서서 기다렸다가 연출이 끝나면 이어서 쓴다).
  - `src/render/renderer.ts` — 겹칠 레이어가 하나뿐이라 **묶음 그리기(뒤 층)와 포켓몬 다음 자리 한 곳**에서
    `drawMegaFx()` 한 번만 그린다(자료가 합쳐 둔 시트라 따로 겹치지 않는다 — Mark 를 더 키우거나 적 측을
    좌우 반전하지도 않는다). 자리·크기는 시작할 때 정한 정사각형 그대로이고, 픽셀 그림이라 정수로
    맞춘다. 몸이 감춰진 800~1840ms 에는 **몸과 그림자를 함께** 감춘다(`hiddenByMega`(두 쪽을 담는 `Set<Pokemon>`)를 `draw` 가
    채운다).
  - `scripts/copy-assets.mjs` · `src/main.ts`(미리 로드) — 시트를 `public/assets/ui` 로 옮기고 시작할 때
    받아 둔다(`preloadMegaFx`). 예전 레이어 4장(`mega-back`·`mega-cocoon`·`mega-mark`·`mega-burst`)은
    지웠다.
- 검사(개발 서버 + 헤드리스 크롬 `scripts/cdp.mjs`, 임시 스크립트·그림은 지웠다): 기술을 쓰는 중(발동 전)에
  누르니 ① `requestMega -> true` 와 **같은 틱에 `Shoot → Idle`**(기술 취소) ② PP `15,20,15,20` 과
  쿨타임 `0,0,0,0` 이 그대로(취소는 PP·쿨타임을 물지 않는다) ③ 연출 2.88초 동안 `game.tick` 이 **멈추고**
  ④ 101틱에 `0460 → 0460-0001`(정확히 한 번) ⑤ 173틱에 연출이 사라지고 `game.tick` 이 다시 오르며
  ⑥ `megaState(0) = used`. 그림으로 320ms(빛이 올라옴) · 640ms(흰 구체) · 1000ms(무지개 마크) ·
  1700ms(금빛 섬광 + `메가진화!`) · 1850ms(공개) · 2500ms(메가눈설왕 + 남은 바닥 빛)를 확인했다.
  `npm run typecheck`·`npm run build` 통과.
- 조정 손잡이: 연출 길이·시점은 `src/game/megaFx.ts` 의 `TOTAL_MS`·`SWAP_MS`·`HIDE_MS`·`REVEAL_MS`,
  크기는 같은 파일의 `CORE_DIAMETER`(56)·`SAFETY_FACTOR`(1.15)·`MIN_SCALE`(0.5), 시트 칸 규격과 파일
  이름은 `assets/megaFx.ts` 의 `MEGA_SHEET`·`SHEET`, "실제로 그려지는 부분"의 문턱은 `spriteSet.ts` 의
  `VISIBLE_ALPHA`(16) 다. 교체 방출(볼에서 나오기)과 겹쳐 눌러도 막지 않는다 — 겹치는 구간이 볼 섬광뿐이다.
- 남은 한계: 합본 시트의 **바닥 빛**은 몸 중심을 기준으로 움직여서 발보다 조금 아래(눈설왕 약 60px)에
  깔린다. 자료에도 "합본의 바닥 빛은 몸 중심 기준으로 움직이므로 체형별 정확한 발 부착이 필요한 별도
  지면 효과는 추가 분리가 필요합니다"라고 적혀 있다.

## 직전 작업 (완료) — 포켓몬 교체 연출 (볼에서 나오기·볼로 들어가기)
`자료/ui/pokemon_release_recall_fx` 의 방출·회수 효과를 **교체 순간**에 붙였다. 나가는 포켓몬은 화면 밖에서
온 붉은 레이저에 감겨 오므라들며 볼로 빨려 들어가고, **그것이 다 끝난 뒤에야** 화면 밖에서 날아온 볼이 발밑에서
열리며 흰/청록 섬광과 함께 작은 크기에서 원래 크기로 커진다(둘이 겹쳐 흐르지 않는다). 기다리는 동안 들어오는
포켓몬은 필드에 없는 셈으로 그린다(몸·링·그림자·볼 모두 없다). 트레이너는 만들지 않았고, 볼·레이저는 늘
**화면 가장자리(지금 카메라가 비추는 창) 밖**에서 나온다.
- 새 파일 두 개
  - `src/game/swapFx.ts` — 자료의 `ball-effects.mjs`(화면 좌표 샘플러)를 이 게임의 **틱·월드 좌표**로 옮긴
    순수 계산(`sampleSwap`). 시간표는 원본 그대로다: 방출 = 볼 비행 300ms + 시트 1200ms(총 90틱),
    회수 = 1200ms(72틱). 기다리는 동안 그릴 값(`waitingSample`)도 여기 있다. 그리기 코드는 없다.
  - `src/assets/releaseFx.ts` — 시트 5장(`release-back`·`release-front`·`recall-aura`·`recall-beam`·`ball-closed`)을
    `ring.ts` 처럼 지연 로드하고, 96×96 칸 8열×3행 규격과 기준점(방출 = 발밑 48,72 / 회수 = 몸통 48,48)을 적어 둔다.
    `Release-Combined.png` 는 앞/뒤 시트와 겹쳐 쓰지 말라는 자료라 옮기지 않았다.
- 이어 붙인 곳
  - `src/game/game.ts` — `place()` 에서 나가는 쪽(살아 있을 때만)에 `recall`, 들어오는 쪽에 `release` 를 건다.
    들어오는 쪽은 나가는 쪽의 회수 길이(72틱)만큼 `wait` 로 기다렸다가 시작한다 → 볼로 들어가는 것이 끝나야
    볼이 날아온다. 쓰러져 나가는 쪽은 기절 모션 그대로다(볼로 들어가지 않고, 그때는 기다리지도 않는다).
    **개전(`reset()`)** 에도 양쪽 다 방출을 걸어 배틀이 볼에서 나오는 장면으로 시작한다. 시간은 `tickVisuals()`
    가 세고(먼저 `wait` 를, 그다음 `tick` 을), 다 흐르면 `p.swap = null`. 기술시연(`demo`)에는 걸지 않는다
    (시연은 몇 초마다 처음부터 다시 시작하므로 볼 장면이 계속 되풀이된다).
  - `src/game/pokemon.ts` — `swap: { kind, tick, wait } | null` 한 칸. `leaveField()`·`faint()` 에서 지운다.
  - `src/render/renderer.ts` — 겹침 순서는 자료대로 **방출 뒤 링 → 회수 레이저 → 그림자·몸 → 회수 중인 몸 →
    방출 앞 시트·회수 오라 → 볼**. 몸은 연출이 정한 배율·투명도로 그리고, 색은 그림 모양 그대로 덮어쓴다
    (칸 단위로 만들어 두는 작은 캔버스 캐시). 회수 중인 포켓몬은 `fighters` 에 없어서 발밑 링·그림자·몸을
    따로 그린다(그림자도 몸과 함께 오므라들며 650ms 에 사라진다). 연출 그림의 배율은 그 포켓몬의 키 ÷ 96
    (0.75~2.5) 이라 큰 포켓몬은 볼·섬광도 크게 나온다. `wait` 가 남아 있는 동안은 `waitingSample` 로 그려서
    아무것도 나오지 않게 한다.
  - `scripts/copy-assets.mjs` · `src/main.ts`(미리 로드) — 그림 5장을 `public/assets/ui` 로 옮기고 시작할 때 받아 둔다.
- 게임 판정은 건드리지 않았다(나온 쪽은 기존 `switchStun` 150틱 동안 못 움직인다). 연출은 **보여 주기만** 한다.
- 검사(개발 서버 + 헤드리스 크롬 `scripts/cdp.mjs`, 임시 스크립트·그림은 지웠다): ① 개전 방출이 90틱에서 사라짐
  ② 교체 틱 표를 그대로 찍어 보니 t103 회수 시작(들어오는 쪽 `release` tick 0 · wait 72) → 회수가 흐르는 동안
  들어오는 쪽은 계속 tick 0 인 채 wait 만 줄고(72→7) → **회수가 사라진 t178 에 방출 시작**(release 3) → t270
  둘 다 `null`. ③ 멈춰 놓고 본 그림에서 회수 200ms(붉게 물든 몸 + 화면 밖 레이저 + 오라, 들어온 몸은 그 자리에
  없음) · 800ms(몸이 사라지고 빛이 화면 밖으로 빨려 가는 중) · 회수 끝(빈 자리) → 곧바로 볼이 화면 밖에서
  날아와 발밑에 닿고(400ms) 터지며(766ms) 원래 크기로 자란다(1167ms). `npm run typecheck` 통과.

## 직전 작업 (완료) — 선택 화면의 배틀장 고르기를 '한 칸 + 창'으로
선택 화면 맨 아래에 있던 배틀장 칩 줄(맵 24개가 한 줄로 늘어선 것)을 없애고 **게임 시작 바로 밑에 한 칸**만 두었다.
누르면 **'배틀장 고르기' 창**이 열려 목록에서 고른다(고르면 곧바로 닫히고, 다음 배틀부터 그 배틀장에서 싸운다).
- 자리: `src/ui/selectScreen.ts` — 한 칸은 `.map-card`('배틀장' + 지금 맵 그림 + 이름 + ▾), 창은 `.map-modal`
  (제목·닫기·맵 격자·안내 줄). css 는 `index.html`(`.map-card*` · `.map-modal*` · `.map-option*`). 칩(`.map-picker`·
  `.map-chip*`)은 지웠다.
- **포켓몬 고르는 칸과 간섭 없게**: 한 칸은 **가운데 세로줄**(`.select-center`, 포켓몬 목록은 양옆 판)에만 넣고,
  목록은 창으로 덮었다(기술시연 창과 같은 꼴 — `role="dialog"`, 창 밖 누르기·Esc 로 닫힘). 창은 `.select` 안에 붙여
  배틀을 시작하면(`hide()`) 함께 닫힌다.
- `refreshMaps()` 가 이제 한 칸(그림·이름·툴팁)과 창의 목록을 다시 적는다(개발자 모드 '맵' 탭의 이름 변경도 여기로 온다).
  `openMapModal()`·`closeMapModal()` 이 새로 생겼다.
- 창의 목록은 `.map-modal-list` 에서 **스크롤된다**(`max-height: 62vh` + `overflow-y: auto` + 얇은 금색 스크롤바).
  맵이 24개라 작은 창에서는 한 화면에 다 안 들어온다 — 62vh 로 못박아 두어 창 높이와 무관하게 스크롤이 살아 있다.
- 검사(개발 서버 + 헤드리스 크롬 `scripts/cdp.mjs`, 임시 스크립트는 지웠다): 한 칸이 게임 시작 버튼 18px 밑에
  150×148 로 놓이고 왼쪽 판 오른끝(745)·오른쪽 판 왼끝(919)과 **겹치지 않았다**. 창에 맵 24칸(그림 모두 로드,
  `naturalWidth > 0`)·지금 맵에 금색 표시, '야간 투기장'을 고르니 한 칸 이름·그림(`/assets/map/night.png`)·`pbl.map`·
  localStorage 가 바로 바뀌고 창이 닫혔다(확인 뒤 기본 투기장으로 되돌렸다). Esc·창 밖 누르기로도 닫혔다.
  좁은 화면(684×805)에서도 가운데 줄이 옆으로 눕고 겹침이 없었다. `npm run typecheck` 통과.

## 직전 작업 (완료) — 맵 파일 이름을 한글로 · 게임에 보이는 이름 정하기
`자료/맵` 의 그림 이름에 **한글(과 띄어쓰기)을 쓸 수 있게** 했다. **그림 파일 이름이 곧 게임에 보이는 이름**이라
`자료/맵/야간 투기장.png` 로 넣으면 선택 화면·개발자 목록에도 '야간 투기장'으로 뜬다.
- 고친 곳
  - `scripts/copy-assets.mjs` — 옛 규칙(`^[a-z0-9][a-z0-9_-]*$`)이 한글 이름 그림을 **전부 건너뛰고 있었다**
    (`자료/맵` 에 있던 한글 이름 18장이 게임에 안 나오던 까닭 — `맵 2개: default · night` 로만 굽혔다).
    이제 `isMapKey()` 로 '경로에 못 쓰는 글자'만 막고, 이름을 NFC 로 맞춘 뒤(맥에서 만든 폴더 대비) 영문은 소문자로 낮춘다.
  - `vite.config.ts` — 개발자 모드 저장(`/__dev/map-settings`)도 같은 규칙으로 거른다.
  - `src/game/maps.ts` — `mapImagePath()` 가 그림 이름을 `encodeURIComponent` 로 인코딩한다(한글·띄어쓰기 이름의
    그림도 `<img>`·`loadImage` 로 그대로 열린다). **그림 주소를 직접 만들지 말고 이 함수를 거칠 것.**
  - `scripts/map-settings.json` 의 `ko` 가 표시 이름이고, 없으면 그림 파일 이름이 그대로 쓰인다(`copy-assets.mjs`).
- 개발자 모드 '맵' 탭에 **'맵 이름' 입력칸**을 넣었다 — 그림 파일 이름과 다른 이름으로 바꿀 수 있다
  (예: `dragon_nest` → '드래곤 둥지'). 이름을 바꾸면 왼쪽 목록·선택 화면의 배틀장 한 칸과 고르는 창 글자가 곧바로 따라오고
  (`selectScreen.refreshMaps`), 400ms 뒤 저장된다. 이름은 1~24자(`mapPanel.ts` 의 `NAME_MAX` · `vite.config.ts` 같은 값).
- 검사: 개발 서버 + 헤드리스 크롬(`scripts/cdp.mjs`)으로 확인했다(임시 스크립트는 지웠다).
  - `npm run assets` 가 `맵 24개: default · … · 화산지대`(한글 18장 포함)로 굽고, 선택 화면 배틀장 창의 칸 24개가 모두 떴다.
  - 한글 이름 그림이 모두 로드됐다(`naturalWidth > 0`, 주소는 `/assets/map/%EB%A7%88%EC%9D%84.png` 꼴).
  - '맵 이름'을 바꾸니 개발자 목록·선택 화면의 배틀장 칸이 따라 바뀌고, `map-settings.json`(한글 키 18개 포함)과
    `maps.json` 이 같이 저장됐다(확인 뒤 원래 값으로 되돌렸다).
- 남은 것: 그림 파일 이름이 아직 영문인 4장(`dragon_nest`·`fighting_dojo`·`flower_forest`·`ss_anne`)은 화면에도
  영문으로 뜬다. 파일 이름을 한글로 바꾸거나 '맵 이름' 칸에 한글 이름을 적으면 된다.

## 직전 작업 (완료) — 맵(배틀장) 고르기 · 맵마다의 이동 범위와 카메라
맵을 여러 개 두고 고를 수 있게 했다. **맵 하나 = 그림 한 장 + 그 위의 규칙**(이동 가능 범위=벽, 카메라 기본 확대 비율).
- 자리
  - `자료/맵/<이름>.png` — 사람이 넣는 그림 한 장이 맵 하나다(파일 이름이 곧 맵 키). 지금은 24장이다
    (영문 6장 — `default`·`night` 는 처음 만든 것 + 한글 18장). 이름은 한글도 되고, 그 이름이 곧 화면에 보이는 이름이다.
    옛 자리 `자료/배경` 은 **맵 폴더가 비었을 때만** 쓰는 폴백으로 남겨 두었다.
  - `scripts/map-settings.json` — 맵마다의 이름·이동 범위·카메라 배율. 손으로 고쳐도 되고 개발자 모드가 쓴다.
  - `public/assets/map/<키>.png` + `maps.json` — 게임이 읽는 것. `npm run assets` 가 굽는다(맵 그림을 넣었으면 반드시 이것).
  - `src/game/maps.ts` (새 파일) — 지금 배틀하는 맵 하나와 그 맵의 벽(`fieldBox`)·그림·크기(`currentMap`).
    스폰 자리·벽 판정·투사체 컬링·카메라 창·배경이 모두 이 값에서 나온다.
  - `src/ui/mapPanel.ts` (새 파일) — 개발자 모드 '맵' 탭.
- 고르기: 선택 화면에서 **게임 시작 밑의 배틀장 한 칸**을 누르면 열리는 '배틀장 고르기' 창에서 맵을 고른다
  (`src/ui/selectScreen.ts` — 처음엔 맨 아래 칩 줄이었고, 위 직전 작업에서 한 칸 + 창으로 바꿨다). 고른 맵은 localStorage 에
  기억해서 새로 고쳐도 그 맵으로 시작한다(`pbl.map`).
- **박스 밖은 벽**이다: 이동 가능 범위는 맵마다 상자 하나(`{left, top, right, bottom}`)이고 `pokemon.clampToField`
  가 매 틱 자리를 상자 안으로 묶는다(AI 도 같은 상자를 벽으로 본다). 스폰 자리도 **상자 가운데**다 — 맵 가운데가
  아니라 상자 가운데라야, 상자가 맵 한쪽으로 치우친 맵에서도 둘이 벽에 붙어 시작하지 않는다(game.reset).
- 카메라 기본 확대는 맵마다 다르다(`viewFraction`, 배율 = `VIEW_H / (맵 높이 * viewFraction)`).
  기본 맵 0.7(1.43배) · 야간 맵 0.6(1.67배)로 두어 맵마다 다르게 잡히는 것을 보여 준다. 값이 없는 맵은
  `config.ts` 의 `CAMERA.viewFraction` 이 기본값이 된다.
- 개발자 모드(F2) '맵' 탭에서 맵마다 아래를 눈으로 보며 정한다.
  - '맵 전체' 캔버스에서 **이동 범위 박스를 끌어 늘린다**(모서리=두 변, 변=한 변, 안쪽=통째로 옮기기). 박스 밖은
    붉게 덮어 못 가는 곳임을 보여 주고, 시작 자리(왼쪽 파랑·오른쪽 빨강)도 함께 그린다. 입력칸(왼쪽/위/오른쪽/아래)으로
    수치를 적어 넣어도 되고, 최소 크기는 240px·맵 밖으로는 못 나간다. `맵 전체`·`안쪽 100px` 단추도 있다.
  - '배틀 화면 미리보기' 캔버스에 **이 맵으로 배틀을 시작했을 때의 화면**을 실제 배틀 렌더러로 그린다
    (배율 슬라이더를 움직이면 곧바로 따라온다 — 이것이 '미리보기'다). 배율·이동 범위는 게임이 쓰는 맵 객체를
    그대로 고치므로 **다음 배틀(또는 R 다시 시작)부터 바로 반영**되고, 400ms 쉬면 저장된다.
- 검사: 개발 서버 + 헤드리스 크롬(`scripts/cdp.mjs`)으로 확인했다(임시 스크립트는 지웠다).
  - 선택 화면에 칸 2개가 뜨고, 야간을 누르면 배경 픽셀이 바뀌고 `pbl.map`·localStorage 가 night 이 됐다.
  - 야간 맵(0.6)으로 배틀하면 배율 1.667(=1/0.6)·보이는 맵 922×614 로 잡혔고 캔버스 네 귀퉁이에 빈 곳이 없었다
    (배틀 HUD DOM 사각형도 그대로 — 카메라와 무관).
  - 이동 범위를 `{300,180}~{1200,700}` 로 줄이고 600틱(10초) 돌려도 둘이 상자 밖으로 나간 틱이 **0** 이었다
    (자리 범위 x 516~1016 · y 242~589, 상자 안).
  - '맵' 탭에서 박스를 끌면(오른쪽 변 1536→1200 · 아래 변 1024→700) 값이 그대로 바뀌었고 입력칸·슬라이더도 먹었다.
    미리보기 두 캔버스 모두 그려졌고, 박스 안은 그림 그대로(색 차 0~1) · 박스 밖은 붉게(+58) 덮였다.
  - 저장된 `scripts/map-settings.json`·`maps.json` 이 화면에서 바꾼 값과 같았다. 기술시연 창도 지금 맵에서 열렸다.
  - `npm run typecheck`·`npm run build` 통과, `npm run assets` 가 `맵 2개: default 1536×1024 · night 1536×1024` 로 굽는다.

## 그 전에 끝낸 일 (완료) — 배틀 카메라
배틀 화면에 카메라를 넣었다(`src/render/camera.ts`). 두 포켓몬의 한가운데를 비추면서
- 붙어 있으면 맵 세로의 70%(1.43배)로 확대한다 (720p 에서 배경 그림이 1:1 로 그려져 흐릿함이 사라지고, 포켓몬도 약 43% 커진다),
- 벌어지면 **둘 다 화면에 남을 때까지 물러나고**(자동 줌아웃), 아무리 멀어져도 맵 전체(배율 1)에서 멈춘다,
- 배율이 1 밑으로 내려가지 않고 창은 늘 맵 안에 머무르므로 자동 줌아웃이 켜져 있는 한 화면에 빈 곳(검은 여백)이 보이지 않는다.
- 값은 `config.ts` 의 `CAMERA` 하나로 맞춘다: `viewFraction 0.7`(맵마다 다르게 둘 수 있다 — 맵 설정의
  `viewFraction` 이 우선이고 이 값은 기본값이다) · `lookUp 62`(중점보다 위를 봄) ·
  `follow 0.14` · `zoomFollow 0.06`(프레임 비율 이징 — `dt` 를 ms 로 받아 주사율이 달라도 같은 속도로 움직인다) ·
  `padX/padY 150`(둘이 이만큼 벌어지면 물러나기 시작한다. 캔버스 px).
- 배틀 시작과 `R` 다시 시작에는 `camera.snap(game)` 으로 곧바로 제자리에 맞춘다(`main.ts`).
- 순서가 중요하다: 이번 프레임의 **배율을 먼저** 정하고, 그 배율로 보이는 창 크기로 중점을 clamp 한다.
  뒤집으면(자리를 먼저 잡고 배율을 나중에 줄이면) 물러나는 동안 창이 맵 밖으로 나가 가장자리에 빈 곳이 잠깐 보인다.
- 개발용 **F3**: 자동 줌아웃을 껐다 켠다(개발 서버에서만). 끄면 둘이 멀어져도 확대한 채로 있어서 화면 밖으로
  나간 쪽을 화면 가장자리 화살표(진영 색)로 알린다. 지금 상태는 `window.__pbl.camera.autoZoomOut` 으로 보고,
  F1 개발 표시에 카메라 자리·배율·보이는 월드 크기·자동 줌아웃 여부가 한 줄로 나온다.
- 손댄 자리
  - `src/render/camera.ts` (새 파일): `Camera` 타입과 `BattleCamera`. 자리를 잡는 규칙이 전부 여기 있다.
  - `src/render/renderer.ts`: `Camera` 타입을 camera.ts 에서 받아 그대로 다시 내보낸다(기술시연 창은 고정 카메라 값을 그냥 넘긴다).
    `draw()` 는 월드 구간과 화면 고정 구간을 나눠 그린다 — 화면 고정 구간은 `setTransform(1,0,0,1,0,0)` 뒤다.
    가장자리 화살표와 F1 카메라 줄도 화면 고정 구간에서 그린다.
  - `src/game/effects.ts`: `Floater.screen` — 카메라를 따라가지 않고 화면에 붙는 글자인지.
  - `src/game/game.ts`: `notice()` 가 `screen: true` 로 띄우고(공개 메서드로 바꿔 F3 안내에도 쓴다),
    필드 좌표(스폰 자리·투사체 컬링)는 `VIEW_*` 대신 `WORLD_*` 를 쓴다 — 그 뒤 맵마다 크기가 달라져
    지금은 `src/game/maps.ts` 의 `currentMap()` 에서 읽는다(위 직전 작업 참고).
  - `src/config.ts`: 맵 크기 `WORLD_W/WORLD_H` 와 카메라 값 `CAMERA` — 그 뒤 둘 다 '기본값'(기본 맵 크기 ·
    맵별 설정이 없을 때의 확대 비율)이 됐다.
- 검사: 개발 서버 + 헤드리스 크롬(`scripts/cdp.mjs`)으로 확인했다(임시 하네스는 지웠다).
  - 붙어 있을 때 배율 1.4286 · 보이는 월드 1075×717(맵 세로의 70%). 900 벌어지면 1.373, 1300·1500 벌어지면
    1.0(맵 전체)에서 멈추고 그때도 둘 다 화면 안이었다. 세로로 600 벌어지면 1.207, 900 이면 1.0.
  - 맵 네 귀퉁이로 몰아도 창이 맵 안에 머물렀다(자리 537.6/998.4 · 358.4/665.6 = 확대했을 때의 창 반지름과 정확히 일치).
    같은 상태에서 캔버스 가장자리 8곳 픽셀을 읽어 빈 곳 색(`#0b1530`)이 0개임을 확인했다.
  - 같은 장면을 카메라 없이 그린 그림과 카메라로 그린 그림은 샘플 8곳 픽셀이 모두 달랐고,
    그동안 배틀 HUD 의 DOM 사각형([149,17,655,220])은 그대로였다 (월드/화면 고정이 갈려 있다는 증거).
  - F3 을 누르면 알림이 뜨고(`screen` 글자라 확대(1.4286) 중에도 화면 y 128~151 — 따라갔다면 83 근처로 올라간다),
    둘을 맵 양 끝에 세우면 화살표 색 픽셀이 파랑 247 · 빨강 247 이었다가, 자동 줌아웃을 켜면 0 · 0 이 됐다.
  - 자리·배율 이징: 카메라를 900 에서 600 으로 옮기면 787 → 648 → 602 → 600, 배율은 1.026 → 1.198 → 1.362 → 1.427 로
    목표(600·1.4286)에 부드럽게 붙었다.
  - 기술시연 창도 그대로 뜬다(자기 카메라 1.35 유지). `npm run typecheck` · `npm run build` 통과.

## 그 전에 끝낸 일 (완료) — 배틀 중 발밑 진영 링
포켓몬 발밑에 도는 진영 링을 넣었다: 왼쪽(사람이 조작하는 쪽)이 파랑, 오른쪽이 빨강.
- 그림: `자료/ui/pokemon_selection_rings_fixed/` 의 두 시트(프레임 96×56 · 가로 24칸 · 60ms 간격,
  색은 파랑 `0,205,249` · 빨강 `255,8,12` 두 가지뿐). `scripts/copy-assets.mjs` 가
  `public/assets/ui/ring-blue.png` · `ring-red.png` 로 옮긴다 (이번에는 그 복사만 손으로 해 두었다).
- 그리기: `src/assets/ring.ts` 가 시트와 프레임 계산(`ringImage`·`ringFrame`·`preloadRings`)을 맡고,
  `renderer.drawRing` 이 그림자·몸보다 먼저(뒤에) 그린다. 발밑 자리는 그림자와 같은 값(`shadowOffset`)을
  쓰고, 96×56 프레임의 중심을 발밑에 맞춘다. 쓰러졌거나(기절 동작 포함) 일시무적형으로 사라진 동안에는
  링도 감춘다. `src/main.ts` 가 배틀 전에 두 색을 미리 받아 둔다.
- 크기: `src/assets/ring.ts` 의 `RING.scale` 하나로 정한다. 1 이면 링 타원이 80×40px(그림에 적힌 기준
  크기)이라 그림자(48×21px)를 감싸는 크기가 된다. 더 크게 보이길 바라면 이 값만 올리면 된다.
- 검사: 개발 서버 + 헤드리스 크롬으로 배틀을 띄워 캔버스 픽셀을 세어 확인했다 — 왼쪽 발밑 상자에서 링
  파랑 310~385px(빨강 0), 오른쪽 발밑 상자에서 빨강 297~358px(파랑 0), 견줄 빈 자리는 0/0.
  `drawRing` 을 잠시 꺼서 그리면 같은 자리가 0/0 이라, 그 픽셀이 정말 링임을 알 수 있다. 포켓몬 자리를
  고정해 두고 게임 틱만 4틱씩 옮겨 그리면 픽셀 자리 값이 매번 달라져 프레임이 넘어가는 것(1회전 1.44초)도
  확인했다. `npm run typecheck` · `npm run build` 통과.

## 더 전에 끝낸 일 (완료) — 성별 시스템 + 마지막 2마리 되살리기
1. **출전 불가 0마리** — 목록 1082마리가 이제 모두 나온다.
   - 화염레오(0668): 번호 폴더가 걸음 그림 하나만 있는 팩이라 제자리(Idle) 모션이 없었다.
     `copy-assets.mjs` 의 `LENT_MOTIONS` 에 `Idle←Walk` 규칙을 넣어 걸음 그림으로 제자리를 대신하게 했다
     (게임이 숨쉬기 흔들기를 얹으므로 그림은 늘지 않는다).
   - 가라르메더(0618): tracker 폼 폴더가 자료에 없고, 새로 만든 `자료/sprite/0618/region` 에 그림이 있었다.
     `findSpritePath` 가 그런 `region` 폴더(`regionFolder`)를 그 폼의 그림으로 쓰게 했고, 초상화는
     `자료/portrait/0618/0001/Normal.png`(가라르 얼굴)를 쓴다. 덤으로 메가화염레오(pyroarite)도 살아났다.
2. **성별 시스템** — 개체마다 수컷/암컷/무성이 있고, 성별 그림이 있는 포켓몬은 그 그림으로 나온다.
   - 성비: `npm run fetch-gender` → `scripts/gender-rate.json` (PokeAPI `pokemon_species.csv` 를 도감번호로 맞춘다).
     `copy-assets.mjs` 가 roster 항목의 `genderRate` 에 넣는다 (-1 = 무성, 0 = 수컷만, 8 = 암컷만).
     지금 값: 무성 160 · 수컷만 30 · 암컷만 38 · 나머지는 수컷/암컷 둘 다.
   - 그림: tracker 폼 이름이 `Female`(`Female_Alternate`)인 자리를 암컷 그림으로 본다. 그 자리의 조상 폼
     이름이 `Shiny` 면 이로치 암컷 그림이다. 자료에 직접 만든 `자료/sprite/<번호>/female` 폴더(화염레오)는
     그 아래 그림을 차례로 일반 색·이로치 암컷으로 보고, 얼굴은 꼬리 경로가 같은 자리
     (`자료/portrait/0668/0000/0000/0002`)에서 찾는다(`portraitFolderOf`). 성별 그림이 있는 포켓몬은 61마리다.
   - 게임: `src/game/gender.ts`(뽑기·기호·성비 설명), `roster.ts` 의 `artOf`·`portraitUrl(entry, shiny, female)`,
     `spriteSet.loadSpriteSet(entry, shiny, female)`(읽은 폴더로 캐시를 가른다).
     선택 화면 카드의 이름 옆 칸을 누르면 수컷↔암컷이 바뀌고(카드·팀 칸·목록 칸 얼굴이 함께 바뀐다),
     배틀 중에는 체력바 이름·기술 패널 머리·팀 줄 얼굴 아래에 ♂/♀ 가 붙는다.
   - 무성(뮤츠 등)·수컷만·암컷만 종은 성별 칸이 잠기고, 그림도 늘 기본 그림이다.
   - 검사: roster.json + mega.json 의 모든 조합(일반/이로치 × 수컷/암컷 = 4684개)에 대해 필요한 시트와
     초상화가 있는지 임시 스크립트로 훑어 0건을 확인했고, `npm run assets`(1082 / 불가 0, 다시 돌리면
     새로 복사하는 파일 90개 — 원래 있던 현상), `npm run typecheck`, `npm run build` 도 통과했다.
     쓴 임시 스크립트는 지웠다.

## 훨씬 전에 끝낸 일 (완료)
근거리/원거리 **부채꼴형(`fan`)** 과 근거리 **일시무적형(`vanish`)** 두 가지 기술 유형 추가.
구현·검사는 끝났고, 아직 어느 기술에도 배정하지 않았다. 상세 지도는 `fan-vanish.md`.

## 지금 바로 이어서 할 일
1. **배정** — 두 유형을 실제 기술에 붙인다.
   현재 `scripts/move-settings.json` 의 `styles` 에 `fan`/`vanish` 를 쓴 기술이 **0개**다(만들어만 둔 상태).
   개발자 모드에서 기술을 고르고 '세부 유형' 을 누르면 저장된다. 먼저 어울리는 기술 후보(예: 오물폭탄 → 원거리 부채꼴형,
   꽃잎댄스 → 근거리 일시무적형 같은)를 사용자와 정하는 게 순서다.
2. **실전 확인** — 데모 배틀에서는 AI 가 기술을 고르지 않으므로, 일반 배틀에서 AI 가 새 유형을 골라 쓰는지 보고
   거리·수치를 조정한다 (`vanishRange`, `fanUseMargin`, `meleeFanRange` …).
3. **밸런스** — 기존 유형과 비교한다(예: 같은 포켓몬끼리 투사체형 vs 부채꼴형 승률).
   `stats.ts` 주석에는 이런 비교 결과를 적어 두는 관례가 있으니, 수치를 바꾸면 근거도 같이 남긴다.
4. **성별을 쓰는 효과** (새로 생긴 거리) — `투쟁심`(성별이 같으면 강해지고 다르면 약해짐)과
   `헤롱헤롱`(암수가 서로 걸림)은 아직 `abilities.ts` 의 '이 게임에 해당하는 요소가 없음' 목록에 있다.
   이제 `pokemon.gender`(일루전 중에는 `shownGender`)가 있으니 그 목록에서 빼서 구현하면 된다
   (특성은 배율 쪽, 기술은 판정 쪽).
5. **맵 늘리기** (새로 생긴 자리) — `자료/맵` 에 그림(1536×1024 아니어도 된다)을 넣고 `npm run assets` 를 돌린 뒤,
   개발자 모드 '맵' 탭에서 이동 범위(박스)와 카메라 확대 배율을 눈으로 보며 잡으면 끝난다.
   지금 야간 투기장은 확인용으로 만든 색 변형이라, 새 그림으로 갈아 끼우면 그만이다.
6. **맵 그림 받는 양 줄이기** (선택) — `loadMaps()` 가 부팅 때 맵 24장 **원본**(≈48MB)을 모두 받아 두고, 선택 화면의
   한 칸과 '배틀장 고르기' 창이 그 그림을 그대로 쓴다(주소가 같아 한 번만 받는다). 맵을 더 늘리기 전에
   `copy-assets.mjs` 에서 목록용 축소본(예: 88×59)을 함께 굽는 것을 검토할 것.

## 함정 (이번에 겪은 것 — 코드 볼 때 주의)
- **벽·맵 크기·카메라 배율은 이제 맵마다 다르다.** `config.ts` 의 `DEFAULT_FIELD` 는 '설정이 없는 맵의 기본값'일
  뿐이고, 게임 로직은 `src/game/maps.ts` 의 `fieldBox()`·`currentMap()` 을 본다. 값을 모듈 상수로 복사해 두거나
  부팅 때 한 번만 읽으면 맵을 바꿔도 그 맵 기준이 되지 않는다 (매 틱·매 프레임 읽을 것).
- **맵 그림 이름이 곧 맵 키**다. 한글·띄어쓰기도 되고, 경로에 못 쓰는 글자(`/ \ : * ? " < > |`)·앞뒤 공백·맨 앞 점만
  막는다(`copy-assets.mjs` 의 `isMapKey`, `vite.config.ts` 도 같은 규칙). 이름은 주소로 쓰일 때 인코딩되므로
  `assets/map/<이름>.png` 를 직접 만들지 말고 `maps.ts` 의 `mapImagePath()` 를 거쳐라(한글 이름에서 어긋난다).
  그림을 갈아 끼우거나 새로 넣으면 `npm run assets` 를 다시 돌려야 `maps.json`(맵 크기·목록)이 갱신된다.
  그림만 넣고 assets 를 안 돌리면 게임에 나타나지 않는다(이번에 한글 이름 18장이 그렇게 빠져 있었다).
- **선택 화면의 배틀장 UI 는 두 조각뿐이다**: 게임 시작 밑 한 칸(`.map-card`, 가운데 세로줄 150px 안)과 그 창
  (`.map-modal`). 목록을 다시 화면에 늘어놓지 말 것 — 포켓몬 고르는 칸과 자리를 다툰다. 창은 `.select` 안에 붙어
  있으므로 `select.hide()` 로 배틀을 시작할 때 함께 닫힌다. css 에서 **한 칸 그림에 `width:100%` 만 주면 안 된다**:
  좁은 화면(`@media (max-width: 720px)`)에서는 가운데 줄이 옆으로 눕어 칸이 `flex` 항목이 되고, 그때 그림에 고정
  크기가 없으면 원본 폭(1299px)만큼 늘어난다(그래서 그 미디어 질의에서 `width:auto` + 그림 66×44 로 못박아 두었다).
- 맵 **이름을 바꾸는 길은 둘**: 그림 파일 이름을 바꾸거나(권장 — 파일과 화면이 같아진다), 개발자 모드 '맵' 탭의
  '맵 이름' 칸(`map-settings.json` 의 `ko`). 파일 이름을 바꾸면 `map-settings.json` 의 옛 항목은 다음 `npm run assets`
  때 지워지므로(굽는 쪽이 목록을 통째로 다시 쓴다) 이동 범위·배율은 그 맵에서 다시 잡아야 하고, localStorage 의
  `pbl.map` 도 옛 키라서 첫 맵으로 떨어진다.
- **그림을 갈아 끼워 크기가 바뀌면 저장해 둔 이동 범위를 그림 안으로 잘라 낸다**(`copy-assets.mjs` 의 `fitField`.
  굽을 때 `맵 default: 이동 범위가 그림(1299×1211) 밖으로 나가 있어 안으로 맞췄습니다` 로 알린다). 안 그러면
  배경이 없는 자리를 걸어 다니게 된다. 이번에도 `default.png` 가 1536×1024 → 1299×1211 로 바뀌면서 옛 범위의
  오른쪽(1426)이 1299 로 잘렸다 — 그 맵은 개발자 모드 '맵' 탭에서 박스를 다시 잡는 것이 좋다.
- 맵 목록을 못 읽으면 게임이 뜨지 않는다(`maps.json 로드 실패 (npm run assets 를 먼저 실행하세요)`) — roster.json 과 같다.
- **개발자 모드 '맵' 탭은 지금 배틀에 쓰는 맵 객체를 그대로 고친다**(복사본이 아니다). 그래서 값이 곧바로 반영되지만,
  저장은 400ms 뒤에 하니 바꾸고 바로 서버를 끄면 저장이 안 될 수 있다. 맵을 누르면 그 맵으로 배틀이 바뀌고
  localStorage 에도 기억된다(선택 화면 표시도 같이 바뀐다).
- 선택 화면의 배틀장 칸은 `assets/map/<이름>.png` 를 `img` 로 그대로 받아 온다(맵마다 축소본을 따로 굽지 않는다).
  그래서 맵 그림이 커지면 첫 화면이 그만큼 무거워진다 — 지금은 24장 ≈ 48MB 라, 선택 화면이 다 뜨기 전에
  그림 24장을 다 받는다. 맵을 더 늘리기 전에 `copy-assets.mjs` 에서 칸 크기(88×59) 축소본을 굽는 것을 먼저 볼 것.
- 미리보기 렌더러는 **캔버스 하나당 하나**다(`mapPanel.ts`). 렌더러 하나로 두 캔버스에 그리려 하면 한쪽만 그려지고
  다른 쪽은 빈 캔버스로 남는다(처음에 그렇게 만들었다가 겪었다).
- `move.contact` 는 문자열 열거형(`'contact' | 'noncontact' | 'status'`)이다.
  근거리/원거리 판단은 `isMelee(move)`, 세부 유형은 `meleeStyle(move)` / `rangedStyle(move)` 를 쓴다.
- 부채꼴 벌어짐 각도(`tuning[기술].angle`)는 **한쪽 각도**이고 상한이 89도다.
  개발자 모드(`src/ui/devTools.ts:47`)와 서버(`vite.config.ts:38`)가 같은 값으로 막는다.
- **판정 = 화면에 그려지는 부채꼴**이 원칙이다. 그림(`renderer.drawFan`)과 판정(`effects.insideFan`)이
  같은 꼭짓점·방향·각도·길이(`moveRadius`, `moveFanAngle`)를 쓰도록 맞춰 놨으니, 한쪽만 바꾸면
  "보이는 것과 맞는 것"이 어긋난다.
- 일시무적형은 숨은 채로 남지 않도록 풀어 주는 자리가 여러 곳이다(기술 중단·기절·리셋).
  `vanishTicks` 를 새로 건드리는 코드를 넣으면 이 안전장치도 같이 봐야 한다.
- **그림 자리와 색·성별**: `roster.json` 의 `shiny.sprite`·`femaleShiny.sprite` 는 `assets/sprite-shiny/` 아래,
  `female.sprite`(일반 색 암컷)는 `assets/sprite/` 아래다. 경로를 직접 만들지 말고
  `artOf(entry, shiny, female)` 를 거쳐라 (안 그러면 이로치 암컷이 없는 자리를 읽는다).
- **메가진화한 모습**(`data/mega.json`)은 성별 그림을 따로 두지 않는다. 성별은 개체 값이라 그대로 이어지고,
  그림은 그 모습의 기본 그림을 쓴다 (`copy-assets.mjs` 의 메가 항목에서 `female`/`femaleShiny` 는 null).
- **`npm run assets` 는 옛 자리에 남은 파일을 치우지 않는다.** 그림 자리를 옮겼으면 `public/assets` 의 옛
  자리를 손으로 지워야 한다 (이번에 암컷 이로치를 `sprite/` → `sprite-shiny/` 로 옮기면서 겪었다).
- 자료에 직접 만든 폴더 **이름이 곧 규칙**이다: `region` = 리전폼 그림(가라르메더), `female` = 암컷 그림(화염레오),
  `shiny` = 이로치 그림. `copy-assets.mjs` 의 `regionFolder`·`directFemaleFolders`·`findShinyPath` 가 그것을 본다.
- **발밑 링은 그림자와 같은 자리**를 쓴다(`pokemon.shadowOffset()`). 그림자 시트를 다시 만들어 발밑 표시를
  옮기면 링도 같이 따라간다. 링 그림은 `assets/ui/ring-blue.png`·`ring-red.png` 로 복사된 것을 읽으므로,
  `자료/ui/pokemon_selection_rings_fixed` 의 원본을 갈아 끼웠으면 `npm run assets` 를 다시 해야 반영된다.
- **카메라가 있는 화면에는 좌표가 두 종류다.** 필드 안 어느 자리(포켓몬·이펙트·설치기·스폰 자리)는 맵 좌표라
  `WORLD_*` 를, 캔버스에 바로 얹는 UI 는 화면 좌표라 `VIEW_*` 를 쓴다. 지금 값이 서로 같아도 뜻이 다르다 —
  맵 좌표에 화면 크기를 쓰면 배율에 따라 뜻이 달라진다.
- **캔버스에 새 UI 를 그릴 때는 `renderer.draw` 의 어느 구간인지 정해야 한다.** 포켓몬을 따라가는 것(이름표·피해량 글자)은
  카메라 변환이 걸린 앞 구간, 화면에 붙는 것(알림·조작 안내·가장자리 표시·F1 표시·승패 띠)은
  `setTransform(1,0,0,1,0,0)` 뒤 구간이다. 앞 구간에서 그리면 확대·이동을 함께 겪어 엉뚱한 자리에 뜬다
  (떠오르는 글자에 `screen: true` 를 빼먹으면 날씨 알림이 화면 밖으로 올라간다).
- **DOM 으로 얹은 배틀 HUD·기술 패널·팀 줄은 카메라와 무관**하다(`index.html` 의 `#stage` 격자 안에 따로 얹혀 있다).
  카메라가 움직여도 자리가 그대로다.
- 카메라 값(`config.ts` 의 `CAMERA`)을 바꿔 확인할 때는 `snap` 으로 즉시 맞추거나 몇 초(프레임)를 기다려야 한다
  (`zoomFollow 0.06` 이라 배율이 목표에 바로 붙지 않는다). 확대/물러남이 자주 오가며 출렁이면
  `viewFraction`(확대 정도)과 `padX/padY`(물러나기 시작하는 거리)를 먼저 본다.

## 폴더 안내
- `README.md` (이 파일) — 전체 상태와 다음 할 일
- `fan-vanish.md` — 부채꼴형/일시무적형 구현 지도


