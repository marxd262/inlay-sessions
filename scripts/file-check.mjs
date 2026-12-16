// node scripts/file-check.mjs [file.html …]  (default: the built files in dist/)
// Opens each built file over file:// in headless Edge (DevTools protocol through Node's built-in WebSocket, no
// dependencies), waits for the app to render, and fails on uncaught errors or an empty page.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const PORT = 9333;
const files = process.argv.slice(2).length ? process.argv.slice(2) : ["dist/index.html", "dist/notes.html", "dist/vibrato.html", "dist/bends.html", "dist/metronome.html", "dist/timing.html"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = mkdtempSync(join(tmpdir(), "inlay-file-check-"));
const edge = spawn(EDGE, ["--headless", "--disable-gpu", "--mute-audio", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "about:blank"]);

async function target() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      // Edge is still starting
    }
    await sleep(200);
  }
  throw new Error("Edge did not open its debugging port");
}

let failed = false;
try {
  const ws = new WebSocket(await target());
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) pending.get(m.id)(m.result);
    if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
  });
  const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send("Runtime.enable");
  await send("Page.enable");
  for (const f of files) {
    errors.length = 0;
    await send("Page.navigate", { url: pathToFileURL(resolve(f)).href });
    await sleep(2500);
    const r = await send("Runtime.evaluate", { expression: "[location.hash, document.querySelector('#app')?.innerText.trim().slice(0, 160) ?? '']", returnByValue: true });
    const [hash, text] = r.result.value;
    const ok = text.length > 0 && errors.length === 0;
    failed ||= !ok;
    console.log(`${ok ? "ok  " : "FAIL"} ${f} ${hash} | ${text.replace(/\s+/g, " ")}`);
    for (const e of errors) console.log(`     error: ${e}`);
  }
  ws.close();
} catch (e) {
  console.error(e);
  failed = true;
} finally {
  edge.kill();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
