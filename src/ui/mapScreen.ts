// 로그인/게스트로 들어온 뒤 보여 주는 빈 지도 화면.
// 지금은 배경 그림만 깔고 UI는 없다. 다음 단계에서 메인 메뉴/커리어 화면을 이 위에 얹는다.

import { ASSET_BASE } from '../assets/roster';
import './mapScreen.css';

export class MapScreen {
  private readonly root: HTMLElement;

  constructor() {
    this.root = document.createElement('div');
    this.root.id = 'map-screen';
    this.root.className = 'map-screen';
    this.root.setAttribute('aria-hidden', 'true');
    this.root.hidden = true;
    document.body.append(this.root);
  }

  show(): void {
    // 로그인 화면 단계에서 7.6MB 배경을 미리 받지 않도록, 보여 줄 때 처음 주소를 붙인다.
    this.root.style.backgroundImage = `url("${ASSET_BASE}ui/map-screen.png")`;
    this.root.hidden = false;
    this.root.setAttribute('aria-hidden', 'false');
    document.body.classList.add('map-open');
  }

  hide(): void {
    this.root.hidden = true;
    this.root.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('map-open');
  }
}
