(async () => {
  const { createStarterCareer } = await import('/src/app/career.ts');
  const { battleGroupUnlocked, BATTLE_UPGRADE_CATEGORIES } = await import('/src/app/battleUpgrades.ts');
  const { RANK_TABLE } = await import('/src/app/ranks.ts');
  const { SOUND_CATEGORIES } = await import('/src/app/sound.ts');
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
  const career = createStarterCareer('플레이어', byKey.get('0004'));
  const at = (rank) => { const c = { ...career, player: { ...career.player, rank } }; return c; };
  const checks = {
    capacity: RANK_TABLE['주니어'].ranchCapacity === 6 && RANK_TABLE['슈퍼'].ranchCapacity === 9 && RANK_TABLE['하이퍼'].ranchCapacity === 12 && RANK_TABLE['마스터'].ranchCapacity === 15 && RANK_TABLE['브레이브'].ranchCapacity === 18 && RANK_TABLE['챔피언'].ranchCapacity === 18,
    levelCaps: [20, 30, 40, 50, 65, 100].every((cap, i) => RANK_TABLE[['주니어', '슈퍼', '하이퍼', '마스터', '브레이브', '챔피언'][i]].levelCap === cap),
    superUnlock: battleGroupUnlocked(at('슈퍼'), 'intermediate') && !battleGroupUnlocked(at('슈퍼'), 'advanced'),
    hyperUnlock: battleGroupUnlocked(at('하이퍼'), 'intermediate') && battleGroupUnlocked(at('하이퍼'), 'advanced'),
    masterUnlock: battleGroupUnlocked(at('마스터'), 'advanced'),
    noGroupUpgrades: !BATTLE_UPGRADE_CATEGORIES.some((c) => c.id === 'intermediate' || c.id === 'advanced'),
    sounds: SOUND_CATEGORIES.some((c) => c.id === 'award' && c.kind === 'bgm') && SOUND_CATEGORIES.some((c) => c.id === 'promotion' && c.kind === 'sfx'),
  };
  return { checks, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();