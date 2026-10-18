# 인수인계 — 다음 대화는 이 폴더부터

포켓몬 배틀 리그(Pokemon Battle League) 작업 인수인계.
다음 대화를 시작할 때 **이 파일 → `fan-vanish.md`** 순서로 읽으면 바로 이어서 할 수 있다.
(이 프로젝트는 코드에 한국어 주석을 자세히 다는 방침이라, 세부 의도는 소스 주석에 더 정확히 적혀 있다.)

> **리그 경영 게임(FM 매니저식)으로 확장하는 작업은 [`리그게임.md`](./리그게임.md)를 먼저 읽는다.**
> 이 파일은 배틀 엔진·기술·VFX의 현재 상태를, `리그게임.md`는 저장·메뉴·숙소·리그 루프·웹 구조를 맡는다.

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
- 검증: `probe/dev-home.setup.js` 33검사, `probe/dev-battle.setup.js` 11검사,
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

## 다음 대화 시작점 (2026-10-18)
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
| `npm run dev` | 개발 서버. 선택 화면에 '개발자 모드' 버튼이 보인다 |
| `npm run dev:web` | 개발자 모드 없이 웹만 |
| `npm run assets` | 자료를 다시 굽는다. `scripts/move-settings.json`·`scripts/map-settings.json`·`scripts/duration-settings.json` 을 **손으로** 고쳤거나 `자료/맵` 에 맵 그림을 넣었으면 반드시 이것 |
| `npm run fetch-gender` | 포켓몬 성비를 PokeAPI 에서 받아 `scripts/gender-rate.json` 을 채운다 (인터넷 필요) |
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
