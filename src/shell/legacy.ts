// One-time takeover of data from the apps the tools came from (NoteLearner …). Runs on every start until each
// import is marked done in shared.migrated; the old apps' storage is only ever read.
import type { LegacyEnv, LegacyResult, Shared, Tool, Whole } from "./types";

const same = (tool: Tool, a: unknown, b: unknown) => JSON.stringify(tool.data.serialize(a)) === JSON.stringify(tool.data.serialize(b));

/** The old shared values: settings only while the toolkit itself is still fresh, practice phases always appended. */
function mergeShared(into: Shared, from: LegacyResult<unknown>["shared"], fresh: boolean) {
  if (fresh && from.settings) into.settings = { ...into.settings, ...from.settings };
  if (from.practice) {
    into.practice.log.push(...from.practice.log.map(({ start, end, tool }) => ({ start, end, tool })));
    if (fresh) {
      into.practice.stopwatch = from.practice.stopwatch;
      into.practice.timer = from.practice.timer;
      into.practice.lastSeen = from.practice.lastSeen; // boot's restore() stops clocks that ran past it
    }
  }
  if (into.lastExport === null && from.lastExport != null) into.lastExport = from.lastExport;
}

/**
 * For each tool's legacy import that is not marked yet: read the old data and take it over if the tool has no data
 * of its own; then mark it and save everything with `replace`. A failed save takes the mark back, so the next start
 * tries again; unreadable old data is marked and reported, never half taken over.
 */
export async function runLegacyImports(
  env: LegacyEnv,
  tools: Tool[],
  whole: Whole,
  replace: (w: Whole) => Promise<boolean>,
): Promise<{ imported: string[]; failed: string[] }> {
  const imported: string[] = [];
  const failed: string[] = [];
  for (const tool of tools)
    for (const legacy of tool.legacy ?? []) {
      if (whole.shared.migrated[legacy.id] !== undefined) continue;
      const fresh = Object.keys(whole.shared.migrated).length === 0 && whole.shared.practice.log.length === 0;
      let result: Awaited<ReturnType<typeof legacy.read>>;
      try {
        result = await legacy.read(env);
      } catch (e) {
        result = { error: String((e as Error)?.message ?? e) };
      }
      let took = false;
      if (result && "error" in result) failed.push(legacy.id);
      else if (result && same(tool, whole.tools[tool.id], tool.data.defaults())) {
        whole.tools[tool.id] = result.state;
        mergeShared(whole.shared, result.shared, fresh);
        took = true;
      }
      whole.shared.migrated[legacy.id] = env.now;
      if (await replace(whole)) {
        if (took) imported.push(legacy.id);
      } else {
        delete whole.shared.migrated[legacy.id];
        if (!failed.includes(legacy.id)) failed.push(legacy.id);
      }
    }
  return { imported, failed };
}
