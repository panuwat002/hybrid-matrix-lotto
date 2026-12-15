// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { ModelSelector } from "@/components/dashboard/ModelSelector";
import { PAIR_WINDOW_DRAWS } from "@/lib/engine/models/pairFrequency";

/**
 * This is the screen the owner reads before choosing which numbers to buy, so
 * it is the copy that has to be true. A test against AVAILABLE_MODELS cannot
 * see it: ModelSelector carries its own strings and nothing renders
 * ModelInfo.description.
 */
describe("model picker copy", () => {
  const text = () =>
    render(<ModelSelector value="hybrid-matrix" onChange={() => {}} />)
      .container.textContent ?? "";

  it("names the pair window the frequency models actually use", () => {
    expect(text()).toContain(`${PAIR_WINDOW_DRAWS} งวด`);
  });

  it("does not sell the all-archive hot-number story the engine no longer runs", () => {
    expect(text()).not.toContain("ออกบ่อย");
  });

  it("claims no physics it does not do", () => {
    for (const phrase of ["ควอนตัม", "quantum"]) {
      expect(text().toLowerCase()).not.toContain(phrase.toLowerCase());
    }
  });
});
