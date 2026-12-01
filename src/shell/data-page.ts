// Where the data lives, how much space it takes, how safe it is in this browser, and backups of everything.
import { num } from "../shared/fmt";
import { t } from "./i18n";
import { pageHead } from "./practice-page";
import { toolName } from "./practice-view";
import { daysLeft, storageBreakdown, storageUsage } from "./storage-stats";
import { type Probe, runProbe } from "./storage-probe";
import type { ShellPage } from "./types";
import { exportJson, parseImport, STORAGE_LIMIT } from "./whole";

const DAY_MS = 86_400_000;
const UNLIMITED_DAYS = 100 * 365;
const kb = (chars: number) => `${num(chars / 1000, chars < 100_000 ? 1 : 0)} KB`;
const bytes = (n: number) => (n < 1e6 ? `${num(n / 1e3, 1)} KB` : n < 1e9 ? `${num(n / 1e6, 1)} MB` : `${num(n / 1e9, 1)} GB`);

export const dataPage: ShellPage = (root, ctx) => {
  const tr = t();
  const td = tr.data;
  const w = ctx.whole;
  const idb = ctx.storage === "indexeddb";
  const ls = typeof localStorage !== "undefined" ? localStorage : undefined;
  const storage = typeof navigator !== "undefined" ? navigator.storage : undefined;
  const dateTime = (ts: number) =>
    new Date(ts).toLocaleString(tr.locale, { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const spanText = (days: number) =>
    days >= UNLIMITED_DAYS ? td.unlimited
    : td.left(days < 60 ? td.span.days(Math.round(days)) : days < 730 ? td.span.months(Math.round(days / 30)) : td.span.years(Math.round(days / 365)));
  const lastExportText = () => {
    const le = ctx.whole.shared.lastExport;
    if (le === null) return td.never;
    const days = Math.floor((Date.now() - le) / DAY_MS);
    return `${dateTime(le)} · ${days <= 0 ? td.today : days === 1 ? td.yesterday : td.daysAgo(days)}`;
  };

  const b = storageBreakdown(w, ctx.tools);
  const parts = [...Object.entries(b.byTool).map(([id, n]) => `${toolName(ctx.tools, id)} ${kb(n)}`), `${td.practice} ${kb(b.practice)}`, `${td.rest} ${kb(b.rest)}`].join(" · ");
  const lsUsage = storageUsage(w, ctx.tools, ls);
  const lsLeft = daysLeft(w, ctx.tools, Date.now(), STORAGE_LIMIT);

  root.innerHTML = `${pageHead(td.title)}
    <section class="data-block">
      <h2>${td.storage}</h2>
      <div class="usage-row"><span class="usage-fig" data-usage>${idb ? "–" : `${num(lsUsage * 100, lsUsage < 0.1 ? 1 : 0)} %`}</span>
        <span class="usage-bar"><span data-usage-bar style="width:${idb ? 0 : Math.min(100, lsUsage * 100).toFixed(1)}%"></span></span>
        <span class="usage-of" data-usage-of>${idb ? td.checking : td.used(kb(lsUsage * STORAGE_LIMIT), "~5 MB")}</span></div>
      <p class="data-note" data-breakdown>${idb ? td.raw(kb(b.total), parts) : parts}</p>
      <p class="data-note" data-left>${idb ? td.checking : lsLeft === null ? td.leftUnknown : spanText(lsLeft)}</p>
    </section>
    ${idb ? `<section class="data-block" data-db>
      <h2>${td.dbTitle}</h2>
      <table><thead><tr>${td.dbCols.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody data-db-rows></tbody></table>
      <p class="data-note" data-db-meta>${td.checking}</p>
    </section>` : ""}
    <section class="data-block">
      <h2>${td.safety}</h2>
      <dl class="facts">
        <dt>${td.location}</dt><dd>${idb ? td.locationIdb : td.locationLs}</dd>
        <dt>${td.persisted}</dt><dd data-persisted>${td.checking}</dd>
        ${idb ? "" : `<dt>${td.quota}</dt><dd data-quota>${td.checking}</dd>`}
        <dt>${td.restartLs}</dt><dd data-probe-ls>${td.checking}</dd>
        <dt>${td.restartIdb}</dt><dd data-probe-idb>${td.checking}</dd>
      </dl>
      <p class="data-note">${td.probeHint}</p>
    </section>
    <section class="data-block">
      <h2>${td.backup}</h2>
      <dl class="facts"><dt>${td.lastExport}</dt><dd data-last-export>${lastExportText()}</dd></dl>
      <p class="data-note" data-backup-contains>${td.backupContains(num(w.shared.practice.log.length, 0))}</p>
      <div class="data-actions">
        <button type="button" class="primary" data-export>${td.export}</button>
        <label class="button">${td.import}<input type="file" accept="application/json,.json" hidden data-import></label>
        <p class="msg" role="status"></p>
      </div>
    </section>`;
  const $ = <T extends Element>(sel: string) => root.querySelector<T>(sel);
  const msg = $<HTMLElement>(".msg")!;
  const alive = () => !!$("[data-probe-ls]"); // false once the user left the page

  // database tables and space used: only known asynchronously
  if (idb) {
    void ctx.stats().then((s) => {
      if (!alive() || !s) return;
      $("[data-db-rows]")!.innerHTML = Object.entries(s.stores)
        .map(([store, n]) => `<tr data-store="${store}"><td class="mono">${store}</td><td>${num(n, 0)}</td></tr>`)
        .join("");
      $("[data-db-meta]")!.textContent = td.schema(s.version);
    });
    void storage?.estimate?.().then((est) => {
      if (!alive() || !est?.quota) return;
      const used = est.usage ?? 0;
      const share = used / est.quota;
      $("[data-usage]")!.textContent = `${num(share * 100, share < 0.1 ? 2 : 0)} %`;
      $<HTMLElement>("[data-usage-bar]")!.style.width = `${Math.min(100, share * 100).toFixed(2)}%`;
      $("[data-usage-of]")!.textContent = td.quotaUsed(bytes(used), bytes(est.quota));
      const left = daysLeft(ctx.whole, ctx.tools, Date.now(), est.quota);
      $("[data-left]")!.textContent = left === null ? td.leftUnknown : spanText(left);
    });
  }

  // safety checks
  const probeText = (p: Probe["ls"] | Probe["idb"], error?: string) =>
    !p.ok ? td.probeFail(error ?? "–") : p.state === "new" ? td.probeNew : td.probeKept(dateTime(p.firstSeen!));
  void runProbe({ ls: ls ?? { getItem: () => null, setItem: () => {} }, idb: typeof indexedDB !== "undefined" ? indexedDB : undefined, storage }).then((p) => {
    if (!alive()) return;
    $("[data-probe-ls]")!.textContent = probeText(p.ls);
    $("[data-probe-idb]")!.textContent = probeText(p.idb, p.idb.error);
    const quota = $("[data-quota]");
    if (quota) quota.textContent = p.quota === null ? td.unknown : bytes(p.quota);
    const pers = $<HTMLElement>("[data-persisted]")!;
    pers.textContent = p.persisted === null ? td.unknown : p.persisted ? td.yes : td.no;
    if (p.persisted === false && storage?.persist) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "inline-btn";
      btn.textContent = td.requestPersist;
      btn.addEventListener("click", async () => {
        const ok = await storage.persist();
        pers.textContent = ok ? td.yes : td.no;
      });
      pers.append(" ", btn);
    }
  });

  $("[data-export]")!.addEventListener("click", () => {
    ctx.whole.shared.lastExport = Date.now();
    const blob = new Blob([exportJson(ctx.whole, ctx.tools)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `inlay-sessions-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    const href = a.href;
    setTimeout(() => URL.revokeObjectURL(href), 10_000); // revoking right away can cancel the download
    ctx.save();
    $("[data-last-export]")!.textContent = lastExportText();
  });

  $<HTMLInputElement>("[data-import]")!.addEventListener("change", async (e) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const result = parseImport(await file.text(), ctx.tools);
    if ("error" in result) {
      msg.textContent = td.importFailed(td.importErrors[result.error] ?? result.error);
      return;
    }
    if (!confirm(td.confirmOverwrite)) return;
    const saved = await ctx.replace(result);
    ctx.onLocale();
    dataPage(root, ctx);
    root.querySelector<HTMLElement>(".msg")!.textContent = saved ? t().data.importOk : t().data.importSaveFailed;
  });
};
