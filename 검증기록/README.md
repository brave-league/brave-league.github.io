# 검증기록 — 화면 확인용 산출물 모음

작업하면서 눈으로 확인하려고 찍은 스크린샷·진단값·잘라낸 그림을 한 곳에 모아 둔 폴더다.
**게임이 읽는 파일이 하나도 없다.** 이 폴더를 통째로 지워도 `npm run dev` / `npm run build` 는 그대로 돌아간다.

루트에 흩어져 있던 것을 2026-10-17 에 모았다 (루트에는 `index.html`·`package.json`·`package-lock.json`·`tsconfig.json`·`vite.config.ts`·`.gitignore` 만 남긴다).

## 2026-11-05 로그인이 풀린 기기 (SignedOutError)

- **probe** `probe/cloud-signed-out.setup.js`: `realNoRequest`(세션 없으면 career_saves 요청 0번), `notifiedWhileOut`·`serverUntouchedWhileOut`·`localKeptWhileOut`(풀린 동안 로컬만), `reloginUploads`(다시 로그인 → 진행 유지), `otherDeviceKept`·`myProgressBackedUp`(다른 기기 저장 시 백업 칸). 통과.
- 회귀: cloud-head·cloud-batch·cloud-reset-sync·cloud-login-skip 통과. cloud-sync `upload-newer-local` 은 10-29 기록부터 실패(이번 수정과 무관, 따로 볼 것).

## 2026-11-05 스토리 끝 → 목장 배경음

- **probe** `probe/story-end-home-bgm.setup.js` 3/3.
  - stories.json 응답에 시험 스토리(대사 bgm story-village → 대사 → end)를 끼우고, 이어하기로 재생한다.
  - Audio 생성자를 감싸 배경음(loop) 파일을 적는다.
  - 스토리 중에는 `bgm/story-village/`, 끝난 뒤에는 `bgm/home/`이 나온다.
  - 고치기 전 코드에서는 끝난 뒤에도 `story-village` 곡이 그대로라 `homeBgmAfterStory`가 실패했다. 제보를 재현한 것이다.
- `tsc` 통과.

## 2026-11-05 egress 대응 (로그인 다운로드 생략 · 접속자 수) · 매직미러 설치기

- **probe** `probe/cloud-login-skip.setup.js` 6/6. 가짜 서버로 load(전체)와 head(숫자) 횟수를 셌다.
  - 로컬과 서버가 같으면 head 1번, load 0번이다. 이어서 저장하면 revision이 맞아 정상으로 올라간다(3 → 4).
  - 서버가 더 최근이면 load해서 서버 쪽을 받는다.
  - 로컬이 더 최근이면 load하고 로컬을 올린다.
  - 다른 saveId면 서버 쪽을 따른다.
  - 로컬 캐시가 없으면 head 없이 load한다.
- 회귀: cloud-head 8/8, cloud-sync 9/9, cloud-reset-sync 11/11, story-reset 9/9, cloud-batch 13/13.
- **probe** `probe/magicbounce-hazard.setup.js` 4/4. 무장조(시작 기술 스텔스록/압정) vs 에브이 + 벤치로 돌렸다.
  - 매직미러면 스텔스록·압정이 무장조 쪽에 깔리고, 에브이 쪽은 비어 있다.
  - 싱크로면 에브이 쪽에 깔린다.
  - 시작 기술 없이 AI에게 맡기면 매직미러 상대로 5번 시전하는 동안 설치기를 고르지 않는다(쪼기·날개쉬기만).
- 접속자 수 rpc는 서버에 함수를 만들기 전이라 실제 응답은 확인하지 못했다. `tsc`만 통과했다.

## 2026-11-04 전투 튜토리얼 교체 지시 전 잠금

- **probe** `probe/tutorial-switch-lock.setup.js` 6/6.
  - 시험 체크포인트(`t1-010` 끝냄)로 이어 하기 → VS에서 [출전].
  - 배틀 시작 때 내 교체가 잠겨 있다.
  - 링이 찬 직후(`switchCooldown` 0, battle-switch-ready) `requestSwitch(0, 벤치, true)`는 거부되고, 숫자키도 교체하지 않는다.
  - 대사를 넘겨 "…끌어다 놓아 교체하세요" 안내가 뜨면 잠금이 풀리고 교체가 된다(꼬부기).
- `tsc` 통과.

## 2026-11-04 사파리 업그레이드 새로고침 없이 반영

- **probe** `probe/safari-upgrade-live.setup.js` 6/6.
  - 스토리 사건이 끼어들지 않게 모든 스토리를 끝낸 세이브로 연다.
  - 사파리에 한 번 들어갔다 나온다. 이때 몬스터볼 3개, 도주 보정 0, 출현 5마리다.
  - 로비 [업그레이드]에서 볼 증량·볼 업그레이드·친화력·서식지를 1단계씩 산다.
  - 새로고침 없이 다시 들어가면 슈퍼볼 4개(버튼 그림·이름·목록 칸까지), 도주 보정 5, 출현 6마리가 된다. 볼 버튼을 누르면 슈퍼볼을 든다.
  - 고치기 전 코드에서 돌리면 볼 개수·볼 종류·친화력·슈퍼볼 들기가 실패했고, 서식지만 통과했다. 제보 재현을 확인한 것이다.
- `tsc` 통과.

## 2026-11-03 클라우드 저장 몰아서 올리기

- **probe** `probe/cloud-batch.setup.js` 13/13. 메모리 가짜 서버로 확인했고, 간격은 시험용으로 300ms다.
  - 기본 간격은 20초다.
  - 저장 10번: 로컬은 매번 바로 바뀐다. 간격이 지나기 전에는 서버에 0번, 지난 뒤에는 1번(마지막 것) 올라간다.
  - 40ms마다 계속 저장해도 간격마다 올라간다(2번). 미루기만 하다 굶지 않는다.
  - `flush()`는 바로 올리고, 남은 것도 마저 올린다.
  - 창을 내리면(visibilitychange hidden) 바로 올라가고, 타이머가 끝나도 두 번 올리지 않는다.
  - 올리기 전에 꺼진 것으로 치고 같은 로컬 캐시로 다시 열면, sync가 더 최근인 로컬을 올린다.
  - `delete`는 몰아 둔 세이브를 올리지 않는다.
- 회귀: 생성자에 `pushDelayMs` 0을 넘기도록 고친 뒤 cloud-head 8/8, cloud-sync 9/9, cloud-reset-sync 11/11, story-reset 9/9 통과.
  - cloud-sync는 11-02에 `upload-newer-local` 1개가 실패했는데 이번에는 통과했다.
- `tsc`·`build` 통과.

## 2026-11-03 VS 화면 [기술] 탭 · 작전의 '시작 기술'

- **probe** `probe/vs-moves-tab.setup.js` 18/18. 친선전 VS 화면에서 확인했다.
  - 카드마다 [기술] 버튼이 있고, [작전] 왼쪽에 있으며, [작전]·피로 게이지와 겹치지 않는다. 눌러도 카드가 선택되지 않는다.
  - 기술 팝업에 배운 기술 4개가 순서대로 나온다.
  - 마우스를 올리면 설명이 뜨고, 치우면 닫힌다.
  - 터치로 0.15초만 누르면 안 뜨고, 0.55초 누르면 뜨고, 떼면 닫힌다. 터치 뒤의 흉내 mouseenter는 무시한다.
  - 작전 팝업의 시작 기술 항목은 맡김 + 4개다. 하나를 골라 저장하면 세이브의 `tactics.opener`에 남고, 다시 열면 눌려 있다.
  - 캡처 `probe/vs-moves-tab.png`: 기술 팝업과 설명 툴팁.
- `probe/vs-moves-tab-tactics.setup.js`: 같은 probe의 사본이다. 마지막 캡처만 작전 팝업이다(`probe/vs-moves-tab-tactics.png`). [맡김]은 일반 버튼이고, 기술 4개는 기술박스 v3 그림이다.
- **probe** `probe/opener-ai.setup.js` 4/4.
  - 리자몽(할퀴기·용의숨결·불꽃세례·울음소리) AI 대 잠만보.
  - 시작 기술을 할퀴기로 두면 첫 시전이 할퀴기다. 뒤이어 울음소리·불꽃세례·용의숨결을 써서 평소대로 돌아간다.
  - 작전이 없으면 울음소리부터 쓴다.
  - 배우지 않은 기술(파괴광선)을 시작 기술로 두면 무시한다.
- 회귀:
  - career-tactics 11/11, free-battle-tactics 14/14, select-tactics-button 13/13 통과.
  - find-tactics-label은 3/5다. 작전 확인 2개는 통과했다. 실패 2개(`surrenderMoved`·`surrenderBigger`)는 배틀 화면 기권 버튼 위치에 대한 옛 기대값이라 이번 변경과 관계없다. 결과 파일은 남기지 않았다.
- `tsc`·`build` 통과.

## 2026-11-02 도구 건네기 창 넘침 · 탐험/트레이닝 체크 스크롤

- **probe** `probe/item-picker-scroll.setup.js`: 지닐 수 있는 도구 60개를 넣고 포켓몬 목록에서 [도구를 건네준다] 창을 연다.
  - 확인: 창이 화면 안에 있는지(`panelInsideScreen`), 목록이 스크롤되는지(`listScrolls`·`scrollMoves`).
  - 1280×720 창: 수정 전후 모두 3/3 통과.
  - 1920×1200 창: 수정 전에는 `panelInsideScreen` 실패(창 아래가 1154px까지, 화면 1032px). 수정 후 3/3 통과(창이 114~918px).
  - 캡처: `probe/item-picker-scroll.png`, `probe/item-picker-scroll-big.png`.
- **probe** `probe/pick-scroll-keep.setup.js`: 포켓몬 31마리로 탐험(보통)과 트레이닝 선택 목록을 끝까지 내린 뒤, 아래쪽 칸을 두 번 체크한다.
  - 수정 전: 2/2 실패. 스크롤이 827→0, 1164→0으로 튀었다.
  - 수정 후: 2/2 통과. 스크롤이 827, 1141 그대로 남았다.
- `tsc` 통과.

## 2026-11-02 지오컨트롤 AI 미사용 버그

- **probe** `probe/geomancy-ai.setup.js` 6/6 통과.
  - `stagesParsed`: 지오컨트롤의 `stages`에 자신 특공·특방·스피드 +2가 들어 있다.
  - `used_powerherb`·`used_none`: 제르네아스 AI가 실제 배틀에서 지오컨트롤을 쓴다. 파워풀허브를 지닌 판과 지니지 않은 판 모두 확인했다. 상대는 잠만보.
  - `herbHalvesCast`: 시전 대기가 허브를 지니면 89틱, 지니지 않으면 178틱이다.
  - `herbConsumed`: 허브를 지닌 판에서 지오컨트롤을 쓰면 허브가 없어진다.
  - `descHerb`: 설명에 파워풀허브 문구가 있다.
  - 허브 수정 전 첫 실행(3/3)에서는 허브를 지녀도 `item`이 `powerherb` 그대로 남았다. 허브가 쓰이지 않았다는 뜻이다.
- 회귀 (허브 수정 후 다시 돌림): special-effects 22/22, simple-moves 25/25, move-ability-finish 32/32, new-moves 19/19, `tsc` 통과.

## 2026-11-02 남은 특성·기술 부가효과 마무리

- **probe** `probe/move-ability-finish.setup.js` 32/32. 로그인 없이 바로 배틀을 열고 `hitInfo`·`Game`의 메서드를 직접 부른다.
  - 딱지: `partial` 0개, 고를 수 없는 기술은 `payday` 하나. 새 특성 25개가 모두 구현돼 있고 설명도 있다.
  - 파서: 뛰어오르다 30% 마비, 엄동풍 30% 스피드-1, 에스퍼윙 자신 스피드+1, 이차원러시 자신 방어-1, 옛노래 10% 잠듦.
  - 위력·계산:
    - 베놈쇼크: 마비 65, 독 130.
    - 객기: 화상이면 위력 140이고, 화상 감소가 없다(몸통박치기는 0.5).
    - 성스러운칼: 공격 +2는 받고(150→300), 상대 방어 +2는 무시(85→85).
    - 에코보이스: 40 → 120(3번째) → 200(최대).
    - 플라잉프레스: 노말 2배, 풀 2배.
    - 각성파워: 악. 레볼루션댄스: 격투. 자연의은혜+자뭉열매: 에스퍼 80.
    - 액셀브레이크: 효과가 굉장하면 1.33배.
    - 싱크로노이즈: 같은 타입이 없으면 무효.
    - 날개쉬기: 지진 0 → 1배.
    - 재앙의목간: 공격 0.75배. 틈새포착: 리플렉터 무시.
    - 투쟁심: 같은 성별 1.25배, 다른 성별 0.75배.
    - 이온샤워: 노말 → 전기. 퓨전: 2배. 전해엑스: 상대가 이미 움직였으면 2배가 빠진다.
    - 구멍파기 상대에게 지진 2배.
    - 분풀이: 랭크 하락이 기록되고 2배.
  - 상태: 무릎차기 반동은 최대 HP의 1/2(165 → 83). 시럽봄 한 번에 스피드 -1. 독조종은 독 + 혼란. 흙먹기는 땅 무효. 테일아머는 전광석화만 무효. 그래스슬라이더는 발동 15 → 8틱. 파워시프트는 공격·방어를 맞바꾼다.
- 회귀:
  - 통과: `new-moves` 19/19, `simple-moves` 25/25, `special-effects` 22/22, `ohko-lockon` 13/13, `full-damage-moves` 5/5, `rollout-pace` 5/5, `form-change` 25/25, `transform` 12/12, `rayquaza-mega` 15/15, `mega-sol` 7/7, `tsc`, `build`.
  - `form-change-3` 19/21(`onlyOricorio`·`threeStyles`, 춤추새 꿀 선택 창): **HEAD에서도 같은 19/21**이라 이번 변경과 무관하다.
  - `switch-midmove`는 280초 안에 결과 파일이 나오지 않아 확인하지 못했다.

## 2026-11-02 메가레쿠쟈 · 델타스트림

- **probe** `probe/rayquaza-mega.setup.js` 15/15 (게스트로 들어가 `megaOfOwned`로 조건 검사 → 배틀).
  - 조건: 화룡점정 + 친밀도 200 → `0384-0001`. 도구 없음·다른 메가스톤이어도 됨. 친밀도 199·화룡점정 없음·다른 종(리자몽)은 안 됨.
  - 배틀(vs 마기라스): 아이콘 ready → `requestMega` → 메가레쿠쟈, 특성 deltastream, 날씨 wind(strong), 상태 used·다시 요청 false.
  - 상성: 냉동빔 4 → 2, 스톤샤워 2 → 1, 10만볼트 1 → 0.5. 웨더볼은 Normal. `setWeather('rain')`은 false, 난기류 유지. 마기라스의 모래바람은 난기류로 바뀜.
- 화면 `probe/rayquaza-mega-battle.png`: 앞에 `window.__rmCase = 'battle';`를 붙인 사본을 `PBL_SHOW_LOGIN` **없이** 돌린다(있으면 로그인 화면이 덮는다). 10/10.
- 회귀: `mega-sol` 7/7, `mega-friendship` 7/7, `mega-ampharos` 9/9, `typecheck`·`build` 통과.

## 2026-11-02 클라우드 저장 egress (head 조회)

- **probe** `probe/cloud-head.setup.js` 8/8 (메모리 가짜 서버).
  - 평소: sync 뒤 저장 5번 → head 5번, load 0번(sync 의 1번뿐), revision 5까지 올라감.
  - 다른 기기가 저장(revision 6): 덮어쓰지 않고 load 1번 → 이 기기 캐시가 '다른기기'로 바뀜.
  - 서버가 다른 세이브로 바뀜: 덮어쓰지 않음, 로컬도 서버 쪽으로.
  - head 없는 서버: 예전처럼 load 1번으로 확인하고 올림.
- 실서버 문법: anon 으로 `select=revision,save_id:data->>saveId,career_updated_at:data->>updatedAt` → 42501(권한), 틀린 문법 → PGRST100.
- 회귀: `cloud-reset-sync` 11/11. `cloud-sync` 9개 중 `upload-newer-local`만 실패하는데 HEAD(변경 전)에서도 같다. `typecheck` 통과.

## 2026-11-02 온라인 리그 W44 2위 상금 보정

- **probe** `probe/reward-fix.setup.js` (가짜 서버, 지금 = 2026-11-02 W45, W44 에 내가 2위). 맨 앞에 `window.__rfCase = 'old' | 'new';`를 붙인 사본으로 돌린다.
  - 공통 12개(모듈): 보정 데이터, 대상 목록(받음+기록 없음만, 안 받음·다른 시즌·새 빌드 기록·이미 보정은 빠짐), 적용 조건(2위만, 1·3위·도전 수 부족·기록 없음·다른 시즌은 아님).
  - `old` 17/17: 예전 빌드로 받은 세이브 → 화면을 열면 "보상 보정 … 360,000G" 안내, 돈 1,000 → 361,000, 보정 표시, 세이브 저장. 다시 열면 안내 없음·돈 그대로.
  - `new` 17/17: 아직 안 받은 2위 → "[2위] 보상: 400,000G …", 돈 +400,000, `onlineRewardMoney:2026-W44 = 400000`, 보정 안내·표시 없음.
- 결과: `probe/reward-fix-old.png`·`.probe.json`, `probe/reward-fix-new.png`·`.probe.json`.
- 회귀: `online-league` full 실패 4개(`seventhDisabled`·`rosterSaved`·`randomProfile`·`flagSaved`, 136줄 TypeError)는 이번 변경을 stash 한 HEAD 에서도 같다. `typecheck`·`build` 통과.

## 2026-11-01 엔딩 크레딧 다시 보기 · 스토리 Lv.50 고정 · 시즌 복제 (10-31 밤 포함)

- 이 세 작업(커밋 1e145bcb·f39eb193·627d3131·941c938d·634a5359)에는 **probe도 스크린샷도 없다.** 내용은 `인수인계/README.md`의 같은 날짜 절에 있다.
- 나중에 확인할 것:
  - 설정 팝업: 챔피언 세이브는 [엔딩 크레딧 다시 보기]가 켜지고 크레딧만 재생한 뒤 홈으로 돌아오는지. 챔피언이 아니면 흑백으로 잠기는지.
  - 스토리 배틀 `level50`: VS 창에서 양쪽이 Lv.50이고, 끝난 뒤 내 포켓몬의 세이브 레벨·경험치가 그대로인지.
  - 온라인 리그 탭 [복제]: 시작 주가 다음 빈 주로 잡히는지.

## 2026-10-31 친선 로스터 등록 (커밋 안 됨)

- **probe** `probe/friendly-roster.setup.js`: 6마리 친선 로스터 등록. `saveEnabled`·`registered` 통과, `failed` 없음(`스크린샷/friendly-roster.probe.json`).
- 화면: `스크린샷/friendly-roster.png`, `friendly-tab.png`, `friendly-vs.png`. 로그 `friendly-roster.log.txt`에는 `undefined` 줄만 남아 있다.
- 파일 첫 줄 주석은 `friendly-match.setup.js`에서 복사한 그대로다(실행 예시 경로가 friendly-match).

## 2026-10-31 온라인 리그 친선전

- **probe** `probe/friendly-tab.setup.js`: [친선전] 탭, 온라인 점수·순위 비노출, 친선 로스터 등록 유도 확인.
- **probe** `probe/friendly-match.setup.js`: 6마리 등록 → 즉시 규정 저장 → 랜덤 매칭 → 기존 VS 창(친선전·랭킹 없음) 진입, 로컬 `friendlySeries` 저장 확인.
- 서버는 `0004_friendly.sql`의 `friendly_rosters`/`friendly_recent_opponents`/`friendly_cpu_pool`와 `fl_*`를 사용한다. 정식 도전 로스터는 마이그레이션 때 풀에 복사만 하고, 매칭 중에는 `online_league_*`를 읽거나 쓰지 않는다.
- SQL 수동: A·B·C·D 등록 후 A 연속 매칭 시 최근 3명 회피, 풀 부족 시 완화, 자기 자신 제외.
- `typecheck`·`build` 통과.
## 2026-10-31 게스트 무한 로딩·게스트 복귀

- **probe** `probe/guest-moved-login.setup.js`: `movedToAccount`가 붙은 게스트 세이브로 게스트 버튼 → 확인 2회 → 홈 복귀, `movedCleared` 통과.
- 앱 수정: `enterGame` 실패 시 로딩/검은 막 해제, 배틀팩토리 부팅 정리 실패는 무시, 구글 로그인 중에도 게스트 버튼 표시·로그아웃 후 복귀, 게스트 선택 시 이전 pending 제거.
- 기존 세이브에는 일괄 변경 없음. 게스트로 이어하기를 명시적으로 고른 세이브만 `movedToAccount` 표시를 지운다.
- `typecheck`·`build` 통과.
## 2026-10-31 건축 모드 가구 '보유중' · 스크롤 유지

- **probe** `probe/build-owned-scroll.setup.js` 9/9.
  - 가구 분류 첫 탭이 `보유중`이고 활성. 보관함 40종만 보이고 흑백(미보유) 카드는 없다.
  - 목록을 120px 내린 뒤 마지막 카드를 골라도 목록 스크롤 120·판 스크롤 4가 그대로다.
  - 분류를 바꾸면 목록은 맨 위로 간다. 바닥 탭은 예전 그대로(분류 칩 없음·바닥 28종).
  - 건축 모드를 닫았다 다시 열어도 가구는 `보유중`부터.
- 화면: `probe/build-owned-scroll.png`
- `decor` 회귀는 예전과 같은 21/30(가격이 바뀐 뒤의 오래된 기대값). typecheck 통과.

## 2026-10-31 잠꼬대 발동 · 메가솔라

- **probe** `probe/sleep-talk.setup.js` 8/8.
  - 잠든 채 AI가 잠꼬대를 고르고 `state`가 `attack`으로 시작된다.
  - 1000틱(약 100초) 동안 사용 3회, 시작한 기술은 전부 잠꼬대.
  - 고른 기술(tackle) PP는 5 그대로, 잠꼬대 PP만 99→96.
  - 잠든 채 `startMove(sleeptalk)`를 직접 걸어도 tackle을 골라 피해를 낸다.
- 화면: `probe/sleep-talk.png`
- **probe** `probe/mega-sol.setup.js` 7/7.
  - 날씨 없음: 웨더볼 Normal 50 → Fire 150, 솔라빔 모으기 60틱 → 0, 불꽃 40 → 60.
  - 비: 메가솔라 없이는 웨더볼 Water 150·불꽃 20·솔라빔 60틱. 메가솔라는 웨더볼 Fire 150·불꽃 60·솔라빔 0틱.
  - 모래바람: 웨더볼 Rock → Fire. 눈: Ice → Fire.
  - 성장: 비가 와도 공격·특공 +2. 광합성: 비가 와도 900 중 600(2/3) 회복.
- 화면: `probe/mega-sol.png`
- 회귀: `new-moves`·`simple-moves` 통과, `typecheck`·`build` 통과.

## 2026-10-30 리그 불참 뉴스

- 여름 1일 월요일 세이브에서 `ensureWeeklyNews`의 리그 뉴스를 확인했다.
  - 불참(`leagueEntry.joined: false`): "주니어 리그 개막!" / "…6라운드 일정이 시작됩니다…" / "하나 선수는 이번 시즌 리그에 나가지 않습니다."가 나오고 '참가'라는 말이 없다.
  - 참가: 예전처럼 "하나, 주니어 리그 참가!"
- `typecheck` 통과.

## 2026-10-30 회복기·지속 데미지 균형

- 새 probe 두 개를 만들었다.
  - `probe/residual-balance.setup.js`: 효과 칸 vs 박치기 칸 승률. 사본 앞에 `window.__rbGames`(종당 판 수)·`window.__rbConfig`(`sets` 값 묶음, `effects`, `aTactics`)를 붙이면 원하는 것만 잰다. 조합 `toxic+recover` 등도 있다.
  - `probe/damage-vs-original.setup.js`: 원작 대비 딜. 처음엔 상태 필드를 `status`로 잘못 짚어 지속 피해 틱까지 세서 "10초에 2.6타·1.3배"라고 잘못 보고했고, `ailment`·`seededBy`로 고친 뒤 5초에 1.07타·0.54배다.
- 측정 순서 (종당 50판 × 3종 = 150판, 기준 박치기 vs 박치기는 42~58%):
  1. 지금 값(10초) vs 원작 값(10초): 독 22→36 · 맹독 25→20 · 씨뿌리기 38→47 · 소금절이 32→60 · 아쿠아링 31→35 · HP회복 24→37 · 먹다남은음식 51→75 · 화상 62/70.
  2. 먹다남은음식은 1/24가 64%, 1/32가 63%였다. 원작 값에 5초면 독 47 · 맹독 43 · 아쿠아링 57 · 소금절이 88 · 화상 76.
  3. 맹독 1회차 값: 1/16은 24%, 3/32는 30%, 1/8은 30%, 5/32는 39%, 3/16은 41%. 진단: 82% 판에서 걸리고, 평균 7.4초에 걸려 피해가 1.3번만 들어간다.
  4. 맹독+HP회복(공격 2개)은 17~25%, '회복 우선' 작전이어도 18~21%다. HP회복+공격 3개는 30%, '회복 우선'이면 36~42%다.
  5. 5초 간격: 화상 76 · 씨뿌리기 73 · 소금절이 85(1/16은 63, 1/24는 51) · 먹다남은음식 72(1/32는 70, 1/48은 61) · 독 45 · 맹독 52 · 아쿠아링 52 · 맹독+HP회복 28.
  6. **최종 값**: 기준 49 · 화상 70 · 독 47 · 맹독 42 · 씨뿌리기 53 · 소금절이 60 · 아쿠아링 50 · HP회복 35 · 먹다남은음식 62 · 구속 42 · 맹독+HP회복 35.
- 게임이 읽는 값을 확인했다: turnTicks 300 · healScale 1 · 화상 1/32 · 독 1/8 · 맹독 1/16 · 씨뿌리기 1/16 · 소금절이 1/20 · regenScale 1 · 먹다남은음식 1/48.
- 회귀:
  - `simple-moves` 25/25, `full-damage-moves` 5/5, `free-battle-tactics` 14/14, `typecheck` 통과.
  - `battle-speed`는 메뉴 경로가 바뀐 뒤 '프리배틀' 줄을 못 찾아 멈춘다(배틀 허브로 바뀐 뒤의 오래된 경로). 이번 변경과는 무관하다.
- 한계: 측정은 AI끼리 대결이다. 사람이 회복 타이밍을 직접 잡으면 회복·맹독 조합은 이보다 셀 수 있다.
- **회복기 쿨타임·시전·AI 판단** (`residual-balance` 설정 묶음에 `tactic`(TACTIC_TUNING 덮기)과 `healMoveCooldown`·`healCharge`를 넣을 수 있게 했다)
  - 쿨타임 7.5/6/5/4초: HP회복 42/30/37/32%, 맹독+HP회복 33/28/29/28%로 차이가 없었다.
  - 시전 1.5/1/0.5초(+쿨타임 5초): HP회복 39/29/29/29%로 차이가 없었다.
  - 사용 횟수 진단: 한 판에 0.13번(기본 작전)·0.27번(회복 우선 + 시전 0.5초 + 쿨타임 5초)이었고, 쓸 때 HP는 26~37%였다.
  - 기본 작전 회복 기준(잃은 HP 비율) 0.5/0.4/0.3/0.2: HP회복 32/36/43/35%, 맹독+HP회복 26/36/37/32%.
  - 회복 우선 기준 0.35/0.25/0.2: 34~38%로 차이가 없었다.
  - 최종(쿨타임 6초 · 시전 1초 · 기본 0.3 · 신중 0.25 · 회복 우선 0.2): 기준 45 · HP회복 36 · 맹독+HP회복 36 · HP회복+공격 28 · 화상 68 · 독 52 · 맹독 50 · 씨뿌리기 44 · 소금절이 56 · 아쿠아링 45 · 먹다남은음식 67 · 구속 42.
  - 회귀: `simple-moves` 25/25, `full-damage-moves` 5/5, `free-battle-tactics` 14/14, `career-tactics` 11/11, `typecheck` 통과.
- **회복기 우선 = 회복형 운영**: `residual-balance`에 조합 `leech+recover`·`burn+recover`·`aquaring+recover`를 넣었다. `aTactics` 회복 우선으로, 새 행동 끔(`stallDotFavor` 1 · `stallRegenFavor` 1 · `healOpeningThreshold` 1) vs 켬을 비교했다.
  - HP회복 31→38 · 맹독+HP회복 31→29 · 씨뿌리기+HP회복 37→34 · 도깨비불+HP회복 36→47 · 아쿠아링+HP회복 24→26 (각 150판)
  - 회귀: `simple-moves` 25/25, `free-battle-tactics` 14/14, `career-tactics` 11/11, `typecheck` 통과.
- **방어 섞은 회복형** (`residual-balance`에 `protect+recover`·`toxic+protect`·`toxic+protect+recover`·`leech+protect+recover`·`burn+protect+recover`를 넣었다. 남은 칸은 그 포켓몬의 공격기다. 같은 포켓몬끼리, 회복기 우선 작전)
  - 보통 태도: 맹독+방어 41 · 도깨비불+방어+HP회복 44(42초) · 씨뿌리기+방어+HP회복 37 · 맹독+방어+HP회복 34 · 맹독+HP회복 34 · 방어+HP회복 25
  - 신중하게: 46 · 7 · 27 · 29 · 20 · 15
- 진단(맹독+방어+HP회복, 60판): 한 판 24.2초 중 HP 20% 넘게 깎인 시간 16.4초, 그중 HP회복이 준비된 시간 14.3초인데 HP회복 시작은 한 판에 0.33번이었다. 방어는 1.53번, 상대 맹독 13.8초. → `stallHeal`(방어 직후 회복 · 물러나기 · HP 50% 아래면 위험 감수)을 넣었다.
- **`probe/stall-pool.setup.js`** (새 probe): 회복형 포켓몬 × 배치 4개(공격4 · 본가식 회복형 · 공격2+맹독+회복 · 본가식+기본 작전) vs 공격형 8마리, 각 80판.
  - 블래키 63/70/68/70 · 어써러셔 69/72/80/74 · 누오 59/40/45/43
- 회귀: `simple-moves` 25/25, `full-damage-moves` 5/5, `free-battle-tactics` 14/14, `career-tactics` 11/11, `typecheck` 통과.

## 2026-10-30 엔딩·스토리 배포 대비

- 크로미움에서 없는 파일을 import하면 "Failed to fetch dynamically imported module: …"이 난다. `isChunkLoadError`는 이것을 잡고, 일반 오류("Cannot read properties of null")는 잡지 않는다.
- 회귀:
  - `brave-ending-real`: 결승 → 시상식 → 엔딩 크레딧이 시작된다.
  - `award-resume` 3/3
  - `tutorial-train-explore`: explore 7/7, training 9/9
  - `typecheck` 통과
- 실제 배포 중 404로 스토리가 멈추고 새로고침 뒤 이어지는 장면은 재현하지 못했다(개발 서버에서는 파일이 안 사라진다).

## 2026-10-30 못 본 시상식 다시 열기

- `probe/award-resume.setup.js` 3/3: `pendingLeagueAward`(슈퍼 1위)가 남은 세이브로 들어오면 목장에서 "지금부터 슈퍼 리그 시상식을 시작하겠습니다!"가 열린다. 넘겨서 닫으면 표시가 지워진다(세이브·메모리 둘 다).
- 회귀: `brave-ending-real`(실제 경로: 결승 3연승 → 결과 → 트로피 안내 → 시상식 → 닫기 → 엔딩 크레딧 시작)은 그대로 진행된다. `typecheck` 통과.
- 실제 배포 중 404 상황은 재현하지 않았다. 대신 미리 받기와, 실패하면 다음 접속 때 다시 여는 경로로 막았다.

## 2026-10-30 포켓몬 12마리 출전·훈련 목록

- 12마리 목장으로 측정했다.
  - **고치기 전**: 훈련 카드 12장이 모두 내용이 칸을 넘었다(91px로 눌림). 프리배틀은 판 전체가 스크롤(731/684)되고 카드가 풋터 밑에 깔렸다.
  - **고친 뒤**: 훈련은 카드가 118~140px이고 눌린 카드가 0장, 그리드가 스크롤한다(398/576). 프리배틀은 판 스크롤이 없고(684/684) 몸통만 스크롤하며, 풋터 위에서 카드가 끝난다.
- 두 화면 모두 캡처로 확인했다.
- 회귀: `training-multi-result` 6/6, `training-ev-full` 5/5, `free-battle-tactics` 14/14.

## 2026-10-30 트레이닝 노력치 꽉참

- `probe/training-ev-full.setup.js` 5/5
  - 노력치 510인 이상해씨: is-blocked·disabled·흑백이고 "노력치 꽉참!"이 보인다. 눌러도 안 골라지고 [다음]도 막힌다.
  - 노력치 509인 꼬부기: 고를 수 있다.
- 캡처로 확인했다. `typecheck` 통과.

## 2026-10-31 포켓몬 순서 · 연구소 성격 설명 · 타일 위 울타리

- **probe** `probe/order-nature-fence.setup.js`: `ranchOrder`·`cantCrossFavorite`·`moveSwapsTwo`(모듈), `fenceOverTile`(타일 위 소형 울타리), `listOrder`·`arrowsOnSelected`·`reorderSaved`(포켓몬 목록 [▲][▼] → 세이브), `labOrder`·`natureLine`(빨강·파랑 계산 색)·`neutralLine`·`natureResult`(연구소). 11/11 통과.
- 화면: `probe/order-nature-fence.png` (성격 변경 결과 창)

