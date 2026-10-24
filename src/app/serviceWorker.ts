// 배포본(웹)에서만 그림 캐시 서비스워커(public/sw.js)를 등록한다 (2026-10-21).
// 개발 서버(DEV)·일렉트론(app://)·http 원격 주소에서는 등록하지 않는다 (서비스워커는 https 또는 localhost 에서만 된다).
// 빌드 id(__BUILD_ID__, vite.config.ts define)가 바뀌면 등록 주소가 바뀌어 새 서비스워커·새 캐시로 갈아탄다.

export function registerAssetCache(): Promise<ServiceWorkerRegistration | null> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return Promise.resolve(null);
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (location.protocol !== 'https:' && !(location.protocol === 'http:' && local)) return Promise.resolve(null);
  return navigator.serviceWorker
    .register(`./sw.js?v=${__BUILD_ID__}`, { scope: './' })
    .then(async (registration) => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise<void>((resolve) => {
          const timer = window.setTimeout(resolve, 1500);
          navigator.serviceWorker.addEventListener(
            'controllerchange',
            () => {
              window.clearTimeout(timer);
              resolve();
            },
            { once: true },
          );
        });
      }
      return registration;
    })
    .catch((error) => {
      console.warn('그림 캐시(서비스워커)를 등록하지 못했습니다', error);
      return null;
    });
}
