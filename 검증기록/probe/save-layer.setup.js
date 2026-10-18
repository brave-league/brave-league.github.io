// IndexedDB 세이브 계층 확인: 새 게임 → 저장 → 불러오기 → 내보내기 → 다른 슬롯 가져오기 → 삭제.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/save-layer.png 1280 720 검증기록/probe/save-layer.setup.js 300
(async () => {
  const { LocalCareerStore } = await import('/src/app/save.ts');
  const { createCareer } = await import('/src/app/career.ts');
  const store = new LocalCareerStore();
  const checks = {};
  const record = (name, pass, detail) => {
    checks[name] = { pass: Boolean(pass), detail };
  };

  const career = createCareer({ playerName: '세이브 테스트' });
  await store.save(career, 0);
  const loaded = await store.load(0);
  record('save-load', loaded?.player.name === '세이브 테스트' && loaded.saveId === career.saveId, {
    name: loaded?.player.name,
    saveId: loaded?.saveId,
  });

  const file = await store.export(0);
  record('export', file.kind === 'pbl-save' && file.career.saveId === career.saveId, {
    kind: file.kind,
    formatVersion: file.formatVersion,
  });

  const imported = await store.import(file, 1);
  record('import-other-slot', imported.saveId === career.saveId, { saveId: imported.saveId });

  const list = await store.list();
  record('list-two-slots', list.length >= 2, { slots: list.map((row) => row.slot) });

  let invalidRejected = false;
  try {
    await store.import({ kind: 'not-a-save' });
  } catch {
    invalidRejected = true;
  }
  record('reject-invalid', invalidRejected, {});

  let futureVersionRejected = false;
  try {
    await store.import({ ...file, career: { ...file.career, version: 2 } }, 2);
  } catch {
    futureVersionRejected = true;
  }
  record('reject-future-version', futureVersionRejected, {});

  await store.delete(0);
  await store.delete(1);
  const after = await store.load(0);
  record('delete', after === null, { after });

  return JSON.stringify({ checks }, null, 2);
})();
