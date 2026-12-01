import { beforeEach, describe, expect, it } from "vitest";
import { useUiStore } from "@stores/useUiStore";

describe("app selection of a project that groups several apps", () => {
  beforeEach(() => useUiStore.setState({ variants: {}, caseOpen: null, caseOpener: null, scrollLocks: 0 }));

  it("starts with nothing chosen: every project shows itself", () => {
    expect(useUiStore.getState().variants).toEqual({});
  });

  it("remembers the choice per project", () => {
    const { setVariant } = useUiStore.getState();
    setVariant("magipass", "saideira");
    setVariant("other", "its-variant");
    expect(useUiStore.getState().variants).toEqual({ magipass: "saideira", other: "its-variant" });
    setVariant("magipass", "magipass");
    expect(useUiStore.getState().variants).toEqual({ magipass: "magipass", other: "its-variant" });
  });

  it("does not notify when the choice did not change (the 3D object is not re-driven)", () => {
    const { setVariant } = useUiStore.getState();
    setVariant("magipass", "saideira");
    const before = useUiStore.getState().variants;
    setVariant("magipass", "saideira");
    expect(useUiStore.getState().variants).toBe(before);
  });

  it("never touches the scroll locks: switching apps inside an open case keeps its single lock", () => {
    const { openCase, setVariant } = useUiStore.getState();
    openCase("magipass");
    setVariant("magipass", "saideira");
    setVariant("magipass", "magipass");
    expect(useUiStore.getState().scrollLocks).toBe(1);
    expect(useUiStore.getState().caseOpen).toBe("magipass");
  });
});