## 2026-10-30 온라인 리그 [매칭]

- **probe** `probe/online-league.setup.js` (full): 도전 탭이 [매칭] 버튼 하나(`matchButtonOnly`)인지, 매칭 순서 단위 검사(`playerFirst`·`ghostSecond`·`cpuNear`·`cpuWiden`·`skipRuleBreak`), 미리 넣은 CPU 30명(`cpu30`)과 그 규정 검사(`cpuRulesOk`)를 본다.
  - 실전 흐름: 라이벌(실제 플레이어) → 라이벌이 오늘 막히면 플레이어 CPU(`ghostMatched`: 원래 이름이 아니라 무작위 이름, 점수는 마지막 시즌 점수) → 둘 다 막히면 미리 넣은 CPU(`cpuMatched`).
  - 60분 지난 시리즈 패배(`staleLoss`)는 VS 창을 나와 화면을 다시 열 때 확인한다(새로고침 버튼이 없어졌다). 하루 제한(`dailyLimit`)은 [매칭]을 눌러도 시리즈가 생기지 않는지 본다.
- 화면: `스크린샷/online-league-match.png`

## 2026-10-25 스토리 시스템 · 튜토리얼2 · 스토리 생성기

- **전체 흐름 probe** `probe/tutorial2-flow.setup.js` — 새 세이브 → 시험(배속 저장 누수 `speedDoesNotSaveRentals`) → 마을(`promotionBeforeVillage`·`villageBackdrop`·`firstLine`·`threeCards`·`cardSprites`) → 카일 1:1 배틀(`friendBattle1v1`·`friendMap`) → 목탄(`starterTypeItem`) → 봄 0일(`tutorialDay`·`hudLabel`·`noNewsOnTutorialDay`·`milkReady`) → 가이드 차단(`guardBlocksMenu`) → 지도 끌기(`dragAdvances`) → 튼튼밀크(`milkCollected`) → 사파리(`safariFixed`·`safariExitLocked`·`firstCatchForced`·`safariTurn`) → 프리배틀(`titleBlocked`·`freeBattleNight`·`noInjury`) → 카지노(`sponsorNoDeduct`·`casinoBranch`·`casinoMoney`) → 센터(`centerCloseBlocked`·`healNoTurn`·`centerClosedByStory`) → 봄 1일(`day1`·`storyDone`·`rulesReset`·`newsAfterStory`). 배틀은 `game.step()`을 직접 돌려 빨리 끝낸다.
  - 실행: `PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/tutorial2-flow.png 1280 720 검증기록/probe/tutorial2-flow.setup.js 1500` (게스트 세이브를 지우고 시작한다. 3~5분).
- 인앱 브라우저 수동 확인(같은 흐름 + 이어하기·시험 재시작·카지노 승리 분기·스토리 생성기 편집/검사/미리보기/캐릭터 올리기, 'home' 발동 스토리가 뉴스보다 먼저)은 `인수인계/README.md` 맨 위 절에 적었다.

## 2026-10-25 전투 튜토리얼 (새 세이브 1회)

- **흐름**: 스타터 선택 직후 **짧은 페이드아웃/페이드인**(0.22s)으로 잡다한 화면이 비치지 않게 전환 → **목장을 열지 않고** 어두운 `기본.png` 맵 배경 위에서 시험관 대화와 `league-battle` 브금으로 시작(대사 3페이지: 인사 → 시험 안내 → **"배틀은 포켓몬들에게 맡기는 식으로 진행되며, 트레이너는 교체에만 관여할 수 있습니다."**) → 대여 6마리 VS(친선전 재사용, 튜토리얼 모드)에서 **3마리 선택(작전은 선택 사항 안내만)** → 3v3 단판(**기본 맵**, 끝나면 원래 맵 복원) → 교체 쿨타임 링 설명(시간 정지) → **상성 교체 실습**(멈춘 채 벤치 카운터로 교체) → 자유 진행 → 결과 대화(**71점 합격 고정**) → 암전 → 목장 → 주니어 승급 팝업.
- **대여 저장 안 함 (2026-10-25 버그 수정)**: 대여 6마리는 `activeCareer` 메모리에만 두고 **세이브에 쓰지 않는다**. 튜토리얼 도중 앱을 끄고 다시 접속해도 대여 5마리가 목장에 남지 않고 스타터 1마리만 남는다. 완료 시점에 스타터만 남긴 최종 세이브를 쓴다. probe `rentalsNotSaved`·`starter-flow saved`로 확인.
- **대사창 (2026-10-25)**: 스타터의 `목장으로`는 **`다음으로`**로 바뀌었고(튜토리얼로 진행), 대사창 UI는 **1.3배**(`transform: scale(1.3)`, 폭 980→실효 1274px). **높이는 고정 150px(실효 195px)**이라 텍스트 줄 수가 달라져도 크기가 같고, 화면 아래(16px)에 붙인다. 대사 텍스트는 **24px Galmuri9(얇게)**, `시험관` 이름표는 왼쪽 위 **26px(2배)**. elete 캐릭터는 **테두리·틀 없이** 대사창과 안 겹치게 창 위에 올리고(하단만 창 테두리에 닿음, `object-fit: contain`) 실측 **504px**. 오른쪽 아래 노란 삼각형이 위아래로 둥실.
- **무한 로딩 수정 (2026-10-25)**: 출전을 `switchScreen` 로딩 막으로 감싸서 설명 창이 막에 가려지던 문제를 없앴다. 튜토리얼 배틀은 막 없이 시작하고, VS 화면이 팀 로딩을 가린 뒤 바로 닫힌다. probe `noLoadingCurtain`으로 확인.
- **대여 반납**: 시험 후 스타터만 남는다(`owned=1`). `flags.tutorialDone` 저장, 도중 종료 시 다음 접속엔 목장에서 시작(스킵).
- **시험관 3마리**: 파이리/꼬부기/이상해씨로 고정하고, **플레이어가 1번으로 고른 포켓몬에게 가장 유리한 타입**을 리드로 낸다(`typeAdvantageScore`). 리드는 변화기만 써서 실습이 안전하고, 교체 안내는 플레이어가 고른 팀에서 시험관 리드에게 가장 유리한 벤치를 계산해 추천한다.
- **배틀 시작 (2026-10-25 수정)**: 시작 직후에는 아무것도 막지 않고 배틀을 그대로 보여 준다. **교체 쿨타임이 끝나 교체 가능해질 때** 시간을 멈추고 링 설명 → 교체 실습을 띄운다. 교체하지 않으면 20초 뒤 풀어 주고, 그 전에 배틀이 끝나면 설명을 건너뛴다.
- **가이드 배너 레이어**: `z-index`를 1350(작전 팝업 1400보다 아래)로 낮추고, 작전 팝업이 열려 있으면 배너를 숨겨 팝업을 가리지 않는다.
- **화면 노출 방지 (2026-10-25)**: 인트로 대화가 끝나도 VS 화면을 붙일 때까지 어두운 `기본` 맵 backdrop을 유지하고, `screen.show()` 직후 같은 작업에서 걷는다. 모듈 로딩·화면 생성 사이에 dev 배틀시뮬레이터가 0.몇 초 비치던 문제를 없앴다(probe `noUncoveredFrame`).
- **시간 정지**: 프레임 루프가 `tutorialHold` 동안 `accumulator`를 버려 게임 틱이 멈춘다. 교체는 `requestSwitch`가 즉시 처리되므로 멈춘 채 실습이 된다. 항복 버튼은 튜토리얼 배틀에서 숨긴다.
- 코드: `src/app/tutorial.ts`, `src/ui/tutorialDialog.ts`·`.css`(대화창·배너·`tutorial-backdrop`), `src/ui/friendlyScreen.ts`(`tutorial` 옵션), `src/main.ts`(`runTutorial`·`runTutorialBattle`·`tutorialHold`, 맵은 `기본`으로 바꿨다 복원).
- 검증: `tutorial-intro` 25 · `tutorial-pick` 17 · `tutorial-battle` 22 · `starter-flow` 34(다음으로→튜토리얼 진입·튜토리얼 중 세이브 1마리), `typecheck`·`build`. 캡처 `tutorial-intro.png`·`tutorial-pick.png`·`tutorial-explain.png`·`tutorial-practice.png`·`tutorial-battle.png`·`starter-flow.png`.

## 2026-10-27 스폰서 계약 (자료/계획/스폰서계획.txt)

- **화면** (`src/ui/sponsorScreen.ts`·`.css`): 배치는 사용자 참고 화면을 따랐다.
  - [계약] 탭: 왼쪽에 후보 8곳 3열 격자(로고 `자료/ui/스폰서회사` → `ui/sponsor/01~08.webp`)와 '선택한 스폰서 n / 슬롯'·[계약하기]·남은 슬롯 경고를 둔다. 오른쪽에 '계약 조건'과 '목표 달성시 보상'(지원 금액, 기본보다 오르면 빨강 ▲% / 내리면 파랑 ▼%)을 둔다.
  - [현황] 탭: 계약한 스폰서의 진행 게이지.
  - [업그레이드] 탭: 슬롯 확장 +1 10,000G / +2 20,000G (최대 3곳).
- **HUD**: 뉴스 왼쪽에 스폰서 아이콘(`자료/ui/스폰서.webp`, 밑에 '스폰서').
- **규칙** (`src/app/sponsor.ts`):
  - 묶음은 봄+여름 / 가을+겨울이다. 새 프리시즌이 오면 스폰서별 지원 금액을 10,000G ±50%로 새로 정하고, 포켓몬매니아 타입 3개도 새로 뽑는다.
  - 프리시즌 동안 계약하고 바꿀 수 있으며, 정규시즌이 되면 확정된다.
  - 미션은 **정규시즌 리그 공식전(정규 경기·결승의 판)**에서만 센다. 도구 장착/미장착/메가진화 포켓몬 K.O, 60초 안 승리, 매니아 타입 출전, 4연승, 2:0 완승(정규 경기 시리즈)이다.
  - 부상은 정규시즌의 모든 부상을 센다(`applyActionFatigue`).
  - 횟수형은 채우는 즉시 지급하고 팝업으로 알린다. '부상 7회 미만'은 묶음이 끝날 때 정산한다. 지급은 스폰서마다 한 번이다.
  - 프리시즌 마지막 날(처음 21일, 같은 날 14일 달력으로 바뀌며 14일)까지 정하지 않았으면 팝업을 강제로 띄운다([계약 거절] 가능). 그래도 정하지 않고 정규시즌이 되면 거절로 본다.
  - 정규시즌에 계약이 없으면 아이콘은 "정규 시즌에는 계약을 할 수 없습니다."만 보여 준다. 계약이 있으면 현황을 보여 준다.
  - **기존 세이브**: 프리시즌이면 지금처럼 마지막 날(14일)에 팝업이 뜬다. 정규시즌 중이던 세이브는 불러올 때 "스폰서 기능이 업데이트되었습니다" 안내와 함께 팝업을 띄우고 한 번 고르게 한다. 계약한 그때부터 센다.
- 검증:
  - `probe/sponsor.setup.js` 32개 항목 통과(금액 범위·타입·묶음·슬롯 제한·미션별 카운트·즉시/한 번 지급·미계약 무지급·2:0·부상 정산·자동 거절·업데이트 세이브·21일 팝업 조건·아이콘 위치·8곳·업그레이드·계약·현황).
  - `sponsor-late` 5·`sponsor-day21` 6·`sponsor-regular-msg` 통과.
  - 다시 돌린 검사: `league-match` 20·`hud-shortcuts` 14·`league-heal` 7 통과.
  - 캡처 `sponsor-contract.png`.

## 2026-10-30 보상 구간 가구 여러 개

- `probe/online-editor.setup.js` 14/14
  - `multiFurniture`: 1위 구간에 1등 트로피가 있어도 견고라스 동상을 더 넣으면 칩이 2개 생긴다.
  - `fileMultiFurniture`: 저장한 파일에도 동상이 들어간다.
  - 규정 미리보기 검사는 넷을 다 막았을 때 묶인 글("전설·환상·울트라비스트·패러독스 금지")도 맞게 고쳤다.
  - 끝나면 원래 파일로 되돌리고 백업과 같은지 확인했다.
- `online-league` `full` 38/38: 1위 보상 알림에 트로피가 보관함으로 들어간다.
- 캡처: 1위 구간에 [온라인 리그 1등 트로피 ×1] [견고라스 동상 ×1], 돈 500000이 다 보인다. `typecheck` 통과.

## 2026-10-30 온라인 리그 시즌 보상 가구

- 목장에 리그 트로피(브레이브)·온라인 1·2·3등 트로피·견고라스 동상을 놓고 캡처했다. 트로피는 69×138로 브레이브 트로피와 같은 크기, 동상은 138×276(2×4칸)이고 배경은 투명하다.
- `online-league` `full` 38/38: 사용자가 바꾼 시즌 규정(전설 금지 등)에 맞게 probe가 뮤츠를 빼고 고르도록 고쳤다. `trophyGiven`: 1위 보상 알림에 "온라인 리그 1등 트로피 (건축 모드 보관함)"가 뜨고 보관함에 1개가 들어온다.
- `decor` probe는 가구 수 기대값을 159 → 163으로 고쳤다. 21/30이고, 실패 9개(`bought`·`tilesLaid` 등 구매·타일 금액)는 고치기 전 코드로 돌려도 같다. 이번 변경과는 무관하다(상점 가격이 바뀐 뒤 오래된 기대값).

## 2026-10-30 온라인 리그

`probe/online-league.setup.js`는 가짜 서버(`createFakeOnlineLeague`, 실서버에 쓰지 않음)로 돈다. 맨 앞에 `window.__olCase`를 붙인 사본으로 `PBL_SHOW_LOGIN=1` 실행한다.

- **`locked`** 5/5: 마스터 등급이면 도감 밑 아이콘이 흑백이고, "브레이브 트레이너부터 참가할 수 있습니다!"가 뜨며 화면은 안 열린다.
- **`guest`** 5/5: 구글 로그인 안내가 뜬다.
- **`full`** 37/37:
  - 규정 모듈: 전설·패러독스·같은 포켓몬·같은 도구·금지 도구, 시즌 경계(일 23:59 W44 / 월 0:00 W45).
  - 로스터: 6마리 등록(전부 Lv.50 사본), 세이브 표시, 놓아주기·합체 막힘. 바꾸기는 지금 로스터에서 시작하고, 1번 바꾸면 그날 잠긴다.
  - 후보: 라이벌 + CPU 2명.
  - 시리즈: **기존 VS 창(friendlyScreen)**, 시리즈 칸 3개, 1차전 승리 뒤 VS 창으로 돌아옴. 2-0이면 결과 창 "시리즈 2-0 · 점수 +20 → 1020점", 두 판 모두 양측 Lv.50.
  - 상대: 라이벌은 방어 패 1, 점수 그대로.
  - 세이브: **시간대·피로도 그대로**, 시리즈 기록 지움.
  - 라이벌은 오늘 후보에서 빠진다.
  - 60분 지난 시리즈는 패배. 하루 수를 넘으면 도전이 막힌다.
  - 순위표에 내 줄이 있다. 프로필은 검색 → 피카츄 → 두 번째 표정을 저장하면 Happy가 된다.
  - 새 시즌: 보상 알림(1위 100,000G·금색병뚜껑 ×3), 돈이 늘고, 로스터가 저절로 재등록된다. 다시 열면 보상 알림이 다시 안 뜬다.
- **`probe/online-editor.setup.js`** 12/12: 개발자 모드 '온라인 리그' 탭. 규정 체크와 미리보기 글, 금지 도구 검색(구애스카프), 점수 구간 추가, 다음 설정 예약, [저장] → 게임 파일 반영을 확인했다. 끝나면 원래 파일로 되돌리고, 백업과 같은지 확인했다.
- 캡처로 도전·VS 창·로스터·프로필 화면을 확인했다. 박스 아이콘은 68×56 원래 크기로 그리게 고쳤다. `typecheck`·`build` 통과.
- **확인하지 못한 것**: 실서버 SQL(`supabase/migrations/0002_online_league.sql`)은 이 컴퓨터에 Postgres가 없어 돌려 보지 못했다. 사용자가 Supabase에서 실행한 뒤 구글 계정 두 개로 확인해야 한다.

## 2026-10-30 카일 탐험 튜토리얼 (조건 풀기)

- `probe/tutorial-train-explore.setup.js` 를 지금 게임에 맞춤: 탐험은 체크 → [보내기] · 카일 경우는 훈련 튜토리얼을 **안 끝낸** 세이브로 · 훈련 경우는 봄 3일(뉴스 없음)에서 유리 시작 · 훈련 화면은 카드 고른 뒤 [다음] · 스토리 보상 팝업 [확인] · 선택지 첫 칸.
- 결과: `explore` 7/7 (안내 "포켓몬을 체크하고 [보내기]를 누르세요." · 보냄 · exploredOnce · 카일 마무리) · `explored` 6/6 · `noMon` 6/6 · `training` 9/9. 고치기 전에는 explore 가 보내기에서 멈췄고(옛 검사), 실제 게임에서는 2일에 `tutorial-training` 이 안 끝나 있어 카일이 아예 안 떴다.

## 2026-10-30 도감 그림 바로 도감 아이콘으로

- 개발 서버: 게스트 → 도감 열기를 MutationObserver 로 지켜봄 → 처음 "도감을 불러오는 중…" 다음 바로 칸(첫 칸 `box/regular/0001.png`), 초상화(`/portrait/`) 요청 0. `typecheck` 통과.
- 박스: 개발 서버 게스트 → 포켓몬 > 박스, 목장 칸이 처음엔 그림 없이 → 바로 `box/regular/0006.png`, 초상화 요청 0. `release-box` 8/8. `box` 29/36 · `box-touch` 5/6 은 고치기 전 코드(HEAD)로 돌려도 똑같이 실패 — 이번 수정과 무관한 오래된 기대값(예: `boxNatureFixed` 성격 줄 위치 140 → 지금 181, 별명 버튼 이후로 보임 · `dragToRanch` 등 끌기 검사).

## 2026-10-30 노력치 재분배

- 개발 서버 1280×720 (리자몽 Lv.50 노력치 HP100·공격120·스피드40): 공격 -20 → 남은 20·[완료] 막힘 → 스피드 +20 → 남은 0·[완료] · [초기화] 남은 260 · [되돌리기] 처음 값 · 공격 -10 스피드 +10 저장 → 세이브 공격 110·스피드 50, 시간대 그대로(턴 안 씀), "노력치를 다시 나눴습니다." 캡처. `typecheck` 통과.

## 2026-10-30 아르바이트 기본급

- `probe/parttime.setup.js` 47/47 (성공 1,000~1,300(우대 ×1.2), 팝업 "+1,380G" 쉼표, 대실패도 200G 이상·턴 넘김 뒤 돈 합) · `probe/economy-parttime.setup.js` 12/12 (발전소 ×1.8 "하루 540 ~ 3,240G" · 포켓몬센터 ÷1.5 "200 ~ 1,200G" · 택배 "300 ~ 1,800G" · 가운데 성공 1,150 × 1.8 = 2,070G · 저장 3,070G) · `fatigue-costs` 7/7. 예전 금액을 적어 둔 검사 기대값을 새 금액으로 고쳤다. `typecheck` 통과.

## 2026-10-29 즉시 귀환 모두 함께 · 접속자 수 on/off

- 개발 서버 콘솔: 탐험 3마리(어려움 2·간단 1), 첫 굴림만 당첨 → 3마리 모두 귀환(즉시 2 + 그날 귀환 1)·남은 탐험 0 / 아무도 당첨 안 됨 → 그날 귀환 1마리만.
- 로그인 화면: 39명 접속 중 → 설정 접속자 수 OFF → 숨김·저장 "0" → ON → 다시 보임 → OFF 로 새로고침해도 숨김. 홈 설정에도 같은 칸(OFF). 캡처. `typecheck` 통과.

## 2026-10-29 도감

- 개발 서버 1280×720: 망치 72 · 가방 140 · 도감 208 (글자 "도감") · 도감 1104칸 번호순(0001 이상해씨…, 꼬렛 다음 알로라꼬렛) · 잡은 수 5 · 검색 꼬렛 → 꼬렛·알로라꼬렛 / 25 → 피카츄 / pika → 피카츄 · 타입 칸 19개, 고스트 72마리 · 잡은 것만 5마리 · 진화 글: 피카츄(진화 전 피츄 친밀도 160 · 라이츄 천둥의돌 · 알로라라이츄 알로라의돌) · 이브이 8갈래 · 개무소 실쿤/카스쿤 개체마다 · 배루키 공격>/</=방어 · 데스마스 데스판(가라르의돌 Lv.34)/데스니칸 · 모으령 100,000G · 타만타 "총어를 데리고 있기" · 가라르파오리 급소 3번 · 토중몬 껍질몬 · 뮤 "더 진화하지 않습니다". 저장 한 번 뒤 세이브 dex 에 지금 가진 5종. 화이트/레드 캡처. `typecheck` 통과.

## 2026-10-29 피로도 게이지 · 입원 · 탐험 체크 · 트로피 미리보기

- 개발 서버 1280×720 (피로도 0/15/35/65/90, 이브이만 부상, 탐험 2마리까지): 탐험 "0 / 2마리 (동시에 2마리까지, 지금 0마리 탐험 중)" · 2마리 체크하면 나머지 잠김·3번째 무시·[보내기 (2마리)] → 2마리 탐험(세이브 확인) → 다시 열면 "지금은 더 보낼 수 없습니다" · 아르바이트·프리배틀 카드 5장 모두 게이지 · 센터 입원은 이브이 한 줄. 캡처로 확인.
- 트로피: 일반 가구 → 트로피 미리보기가 고치기 전 1152×2304px → 고친 뒤 f001~f003 → 브레이브·주니어 모두 96×192px, 트로피 → 일반 가구 96×96(원본 16×16 ×6). `typecheck` 통과.

## 2026-10-29 도구 진화 레벨

- 개발 서버 콘솔 전수: 도구를 지니면 Lv.1 에도 진화하는 종 중 원래 레벨 진화가 있는 건 데스마스뿐이었다 → Lv.33 없음 / 34 데스판 (두 데스마스). 쌍검자비+히스이의돌 35 없음 / 36 히스이대검귀. `typecheck` 통과.

## 2026-10-29 남은 특수 진화 17종

- 개발 서버 콘솔: 17종 모두 조건 충족이면 진화·아니면 없음 (사마자르 히스이의돌 · 대도각참 대장의징표 · 데스판 가라르의돌(두 데스마스) · 기술 4종 · 친밀도 160/159 · 레벨 경계 · 타부자고 100,000G/99,999G · 만타인 총어 있음/없음 · 껍질몬: 빈칸 있으면 아이스크 + 껍질몬(목장 +1), 꽉 차면 아이스크만). 전수 검사에서 남은 건 검사 방식 탓(성별·능력치 갈래, 기술 목록 형식, 폼)뿐. 대장의징표 그림 40×40. `typecheck` 통과.

## 2026-10-29 지역의 돌 · 피트블록

- 개발 서버 콘솔: 13종 모두 돌을 지니면 지역 진화형 · 레벨 조건이 있는 7종은 한 레벨 아래면 진화 없음 · 돌 없으면 일반 진화형(또는 없음) · 링곰+피트블록 → 다투곰. 새 그림 4종 40×40 확인(새 public 파일이라 개발 서버를 다시 켜야 보임), 상점 진화 탭. `typecheck` 통과.

## 2026-10-29 기술 알기·통신교환 진화

- 개발 서버 콘솔: 기술 알기 11종 — 기술 있으면 진화·없으면 없음. 연결의끈 6종·새 도구 4종 — 지니면 진화·안 지니면 없음. 새 도구 4종 상점 진화 탭·5,000G·그림(40×40, 새 public 파일이라 개발 서버를 다시 켜야 보임) 확인. `typecheck` 통과.
- 남은 진화 불가(진짜 판정으로 전수): 지역 전용 12(피카츄→알로라라이츄·아라리→알로라나시·탕구리→알로라텅구리·또가스→가라르또도가스·흉내내→가라르마임맨·마그케인·쌍검자비·치릴리·수리둥보·미끄메라·꽁어름·빼미스로우→히스이) · 특수 18(타만타·토중몬·타입:널·멜탄·마빌크·노라키·스라크·링곰·배쓰나이·침바루·빠모트·그푸리·구르데·성원숭·데스마스·절각참·모으령·과미르).

## 2026-10-29 지역폼 진화 원작대로

- 개발 서버 콘솔: 지역폼·관련 일반폼 37종을 Lv.100·낮/밤·친밀도 0/255·진화 도구 39종 모두 넣어 evolutionTarget — 모두 원작대로(위 인수인계 목록). 나옹은 페르시온만, 우파는 누오만, 직구리·마임맨·코산호·가라르데스마스는 진화 없음. `typecheck` 통과.

## 2026-10-29 메꾸리 원시의힘 진화

- 개발 서버 콘솔: Lv.35 메꾸리 원시의힘 없음 → 진화 없음 · 있음 → 맘모꾸리 · Lv.5 여도 맘모꾸리 · evolveOwned → 맘모꾸리. `typecheck` 통과.

## 2026-10-29 가라르파오리 급소 진화

- `probe/crit-evolution.browser.js`(개발 서버 ?skipLogin=1 콘솔) 8/8: 대파 Lv.100 가라르파오리 vs 3마리 실제 배틀 — 세이브 id 가 배틀 포켓몬까지 옴 · 상대가 쓰러질 때마다 급소 수 1→1→2 (판 안에서 안 지워짐) / 세이브: 진화 전 없음 · 2번은 그대로 · 3번이면 조건 달성 + 진화 알림 · 대상 창파나이트 · 그냥 파오리는 해당 없음 · 진화하면 창파나이트·표시 지움. `typecheck` 통과.

## 2026-10-29 자폭기 피해 없이 기절 · 망치·가방 글자 · 튼튼밀크 게이지

- `probe/explosion-erased.browser.js`(개발 서버 ?skipLogin=1 콘솔, 실제 AI 배틀 짝마다 20판, 자폭할 쪽 HP 20%): 고치기 전 꼬마돌→리자몽 0/12·또가스→개굴닌자 1/15·또가스→루카리오 13/20 만 피해(나머지는 퍼지는 파동이 자신의 기절로 지워짐) → 고친 뒤 5짝 87/87 모두 '피해 → 기절' 순서.
- `probe/explosion.setup.js` 11/11: 터지는 순간 맞고 기절(`cast-hits-then-faints`, 예전 `cast-alive` 대체) · 범위 밖이면 피해 없이 기절 · **무적이면 기다렸다가 풀리면 맞고 기절**(새) · 깜짝헤드 그대로 · 1500틱 예외 없음.
- 홈(1280×720): 망치 72~135(글자 '건축모드')·가방 140~203(글자 '가방'), 캡처로 확인. 튼튼밀크 목록: 피로도 0/15/35/65/90 → 게이지 0%(흐림·못 씀)/15% 초록/35% 노랑/65% 주황/90% 빨강, 90 에 한 개 쓰면 70% 주황으로 바로 바뀜. `typecheck` 통과.

## 2026-10-29 같은 세이브 동시 실행 막기

- `probe/concurrent-play.browser.js`(개발 서버 콘솔, 가짜 서버를 기기 A·B 가 같이 씀) **8/8**: A 저장 뒤 B 저장 → 안 덮어씀·B 멈춤·B 캐시=A·B 진행은 백업 칸 9 / 멈춘 뒤 저장은 백업 칸만 / 응답만 끊긴 내 저장은 남의 것으로 안 봄 / 저장 5번 겹쳐 불러도 오판 없음(rev 5) / 오프라인 진행 + 다른 기기 저장 → 서버 따름·진행 백업 / 오프라인 진행만 → 올림 / 읽고 올리는 사이 충돌 → 예외 없이 멈춤 / 주인 바뀐 뒤 게스트 저장 → 멈춤·백업.
- 내장 브라우저 탭 2개(게스트): 탭1 목장 → 탭2 [게스트로 플레이] → '다른 기기(창)에서 이미 실행 중입니다. 끊고 접속할까요? (그쪽에서 저장하지 않은 진행은 사라져요)' [끊고 접속/취소] → 취소는 로그인 그대로 → 끊고 접속 → 탭2 목장·탭1 끊김 화면 [새로고침] → 탭1 저장은 세이브 칸 그대로·백업 칸 9 에만.
- 실제 Supabase Realtime(시험용 채널 `pbl-play-test-…`): 다른 기기 흉내(presence) 있으면 물음 → 그쪽에 takeover 도착 · 그쪽이 takeover 보내면 이쪽 끊김 화면 · 아무도 없으면 묻지 않고 0.36초 · 새로고침한 내 옛 페이지는 다른 기기로 안 봄.
- 기존 검사 다시: `guest-transfer.browser.js` 21/21(검사 사이 끊김 풀기 추가) · `story-reset` 9 · `cloud-sync` 9(충돌 저장은 이제 예외 대신 멈춤 — setup 수정) · `cloud-reset-sync` 11 · 게스트 입장 `tm-type-filter` 6 통과. `typecheck` 통과.
- 실제 구글 계정 기기 2대로는 확인 못 함(배포 뒤).

## 2026-10-29 냄새 탐지 상향

- 개발 서버에서 `explorationEggBonus` 단계 0~3 = 0 / 0.1 / 0.2 / 0.3, 업그레이드 글 '알 발견 확률 +10% / +20% / +30%' 확인. `typecheck` 통과.

## 2026-10-29 게스트 세이브 → 구글 계정 이전 (+ 덮어쓰기 방지 보강)

- 내장 브라우저(개발 서버)에서 확인. Electron 프로브는 `isElectronApp` 이라 버튼이 숨어 못 쓴다.
- 게스트 목장 설정: 타이틀로 → **구글 계정으로 세이브 이전** → 세이브 초기화 순. 누르면 설정이 닫히고 요약 확인창 [구글로 로그인/취소], 취소하면 이전 중 표시 없음.
- `probe/guest-transfer.browser.js`(가짜 계정 저장소, 콘솔에서 fetch→eval) **21/21**:
  - 이전: 빈 계정 / 덮어쓰기(슬롯 9 백업·초기화 기록 1개) / 덮어쓰기 취소 / 계정 유지 / 게스트로 / 오프라인 / 올리기 실패(계정 캐시 비어 있음) / 초기화 id 겹침 → 새 id / **그 사이 다른 기기 저장 → '그 사이 바뀌었어요' → 바뀐 세이브(폰진행)로 다시 비교·그걸 백업** / **계정 캐시에 못 올린 진행 → 멈춤** / **같은 세이브 → 새 id**.
  - 올리기: 서버가 다른 세이브 → 안 올리고 onReplaced / 같은 세이브 → 올림 / 서버 비었는데 초기화한 세이브 → 안 올림 / 서버가 초기화한 세이브 → 덮어씀.
  - 동기화: 다른 세이브면 서버를 따르고 로컬은 백업 칸 9. 초기화 표시: 다른 id 면 서버 세이브 유지 · 같은 id 면 지움 · 예전 '1' 은 옛 규칙.
  - 게스트 저장소: '옮겨짐' 위에 표시 없는 같은 세이브 저장 → 안 씀·알림, 다른 세이브는 저장.
- 로그인 화면: 이전 중 표시 + 로그인된 프로필(가짜 auth) → [이어하기] 잠김·상태 '이전을 이어 갑니다'·onSignedIn 1번(눌러도 그대로) · '옮겨짐' 게스트 [게스트로 플레이] → 닫기/두 번째 취소는 표시 유지, 둘 다 예 → 표시 지우고 목장 입장 · 게임 중 다른 탭이 옮긴 상황 → '다른 탭(창)에서…' [새로고침] → 로그인 화면.
- 기존 검사 다시: `story-reset` 9(초기화 표시 형식 바뀜에 맞춰 setup 수정) · `cloud-sync` 9 · `cloud-reset-sync` 11 통과. `typecheck` 통과.
- 실제 구글 로그인 왕복·실제 Supabase 쓰기는 확인 못 함(배포 뒤 실제 계정 필요).

## 2026-10-29 기술머신 타입 분류

- `probe/tm-type-filter.setup.js` (PBL_SHOW_LOGIN=1) 6/6 — Lv.50 리자몽 기술머신 목록 71개(13타입) · [분류 · 전체] · 칸 19개(물·얼음·독·벌레·페어리 0개라 흐림) · 불꽃 → 14개 모두 불꽃 · 버튼 '분류 · 불꽃' · 칸 닫힘 · [전체] → 71개. 캡처 `tm-type-filter.png`(칸 열림). `typecheck` 통과.

## 2026-10-29 튜토리얼 투기장 새로고침 막힘

- `probe/tutorial-arena-resume.setup.js` (PBL_SHOW_LOGIN=1) — 제보 상태(튜토리얼2 체크포인트 '카지노' + 오늘 카지노 이미 씀)로 이어하기 → 카지노 안내 도달 · '카지노' 칸 안 잠김 · 지하 투기장 열림 · 예측·배틀 시작 · 끝나고 진행 표시가 `@auto:t2-110`(+@arena-done) · 센터 안내 대사까지 이어짐 — 6/6.
  - `window.__resumeCase = 'auto';` 를 앞에 붙이면 자동 저장(@auto:t2-110, @arena-done=win)에서 이어하기 → 카지노 안내 없이 바로 '완전 대박이었다!·게다가 돈까지 땄잖아!' → 센터 대사 — 2/2 (`tutorial-arena-resume-auto.probe.json`).
- 회귀: `exam-resume`(VS 6장) · `story-resume-veil`(VS) 그대로. `typecheck`·`build` 통과.

