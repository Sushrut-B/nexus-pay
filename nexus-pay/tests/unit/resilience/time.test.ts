import { describe, expect, it } from "vitest";
import {
  DeadlineExceededError,
  withDeadline,
  deadlineSignal,
  sleepUntil,
} from "../../../apps/web/lib/resilience/time";

describe("withDeadline", () => {
  it("resolves when the task completes before the deadline", async () => {
    const value = await withDeadline(
      () => Promise.resolve(41),
      { boundary: "test", deadlineMs: 5_000 },
    );
    expect(value).toBe(41);
  });

  it("rejects with DeadlineExceededError when the task is too slow", async () => {
    const slow = () => new Promise((resolve) => setTimeout(() => resolve("late"), 200));
    await expect(
      withDeadline(slow, { boundary: "test-boundary", deadlineMs: 50 }),
    ).rejects.toMatchObject({
      name: "DeadlineExceededError",
      boundary: "test-boundary",
      deadlineMs: 50,
    });
  });

  it("calls onAbort when the deadline fires", async () => {
    let aborted = false;
    const slow = () => new Promise((resolve) => setTimeout(() => resolve("late"), 200));
    await expect(
      withDeadline(slow, { boundary: "b", deadlineMs: 30, onAbort: () => { aborted = true; } }),
    ).rejects.toBeInstanceOf(DeadlineExceededError);
    expect(aborted).toBe(true);
  });
});

describe("deadlineSignal", () => {
  it("aborts after the deadline", async () => {
    const controller = deadlineSignal(30);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(controller.signal.aborted).toBe(true);
  });
});

describe("sleepUntil", () => {
  it("resolves true after the delay", async () => {
    expect(await sleepUntil(20)).toBe(true);
  });
  it("resolves false when the signal aborts first", async () => {
    const controller = new AbortController();
    const promise = sleepUntil(5_000, controller.signal);
    controller.abort();
    expect(await promise).toBe(false);
  });
});
