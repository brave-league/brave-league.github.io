import { preloadItemIcons } from './assets/itemIcon';
import { preloadMegaFx } from './assets/megaFx';
import { preloadSwapFx } from './assets/releaseFx';
import { preloadRings } from './assets/ring';
import { loadMegaForms, loadRoster, type RosterEntry } from './assets/roster';
import { loadSpriteSet } from './assets/spriteSet';
import { preloadVfx } from './assets/vfx';
import { createAuthService } from './app/auth';
import { SupabaseCareerStore, SyncedCareerStore } from './app/cloudSave';
import { accountDbName, guestDbName, LocalCareerStore, type CareerStore } from './app/save';
import { TICK_MS, VIEW_H, VIEW_W } from './config';
import { ABILITIES } from './game/abilities';
import { ABILITY_TEXT } from './game/abilityText';
import { ailmentFxSetting, ailmentFxSettings } from './game/ailmentFx';
import { defaultBuild } from './game/build';
import { DATA, loadGameData } from './game/data';
import { DAMAGE_DEFS, damageValue } from './game/damage';
import { Game, type TeamSetup } from './game/game';
import { FIELD } from './game/field';
import { hitInfo } from './game/hit';
import { currentMap, ensureMapImage, loadMaps, mapList, useMap, type MapDef } from './game/maps';
import type { MegaLook } from './game/pokemon';
import { STATS } from './game/stats';
import { BattleCamera } from './render/camera';
import { Renderer } from './render/renderer';
import { BattleFX } from './ui/battleFx';
import { BattleHud } from './ui/battleHud';
import type { DevTools } from './ui/devTools';
import { MegaButton } from './ui/megaButton';
import { MoveDemo } from './ui/moveDemo';
import { MovePanel } from './ui/movePanel';
import type { DevHomeScreen } from './ui/devHomeScreen';
import { LoginScreen, shouldShowLogin } from './ui/loginScreen';
import { MAP_SCREEN_BACKGROUND } from './ui/mapBackground';
import { SelectScreen, type Pick, type TeamPick } from './ui/selectScreen';
import { TeamBar } from './ui/teamBar';
import type { AuthProfile } from './shared/types';

const MAX_STEPS_PER_FRAME = 5;