## 2026-10-29 이름 바꾸기 (별명)

- `probe/nickname.setup.js` (PBL_SHOW_LOGIN=1) 12/12 — 규칙(8글자 자름 · 공백 정리 · 빈 값 · 종 이름과 같으면 별명 없음) · 박스 [이름바꾸기] → '번개찌릿찌릿대장님' + Enter → '번개찌릿찌릿대장' 저장·정보창 표시 · 포켓몬 목록 '찌릿이' 저장 → [원래 이름] 으로 지움 · 목장(`farm.renameMon`) '꼬북' 저장 · 진화(종만 바꿈)해도 별명 그대로. 캡처 `nickname-dialog.png`(새 이름 창). `typecheck`·`build` 통과.

## 2026-10-29 사파리존 '챔피언의 들판'

- `probe/safari-champion.setup.js` (PBL_SHOW_LOGIN=1) 11/11 — 목록 맨 끝 · 브레이브 잠김(돈으로 못 엶) · 챔피언 열림 · 그림 map_01 · 6000마리 굴려 전설류 4.67%(야생의 들판 3.00%) · 종족값 350 넘는 일반 포켓몬 3778마리(들판 0) · 18타입 · 로비 마지막 칸 '챔피언 트레이너부터'·해금 버튼 없음 · 목록 스크롤(1104/484)·끝까지 내리면 마지막 칸 보임.
- `probe/safari-champion-enter.setup.js` 챔피언 세이브: 금색 칸 [입장] → 사파리 야생 5마리, 배경 야생의 들판(캡처 `safari-champion-enter.png` — 네트워크 기록 확인은 그림을 받는 길이 달라 false 였고 캡처로 확인) · 승급 팝업 4번째 줄 "• 사파리존의 '챔피언의 들판'이 해금되었다!". `typecheck`·`build` 통과.

## 2026-10-29 놓아주기 · 백마/흑마 이로치

- `probe/release-logic.setup.js` 18/18 — 박스의 뮤(먹다남은음식) 놓아주기: owned·박스 칸(다른 칸 그대로)·퇴원 대기·리그 등록에서 빠짐, 도구 가방 +1 · 놓아준 id 가 든 친선전·결승 스쿼드 기록을 읽어도 피카츄만 · 막기: 스타팅(문구 그대로) · 진화한 스타팅 · starterId 없는 옛 세이브의 첫 포켓몬 · 합체 · 리그 로스터(정규시즌 벤치 · 프리시즌 미리 등록, 불참이면 풀림) · 입원 · 탐험 · 목장.
- `probe/release-box.setup.js` (PBL_SHOW_LOGIN=1) 실제 박스: 고르기 전 버튼 꺼짐 → 박스의 스타팅(진화한 리자몽) '스타팅 포켓몬은 놓아줄 수 없습니다!' → 목장 피카츄 '박스에 있는 포켓몬만 놓아줄 수 있습니다' → 뮤 확인 창 문구 → [놓아준다] → 저장·칸 사라짐·토스트 → 박스 닫고 엔딩(개발 훅 playEnding): 크레딧이 받는 걷는 그림이 0006·0133·0251·0025 뿐, 뮤(0151) 없음 · 오류 없음. 캡처 `release-confirm.png`(확인 창).
  - 처음엔 세이브를 챔피언으로 만들어 접속하자마자 '엔딩 놓친 챔피언' 재생이 돌아(트로피 보충 → 브레이브 트로피) 스토리 입력 막기가 박스 클릭을 막았다 — 기능 문제가 아니라 probe 세이브 문제라 브레이브 등급으로 바꿈.
- 이로치 그림: 보통·이로치 줄마다 상자 크기·발밑 같음(백마 192×576 · 흑마 160×576), 이로치는 버드렉스 왕관이 금색. copy-assets 이로치 1102/1104. `fusion-logic` 다시 27/27 · `typecheck`·`build` 통과.

## 2026-10-29 합체 (유대의고삐 · 유전자쐐기)

- `probe/fusion-logic.setup.js` 27/27 — 합체(박스의 블리자포스, 4기술이면 needsReplace → 고른 칸에 블리자드랜스, 혼연일체, 상대 owned·박스에서 빠지고 fusedWith 에 도구·별명·레벨 그대로) · 분리(목장 18칸 꽉 → 박스, 자리 있으면 목장, 기술·특성 되돌림, 기술 없으면 염동력) · 블랙큐레무(크로스썬더·프리즈볼트·테라볼티지 ↔ 되돌림) · 막기(정규시즌 로스터 · 프리시즌 미리 등록한 상대 · 분리도 · 탐험 · 입원 · 첫 파트너 · 도구 없음) · 가방 경로(useConsumable, 도구 남음, 막히면 Error 문구) · IndexedDB 저장·불러오기 뒤 fusedWith 그대로.
- `probe/fusion-bag.setup.js` (PBL_SHOW_LOGIN=1) 실제 가방: 대상 목록에서 버드렉스만 켜짐 → 상대 2(박스·목장) → 잊을 기술 → 문구 '버드렉스가 블리자포스와 합체해 백마 탄 모습이 되었다! (블리자드랜스를 배웠다, 염동력을 잊었다)' → 목장에 0898-0001 → [분리하기] '블리자포스 Lv.55 → 목장으로 돌아갑니다' → '버드렉스와 블리자포스가 분리되었다! 블리자포스는 목장으로 돌아갔다.' 캡처 `fusion-partners.png`(상대 목록)·`fusion-ranch.png`(목장의 백마).
- `probe/fusion-battle.setup.js` 백마·흑마 vs 블랙·화이트 AI 배틀: 그림·초상화 뜸, 특성 asoneglastrier·teravolt, 오류 없음. 캡처 `fusion-battle.png`.
- 그림 크기: 블리자포스 키 41px · 레이스포스 32 · 사용자 백마 32 · 흑마 43 → 후보 A/B/C 비교판으로 사용자가 A(백마 1.31배, 가장 가까운 점·발밑 59px 고정) 고름 → 백마 42 · 흑마 43. `typecheck`·`build` 통과.

## 2026-10-29 스폰서 창 빈 화면 = 광고 차단기(EasyList)

- 사용자 크롬 콘솔 덤프: `.sponsor-body` 1105×504 · 카드 8장 · 그런데 자식 `.sponsor-left`·`.sponsor-right` 가 `display:none`, 0×0.
- EasyList(easylist.to, 2MB) 일반 숨김 규칙 `##…` 13,634개 중 `##.sponsor-left` · `##.sponsor-right` · `##.sponsor-box` 확인.
- `probe/adblock-sponsor.setup.js` — 앞에 `window.__adblockSelectors = [EasyList 일반 선택자]` 를 붙여 실행(목록은 커밋 안 함: easylist.txt 에서 `##` 줄을 뽑아 JSON). 클래스 이름을 `spn-` 으로 바꾼 뒤: 계약 탭 왼쪽·오른쪽·카드 8장 보임 · 계약/현황/업그레이드 탭 안에 숨겨진 요소 0 · 옛 이름 `sponsor-left/right/box` 는 그대로 숨겨짐(원인 재확인) — 9/9.
- 게임 전체: CSS 의 클래스 1,908개를 하나씩 div 로 만들어 같은 규칙을 넣어 봄 → 차단 규칙에 걸리는 것 0 (숨겨진 5개는 우리 CSS 의 기본 숨김). 단순 `##.클래스`·`###id` 대조도 0.

## 2026-10-29 세이브 초기화 점검 (게스트)

- `probe/save-reset-a.setup.js` → `probe/save-reset-b.setup.js` 를 같은 일렉트론 저장소로 차례로 (a 는 초기화 뒤 새로고침돼 probe.json 이 안 남는 게 정상).
  - a: 챔피언 · 7시즌 · 987만 G · 도구 · 8마리 · 모든 스토리 끝냄 · 스폰서 계약 · 트로피 5개(받은 표시) 세이브 → 설정 > [세이브 초기화] > 예 > 예.
  - b: 세이브 없음 → 게스트 입장이 캐릭터 선택부터 → 이름 '새사람' · 오리지널 · 이상해씨 → 시험 진입 뒤 세이브를 막 만든 새 세이브(`createStarterCareer`)와 비교: 최상위 키 같음, 등급 주니어 · 1시즌 1일 낮 · 500 G · 1마리 · 도구 없음 · 스토리 끝낸 것 없음 · 스폰서/꾸미기 없음 · 트로피 표시 없음 · 리그 결승 없음 · 목장 동물 기본. 다른 건 시험 진행 표시(`tutorialStarted`·`starterId`·`story.active`)뿐 = 정상.
  - 세이브 밖 localStorage 에 남는 것: 소리·배틀 맵·마지막 계절(미리 받을 지도)·UI 선택·생성기 클립보드·**포켓몬 위치(개체 id 별 — 새 포켓몬은 id 가 달라 영향 없음, 찌꺼기만 남음)**. 게임 진행 값은 없음.
- 코드로 본 구멍(Google 계정): 초기화는 이 기기 로컬 + 클라우드 행을 지우고 '초기화함' 표시를 **이 기기 localStorage 에만** 남긴다. 다른 기기·브라우저에 옛 로컬 캐시가 있으면 그 기기의 `sync()`(`local && !remote` → 올림)가 옛 세이브를 클라우드에 되살린다. → 고침(아래).
- `probe/cloud-reset-sync.setup.js` — `SyncedCareerStore` 를 가짜 로컬(기기 A·B…)·가짜 클라우드(행 + user_metadata 흉내)로: A 초기화 → 로컬·클라우드 삭제 · 지운 saveId 계정 기록 → B 의 옛 로컬 캐시는 sync 때 버리고 안 올림 · 이미 되살아난 클라우드 행도 버림 · A 가 새로 시작한 세이브는 올라가고 B 도 받음 · 다른 saveId(가져온 게스트) 그대로 · 기록을 못 읽으면 예전처럼 — 11/11. 실제 Supabase `auth.updateUser` 는 배포 뒤 Google 계정으로 확인 필요.

## 2026-10-29 스폰서 창 빈 화면 방어

- `probe/sponsor-fail-guard.setup.js` — ① 보통 스폰서 상태: 카드 8장 · 안내 없음 ② 그리다 오류가 나는 상태(`offers` 없음): 빈 판 대신 '스폰서 목록을 불러오지 못했습니다' + [다시 시도] · 제목·[닫기] 그대로 · 콘솔 `스폰서 창 내용을 그리지 못했습니다` + 오류 · 다시 시도해도 안전 — 7/7. 캡처 ②.
- `probe/sponsor-after-tutorial.setup.js` — 튜토리얼 직후 세이브로 HUD [스폰서]: 1280·1620×910 모두 정상(제보 화면 재현 안 됨).

## 2026-10-29 브레이브 우승 뒤 엔딩이 안 나옴 (제보)

- `probe/brave-ending-real.setup.js` — 실제 경로: 여름 14일 브레이브 결승 3연승 → 결과 [확인] → 트로피 안내 → 시상식 넘겨 닫기 → 3초 뒤 등급 챔피언 · `ending-credits` 진행 중 · 크레딧 화면 · 오류 없음. 다른 스토리를 튜토리얼만 본 세이브로도 같음(scratchpad). → 재현 안 됨.
  - 실행: `PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/brave-ending-real.png 1280 720 검증기록/probe/brave-ending-real.setup.js 300`
- `probe/ending-missed.setup.js` — 챔피언 + `trophyGot:brave` + 엔딩 기록 없음 → 접속하면 크레딧(`credits: true`, `ending-credits` 진행 중). `window.__endingSeen = true;` 를 앞에 붙여 엔딩 본 세이브 → 안 나옴(`credits: false`). `typecheck` 통과.

## 2026-10-29 시험 이어하기 멈춤 (시험 배틀이 '끝냄'으로 저장된 세이브)

- probe `probe/exam-resume.setup.js` — `story.active = { id: 'tutorial-exam', checkpoint: '시험', doneSteps: ['t1-010'] }` 게스트 세이브로 입장 → 대사 넘김 → VS 화면.
  - 실행: `PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/exam-resume.png 1280 760 검증기록/probe/exam-resume.setup.js 1500`
  - 고치기 전(HEAD main.ts): 대사 뒤 `vs: false`·오류 없음 (제보와 같음). 고친 뒤: 시험이 처음부터 → `vs: true`·대여 카드 6장.
- 실제 사이트(인앱 브라우저, 게스트 새 게임): VS 화면에서 새로고침 → 이어하기 → VS 화면 다시 뜸 (끝낸 스텝 없는 보통 경우는 원래도 정상).
- 새 버전 알림: `npm run build` → `vite preview`(5181)로 연 뒤 같은 버전에선 안 뜸 → `dist/index.html` 의 메인 스크립트 이름을 바꿔 새 배포처럼 → 탭 복귀 사건에 0.1초 안에 문구 표시 · 2.7초 뒤 사라짐 · 다시 확인해도 중복 없음 · `vite:preloadError` 에 다시 뜸. 시험 뒤 `dist/index.html` 원래대로.

## 2026-10-28 스토리 이어하기 검은 화면 (체크포인트 없는 이벤트 스토리)

- probe `probe/story-resume-veil.setup.js` — `story.active = { id: 'story-9-copy'(유리의 점검2), checkpoint: '' }` 인 게스트 세이브로 입장 → 첫 대사 때 막 여부 → 클릭으로 넘겨 VS 화면까지.
  - 실행: `PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/story-resume-veil.png 1280 760 검증기록/probe/story-resume-veil.setup.js 1500`
  - 고치기 전: `veil: true` · 클릭이 `story-veil is-on` 에 걸리고 대사가 첫 줄('하나, 잘 지냈어?')에서 안 넘어감 · VS 없음 (제보와 같음).
  - 고친 뒤: 첫 대사 때 `veil: false` · 클릭으로 '시작하자고.'까지 넘어가 VS 화면(`vs: true`). 캡처 `story-resume-veil.png`.
- 전 스토리 훑기(node): 암전(fade out) 중에 오는 스텝은 chain·setDate·scene·bgm·credits 뿐 → 새 안전장치(`NEEDS_SIGHT`)는 지금 스토리의 연출을 바꾸지 않는다. `typecheck` 통과.

## 2026-10-28 홍보 사이트 (public/promo)

- 움직이는 WebP 만들기(`scripts/promo-capture.cjs`, 1280×720 화면 밖 → 960px): 첫 시험은 capturePage 로 평균 182ms 간격(뚝뚝) → paint 이벤트로 바꿔 720px 평균 83ms. 960px 는 장면에 따라 92~168ms(실제로 흐른 시간을 프레임 길이로 넣어 속도는 실제와 같다).
  - `PBL_SHOW_LOGIN=1 npx electron scripts/promo-capture.cjs scripts/promo/login.setup.js public/promo/media/login.webp 44 90 960 0.66 200`
  - `npx electron scripts/promo-capture.cjs scripts/promo/battle.setup.js public/promo/media/battle.webp 60 80 960 0.66 200` (mega 44 70 · legend 56 80 · story 70 90 · award 40 90 같은 꼴, ranch 는 PBL_SHOW_LOGIN=1)
  - 정지: cards(`window.__promoStop='cards';` + story.setup.js) · starting(PBL_SHOW_LOGIN=1) — `2 200 1280 0.82 300`
- 장면마다 가운데 장을 PNG 로 열어 확인: 로그인 배경(첫 판은 판·접속자 수가 보여 가렸다) · 배틀 · 메가진화 연출 · 원시그란돈/검왕 · 목장(첫 판은 스폰서 업데이트 창이 가려 세이브에 스폰서 결정됨을 넣었다) · 유리 대사 · 시상식 · 친구 카드 · 스타팅.
- 브라우저 창(vite 5173 `/promo/index.html`): 콘솔 오류 없음 · 걷는 포켓몬 29마리 · 숫자 올라감 · 섹션 나타남 · 모바일 375px 가로 넘침 없음 · 단어 중간 줄바꿈 없앰(keep-all) · 위 막대 링크로 이동해도 제목이 안 가려짐(scroll-margin) · 뒤집힌 섹션(목장)의 영상 칸이 넓은 쪽으로. `npm run build` → `dist/promo`.

## 2026-10-28 폼 체인지 3단계 · 치고마 족자 · 원시회귀

- `probe/form-change-3` 21 — 로스터 10모습 · 그라시데아꽃 쉐이미 스카이(특성 하늘의은총, 기술 그대로) ↔ 랜드 · 운석 테오키스 어택·디펜스·스피드·노말 · 굴레의항아리 후파(에스퍼/악) · 비추는거울 랜드로스(모래의힘 → 위협)·러브로스(심술꾸러기(H) → 노가드코트) · 꿀 춤추새 파칙파칙(전기)·훌라훌라(에스퍼) · 다른 종엔 못 씀 · 도구 그대로 1개 · 치고마 물의 족자 → 0892-0001, 악의 족자 → 0892, 없으면 진화 없음 · 도구 9개 데이터·5,000G · 상점 진화 탭(도구 6 + 족자), 구슬은 배틀 탭 · 주홍구슬 그란돈 → 원시(땅/불꽃, 끝의대지) 아주 강한 쾌청, 가이오가가 비를 불러도 안 바뀜, 파도타기 무효, 그란돈이 나가면 날씨 끝 · 쪽빛구슬 가이오가 → 원시(시작의바다) 아주 강한 비, 화염방사 무효 · 꿀 사용 창 춤추새만, 3스타일(지금 모습 막힘). 캡처 = 꿀 사용 창(뒤는 원시가이오가 배틀, '비 영구').
  - `PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/form-change-3.png 1280 720 검증기록/probe/form-change-3.setup.js 300`
- 회귀: `form-change` 25 · `rotom-catalog` 14 · `npm run build`.
- `probe/form-item-icons` 1 — 폼 체인지 도구 아이콘 14개(카세트 4·카탈로그·그라시데아꽃·운석·굴레의항아리·비추는거울·꿀·족자 2·구슬 2)가 itemIconEl 로 40px 로 읽힘. 캡처 = 아이콘 판.
  - `npx electron scripts/shot-main.cjs 검증기록/probe/form-item-icons.png 1280 720 검증기록/probe/form-item-icons.setup.js 300`

## 2026-10-28 폼 체인지 1·2단계 · 로토무 카탈로그

- `probe/form-change` 25 — 실제 배틀(`pbl.startBattle` → `loadTeam`)로 팀을 만들고 특성 훅·`resolveStrike`·`switchOut` 을 직접: 자시안 녹슨검(공 150)·자마젠타 녹슨방패(방 140)·기라티나 큰백금옥(오리진·부유)·디아루가 큰금강옥·펄기아 큰백옥·오거폰 화덕의가면(풀/불꽃, 덩굴방망이 불꽃)·아르세우스 불구슬(불꽃, 심판의뭉치 불꽃)·실버디 물방울플레이트(물, 멀티어택 물)·게노세크트 아쿠아카세트(테크노버스터 물)·도구 없는 기라티나는 그대로 · 킬가르도 섀도우크로 → 블레이드(공↑방↓) · 킹실드 → 실드 · 교체해 나가면 실드 · 불비달마 HP 40% 달마모드(불꽃/에스퍼) → 회복하면 원래 · 메로엣타 옛노래 스텝(노말/격투) ↔ 보이스 · 지가르데 45% → 퍼펙트폼(최대 HP 183 → 291, 그만큼 HP 증가) · 로스터 지가르데 특성에 스웜체인지 · 약어리 Lv30 군집 → HP 20% 단독 · 메테노 유성 화상 면역 → 40% 코어(개체마다 한 색) · 돌핀맨 나갔다 들어오면 마이티 · 따라큐 들킨 모습 · 빙큐보 나이스페이스(스피드↑) · 쾌청 캐스퐁 태양의 모습(불꽃)·체리꼬 포지폼 · 가라르 불비달마·모르페코는 폼 없음. 캡처 = 블레이드폼 킬가르도 vs 오리진폼 기라티나.
  - `npx electron scripts/shot-main.cjs 검증기록/probe/form-change.png 1280 720 검증기록/probe/form-change.setup.js 500`
- `probe/rotom-catalog` 14 — 로스터 5모습·타입 · 4칸(전용기 없음) → 히트는 잊을 기술 필요, 4번째 칸에 오버히트 · 카탈로그 그대로 1개 · 히트→워시 같은 칸에 하이드로펌프 · 보통으로 하이드로펌프 잊음 · 3칸이면 빈 칸에 리프스톰 · 같은 모습·로토무 아닌 포켓몬은 못 씀 · 도구 5개 데이터/5,000G/레어/40px 아이콘 · 가방 사용 창: 로토무만 고를 수 있고 모습 6줄(지금 모습 막힘). 캡처 = 모습 고르기 창.
  - `npx electron scripts/shot-main.cjs 검증기록/probe/rotom-catalog.png 1280 720 검증기록/probe/rotom-catalog.setup.js 300`
- 회귀: `explosion` 10 · `mega-ampharos` 9 · `mega-friendship` 7(PBL_SHOW_LOGIN=1) 통과, `npm run build` 통과.

## 2026-10-28 리그 트로피는 리그마다 한 번만

- `probe/trophy-once` 7 — `awardTrophy`·`hasTrophy`·`backfillTrophies` 직접: 처음 보관함 1개 + `trophyGot:brave` · 두 번째도 1개 · 목장에 놓아(보관함 0·놓인 1) 둬도 그대로 · 보관함·목장에서 없어져도 표시로 안 줌 · 표시 없는 옛 세이브도 보관함에 있으면 안 줌 · 마스터 트로피는 따로 1개 · 챔피언 세이브 보충이 다섯 리그 모두 받은 표시.
  - `npx electron scripts/shot-main.cjs 검증기록/probe/trophy-once.png 1280 720 검증기록/probe/trophy-once.setup.js 100`

## 2026-10-28 로그인 화면 접속자 수 · 게스트 세이브 내보내기/불러오기

- `probe/login-online` 5 — 실제 Supabase(.env.local)로: 표시 '1명 접속 중' → 같은 채널에 두 번째 클라이언트(키 probe-second)를 붙이면 2명 → 떼면 1명 · [전체화면] 바로 왼쪽(10px)·같은 높이 · 초록 원 rgb(52,208,88). 캡처 = 로그인 화면 오른쪽 위.
  - `PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/login-online.png 1280 720 검증기록/probe/login-online.setup.js 300`
- `probe/login-guest-save` 9 — a[download] 클릭을 가로채 파일 내용만 확인: 세이브 없을 때 내보내기 오류 · 내보낸 JSON(pbl-save, saveId 같음)·파일 이름 · 다른 세이브로 바꾼 뒤 불러오기 → 확인창에 '지금: 지금이 · 주니어…'·'불러올 파일: 내보낸이 · 하이퍼…' · [취소]면 그대로 · [불러오기]면 바뀜 · 엉뚱한 JSON/깨진 JSON 은 오류 글 · [게스트로 플레이] → 불러온 이름으로 목장. 캡처 = 목장(끝 화면).
  - `PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/login-guest-save.png 1280 720 검증기록/probe/login-guest-save.setup.js 300`

## 2026-10-28 로그인 바로가기 아이콘 · 좌하단 고지 문구

- `probe/login-links` 13 — 로그인 화면: 아이콘 2개(디스코드 초대·운빨더전 글 주소, `_blank`+`noopener`, 그림 178×160·205×168 로드), 오른쪽 아래, DEV 버튼·로그인 판과 안 겹침, 아이콘 가운데 맨 위 요소가 그 링크 · `.login-fan-notice` 글 그대로, 왼쪽 아래(8px), rgba(255,255,255,.82) 11px, pointer-events none · 게스트로 목장에 들어가면 문구·아이콘 없음(로그인 화면에만). 캡처 = 목장(문구 없음).
  - `PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/login-links.png 1280 720 검증기록/probe/login-links.setup.js 300`

## 2026-10-28 프리배틀 마스터·브레이브·챔피언 배틀

- `probe/free-tiers-rank` 9 — 등급별 해금 묶음(주니어 1 … 챔피언 6) · 승급 팝업 문구(null·중급·고급·마스터·브레이브·챔피언) · 새 12단계 레벨 범위·설명 · 단계마다 `rollWildTeam` 3마리×15번이 범위 안(예: champion-6 대포무노 Lv96·에레브 Lv97·꼬이밍고 Lv100) · 마스터 세이브(튜토리얼·스토리 끝낸 세이브)로 배틀 메뉴 → 배틀 팝업 [프리배틀] → 21단계, 브레이브·챔피언 9개 잠김, 잠긴 제목에 여는 등급 · 챔피언 해금으로 모두 열림 · 몸통 overflow auto, 끝까지 내리면 champion-6 이 맨 위 요소. 캡처 = 마스터 배틀부터 보이게 스크롤한 로비.
  - `PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/free-tiers-rank.png 1280 720 검증기록/probe/free-tiers-rank.setup.js 300`

## 2026-10-28 엔딩 뒤 스토리 분기 · 선택지 카드 트레이너 그림

- `probe/ending-after-branch` 7 — ending-after 를 선택지 스텝부터 미리보기로 틀고 자동 진행(선택 카드 → '예' → 대사 → 배틀 미리보기 '승리' → 보상 팝업): 오로라·카일·유리를 고르면 **그 친구와만** 배틀 · 보상 2개 · 끝까지 · ⚠ 없음. 생성기 검사: 지금 `stories.json` 에 새 경고(분기 변수·실행되지 않는 스텝) 없음 · 고치기 전처럼 일부러 틀린 사본은 `#18 분기가 읽는 변수 'choice'…(정하는 변수: friend, battle)` · `#32 바로 앞 31번 스텝(표지로 이동 '배틀끝')…실행되지 않습니다` 두 경고. 카드 그림: 그림칸 폭 301 = 카드 305 − 테두리, 그림칸 얼굴 높이 맨 위 요소 = 캐릭터 그림(세 장 모두). 캡처 = 선택지 카드(트레이너 그림 + 포켓몬).
  - `PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/ending-after-branch.png 1280 720 검증기록/probe/ending-after-branch.setup.js 100`
  - 찾은 것: 카드 그림칸이 폭 0(크롬 `button` 기본 `align-items: flex-start`) — 고치기 전 같은 자리 측정은 그림칸 폭 0, 맨 위 요소 = 카드 버튼.
- `probe/tutorial2-flow` — 친구 카드 그림 검사에 그림칸 폭(>100)을 더함. **다만 지금은 새 세이브 흐름에 '어떤 스타팅으로 시작할까?'(브레이브·오리지널·운명의 스타팅) 화면이 생겨 probe 가 그 화면에서 멈춘다**(12검사 실패, 이번 수정과 무관 — probe 를 그 화면에 맞게 고쳐야 함). 산출물은 마지막 통과본을 그대로 두었다. 같은 카드 부품은 `ending-after-branch` 가 확인한다.

## 2026-10-28 캐릭터 배틀 테마곡 (bgm/TEMA)

- `probe/story-tema-bgm` 15 — ① 소리 목록 `bgm:TEMA` = 오로라·유리·카일테마 + 실행 전에 폴더에 잠깐 넣은 `probe-sync.mp3` 도 자동으로 올라옴(개발 서버 폴더 맞추기) ② 선택칸에 곡마다 한 줄('캐릭터 테마곡 · 오로라테마' = `TEMA/오로라테마.mp3`), 'TEMA' 랜덤 줄은 없음 · 배틀 스텝 '배틀 배경음'에서 카일테마를 고르면 스텝 값이 바뀜 ③ 검사: 고른 테마곡 오류 없음 · 없는 곡은 '없는 배경음' 2개 · 사용자가 고친 `stories.json` 오류 0(맵 오류는 probe 에서 맵 목록을 못 받아 뺌) ④ `filesFor` · 유리테마 그대로 재생(랜덤 아님) · 오로라테마로 바뀜 · 미리보기 bgm 스텝이 ⚠ 없이 카일테마 재생 ⑤ 업로드 API 가 대문자 칸 TEMA 를 받음. 캡처 = 배틀 스텝 폼 + 배경음 목록을 펼친 모습(`probe-sync` 줄은 폴더 맞추기 확인용으로 잠깐 넣은 파일).
  - `cp public/assets/audio/bgm/TEMA/오로라테마.mp3 public/assets/audio/bgm/TEMA/probe-sync.mp3` → `PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/story-tema-bgm.png 1280 720 검증기록/probe/story-tema-bgm.setup.js 100` → `rm public/assets/audio/bgm/TEMA/probe-sync.mp3` → 개발 서버에서 `manifest.json` 을 한 번 받으면 목록에서 빠짐(임시 probe 로 확인, `bgm:TEMA` 3곡으로 돌아옴).
  - 함께: `ending-preview-bgm` 5 · `ending-preview-veil` 7 다시 통과(veil 은 사용자가 채운 ending-after 대사에서 멈추지 않게 앞·끝만 남긴 사본으로 잇도록 고침). `ending-after` 는 사용자가 채운 대사에서 멈춰 3개 실패 — `인수인계/README.md` 맨 위 절.

## 2026-10-28 엔딩 크레딧 · 엔딩 뒤 스토리 (브레이브 리그 우승)

- 흐름·규칙은 `인수인계/README.md` 맨 위 절. 크레딧·흐름 probe 는 `window.__pbl.playEnding()`(시상식을 닫은 직후와 같은 경로)을 쓴다.
- `probe/ending-frames` 4 — 액자 후보 3개(금색·나무·폴라로이드) 나란히 캡처. 사용자가 **폴라로이드** 선택.
  - `npx electron scripts/shot-main.cjs 검증기록/probe/ending-frames.png 1280 720 검증기록/probe/ending-frames.setup.js 1500`
- `probe/ending-credits` 22 — 챔피언 세이브(목장 3 + 박스 3, 저장 순서 ≠ 잡은 순서). 크레딧 겹이 암전 막 위 · 건너뛰기 오른쪽 위 · `ending` 배경음 · 첫 액자 = 폴라로이드 속 기본 맵 + 시험관 + '합격' 대사, 세피아, 499×281, 왼쪽 · 아래에서 올라옴 · 둘째 = 마을 오로라 '{플레이어}, 축하해…', 오른쪽, 기울기 반대 · 액자 19장 내내 걷도록 느려진 속도(6마리 ≈ 23px/초, 실제 이동량으로 확인)·8.2초 간격 · 포켓몬 6마리 모두 잡은 순서대로 · 왼쪽 밖에서 시작해 오른쪽으로 · 오른쪽 보는 줄. 캡처는 크레딧 도중(여름 목장 액자).
  - `PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/ending-credits.png 1280 720 검증기록/probe/ending-credits.setup.js 200` (약 60초)
- `probe/ending-flow` 22 — `creditsTimeline`(그대로 · 장면이 많으면 행렬이 액자 시간에 맞춰 느려짐 · 한 마리면 최저 22px/초 · 아주 많으면 64px/초로 걷고 액자가 늘어남 · 400마리도 배경음 길이 안) · 글자 장면 입력칸 풀기 · [건너뛰기] · 생성기 검사 오류 없음(두 스토리 + 새 스텝 기본값 19장·THE END) · 저장된 스토리 액자 19장(목장 지도 12장·끝 엔딩샷 3장) → (빨리 보려고 불러온 목록에서만 액자·포켓몬을 비우고) 글자 장면 3개 순서·2.2초 간격 → **THE END** 120px(2.8초 뒤) → 배경음 줄이는 중 → 마을 배경 위 챔피언 승급 팝업, 마을 배경음, 목장이 한 번도 맨눈에 비치지 않음, `ending-after` 진행 중. 캡처는 마을 + 챔피언 팝업(초상화 '?' 는 probe 세이브에 초상화가 없어서 — 실제 세이브는 그대로 나온다).
  - `PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/ending-flow.png 1280 720 검증기록/probe/ending-flow.setup.js 300`
  - 찾아 고친 것: 400마리면 가장 좁은 간격으로도 배경음을 넘던 것(→ 그만큼 빨리 걷는다).
- `probe/ending-theend` 2 — THE END 만 재생해 다 나타난 순간 캡처(불투명도 1, 화면 가운데). 찾아 고친 것: 애니메이션 전체에 easing 을 걸어 나타나는 데 너무 오래 걸리던 것(→ 구간마다).
  - `npx electron scripts/shot-main.cjs 검증기록/probe/ending-theend.png 1280 720 검증기록/probe/ending-theend.setup.js 100`
- `probe/ending-after` 27 — ending-flow 와 같고 팝업 [확인] 뒤까지: 두 스토리 완료 · 팝업 한 번만 · 목장으로(배경·막 없음) · 목장 배경음 · 등급 챔피언 유지.
  - `PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/ending-after.png 1280 720 검증기록/probe/ending-after.setup.js 300`
- `probe/ending-preview-bgm` 5 — 생성기 미리보기 배경음(사용자 제보 '미리보기에서 브금이 안 나옴'): 받아 둔 소리 목록에서 `bgm:ending` 을 지워 '창을 연 뒤에 곡을 넣음'을 흉내 내도 `ending-credits` 미리보기 5초 뒤 THE END.mp3 재생 중 · 크레딧 폼 첫 칸 = '엔딩 배경음'(값 ending, ▶) · 배경음 칸 하나뿐 · 곡 없는 배경음이면 미리보기 막대에 ⚠. 고친 뒤 `ending-credits` 22 · `ending-after` 27 다시 통과.
  - `PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/ending-preview-bgm.png 1280 720 검증기록/probe/ending-preview-bgm.setup.js 100`
