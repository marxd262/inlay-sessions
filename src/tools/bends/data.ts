// Inlay Bend Coach's part of the stored state: only the chosen target. Measured bends live for the session.
import type { ToolData } from "../../shell/types";

export const TARGETS = [100, 200, 300, 400] as const;
export type Target = (typeof TARGETS)[number];
export type BendsState = { targetCents: Target };

export const defaultState = (): BendsState => ({ targetCents: 200 });

export function normalizeState(raw: unknown): BendsState | { error: string } {
  if (!raw || typeof raw !== "object") return { error: "notAnObject" };
  const c = (raw as { targetCents?: unknown }).targetCents;
  return { targetCents: TARGETS.find((x) => x === c) ?? defaultState().targetCents };
}

export const bendsData: ToolData<BendsState> = {
  defaults: defaultState,
  normalize: normalizeState,
  serialize: (st) => st,
  idb: {
    stores: [],
    kv: (st) => ({ targetCents: st.targetCents }),
    load: (kv) => (kv.targetCents === undefined ? null : (normalizeState(kv) as BendsState)),
    write: () => false,
    forget() {},
  },
};
