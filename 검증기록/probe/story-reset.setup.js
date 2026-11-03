// 스토리 '한 번만' + 세이브 초기화 (2026-10-26):
// - 새 세이브는 스토리 완료 기록이 비어 있다.
// - 완료 기록이 있으면 once 스토리는 막힌다.
// - 초기화 표시가 있으면 sync 가 클라우드 옛 세이브를 복원하지 않는다.
(async () => {
  const checks = {};
  const { createStarterCareer } = await import('/src/app/career.ts');
  const { loadStories, pickStory, finishStoryProgress, isStoryDone } = await import('/src/app/story/storyData.ts');
  const { markSaveReset, clearSaveReset, SyncedCareerStore } = await import('/src/app/cloudSave.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const { stories } = await loadStories();

  const makeCareer = () => {
    const career = createStarterCareer('테스트', byKey.get('0001'));
    career.player = { ...career.player, day: 7, period: '낮' };
    return career;
  };

  const fresh = makeCareer();
  checks.freshStoryEmpty = !fresh.story?.done || Object.keys(fresh.story.done).length === 0;
  checks.onceAppearsFresh = pickStory(stories, fresh, 'dayStart')?.id === 'story-5';
  const done = finishStoryProgress(fresh, 'story-5');
  checks.onceBlockedAfterDone = pickStory(stories, done, 'dayStart')?.id !== 'story-5';

  // 세이브 초기화 = 새 커리어 (createCareer 가 story.done 을 비운다)
  const reset = makeCareer();
  checks.resetFreshEmpty = !reset.story?.done?.['story-5'];
  checks.onceAppearsAfterReset = pickStory(stories, reset, 'dayStart')?.id === 'story-5';

  // 클라우드 복원 차단: 초기화 표시가 있으면 local null + remote old → null, remote delete
  let local = null;
  const fakeLocal = {
    async load() { return local; },
    async save(career) { local = career; },
    async delete() { local = null; },
    async list() { return []; },
    async export() { throw new Error('none'); },
    async import() { throw new Error('none'); },
  };
  const remote = { career: done, revision: 1, updatedAt: new Date().toISOString(), deleted: false };
  const fakeRemote = {
    async load() { return remote.deleted ? null : { career: remote.career, revision: remote.revision, updatedAt: remote.updatedAt }; },
    async delete() { remote.deleted = true; },
    async list() { return []; },
    async save(career) { remote.career = career; remote.deleted = false; remote.updatedAt = new Date().toISOString(); return { career, revision: 2, updatedAt: remote.updatedAt }; },
  };
  const synced = new SyncedCareerStore(fakeLocal, fakeRemote, null, 0);
  markSaveReset([done.saveId]); // 2026-10-29: 지운 세이브 id 를 적는다
  const blocked = await synced.sync(0);
  checks.resetBlocksCloudRestore = blocked === null && remote.deleted === true && local === null;
  checks.resetKeyKeptUntilSave = localStorage.getItem('pbl.save-reset-pending') !== null;

  // 새 세이브 저장 → 초기화 표시 제거
  await synced.save(fresh, 0);
  checks.resetKeyClearedOnSave = localStorage.getItem('pbl.save-reset-pending') === null;

  // 표시가 없으면 정상 복원
  local = null;
  remote.deleted = false;
  remote.career = done;
  const restored = await synced.sync(0);
  checks.normalCloudRestore = Boolean(restored && local && isStoryDone(restored, 'story-5'));

  clearSaveReset();
  return { checks, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([key]) => key) };
})();