- `probe/ending-preview-veil` 7 — 사용자 제보 '엔딩 크레딧 미리보기 뒤 다른 미리보기가 전부 검은 화면': ① `ending-credits`(빨리 보려고 액자·글자·THE END 를 비운 사본) 미리보기가 chain 으로 `ending-after` 까지 이어져 마을 + 챔피언 팝업(막 없음) → [확인] → 끝난 뒤 `.story-veil`·`.story-credits` 0개 ② 이어서 다른 스토리(대사 한 줄) 미리보기 → 대사창 가운데 맨 위 요소가 대사창 ③ 원래 길이 크레딧 2.5초 뒤 [■ 멈추기] → 크레딧 화면·막 바로 사라짐 ④ 목록 없이 chain → 막을 걷고 `⚠ 이어 갈 스토리…`. **고치기 전 코드로 같은 probe 를 돌리면 6개 실패**(막 1개 남음, 대사창 위 맨 위 요소 = `.story-veil is-on`, 멈춘 뒤 크레딧 화면 남음) — 원인 확인. 캡처는 ② 의 대사창(probe 는 생성기를 열지 않아 생성기 CSS 가 없어 바탕·막대는 안 보인다). `ending-preview-bgm` 5 · `ending-credits` 22 · `ending-after` 27 다시 통과.
  - `PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/ending-preview-veil.png 1280 720 검증기록/probe/ending-preview-veil.setup.js 100`

## 2026-10-28 스토리 생성기 엔딩샷 3장

- `자료/ui/엔딩샷` 오로라·유리·카일 → `public/assets/ui/ending/aurora|yuri|kyle.webp` (copy-assets 에도 추가). 스토리 생성기 '배경 → assets 그림' 에 '넣어 둔 그림' 선택칸: 고르면 경로가 채워진다.
- 검증: `probe/story-ending-images` 3 통과.

## 2026-10-28 리그 결승 병뚜껑 보상

- 트로피·상금에 더해서 1·2위가 받는다: 주니어·슈퍼·하이퍼 은색병뚜껑 1 · 마스터 금색병뚜껑 1 · 브레이브 1위 금색병뚜껑 3 (2위 금색병뚜껑 1). `leagueCapPrize` (src/app/leagueFinal.ts), 지급은 main.ts 결승 처리.
- 시상식 대사: '상금으로 10,000G와 은색병뚜껑을 수여합니다!' / '…금색병뚜껑 3개를 수여합니다!'
- 검증: `probe/league-cap-prize` 5 통과.

## 2026-10-28 은색병뚜껑·금색병뚜껑 소모품 (상점 X, 탐험 O)

- 은색병뚜껑 되살림. 두 병뚜껑 kind 'consumable' → 상점(배틀 탭) 목록에서 빠지고, 지닐 수 없고, 가방 소모품 탭에서 사용. 탐험 보상 후보는 그대로(등급 rare). 가격 10,000G / 60,000G.
- 은색: 포켓몬 → 능력치 고르기(V 는 못 고름) → 그 개체값 31. 금색: 포켓몬을 고르면 여섯 개 모두 31. 모두 V 인 포켓몬은 못 고른다. 개수 조절 없이 하나씩.
- 같은 날 넣었던 '은색병뚜껑 삭제' 정리(`REMOVED_ITEMS`)는 비웠다 (이미 지워진 세이브의 병뚜껑은 돌아오지 않는다).
- 검증: `probe/bottlecaps` 10 통과. 캡처는 은색병뚜껑 능력치 고르기.

## 2026-10-28 연구소 개체값 상승 · 은색병뚜껑 삭제

- 훈련 > 연구소 세 번째 카드 '개체값 상승' 10,000G (그림 `자료/ui/연구소/개체값.webp` → `ui/lab/iv.webp`). 포켓몬 → 능력치 고르기(이미 V 인 능력치는 못 고름, 여섯 개 모두 V 면 포켓몬부터 못 고름) → 확인 → 그 개체값 31. 턴은 쓰지 않는다.
- 은색병뚜껑(bottlecap)을 도구 자료·가격·등급에서 뺐다 (`자료/data/items.json` 포함). 이미 가진 세이브는 열 때 가방·지닌 도구에서 빠진다 (`dropRemovedItems`, 환불 없음). 금색병뚜껑은 그대로.
- 검증: `probe/lab-iv` 14 통과.

## 2026-10-27 스토리 보상 팝업 그림 (가구·바닥 타일·포켓몬)

- 스토리 '주기' 팝업에 가구는 가구 그림, 바닥 타일은 타일 한 칸, 포켓몬은 앞모습(이로치·암컷 반영)을 띄운다. 시설(울타리)은 원래대로 울타리 아이콘. `StoryStage.itemPopup` 이 도구 id 대신 그림 요소도 받는다.
- 검증: `probe/story-give-art` 5 통과. 캡처는 포켓몬 받기 팝업.

## 2026-10-27 파워 시리즈 훈련 보너스

- 파워웨이트(HP)·파워리스트(공격)·파워벨트(방어)·파워렌즈(특공)·파워밴드(특방)·파워앵클릿(스피드)을 지닌 채 훈련하면 결과(실패 포함)와 상관없이 해당 능력치 노력치 +8. 나눠 넣는 점수와 별도로 먼저 들어가고 한도 252/510 을 넘는 몫은 버린다 (`src/app/training.ts` `powerBonus`·`evsWithPower`). 결과·나눠 넣기 화면에 '파워웨이트 HP +8' 태그.
- 검증: `probe/training-power` 8 통과 (실패 5점 + HP 8 · 같은 능력치 겹침 · 능력치 한도 · 합계 한도 · 다른 도구 없음 · 보너스 뒤 남은 자리).

## 2026-10-27 가방 소모품 여러 개 사용 (튼튼밀크·푹신한털·경험사탕)

- 사용 창 목록 줄마다 `[−] 개수 [+]` · `[사용]` · `[최대치까지 사용]`. 최대치 = 밀크 ⌈피로/20⌉, 털 ⌈(255−친밀도)/20⌉, 사탕은 가진 개수(레벨 상한에 닿으면 멈춤), 모두 가진 개수 안에서.
- 쓴 뒤에도 창이 닫히지 않고 목록 스크롤 그대로. 결과는 아래 고정칸 초록 글씨. 기술머신은 이전 흐름 그대로.
- 박스에 맡긴 포켓몬은 사용 대상 목록에 나오지 않는다 (기술머신 포함, `boxedHidden`).
- 검증: `probe/consumable-multi` 14 통과 (12마리 목록 맨 아래로 내린 채 밀크 2개 → 피로 50→10, 스크롤 유지 · 최대치 1개 → 0 · 털 최대치 3개 → 255 · 닫으면 가방 ×7).

## 2026-10-27 승급 팝업 사파리 레벨 · 스토리 보상 시설/가구

- **승급 팝업**: '• 사파리존에 Lv.N까지의 포켓몬이 등장한다!'를 넣었다. N은 등급표 `safariMax`이며(슈퍼 20 · 브레이브 50 · 챔피언 65), 챔피언 팝업에도 나온다.
- **스토리 생성기 '보상' 스텝**에 종류 2개를 더했다.
  - '시설 (울타리)': 가방으로 들어간다.
  - '가구·바닥 타일': 건축 모드 보관함으로 들어간다(`decor.addDecorOwned`). 가구 159종과 바닥 타일 28종에서 검색해 고르고 개수를 정한다.
  - 받으면 목장의 건축 판·울타리 수가 바로 갱신된다(main story host commit).
- 검증: `probe/promo-story-give` 5 통과. 캡처는 브레이브 승급 팝업.

## 2026-10-27 가구·타일 구매/이동 · 상점 가구 · 가축 울타리 변경

- **사서 보관함 → 가진 것만 놓기** (사용자 지시): 가구·바닥 타일을 놓을 때 사지던 것을 없앴다.
  - 상점 > 가구(분류 탭 9개) · 상점 > 시설(바닥 타일 28종, ×1/×10) · 건축 판 [구매]로 사면 보관함에 들어간다.
  - 바닥 타일 한 장 100G. 걷으면 보관함으로 돌아가고, 다른 무늬 위에 깔면 원래 타일이 보관함으로 돌아간다.
- **건축 판**: 바닥은 [깔기][이동][걷기][구매], 가구는 [놓기][이동][철거][구매]다. 카드 오른쪽 위에 ×개수를 보이고, 가진 게 없으면 흑백이다.
- **이동** (`decor.moveDecor` · `moveFloor`): 첫 클릭으로 집고 두 번째 클릭으로 놓는다. 우클릭·Esc는 집기만 취소한다.
  - 책상을 옮기면 위의 물건도 같이 간다. 타일은 빈 칸으로만 옮긴다.
- **운영 > 목장 [울타리변경]** (`hatcheryScreen`): 가축을 키우는 대형 울타리(개발자가 깐 기본 울타리)의 재질을 12종에서 고른다. `career.ranch.fence`에 저장하며, 건축 모드와는 무관하다.
- 검증: `probe/decor` 30 통과 — 안 산 것 놓기 막힘 · 구매 · 흑백/×개수 · 버튼 4개 · 책상과 인형 이동 · 타일 구매·깔기·이동·걷기(보관함) · 상점 가구 탭·구매 · 시설 타일 28종 ×10 · 울타리변경 → 돌담. `build` 통과.

## 2026-10-27 로스터 [등록하기] 무반응

- **증상**: 기존 정규시즌 세이브에서 로스터 창의 [등록하기]를 눌러도 아무 반응이 없었다. 화면은 슈퍼 · 목장 9(2마리 탐험중) · 박스 6 · 로스터 6 / 벤치 1 상태였다.
- **원인**: 벤치를 3마리 다 채워야 버튼이 켜졌다. 꺼진 버튼이 꺼져 보이지 않았고, 안내도 없었다. 그런데 탐험중인 포켓몬은 고를 수 없고 목장이 가득 차 박스에서도 꺼낼 수 없어, 벤치를 다 채울 방법이 없었다.
- **수정** (`leagueEntry.registerLeague`, `leagueRosterScreen`): 벤치는 0~3마리로 비워 둬도 된다. 로스터만 다 채우면 등록되며, 모자라면 누를 때 '로스터를 n마리 골라 주세요. (지금 m마리)'를 보인다.
- 탐험중·입원중인 포켓몬도 로스터·벤치에 고를 수 있게 했다(사용자 지시). 카드에 '탐험중'·'입원중'이 보이며, 그날 경기에는 예전처럼 나갈 수 없다.
- 검증: `probe/roster-partial` 3 통과(모자랄 때 안내 · 탐험중 2마리 포함 로스터 6 + 벤치 3 등록).

## 2026-10-27 가구시스템.txt — 바닥 타일 · 가구 · 리그 트로피

- **목록** (`src/app/furnitureCatalog.ts`, 그림 `public/assets/ui/furniture`): 비밀기지 도트 154개와 트로피 5개다.
  - 이름·가격·분류는 이름가격참고표.png를 따랐다. 표에 없거나 애매한 것은 사용자와 정했다: 작은 인형 3,000 · 큰 인형 10,000 · 레지 15,000 · 전설 20,000 · 상패·유리장식 등.
  - 변형 그림(쿠션 3종 등)은 모두 따로 판다. 133번 뮤 중복 그림은 뺐다. 검토표는 `자료/가구/가구목록-초안.html`.
- **바닥 타일**: 바닥 28테마를 포켓몬 한 칸(96 세계 px) 크기로 깐다. 한 칸 100G이며, 걷으면 돌려받지 않는다.
  - 테마의 `tiles_32.png` 4×4 조각을 (열 % 4, 행 % 4)로 이어 붙여 무늬가 이어진다.
  - 맵 바로 위(z 0)에 깔린다. 울타리 안 빈 곳에도 깔 수 있고, 울타리 띠 위에는 깔 수 없다.
- **가구** (`src/app/decor.ts`, 화면 `src/ui/homeDecor.ts`):
  - 건축 모드(망치) 판에 탭 [울타리][바닥][가구]가 있다. 보관함에 있으면 그것을 쓰고, 없으면 놓을 때 값을 낸다. 철거하면 보관함으로 돌아가며, 책상이면 위의 물건도 같이 돌아간다.
  - 매트 위에는 어떤 가구든 놓을 수 있다. 책상 위에는 작은 물건(작은 인형·쿠션·포스터·풍선·고리·트로피)만 놓을 수 있다. 그 밖에는 겹칠 수 없다.
  - 울타리 띠에 걸치거나 안팎에 걸칠 수 없다. 울타리를 가구·바닥 위에 덮어 놓을 수도 없다.
  - 층: 지도 < 바닥 타일 < 울타리 바닥 < 매트 < 가구·포켓몬(세로 위치) · 책상 위 물건(책상 + 1) < 울타리 아래 띠.
  - 포켓몬은 가구를 피해 다닌다(매트·쿠션·책상 위 물건은 제외). 가구를 놓은 자리에 있던 포켓몬은 옆으로 비킨다.
- **트로피**: 리그 결승 1·2위가 받으며, 브레이브는 1위만 받는다. 보관함에 들어가고, 결과 확인 뒤 안내가 뜬다. 상점에서는 팔지 않는다.
  - 기존 세이브(`backfillTrophies`, 플래그 `trophyBackfill:v1`, 불러올 때 한 번): 등급보다 아래 리그는 1·2위로 올라온 것이므로 그 트로피를 넣는다. 챔피언이면 브레이브 트로피도 넣는다. 이미 가진(보관·설치) 트로피는 더 주지 않는다.
- `scripts/copy-assets.mjs`: 가구와 바닥 `tiles_32.png`를 복사한다. 트로피는 고해상도 `자료/가구/트로피2`(887×1774)를 `scripts/trophy-resize.mjs`로 192×384로 줄여 `trophy_<리그>.png`로 두고, 목장에서는 1×2칸(96×192)에 맞춰 그린다. 예전 저해상도 트로피는 쓰지 않는다.
- 검증: `probe/decor` 19 통과(트로피 소급 3개 포함) — 탭·트로피 보관·책상 6000G·책상 위 인형·겹침 금지 안내·매트 위 의자·바닥 100G×2·층 순서·장애물 2개·트로피 놓기·책상 철거 시 인형도 보관함·보관함 재사용 무료. `final-exp`·`build` 통과. 캡처 `decor.png`.

## 2026-10-27 계획쓰.txt — 사파리 전설·진화 제외 · 설치기 우선 · 리그 출전 등록·로스터 · 스토리 시즌 조건

- **사파리**:
  - 도구(사용·지니고 레벨업)·친밀도로 진화한 종과 그 다음 진화는 나오지 않는다. 진화 전이 아기 포켓몬이면 예외다(피카츄·삐삐·푸린·마릴·루카리오는 나옴).
  - 같은 종으로 가는 평범한 레벨업 진화가 있으면 빼지 않는다.
  - 데이터: `scripts/fetch-exp.mjs`의 `safariBan`(74종)과 `special`(125종)을 다시 받았다. 기존 값은 하나도 바뀌지 않았다.
  - 브레이브·챔피언 등급이면 맵 타입에 맞는 전설·환상·울트라비스트·패러독스가 마리마다 3% 나온다(`safari.ts` `SAFARI_SPECIAL_RATE`, `safariSpecialPool`).
  - 브레이브 승급 팝업에 '• 이제 사파리존에서 전설/환상/울트라비스트 포켓몬이 출현합니다!'를 넣었다.
- **작전 '설치기 우선'** (`tactics.ts` 기술 선택 축, `ai.ts` `setupMissing`):
  - 날씨·필드가 지금과 다르거나, 상대 쪽 설치기(스텔스록·압정·독압정·끈적끈적네트)가 아직 다 깔리지 않았고 상대 벤치가 있으면, 그 기술 점수를 바닥값 0.6 이상 · 1.5배로 올려 먼저 쓴다.
- **리그 출전 등록** (`src/app/leagueEntry.ts`, 화면 `src/ui/leagueRosterScreen.ts`):
  - 프리시즌 마지막 날(스폰서 다음)에 '○○ 리그에 출전 등록하시겠습니까?'를 묻는다.
    - 아니오를 누르면 '출전하지 않을 시 다음 정규시즌까지 리그에 참가할 수 없습니다. 동의하십니까?'를 확인한다.
    - 불참하면 그 정규시즌 경기표에 플레이어가 없다. 그 리그는 CPU만으로 진행하며(한 명 모자라 돌아가며 쉰다), 일정은 흑백이고 경기날도 자유롭다.
  - 출전하면 로스터 6 + 벤치 3을 고른다(목장/박스 탭). 단 목장 수용량만큼만 고른다(사용자 결정): 주니어(목장 6)는 로스터 6 · 벤치 0, 슈퍼(9)부터 6 + 3. 박스에서 고른 포켓몬은 목장으로 나오며, 목장 자리가 모자라면 안내한다.
  - 정규 리그 경기·결승의 스쿼드 바꾸기는 이 9마리 안에서만 할 수 있다. 정규시즌 동안 이 9마리는 박스에 넣을 수 없다(`boxStorage.boxBlockReason`).
  - 정하지 않고 정규시즌이 되었거나 이 기능 전부터 정규시즌이던 세이브는 '리그 로스터 등록이 추가되었습니다!' 안내 뒤 로스터 창(닫기 없음)을 연다. 지금 스쿼드가 미리 들어가 있다.
- **스토리 생성기**: 발동 조건에 '시즌'(프리시즌·정규시즌)을 추가했다(`StoryTrigger.phases`).
- 검증: `probe/plan-27` — 규칙(사파리 제외·아기 예외·전설 등급·전설 3% 롤·설치기 작전·스토리 시즌) + 화면 3경우 `decline`·`register`·`legacy`.

## 2026-10-27 쉬는 라운드는 토요일로 · 차전 번호 · CPU 리그 로스터

- **쉬는 라운드 미루기** (`leagueMatch.ts` `alignPlayerBye`, 사용자 지시 "금 6차전 · 토 부전승 · 일 결승"): 예전 7라운드 경기표에서 내가 쉬는 라운드가 마지막 라운드보다 앞이면, 두 라운드의 날짜를 모든 리그에서 맞바꾼다.
  - 쉬는 날이 이미 지났거나(오늘 밤 포함) 마지막 라운드를 하나라도 치렀으면 그대로 둔다.
  - 미리 적은 부전승 기록은 지우고 새 날(13일)에 다시 적는다. 옮겨 온 날은 CPU 시뮬 기록에서 빼서, 불러올 때·그날 CPU 경기가 다시 돌게 한다.
  - 날짜가 바뀔 때와 불러올 때(`healLeague`) 모두 적용한다.
- **차전 번호**: 버튼·출전 화면·일정표의 'n차전'은 내 몇 번째 경기인지로 센다(`playerMatchNumber`, 부전승은 세지 않음). 그래서 예전 7라운드도 '6차전'으로 보인다.
- **일정표**: 부전승은 일정이 아니므로 회색 글자만 보이고 파란 테두리를 두르지 않는다(`kind: 'bye'`). 일정은 날짜 순으로 정렬한다.
- **CPU 리그 경기**: 각 리그 CPU가 그 리그 로스터로 싸운다(`leagueSim.ts`). 예전에는 모든 리그가 플레이어 리그 로스터로 싸웠다.
- 검증: `league-sim`(무승부 허용으로 합계 검사 고침) 등 리그 프로브 12개 · `build` 통과. `probe/league-membership` 32 통과(겨울 12일 · 6라운드 12일에 내가 쉼 → 12일 금 6차전 버튼·그날 CPU 7라운드 처리, 13일 토 부전승(테두리 없음)·13일에 6전 6승 18점, 14일 결승, 예전 배포가 12일에 적은 부전승도 같은 결과, 이미 지난 쉬는 날은 그대로). 캡처 `league-membership.png`.

## 2026-10-27 리그 승강 · 인원 맞추기 · 6라운드 · 부전승

- **증상**: 슈퍼 리그 겨울 12일(6차전)에 참가 버튼이 안 떴다.
- **원인**: 리그 구성이 시즌마다 시작 리그(startLeague)로만 정해졌다(승강 미구현). CPU 수는 주니어 7 · 슈퍼 8 · 하이퍼·마스터·브레이브 12인데, 승급한 플레이어가 들어가면 슈퍼 9명 · 하이퍼 이상 13명으로 홀수가 된다. 그래서 라운드마다 한 명이 쉬었고, 이 세이브는 플레이어가 6라운드에 쉬었다(경기표에 내 6차전이 없음).
- **승강** (`src/app/leagueFixtures.ts` `seasonMembership`, league.ts 규칙): 새 리그 시즌은 지난 시즌에 실제로 뛴 구성(순위표 기록)에서 시작한다.
  - 경계마다 상위 2명이 승급하고 하위 2명이 강등된다. 주니어는 강등이 없고, 브레이브는 승급이 없다.
  - 플레이어는 등급으로만 움직이므로, 플레이어가 상위 2명이면 CPU는 1명만 올라간다.
  - 마지막으로 인원(플레이어 포함 8·8·12·12·12)을 맞춘다. 넘치는 리그의 CPU를 모자란 쪽으로 한 칸씩 옮기고(내려갈 때는 꼴찌, 올라갈 때는 1등부터), 그 결과 쉬는 라운드가 생기지 않는다.
  - 순위표 탭은 그 시즌 구성으로 보여 준다. 프리시즌 친선전 상대도 다가올 시즌 구성에서 뽑는다.
- **6라운드**: 리그는 1·3·5·8·10·12일(월·수·금 ×2주)에 하고, 13일(토)은 쉬며, 14일(일)에 결승이다(`LEAGUE_ROUNDS = 6`).
  - 이미 7라운드로 짠 시즌은 경기표 날짜대로 13일 7차전까지 치른다(`leagueRoundDays`). 경기 버튼·CPU 시뮬·불러올 때 보정이 모두 경기표 날짜를 본다.
  - 21일 달력 세이브 이전은 그대로 7라운드 날짜를 쓴다.
- **부전승** (`leagueMatch.ts` `settlePlayerByes`): 예전 경기표에서 내 경기가 없는 라운드는 그날(또는 불러올 때 이미 지났으면 바로) 부전승으로 적는다. 승점 3이고 상금은 없다.
  - 상대 칸은 `LEAGUE_BYE`이며 순위표에는 나오지 않는다.
  - 일정표에는 'ㅇㅇ리그 부전승'으로 보인다.
- 검증:
  - `probe/league-membership` 21 통과: 새 세이브·슈퍼 무기록 세이브 인원 8·8·12·12·12, 6라운드, 승강(플레이어 승급·주니어 2위 승급·슈퍼 상하위·하이퍼 하위·브레이브 1·2위 잔류), 9명·7라운드 예전 경기표의 6라운드 부전승(6전 6승 18점, 한 번만), 일정 '부전승'·13일 7차전·14일 결승, 순위표 9팀.
  - 6라운드에 맞춰 고친 프로브: `league-late-rounds`(12일 6차전 → 13일 휴식 → 14일 결승), `league-sim`(경기 수 24·36), `schedule-14`, `league-autofix-load`(6승).
  - 다시 돌린 프로브: `league-match` · `final-day14` · `season14-migration` · `final-exp` · `league-heal` · `stale-final` · `repair-final` 통과. `typecheck` · `build` 통과.

## 2026-10-27 시즌 도중 등급이 바뀐 세이브의 리그 경기 버튼

- **증상**: 겨울 12일(6차전)·13일(7차전)·14일(결승)에 홈 오른쪽 아래 참가 버튼이 안 뜨고 메뉴도 잠기지 않았다(슈퍼 트레이너 세이브).
- **원인**: 내 리그를 언제나 등급으로 정했다(`playerLeague`). 시즌 경기표를 만든 뒤 등급이 바뀌면(개발자 HUD 설정·스토리 승급 등), 새 등급 리그에는 내 경기가 없어 `leagueMatchToday` 가 비었다.
- **수정**:
  - `src/app/standings.ts` `playerLeague`: 이번 리그 시즌 경기표가 있으면 내가 실제로 들어 있는 리그를 시즌 끝까지 쓴다. 바뀐 등급의 리그는 다음 리그 시즌부터 적용된다.
  - 일정표(`schedule.ts`)도 같은 리그를 보여 준다.
  - 결승 승급(`promotePlayerRank`)은 치른 리그의 다음 등급까지만 올린다. 이미 높으면 그대로 둔다.
- 검증:
  - `probe/league-late-rounds` (주니어 경기표·슈퍼 등급, 11일 밤 → 12·13·14일): 수정 전에는 3개 모두 실패했고, 수정 후에는 6차전·7차전·결승 버튼이 모두 뜬다.
  - `league-match` · `final-exp` · `schedule-14` · `season14-migration` · `final-day14` · `typecheck` · `build` 통과.

## 2026-10-27 일정 개편 — 한 계절 14일

- **달력**: 한 계절은 21일(3주)에서 14일(2주)로 바뀌었다. `DAYS_PER_SEASON = 14`, `WEEKS_PER_SEASON = 2` (`src/app/gameTime.ts`).
  - 정규리그(`LEAGUE_MATCH_DAYS`)는 1·3·5·8·10·12일(월·수·금)이고, 7차전은 13일(2주차 토)이다. 결승(`LEAGUE_FINAL_DAY`)은 14일(2주차 일)이다.
  - 결승날 낮·황혼에는 일요일 잠금 대신 경기일 잠금(훈련·배틀·외출)이 걸린다. 결승 생성과 브레이브 1위 챔피언 갱신도 14일로 바꿨다(예전에는 20일·15일).
  - 친선전은 1·2주차 토요일(6·13일)이고, 상대 레벨은 -10 / 0이다(`FRIENDLY_DROPS`).
  - 스폰서 결정 팝업은 프리시즌 14일에 뜬다. 부화장은 21일 하드코딩 대신 상수를 쓴다.
  - 일정표는 2줄이 되었다. 스토리 생성기의 날 입력 최대값과 절대 일 표시도 14일 기준이다. 스토리 '날짜 바꾸기'는 14일을 넘지 않는다.
  - 주간 뉴스는 그날 CPU 경기보다 먼저 만든다. 월요일도 경기날이 되었기 때문이다.
- **경험치**:
  - 배틀 경험치는 ×3에서 ×5가 되었다(`expGainForDefeat`).
  - 친선전·정규리그·결승은 **이긴 판마다** 그 판에 나간 포켓몬끼리 상대 경험치를 나눈다. '효율적인 싸움' 배율이 붙고, 판마다 바로 세이브된다(`grantBattleExp`).
  - 중간 안내에 '· 경험치 +N'이 붙는다. 결과 창은 시리즈의 이긴 판들을 한 마리당 한 줄로 합쳐 보여 준다(`mergeRewardRows`).
- **피로도**: 공식전(친선전·정규리그·결승)은 시리즈 1회 +5다(`officialMatchFatigueCost`). 프리배틀·타이틀 매치는 +10 그대로다.
- **아르바이트**: 대성공 900~1,200 · 성공 300~600 · 실패 80~150 · 대실패 0G다. 화면의 '하루 0 ~ N G'는 등급표 최대값으로 만든다.
- **같이 고친 것**:
  - 결승에서 져도 친밀도가 오르던 부호 버그를 고쳤다(이제 -5).
  - 결승 준우승인데 결과 창에 '보상 없음'이 뜨던 문구를 고쳤다(이제 '보상 N G').
- **기존 세이브** (`src/app/seasonMigration.ts`, 플래그 `season14:v1`, 불러올 때 리그 보정보다 먼저 한 번만):
  - 프리시즌 15~21일은 14일 낮으로 옮긴다.
  - 정규시즌은 경기표·`simulatedDays`를 라운드 기준 새 날로 옮기고, 내 다음 경기 날을 넘지 않게 당긴다. 새로 경기날이 되면 낮부터 시작한다. 7라운드가 끝났으면 14일로 옮긴다.
  - 승급한 날·스토리 완료 날은 ×21에서 ×14로 다시 센다. 알 부화·탐험 귀환은 남은 일수를 그대로 둔다.
  - 새 세이브는 처음부터 플래그를 단다.
  - `healLeague`는 오늘까지 경기날 중 안 치른 CPU 경기가 남은 날을 돌린다. 14일이면 결승과 챔피언도 맞춘다.
- 검증:
  - 새 프로브: `season14-migration` 21 · `official-exp` 12 · `final-exp` 8 · `final-day14` 4 · `schedule-14`(여름 12 · 가을 9) 통과.
  - 고친 뒤 다시 돌린 프로브: `stale-final` · `league-heal` · `repair-final` · `league-autofix-load` · `league-match` · `league-sim` · `cpu-lineup` · `economy-parttime` · `parttime` · `sponsor` · `sponsor-day21` · `sponsor-regular-msg` 통과.
  - 이번 일과 관계없는 오래된 기대값도 정리했다: 외출 메뉴 '탐험', 없어진 순위표 안내 문구.
  - `typecheck` · `build` 통과.

## 2026-10-27 운영 탭 정리 · 일정표 프리시즌/정규시즌

- **운영 탭**: 6칸(그림 최대)이 꽉 차 있었다. 순위표·뉴스를 빼서 **HUD 왼쪽 아이콘**으로 옮겼다. 그림은 `자료/ui/순위표.webp`·`뉴스.webp`(→ `ui/home/standings.webp`·`news.webp`). 이제 운영은 포켓몬센터·목장·알 부화장·날짜 넘기기 4칸이다.
- **HUD 바로가기**: HUD 바로 왼쪽부터 일정·순위표·뉴스 순이다. 글자는 그림 **바로 밑**에 두꺼운 도트 글씨(흰 글자, 4px 남색 테두리)로 둔다. 그림 칸은 62px로 같게 하고, 달력만 조금 작게(안쪽 여백) 줄여 셋의 크기를 맞췄다. 일정은 스토리 가이드가 가리키는 `data-home-hud-calendar`를 유지하고, 새로 `data-home-hud-standings`·`data-home-hud-news`를 두었다(스토리 생성기 대상 목록에도 추가).
- **일정표**: 왼쪽 위 `SCHEDULE · 일정` 아래에 크게 **프리시즌**(봄·가을, 초록) / **정규시즌**(여름·겨울, 노랑)을 쓴다(`schedule.ts` `seasonPhase`). 가운데 `N년차 · 계절`·[나가기]·달력과 겹치지 않는다.
- 검증:
  - `probe/hud-shortcuts.setup.js` 14개 항목 통과(아이콘 3개 순서·HUD 왼쪽·글자 아래·테두리·그림·운영 4칸·순위표/뉴스/일정 열림·프리시즌·겹침 없음).
  - 캡처 `hud-shortcuts-farm.png`·`-spring.png`·`-summer.png`.
  - 다시 돌린 검사: `schedule-no-award` 2·`casino-day-lock` 5 통과.

## 2026-10-27 예전 리그 세이브: 결승이 일괄적으로 안 뜨고 승점이 어긋남

- **원인 1 (결승)**: 새 리그 시즌을 만들 때(`ensureLeagueSeason`) 경기표·순위표는 새로 만들었지만, **지난 시즌 결승(`league.final`)은 남겨 두었다.** 그래서 20일에 `ensureLeagueFinal`이 "결승이 이미 있다"며 넘어갔다. 리그를 한 번이라도 지난 유저는 다음 리그부터 결승이 생기지 않았다. `probe/stale-final.setup.js`로 재현했다(고치기 전 실패).
- **원인 2 (승점)**: CPU 경기는 승·패·승점·최근 전적을 함께 적는데, 내 경기 결과(직접 치름·부전패·예전 패배를 승리로 바꾼 보정)는 승점만 더하고 빼서 최근 전적과 어긋났다.
- **근본 수정** (모든 세이브에 자동, 맞는 세이브는 그대로):
  1. 새 리그 시즌에 지난 결승을 비운다. 결승 판정(`finalReady`·`ensureLeagueFinal`·`leagueFinalOf`)은 **그 시즌 결승만** 본다.
  2. 순위표의 근거를 경기 기록 하나로 했다. `src/app/leagueStandings.ts` `rebuildLeagueStandings`가 경기 기록에서 승·무·패·승점·최근 전적·직전 순위를 다시 계산한다. CPU 시뮬(`leagueSim.ts`)과 같은 규칙(`applyResult`)을 쓰고, 내 경기도 기록을 고친 뒤 다시 계산한다.
  3. 불러올 때 점검한다(`main.ts` `healLeague`). 순위표를 다시 계산하고, 리그 시즌 20~21일인데 이번 시즌 결승이 없으면 바로 만든다.
- **이미 다음 계절로 넘어간 유저**: 설정의 복구 코드 `final`로 복구한다. 더 지난 시즌 결승 기록이 남아 있어도 무시하도록 고쳤다.
- 검증:
  - `probe/league-heal.setup.js` 7개 항목 통과(맞는 순위표 그대로·어긋난 행 바로잡음·복구 코드가 옛 결승 무시·겨울 20일 예전 세이브를 불러오면 결승과 버튼·최근 전적 복구).
  - 다시 돌린 검사: `stale-final` 2·`final-day20` 2·`league-match` 20·`league-autofix-load` 4·`repair-final` 11·`cpu-series-squad` 11 모두 통과.

## 2026-10-26 레어코일·코코파스 천둥의돌 진화

