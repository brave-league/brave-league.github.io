// Chrome DevTools Protocol 로 열려 있는 페이지에서 JS 를 실행한다.
// Node 24 의 내장 WebSocket·fetch 만 써서 추가 설치 없이 돌아간다.
//
// 준비: Chrome 을 원격 디버깅 포트로 띄운다 (한 번만).
//   chrome --user-data-dir=<별도 프로필> --remote-debugging-port=9222 --headless=new http://127.0.0.1:5173/
//
// 사용법:
//   node scripts/cdp.mjs --url http://127.0.0.1:5173/ --waitFor "!!window.__pbl"
//   node scripts/cdp.mjs --file <실행할 js 파일> [--timeout 600000]
//   node scripts/cdp.mjs --with <앞에 붙일 js 파일(하네스)> --file <실행할 js 파일>
//   node scripts/cdp.mjs --expr "window.__pbl.roster.length"
//   node scripts/cdp.mjs --screenshot shot.png [--file <실행할 js 파일>] [--wait <ms>]
// 옵션: --port 9222  --target <주소에 포함될 문자열>  --wait <ms>  --waitFor "<조건식>"
// 실행한 식의 결과를 JSON 으로 표준출력에 찍는다. 예외가 나면 exceptionDetails 를 찍고 종료코드 1.
import fs from 'node:fs';

const args = process.argv.slice(2);
/** --이름 값 꼴의 인자를 읽는다. 없으면 null */
function option(name) {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : null;
}
const port = option('port') ?? '9222';
const target = option('target');
const url = option('url');
const file = option('file');
const withFile = option('with');
const expr = option('expr');
const waitMs = Number(option('wait') ?? 2000);
const waitFor = option('waitFor');
const screenshot = option('screenshot');
const timeout = Number(option('timeout') ?? 600000);

const api = (path, init) => fetch(`http://127.0.0.1:${port}${path}`, init).then((r) => r.json());

/** 열려 있는 페이지 중 하나를 고른다. 없으면 새 탭을 연다. */
async function pickPage() {
  for (let tries = 0; tries < 20; tries++) {
    const pages = await api('/json/list');
    const page = pages.find(
      (t) => t.type === 'page' && (!target || t.url.includes(target)) && !t.url.startsWith('devtools://'),
    );
    if (page) return page;
    const blank = pages.find((t) => t.type === 'page');
    if (blank) return blank;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('페이지를 찾지 못했습니다. Chrome 을 --remote-debugging-port 로 띄웠는지 확인하세요.');
}

/** 아주 작은 CDP 클라이언트: 보낸 순서대로 답을 받는다. */
class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.waiting = new Map();
  }
  async open() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      const waiting = this.waiting.get(msg.id);
      if (!waiting) return;
      this.waiting.delete(msg.id);
      if (msg.error) waiting.reject(new Error(`${msg.error.message} (${JSON.stringify(msg.error.data ?? '')})`));
      else waiting.resolve(msg.result);
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() {
    this.ws.close();
  }
}

const page = await pickPage();
const cdp = new Cdp(page.webSocketDebuggerUrl);
await cdp.open();
await cdp.send('Runtime.enable');
if (url) {
  await cdp.send('Page.enable');
  await cdp.send('Page.navigate', { url });
}
if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));

/** 페이지의 식 하나를 실행하고 값을 돌려준다 (Promise 면 기다린다). */
async function evaluate(code) {
  const result = await cdp.send('Runtime.evaluate', {
    expression: code,
    awaitPromise: true,
    returnByValue: true,
    timeout,
  });
  if (result.exceptionDetails) {
    const detail = result.exceptionDetails;
    const text = detail.exception?.description ?? detail.text;
    throw new Error(`페이지에서 오류: ${text}`);
  }
  return result.result.value;
}
/** 조건식이 참이 될 때까지 기다린다 (게임이 다 뜰 때까지 등) */
async function until(condition) {
  for (let tries = 0; tries < 60; tries++) {
    if (await evaluate(`!!(${condition})`)) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

let value;
if (expr) value = await evaluate(expr);
else if (file) {
  // --with 로 넘긴 파일(하네스)을 앞에 붙여 한 덩어리로 실행한다. 실행할 코드는 값을 return 해야 한다.
  const body = fs.readFileSync(file, 'utf8');
  const prelude = withFile ? `${fs.readFileSync(withFile, 'utf8')}\n;\n` : '';
  value = withFile ? await evaluate(`(async () => {\n${prelude}${body}\n})()`) : await evaluate(body);
} else value = page.url;

if (waitFor && !(await until(waitFor))) throw new Error(`--waitFor 조건이 참이 되지 않았습니다: ${waitFor}`);
if (screenshot) {
  await cdp.send('Page.enable');
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(screenshot, Buffer.from(shot.data, 'base64'));
  console.log(`스크린샷 저장: ${screenshot}`);
}
if (value !== undefined) console.log(typeof value === 'string' ? value : JSON.stringify(value));
cdp.close();
