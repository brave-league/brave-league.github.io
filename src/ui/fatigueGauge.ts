// 피로도 게이지 (2026-10-29 사용자): 피로도를 쓰는 메뉴(배틀·친선·리그·타이틀·아르바이트·훈련·탐험)에서
// 포켓몬을 고를 때 카드 밑에 보인다. 색 단계는 포켓몬센터 회복 목록·튼튼밀크와 같다 (0~19 초록 · 20~49 노랑 · 50~79 주황 · 80~ 빨강).
import { FATIGUE_MAX } from '../app/fatigue';
import type { OwnedPokemon } from '../shared/types';
import { el } from './dom';
import './fatigueGauge.css';

export function fatigueGauge(mon: Pick<OwnedPokemon, 'fatigue'>): HTMLElement {
  const fatigue = Math.max(0, Math.min(FATIGUE_MAX, Math.floor(mon.fatigue) || 0));
  const row = el('span', 'fatigue-row');
  row.title = `피로도 ${fatigue} / ${FATIGUE_MAX}`;
  const bar = el('span', 'fatigue-bar');
  bar.setAttribute('role', 'meter');
  bar.setAttribute('aria-label', '피로도');
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', String(FATIGUE_MAX));
  bar.setAttribute('aria-valuenow', String(fatigue));
  const level = fatigue >= 80 ? 'is-danger' : fatigue >= 50 ? 'is-warn' : fatigue >= 20 ? 'is-mid' : 'is-ok';
  const fill = el('span', `fatigue-fill ${level}`);
  fill.style.width = `${(fatigue / FATIGUE_MAX) * 100}%`;
  bar.append(fill);
  row.append(el('span', 'fatigue-label', '피로'), bar, el('span', 'fatigue-num', String(fatigue)));
  return row;
}
