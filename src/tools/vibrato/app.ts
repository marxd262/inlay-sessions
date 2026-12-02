// What a Vibrato Coach page gets: the shell's tool context. Everything but state, shared and save is optional so a
// page can be mounted on its own in tests.
import type { ToolCtx } from "../../shell/types";
import type { VibratoState } from "./data";

export type App = Pick<ToolCtx<VibratoState>, "state" | "shared" | "save"> & Partial<Omit<ToolCtx<VibratoState>, "state" | "shared" | "save">>;
/** Renders into root; returns a cleanup function (timers, listeners, audio). arg: the part after the route. */
export type Page = (root: HTMLElement, app: App, arg?: string) => (() => void) | void;
/** The practice areas, in the order the practice views list them. */
export type Area = "uebungen" | "frei" | "other";
export const AREAS: Area[] = ["uebungen", "frei", "other"];
