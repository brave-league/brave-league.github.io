// 홍보 사이트 움직임 (2026-10-28).
// 1) 걸어가는 포켓몬 행렬: 게임과 같은 PMD 걸음 그림(assets/sprite/<번호>/Walk-Anim.png, 오른쪽을 보는 줄)을 AnimData.xml 의
//    칸 크기·프레임 길이대로 넘기며 왼쪽에서 오른쪽으로 걷게 한다. 그림 하나에 rAF 하나가 아니라 전체를 한 루프로 돌린다.
// 2) 스크롤하면 섹션이 떠오르고, 숫자는 0 부터 올라간다.
(() => {
  const ASSETS = '../assets/';
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  /** AnimData.xml 의 Walk: 칸 크기와 프레임 길이(1/60초 단위) */
  async function walkMeta(key) {
    const response = await fetch(`${ASSETS}sprite/${key}/AnimData.xml`);
    if (!response.ok) throw new Error(key);
    const xml = new DOMParser().parseFromString(await response.text(), 'text/xml');
    const anim = [...xml.querySelectorAll('Anim')].find((node) => node.querySelector('Name')?.textContent === 'Walk');
    if (!anim) throw new Error(key);
    const width = Number(anim.querySelector('FrameWidth')?.textContent);
    const height = Number(anim.querySelector('FrameHeight')?.textContent);
    const durations = [...anim.querySelectorAll('Duration')].map((node) => Number(node.textContent) || 8);
    const image = new Image();
    image.src = `${ASSETS}sprite/${key}/Walk-Anim.png`;
    await image.decode();
    const rows = Math.round(image.naturalHeight / height);
    return { width, height, durations, url: image.src, row: rows >= 8 ? 2 : 0 };
  }

  const walkers = [];

  async function fillParade(parade) {
    const keys = (parade.dataset.parade ?? '').split(',').filter(Boolean);
    const band = parade.clientHeight || 96;
    const metas = await Promise.all(keys.map((key) => walkMeta(key).catch(() => null)));
    metas.forEach((meta, index) => {
      if (!meta) return;
      // 높이를 띠에 맞춘다 (갸라도스처럼 큰 그림도 넘치지 않게), 도트가 뭉개지지 않게 정수에 가깝게
      const scale = Math.min(2.4, (band - 8) / meta.height);
      const node = document.createElement('div');
      node.className = 'walker';
      node.style.width = `${meta.width * scale}px`;
      node.style.height = `${meta.height * scale}px`;
      const sheet = document.createElement('div');
      sheet.className = 'walker-sheet';
      sheet.style.width = `${meta.width}px`;
      sheet.style.height = `${meta.height}px`;
      sheet.style.backgroundImage = `url("${meta.url}")`;
      sheet.style.transform = `scale(${scale})`;
      node.append(sheet);
      parade.append(node);
      walkers.push({
        parade,
        node,
        sheet,
        meta,
        width: meta.width * scale,
        speed: 46 + (index % 4) * 6,
        // 처음엔 띠 전체에 흩어져 있다가 오른쪽으로 빠지면 왼쪽 밖에서 다시 들어온다
        x: (index / keys.length) * (parade.clientWidth + 200) - 100,
        total: meta.durations.reduce((sum, d) => sum + d, 0),
      });
    });
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    for (const walker of walkers) {
      const span = walker.parade.clientWidth;
      walker.x += walker.speed * dt;
      if (walker.x > span + 40) walker.x = -walker.width - 40 - Math.random() * 120;
      walker.node.style.transform = `translateX(${walker.x.toFixed(1)}px)`;
      // 걸음 프레임: 1/60초 단위 길이를 그대로 따른다
      let tick = Math.floor((now / 1000) * 60) % walker.total;
      let frame = 0;
      while (tick >= walker.meta.durations[frame]) {
        tick -= walker.meta.durations[frame];
        frame += 1;
      }
      walker.sheet.style.backgroundPosition = `${-frame * walker.meta.width}px ${-walker.meta.row * walker.meta.height}px`;
    }
    requestAnimationFrame(loop);
  }

  if (!reduceMotion) {
    Promise.all([...document.querySelectorAll('.parade')].map(fillParade)).then(() => requestAnimationFrame(loop));
  }

  // 스크롤하면 떠오르기
  const targets = document.querySelectorAll('.feature, .duo, .league, .gallery, .more, .cta, .stats');
  if ('IntersectionObserver' in window && !reduceMotion) {
    const seen = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-in');
          seen.unobserve(entry.target);
          for (const number of entry.target.querySelectorAll('[data-count]')) countUp(number);
        }
      },
      { threshold: 0.15 },
    );
    targets.forEach((node) => {
      node.classList.add('reveal');
      seen.observe(node);
    });
  }

  /** 숫자를 0 부터 올린다 */
  function countUp(node) {
    const target = Number(node.dataset.count);
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / 1200);
      const eased = 1 - (1 - t) ** 3;
      node.textContent = Math.round(target * eased).toLocaleString('ko-KR');
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
})();