- 레어코일에 천둥의돌을 지녀도 진화 표시가 뜨지 않았다. `ITEM_EVOLUTIONS.thunderstone`에 레어코일 → 자포코일, 코코파스 → 대코파스(8세대부터 천둥의돌)가 빠져 있었다. 둘을 더했다.
- **통신교환 도구 진화도 '지니면 진화'로 넣었다** (사용자 지시): 이 게임에는 교환이 없어서다.
  - 롱스톤·스라크(금속코트), 시드라(용의비늘), 폴리곤(업그레이드), 폴리곤2(괴상한패치), 코뿌리(프로텍터)
  - 에레브(에레키부스터), 마그마(마그마부스터), 미라몽(영계의천), 수륙챙이·야돈(왕의징표석), 가라르 야돈(가라두구팔찌 → 야도란 / 머리장식 → 야도킹)
  - 시간대 조건이 있는 것(`ITEM_EVOLUTION_PERIODS`): 포푸니 + 예리한손톱은 **밤**, 글라이거 + 예리한이빨은 **밤**, 히스이 포푸니 + 예리한손톱은 **낮·황혼**.
  - 상점: 진화에만 쓰는 도구(용의비늘·업그레이드·괴상한패치·프로텍터·에레키부스터·마그마부스터·영계의천·가라두구 둘)는 '진화' 탭으로 옮겼다. 배틀 효과도 있는 왕의징표석·금속코트·예리한손톱·예리한이빨은 '배틀' 탭에 그대로 둔다.
  - 검증: `probe/trade-item-evo.setup.js` 6개 항목 통과(14가지 진화·시간대 3종·기존 피카츄/윤겔라·상점 탭).
- 검증: `probe/magneton-thunderstone.setup.js` 3개 항목 통과(레어코일 → 자포코일·코코파스 → 대코파스 진화 알림, 도구 없으면 없음).

## 2026-10-26 복구 코드 'final' (놓친 리그 결승 되돌리기)

- **사정**: 한 유저가 리그를 직접 치를 수 없던 때부터 진행하다 중간에 패치를 받았다. 리그는 1위였지만 결승날 결승이 뜨지 않았고, 가을 1일로 넘어갔다. 지금 코드에서는 20일에 결승이 정상으로 뜬다(`probe/final-day20.setup.js` 2개 항목 통과). 그래서 열어 둔 창에서 예전 코드가 20일을 처리했다가 나중에 새 코드로 보정된 경우로 본다.
- **복구 코드**: 모든 세이브에 자동으로 돌지 않고, **설정 창의 '복구 코드' 칸에 `final`을 넣은 세이브에만** 적용된다. 확인 창을 거친 뒤 그 리그 시즌 20일 낮(결승날)로 날짜만 되돌리고 결승을 다시 짠다. 포켓몬·돈·가방은 그대로다.
- **안전장치** (`leagueFinal.ts` `repairMissedFinal`):
  - 지난 리그(여름·겨울) 기록이 있어야 한다.
  - 그 결승날이 지났어야 한다.
  - 내가 결승을 치르지 않았어야 한다(결승이 없거나, 나 없이 CPU끼리 치렀다).
  - 그 시즌 1·2위여야 한다.
  - 리그 시즌당 한 번만 쓸 수 있다(`repair:final:<시즌>`).
  - 아니면 이유만 알려 주고 아무것도 바꾸지 않는다.
- 검증:
  - `probe/repair-final.setup.js` 11개 항목 통과(다른 세이브는 그대로·1·2위 아님·결승 전·틀린 코드·여름 20일 낮으로·결승 다시 짬·진행 그대로·두 번째 거절·결승 버튼·HUD 여름 20일).
  - 설정 창 모양 `repair-final-ui.png`.

## 2026-10-26 지하 투기장 '최대치' 버튼

- 배팅 금액 `+` 버튼 바로 위에 **'최대치'** 버튼을 넣었다. 누르면 걸 수 있는 최대 금액(`maxBet`: 등급 한도와 가진 돈 중 작은 쪽, 500G 단위)이 된다. 이미 최대면 꺼진다. 줄 높이를 바꾸지 않으려고 위로 띄우고, 위 안내 글자와 겹치지 않게 간격을 22px 늘렸다.
- 검증: `probe/arena-max.setup.js` 5개 항목 통과(+ 바로 위·문구·최대 금액 2,000G·최대에서 꺼짐·내리면 다시 켜짐). 캡처 `arena-max.png`.

## 2026-10-26 승급해도 목장 땅이 안 넓어지던 버그 · 일정표 시상 지움

- **원인**: 목장 땅(`layout.field`)과 시점 범위는 목장을 **처음 만들 때의 등급**(`options.rank`)으로만 정해졌다. 승급해도 HUD 등급만 바뀌었다. 다시 불러오면 넓어졌지만, 같은 세션에서는 그대로였다.
- **수정**: `DevHomeScreen.setHudState`가 등급을 받으면 `applyPlayerRank`로 땅·시점 범위를 새 등급 범위로 바꾼다. 포켓몬을 새 땅 안으로 들이고, 목장 동물 자리도 다시 놓는다. 리그 결승 승급·스토리 승급 모두 `setHudState(hudStateOf(...))`를 거친다.
- **일정표**: 여름·겨울 마지막의 'ㅇㅇ리그 시상'(21일)을 지웠다. 이제 7라운드와 결승만 적는다.
- 검증: `probe/rank-field.setup.js` 6개 항목 통과(주니어 땅 오른쪽 끝 2358 → 슈퍼 2759, 시점 범위·걷기 경계·포켓몬 위치), `probe/schedule-no-award.setup.js` 2개 항목 통과.

## 2026-10-26 부상 랭크가 거꾸로 적용되던 버그

- **증상**: 부상(팔·다리·머리·몸통·등)은 그 능력치 -2랭크여야 하는데, 배틀에서는 **+2랭크(×2)**로 들어갔다. 다친 포켓몬이 오히려 세졌다.
- **원인**: `injuryStages`는 -2를 담아 넘기는데, `Pokemon.stat()`이 그것을 **빼서**(`stages - injury`) +2가 됐다. 이제 더한다.
- 허리 부상(전투 최대 HP ×0.8)은 원래 맞게 적용되고 있었다. 세이브 → 배틀(`pickOf` → `Game` → `Pokemon`)로 부상이 넘어가는 경로도 확인했다.
- 참고: 급소일 때 내 쪽 마이너스 랭크를 무시하는 규칙은 배틀 랭크만 보고, 부상 랭크는 그대로 적용된다(부상은 몸 상태라서). 천진 특성은 원래처럼 랭크를 모두 무시하므로 부상 랭크도 보지 않는다.
- 검증: `probe/injury-battle.setup.js` 5개 항목 통과(리자몽 Lv.50: 공격 ×0.5, 스피드 ×0.5, 방어 그대로, 최대 HP ×0.8, 공격 랭크 +1과 합쳐 ×0.66). 고치기 전에는 공격·스피드가 ×2로 나왔다.

## 2026-10-26 탐험 '동료 모집' · 트레이닝 기본 선택 해제 · 여러 마리 결과

- **동료 모집** (탐험 업그레이드 `수분 보충` 자리): "탐험에 보낼 수 있는 포켓몬의 수를 늘립니다." Lv.0 기본값, Lv.1 +1 (10,000G), Lv.2 +2 (20,000G).
  - 질문에 답이 없어 추천안대로 했다. **동시에 여러 탐험**을 따로 보낸다(각자 난이도·귀환일·보상).
  - 세이브는 `career.explorations[]`에 둔다. 예전 `exploration` 하나도 `explorationsOf`가 읽는다.
  - 목장: 탐험 나간 포켓몬은 모두 지도에서 빠지고, 오른쪽에 **마리마다 초상화 아이콘**이 뜬다. 같은 날 여러 마리가 돌아오면 귀환 팝업을 차례로 띄운다. 꽉 차면 `외출 > 탐험` 칸이 잠긴다.
  - `수분 보충`은 없앴다. 탐험 피로도는 늘 +20이다. **산 세이브는 불러올 때 산 단계만큼(5,000/15,000/30,000G) 한 번 돌려주고** 목장에서 알린다(`refundWaterUpgrade`).
  - 탐험 업그레이드 판에서 `냄새 탐지` 레벨이 늘 0으로 보이던 것도 고쳤다.
- **트레이닝**: 처음 열 때 1번 포켓몬이 골라져 있던 것을 없앴다. 아무도 고르지 않은 상태로 시작한다.
- **여러 마리 훈련 결과**: 아래 결과 목록이 30px로 눌려 스크롤해야 보였다. 이제 **줄마다 그 포켓몬의 등급·노력치·날씨 표시를 줄 위에 얹고**, 아래 목록은 없앴다.
- 검증:
  - `probe/explore-party.setup.js` 14개 항목 통과(업그레이드 정의·수용량·피로도 20·예전 세이브 읽기·환불 15,000G·구매·2마리 동시·메뉴 잠금·지도에서 빠짐·아이콘 2개·팝업·둘 다 귀환).
  - `probe/explore-away.setup.js` 7개 항목 다시 통과(새 구조에 맞춤).
  - `probe/training-multi-result.setup.js` 6개 항목 통과(처음 선택 없음·3마리 결과가 줄 안·스크롤 없음). 캡처 `training-multi-result.png`.

## 2026-10-26 기술 변경: 기술머신 전용 기술은 다시 못 넣음

- 포켓몬 목록 `기술 변경`은 배웠던 기술(`learnedMoves`)이면 무엇이든 다시 넣을 수 있었다. 이제 **기술머신으로만 배울 수 있는 기술**(그 종의 배울 수 있는 기술 목록에 있지만 지금 레벨까지의 레벨업 기술에는 없음)은 기술 칸에서 빠지면 다시 넣을 수 없다. 다시 넣으려면 기술머신을 또 써야 한다.
  - 지금 기술 칸에 있는 기술은 그대로 두거나 순서를 바꿀 수 있다. 목록에 없는 기술(스토리·대여로 받은 기술 등)은 그대로 다시 넣을 수 있다.
  - 칩은 회색 점선에 `· 기술머신` 표시가 붙고, 눌러도 들어가지 않는다. 저장(`setOwnedMoves`)에서도 막는다.
- 코드: `src/app/moveEdit.ts` `isTmOnlyMove`·`relearnableMoves`, `pokemonListScreen.ts`·`.css`.
- 검증: `probe/tm-relearn.setup.js` 8개 항목 통과(파이리 Lv.20: 드래곤클로 막힘·할퀴기는 다시 넣기 가능·칸에 있는 기술머신 기술은 유지·저장 거부·칩 비활성·클릭 무시). 캡처 `tm-relearn.png`.

## 2026-10-26 구르기·아이스볼 간격·PP

- **원인**: 구르기·아이스볼은 역린류 되풀이를 그대로 써서 **1초(60틱)마다** 저절로 나갔고, PP는 첫 타에만 썼다. 위력이 2배씩 늘어나는 기술이라 너무 강했다.
- **수정** (`RepeatDef.paced`, `pokemon.ts` `startMove`·타격·`endMove`):
  - 되풀이는 **구애스카프를 든 포켓몬이 같은 기술을 다시 쓰는 간격**으로 나간다. 다음 타는 "공통 쿨타임(72틱 ±)"과 "구애 고정으로 절반이 된 기술 쿨타임(구르기 300 → 150틱)" 중 늦게 끝나는 쪽에 나간다.
  - **타격마다 PP 1**을 쓴다. PP가 떨어지면 남은 되풀이 없이 끝난다(그 뒤는 발버둥).
  - 기술 설명(`moveDescription`)에 이 규칙을 적었다.
- 검증: `probe/rollout-pace.setup.js` 5개 항목 통과. 꼬마돌 Lv.50의 시퀀스 안 간격이 **168틱**(예전 60), PP는 20→19→…→15, PP 2에서 시작하면 2타 뒤 끝나고 발버둥, 설명 문구도 확인했다.

## 2026-10-26 센터 회복 목록 스크롤 · 여러 마리 훈련 스프라이트

- **센터 회복 목록**: 포켓몬을 누르면 화면 전체를 다시 그리면서 목록이 맨 위로 튀었다. 같은 단계를 다시 그릴 때는 `.center-list`의 `scrollTop`을 이어 간다(`centerScreen.ts` `renderedPhase`).
- **여러 마리 훈련**: 줄마다 정지된 초상화였다. 이제 한 마리 훈련처럼 **도트 스프라이트(Idle, 샌드백 쪽인 오른쪽을 봄)**로 보인다.
  - 스토리 카드의 `frontSpriteEl`에 `row`(방향 줄)와 `fitHeight` 옵션을 더해 같이 쓴다. CSS는 `src/ui/story/frontSprite.css`로 옮겼다.
- 검증: `probe/center-scroll-team-sprite.setup.js` 7개 항목 통과(스크롤 892 유지·선택 표시, 2마리 줄 모두 스프라이트·오른쪽·줄 안). 캡처 `center-scroll-team-sprite.png`.

## 2026-10-26 정규 리그 경기 (버튼이 안 뜨던 버그)

- **원인**: 경기 버튼(`refreshMatchDay`)은 친선전과 리그 결승만 알았다. 내 정규 리그 7경기(여름·겨울 2·4·6·9·11·13·16일)는 **직접 치르는 흐름이 아예 없었고**, 20일에 `simulatePlayerSeason`이 레벨 비교로 자동 처리했다.
- **수정** (`src/app/leagueMatch.ts`, `main.ts` `openLeagueMatch`·`startLeagueMatch`·`finishLeagueMatchFlow`):
  - 리그 날 낮·황혼에 홈 오른쪽 아래에 **'주니어 리그 1차전' 버튼**이 뜨고, 훈련·배틀·외출 탭과 포켓몬센터·날짜 넘기기가 잠긴다(친선전과 같다).
  - 출전 화면은 결승과 같은 화면이다. **3판 2선**, 판마다 이번 리그 시즌 스쿼드(결승과 공유) 중 1~3마리가 나간다. CPU는 1판에 레벨 높은 3마리를 내고, 진 판 다음에는 카운터로 다시 고른다.
  - 시리즈가 끝나면 순위표(승 3·무 1), **승리 1,000G**, 회복·친밀도·피로도가 적용되고, 그날 저녁까지 진행한다. 출전 화면에서 기권하면 남은 판은 패배다.
  - **치르지 못한 경기는 부전패**다. 날짜가 바뀔 때 지난 경기를 적고, 20일 결승을 만들기 전에도 한 번 더 적는다. `simulatePlayerSeason`은 지웠다.
- **예전 세이브 보정** (`migrateAutoLeagueLosses`, 세이브마다 한 번, 플래그 `leagueAutoLossFix:v1`): 불러올 때 이번 리그 시즌의 내 진(비긴) 경기와, 버튼이 없어 못 치른 지난 경기를 **승리**로 고친다. 상대 기록도 뒤집는다. 20일 이전이거나 20일 당일에 아직 치르지 않은 결승(또는 나 없이 자동으로 끝난 결승)은 고친 순위로 다시 짠다. 시상(21일) 뒤면 결승은 그대로 둔다.
- 검증:
  - `probe/league-match.setup.js` 20개 항목 통과(오늘 경기·밤/다른 날 없음·부전패·보정·실제 화면 버튼/잠금/3칸/중간 복귀/결과/순위·1,000G·저녁·버튼 숨김).
  - `probe/league-autofix-load.setup.js` 4개 항목 통과(20일 전패 + CPU 결승 끝난 세이브 → 7승, 내가 결승, 결승 버튼).

## 2026-10-26 훈련 > 연구소 (특성·성격 변경)

- 홈 메뉴 `훈련 > 연구소`. 탐험과 같은 세로 카드 2장이 나온다. 그림은 `자료/ui/연구소/특성.webp`·`성격.webp`이고, `copy-assets`가 `ui/lab/ability.webp`·`nature.webp`로 복사한다.
  - **특성 변경 3,000G**: 특성을 랜덤으로 바꾼다. 후보는 그 종의 특성 전부(숨겨진 특성 포함)에서 지금 특성을 뺀 것이다. 특성이 하나뿐인 종은 고를 수 없다(`바꿀 수 있는 특성이 없음`).
  - **성격 변경 500G**: 25가지 성격 중 지금과 다른 것으로 바꾼다.
- 대상은 목장(파티) 포켓몬이다. 탐험 중인 포켓몬과 돈이 모자랄 때는 고를 수 없다. 고르면 확인 창이 뜨고, 바꾸면 결과 팝업이 뜬다("파이리의 특성이 바뀌었다! 맹화 → 선파워").
- **턴은 쓰지 않는다.** 돈은 바로 HUD에 반영되고, 목장 포켓몬도 다시 세운다.
- 코드: `src/app/lab.ts`(`useLab`·`labBlockReason`), `src/ui/labScreen.ts`·`.css`(탐험 화면 CSS를 재사용), `main.ts` `openLab`, `homeMenu.ts`.
- 참고: 경기일 낮·황혼에는 `훈련` 탭 전체가 잠기는 기존 규칙(`MATCH_BLOCKED_MENUS`) 때문에 연구소도 그때는 열 수 없다.
- 검증: `probe/lab.setup.js` 13개 항목 통과(메뉴·카드 2장·그림·특성 1개 종 막힘·특성 변경·3,000G·HUD·턴 그대로·돈 부족 막힘·성격 변경·500G·목장 반영·60번 연속 늘 다른 값). 캡처 `lab-cards.png`.

## 2026-10-26 훈련 업그레이드 HUD 돈 · 카지노 하루 잠금

- **훈련 업그레이드 HUD 돈**: 훈련 화면의 `onSave`만 `setHudState`를 부르지 않아서, 업그레이드를 사도 오른쪽 위 돈이 사기 전 값으로 남았다. 고친 뒤 `probe/upgrade-hud-money.setup.js`로 배틀·탐험·센터·알 부화장·아르바이트·훈련 6곳에서 업그레이드를 사고 HUD 돈 = 세이브 돈임을 확인했다(12개 항목 통과).
- **카지노 하루 잠금**: 카지노를 이용한 날(`player.casinoDay` = 오늘)은 `외출 > 카지노` 칸이 **흑백**이 되고, 눌러도 반응하지 않는다. 마우스를 올리면 "카지노는 하루에 한 번만 이용할 수 있습니다. 내일 다시 오세요."가 뜬다. 다음 날 풀린다.
  - `HomeMenu.setItemDisabled`가 클래스 `is-day-locked`을 붙인다. 파란 상자가 메뉴 판 그림이라서, 칸보다 넓은 `::before`에 `backdrop-filter: grayscale(1)`를 깔아 상자 전체를 흑백으로 만든다.
  - `main.ts`: `refreshExplorationLock`의 이름을 `refreshMenuLocks`로 바꾸고 카지노 잠금을 넣었다. 목장이 다시 보일 때와 판돈을 건 직후에도 부른다.
  - 검증: `probe/casino-day-lock.setup.js` 5개 항목 통과(실제 투기장 이용 → 잠김·흑백·클릭 무시·다음 날 가능). 캡처 `casino-day-lock.png`.

## 2026-10-26 다전제 CPU 스쿼드 조정 (친선전 3판 2선 · 리그 결승 5판 3선)

- 사용자 결정:
  - 적용 범위는 친선전과 리그 결승이다. 스토리 다전제는 생성기에서 정한 팀 그대로 둔다.
  - CPU가 지면 상성 카운터로 다시 고르고, 이기면(또는 비기면) 그대로 둔다.
  - 플레이어에게는 알리지 않는다.
- `src/app/cpuSeriesSquad.ts` `cpuSeriesSquad`: 시리즈 기록(판 결과 + 그 판 내 출전 id)으로 1판부터 다시 계산한다. 따로 저장하지 않는다.
  - 1판은 지금 규칙 그대로다(친선전 = 레벨 높은 3마리, 결승 = 로스터 앞 3마리).
  - CPU가 진 판(플레이어 `W`) 다음에는 6마리 중 **방금 내 출전 포켓몬들을 상대로 상성 점수가 높은 3마리**를 고른다. 점수는 (내 공격 상성 − 상대 공격 상성)의 합이고, 레벨이 낮으면 감점한다(1레벨당 0.3 × 상대 수).
  - 선봉은 내 선봉에게 가장 강한 포켓몬이다.
  - 기권으로 기록된 판(출전 없음)은 바꾸지 않는다.
- 연결: `main.ts` `startFriendly`(`friendlyFoes(..., members)`)와 결승 시작(`finalMembers`)에 `seriesHistory`를 넣었다.
- 검증: `probe/cpu-series-squad.setup.js` 11개 항목 통과. 불꽃 3마리에 지면 꼬마돌·꼬부기·구구(선봉 꼬마돌), 다시 물 3마리에 지면 이상해씨·피카츄·구구, Lv.5 꼬마돌은 제외됨 등을 확인했다. 실제 친선전·결승 시리즈를 끝까지 돌려 보지는 않았다.

## 2026-10-26 기술머신 창 기술 툴팁

- 가방 기술머신 사용 창(`src/ui/consumablePanel.ts`)의 **가르칠 기술 목록**과 **교체할 기술(4칸일 때)**에 마우스를 올리면 정보창과 같은 기술 설명 툴팁(`attachMoveTooltip`)이 뜬다.
- 검증: `probe/tm-tooltip.setup.js` 6개 항목 통과(툴팁 내용·화면 안·창보다 위·떼면 닫힘·클릭 뒤 닫힘·교체 칸).
- **레벨업 기술 배우기 창**(`src/ui/moveLearnPanel.ts`): 기술 칸이 가득 차 잊을 기술을 고를 때, 그 4칸에도 같은 툴팁이 뜬다. 새 기술은 원래 카드에 설명이 다 나와서 그대로 뒀다. 검증: `probe/learn-tooltip.setup.js` 6개 항목 통과.

## 2026-10-26 탐험 나간 포켓몬은 목장에 없음

- 탐험 중인 포켓몬(`career.exploration.monId`)은 목장 지도에 세우지 않는다. `DevHomeOptions.exploringOf`가 판단하고, `refreshPartners`·처음 파티 모두 거른다.
- 대신 오른쪽 알림 줄(별·전구·반창고 위)에 **그 포켓몬의 초상화 아이콘**이 뜬다(`HomeAlerts.setExploring`). 누르면 초상화와 함께 **"'이브이'는 탐험중입니다. 남은 일수: n"** 팝업이 뜬다(받침에 맞춰 은/는).
- 남은 일수는 `explorationDaysLeft`(= 귀환일 - 오늘, 최소 1)로 센다. 날짜가 바뀌어 탐험에서 돌아오면 `refreshPartners`로 다시 목장에 세운다.
- 검증: `probe/explore-away.setup.js` 7개 항목 통과. 보내기 전 2마리·아이콘 없음, 외출 > 탐험으로 실제로 보낸 뒤 지도에서 빠짐·초상화 아이콘, 팝업 문구·초상화를 확인했다. 캡처 `explore-away.png`.

## 2026-10-26 기술 설명 툴팁이 화면 밖으로 잘림

- **원인**: 게임 `body`(1280×720)는 `--app-scale`로 확대·축소되고, `position: fixed`인 툴팁은 그 body 기준 CSS px에 놓인다. 그런데 `moveTooltip.ts`가 위치를 창 px(`getBoundingClientRect`·`window.innerWidth`)로 계산해서, 창이 1280보다 크면 오른쪽 기술의 툴팁이 게임 화면 밖으로 나가 잘렸다(포켓몬 목록·홈 정보창 공통).
- **수정**: 창 좌표를 body 기준으로 되돌린 뒤(`appScale()`) body 크기 안으로 가로·세로 모두 가둔다.
- 검증: `probe/move-tip-edge.setup.js`를 창 1920×1080(배율 1.43)과 1280×720에서 돌렸다. 기술 4칸 모두 툴팁이 게임 화면 안, 자기 칸 근처에 뜨는 것을 확인했다(`allInsideGame`·`nearItsRow`).

## 2026-10-26 스타팅 고르기 개편 (카드 3장)

- 캐릭터·이름을 정한 뒤 스타팅 화면은 먼저 **세로 카드 3장**(탐험 카드 모양, 이름은 그림 밑)을 보여 준다. 그림은 `자료/ui/starting`에서 `copy-assets`가 `ui/starting/`로 복사한다(`original.webp.webp` → `original.webp`).
  - **브레이브 스타팅**(`bravecard.webp`): 가라르 파오리(`0083-0001`)·티고라스(`0696`)·멍파치(`0835`) 중 하나. 큰 세로 카드로 보인다.
  - **오리지널 스타팅**(`original.webp`): 원래 목록 1~9세대 27마리에 피카츄(`0025`, 맨 밑 가운데)를 더했다. '운명의 포켓몬' 칸은 뺐다.
  - **운명의 스타팅**(`unknowncard.png`, 68×56 도트라 3배로 키움): 원래 경고창을 띄우고 무작위로 한 마리를 준다. 아니오를 누르면 카드 화면에 그대로 남는다.
  - 목록 화면은 왼쪽 아래 `[뒤로]`나 Esc를 누르면 카드 화면으로 돌아간다. 고른 뒤 받기 연출과 `다음으로` → 전투 튜토리얼은 그대로다.
- 코드: `src/ui/starterScreen.ts`(`BRAVE_STARTERS`·`ORIGINAL_EXTRA`·`chooseMode`)·`.css`, `src/main.ts`(카드 그림·초상화 미리 받기).
- 검증: `probe/starter-modes.setup.js` 15개 항목 통과. 카드 3장·이름 위치·그림 로드, 브레이브 3마리, 뒤로/Esc, 오리지널 28마리, 운명 경고창·취소, 멍파치 확정 → 받기 → 튜토리얼 시작·세이브를 확인했다. 캡처 `starter-modes-modes.png`·`-brave.png`·`-original.png`.

## 2026-10-26 기절 순간 항복 → 배틀 화면에 갇힘

- **원인**: 포켓몬이 쓰러지면 `Game`이 `phase = 'replace'`(다음 포켓몬 고르기)로 들어간다. 이 단계에서 `step()`은 `stepReplace()`만 부르고 바로 돌아가므로, 맨 아래 끝 처리(`overTicks` → `onFinish`)에 닿지 않는다. 그 사이 항복하면 `over = true`만 켜지고, 교체 UI는 `game.over`라서 막히며, 배틀도 끝나지 않았다.
- **수정** (`src/game/game.ts`):
  - `surrender()`가 replace 단계였으면 교체 대기(`phase`·`pending`·`choice`·`standby`)를 푼다.
  - `step()`은 끝난 배틀이면 replace 단계로 들어가지 않는다.
- 검증: `probe/faint-surrender.setup.js` 5개 항목 통과. 직접 조작·자동 선출 끔 팀으로 기절시켜 replace 단계에 들어간 뒤, 항복 버튼과 확인을 눌러 `onFinish`가 한 번 불리는 것을 확인했다.

## 2026-10-26 메가스톤 친밀도 안내

- 메가스톤 92종의 설명(`koDesc`, 상점·가방·지닌 도구 목록) 끝에 **"친밀도 200이상인 포켓몬만 사용할 수 있습니다."**를 붙였다(`src/game/data.ts` `MEGA_FRIENDSHIP_NOTE`). 배틀 도구 설명(`megaStoneText`)도 같은 문구로 바꿨다.
- 친밀도와 상관없이 지니게 할 수 있다. 메가진화는 `main.ts megaOf`가 친밀도 200 이상일 때만 허용한다. 친밀도 값이 없는 옛 세이브 개체는 그동안 이 판정을 건너뛰었는데, 이제 `pickOf`가 0으로 넘겨서 막힌다.
- 검증: `probe/mega-friendship.setup.js` 7개 항목 통과. 199는 메가진화 없음, 200은 메가리자몽X, 친밀도 없음은 막힘을 확인했다. 개발 훅 `__pbl.megaOfOwned`을 추가했다.

## 2026-10-26 상점 '시설' 탭 · 건축 모드(망치)

- **상점**: 홈 메뉴 `상점 > 시설`(도구와 따로 열리는 화면, 탭 줄 없음)에서 울타리를 판다. `상점 > 도구`에는 시설 탭이 없다. 소형 1,000G · 중형 3,000G · 대형 5,000G (`src/app/facilityItems.ts`의 `FENCE_PRICES`, `item_prices.json`에 값이 있으면 그쪽이 우선). 카드에는 등급 대신 `보유 N`. 탐험 보상 후보에서는 뺐다.
- **가방**: `시설` 탭. 반값에 팔 수만 있고(지니게 하기 없음), `equipInventoryItem`도 시설·알을 거부한다.
- **건축 모드**: 홈 왼쪽 위 톱니바퀴 아래 망치 `ui/home/hammer.webp`(`자료/ui/hammer.webp`를 `copy-assets`가 복사)를 누르면 망치 오른쪽에 판이 열린다(가방 아이콘은 망치 바로 아래로 내렸다). 판에는 가진 울타리(크기별 보유 수), 재질 12종(설치할 때 무료로 고름), `[설치] [이동] [철거] [닫기]`가 있다.
  - 설치/이동/철거를 고르면 **판은 숨고 위쪽 가운데에 얇은 띠만 남는다**. 띠에는 하는 일과 `[돌아가기]`가 보이고, 우클릭·Esc·`[돌아가기]`를 누르면 판으로 돌아간다. 판에서 Esc나 `[닫기]`를 누르면 건축 모드가 끝난다.
  - 설치하면 가방에서 하나 빠지고 `career.facilities.placed`에 들어간다. 철거하면 가방으로 돌아온다(되돌리기 알림 없음).
  - 등급별 기본 울타리(`home_layout.json` structures)는 옮기거나 철거할 수 없고, 플레이어 목장은 `home_layout`에 쓰지 않는다.
  - 상점에서 사거나 가방에서 팔면 목장의 보유 수가 바로 바뀐다(`setPlayerFacilities`).
- 코드: `src/app/farmFacilities.ts`(세이브 규칙), `src/ui/playerBuildPanel.ts`·`.css`, `src/ui/devHomeScreen.ts`(`createPlayerBuild`·`startBuildAction`·`leaveBuildAction`·`playerPlace`·`playerRemove`), `src/main.ts`(`facilityStateOf`·`onFacilityChange`).
- 검증: `probe/farm-build.setup.js` 22개 항목 통과(상점 탭 목록 확인용 선택자는 이 기록 뒤에 고침). 구매·가방 판매·망치·판 숨김/띠·설치·Esc 복귀·이동·기본 울타리 보호·철거·`home_layout` 미변경을 확인했다. 캡처 `farm-build.png`(설치 중), `farm-build-panel.png`(판).

## 2026-10-26 스토리 '한 번만' · 세이브 초기화

- **증상**: 스토리 생성기에서 '한 번만'으로 둔 스토리가 세이브 초기화 뒤 다시 뜨지 않음.
- **원인**: 완료 기록은 `career.story.done`에 있는데, 로그인 사용자의 초기화에서 `SyncedCareerStore.delete`가 **클라우드 삭제 오류를 로그만 남기고 넘어갔다**. 다음 로그인의 `sync()`는 로컬이 없고 클라우드에 옛 세이브가 있으면 **그대로 복원**하므로, once 스토리 `done`이 되살아났다.
- **수정**: 초기화 표시 `localStorage['pbl.save-reset-pending']`를 두고, 표시가 있으면 `sync()`가 **클라우드 복원을 건너뛰고 remote 삭제를 재시도한 뒤 null**을 반환한다. 새 세이브 저장 시 표시를 지운다. `createCareer`는 `story: { active: null, done: {} }`로 시작한다.
- 검증: `story-reset` 9(새 세이브 비어 있음·once 발동/완료 차단·초기화 후 재발동·클라우드 복원 차단·표시 유지/해제·정상 복원), `typecheck`·`build`. 캡처 `story-reset.png`.

## 2026-10-25 전투 HUD 정리 · BGM 단일 재생

- **조작 안내 제거**: 배틀 화면 타이머 아래에 그리던 흰색 안내 문구(`교체: 옆줄 아이콘을…`, `R 다시 시작…`, F1 카메라 정보)를 `renderer.ts`에서 전부 삭제했다. 해당 그리기 코드·`HELP_Y`·`drawCameraInfo`도 없앴다.
- **교체 실습 안내**: "N번 벤치의 ㅇㅇ을/를 **맵(필드)에 끌어다 놓아** 교체하세요."로 바꿨다. 교체가 감지되면 **3초 대기 없이 즉시** 전투를 재개한다(`tutorialHold = false`, 성공 배너 제거). probe `resumedAfterSwitch`·`noTutorialHint`.
- **교체 링 가시성**: 링 위 시간초/문구에 `-webkit-text-stroke: 3u #000` + `paint-order: stroke fill`로 검정 테두리를 둘렀다(`#stage .strip-cd-text`).
- **작전명 표시 제거**: 기술 패널 윗줄에서 `〔붙어서〕`처럼 특성 옆에 붙던 작전명을 없앴다(`movePanel`의 `headKey`·`tail`). 발버둥 안내(`PP 없음 (발버둥)`)만 남는다.
- **VS 승리 보상 제거**: 친선전 VS 하단 오른쪽의 `승리 보상 1,000 G` 표시를 삭제했다. `FriendlyScreen` 공용이라 **튜토리얼·친선전·리그·결승** 모두 적용된다(가운데 출전 버튼 자리는 빈 칸으로 유지).
- **항복 버튼**: 오른쪽 사이드바 위쪽 빈 자리(`top:132px`, 오른쪽 끝)로 올리고 **100×44px·18px**로 키웠다. 튜토리얼 배틀에서는 기존대로 숨긴다.
- **일요일 잠금**: `HOLIDAY_BLOCKED_MENUS`에 `battle`을 추가해 일요일에는 **배틀·외출 탭이 모두 흑백 잠금**된다. 눌렀을 때 팝업 제목·본문을 `일요일에는 배틀과 외출을 할 수 없습니다!`로 바꿨다.
- **BGM 단일 재생**: `sound.playBgm`이 새 요청 때 이전 곡을 **무조건 즉시 pause**하고, `bgmToken`으로 늦게 도착한 이전 요청이 새 곡을 덮지 않게 했다. 새 카테고리에 파일이 없으면 이전 곡을 멈춘 채 **침묵**한다(이전 BGM이 계속 나던 홈/프리배틀 버그 수정). `stopBgm`도 토큰을 올린다.
- 검증: `tutorial-battle` 23(끌어다 놓기 안내·즉시 재개·검정 테두리 포함) · `tutorial-pick` 18(승리 보상 없음) · `find-tactics-label` 5(작전명 없음·항복 위치/크기) · `holiday-block` 7(배틀·외출 잠금·문구) · `bgm-single` 5(동시 재생 ≤1·이전 곡 pause·새 요청·파일 없음이면 침묵) · `typecheck`·`build`. 캡처 `tutorial-practice.png`(안내문 제거·검정 테두리)·`tutorial-pick.png`(보상 제거)·`holiday-block.png`·`bgm-single.png`.

