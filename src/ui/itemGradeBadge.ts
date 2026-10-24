// 아이템 등급 배지 (2026-10-24): 일반=흰색, 레어=파랑, 유니크=노랑.
import { ITEM_GRADES, type ItemGrade } from '../app/itemPrices';
import { el } from './dom';
import './itemGradeBadge.css';

export function itemGradeBadge(grade: ItemGrade): HTMLElement {
  const label = ITEM_GRADES.find((entry) => entry.id === grade)?.ko ?? '일반';
  return el('span', `item-grade-badge is-${grade}`, label);
}
