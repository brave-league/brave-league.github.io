(async () => {
  const { FATIGUE_COST } = await import('/src/app/fatigue.ts');
  const { battleFatigueCost, BATTLE_UPGRADE_CATEGORIES } = await import('/src/app/battleUpgrades.ts');
  const { partTimeFatigueCost } = await import('/src/app/partTimeUpgrades.ts');
  const { explorationFatigueCost } = await import('/src/app/explorationUpgrades.ts');
  const { centerHealAmount } = await import('/src/app/center.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  const checks = {
    constants: FATIGUE_COST.battle === 10 && FATIGUE_COST.partTime === 10 && FATIGUE_COST.training === 5,
    battle: battleFatigueCost(career) === 10,
    partTime: partTimeFatigueCost(career) === 10,
    exploration: explorationFatigueCost(career) === 20,
    center: centerHealAmount(career) === 50,
    noStamina: !BATTLE_UPGRADE_CATEGORIES.some((c) => c.id === 'stamina') && BATTLE_UPGRADE_CATEGORIES.length === 1,
    noGroupUpgrades: !BATTLE_UPGRADE_CATEGORIES.some((c) => c.id === 'intermediate' || c.id === 'advanced'),
  };
  return { checks, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
