// Screenshots of the admin web (S0, U3). Needs the stack from up.ps1, seed.ps1 data, the admin web
// (`TB_WEB_ORIGIN=http://localhost:3001 npx next dev -p 3001`) and TB_DEMO_PASSWORD + TB_DEMO_MFA_BASE32 in the
// environment (never printed). Usage:
//   node scripts/demo/admin-shots.mjs <outDir> <admin-email> <name>=<path> ...
import { spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseShotSpec } from "./shot-spec.mjs";

const [outDir, email, ...shots] = process.argv.slice(2);
const password = process.env.TB_DEMO_PASSWORD;
const mfa = process.env.TB_DEMO_MFA_BASE32;
if (!outDir || !email || !password || !mfa) throw new Error("usage: admin-shots.mjs <outDir> <email> name=path ... (TB_DEMO_PASSWORD, TB_DEMO_MFA_BASE32 set)");
const base = process.env.TB_WEB_URL ?? "http://localhost:3001";
const edge = process.env.EDGE ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const port = 9800 + Math.floor(Math.random() * 150);
mkdirSync(outDir, { recursive: true });

/** RFC 6238 TOTP, SHA1, 30 s, 6 digits (the same as smoke.ps1 Get-Totp). */
function totp(secret, at = Date.now()) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of secret.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)));
  const h = createHmac("sha1", key).update(counter).digest();
  const o = h[h.length - 1] & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

const browser = spawn(edge, ["--headless=new", `--remote-debugging-port=${port}`, "--no-first-run",
  `--user-data-dir=${join(tmpdir(), "tb-admin-shots-" + port)}`, "about:blank"], { stdio: "ignore" });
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
  await sleep(5000); // Next dev compiles the route on first visit
}
async function fillAndSubmit(fields, buttonText) {
  for (let i = 0; i < 15; i++) {
    let ready = true;
    for (const [selector, value] of fields) {
      // Real key input (CDP), so React and react-hook-form see the same value the server action gets.
      const found = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return false; el.focus(); el.select?.(); return true; })()`);
      if (!found) { ready = false; break; }
      await send("Input.insertText", { text: value });
    }
    if (ready) {
      const clicked = await evaluate(`(() => {
        const button = [...document.querySelectorAll('button[type=submit]')].find((b) => b.textContent.trim() === ${JSON.stringify(buttonText)});
        if (!button || button.disabled) return false;
        button.click();
        return true;
      })()`);
      if (clicked) return;
    }
    await sleep(1000);
  }
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(outDir, "_failed-sign-in.png"), Buffer.from(data, "base64"));
  const text = await evaluate("document.body.innerText.slice(0, 400)");
  throw new Error(`form with "${buttonText}" not found; page: ${text.replace(/\s+/g, " ")}`);
}

try {
  await connect();
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await go("/admin/sign-in");
  await fillAndSubmit([["input[type=email]", email], ["input[autocomplete=current-password], input[type=password]", password]], "Tiếp tục");
  await sleep(4000);
  await fillAndSubmit([["input[autocomplete=one-time-code]", totp(mfa)]], "Xác nhận");
  await sleep(5000);
  for (const spec of shots) {
    const [name, path] = parseShotSpec(spec);
    await go(path);
    // TB_SHOT_FULL=1 captures the whole page height, for forms below the fold.
    const full = process.env.TB_SHOT_FULL === "1";
    const height = full ? await evaluate("Math.ceil(document.documentElement.scrollHeight)") : 900;
    const { data } = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: full,
      ...(full ? { clip: { x: 0, y: 0, width: 1440, height, scale: 1 } } : {}),
    });
    writeFileSync(join(outDir, `${name}.png`), Buffer.from(data, "base64"));
    console.log(`saved ${name}.png`);
  }
} finally {
  ws?.close();
  browser.kill();
}
