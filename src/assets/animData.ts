export interface AnimMeta {
  name: string;
  /** 실제 시트 파일 이름 (CopyOf 인 경우 원본 애니메이션 이름) */
  sheet: string;
  frameWidth: number;
  frameHeight: number;
  /**
   * 화면에 그릴 때 SPRITE_SCALE 에 함께 곱하는 배율 (기본 1).
   * AnimData 에 `<SpriteScale>` 이 있으면 그 값을 쓴다. 지금 굽는 자료는 새 그림 크기를 그대로 쓰므로
   * 값이 없어 1 이고, 나중에 그림 크기와 화면 크기를 따로 맞추고 싶을 때를 위한 통로다.
   */
  scale: number;
  /** 프레임별 지속 시간 (틱 = 1/60초) */
  durations: number[];
  /** 프레임별 시작 틱 */
  frameStarts: number[];
  totalTicks: number;
  rushFrame?: number;
  hitFrame?: number;
  returnFrame?: number;
}

function childText(el: Element, tag: string): string | undefined {
  for (const child of el.children) {
    if (child.tagName === tag) return child.textContent?.trim();
  }
  return undefined;
}

function childInt(el: Element, tag: string): number | undefined {
  const text = childText(el, tag);
  return text === undefined ? undefined : parseInt(text, 10);
}

/** PMD SpriteCollab 의 AnimData.xml 을 파싱한다. */
export function parseAnimData(xmlText: string): Map<string, AnimMeta> {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  // 그림 전체에 한 번 곱하는 배율 (없으면 1). 지금 자료는 쓰지 않지만, 그림 크기와 화면 크기를
  // 따로 맞출 때를 위해 읽어 둔다.
  const spriteScale = Number(childText(doc.documentElement, 'SpriteScale') ?? 1) || 1;
  const elements = new Map<string, Element>();
  for (const el of doc.querySelectorAll('Anims > Anim')) {
    const name = childText(el, 'Name');
    if (name) elements.set(name, el);
  }

  const result = new Map<string, AnimMeta>();
  for (const name of elements.keys()) {
    // CopyOf 를 따라가 실제 데이터를 가진 애니메이션을 찾는다.
    let sheet = name;
    let el = elements.get(name)!;
    for (let depth = 0; depth < 8; depth++) {
      const copyOf = childText(el, 'CopyOf');
      if (!copyOf || !elements.has(copyOf)) break;
      sheet = copyOf;
      el = elements.get(copyOf)!;
    }

    const durationsEl = [...el.children].find((c) => c.tagName === 'Durations');
    const durations = durationsEl
      ? [...durationsEl.children].map((d) => parseInt(d.textContent ?? '1', 10))
      : [];
    if (durations.length === 0) continue;

    const frameStarts: number[] = [];
    let totalTicks = 0;
    for (const d of durations) {
      frameStarts.push(totalTicks);
      totalTicks += d;
    }

    result.set(name, {
      name,
      sheet,
      frameWidth: childInt(el, 'FrameWidth') ?? 0,
      frameHeight: childInt(el, 'FrameHeight') ?? 0,
      scale: spriteScale,
      durations,
      frameStarts,
      totalTicks,
      rushFrame: childInt(el, 'RushFrame'),
      hitFrame: childInt(el, 'HitFrame'),
      returnFrame: childInt(el, 'ReturnFrame'),
    });
  }
  return result;
}
