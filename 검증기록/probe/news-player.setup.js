(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 12000) => {
    for (let i = 0; i < ms / 20; i++) {
      const v = await fn();
      if (v) return v;
      await wait(20);
    }
    return null;
  };
  await until(() => window.__pbl);
  const { createStarterCareer } = await import('/src/app/career.ts');
  const { ensureWeeklyNews } = await import('/src/app/news.ts');
  const { loadLeagueSettings } = await import('/src/app/league.ts');
  const { NewsPopup } = await import('/src/ui/newsPopup.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('플레이어', byKey.get('0004'));
  career.player = { ...career.player, day: 8, season: 1 };
  const settings = await loadLeagueSettings('/assets/');
  const next = ensureWeeklyNews(career, settings, byKey);
  const league = next.news.items.find((item) => item.kind === 'league');
  const popup = new NewsPopup({ items: league ? [league] : [], kicker: '이번 주 뉴스', onClose: () => {} });
  popup.show();
  await wait(400);
  const root = popup.root;
  const figure = root.querySelector('.news-figure.is-portrait');
  const img = root.querySelector('.news-figure img');
  const figureBox = figure?.getBoundingClientRect();
  const imgStyle = img ? getComputedStyle(img) : null;
  const checks = {
    article: Boolean(league),
    title: league?.title?.includes('승리 노린다') === true,
    body: league?.lines?.some((line) => line.includes('승리를 노리고')) === true,
    playerPortrait: league?.image?.includes('ui/character/') === true,
    portraitShown: Boolean(img) && img.getAttribute('src')?.includes('ui/character/') === true,
    portraitSquare: Boolean(figureBox && figureBox.width > 250 && Math.abs(figureBox.width - figureBox.height) < 1.5),
    portraitCover: imgStyle?.objectFit === 'cover',
  };
  return { checks, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k), title: league?.title, lines: league?.lines, image: league?.image };
})();