// Progress screenshots of the Expo web build (S0). Needs the stack from up.ps1, seed.ps1 data and
// TB_DEMO_PASSWORD in the environment (never printed). Usage:
//   node scripts/demo/shots.mjs <outDir> <role-email> <name>=<path> ...
// Pass "-" as <role-email> to capture signed-out screens (no sign-in).
// A path may contain {class}: the first class link found on the role's home screen.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { parseShotSpec } from "./shot-spec.mjs";

const [outDir, email, ...shots] = process.argv.slice(2);
const password = process.env.TB_DEMO_PASSWORD;
const signedOut = email === "-";
if (!outDir || !email || (!password && !signedOut)) throw new Error("usage: shots.mjs <outDir> <email> name=path ... (TB_DEMO_PASSWORD set)");
const base = process.env.TB_EXPO_URL ?? "http://localhost:8081";
const edge = process.env.EDGE ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const port = 9300 + Math.floor(Math.random() * 500);
mkdirSync(outDir, { recursive: true });

const browser = spawn(edge, ["--headless=new", `--remote-debugging-port=${port}`, "--no-first-run",
  `--user-data-dir=${join(tmpdir(), "tb-shots-" + port)}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let ws, seq = 0;
const pending = new Map();
async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = targets.find((t) => t.type === "page");
      if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); break; }
    } catch { /* not up yet */ }
    await sleep(200);
  }
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  });
}
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++seq;
  pending.set(id, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) =>
  (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result.value;
async function go(path) {
  await send("Page.navigate", { url: base + path });
  await sleep(4500); // Expo web bundles and the API answers
}
async function shot(name) {
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(outDir, `${name}.png`), Buffer.from(data, "base64"));
  console.log(`saved ${name}.png`);
}

try {
  await connect();
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  if (!signedOut) {
  await go("/sign-in");
  // React Native Web inputs: set through the native setter so React sees the change.
  let ok = false;
  for (let i = 0; i < 10 && !ok; i++) {
    if (i) await sleep(1500);
    ok = await evaluate(`(() => {
    const inputs = [...document.querySelectorAll('input')];
    const set = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true })); };
    const mail = inputs.find((i) => i.type === 'email' || /mail/i.test(i.getAttribute('aria-label') || '')) ?? inputs[0];
    const pass = inputs.find((i) => i.type === 'password');
    if (!mail || !pass) return false;
    set(mail, ${JSON.stringify(email)}); set(pass, ${JSON.stringify(password)});
    const button = [...document.querySelectorAll('[role=button],button')]
      .find((b) => b.textContent.trim() === 'Đăng nhập' || b.getAttribute('aria-label') === 'Đăng nhập');
    button?.click();
    return Boolean(button);
  })()`);
  }
  if (!ok) {
    const seen = await evaluate(`JSON.stringify({ inputs: [...document.querySelectorAll('input')].map((i) => i.type),
      buttons: [...document.querySelectorAll('[role=button],button')].map((b) => b.textContent.trim()).slice(0, 12) })`);
    throw new Error(`sign-in form not found: ${seen}`);
  }
  await sleep(5000);
  }
  let classPath = null;
  for (const spec of shots) {
    const [name, rawPath] = parseShotSpec(spec);
    let path = rawPath;
    if (path.includes("{class}")) {
      if (!classPath) {
        classPath = await evaluate(`(() => { const a = [...document.querySelectorAll('a[href]')]
          .map((x) => x.getAttribute('href')).find((h) => /\\/classes\\/[0-9a-f-]{36}/.test(h));
          return a ? a.match(/\\/(parent|tutor)\\/classes\\/[0-9a-f-]{36}/)[0] : null; })()`);
        if (!classPath) { console.log(`skip ${name}: no class link on screen`); continue; }
      }
      path = path.replace(/^.*\{class\}/, classPath);
    }
    await go(path);
    await shot(name);
  }
} finally {
  ws?.close();
  browser.kill();
}
