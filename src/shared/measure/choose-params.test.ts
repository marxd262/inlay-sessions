// Parameter sweep (npm run sweep): runs the verification cases for each candidate value and prints how many fail.
// The chosen values in params.ts come from this output (README › Decisions). Skipped in `npm test`.
import { it } from "vitest";
import { runAll } from "./cases";
import { P } from "./params";

const sweep = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.SWEEP === "1";

function trial(set: Partial<Record<keyof typeof P, number>>, ids: string[]) {
  const saved = Object.fromEntries(Object.keys(set).map((k) => [k, P[k as keyof typeof P].value]));
  Object.entries(set).forEach(([k, v]) => (P[k as keyof typeof P].value = v!));
  const rows = runAll((c) => ids.some((id) => c.id.startsWith(id)));
  Object.entries(saved).forEach(([k, v]) => (P[k as keyof typeof P].value = v));
  const failed = rows.filter((r) => !r.pass);
  return `${JSON.stringify(set).padEnd(44)} ${failed.length}/${rows.length} fail  ${[...new Set(failed.map((r) => r.id.split(" ")[0]))].join(" ")}`;
}

it.runIf(sweep)("window: periods of the lowest pitch × minimum length (tests 1, 3, 5, 6, 9, 17)", () => {
  const ids = ["1 ", "3", "5 ", "6 ", "9 ", "17 "];
  const out: string[] = [];
  for (const windowPeriods of [1.5, 2, 2.5, 3, 4]) for (const windowMinSec of [0.01, 0.015, 0.02, 0.025, 0.03]) out.push(trial({ windowPeriods, windowMinSec }, ids));
  console.log(out.join("\n"));
}, 3_600_000);

it.runIf(sweep)("voicing: margin over the floor × clarity (tests 1–6, 8, 9, 17)", () => {
  const ids = ["1 ", "2 ", "3", "4 ", "5 ", "6 ", "8", "9 ", "17 "];
  const out: string[] = [];
  for (const marginDb of [3, 6, 10, 15, 16, 17, 18, 19, 20, 25]) for (const clarityMin of [0.5, 0.8, 0.95]) out.push(trial({ marginDb, clarityMin }, ids));
  console.log(out.join("\n"));
}, 3_600_000);
