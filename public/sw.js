// 게임 그림·데이터 캐시 서비스워커 (2026-10-21, src/app/serviceWorker.ts 가 배포본에서만 등록한다).
// GitHub Pages 는 모든 파일에 max-age=600(10분)만 줘서, 10분이 지나면 브라우저가 그림을 쓰기 전에 서버에 다시 물어본다.
// 그 사이 스카이 UI(CSS 배경 조각)가 글자보다 늦게 뜨던 문제를 막으려고, assets/ 아래 파일은 한 번 받으면 여기서 바로 꺼내 쓴다.
// - 버전: 등록 주소 ?v=<빌드 id>. 새로 배포하면 새 캐시(pbl-assets-<v>)로 갈아타고 옛 캐시는 지운다.
// - 화면 이동(HTML)은 network-first 로 새 index.html 을 받고, 실패할 때만 마지막 index.html 을 쓴다.
// - assets/ 가 아닌 요청(로그인·Supabase 등)은 건드리지 않는다.
const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const CACHE = `pbl-assets-${VERSION}`;
const SCOPE = new URL('./', self.location.href);

// 설치할 때 미리 넣어 두는 작은 그림 (스카이 UI 조각·로그인 배경). 큰 계절 지도는 처음 쓸 때 담긴다.
const INDEX = new URL('index.html', SCOPE).href;
const PRECACHE = [
  'index.html',
  ...['tl', 't', 'tr', 'l', 'c', 'r', 'bl', 'b', 'br'].map((p) => `assets/ui/home/sky/button-${p}.png`),
  ...[1, 2, 3, 4, 5, 6].flatMap((n) => ['l', 'm', 'r'].map((p) => `assets/ui/home/sky/expanded_${n}-${p}.png`)),
  'assets/ui/brave/login.png',
  'assets/ui/title-logo.png',
  'assets/ui/home/gear.png',
  'assets/ui/home/backpack2.webp',
  'assets/ui/home/calander.webp',
  // 스폰서 (2026-10-27): 강제 계약 팝업이 처음 열릴 때 로고가 비지 않게 미리 캐시한다
  'assets/ui/home/sponsor.webp',
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `assets/ui/sponsor/0${n}.webp`),
  'assets/ui/tutorial/elete.webp',
  // 스토리 (2026-10-25): 첫 실행 튜토리얼2 를 오프라인에서도 재생할 수 있게
  'assets/data/stories.json',
  'assets/data/story_characters.json',
  ...['오로라/기본.webp', '오로라/기본2.webp', '유리/기본.webp', '카일/기본.webp'].map(
    (file) => `assets/ui/story/characters/${file}`,
  ),
  'assets/ui/icons/timer-icon.png',
  'assets/ui/center/heal.png',
  'assets/ui/center/hospital.png',
  'assets/ui/battle/free.png',
  'assets/ui/battle/title.png',
  ...['power', 'construction', 'delivery', 'center', 'pharmacy', 'haunt', 'polar'].map(
    (job) => `assets/ui/parttime/${job}.png`,
  ),
].map((path) => new URL(path, SCOPE).href);

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      // 하나가 실패해도 설치는 계속한다
      Promise.all(PRECACHE.map((url) => cache.add(url).catch(() => undefined))),
    ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('pbl-assets-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // 화면 이동(HTML)은 항상 네트워크에서 새로 받는다. 설치 앱이 옛 index.html 을 계속 켜는 것을 막는다.
  // 게임 주소(…/ · …/index.html)만 다룬다 — 홍보 사이트(promo/) 같은 다른 페이지를 게임 index.html 자리에 넣지 않게 (2026-10-28)
  if (request.mode === 'navigate') {
    if (url.pathname !== SCOPE.pathname && url.pathname !== new URL(INDEX).pathname) return;
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((response) => {
          if (response.ok) caches.open(CACHE).then((cache) => cache.put(INDEX, response.clone())).catch(() => undefined);
          return response;
        })
        .catch(async () => (await caches.match(INDEX)) || Response.error()),
    );
    return;
  }
  if (!url.pathname.startsWith(`${SCOPE.pathname}assets/`)) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      // 주소 뒤 ?v= 같은 꼬리(편집기 미리보기 등)는 무시하고 찾는다
      const hit = await cache.match(request, { ignoreSearch: true });
      if (hit) return hit;
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') cache.put(request, response.clone()).catch(() => undefined);
      return response;
    }),
  );
});
