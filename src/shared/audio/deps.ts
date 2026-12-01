// What pages that open the guitar input need from the browser; tests pass fakes.
import type { listInputs, openInput } from "./input";

export type GuitarDeps = {
  openInput: typeof openInput;
  listInputs: typeof listInputs;
  raf: (cb: (t: number) => void) => number;
  caf: (id: number) => void;
};
