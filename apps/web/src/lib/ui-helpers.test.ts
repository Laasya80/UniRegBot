import { describe, expect, it } from "vitest";
import {
  canCompareRules,
  canManageLifecycle,
  formatScopeLabel,
  isDraftOrUnpublished,
} from "./ui-helpers";

describe("UniRegBot role & governance helpers", () => {
  it("enforces role permissions cleanly", () => {
    expect(canCompareRules("student")).toBe(false);
    expect(canCompareRules("faculty")).toBe(true);
    expect(canCompareRules("admin")).toBe(true);

    expect(canManageLifecycle("student")).toBe(false);
    expect(canManageLifecycle("faculty")).toBe(false);
    expect(canManageLifecycle("admin")).toBe(true);
  });

  it("treats only published documents as live policy truth", () => {
    expect(isDraftOrUnpublished("published")).toBe(false);
    expect(isDraftOrUnpublished("in_review")).toBe(true);
    expect(isDraftOrUnpublished("approved")).toBe(true);
    expect(isDraftOrUnpublished("archived")).toBe(true);
  });

  it("formats scope labels consistently", () => {
    expect(formatScopeLabel("B.Tech", "R22", "2023-2027")).toBe("B.Tech · R22 · 2023-2027");
  });
});
