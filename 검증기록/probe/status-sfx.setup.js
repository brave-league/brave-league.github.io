// 변화기 효과음 통일 (2026-10-25): SFX 카테고리 '변화기' 신설, 기본 무음, 상태 기술은 한 사운드로.
(async () => {
  const checks = {};
  const { sound, SOUND_CATEGORIES } = await import('/src/app/sound.ts');
  const category = SOUND_CATEGORIES.find((entry) => entry.ko === '변화기');
  checks.categoryExists = Boolean(category) && category.kind === 'sfx';
  checks.notInMoveTab = !SOUND_CATEGORIES.some((entry) => entry.kind === 'move' && entry.ko === '변화기');
  const manifest = await fetch('/assets/audio/manifest.json').then((response) => response.json()).catch(() => null);
  const files = manifest?.categories?.['sfx:status']?.files ?? [];
  checks.defaultSilent = files.length === 0;

  let played = '';
  const original = sound.playSfx.bind(sound);
  sound.playSfx = async (id) => {
    played = id;
  };
  await sound.playMoveSfx('fire', 'Status');
  checks.statusUsesStatusSfx = played === 'status';
  played = '';
  await sound.playMoveSfx('fire', 'Special');
  checks.typeMoveNotStatus = played !== 'status';
  sound.playSfx = original;

  return {
    checks,
    failed: Object.entries(checks).filter(([, ok]) => !ok).map(([key]) => key),
    files,
  };
})();
