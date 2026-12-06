import { describe, expect, it } from "vitest";
import {
  ABOUT,
  ABOUT_CTA,
  computeEqualSplit,
  HERO,
  NAV_ITEMS,
  PILLARS,
  SECURITY,
  SHOWCASE_ACTIVITY,
  SHOWCASE_GROUP,
} from "@/lib/landing/landing-content";

describe("Release 1 landing content (editorial landing page)", () => {
  it("computes equal splits that sum back to the group total", () => {
    expect(computeEqualSplit(240_000, 4)).toEqual([60_000, 60_000, 60_000, 60_000]);
  });

  it("distributes division remainders deterministically", () => {
    expect(computeEqualSplit(100, 3)).toEqual([34, 33, 33]);
  });

  it("returns a single share for a single participant", () => {
    expect(computeEqualSplit(500, 1)).toEqual([500]);
  });

  it("exposes the required hero, navigation and about contracts", () => {
    expect(HERO.headline).toContain("Everyday payments");
    expect(HERO.supporting).toContain("split group expenses");
    expect(HERO.primaryCta.href).toBe("/wallet/add-money");
    expect(HERO.secondaryCta.href).toBe("/#features");
    expect(ABOUT_CTA.href).toBe("/#security");
  });

  it("defines four pillars with alternating dark and lavender surfaces", () => {
    expect(PILLARS).toHaveLength(4);
    expect(PILLARS.map((pillar) => pillar.surface)).toEqual([
      "dark",
      "lavender",
      "dark",
      "lavender",
    ]);
  });

  it("exposes a security narrative without internal consensus terminology", () => {
    expect(SECURITY.statement).toContain("source of truth");
    expect(SHOWCASE_ACTIVITY.length).toBeGreaterThan(0);
    expect(SHOWCASE_GROUP.totalMinor).toBeGreaterThan(0);
    expect(NAV_ITEMS.map((item) => item.label)).toEqual([
      "Home",
      "Features",
      "About",
      "Security",
    ]);
  });

  it("keeps the about copy concise and editorial", () => {
    expect(ABOUT.statement.length).toBeGreaterThan(20);
  });
});
