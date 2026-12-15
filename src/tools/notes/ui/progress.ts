import { buildCards, cardIdFor, type Direction, targetFor, unlockOrder, type ZoneCard, ZONES } from "../core/cards";
import { INSTRUMENTS, pitchClass, stringNumber } from "../../../shared/instrument";
import { confidence, isSeated } from "../core/stats";
import { getUnlocked } from "../core/store";
import { unlockedCardIds, unlockedZoneIds } from "../core/unlock";
import type { Page } from "../app";
import { secs } from "../../../shared/fmt";
import { label, t } from "./i18n";
import { ICON } from "../../../shared/icons";
import { type Mark, renderFretboard } from "../../../shared/fretboard";
import { attachPopup, cardPopupHtml, heat, heatMarks, LOCKED, UNSEEN, zonePopupHtml } from "./heat";
import { poolWeights, standHtml, standMarks } from "./stand";

// practice time, log, guitar and data of every tool are in Allgemein; Notes shows its own share of the time
const TABS = [["notes", "#/notes/fortschritt"], ["time", "#/notes/fortschritt/zeit"]] as const;

export function header(active: (typeof TABS)[number][0]): string {
  const tr = t();
  const name = { notes: tr.progress.tabNotes, time: tr.progress.tabTime };
  return `<a class="back" href="#/notes">${ICON.arrowLeft} ${tr.back.replace("← ", "")}</a><h1>${tr.progress.title}</h1>
    <nav class="tabs" data-tabs>${TABS.map(([k, href]) => `<a href="${href}"${k === active ? ' aria-current="page"' : ""}>${name[k]}</a>`).join("")}</nav>`;
}

