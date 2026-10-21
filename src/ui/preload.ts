// 그림 미리 받기 (2026-10-21, 웹에서 처음 목장에 들어갈 때 지도·스카이 UI 가 늦게 뜨며 어색했다 — 사용자 지시).
// - preloadImages: 받아서 풀어(decode) 두고, Image 를 붙잡아 브라우저가 메모리에서 바로 꺼내 쓰게 한다.
// - preloadWithin: 다 받을 때까지 기다리되 ms 를 넘기면 그냥 넘어간다 (느린 망에서 로딩 막이 오래 서 있지 않게).

const kept = new Map<string, Promise<void>>();

export function preloadImages(urls: string[]): Promise<void> {
  return Promise.all(
    urls.map((url) => {
      let task = kept.get(url);
      if (!task) {
        const img = new Image();
        img.decoding = 'async';
        img.src = url;
        // decode 가 실패해도(없는 그림·지원 안 함) 다른 그림은 계속 받는다
        task = img.decode().catch(() => undefined);
        kept.set(url, task);
        // Image 를 붙잡아 둔다 (가비지로 사라지면 메모리 캐시도 비워질 수 있다)
        keptImages.push(img);
      }
      return task;
    }),
  ).then(() => undefined);
}

const keptImages: HTMLImageElement[] = [];

export function preloadWithin(urls: string[], ms: number): Promise<void> {
  return Promise.race([preloadImages(urls), new Promise<void>((resolve) => window.setTimeout(resolve, ms))]);
}