async function main(): Promise<void> {
  // 사이트에 들어오면 로그인 화면을 먼저 보여 준다. 아래 로딩(맵·로스터·기술)이 끝날 때까지
  // 덮고 있다가, Google 로그인/게스트를 고르면 걷힌다. 검증 캡처는 ?skipLogin=1 로 건너뛴다.
  const auth = createAuthService();
  let profile: AuthProfile | null = null;
  let careerStore: CareerStore | null = null;
  let syncedCareer: SyncedCareerStore | null = null;
  // DEV 홈 청크가 도착할 때까지 로그인 화면 뒤에 깔아 둘 지도 배경.
  let devPending: HTMLElement | null = null;
  function showDevHomePending(): void {
    if (devPending) return;
    const pending = document.createElement('div');
    pending.id = 'dev-home-pending';
    pending.style.cssText = `position:fixed;inset:0;z-index:949;background:#6cbf3a url("${MAP_SCREEN_BACKGROUND}") center/cover no-repeat;`;
    document.body.append(pending);
    devPending = pending;
  }
  function clearDevHomePending(): void {
    devPending?.remove();
    devPending = null;
  }
  // 개발 서버 전용 홈 UI 편집 화면. 로그인 지도와 저장 데이터를 섞지 않는다.
  // DEV 메뉴에서 처음 열 때 동적 import 해서 빌드본의 엔트리 CSS/JS에 섞이지 않게 한다.
  // 변수 자체를 클로저 안에서 대입하면 TS 가 바깥에서 null 로 좁혀 버리므로 홀더를 쓴다.
  const devScreen: { home: DevHomeScreen | null } = { home: null };
  let devRoster: RosterEntry[] = [];
  async function openDevHome(): Promise<void> {
    if (!devScreen.home) {
      const { DevHomeScreen: Screen } = await import('./ui/devHomeScreen');
      devScreen.home = new Screen();
      if (devRoster.length > 0) devScreen.home.setRoster(devRoster);
    }
    devScreen.home.show();
    clearDevHomePending();
  }
  const login = shouldShowLogin()
    ? new LoginScreen({
        auth,
        onGuest: () => {
          profile = null;
          syncedCareer = null;
          careerStore = new LocalCareerStore(guestDbName());
        },
        onSignedIn: (next) => {
          profile = next;
          const local = new LocalCareerStore(accountDbName(next.id));
          const synced = new SyncedCareerStore(local, new SupabaseCareerStore());
          syncedCareer = synced;
          careerStore = synced;
          // 로그인 직후 로컬/클라우드 세이브를 맞춘다. 실패해도 로컬로 플레이는 계속된다.
          void synced.sync().catch((error) => console.warn('세이브 동기화 실패', error));
        },
        // DEV 메뉴는 개발 서버에서만 만든다. 배틀은 기존 선택/배틀 화면을 그대로 쓰고,
        // 홈 UI는 로그인 지도와 별개의 편집 화면을 연다.
        dev: import.meta.env.DEV
          ? {
              onBattle: () => {},
              onHome: () => {
                // DEV 홈 청크를 불러오는 동안 뒤의 선택 화면(남색)이 비치지 않도록
                // 같은 지도 배경을 먼저 띄운다. 홈 UI가 뜨면 이 배경은 지운다.
                showDevHomePending();
                void openDevHome().catch((error) => {
                  clearDevHomePending();
                  console.error('홈 UI 개발 화면을 열지 못했습니다', error);
                });
              },
            }
          : undefined,
      })
    : null;
  /** 로그인/게스트 저장소의 로컬·클라우드 세이브를 맞춘다 (개발 콘솔·다음 화면에서 쓴다). */
  async function syncCareer() {
    return syncedCareer ? syncedCareer.sync() : null;
  }

  const canvas = document.getElementById('game') as HTMLCanvasElement;
  // 맵 목록(맵 그림까지)과 포켓몬 목록·기술 데이터를 함께 받아 온다. 맵이 정해진 다음에야
  // 배경을 까는 렌더러와 카메라(맵 크기·맵별 확대 비율을 쓴다)를 만들 수 있다.
  const [, roster] = await Promise.all([loadMaps(), loadRoster(), loadGameData()]);
  // DEV 홈 UI는 로스터가 준비된 뒤부터 목록을 채운다 (먼저 열었으면 이때 채워진다).
  devRoster = roster;
  devScreen.home?.setRoster(roster);
  // 메가스톤 -> 메가진화한 모습 (스톤 92개 중 이 게임에 그 모습이 있는 것만)
  const megaForms = await loadMegaForms();
  preloadVfx();
  // 발밑의 진영 링도 미리 받아 둔다 (배틀이 시작되자마자 보이도록).
  preloadRings();
  // 교체 연출(볼에서 나오기·볼로 들어가기)의 볼·섬광·레이저 그림도 미리 받아 둔다
  // (첫 교체 때 불러오기를 시작하면 그 연출이 통째로 건너뛰어진다).
  preloadSwapFx();
  // 메가진화 연출(빛 띠·흰 구체·무지개 마크·금빛 섬광이 한 장에 합쳐진 시트)도 같은 까닭으로 미리 받아 둔다.
  preloadMegaFx();
  const renderer = new Renderer(canvas, currentMap());
  // 배틀 카메라: 두 포켓몬을 함께 비추면서, 붙어 있으면 그 맵의 확대 비율(기본은 맵 세로의 70% = 1.43배)로
  // 당기고 멀어지면 둘 다 화면에 남을 때까지 물러난다 (render/camera.ts). 기술시연 창은 자기 카메라를 쓴다.
  const camera = new BattleCamera();
  // 화면 양옆의 팀 줄. 직접 조작하는 쪽은 아이콘을 필드(캔버스)로 끌어다 놓아 교체한다.
  const teamBar = new TeamBar(
    [document.getElementById('team-left')!, document.getElementById('team-right')!],
    canvas,
  );
  // 배틀 HUD: 필드 위쪽 좌/우에 이름·타입·HP·몬스터볼 판을 얹는다 (ui/battleHud.ts)
  const battleHud = new BattleHud(document.getElementById('field')!);
  // 기술 패널: 화면 아래 좌/우에 기술 칸과 PP 를 얹는다 (ui/movePanel.ts)
  const movePanel = new MovePanel(document.getElementById('field')!);
  // 기술 패널 가운데 위의 메가진화 아이콘 (필드 칸에 얹는다)
  const megaButton = new MegaButton(document.getElementById('field')!);
  const demo = new MoveDemo(currentMap());

  let game: Game | null = null;
  let debug = false;
  /**
   * 히트스톱: 이 시각(performance.now)까지는 판정을 멈추고 연출만 흐르게 한다.
   * 킷은 임팩트·급소 때 게임 루프를 멈추라고 권한다 (fx.js 의 hitstop).
   */
  let hitstopUntil = 0;

  /**
   * 배틀 연출(fx): 기술명 팝업 · 데미지 숫자 · 랭크 화살표 · 기절 임팩트 (ui/battleFx.ts).
   * 자리는 월드 좌표로 넘기고, 이 클래스가 카메라를 되짚어 필드 칸의 CSS px 로 옮긴다.
   * 캔버스에 얹는 것(임팩트·흔들림)은 frame() 으로 꺼내 renderer 에 넘긴다.
   */
  const fx = new BattleFX(document.getElementById('field')!, {
    view: { width: VIEW_W, height: VIEW_H },
    // 선택 화면 뒤(배틀 없음)에는 연출도 없다: 카메라를 주지 않으면 월드 전체가 한 화면인 것으로 본다.
    camera: () => (game ? camera : null),
    assetBase: 'assets/hud/1x/',
    onHitstop: (ms) => {
      hitstopUntil = performance.now() + ms;
    },
  });

  function backToSelect(): void {
    game = null;
    // 배틀 화면을 떠나므로 연출(이름표·글자)도 남기지 않는다.
    fx.reset();
    select.show();
  }

  /**
   * 배틀장(맵)을 고른다: 배경 그림·기억해 둔 맵·선택 화면의 표시까지 한자리에서 바꾼다.
   * 선택 화면에서 게임 시작 밑의 배틀장 한 칸(고르는 창)과 개발자 모드 '맵' 탭이 함께 쓴다.
   * 그림은 부팅 때 전부 받아 두지 않으므로, 고른 맵의 그림만 뒤에서 받아 온다
   * (renderer 는 같은 맵 객체를 들고 있어 그림이 도착하면 다음 프레임부터 보인다).
   * 다음 배틀은 이 맵에서 시작한다.
   */
  function chooseMap(map: MapDef): void {
    useMap(map);
    renderer.setMap(map);
    select.refreshMaps();
    void ensureMapImage(map);
  }

  /** 이 포켓몬이 지닌 메가스톤이 이 포켓몬의 것이면, 메가진화한 모습의 스프라이트까지 불러온다. */
  async function megaOf(pick: Pick): Promise<MegaLook | null> {
    const form = pick.build.item ? megaForms[pick.build.item] : undefined;
    if (!form || form.fromKey !== pick.entry.key) return null;
    // 이로치·성별은 메가진화한 모습에도 물려준다. 그 모습에 그런 그림이 없으면 loadSpriteSet 이
    // 알아서 있는 그림(일반판·기본 그림)을 쓴다. 메가진화한 모습은 아직 성별 그림을 따로 두지 않는다.
    return { entry: form.form, sprites: await loadSpriteSet(form.form, pick.shiny, pick.gender === 'female') };
  }

  /** 팀 전원의 스프라이트를 불러와 배틀에 넘길 꼴로 만든다. 포켓몬 하나만 넘기면 한 마리짜리 팀으로 친다. */
  async function loadTeam(side: Pick | TeamPick): Promise<TeamSetup> {
    const team: TeamPick =
      'members' in side ? side : { members: [side], control: 'ai', autoSend: true, mega: 'auto' };
    const members = await Promise.all(
      team.members.map(async (pick) => ({
        ...pick,
        // 암컷 그림이 따로 있는 포켓몬은 그 그림을 불러온다 (없으면 수컷과 같은 그림이 온다).
        sprites: await loadSpriteSet(pick.entry, pick.shiny, pick.gender === 'female'),
        mega: await megaOf(pick),
      })),
    );
    return { members, control: team.control, autoSend: team.autoSend, mega: team.mega };
  }

  /** 양쪽 팀이 지닌 도구 id 를 모은다 (배틀 화면에 아이콘이 바로 보이도록 미리 불러 두려고). */
  function itemsOf(side: Pick | TeamPick): string[] {
    const picks = 'members' in side ? side.members : [side];
    return picks.map((pick) => pick.build.item).filter((id): id is string => id !== null);
  }

  async function startBattle(left: Pick | TeamPick, right: Pick | TeamPick): Promise<void> {
    preloadItemIcons([...itemsOf(left), ...itemsOf(right)]);
    // 고른 맵의 그림이 아직 오는 중이면, 배틀이 시작되기 전에 마저 받는다 (빈 배경으로 시작하지 않게).
    await ensureMapImage(currentMap());
    game = new Game(await Promise.all([loadTeam(left), loadTeam(right)]), backToSelect);
    game.debug = debug;
    // 이 배틀의 연출(fx)을 붙인다. 배틀 안의 사건(피해·랭크·상태이상·기절)이 여기로 흘러 들어간다.
    game.fx = fx;
    fx.reset();
    // 시작 자리에서 밀려 들어오지 않게, 카메라도 곧바로 제자리에 맞춘다.
    camera.snap(game);
    demo.close();
    select.hide();
  }

  // 개발자 모드는 개발 서버로 실행했을 때만 있다. 빌드본에는 코드도 들어가지 않는다.
  let devTools: DevTools | null = null;
  /** 개발자 모드를 열거나 닫는다 (버튼 또는 F2). */
  async function toggleDevTools(): Promise<void> {
    if (devTools?.isOpen) {
      devTools.close();
      return;
    }
    if (!devTools) {
      const { DevTools } = await import('./ui/devTools');
      devTools = new DevTools({
        onDemo: (move) => {
          const [user, target] = select.picks();
          void demo.open(user, target, move);
        },
        // 개발자 모드 '맵' 탭에서 맵을 고르면 바로 그 맵으로 바뀐다 (배경·선택 화면까지).
        onPickMap: chooseMap,
      });
    }
    devTools.open();
  }

  const select = new SelectScreen(
    roster,
    megaForms,
    startBattle,
    (user, target, move) => {
      void demo.open(user, target, move);
    },
    chooseMap,
    import.meta.env.DEV ? () => void toggleDevTools() : undefined,
  );
  // 선택 화면까지 준비됐다. 게스트를 먼저 눌렀으면 이때 로그인 화면이 걷힌다.
  login?.markReady();

  // 개발 중 콘솔에서 상태를 들여다보거나 수동으로 진행시키기 위한 훅
  if (import.meta.env.DEV) {
    // 특성을 새로 구현하고 설명(abilityText.ts)을 빠뜨렸으면 알린다.
    const untold = Object.keys(ABILITIES).filter((id) => !ABILITY_TEXT[id]);
    if (untold.length > 0) console.warn(`설명이 없는 특성: ${untold.join(', ')}`);
    Object.assign(window, {
      __pbl: {
        roster,
        renderer,
        camera,
        fx,
        startBattle,
        demo,
        select,
        auth,
        login,
        get devHome() {
          return devScreen.home;
        },
        get careerStore() {
          return careerStore;
        },
        get syncedCareer() {
          return syncedCareer;
        },
        syncCareer,
        get profile() {
          return profile;
        },
        data: DATA,
        stats: STATS,
        // 개발자 모드에서 바꾼 피해량·상태연출 (검증용 probe 가 읽는다)
        damage: { defs: DAMAGE_DEFS, value: damageValue },
        ailmentFx: { all: ailmentFxSettings, setting: ailmentFxSetting },
        defaultBuild,
        hitInfo,
        maps: mapList(),
        chooseMap,
        get map() {
          return currentMap();
        },
        get game() {
          return game;
        },
        field: FIELD,
      },
    });
  }

  window.addEventListener('keydown', (event) => {
    if (event.code === 'F1') {
      event.preventDefault();
      debug = !debug;
      if (game) game.debug = debug;
    }
    // F2: 개발자 모드 (개발 서버로 실행했을 때, 배틀 중이 아닐 때만)
    if (event.code === 'F2' && import.meta.env.DEV && !game) {
      event.preventDefault();
      void toggleDevTools();
    }
    // F3: 배틀 카메라의 자동 줌아웃 (개발 서버로 실행했을 때만).
    // 꺼 두면 둘이 멀어져도 확대한 채로 있어서, 화면 밖으로 나간 쪽을 가장자리 화살표로 알린다.
    if (event.code === 'F3' && import.meta.env.DEV) {
      event.preventDefault();
      camera.autoZoomOut = !camera.autoZoomOut;
      // 켠 채인지 끈 채인지 알림으로 보여 준다 (알림은 카메라를 따라가지 않는다).
      if (game) {
        game.notice(
          `카메라 자동 줌아웃 ${camera.autoZoomOut ? '켬' : '끔 · F3 으로 다시 켭니다'}`,
          camera.autoZoomOut ? '#9fe6a0' : '#ffd27f',
        );
      }
    }
    if (!game) return;
    if (event.code === 'KeyR') {
      game.reset();
      // 다시 시작하면 포켓몬이 시작 자리로 돌아가므로 카메라도 같이 돌아간다.
      camera.snap(game);
    }
    if (event.code === 'Escape') backToSelect();
    // 교체: 왼쪽은 1~6, 오른쪽은 Shift+1~6 (직접 조작하는 쪽만). 옆줄의 아이콘을 끌어다 놓아도 된다 (ui/teamBar.ts).
    const digit = /^Digit([1-6])$/.exec(event.code);
    if (digit && !event.repeat) {
      const side = event.shiftKey ? 1 : 0;
      if (game.isManual(side)) game.requestSwitch(side, Number(digit[1]) - 1);
    }
  });


  // 로직은 60Hz 고정 스텝, 렌더는 화면 주사율에 맞춘다.
  let last = performance.now();
  let accumulator = 0;
  function frame(now: number): void {
    // 카메라가 프레임 사이의 시간만큼 부드럽게 따라가도록, 지난 프레임과의 간격을 넘긴다.
    const dt = now - last;
    last = now;
    // 히트스톱(fx): 멈춰 있는 동안에는 밀린 시간을 버린다. 그래야 멈춘 뒤에 한꺼번에 몰아 진행하지 않는다.
    // 연출(임팩트·글자·흔들림)은 게임 틱과 무관하게 스스로 흐르므로 계속 보인다.
    if (now < hitstopUntil) {
      accumulator = 0;
    } else {
      accumulator += dt;
      let steps = 0;
      while (game && accumulator >= TICK_MS && steps < MAX_STEPS_PER_FRAME) {
        game.step();
        accumulator -= TICK_MS;
        steps++;
      }
      if (!game || steps === MAX_STEPS_PER_FRAME) accumulator = 0;
    }
    // 배틀 중에만 카메라를 넘긴다 (선택 화면 뒤는 배경만 그리므로 맵 전체가 보인다).
    renderer.draw(game, game ? camera.update(game, dt) : undefined, fx.frame());
    teamBar.update(game);
    movePanel.update(game);
    megaButton.update(game);
    battleHud.update(game);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

main().catch((error) => {
  console.error(error);
  document.body.insertAdjacentHTML(
    'beforeend',
    `<pre style="position:fixed;top:0;left:0;margin:16px;color:#fff">${String(error)}</pre>`,
  );
});