## 2026-10-25 변화기 효과음 통일

- `SOUND_CATEGORIES`에 SFX **`변화기`**(id `status`)를 신설했다. 개발자 모드 `효과음 (SFX)` 탭에 카드가 생기고, 기본은 파일이 없어 **무음**이다(manifest에 `sfx:status` 없음).
- `sound.playMoveSfx(type, category)`가 `category === 'Status'`면 **타입과 무관하게 `playSfx('status')` 하나**만 쓴다. 배틀 시작 콜백이 기술의 `category`를 넘긴다.
- 검증: `status-sfx` 5(카테고리 존재·기술효과음 탭에 없음·기본 무음·상태 기술 단일 사운드·타입 기술 비변화기), `typecheck`·`build`.

## 2026-10-25 배틀 교체 쿨타임 링형

- 기존 사이드바 맨 아래의 `교체` 10px + 6px 바 + 12px 초를 **58px 원형 링**으로 바꿨다. 사이드바 폭 100px 안에서 링은 84px 칸 가운데, 아래쪽에 놓인다.
- 남은 초(`4.6초`)는 **링 위에 19px**로 표시한다. `교체 가능`이면 같은 자리에 **15px 금색 텍스트**, 링은 초록으로 가득 찬다. `교체 불가`는 빨간 링·빨간 텍스트, `고르세요`는 기존처럼 표시한다.
- `src/ui/teamBar.ts`가 채움 비율을 `--cd`(0~100)로도 넘기고, `index.html`의 `#stage .strip-cooldown` 규칙이 `conic-gradient` 링을 그린다. 기존 `strip-cd-fill` 높이 바는 링 모드에서 숨긴다.
- 검증: 왼쪽 4.6초·오른쪽 교체 가능 상태를 한 화면에 캡처. 링 58×58, 텍스트 19px, 텍스트가 링 위, 사이드바(100px) 안, 준비 텍스트 금색(`rgb(245,196,81)`) 확인. `typecheck`·`build` 통과.
- 캡처: `switch-hud-ring.png`(최종), `switch-hud-b.png`(링 후보), `switch-hud-c.png`(배너 후보). 후보 스크립트 `switch-hud-ring.setup.js`.

## 2026-10-25 개체별 작전 (커리어) · 선택 화면 [작전] 버튼

- **세이브**: `OwnedPokemon.tactics?: Tactics` 추가. `normalizeOwned()`가 없거나 잘못된 값을 `맡김·맡김·보통`으로 보정하므로 옛 세이브도 그대로 열린다. `src/shared/types.ts`·`src/game/tactics.ts`·`src/app/career.ts`.
- **포켓몬 목록**: 상세 버튼 줄에 `작전` 추가 → `TacticsForm`(3축 버튼·선택지 설명·기본값·저장) 모달. 저장은 `setOwnedTactics()`가 `OwnedPokemon.tactics`에 남기고, 상세에 `작전: 붙어서 · 큰 기술 · 신중` 요약을 보여 준다. `src/app/tacticsEdit.ts`·`src/ui/tacticsForm.ts`·`src/ui/pokemonListScreen.ts`·`src/main.ts`.
- **모든 배틀 적용**: `buildOfOwned()`가 `mon.tactics`를 `Build.tactics`로 넘기고, 커리어 배틀은 `main.ts`의 `pickOf()` 한 곳을 거치므로 프리배틀·친선전·타이틀매치·리그 결승에 자동 적용된다. 기본값이면 예전 AI와 똑같이 움직인다.
- **개발 선택 화면**: `pick-card` 오른쪽 끝에 `[작전]` 버튼(`.pick-tactics-button`)을 추가했다. 누르면 아래 작전 탭으로 이동한다. 작전은 그 팀원의 `Build.tactics`에 남아 **탭·포켓몬을 바꿔도, 배틀을 시작해도 유지**된다. `src/ui/selectScreen.ts`·`index.html`.
- **프리배틀·타이틀매치·친선전/리그 출전 화면**: 각 포켓몬 카드 안 오른쪽 끝에 `[작전]`을 넣었다(카드가 `<div role=button>`). 누르면 공용 `.tactics-dialog` 팝업이 열리고, 저장하면 `OwnedPokemon.tactics`에 남아 다음에도 유지된다. 텍스트 영역은 버튼 폭만큼 줄어들며 말줄임되어 겹치지 않는다. `src/ui/tacticsDialog.ts`·`battleLobby.ts`·`titleMatchScreen.ts`·`friendlyScreen.ts`.
- **친선전/리그 화면 레이아웃 (2026-10-25)**: 트레이너 프로필을 화면 끝(왼쪽 20px·오른쪽 20px)에 88px로 키우고 이름을 아이콘 옆에 30px로 표시. 카드의 `[작전]`은 초상화 왼쪽 아래. 하단은 `나가기`를 빼고 게이지+`스쿼드 바꾸기`를 왼쪽 400px 카드 폭에 맞췄다(게이지 글자 12px). `오늘 출전할 수 있습니다` 성공 문구는 숨기고, 리그 이름 중복(`주니어 리그 리그`)을 고쳤다.
- 검증: `career-tactics` 11 · `select-tactics-button` 13 · `free-battle-tactics` 14 · `title-tactics` 11 · `friendly-screen` 39 · `typecheck`·`build`. 캡처 `career-tactics.png`, `select-tactics-button.png`, `free-battle-tactics.png`, `title-tactics.png`, `friendly-screen.png`.

## 2026-10-25 HUD 바로가기 · 운영 메뉴에서 일정 제거

- **가방 바로가기**: 왼쪽 위 설정 톱니바퀴(54px) 아래 10px, 가운데 맞춤으로 `backpack2.webp` 48px 아이콘을 두고, 누르면 가방(`.bag-overlay`)이 열린다. `src/ui/devHomeScreen.ts` `createHudShortcuts`.
- **일정 아이콘**: HUD 왼쪽에 `calander.webp`를 두고 달력의 흰 부분에 `일정` 글자(17px)를 얹었다. 누르면 기존 21일 달력(`ScheduleScreen`)이 열린다.
- **운영 메뉴**: `일정`을 빼서 5칸(순위표·뉴스·포켓몬센터·목장·알 부화장)이 됐고 패널은 `expanded_5`를 쓴다. `src/ui/homeMenu.ts`.
- 두 아이콘은 **플레이어 목장에만** 만든다(개발 홈은 커리어 세이브가 없어 열 대상이 없다).
- 검증: `hud-shortcuts` 13 · `home-menu` 23 · `manage-hatchery-split` 8(5칸·일정 없음·`expanded_5`), `typecheck`·`build`. 캡처 `hud-shortcuts.png`, `home-menu.png`, `manage-hatchery-split.png`.

## 2026-10-25 버그 수정

- **탐험 정보창**: 카드의 `overflow:hidden`에 물음표 툴팁이 잘리던 문제를 고쳤다. 카드를 넘쳐 표시하고, 클릭·Enter로 고정/해제, 바깥 클릭·Esc·포커스 이동 시 닫힌다. `exploration-tooltip-final.png`.
- **목장 생산 말풍선**: 말풍선을 가축 DOM 밖 전용 레이어(`z-index:100000`)로 옮겨 울타리·다른 포켓몬 위에 보이게 했다. `pointerdown preventDefault`를 제거해 실제 클릭으로 수령된다. `ranch-home-final.png`.
- **가방**: 1200×690으로 확대하고 설명을 14px 줄바꿈(말줄임 제거)으로 표시. 상단 카테고리 탭은 40px 높이·17px 글자로 키웠다. 기본 탭을 `모두`, 정렬을 `최신순`으로 두어 최근에 들어온 아이템부터 바로 보인다. `bag-all-recent-final.png`.
- **포켓몬 정보**: `hospitalTurns > 0`이면 이름 옆에 분홍 `입원중` 태그. `mon-info-hospital-final.png`.
- **사파리 초상화**: 스프라이트 로드 실패 Promise가 `artCache`에 null로 남아 이후에도 초상화로 굳던 경로를 고쳤다. 실패 시 캐시를 지우고 3회(짧은 간격) + 2회(0.9/1.8초) 재시도하며, 끝까지 실패할 때만 초상화를 쓴다. 치코리타·지그제구리 포함 예시 로드는 정상, 현재 사파리 5마리 화면 fallback 0. `safari-sprite-fallback-final.png`.
- **친선전 잠금**: 일요일→월요일처럼 턴이 넘어간 직후 `refreshMatchDay()`를 호출해, 다른 탭에 다녀오지 않아도 외출 잠금이 즉시 풀린다. `friendly-monday-unlock-final.png`.
- **배틀 업그레이드**: 중급·고급 배틀 해금 업그레이드 카드를 삭제했다. 중급/고급은 슈퍼/하이퍼 승급으로만 열리고, 업그레이드에는 `효율적인 싸움`만 남는다.
- **정상 퇴원**: `pendingNormalDischarges` 대기열을 추가해 입원 기간이 끝나면 `퇴원했습니다!` 팝업을 띄운다(조기 퇴원은 기존 문구 유지). `normal-discharge-final.png`.
- **회복 연출**: 회복 선택 후 `hospital.png` 센터 배경 위에서 3초 진행 바를 보여 주고, 닫기를 눌러야 1턴이 넘어간다. 훈련 결과창과 같은 전체 화면 방식이며, 같은 날이면 센터로 돌아오고 날짜가 바뀌면 목장으로 돌아온다. `center-heal-scene-final.png`.
- **홈 포지션**: 드래그로 정한 플레이어 목장 위치를 개체 id별 `localStorage(pbl-player-home-positions-v1)`에 저장한다. 배틀·사파리·상자에 다녀와 `refreshPartners`가 다시 그려도 위치가 유지된다. `home-position-persist-final.png`.
- **운영 메뉴 분리**: `알 부화장`을 `목장` 화면의 탭에서 빼고 운영 하위 메뉴의 별도 항목으로 옮겼다. 목장 화면은 목장 동물만, 알 부화장 화면은 둥지·업그레이드만 보여 주며 안쪽 탭 바는 없앴다. 당시 운영 메뉴가 6칸이 되어 `expanded_6` 패널을 기존 그림의 흰 줄을 복제해 만들고(늘리기 없음) `skyArt.ts`·서비스워커 캐시에 추가했다. **2026-10-25에 일정을 빼 5칸이 됐다**(위 HUD 바로가기 절). `manage-hatchery-split-final.png`.
- **뉴스 초상화**: 뉴스의 주인공 초상화를 300×300 정사각 프레임 + `object-fit: cover`(상단 기준)로 잘라 순위표 프로필처럼 표시한다. `news-portrait-square-final.png`.
- 최근 검증: `exploration-tooltip-fix` 6, `bag-all-recent` 9, `mon-info-hospital` 5, `news-portrait-square` 5, `friendly-monday-unlock` 6, `normal-discharge` 11, `center-heal-scene` 14, `home-position-persist` 5, `safari-sprite-fallback` 전 항목(300마리 규칙·fallback 0), `center-ui` 19, `center-turn` 5, `center-heal-batch` 6, `early-discharge` 13, `egg-hatch` 8, `exploration-return` 15, `battle-hub-ui` 12, `fatigue-costs` 7, `promotion-logic` 7, `ranch-home` 12, `ranch-ui` 17, `hatchery-ui` 27, `manage-hatchery-split` 7, `typecheck`·`build`.

## 2026-10-24 변경 요약

- **탐험**: 숲·동굴·화산 카드(그림/1·2·3일/알 확률), 탐사 장치(레어 4:유니크 1), 빠른 발걸음(날짜 전환 판정), 수분 보충(피로도 20→15/10/5), 냄새 탐지(+3/6/9%p). 귀환 팝업에 알 카드.
- **알 시스템**: 탐험 알 5/10/15%, 가방 알 탭, 운영 > 목장 > 알 부화장 탭. 둥지 1→3칸, 부화 3→1일, 부화환경 65/18/12/5 → 55/23/15/7, 이로치 1/256. 부화 팝업·목장/박스 추가.
- **조기 귀환/조기 퇴원**: 조기 귀환은 기존 팝업 문구 변경, 조기 퇴원은 전용 팝업과 대기열. 마지막 1턴은 조기 퇴원 제외.
- **친밀도**: 신규 개체 0, 승리 +10/패배 -5(출전 개체), 정보창 수치, 투기장 숨김·100, 메가 200 제한과 모든 메가스톤 설명.
- **소모품**: 튼튼밀크(피로도 -20), 푹신한털(친밀도 +20), 기술머신(learnset 중 1개, 4칸이면 교체).
- **목장**: 운영 > 목장. 기본 밀탱크 1, 종별 3, 가격 5,000→10,000→15,000G(밀탱크 기본 1마리 때문에 다음 10,000G). 홀수 날 생산·1개 대기·우측 아이콘 수령·말풍선. 가축은 배틀 정면 Idle.
- **리그 뉴스**: 봄·가을 친선전 기사 사진을 플레이어 초상화로 바꾸고, 제목을 `플레이어, 주니어 리그 승리 노린다!`로 변경. 본문도 플레이어가 리그 승리를 노린다는 내용으로 수정 (`news-player-final.png`).
- **오프라인/PWA**: `index.html`의 부팅 로딩 막(최우선) → 서비스워커가 `index.html`·해시 JS/CSS·핵심 데이터/UI를 첫 실행에 캐시. 이후 페이지 이동은 network-first+캐시 fallback, `assets/`는 cache-first. `public/sw.js` 버전은 빌드 id. 657MB 전체를 자동 다운로드하지 않고 방문/사용한 맵·스프라이트·음원을 런타임 캐시한다. 로그인·Supabase 동기화만 온라인 기능.
- **가축 생산 말풍선**: 포켓몬 머리 위 말풍선과 같은 `speech-bubble.webp` UI에 생산 아이템 아이콘을 띄운다. 아이콘을 눌러도 수령된다. 가축 머리 쪽으로 조금 내려 배치. `ranch-bubble-final.png`.
- **승급 팝업**: 시상식 종료 후 승급하면 홈 위에 표시. `ㅇㅇ 트레이너로 승급했다!`, 포켓몬 레벨 제한 상승(주니어20·슈퍼30·하이퍼40·마스터50·브레이브65·챔피언100), 목장 수용 n(주니어6·슈퍼9·하이퍼12·마스터15·브레이브/챔피언18), 땅 확장, 슈퍼=중급·하이퍼=고급 프리배틀 해금. 챔피언은 레벨 제한 100과 특별 문구. `promotion-popup-final.png`, `promotion-champion-final.png`.
- **오디오 탭**: SFX에 `승급 팝업창`·`탐험 복귀`·`퇴원`·`알 부화`, BGM에 `시상식` 카테고리 추가. 승급 팝업은 `promotion`, 탐험 귀환 팝업은 `exploration-return`, 조기 퇴원 팝업은 `discharge`, 알 부화 팝업은 `egg-hatch` 효과음을 사용한다. 새 세 효과음은 파일을 올리기 전까지 무음.
- **리그 결승·시상식**: 정규 7라운드는 자동 시뮬, 20일에 상위 2명으로 결승. 플레이어가 결승에 들면 농장의 결승 버튼으로 5판 3선을 직접 치르고, 결과 화면 확인 후 시상식. 일반 리그는 상위 2명 승격, 브레이브는 챔피언 특별 연출. 상금은 주니어 10/5천, 슈퍼 20/10천, 하이퍼 30/15천, 마스터 40/20천, 브레이브 50/25천 G. MVP 5,000G·색종이·초상화/6마리 대기모션. 장면별 스크린샷 `league-award-final.png`, `league-award-mvp-final.png`, `league-award-runnerup-final.png`, `league-award-promo-final.png`, `league-award-brave-final.png`.
- **프리배틀 맵**: 개발자 모드 `프리배틀` 탭에서 맵을 여러 개 고른다. 0개면 선택 화면의 맵, 1개면 고정, 2개 이상이면 프리배틀 시작마다 무작위. 설정은 `public/assets/data/free_battle_maps.json`에 저장.
- **배치 편집**: 등급별(주니어~챔피언) 목장/카메라 범위(위아래 고정·좌우 점 조절, 구조물 설치만 아래 한 줄 추가), 96px 칸 동물 자리, 기존 `설치` 울타리·바닥 영구 구조물, 설치 탭 **이동** 모드, **기본 카메라 위치** 저장. `home_layout.json` 저장.
- **피로도/센터**: 배틀 +10, 아르바이트 +10, 훈련 +5, 탐험 +20. 센터 회복 50·최대 3마리 선택·1턴, 피로도 게이지. 배틀 업그레이드 **체력 배분 삭제**.
- 스크린샷: `exploration-final.png`, `exploration-return-final.png`, `exploration-upgrade-final.png`, `hatchery-final.png`, `egg-bag-final.png`, `egg-hatch-final.png`, `early-discharge-final.png`, `exploration-early-return-final.png`, `ranch-home-final.png`, `ranch-ui-final.png`, `home-layout-editor-final.png`, `home-build-move-final.png`, `center-heal-final.png`, `free-map-panel-final.png`, `news-player-final.png`, `league-award-final.png`, `league-final-screen-final.png`, `promotion-popup-final.png`, `promotion-champion-final.png`, `promotion-home-final.png`, `ranch-bubble-final.png`, `sound-sfx-final.png`, `league-award-runnerup-final.png`, `league-award-brave-final.png`.
- 최근 검증: `exploration-upgrade` 35, `ranch-home` 10, `ranch-ui` 15, `hatchery-ui` 25, `home-layout-editor` 17, `center-heal-batch` 9, `fatigue-costs` 6, `friendship-items` 15, `free-map-panel` 6, `news-player` 5, `league-award` 6, `league-final-screen` 6, `promotion-popup` 6, `promotion-champion` 4, `promotion-logic` 6, `sound-sfx-new` 7, `sound-popup-hooks` 5, `ranch-bubble-view` 4, `sw.js` syntax, `typecheck`·`build`.

## 묶음

| 폴더 | 무엇 | 만들어진 경로 |
| --- | --- | --- |
| `스크린샷/` | 실제 게임 화면 캡처 (선택 화면·팀 줄·탭·기술시연·배틀·FX) | `npx electron scripts/shot-main.cjs <이름>.png …` |
| `hud-크롭/` | 캡처에서 HUD 부분만 잘라 정수배로 키운 확인용 그림 | `node scripts/crop.cjs <원본.png> <저장.png> <x> <y> <가로> <세로> [배율]` |
| `probe/` | 캡처할 때 페이지가 돌려준 진단값(`.probe.json`)과 페이지 로그(`.log.txt`) | `shot-main.cjs` 가 png 옆에 같이 남긴다 |
| `킷/` | 포켓몬 HUD 킷 자산이 제 눈금에 물렸는지 보는 하네스(`kit-shot.html`)와 그 캡처 | `npx electron scripts/kit-shot-main.cjs` |
| `로그/` | vite 개발 서버 출력(`vite.log`, `dev.log`) | `npm run dev` 를 파일로 넘겨 받을 때 |
| `tmp/` | 작업 중에 돌린 임시 스캔 결과 — 그때의 코드를 그대로 적은 것이라 **낡았을 수 있다** (지워도 된다) | 필요할 때 `node -e …` 로 남긴다 |

## 다시 만들기

```powershell
# 바닥 타일이 가구·울타리 띠 아래에도 깔림 · 이미 깔린 칸엔 안 깔림 (실제 마우스 경로, 2026-11-05)
PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/floor-under.png 1280 720 검증기록/probe/floor-under.setup.js 400

# 킷 자산 하네스 (검증기록/킷/kit-shot.html 을 찍는다)
npx electron scripts/kit-shot-main.cjs

# 게임 화면 캡처 — 인자를 빼면 검증기록/스크린샷/app-shot.png 로 간다
npx electron scripts/shot-main.cjs
npx electron scripts/shot-main.cjs 검증기록/스크린샷/battle-shot.png 1280 760 scripts/shot-battle.js 1500

# 지속시간 '영구' 문구 검증 (기술·특성·도구 설명 전부)
npx electron scripts/shot-main.cjs 검증기록/probe/permanent-text.png 1400 900 검증기록/probe/permanent-text.setup.js 800

# HP 비례 피해·가변 위력·카운터·상태이상/랭크/HP 변화기 검증
npx electron scripts/shot-main.cjs 검증기록/probe/simple-moves.png 1280 760 검증기록/probe/simple-moves.setup.js 800

# 상태연출 탭(상태이상이 걸려 있는 동안 도는 이펙트) 검증
npx electron scripts/shot-main.cjs 검증기록/probe/ailment-fx.png 1400 900 검증기록/probe/ailment-fx.setup.js 800

# 메가진화 그래픽 21종(새 그림 크기 그대로) 검증
npx electron scripts/shot-main.cjs 검증기록/probe/mega-graphics.png 1280 760 검증기록/probe/mega-graphics.setup.js 800

# 자폭기(자폭·대폭발·미스트버스트·깜짝헤드) 판정 검증
npx electron scripts/shot-main.cjs 검증기록/probe/explosion.png 1280 760 검증기록/probe/explosion.setup.js 500

# 벽 파괴·HP/PP/회복 봉인·턴/반동 기술 검증
npx electron scripts/shot-main.cjs 검증기록/probe/special-effects.png 1280 760 검증기록/probe/special-effects.setup.js 500

# 변신 기술·괴짜 특성 검증
npx electron scripts/shot-main.cjs 검증기록/probe/transform.png 1280 760 검증기록/probe/transform.setup.js 500

# 대타출동 인형 그래픽·이동 잠금 검증
npx electron scripts/shot-main.cjs 검증기록/probe/substitute.png 1280 760 검증기록/probe/substitute.setup.js 500

# 맵 지연 로딩 검증 (부팅 때 지금 맵 하나만 받고, 고르기 창을 열 때 나머지를 받는지)
npx electron scripts/shot-main.cjs 검증기록/probe/map-lazy.png 1280 760 검증기록/probe/map-lazy.setup.js 300

# 로그인 화면 (배경·로고·버튼) — shot-main 은 기본적으로 로그인을 건너뛴다.
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/login-screen.png 1672 941 검증기록/probe/login-screen.setup.js 1200
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/login-screen-720.png 1280 720 검증기록/probe/login-screen.setup.js 800
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/login-screen-mobile.png 390 844 검증기록/probe/login-screen.setup.js 800

# 게스트 버튼이 로그인 화면을 유지하고 지도 씬을 띄우지 않는지
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/login-guest.png 1280 720 검증기록/probe/login-guest.setup.js 700

# 로그인된 세션 UI(이어하기·다른 계정)와 이어하기 동작
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/login-signed-in.png 1280 720 검증기록/probe/login-signed-in.setup.js 700
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/login-continue.png 1280 720 검증기록/probe/login-continue.setup.js 700

# Electron에서 Google 버튼이 웹 로그인 안내를 내는지
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/login-google.png 1280 720 검증기록/probe/login-google.setup.js 500

# DEV 런처 → 홈 UI 개발 화면 (불러오기·검색·드래그·휴지통·개발용 저장)
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/dev-home.png 1280 760 검증기록/probe/dev-home.setup.js 1000

# 앱 전체 1280×720 통째 확대·축소 — 비율/가운데/검은 띠, 논리 크기 1280×720·배율, 로그인·홈·무대가 화면을 채우는지,
# 로그인 판 화면 대비 크기(uiRatio)가 창마다 같은지, 로그인 스크롤 없음, 홈 드래그 좌표
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/aspect-tiny.png 330 260 검증기록/probe/aspect-frame.setup.js 800
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/aspect-wide.png 1500 650 검증기록/probe/aspect-frame.setup.js 800
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/aspect-tall.png 900 1000 검증기록/probe/aspect-frame.setup.js 800
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/aspect-big.png 1920 1080 검증기록/probe/aspect-frame.setup.js 800
npx electron scripts/shot-main.cjs 검증기록/probe/aspect-battle.png 1500 650 검증기록/probe/aspect-frame.setup.js 800

# 리그 6→3 출전 화면(E안) · 친선전 스쿼드 6마리 · 승리 결과 · 운영 > 일정(봄/여름) — 2026-10-21
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/friendly-screen.png 1280 720 검증기록/probe/friendly-screen.setup.js 1200
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/friendly-squad.png 1280 720 검증기록/probe/friendly-squad.setup.js 800
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/friendly-result.png 1280 720 검증기록/probe/friendly-result.setup.js 600
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/friendly-trainer-image.png 1280 720 검증기록/probe/friendly-trainer-image.setup.js 1000
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/schedule-spring.png 1280 720 검증기록/probe/schedule-spring.setup.js 900
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/schedule-summer.png 1280 720 검증기록/probe/schedule-summer.setup.js 900
# (친선전·일정 probe 는 같은 게스트 IndexedDB 를 쓰므로 동시에 돌리지 말고 하나씩 돌린다.)

# 경기일(2026-10-22): 농장 가로 sidebar 경기 버튼 · 초기화 왼쪽 위 · 훈련/배틀/외출 회색 잠금 · 안내 팝업 · 결과 뒤 저녁 해제
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/match-day.png 1280 720 검증기록/probe/match-day.setup.js 1200
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/match-button-blue.png 1280 720 검증기록/probe/match-button-blue.setup.js 800
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/match-button-coral.png 1280 720 검증기록/probe/match-button-coral.setup.js 800
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/match-after.png 1280 720 검증기록/probe/match-after.setup.js 900
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/standings.png 1280 720 검증기록/probe/standings.setup.js 1000

# 소유 포켓몬 개체 데이터 — 첫 파트너 규칙(Lv.5·6V·첫 특성·레벨업 기술)·첫 시작(봄 0일·낮·500G·주니어)·개발 랜덤·능력치
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/owned-data.png 1280 760 검증기록/probe/owned-data.setup.js 600
# 목장 [정보] — 클릭/끌기 구분·머리 위 버튼·오른쪽 아래 정보창(E)·닫기 (플레이어 목장은 맨 앞에 window.__infoTarget = 'player';)
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/mon-info.png 1280 760 검증기록/probe/mon-info.setup.js 500

# 최대 HP 비례 대가 공격기 4개(철제광선·클로로블라스트·깜짝헤드·발버둥)는 원작 피해, 대가·일반 반동은 그대로
npx electron scripts/shot-main.cjs 검증기록/probe/full-damage-moves.png 1280 760 검증기록/probe/full-damage-moves.setup.js 300

# 기술 UI 1.3배 — 칸 크기, 긴 기술명(7~8자) 말줄임 없음, 메가진화 아이콘 자리
npx electron scripts/shot-main.cjs 검증기록/probe/move-ui-scale.png 1280 760 검증기록/probe/move-ui-scale.setup.js 400

# 배틀 위 HUD hud07 — 판·아이콘·이름·레벨·HP clip/색·타이머·입자·판 아래 타입 배지·몬스터볼
npx electron scripts/shot-main.cjs 검증기록/probe/hud07.png 1280 760 검증기록/probe/hud07.setup.js 400

# 드래그 선택 막기 · 도트 글꼴(Galmuri11B / 긴 글 Galmuri9) · 스카이 UI 조각 겹쳐 깔기(틈 없음)
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/ui-polish.png 1280 760 검증기록/probe/ui-polish.setup.js 600

# 첫 시작: 파트너 고르기 → 받기 연출 → 플레이어 목장 (순서대로; flow 가 게스트 세이브를 지우고 시작)
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/starter-flow.png 1280 760 검증기록/probe/starter-flow.setup.js 800
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/starter-return.png 1280 760 검증기록/probe/starter-return.setup.js 2500
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/starter-reset.png 1280 760 검증기록/probe/starter-reset.setup.js 600
# (중간 화면 캡처: starter-flow.setup.js 맨 앞에 window.__starterStop = 'list' | 'dialog' | 'reveal'; 을 붙인 파일로)

# 메가전룡 보정 — 칸 가장자리 조각 0, 배율 2/3(예전 크기), 전투 메가진화
npx electron scripts/shot-main.cjs 검증기록/probe/mega-ampharos.png 1280 760 검증기록/probe/mega-ampharos.setup.js 800

# DEV 홈 UI 스카이 메뉴 — 왼쪽 아래 5버튼(글자 맞춤 9-slice·1.5배), 펼침(박스·훈련 / 운영·일정·상점 준비중 / 외출 → 배틀), 무반응, 접힘
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/home-menu.png 1280 760 검증기록/probe/home-menu.setup.js 600

# 외출 > 배틀 프리배틀 — 로비/난이도/뒤로가기, 출전 2마리, 야생 2마리(레벨·진화·전설 제외, 기술 랜덤 4·전부 변화기 금지), 승리 경험치 공식×3을 출전 수로 나눠 받기, 결과 게이지, 회복·저장, 말풍선
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/free-battle.png 1280 760 검증기록/probe/free-battle.setup.js 1000

# 배틀 배속 — 아래 중앙(교체 쿨타임과 같은 세로값) 타이머 그림 박스, 1→1.5→2→2.5→1배, 세이브 유지, 실제 틱 빨라짐
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/battle-speed.png 1280 760 검증기록/probe/battle-speed.setup.js 800

# 레벨업 기술 습득 — 말풍선 → 배운다/교체(4칸)/여러 개/그만두기/Esc(나중에)/저장
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/move-learn.png 1280 760 검증기록/probe/move-learn.setup.js 1000

# 리그 설정(2026-10-21) — 개발 서버 필요(shot-main 이 vite 를 띄움). PBL_SHOW_LOGIN 없이 실행. 끝나면 원래 파일로 되돌리고 테스트 그림을 지운다.
npx electron scripts/shot-main.cjs 검증기록/probe/league-editor.png 1280 760 검증기록/probe/league-editor.setup.js 300
# 입력한 채 캡처: 파일 앞에 window.__leagueProbe = { stop: 'filled' }; 를 붙인 사본으로 league-editor-filled.png (대기 0)

# 카지노(2026-10-21) — 규칙(무작위 쌍·승률·배당·판돈·하루 1회·정산)·메뉴·판·투기장·토스트·나가기·예측 시작·배틀·정산
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/casino.png 1280 760 검증기록/probe/casino.setup.js 300
# 단계 캡처: 파일 앞에 window.__casinoProbe = { stop: 'lobby' | 'arena' | 'info' | 'toast' | 'result' }; 를 붙인 사본으로 casino-<단계>.png (대기 0)

# 아르바이트(2026-10-20) — 규칙(확률·우대·수당·실패 문구 수)·외출 셋째·7카드·포켓몬 목록·5초 왕복·문구·결과 팝업·돈·턴
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/parttime.png 1280 760 검증기록/probe/parttime.setup.js 300
# 단계 캡처: 파일 앞에 window.__partTimeProbe = { stop: 'jobs' | 'pick' | 'ready' | 'working' | 'result' }; 를 붙인 사본으로 parttime-<단계>.png (대기 0)

# 훈련(2026-10-20) — 메뉴·팝업·걷기/공격·게이지 3초·결과 20/60/20·투자(+1/+5/+10·초기화·한도)·끝·닫으면 턴 1·그만두기 턴 없음
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/training.png 1280 760 검증기록/probe/training.setup.js 300
# 단계 캡처: 파일 앞에 window.__trainingProbe = { stop: 'pick' | 'ready' | 'training' | 'result' | 'allocate' | 'done' | 'cap' }; 를 붙인 사본으로 training-<단계>.png (대기 0)

# 화면 전환 로딩 막(2026-10-20) — 다섯 곳(로그인→목장·목장↔배틀·목장↔사파리) 덮임·걷힘·덮인 뒤 바꾸기·리듬·줄 세우기
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/transition.png 1280 760 검증기록/probe/transition.setup.js 200
# 덮인 순간 캡처: 파일 앞에 window.__transitionProbe = { stop: 'covered' }; 를 붙인 사본으로 transition-covered.png (대기 0)

# 로그인 움직이는 배경(2026-10-20) — 캔버스·70% 몬스터볼·장면 변화·닫으면 destroy
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/login-motion.png 1280 760 검증기록/probe/login-motion.setup.js 200
# 시각 고정 캡처: 파일 앞에 window.__motionProbe = { stop: true, at: 3 }; 를 붙인 사본으로 login-motion-<초>.png

# 포켓몬 박스(2026-10-20) — 보관 규칙(30칸·차면 늘어남·수용량·최소 1마리·바꾸기)과 화면(목장 줄·정사각형 칸·아이콘·끌어 놓기·◀▶ 머물러 넘기기·정보·검색·닫기)
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/box.png 1280 760 검증기록/probe/box.setup.js 400
# 캡처: 파일 앞에 window.__boxProbe = { stop: 'open' | 'drag' }; 를 붙인 사본으로 box-open.png / box-drag.png

# 사파리 포획(2026-10-20) — 규칙(포획률·보너스·경계/보정·도망·흔들림·수용량/박스)과 화면(메뉴·끌어 놓기·미니게임·팝업·볼·별·도망 VFX·저장)
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/safari-catch.png 1280 760 검증기록/probe/safari-catch.setup.js 300
# 단계 캡처: 파일 앞에 window.__catchProbe = { stop: 'menu' | 'gauge' | 'shake' | 'caught' | 'flee' }; 를 붙인 사본으로 safari-catch-<단계>.png (대기 0)

# 정보창 개체값·노력치(2026-10-20) — 저지 등급·nV 배지, 평소 육각형은 예전 그대로, [노력치 확인] → 노력치 면(축 끝 252)·반짝이 ↔ [능력치 보기]
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/mon-info-ev.png 1280 760 검증기록/probe/mon-info-ev.setup.js 500
# 끝 상태: 파일 앞에 window.__evProbe = { show: 'A' | 'B' | 'C', ev: false }; 를 붙이면 그 포켓몬·평소 보기로 끝난다 (mon-info-ev-default.png)

# 사파리존(2026-10-20) — 규칙(레벨·타입 걸침·진화 단계·전설 제외), 목록(5×2·가격순·미리보기·해금·돈 부족), 입장(시간 그대로·맵·10마리),
# 줌 고정·빈 땅 끌기·포켓몬 안 끌림·클릭 정보창, 퇴장 때 턴 1, 다시 들어가기
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/safari.png 1280 760 검증기록/probe/safari.setup.js 600
# 단계 캡처: 파일 앞에 window.__safariProbe = { stop: 'lobby' | 'inside' | 'info' | 'shiny' }; 를 붙인 사본으로 safari-<단계>.png
# (휠 축소·맵별 등장 수(들판 5)·미리보기 원래 색·이로치 1/512 도 이 probe 가 본다)
# 미리보기를 다시 구울 때: npm run safari-thumbs → npm run assets

# 턴 소모 표시(2026-10-20) — 로비 프리배틀·타이틀 매치 제목 앞 모래시계(30px), 마우스를 올리면 '이 행동은 턴을 소모합니다', 준비중 위에서도, 난이도 칸엔 없음
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/turn-cost.png 1280 760 검증기록/probe/turn-cost.setup.js 400

# 게임 시간(2026-10-20) — 낮→황혼→밤→다음 날, 20일 → 다음 계절 1일, 겨울 → 2년차 봄, HUD '(n년차)', 목장 때별 조명(필터·말풍선/HUD 제외·계절 지도)
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/game-time.png 1280 760 검증기록/probe/game-time.setup.js 800
# 때별 캡처: 파일 앞에 window.__timeProbe = { period: '황혼' | '밤' }; 를 붙인 사본으로 game-time-dusk.png / game-time-night.png
# (free-battle 도 배틀 뒤 낮 → 황혼·HUD·조명을 본다)

# 목장 알림(2026-10-20) — 별(진화)·전구(새 기술) 말풍선은 한 마리에 하나(나중에 안 누른 것 중 최신), 줌과 무관하게 52px,
# 오른쪽 세로 아이콘(마릿수·목록·목록에서 열기·알림 없으면 숨김), 진화 창 나중에/진화시킨다(리자드·같은 자리·개체 유지), 기술 창 나중에, 배틀 보상 알림
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/evolve-bubble.png 1280 760 검증기록/probe/evolve-bubble.setup.js 800
# 단계 캡처: 파일 앞에 window.__bubbleProbe = { stop: 'bubbles' | 'ask' | 'list' | 'evolved' }; 를 붙인 사본으로 evolve-bubble-<단계>.png
# 크기 후보 비교(evolve-bubble-candidates.png): { size: 36|44|52|60, zoom: 10|0.01, stop: 'bubbles' } 8장을 잘라 붙였다

# 위 화면 캡처용 (열린 채로 끝남)
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/battle-hub.png 1280 760 검증기록/probe/battle-hub.setup.js 400
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/battle-team.png 1280 760 검증기록/probe/battle-team.setup.js 500
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/battle-result.png 1280 760 검증기록/probe/battle-result.setup.js 500
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/move-learn-open.png 1280 760 검증기록/probe/move-learn-open.setup.js 500

# 배틀 UI v2 테마(교체 줄만) + 기술 버튼 v3 + 위 HUD 가 hud07 인지(타입 색 그림·네모 아이콘·`n/m` PP, 쿨타임 = 칸 덮는 어두운 막이 왼쪽부터 걷힘)
# 위 HUD·타이머는 원래대로. 확대 캡처는 2560 1520 으로 찍어 move-box-v3.png
npx electron scripts/shot-main.cjs 검증기록/probe/ui-theme.png 1280 760 검증기록/probe/ui-theme.setup.js 1500

# 브레이브 UI 기술 버튼(2×2 알약 + 타입 아이콘) 배틀 캡처 / 로그인 배경(08)
npx electron scripts/shot-main.cjs 검증기록/스크린샷/battle-brave-moves.png 1280 760 scripts/shot-battle.js 1800
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/login-brave.png 1280 760 "" 1500

# 목장 바닥 마스크 — 철망·철제·밧줄·목재 목장에 물/불꽃 바닥, 울타리 밖으로 바닥이 안 보이는지 (전: floor-mask-before.png)
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/floor-mask.png 1280 760 검증기록/probe/floor-mask.setup.js 1200

# 목장 울타리 옆 띠 다듬기 — 울타리 36장 다시 만들기 + 돌출 있던 4재질(철망·벽돌·철제·밧줄) 목장 캡처 (전: fence-trim-before.png)
node scripts/fence-trim.mjs
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/fence-trim.png 1280 760 검증기록/probe/fence-trim.setup.js 1200

# DEV 홈 UI 목장 설치/바닥 변경/철거 — 바닥 기본값 없음, 울타리 아이콘 투명, 설치 판, 격자 미리보기(초록/빨강), 소/중/대 크기, 클릭 설치·드래그 이동, 울타리 벽, 손으로 넘기기, 앞뒤 그리기, 철거·되돌리기, Esc/우클릭
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/dev-home-build.png 1280 760 검증기록/probe/dev-home-build.setup.js 600

# DEV 홈 UI 카메라 — 4320×2640 사계절 지도(가운데 3840×2160 만 땅, 숲 둘레 벽), 휠 줌(커서 고정, 가로 전체~2/3), 빈 땅 드래그, 가장자리 흐름, 벽, 키보드, 계절 그림, v2 배치 이전
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/dev-home-camera.png 1280 760 검증기록/probe/dev-home-camera.setup.js 800

# DEV 홈 UI 우측 상단 HUD(pobre_ui_v2) + 톱니바퀴 설정 판 + 왼쪽으로 옮긴 포켓몬 불러오기
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/dev-home-hud.png 1280 760 검증기록/probe/dev-home-hud.setup.js 600

# 마우스 말풍선(title) 금지 — 로그인·선택 화면 탭·DEV 홈 어디에도 [title] 이 없고 설명은 aria-description 으로 남는지
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/no-tooltips.png 1280 760 검증기록/probe/no-tooltips.setup.js 500

# 홈 UI 포켓몬이 배틀과 같은 배율(약 2.55)인지 — 피카츄·리자몽·이상해꽃·아르세우스
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/home-sprite-scale.png 1280 760 검증기록/probe/home-sprite-scale.setup.js 800

# DEV 런처 → 배틀 시뮬레이터(기존 선택/배틀 화면)
$env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/dev-battle.png 1280 760 검증기록/probe/dev-battle.setup.js 600

# IndexedDB 세이브 계층 (저장/불러오기/내보내기/다른 슬롯 가져오기/삭제)
npx electron scripts/shot-main.cjs 검증기록/probe/save-layer.png 1280 720 검증기록/probe/save-layer.setup.js 200

# 클라우드 동기화 로직 (실제 서버 대신 메모리 가짜 서버로 다운로드/업로드/충돌/게스트 승격)
npx electron scripts/shot-main.cjs 검증기록/probe/cloud-sync.png 1280 720 검증기록/probe/cloud-sync.setup.js 200

# 미구현 기술 목록 다시 뽑기 → 검증기록/미구현-기술.md, 검증기록/tmp/move-gaps.json
node scripts/move-gaps.mjs

# 지도 배경 1920px 축소본 다시 만들기 → public/assets/ui/map-screen-1920.png
node scripts/resize-map-bg.mjs
```

