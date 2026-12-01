import { afterEach, describe, expect, it } from "vitest";
import { currentNaming, label, setNaming } from "./note-names";

afterEach(() => setNaming("en"));

describe("note names", () => {
  it("label uses the naming that was set", () => {
    setNaming("de");
    expect(currentNaming()).toBe("de");
    expect(label(11, "sharp")).toBe("H");
    setNaming("solfege");
    expect(label(0, "sharp")).toBe("Do");
    setNaming("en");
    expect(label(10, "flat")).toBe("B\u266D");
  });
});