export const progressPage: Page = (root, app) => {
  const inst = INSTRUMENTS.find((i) => i.id === app.state.settings.instrumentId) ?? INSTRUMENTS[0];
  const order = unlockOrder(inst);
  const u = getUnlocked(app.state, inst);
  const stats = (id: string) => app.state.cards[id];
  const target = (d: Direction) => app.state.settings.targetMs[d];
  const tr = t();

  root.innerHTML = header("notes");
  const popup = attachPopup(root);

  const weights = poolWeights(inst, app.state);
  for (const kind of ["pos2name", "text2name", "name2pos"] as const) {
    const onMarkHover = (m: Mark | null, ev: MouseEvent) => (m ? popup.show(ev, `${kind}:${m.string}:${m.fret}`, () => cardPopupHtml(inst, kind, m, app.state)) : popup.hide());
    if (kind === "text2name") {
      const h = document.createElement("h2");
      h.textContent = `${tr.session.kinds.text2name} · ${tr.target} ${secs(target("pos2name"), 1)}`; // text → name runs on the position → name target
      root.append(h, renderFretboard(inst, { marks: heatMarks(inst, kind, app.state), onMarkHover }));
      continue;
    }
    // a direction: where it stands (its own heading), then its board with the cards that hold up written on it
    const x = { inst, dir: kind, state: app.state, weights, hidden: null };
    root.insertAdjacentHTML("beforeend", standHtml(x));
    root.append(renderFretboard(inst, { marks: standMarks(x, null), onMarkHover }));
  }

  /** A table wider than a phone scrolls in its own frame, not the page. */
  const scrolling = (table: HTMLTableElement) => {
    const wrap = document.createElement("div");
    wrap.className = "grid-wrap";
    wrap.append(table);
    return wrap;
  };
  const zoneIds = unlockedZoneIds(inst, u.name2pos);
  const zones = buildCards(inst).filter((c): c is ZoneCard => c.dir === "zone");
  const zh = document.createElement("h2");
  zh.textContent = `${tr.session.kinds.zone} · ${tr.session.zonesFree(zoneIds.size, zones.length)}`;
  const zt = document.createElement("table");
  zt.className = "zone-table";
  zt.setAttribute("data-zones", "");
  zt.innerHTML = `<thead><tr><th></th>${ZONES.map(([a, b]) => `<th>${a}–${b}</th>`).join("")}</tr></thead><tbody>${Array.from({ length: 12 }, (_, pc) =>
    `<tr><th>${label(pc, "sharp")}</th>${ZONES.map((_, zi) => {
      const c = zones.find((z) => z.pc === pc && z.zone === zi);
      if (!c) return "<td></td>";
      const s = stats(c.id);
      const color = !zoneIds.has(c.id) ? LOCKED : s?.attempts.length ? heat(confidence(s, targetFor(c, app.state.settings.targetMs))) : UNSEEN;
      return `<td><span class="zone-cell" data-zone-card="${c.id}" style="background:${color}"></span></td>`;
    }).join("")}</tr>`).join("")}</tbody>`;
  zt.querySelectorAll<HTMLElement>("[data-zone-card]").forEach((cell) => {
    const c = zones.find((z) => z.id === cell.dataset.zoneCard)!;
    cell.addEventListener("mouseenter", (ev) => popup.show(ev, c.id, () => zonePopupHtml(inst, c, app.state)));
    cell.addEventListener("mousemove", (ev) => popup.show(ev, c.id, () => zonePopupHtml(inst, c, app.state)));
    cell.addEventListener("mouseleave", () => popup.hide());
  });
  root.append(zh, scrolling(zt));

  // Alle Stellen: one cell per note, like the zone cells
  const allIds = unlockedZoneIds(inst, u.name2pos, "allnote");
  const alls = buildCards(inst).filter((c): c is ZoneCard => c.dir === "allnote");
  const ah = document.createElement("h2");
  ah.textContent = `${tr.session.kinds.allnote} · ${tr.free(allIds.size, alls.length)}`;
  const at = document.createElement("table");
  at.className = "zone-table";
  at.setAttribute("data-allnotes", "");
  const cell = (c: ZoneCard) => {
    const s = stats(c.id);
    const color = !allIds.has(c.id) ? LOCKED : s?.attempts.length ? heat(confidence(s, targetFor(c, app.state.settings.targetMs))) : UNSEEN;
    return `<td><span class="zone-cell" data-allnote-card="${c.id}" style="background:${color}"></span></td>`;
  };
  at.innerHTML = `<thead><tr>${alls.map((c) => `<th>${label(c.pc, "sharp")}</th>`).join("")}</tr></thead><tbody><tr>${alls.map(cell).join("")}</tr></tbody>`;
  at.querySelectorAll<HTMLElement>("[data-allnote-card]").forEach((el) => {
    const c = alls.find((z) => z.id === el.dataset.allnoteCard)!;
    el.addEventListener("mouseenter", (ev) => popup.show(ev, c.id, () => zonePopupHtml(inst, c, app.state)));
    el.addEventListener("mousemove", (ev) => popup.show(ev, c.id, () => zonePopupHtml(inst, c, app.state)));
    el.addEventListener("mouseleave", () => popup.hide());
  });
  root.append(ah, scrolling(at));

  const status = (dir: Direction, i: number) => {
    const id = cardIdFor(inst, dir, order[i]);
    if (!unlockedCardIds(inst, dir, u[dir]).has(id)) return `<td class="st-next">${tr.progress.upcoming}</td>`;
    return isSeated(stats(id), target(dir)) ? `<td class="st-done">${tr.progress.done}</td>` : `<td class="st-cur">${tr.progress.current}</td>`;
  };
  // folded: 78 rows would outweigh the heatmaps above; a heading-like summary opens it
  const fold = document.createElement("details");
  fold.className = "fold";
  fold.innerHTML = `<summary>${tr.progress.order}</summary>`;
  const table = document.createElement("table");
  table.setAttribute("data-order", "");
  table.innerHTML = `<thead><tr>${tr.progress.cols.map((c) => `<th>${c}</th>`).join("")}<th>${tr.dir.pos2name}</th><th>${tr.dir.name2pos}</th></tr></thead>
    <tbody>${order
      .map(
        (p, i) =>
          `<tr><td>${i + 1}</td><td>${stringNumber(inst, p.string)}</td><td>${p.fret}</td><td>${label(pitchClass(inst, p.string, p.fret), "sharp")}</td>${status("pos2name", i)}${status("name2pos", i)}</tr>`,
      )
      .join("")}</tbody>`;
  fold.append(table);
  root.append(fold);
};

/** Progress › Practice time: Notes' share, drawn by the shell (figures, days, areas; editing is in Allgemein › Log). */
export const progressTimePage: Page = (root, app) => {
  root.innerHTML = header("time");
  const el = document.createElement("div");
  root.append(el);
  app.practiceView?.(el);
};
