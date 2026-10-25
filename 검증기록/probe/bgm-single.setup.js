// 배경음 단일 재생 (2026-10-25): 새 요청이 오면 이전 곡은 반드시 멈추고, 파일이 없어도 침묵.
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const created = [];
  const OriginalAudio = window.Audio;
  window.Audio = function (src) {
    const audio = new OriginalAudio(src);
    created.push(audio);
    return audio;
  };
  window.Audio.prototype = OriginalAudio.prototype;

  const { SOUND_CATEGORIES, sound } = await import('/src/app/sound.ts');
  const manifest = await fetch(`/assets/audio/manifest.json?t=${Date.now()}`, { cache: 'no-store' })
    .then((response) => response.json())
    .catch(() => ({ categories: {} }));
  const withFiles = SOUND_CATEGORIES.filter(
    (entry) => entry.kind === 'bgm' && (manifest.categories?.[`bgm:${entry.id}`]?.files ?? []).length > 0,
  ).map((entry) => entry.id);
  const withoutFiles = SOUND_CATEGORIES.filter(
    (entry) => entry.kind === 'bgm' && (manifest.categories?.[`bgm:${entry.id}`]?.files ?? []).length === 0,
  ).map((entry) => entry.id);

  const first = withFiles[0] ?? 'login';
  const second = withFiles.find((id) => id !== first) ?? 'home';
  sound.stopBgm();
  created.length = 0;
  await sound.playBgm(first);
  await wait(350);
  await sound.playBgm(second);
  await wait(350);
  checks.onlyOnePlaying = created.filter((audio) => !audio.paused).length <= 1;
  checks.previousPaused = created[0]?.paused === true;
  checks.newRequested = created.some((audio) => audio.src.includes(encodeURIComponent(second)));

  const silent = withoutFiles[0];
  if (silent) {
    const before = created.length;
    await sound.playBgm(silent);
    await wait(300);
    checks.silentWhenNoFile = created.filter((audio) => !audio.paused).length === 0;
    checks.noExtraAudioForSilent = created.length === before;
  } else {
    checks.silentWhenNoFile = true;
    checks.noExtraAudioForSilent = true;
  }

  sound.stopBgm();
  window.Audio = OriginalAudio;
  return {
    checks,
    failed: Object.entries(checks).filter(([, ok]) => !ok).map(([key]) => key),
    first,
    second,
    silent: silent ?? null,
  };
})();

