import { describe, expect, it } from "vitest";
import { type GuitarAnswer, GuitarAnswers } from "./guitar-answers";
import { NoteTracker } from "../../../shared/audio/note-tracker";
import { tone } from "../../../shared/audio/test-signals";

const quiet = new Float32Array(2048);
/** Feeds frames every 16 ms from t0; returns the answers that came out. */
function feed(ga: GuitarAnswers, buf: Float32Array, from: number, to: number): GuitarAnswer[] {
  const out: GuitarAnswer[] = [];
  for (let t = from; t <= to; t += 16) {
    const a = ga.frame(buf, t).answer;
    if (a) out.push(a);
  }
  return out;
}

describe("NoteFrame.fresh", () => {
  it("is true exactly in the frame the note becomes stable", () => {
    const nt = new NoteTracker(48000);
    nt.frame(quiet, 0);
    const fr = [16, 32, 48, 64].map((t) => nt.frame(tone(110), t).fresh);
    expect(fr).toEqual([false, false, true, false]);
  });
});

describe("GuitarAnswers", () => {
  it("answers by the shared concert pitch: 419 Hz is A4 at A4 = 430, G#4 at 440", () => {
    const answer = (a4?: number) => {
      const ga = new GuitarAnswers(48000, { warmupMs: 0, a4 });
      feed(ga, quiet, 0, 64);
      ga.arm(80, () => true);
      return feed(ga, tone(419), 96, 600)[0]?.midi;
    };
    expect(answer(430)).toBe(69);
    expect(answer()).toBe(68);
  });

  it("answers with pitchy as detector too", () => {
    const ga = new GuitarAnswers(48000, { warmupMs: 0, detector: "pitchy" });
    feed(ga, quiet, 0, 64);
    ga.arm(80, () => true);
    expect(feed(ga, tone(110), 96, 600)[0]?.midi).toBe(45);
  });

  it("without arm there is never an answer", () => {
    const ga = new GuitarAnswers(48000, { warmupMs: 0 });
    feed(ga, quiet, 0, 0);
    expect(feed(ga, tone(110), 16, 160)).toEqual([]);
  });

  it("a note ringing from before shownAt is no answer", () => {
    const ga = new GuitarAnswers(48000, { warmupMs: 0 });
    feed(ga, quiet, 0, 0);
    feed(ga, tone(110), 16, 64);
    ga.arm(80, () => true);
    expect(feed(ga, tone(110), 80, 240)).toEqual([]);
  });

  it("a new pluck after shownAt answers with the pluck time", () => {
    const ga = new GuitarAnswers(48000, { warmupMs: 0 });
    feed(ga, quiet, 0, 0);
    ga.arm(10, () => true);
    expect(feed(ga, tone(110), 16, 48)).toEqual([{ midi: 45, tMs: 16 }]);
  });

  it("a change of note without a pluck is no answer (the decay of a ringing string)", () => {
    const ga = new GuitarAnswers(48000, { warmupMs: 0 });
    feed(ga, quiet, 0, 0);
    feed(ga, tone(110), 16, 64);
    ga.arm(70, () => true);
    expect(feed(ga, tone(146.83), 80, 400)).toEqual([]);
  });

  it("the same note without a new pluck answers only once", () => {
    const ga = new GuitarAnswers(48000, { warmupMs: 0 });
    feed(ga, quiet, 0, 0);
    ga.arm(10, () => true);
    expect(feed(ga, tone(110), 16, 400)).toHaveLength(1);
  });

  it("several answers per arm for zones; nothing after disarm", () => {
    const ga = new GuitarAnswers(48000, { warmupMs: 0 });
    feed(ga, quiet, 0, 0);
    ga.arm(10, () => true);
    const first = feed(ga, tone(110), 16, 64);
    feed(ga, quiet, 80, 80);
    const second = feed(ga, tone(146.83), 96, 144);
    expect([...first, ...second].map((a) => a.midi)).toEqual([45, 50]);
    ga.disarm();
    feed(ga, quiet, 160, 160);
    expect(feed(ga, tone(110), 176, 240)).toEqual([]);
  });
});

describe("opening the input while a string sounds", () => {
  it("a note already sounding in the very first frames is neither a pluck nor a change", () => {
    const ga = new GuitarAnswers(48000);
    ga.arm(0, () => true);
    expect(feed(ga, tone(110), 16, 200)).toEqual([]);
  });
  it("after that, a real pluck still answers", () => {
    const ga = new GuitarAnswers(48000, { warmupMs: 0 });
    ga.arm(0, () => true);
    feed(ga, tone(110), 16, 200);
    feed(ga, quiet, 216, 216);
    expect(feed(ga, tone(110), 232, 280)).toEqual([{ midi: 45, tMs: 232 }]);
  });
});

describe("warm-up of a freshly opened input (300 ms)", () => {
  it("sound that arrives right after a few silent warm-up frames is no pluck", () => {
    const ga = new GuitarAnswers(48000);
    ga.arm(0, () => true);
    feed(ga, quiet, 0, 32); // the stream delivers silence while it starts
    expect(feed(ga, tone(110), 48, 240)).toEqual([]);
  });
  it("a pluck after the warm-up answers", () => {
    const ga = new GuitarAnswers(48000);
    ga.arm(0, () => true);
    feed(ga, quiet, 0, 400);
    expect(feed(ga, tone(110), 416, 464)).toEqual([{ midi: 45, tMs: 416 }]);
  });
});
