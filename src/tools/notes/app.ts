// What a Notes page gets: the shell's tool context. Everything but state, shared and save is optional so a page can
// be mounted on its own in tests.
import type { ToolCtx } from "../../shell/types";
import type { AppState } from "./core/store";

export type App = Pick<ToolCtx<AppState>, "state" | "shared" | "save"> & Partial<Omit<ToolCtx<AppState>, "state" | "shared" | "save">>;
/** Renders into root; returns a cleanup function (timers, key handlers, audio). */
export type Page = (root: HTMLElement, app: App, arg?: string) => (() => void) | void;