`shot-main.cjs` 는 자기 안에서 vite 개발 서버를 띄운다. `vite.config.ts` 가 `strictPort: true` 라서
**다른 개발 서버가 5173 을 잡고 있으면 캡처가 실패한다** — 그때는 먼저 서버를 끄고 돌린다.

## 리그 CPU 시뮬레이션·날짜 전환 (2026-10-22)

- `probe/league-sim.setup.js` — 여름 2일 밤 세이브로 시작해 3일 CPU 경기를 프로덕션 경로(`__pbl.league.simulateDay`)로 돌린다. 픽스처 5리그·7라운드·경기일, 내 경기 제외(0-0-0), CPU 승점/폼/변동, 5탭 반영까지 **43검사**. 차가운 첫 시뮬과 데워진 다음 경기일 시간도 기록한다(타입 라인업 병렬 프리페치 + 헤드리스 스프라이트, 기본 단판 첫날 0.76초·워밍 0.50초 / 3판 2선 옵션 1.26·0.95초).
  - `npx electron scripts/shot-main.cjs 검증기록/probe/league-sim.png 1280 720 검증기록/probe/league-sim.setup.js 1200`
- `probe/day-transition.setup.js` — 날짜 전환의 검은 화면·페이드 인 0.56초·중앙 두 줄(`여름` / `5일`)·흰색·날짜 글자 크기·입력 차단 상태를 **16검사**. 전환 작업이 4초 걸리는 동안 캡처한다.
  - `npx electron scripts/shot-main.cjs 검증기록/probe/day-transition.png 1280 720 검증기록/probe/day-transition.setup.js 1200`
- 캡처: `league-sim.png`(주니어 리그 CPU 순위표·내 행·안내문), `day-transition.png`(검은 화면 + 여름/5일).

## 주간 뉴스·날씨·경제·CPU 타입 라인업 (2026-10-22)

- `probe/cpu-lineup.setup.js` — 상대 6마리 타입으로 3마리 선택·선봉 순서·불꽃 제외, 타입 정보가 없을 때 레벨 폴백, 챔피언(플레이어/트레이너/경기 전) 결정 **13검사**.
  - `npx electron scripts/shot-main.cjs 검증기록/probe/cpu-lineup.png 1280 720 검증기록/probe/cpu-lineup.setup.js 300`
- `probe/news-weekly.setup.js` — 봄 1일 게스트 시작 → 자동 팝업 4건(챔피언 레드·리그·날씨·경제), 1/4 페이저, 날씨 타입 칩, 경제 7행 1상승/1하락, 닫기 후 `lastSeenKey` 저장, 다시 뜨지 않음, 운영 > 뉴스 `1년 1주차 뉴스` 묶음·다시 보기 **38검사**.
  - `npx electron scripts/shot-main.cjs 검증기록/probe/news-weekly.png 1280 720 검증기록/probe/news-weekly.setup.js 1500`
- `probe/news-view.setup.js` — 손으로 만든 날씨·경제 뉴스로 타입 칩 4개, 경제 표 7행, 표가 스크롤 없이 다 보이는지 **8검사**. 캡처는 경제 뉴스.
  - `npx electron scripts/shot-main.cjs 검증기록/probe/news-economy.png 1280 720 검증기록/probe/news-view.setup.js 500`
- `probe/news-dev.setup.js` — 로그인 DEV 메뉴 → 배틀 시뮬레이터 → 개발자 모드(F2) → **뉴스 탭** → 유형/제목/본문 입력 → 팝업 미리보기, [주간 4건 예시], 그림 슬롯 12개(날씨 9 + 챔피언·리그·경제), 실제 PNG 드롭 업로드→미리보기→지우기(챔피언·날씨) **34검사**.
  - `npx electron scripts/shot-main.cjs 검증기록/probe/news-dev.png 1280 720 검증기록/probe/news-dev.setup.js 800`
- `probe/economy-parttime.setup.js` — ×1.5/÷1.5 카드와 금액, 성공 300G→450G, 저장 1,450G **12검사**.
  - `npx electron scripts/shot-main.cjs 검증기록/probe/economy-parttime.png 1280 720 검증기록/probe/economy-parttime.setup.js 800`
- 기존 `training` **69검사**(날씨 배너·보너스/패널티 9 포함), `parttime` **41검사**(이번 주 경제 1.0 고정), `home-menu` **24검사**(운영 > 뉴스)도 갱신.
- `probe/cpu-single.setup.js` — 여름 5개 리그 25경기/일을 단판과 3판 2선으로 번갈아 돌려 시간을 잰다. **8검사**(경기일별 25경기 처리·멱등·단판이 더 빠름). 2026-10-22 헤드리스 적용 후 측정: 단판 콜드 0.76초, 웜 0.52·0.47초(평균 0.50초), 3판 2선 웜 1.00·0.87초(평균 0.93초), 콜드 1.26초. 경기당 웜 단판 약 20ms·3판 약 37ms. CPU 시뮬은 `loadHeadlessSpriteSet`으로 `AnimData.xml` 메타만 읽고 PNG·그림자 픽셀 측정을 생략한다(화면 배틀은 기존 `loadSpriteSet`). `simulateCpuDay`의 6번째 인자 `format`(기본 `single`, 비교용 `best-of-3`).
  - `npx electron scripts/shot-main.cjs 검증기록/probe/cpu-single.png 1280 720 검증기록/probe/cpu-single.setup.js 1200`
- 캡처: `news-weekly.png`(챔피언 뉴스 팝업), `news-economy.png`(경제 7직업 표), `news-dev.png`(개발자 모드 뉴스 탭·주간 4건 팝업), `economy-parttime.png`, `cpu-lineup.png`, `cpu-single.png`, `free-tiers.png`, `switch-midmove.png`.
- 날씨 그림 자리: `public/assets/ui/news/weather/<id>.png` — `heatwave`, `storm`, `thunderstorm`, `coldwave`, `yellowdust`, `fog`, `smog`, `clear`, `aurora`. 넣기 전에는 점선 빈 칸.

## 기술 중 교체 · 프리배틀 9단계 (2026-10-22)

- `probe/switch-midmove.setup.js` — 프리배틀 2마리로 시작해 공격 중 `drop-ok` 표시와 드래그 교체 성공, AI 는 `allowMidMove=false`로 거절 **11검사**.
  - `npx electron scripts/shot-main.cjs 검증기록/probe/switch-midmove.png 1280 760 검증기록/probe/switch-midmove.setup.js 600`
- `probe/free-tiers.setup.js` — 초급·중급·고급 3묶음 × 1~3단계 9칸, 레벨 범위, 스크롤 없음 **7검사**.
  - `npx electron scripts/shot-main.cjs 검증기록/probe/free-tiers.png 1280 760 검증기록/probe/free-tiers.setup.js 500`
- `probe/free-battle.setup.js` — 9단계 UI/그룹, 중급 1단계(Lv.15~20) 표본 2,160마리, 전투·보상·시간 **42검사**.
- 뉴스 그림 슬롯 테스트는 `news-dev` 34검사에 포함: 12슬롯, PNG 변환 업로드, `/assets/ui/news/*` 즉시 서빙·삭제 404.

## 훈련장 업그레이드 (2026-10-23)

- `probe/training-upgrade.setup.js` — 훈련 팝업 [업그레이드] → B 레이아웃(왼쪽 128px·가운데 정렬), 기구/안전/시설 구매(30,000G→15,000G), 시설 확장 2마리 선택·각자 +35 결과·투자→완료, 세이브의 `training`·EV 확인 **39검사**.
  - `npx electron scripts/shot-main.cjs 검증기록/probe/training-upgrade.png 1280 760 검증기록/probe/training-upgrade.setup.js 800`
- `probe/training-upgrade-view.setup.js` — 실제 훈련 화면에서 업그레이드 B 레이아웃만 열어 둔 캡처 **6검사**.
  - `npx electron scripts/shot-main.cjs 검증기록/probe/training-upgrade-screen.png 1280 760 검증기록/probe/training-upgrade-view.setup.js 500`
- `probe/training-upgrade-button.setup.js` — 훈련 고르기 풋터의 [업그레이드]가 다른 스카이 버튼과 같은 높이(59px)로 보이는지 **4검사**. 캡처 `training-upgrade-button.png`.
- 동시 훈련 2/3마리 레이아웃: `검증기록/킷/multi-training-layout.html`, `scripts/multi-training-layout-shot.cjs` → 후보 `multi-training-2.png`·`multi-training-3.png`. 실제 게임은 **2마리 300×330·3마리 206×330 세로 박스 가로 나열**로 적용했고, `multi-training-2-view.setup.js`·`multi-training-3-view.setup.js` **각 9검사** + 캡처 `multi-training-2-actual.png`·`multi-training-3-actual.png`로 확인한다.
- 레이아웃 후보: `검증기록/킷/training-upgrade-layout.html` (A 카드 3장 / B 분할 / C 표), `scripts/upgrade-layout-shot.cjs` 로 `upgrade-layout-a/b/c.png` 캡처. 사용자는 **B**(왼쪽 버튼 0.7배·가운데 정렬)를 선택.
- 기존 `training` 74검사도 통과(단일 훈련 경로 유지).

## 글씨 2배 · UI 재배치 (2026-10-23)

- `training-upgrade-screen.png` — 업그레이드 LV 설명 24px, 왼쪽 현재/최대 두 줄, 다음 효과 두 줄, 버튼 패널 안.
- `news-weekly.png` — 뉴스 본문 24px, 패널 1040×650, 목록 1120×650 (`news-weekly` 38검사).
- `standings.png` — 표 18px·8행, 탭 20px, 나가기 60px, WDL 알파벳 제거, 라운드/승점 줄 가림 없음 (`standings` 19검사).
- `schedule-spring.png` — 메타/범례 분리, WEEK 1~3 한 줄, 경기 이름 두 줄 (`schedule-spring` 17검사).
- `free-tiers.png` — 9단계 설명 24px, 패널 안 (`free-tiers` 7검사).
- `multi-training-2-actual.png`·`multi-training-3-actual.png` — 2/3마리 세로 박스 가로 나열, 이름 24>레벨 18 (`multi-training-*-view` 각 9검사).
- `parttime` 43검사(패널 940·우대 시급 20%·기술 성공률), `training` 74검사(패널 940), `training-upgrade` 39검사, `training-upgrade-button` 4검사, `typecheck`·`build` 통과.

## 리그별 맵 설정 (2026-10-23)

- `probe/league-maps.setup.js` — 개발자 모드 리그 설정의 리그별 맵 셀렉트 5개, 기본(현재 맵) 옵션, `maps.json` 목록, 변경 시 dirty, 저장 후 `leagues.json.maps.junior` 반영, 원래 값 복원 **8검사**.
  - `npx electron scripts/shot-main.cjs 검증기록/probe/league-maps.png 1280 760 검증기록/probe/league-maps.setup.js 400`
- 캡처: `league-maps.png` (주니어/슈퍼/하이퍼/마스터/브레이브 맵 셀렉트).

## 피로도·부상 (2026-10-23)

- `probe/fatigue.setup.js` — 단계 확률(3/5/8/15/행동불가), 부상 랭크/허리 HP 배율, 행동 전 판정·종류별 1회, 홈 반창고 말풍선·오른쪽 알림·부상 팝업(2건), 박스 피로도 바/부상 배지, 피로도 100 훈련 카드 잠금, 정보창 게이지 2줄·부상 배지·가운데 정렬 **22검사**.
  - `npx electron scripts/shot-main.cjs 검증기록/probe/fatigue-info.png 1280 760 검증기록/probe/fatigue.setup.js 500`
- 캡처: `fatigue-info.png` (경험치/피로도 게이지, 다리·허리 부상 배지).

## 첫 시작 캐릭터 선택 (2026-10-23)

- `character-select.png`: A 대칭형(전신도트 확대). 로그인 배경, 가운데 "당신은 어느 쪽?", 남주/여주 전신도트 그림 버튼.
- `character-confirm.png`: 한 캐릭터만 가운데, "이쪽을 선택하시겠습니까?", 예/아니오.
- `character-name.png`: `당신의 이름은?` 입력창(최대 12자). `character-name-confirm.png`: `이 이름이 맞습니까?` + 예/아니오. `character-curtain.png`: 예를 누른 뒤 스타팅을 부르는 동안 로딩 막이 로그인 화면을 가림.
- `character-layout-a/b/c.png`: 선택 전 비교 후보(A 대칭·B 밀착·C 카드).
- `character-select` 15검사(예→이름 입력→확인, 아니오→복귀, `player.portrait`·`player.name` 저장), `typecheck`·`build`.

## 포켓몬 울음소리 자동 매칭 (2026-10-24)

- `npm run cries`: PokemonCries wav 복사 + roster dataId 매칭 → `audio/cries.json`(859종).
- 개발자 효과음의 울음소리 항목 제거, 설정의 울음소리 볼륨만 사용.
- 배틀 시작·교체 등장(`Game.onEntry`)에서만 큐로 재생, CPU demo는 무음.
- 파일 없는 224종은 무음. `typecheck`·`build`.

## 카지노 카드 밀림 수정 (2026-10-24)

- `arena-layout.png`: 능력치 2×3, 설명이 UI 안에 들어오면 스크롤 없이 전부 표시, 팀 선택 버튼 고정.
- 특성·도구 설명 16.8px(1.2배) / 도구 이름 18px·아이콘 26px.
- 스크롤바는 10px 라운드 블루 썸으로 전역 통일.
- `casino` **45검사**(pickFits·startFits·descScroll), `typecheck`·`build`.

## 센터 홈 반영 · 백그라운드 무음 · 항복 (2026-10-24)

- `surrender-confirm.png`: 배틀 우측 상단 [항복], 확인 팝업(예/아니오), HUD·사이드바 비침범.
- 센터 회복/입원 뒤 목장 refresh → 홈 피로도 즉시 반영(`center-ui` 19검사).
- `visibilitychange`/`pagehide`에서 모든 소리 정지, 복귀 시 BGM 재개.
- `typecheck`·`build`.

## 배틀 선택/로비 BGM 3종 (2026-10-24)

- `리그 배틀 배틀중`·`프리배틀 배틀중`·`결승전 배틀 배틀중`은 선택/로비 BGM.
- 실제 배틀은 기존 `리그 배틀 중`·`프리배틀 중`·`결승전 배틀 중` 사용.
- 배경음 18종, `typecheck`·`build`.

## 사파리 볼·이로치 효과음 (2026-10-24)

- `dev-sfx-panel.png`: 효과음 18종(볼 흔들림·볼 멈춤 포함).
- 흔들림마다 `ball-shake`, 흔들림 종료 `ball-stop`, 이로치 출현 시 `shiny` 1회.
- `safari-catch` 50검사, `typecheck`·`build`.

## 배틀 효과음 동시재생 · 볼 사운드 (2026-10-24)

- `dev-sfx-panel.png`: 효과음 16종(볼에서 나올 때·볼로 들어갈 때 포함).
- 기술효과음은 발동마다 동시 재생, 볼 사운드는 교체 연출이 실제 시작될 때(`swap.started`) 재생.
- `casino` 45검사, `typecheck`·`build`.

## 기술효과음 18타입 (2026-10-24)

- `dev-move-sfx-panel.png`: 개발자 설정 `기술효과음` 탭, 18타입 카드·업로드·개별 볼륨.
- 업로드 kind `move` / `audio/move/<type>` / manifest `move:<type>`.
- 재생은 `act`(실제 발동)에서만, 시전 시작에는 재생하지 않음.
- `typecheck`·`build`.

## 사운드 · 개발자 배경음/효과음 (2026-10-23)

- `dev-bgm-panel.png`: 개발자 설정 `배경음` 탭, 15개 카테고리·개별 볼륨·드래그/클릭 업로드·미리듣기/정지.
- `dev-sfx-panel.png`: `효과음` 탭, 22개 카테고리(회복·탐험 복귀·퇴원·알 부화·레벨업·성공/대성공/실패·패배·포획·도망·볼 등장/회수 등).
- `login-sound-settings.png`: 로그인 왼쪽 위 톱니 → 사운드 설정만, 3개 슬라이더.
- 업로드 `POST /__dev/audio` 200 → `public/assets/audio/bgm/login/test-tone.wav` + manifest 1파일 확인 후 테스트 파일 삭제.
- `sound-dev` 6검사(15 BGM), `login-settings` 5검사, `typecheck`·`build`.

## 홈 설정 팝업 (2026-10-23)

- `settings-popup.png`: 왼쪽 위 톱니, 배경음/효과음/울음소리 0~100 슬라이더와 숫자, `타이틀로`, `세이브 초기화`.
- `settings-confirm.png`: 첫 확인 문구와 `예`/`아니오`, 설정 뒤로 어두워짐. 두 번째 확인 문구까지 검사.
- `settings` **9검사**, `typecheck`·`build`.

## 박스 게이지·스크롤바·타입 알약·레이아웃 (2026-10-23)

- `box-no-gauge.png`: 박스 아이콘 아래 피로도 게이지 제거.
- `parttime-layout-a-final.png`: A안 4×2, `우대` 아래 타입 알약, 가격 아래 배율, 7장 무스크롤. 2026-10-23 글씨·카드 확대.
- `safari-layout-c-final.png`: C안 3열 큰 그림, 글씨 1.5배, 타입 알약, 10장 스크롤.
- `safari-layout-a/b.png`: 비교 후보(A 5×2 컴팩트, B 2열 목록).
- 스크롤바는 스타팅 화면의 네이티브 기본 모양으로 통일(커스텀 제거, 숨긴 목록 예외).
- `parttime` 47검사, `safari` 65검사, `typecheck`·`build`.

## 1일 시작 · 외출 잠금 · 박스 나가기 (2026-10-23)

- `day1-outing.png`: 새 세이브 HUD `1일(월)`, 외출 메뉴 열림, 사파리 로비 입장. 0일(일요일) 잠금 버그 재현 없음.
- `box-close.png`: 박스 '나가기'가 흰 알약(999px)·42px로 헤더와 겹치지 않음.
- `standings.png`: 빈 리그/내 경기 안내문 제거.
- `owned-data` 19검사(봄 1일 HUD), `standings` 19검사(`emptyNoteRemoved`), `typecheck`·`build`.

## 카드형 배틀·회복 팝업 (2026-10-23)

- 참고 그림처럼 아이보리 판 위에 흰 카드 2장, 카드 안에 **정사각 그림 + 가운데 정렬 이름**을 둔다. 공용 `src/ui/choiceCards.css`.
- `battle-cards.png`: 배틀 팝업. 프리배틀/타이틀매치 카드(설명 없음), [업그레이드]·[닫기]는 헤더에 유지. 카드를 누르면 기존 로비/타이틀 화면으로 간다.
- `center-cards.png`: 포켓몬센터. 회복/입원 카드 아래 설명 `포켓몬의 피로도를 회복합니다.` / `포켓몬의 부상을 치료합니다.`. 카드를 누르면 **포켓몬 고르기** 화면으로 바뀐다.
- `center-heal-detail.png`·`center-ui.png`: 회복/입원 상세. [돌아가기]로 카드 화면, **회복 1턴(날짜 전환 포함)·입원 무턴**, 회복 제목/카드 앞 모래시계.
- `battle-hub-ui` **11검사**(카드 2·이름 가운데·정사각 그림·모래시계·설명 없음·판 안·업그레이드/복귀/닫기), `center-ui` **18검사**(카드 2·이름/설명 가운데·정사각 그림·2단계·회복 1턴·입원 무턴·부상 치료·입원 3턴·아이콘), `center-turn` **5검사**(밤 회복→다음 날 낮·팝업 닫힘·목장 복귀). `typecheck`·`build`.

## 화면 배율 720 기준 UI 수정 (2026-10-23)

- 원인: `index.html`이 1280×720 body를 `--app-scale`로 확대·축소한다. 그래서 `94vh`/`92vh`는 창 실제 높이(예: 1908×920에서 865px)가 되어, 디자인 720px 밖으로 판이 커지고 풋터가 목록 위로 올라왔다.
- 수정: 스카이·센터·배틀·업그레이드 판 `max-height: 684px`(720-36), 순위표·일정 660px. 훈련 투자 화면은 판을 684px로 고정하고 6줄을 48px·border-box로 압축해 한 번에 보여 준다(넘칠 때만 `.training-alloc-list` 스크롤). `.sky-scene-foot`는 static으로 목록 아래에 둔다. 날씨 배너는 한 줄, 공용 업그레이드 왼쪽 카드는 높이에 맞춰 줄어든다.
- `training-ready-noscroll.png`(1280×720): 준비·훈련 화면의 장면이 잘리지 않고 오른쪽 스크롤바가 없다.
- `training-allocate.png`(1280×720), `training-allocate-wide.png`(1908×920): 초기화/완료가 목록과 겹치지 않고 판 안에 있다.
- `parttime-upgrade-wide.png`, `safari-upgrade-wide.png`, `standings-wide.png`, `schedule-wide.png`: 큰 창에서도 판·버튼이 화면 안에 들어온다.
- `training` **74검사** 통과(추가: `allocListFits` · `allocFooterBelow` · `allocButtonsSeparate` · `allocPanelFits`), `training-upgrade` 39검사, `standings`·`schedule` 검사, `typecheck`·`build`.

## 포켓몬센터 · 업그레이드 · 배틀 팝업 (2026-10-23)

- `center-service.png` — 운영 > 포켓몬센터 회복/입원 카드, 회복 후 피로도 0, 입원 시 부상 치료·3턴, **턴(낮) 그대로**. 회복/입원 모두 무료.
- `center-upgrade.png` — 센터 [업그레이드] B 패널, 시설 LV.1 구매(60,000→55,000G).
- `parttime-upgrade.png` — 아르바이트 [업그레이드], 경력 LV.1 구매(60,000→55,000G), 시급 +20% 표기.
- `safari-upgrade.png` — 사파리 로비 [업그레이드] 다이얼로그, 볼 증량 LV.3·볼 등급 하이퍼볼·서식지 LV.3·친화력 LV.3 구매(60,000→55,000G), 기본 3볼·5마리.
- `battle-hub.png` — 홈 배틀 직결 팝업, 프리배틀/타이틀매치 세로 카드 2장, [업그레이드]·[닫기].
- `battle-upgrade.png` — 배틀 업그레이드 4종(중급/고급 해금, 효율적인 싸움, 체력 배분) B 패널.
- `battle-lobby-lock.png` — 중급 해금 후 로비: 중급 활성, 고급 흑백 잠김 + `고급 배틀 · 잠김 (20,000G 해금)`.
- `safari-lobby-now.png` — 2배 글씨에서도 5×2 10장이 스크롤 없이 들어가는 카드(썸네일 3:1·설명 18px).
- `dev-center-images.png` — 개발자 모드 새 탭 `포켓몬센터`/`배틀`, 그림 슬롯 4개와 드래그/클릭 업로드(테스트 PNG 업로드 200 → `/assets/ui/center/heal.png` 200 → 삭제 200).
- 검증: `parttime` 43(우대 시급 20%·기술 +15% 확률), `safari` 60(5마리·3볼·5×2 무스크롤), `safari-catch` 49(슈퍼볼 1종·3개), `economy-parttime` 12(×1.8 시급), `home-menu` 23(배틀 직결), `fatigue` 22·`holiday` 14. `typecheck`·`build` 통과.
- 명령(하나씩; 게스트 IndexedDB 공유):
  ```powershell
  $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/parttime.png 1280 720 검증기록/probe/parttime.setup.js 500
  $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/safari.png 1280 720 검증기록/probe/safari.setup.js 500
  $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/safari-catch.png 1280 720 검증기록/probe/safari-catch.setup.js 500
  $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/economy-parttime.png 1280 720 검증기록/probe/economy-parttime.setup.js 300
  $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/home-menu.png 1280 720 검증기록/probe/home-menu.setup.js 300
  ```

## 친선전 3판 2선 · VS 기록 UI (2026-10-23)

- `friendly-series.png`: 팀 선택(6→3) 화면 가운데 VS 아래에 `3판 2선`·`0승 0패`·경기별 칸 3개(승/패/무) 표시. 아이템 이름은 12px, 레벨은 이름의 0.7em.
- 1차전이 끝나면 결과 창을 띄우지 않고 팀 선택 화면으로 돌아와 `1승 0패`와 승리 칸을 갱신한다. 2승/2패에서 시리즈가 끝나고 그때 1,000G·피로도(참가 전원 1회)·저녁 진행.
- `friendly-screen` **26검사**(기록칸·0승 0패·3칸·아이템 12px·레벨 0.7em·Tab 차단 포함), `friendly-result` **18검사**(1차전 뒤 복귀·1승 0패·2차전 승리·`friendlySeries:1:1`=WW·1,000G·밤).
- 리그 형식 상수는 `LEAGUE_MATCH_FORMAT='best-of-3'`·`LEAGUE_FINAL_FORMAT='best-of-5'`, CPU `SeriesFormat`에 `best-of-5` 추가(내 경기 진행 UI는 아직).

## 친선전 토요일 · 리그 화목토 · 일요일 휴일 (2026-10-23)

- `probe/holiday.setup.js` — 일요일(7일) HUD 요일 빨강, 외출 버튼 흑백/잠금, 훈련·배틀은 열림, 달력 일요일 3칸(7·14·21)·토요일 아님·범례, 외출 클릭 시 "휴일에는 외출을 할 수 없습니다!" 팝업, 턴 없음 **14검사**.
  - `npx electron scripts/shot-main.cjs 검증기록/probe/holiday.png 1280 720 검증기록/probe/holiday.setup.js 700`
- `schedule-spring` 17검사(토요일 6·13·20 친선전, 일요일만 빨강), `schedule-summer` 17검사(화·목·토 7라운드 + 토 결승·일 시상), `match-day` 19검사(토요일 경기 버튼), `game-time` 24검사(일요일만 빨강), `league-sim` 43검사(새 경기일).
- 캡처: `holiday.png`(일요일 외출 잠금 팝업), `schedule-spring.png`(토요일 친선전), `schedule-summer.png`(화목토 리그).

