// 새 배포로 옛 빌드의 지연 로딩 파일(assets/*-<해시>.js·css)이 사라져 import 가 실패했는지 (2026-10-30).
// 이런 오류로 스토리·엔딩·시상식이 '끝난 것'으로 적히면 다시 볼 길이 없어서, 부르는 쪽이 이 오류만 따로 다룬다
// (끝내지 않고 남겨 두었다가 새로고침 뒤 이어서).
const PATTERNS = [
  /dynamically imported module/i,
  /Importing a module script failed/i,
  /error loading dynamically imported module/i,
  /Unable to preload CSS/i,
  /ChunkLoadError/i,
  /Loading chunk .* failed/i,
];

export function isChunkLoadError(error: unknown): boolean {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error ?? '');
  return PATTERNS.some((pattern) => pattern.test(text));
}

export const STALE_BUILD_TEXT = '새 버전이 올라와 화면을 불러오지 못했습니다.\n새로고침하면 이어서 진행됩니다.';