## 로그인 화면 (Google OAuth, 2026-10-18)

- 사이트 진입 시 `src/ui/loginScreen.ts`가 `#login-screen`을 덮는다. 배경은
  `자료/ui/title screen.png` → `public/assets/ui/title-screen.png`, 로고는
  `자료/ui/title logo.png` → `public/assets/ui/title-logo.png`.
- 로고 뒤의 금빛 호흡 후광은 뺐다. 배경 그림 자체에 흩어진 금빛 픽셀이 있어 CSS 사각형도 쓰지 않는다.
- `Google로 로그인`은 Supabase OAuth로 이동하고, 돌아오면 세션을 복원해 `이어하기`를 보여 준다.
  `게스트로 플레이`는 로컬 저장을 준비하고 로그인 화면을 유지한다. `다른 계정으로 로그인`은 로그아웃한다.
- 환경 변수가 없으면 Google 버튼은 “서버 연결이 아직 설정되지 않았습니다”로 안내한다.
  Supabase/Google 설정은 `인수인계/구글로그인.md` 참고.
- Electron은 Google OAuth 임베디드 웹뷰 제한 때문에 웹 로그인 안내를 낸다.
- 기존 probe가 로그인에 가리지 않도록 `shot-main.cjs`는 기본으로 `?skipLogin=1`을 붙인다.
  로그인 화면을 찍을 때만 `PBL_SHOW_LOGIN=1`을 준다.
- 확인값: 1672×941에서 로고 640×261·판 560×351, 배경 `cover`, 로고 `filter: none`,
  Google 버튼·G 로고·게스트 버튼·법적 링크 표시.
  게스트/이어하기 클릭 후에도 `#login-screen` 유지, `#map-screen` 없음, `body.map-open` 없음,
  커리어 저장소 준비. `login-guest`·`login-continue` probe 가 이 동작을 확인한다.
- 캡처: `probe/login-screen.png`, `probe/login-screen-mobile.png`, `probe/login-guest.png`,
  `probe/login-signed-in.png`, `probe/login-continue.png`, `probe/login-google.png`.
- **지도 씬 삭제**: 로그인 후 빈 지도로 넘어가던 `MapScreen`(`mapScreen.ts`/`mapScreen.css`)은 삭제됐다.
  `public/assets/ui/map-screen-1920.png`는 이제 홈 UI 배경으로만 쓰인다.

## DEV 런처·홈 UI 편집 화면 (2026-10-18)

- **개발 서버 전용**: 로그인 화면 우측 하단 `DEV` 버튼(`src/ui/loginScreen.ts`)은
  `import.meta.env.DEV` 일 때만 만든다. 빌드본에는 버튼이 없다.
- 메뉴 두 갈래: **배틀 시뮬레이터**는 로그인만 걷고 기존 선택/배틀 화면으로 들어간다.
  **홈 UI 개발중**은 `src/ui/devHomeScreen.ts` 를 열고 `body.dev-home-open` 을 쓴다.
- **로그인 씬 삭제**: 게스트/이어하기는 로그인 화면을 그대로 유지하고(무반응) 저장소만 준비한다.
  지도 배경은 `src/ui/mapBackground.ts`의 `MAP_SCREEN_BACKGROUND`(1920px 축소본)로
  홈 UI 루트가 직접 쓴다.
- 홈 UI: 지도 배경 위에 우측 상단 **포켓몬 불러오기**, 우측 하단 **휴지통 아이콘**.
  목록은 로스터 1083마리(초상화 지연 로딩, 이름·번호 검색, 2열 스크롤), 고르면 지도에 놓인다.
  그림은 배틀 `loadSpriteSet`의 Idle/Walk/Hurt `Anim`을 그대로 쓴다.
  마우스로 끌어 옮기고, 휴지통에 놓으면 삭제된다.
- **배틀식 모션**: 배틀과 같은 60틱 진행, `frameStarts` 프레임 계산, 8방향 row,
  빌려 쓴 Idle 의 절차적 호흡을 쓴다. 잡고 있는 동안은 정면(0행) Hurt 모션과 흔들기를 재생하고,
  놓으면 Idle/Walk 로 돌아간다. 클릭/드래그 때 네모 테두리는 없다(`filter`/`outline` 제거).
- **개발용 저장**: `localStorage['pbl-dev-home-v1']` 에 `{id,key,x,y}` 배열을 저장한다.
  로그인/게스트의 커리어 IndexedDB·Supabase 세이브와 완전히 별개다. 위치는 화면 백분율이라
  창 크기가 바뀌어도 같은 자리에 놓인다.
- **닫기/배포**: 홈 UI 좌측 상단 `나가기`는 화면을 닫고 새로고침해 로그인 화면으로 돌아간다.
  DEV 홈 화면은 메뉴에서 처음 열 때 `import('./ui/devHomeScreen')` 로 불러오므로,
  빌드본 엔트리 CSS에는 `.dev-home-*`가 들어가지 않는다(빌드 후 `dist/assets/*.css` 확인).
- **전환/배경**: 홈 UI 청크가 도착할 때까지 `#dev-home-pending`에 같은 지도 배경을 깔아
  남색이 비치지 않게 하고, 홈 UI가 뜨면 지운다. 루트는 CSS·inline `100vw/100vh`,
  html·body 초록 fallback, 지도 배경은 루트 한 겹. 지도 PNG는 1920×1071(3.1MB) 축소본이다.
- **클릭 튐 방지**: 지도는 루트 CSS 배경이 아니라 별도 `<img class="dev-home-bg">` 레이어
  (`translateZ(0)`)로 그리고, 루트는 `overflow: clip`·탭 하이라이트 제거, 검색 focus 는
  `preventScroll` 로 잡아 클릭/포커스 때 화면이 1px씩 튀지 않게 한다.
  **진짜 원인(2026-10-18 수정)**: `포켓몬 불러오기` 버튼 클래스가 body 클래스와 같은 `dev-home-open`
  이라, 버튼의 `:active { translateY(2px) }` 가 body 에 걸려 어딜 눌러도 화면 전체가 내려갔다 올라왔다.
  버튼은 `dev-home-load` 로 바꿨고, probe 의 `noActiveRuleOnBody` 가 body 에 걸리는 `:active` 규칙이
  없는지 확인한다.
- **산책/대기**: 한 개의 `requestAnimationFrame` 루프에서 10~20px/초로 현재 위치 주변
  80~320px를 향해 걷고, 도착하면 1.2~3.5초(20% 확률로 +3초) Idle 프레임을 재생한다.
  드래그 중에는 그 개체만 멈추고, 놓으면 다시 대기→산책을 반복한다. 위치 저장은 3초 간격/상태 전환 때만.
- **검증**: `probe/dev-home.setup.js` **34검사 통과** — DEV 버튼/메뉴, 홈 진입, `#dev-home-pending`
  지도 배경, body 전체 높이·html 초록 배경, 커리어 저장소 미생성, 목록 스크롤·검색(피카츄),
  추가·저장, 드래그 이동·저장, 드래그 중 Hurt, 휴지통 강조·삭제·저장, 스프라이트 로드·확대,
  filter/outline 없음, `#map-screen` 없음, 위치 이동·프레임 애니메이션.
  `probe/dev-battle.setup.js` **11검사 통과** — 로그인 제거, 지도 씬/DEV 홈 숨김, 기존 선택 화면 표시,
  게스트 저장소 미생성. `login-guest`·`login-continue` probe 는 로그인 유지/지도 씬 없음/저장소 준비를 확인한다.
  `npm run typecheck`·`npm run build` 통과.

## 세이브 계층 (2026-10-18)

- `probe/save-layer.setup.js` → **7검사 통과**: 저장/불러오기, JSON 내보내기, 다른 슬롯 가져오기,
  슬롯 목록, 잘못된 파일 거부, 미래 버전 거부, 삭제.
- IndexedDB 이름은 `pbl-career`, 저장소는 `saves`, 키는 `slot`이다. `CareerSaveV1`의
  `version`이 1이 아니면 거부하고, JSON 크기는 512KB로 제한한다.

## 클라우드 동기화 (2026-10-18)

- `probe/cloud-sync.setup.js` → **9검사 통과**: 최신 클라우드 다운로드, 최신 로컬 업로드,
  로컬만/클라우드만일 때 복사, 로컬+클라우드 저장, revision 충돌(`SaveConflictError`),
  게스트 세이브 승격, 승격 충돌.
- 실제 서버 대신 메모리 `FakeRemote`를 써서 `SyncedCareerStore` 로직만 검증했다.
  `SupabaseCareerStore`의 실제 읽기/쓰기는 메인 메뉴/새 게임을 붙일 때 Google 세션으로 확인한다.
- 계정별 로컬 캐시 DB는 `pbl-career-user-<id>`, 게스트는 `pbl-career`를 쓴다.
  저장은 로컬 먼저, 서버는 revision으로 충돌을 감지하고, 네트워크 오류면 pending으로 남긴다.

## 웹 배포·맵 지연 로딩 (2026-10-18)

- 공개 주소: https://brave-league.github.io/
- `probe/map-lazy.setup.js` → **5검사 통과**: 부팅 때 지금 맵 1장만 요청, 그 그림 로드,
  고르기 창을 열면 추가 요청(24장, 화면에 보이는 만큼), 다른 맵을 고르면 그 그림 로드·요청 추가.
- `probe/live-deploy.png`: 배포 주소를 Electron으로 열어 초기 맵 요청 1장·캔버스 표시·콘솔 오류 없음을 확인.
- 빌드 312MB / 37,184파일, GitHub Pages 무료 한도(1GB / 월 100GB soft) 안에 들어간다.

## 남아 있는 캔버스 글자 (킷 미지원, 의도된 것)

`src/game/game.ts` 의 FX 는 이제 데미지·회복·급소·효과·능력치·상태이상·특성·기절·빗나감·기술명(발동 순간 머리 위 팝업)을 모두 킷(`src/ui/battleFx.ts`)으로 그린다.
그래도 캔버스 글자로 남는 것은 도구/특성 교체 알림, "잠에서 깼다", 방어·조이기·입장 안내, 화면 위쪽 큰 공지처럼 **킷에 대응 자산이 없는 것들**뿐이다.

## 지속시간 '영구' 문구 (2026-10-17)

개발자 모드의 '지속시간' 탭에서 **영구**를 켜면 그 값은 `src/game/durations.ts` 의
`PERMANENT_TICKS`(1년 = 31536000틱, 525600초)가 된다. 그대로 초로 적으면 "525600초"라 읽을 수 없으므로
`src/game/durationText.ts` 가 자리에 맞는 말로 바꿔 준다 (`moveText.ts`·`abilityText.ts`·`items.ts`·`game.ts` 가 쓴다).

| 자리 | 영구일 때 | 예 |
| --- | --- | --- |
| `duringText()` — "~동안" | 배틀이 끝날 때까지 | `배틀이 끝날 때까지 날씨를 쾌청으로 바꾼다` |
| `spanText()` — 그 밖의 자리 | 배틀이 끝날 때까지 | `(배틀이 끝날 때까지, 기술을 쓸 때 33% 확률로 자신을 공격)` |
| `intervalText()` — "~마다"·"~뒤" | 1년 | `1년마다 최대 HP 의 1/40 을 회복한다` |

"배틀이 끝날 때까지마다"처럼 말이 겹치므로 `~마다`·`~뒤`·`~안에` 자리만 "1년"으로 적는다.

확인용 캡처·진단값은 `probe/permanent-text.png`, `probe/permanent-text.probe.json` 이다.
`probe/permanent-text.setup.js` 는 지속시간을 전부 영구로 바꾼 뒤 기술 666·특성 242·도구 168개의 설명을 만들어

- 5자리 이상 초(`525600초`)가 남아 있지 않은지
- "…동안"·"…마다"·"…뒤"가 겹친 문구가 없는지
- 자리별 기대 문구(약 30곳)가 들어 있는지
- 되돌렸을 때 설명이 처음과 **글자 하나까지** 같은지

를 확인하고, 마지막에 화면에 견본을 띄운다. 지속시간 파일(`public/assets/data/durations.json`)은 건드리지 않고
`STATS` 값만 바꿨다가 되돌린다 (`restore.identical` 로 확인).

2026-10-17 실행 결과: **9개 항목 모두 통과** (`restore.identical` 포함, 지속시간 파일 변화 없음).

## 복구·추가 검증 (2026-10-18)

- `src/game/game.ts`·`pokemon.ts`·`hit.ts` 의 한글 깨짐과 줄 손실을 복구했다. 복구 뒤
  `npm run typecheck`·`npm run build` 가 통과하고, 기존 probe 4종(총 58검사)이 전부 통과한다.
- `moveParser.ts` 의 `if (special)` 블록이 너무 일찍 닫히지 않아 `repeat`(역린류)·`rollout`·
  `leavesOneHp`·`defenseNotSpDef`·`usesUserDef`·`powerPerBoost` 등이 특수 기술에만 적용되던 문제를 고쳤다.
- 새 probe `probe/lock-sleep.setup.js` — 잠듦 피해가 잠을 깨지 않는지, 연속 공격이 빗나가면 남은 타격을
  취소하는지, 역린류가 되풀이 뒤 혼란을 남기는지, 고정 기술, 친밀도/레벨 기본값, 저주 두 종류를 확인한다.
  실행: `npx electron scripts/shot-main.cjs 검증기록/probe/lock-sleep.png 1280 760 검증기록/probe/lock-sleep.setup.js 500`
  (2026-10-18: 13검사 전부 통과)

### 역린류 되풀이 타이밍 수정 (2026-10-18)

- `src/game/pokemon.ts` 에 `outrageActive`(되풀이 진행 중)·`outrageContinuing`(첫 사용이 아닌 되풀이)을 추가했다.
- 첫 사용에서만 PP 를 1 깎고, 되풀이 타격은 PP·공통 쿨타임·기술 쿨타임을 보지 않고 `STATS.repeatInterval`(60틱 = 1초)
  간격으로 나간다. 마지막 PP 로 시작해도 끝까지 나간다 (pp 0 이 되어도 중간에 끊기지 않는다).
- 공통 쿨타임과 기술 쿨타임은 **마지막 타격이 끝난 뒤 한 번만** 건다. 마지막에는 `finishOutrage()` 가 혼란을 건다.
- `takeHit()`·`flinch()`·`interruptMove()` 가 되풀이 중에는 기술을 끊지 않는다 (피해는 그대로 받고, 넉백·경직·풀죽음만 없다).
- probe 검사: `repeat.one-pp-at-1s`(1 PP·60틱 간격), `repeat.ignores-cooldown`(쿨타임을 크게 남겨도 다음 타격),
  `repeat.cooldown-after`(시퀀스 중 쿨타임 0 → 끝난 뒤에만 걸림), `repeat.hit-does-not-cancel`(선딜/대기 중 피격·풀죽음),
  `repeat.finished-and-confused`(마지막 혼란·되풀이 해제).

## 미구현 기술 목록 (2026-10-18)

`검증기록/미구현-기술.md` 는 배울 수 있는 기술 780개를 `parseMove()` 로 해석한 결과에서
**아예 쓸 수 없는 기술 3개**와 **부가효과 일부 미구현 77개**를 뽑아 적은 목록이다.
`node scripts/move-gaps.mjs` 로 언제든 다시 뽑는다 (기계용 값은 `tmp/move-gaps.json`).

| 분류 | 전체 | 쓸 수 있음 | 부가효과 일부 미구현 | 쓸 수 없음 |
| --- | --- | --- | --- | --- |
| 물리 | 313 | 268 | 43 | 2 |
| 특수 | 215 | 183 | 32 | 0 |
| 변화 | 252 | 249 | 2 | 1 |
| 전체 | 780 | 700 | 77 | 3 |

- **쓸 수 없음** — 선택 화면에서 흐리게 보이고 배틀에서 고를 수 없다. 다크홀(잠든 상대 전용이라
  효과 문구를 해석하지 못함), 자연의은혜(나무열매에 따라 위력·타입이 바뀌는 효과), 고양이돈받기
  (이 게임에 돈 시스템이 없어 2026-10-18 에 미구현으로 막음) 셋이다.
- **부가효과 일부 미구현** — 쓸 수는 있고 첫 효과는 동작하지만, 설명 문구 한 줄 이상을 해석하지 못해
  선택 화면에 `부가효과 일부 미구현` 딱지가 붙는다. 목록은 빠진 효과별로 묶어 두었다 (77개).
- `moveParser.ts` 의 `if (special)` 블록이 일찍 닫히지 않아 `repeat`·`leavesOneHp`·`defenseNotSpDef`·
  `usesUserDef`·`powerPerBoost` 등이 특수 기술에만 적용되던 문제를 2026-10-18 에 고쳤다.

### 2026-10-18 에 추가로 구현한 묶음 (34개가 '쓸 수 있음'으로 이동)

- **벽 파괴·맹세**: 깨뜨리다·사이코팽·레이징불의 장막 파괴(레이징불의 폼 타입은 아직 남음).
  물의맹세·불꽃의맹세·풀의맹세·불꽃튀기기·꽃가루경단·노려맞히기는 `더블 전용` 표시.
- **능력치·HP·PP·회복 봉인**: G의힘(방어 -1·중력 1.5배), 힘흡수(상대 실효 공격만큼 회복·공격 -1),
  섀도스틸(올라간 랭크만 훔침), 사이코노이즈(2턴=20초 회복 봉인), 지옥찌르기(2턴=20초 소리 봉인),
  섬뜩한주문(마지막 기술 PP -3), 코어퍼니셔(최근 10초 안에 움직였으면 특성 봉인).
- **턴·반동·기타**: 거대해머(10초 재선택 불가), 로켓박치기(등장 첫 10초 방어 +1), 메테오빔(특수공격 +1),
  스케일샷(마지막 타격 뒤 방어 -1·스피드 +1), 3연화살(50% 방어 -1·30% 풀죽음), 땅고르기(스피드 -1),
  사우전드애로(비행·부유 관통·10초 지면화), 대검돌격(10초 피해 2배·확정 명중), 분노(10초 피격 시 공격 +1),
  분노의주먹(피격당 +50, 최대 6), 소란피기(30초 수면 방지), 잠깨움뺨치기·정신차리기(2배·상태 회복),
  물거품아리아(화상 회복), 휘적휘적포(50% 흡수·20% 화상·해동), 트라이어택·페이탈클로(상태이상),
  변덕레이저(30% 위력 2배), 받아던지기(우선도 -1).
- 확인: `npx electron scripts/shot-main.cjs 검증기록/probe/special-effects.png 1280 760 검증기록/probe/special-effects.setup.js 500`
  — 22검사 전부 통과. `npm run typecheck`·`npm run build` 통과.


### 이번에 채운 23종 (2026-10-17)

`검증기록/probe/simple-moves.setup.js` 가 한 판에서 직접 확인한다 (25개 검사 전부 통과 — 해석·위력·피해·카운터·
상태/랭크/HP·설명 문구·1500틱 시뮬레이션).

| 묶음 | 기술 | 동작 |
| --- | --- | --- |
| HP 비례 피해 | 분노의앞니·자연의분노·카타스트로피 | 상대의 남은 HP 의 1/2 (고정 피해) |
| | 죽기살기 | 상대의 HP 를 내 HP 까지 낮춘다 |
| | 목숨걸기 | 내 남은 HP 만큼 주고 자신은 쓰러진다 (투사체 대신 그 자리에서 판정) |
| | 사이코웨이브 | 레벨 × 0.5~1.5 (다른 피해와 같은 비율) |
| 가변 위력 | 기사회생·바둥바둥 | 내 HP 가 적을수록 20→200 |
| | 일렉트릭볼 | 내가 빠를수록 40→150 |
| | 자이로볼 | 내가 느릴수록 25 × 상대 스피드 ÷ 내 스피드 (최대 150) |
| | 묵사발·쥐어짜기·하드프레스 | 상대 HP 비율만큼 (최대 120 / 100) |
| 카운터 | 카운터·미러코트 | 1턴 안에 맞은 물리/특수 피해의 2배 |
| | 메탈버스트·앙갚음 | 1턴 안에 맞은 피해의 1.5배 |
| 상태·랭크·HP | 리프레시 | 자신의 화상·독·마비를 고친다 |
| | 브레이브차지 | 자신의 모든 상태이상을 고치고 특수공격·특수방어 +1 |
| | 자기암시 | 상대의 랭크 변화를 복사 |
| | 뒤집어엎기 | 상대의 랭크 변화를 뒤집는다 |
| | 아픔나누기 | 둘의 남은 HP 를 평균으로 |
| | 클리어스모그 | 피해를 주고 상대의 랭크 변화를 전부 되돌린다 |

- 카운터 계열은 `Pokemon.lastTaken`(마지막으로 맞은 피해·분류)과 `counterTicks`(`STATS.counterTicks` = 1턴)로
  판정한다. 맞은 기록이 없거나 분류가 다르면 실패하고, 한 번 돌려주면 그 기록을 지운다 (카운터로 받은 피해는
  다시 돌려주지 않는다).
- 목숨걸기는 맞고 나서 자신이 쓰러지는 기술이라, 기절하면 쏘아 둔 투사체가 지워지는 규칙(`checkFaints`)에
  걸리지 않도록 `resolveStrike` 에서 그 자리에서 판정한다.
- `은혜갚기`·`화풀이`는 `Build.friendship`(0~255, 기본 255)으로 위력을 정하고, `프레젠트`는 10% 회복·
  나머지 피해로 동작한다. `참기`·`원한`은 `bideTicks`·`grudgeTicks` 상태로 구현돼 있다.
- 남은 것: `가드셰어`·`파워셰어`·`스왑` 계열(능력치 실수치 교환), 다크홀·자연의은혜의 세부 효과.

## 상태연출 — 걸려 있는 동안 도는 상태이상 이펙트 (2026-10-18)

지금까지 상태이상은 **걸릴 때 한 번** 나오는 이펙트뿐이었다. 개발자 모드 F2 의 **'상태연출' 탭**에서
화상·독·맹독·마비·잠듦·얼음·혼란마다 그 위에 **계속 도는 연출**을 켤 수 있다.

| 항목 | 내용 |
| --- | --- |
| 표시 | 체크박스로 켜고 끈다. 처음에는 전부 꺼짐(지금까지의 화면과 같다) |
| 방식 | `초 동안`(timed) = 걸린 뒤 정한 시간만큼, `영구 반복`(permanent) = 풀릴 때까지 |
| 초 | 0.05 ~ 30초 (3 ~ 1800틱). 범위를 넘으면 `src/game/ailmentFx.ts` 가 자른다 |
| 저장 | `scripts/duration-settings.json` 의 `ailmentFx` + 게임이 읽는 `public/assets/data/durations.json` |
| 적용 | `src/game/data.ts` → `applyAilmentFx()` → `renderer.ts` 의 `drawAilmentFx()` |
| 나이 | `Pokemon.ailmentAge` · `confusionAge` (걸린 뒤 지난 틱). timed 는 이 값으로 끝을 판단한다 |

- timed 연출은 끝나기 직전 0.5초 동안 서서히 흐려진다. permanent 는 상태이상이 풀리거나 교체·치료되면 사라진다.
- 잠듦·혼란은 머리 위, 나머지는 몸 중앙에 그린다. 걸릴 때 나오는 이펙트와 같은 시트를 쓰되 프레임은 0 부터 다시 센다.
- 저장은 '지속시간' 탭과 같은 엔드포인트(`POST /__dev/duration-settings`)를 쓴다. 보내지 않은 묶음
  (`durations`·`damage`)은 파일에 있던 값을 그대로 둔다.
- probe `검증기록/probe/ailment-fx.setup.js` — 탭·7줄·켜기·초/영구 전환·초 입력 잠금·하한(3틱)·
  `ailmentFxActive()` 경계(89/90틱)·파일 저장·다른 묶음 보존·전부 끄기까지 **19검사 전부 통과**.
  산출물은 `probe/ailment-fx.png`·`.probe.json`·`.log.txt`.

## 메가진화 그래픽 21종 교체 (2026-10-18)

`자료/sprite/<번호>/mega/Walk-Anim.png` 의 새 메가 그래픽으로 `public/assets/sprite/<번호>/<폼>` 의 옛 그림을
교체했다. 새 그림 21종 = 캥카·대여르·마폭시·픽시·메가니움·번치코·쁘사이저·아쿠스타·칼라마네로·헤라크로스·
눈설왕·대짱이·보스로라·야도란·이상해꽃·장크로다일·전룡·찌르호크·피죤투·히드런·뮤츠X.
**새 그림의 크기는 일부러 키운 것**이라, 칸 크기를 새 그림 그대로 써서 게임에서도 커진 크기로 그린다
(예전 칸 높이 대비 1.2~2배, 대여르·야도란은 그대로, 뮤츠X는 새 그림이 0.7배로 작다).

- 예전 `copy-assets.mjs` 는 준비된 시트가 팩과 **칸 크기가 같을 때만** 갈아 끼웠다. 새 그림은 칸이 커서
  19종이 옛 팩을 그대로 쓰고 있었다. 이제 크기가 다르면 그 한 장으로 모습을 다시 짓는다:
  AnimData 의 칸 크기·그림자 시트를 새 그림에 맞추고, 팩이 남긴 옛 시트(Attack·Hurt 등)는
  `pruneUnusedSheets()` 로 치운다. 화면 배율 `<SpriteScale>` 통로는 남겨 두었지만 지금 자료에는 쓰지 않는다.
- `src/assets/animData.ts` 가 `<SpriteScale>` 을 읽고, `pokemon.ts`(머리 위치·그림자)·`renderer.ts`(몸·흔들기·교체 연출)·
  `megaFx.ts`(메가진화 연출 크기)가 `meta.scale` 을 함께 곱한다. 지금은 모두 1 이라 칸 크기가 곧 화면 크기다.
- 대여르·야도란은 새 그림이 예전과 같은 크기라 그림만 갈아 끼웠다. 나머지 19종은 새 칸 크기 그대로다.
- 대여르·야도란을 뺀 19종은 Walk 한 장으로 Attack·Hurt·Idle·Faint 를 절차 모션으로 그린다 (옛 팩의 개별 모션
  그림은 쓰지 않는다). 이로치는 자료에 새 그림이 없어 **옛 이로치 그림을 그대로** 쓴다 (칸 높이는 예전 그대로).
- 확인: `npx electron scripts/shot-main.cjs 검증기록/probe/mega-graphics.png 1280 760 검증기록/probe/mega-graphics.setup.js 800`
  — 21종 로드·칸/이미지 일치·새 크기 그대로(scale 1)·18종이 예전보다 큼·이로치(눈설왕)·전투 속 메가캥카가
  기본캥카보다 큼 **8검사 전부 통과**. 산출물 `probe/mega-graphics.png`·`.probe.json`·`.log.txt`.
  `npm run typecheck`·`npm run build` 도 통과.
- 2026-10-18 01:30 자료가 한 번 더 갱신되어(크기는 같고 그림 내용이 바뀜) public 의 21종 메가 폴더와 이로치
  19종 폴더를 지우고 다시 구웠다. 21/21 의 `Walk-Anim.png` 가 자료 원본과 해시까지 일치한다.

## 자폭기 판정 수정 (2026-10-18)

자폭·대폭발·미스트버스트·깜짝헤드가 **자신의 기절을 먼저 처리해서** 기술이 나가지 않던 문제를 고쳤다.
`useMove()` 가 쏘는 순간 `selfDamage` 로 자신을 먼저 기절시켰고, 같은 틱의 `checkFaints()` 가
날아가던 파동·투사체를 전부 지워 버렸다.

- `Game.paySelfDamage()` — 기술을 쓴 대가로 자신이 잃는 HP(자폭기면 기절).
- `Game.settleSelfDamage()` — 투사체·파동·부채꼴·낙하가 **맞았거나 사라졌을 때** 대가를 한 번만 낸다.
  `WeakSet` 으로 효과 객체마다 한 번만 내게 해서 두 번 깎이지 않는다.
- `Game.checkFaints()` — 다른 이유로 상대가 먼저 쓰러져 아래에서 효과를 지워야 할 때, 지우기 전에
  아직 남은 자폭 기술의 대가를 먼저 내고 `down` 을 다시 센다.
- 근거리·레이저·변화기·목숨걸기처럼 그 자리에서 판정이 끝나는 기술은 예전처럼 바로 낸다.
- 확인: `npx electron scripts/shot-main.cjs 검증기록/probe/explosion.png 1280 760 검증기록/probe/explosion.setup.js 500`
  — 자폭·대폭발·미스트버스트가 상대를 때린 뒤 자신이 기절, 범위 밖이면 상대 피해 없이 자신만 기절,
  깜짝헤드 정상/저HP, 일반 기술 대조군, 1500틱 시뮬레이션 **10검사 전부 통과**.
  `npm run typecheck`·`npm run build` 도 통과.

## 변신 기술·괴짜 특성 개편 (2026-10-18)

`자료/data/변신.json` 기준으로 `Pokemon.transformInto()` 와 `Game` 의 변신/괴짜 발동을 다시 짰다.

- **복사**: 현재 모습·폼(entry·스프라이트·이름), 타입·기본 타입, 특성, HP 외 최종 능력치, 기술 4개
  (PP 각 5, 원래 최대 PP가 5보다 작으면 그 값), 랭크(명중·회피 포함)·랭크 타이머, 급소율 상승·확정 급소,
  분노의주먹 피격 횟수, 현재 몸무게(weightScale 포함), 성별, 이로치.
- **유지**: HP·최대 HP, 레벨, 도구, 친밀도, 상태이상. 교체·기절하면 원래 메타몽으로 돌아간다.
  위액 같은 특성 봉인은 ID만 복사하고 봉인은 풀린다.
- **실패**: 대타 뒤, 이미 변신한 상대/자신, 일루전, 구멍파기·공중날기 등으로 사라진 턴,
  트릭가드·방어 태세, 황금몸.
- **기술 잠금**: 사슬묶기는 해제, 트집은 유지, 앙코르는 유지. 앙코르가 가리키는 기술이 새 목록에 없으면
  앙코르가 끝날 때까지 발버둥만 쓰고, 끝나면 복사 기술이 돌아온다. 구애 시리즈의 변신 잠금은 풀어
  첫 복사 기술을 고를 수 있게 한다.
- **괴짜**: 구현체를 `abilities.ts` 에 넣고 '폼체인지·변신이 없음' 이유 목록에서 뺐다. 등장 즉시(설치기 전)
  앞의 상대에게 변신하고, 베낀 특성의 등장 효과는 같은 등장에서 다시 발동하지 않는다.
- 확인: `npx electron scripts/shot-main.cjs 검증기록/probe/transform.png 1280 760 검증기록/probe/transform.setup.js 500`
  — 변신 복사 항목·HP/레벨/도구 유지·사슬묶기/트집/앙코르·교체 복귀·기절 복귀·괴짜 자동 발동·실패 조건
  **12검사 전부 통과**. 산출물 `probe/transform.png`·`.probe.json`·`.log.txt`.
  `npm run typecheck`·`npm run build` 도 통과.

## 대타출동 인형 그래픽·이동 잠금 (2026-10-18)

`자료/move_VFX/0300/Substitute.png`(107×30, 5방향)를 `public/assets/sprite/substitute.png` 로 복사하고,
대타출동 중에는 포켓몬 대신 인형 그림을 그린다.

- **그림**: `src/assets/substitute.ts` 가 알파 경계로 5프레임(앞·앞측·옆·뒤측·뒤)을 자른다. 게임의 8방향으로
  매핑하고 오른쪽 계열은 좌우를 뒤집는다. `Renderer.drawSprite()` 의 `subHp > 0` 분기가 원본 픽셀 밀도
  (3배)로 인형을 그리고, 항상 상대 쪽을 바라본다. HUD 이름·HP·초상화는 원래 포켓몬 유지, 머리 위 표시는
  인형 키에 맞춰 낮춘다.
- **이동 잠금**: `Pokemon.immobile`(뿌리박기 또는 subHp > 0)로 이동·대쉬·공격 중 접근/유턴/순간이동을
  막고, 넉백도 밀리지 않는다. 기술은 그대로 쓸 수 있고, 근접기는 인형 자리에서 손이 닿는 거리에만 닿는다.
  강제 교체는 기존 규칙대로 허용한다.
- **복귀**: subHp가 0이 되면 즉시 원래 모습·이동으로 돌아온다. 교체하면 대타가 사라지고, 기절하면 인형도
  사라진다.
- 확인: `npx electron scripts/shot-main.cjs 검증기록/probe/substitute.png 1280 760 검증기록/probe/substitute.setup.js 500`
  — 시트 로드·5→8방향·대타 생성·이동/대쉬/넉백 잠금·기술 사용·깨짐 후 이동 복귀·교체/기절 소멸
  **9검사 전부 통과**. 산출물 `probe/substitute.png`·`.probe.json`·`.log.txt`.
  `npm run typecheck`·`npm run build` 도 통과.

## 2026-10-27 스폰서 강제 팝업 로고 표시

- 기존 정규시즌 세이브로 "스폰서 기능이 업데이트되었습니다!" 팝업을 띄웠을 때 후보 버튼 8개의 로고가
  팝업이 열리는 **순간** 모두 표시되는지 확인했다 (수정 전에는 `complete=false`/`naturalWidth=0`).
- `probe/sponsor-images.*`: 8장 모두 `complete=true`, 자연 크기 256×256, 표시 58×58, 재열기·업그레이드 탭 정상.
- `probe/sponsor-contract-popup.*`: 기존(스폰서 이전, `season14:v1` 없음 · 겨울 5일) 세이브 → 강제 팝업 →
  계약 탭 8개 로고 표시. `typecheck`·`build` 통과.







