import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { deferVisit } from "./defer-visit";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", Object.assign(new EventTarget(), { setTimeout, clearTimeout }));
  vi.stubGlobal("document", Object.assign(new EventTarget(), { readyState: "complete", hidden: false }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("waits for load and the quiet period before recording a visit", () => {
  Object.assign(document, { readyState: "loading" });
  const record = vi.fn();
  deferVisit(record);
  vi.advanceTimersByTime(5000);
  window.dispatchEvent(new Event("load"));
  vi.advanceTimersByTime(2999);
  expect(record).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(record).toHaveBeenCalledTimes(1);
});

it("flushes a short visit once even if both leave events fire", () => {
  const record = vi.fn();
  const visit = deferVisit(record);
  Object.assign(document, { hidden: true });
  document.dispatchEvent(new Event("visibilitychange"));
  expect(record).toHaveBeenCalledTimes(1);
  window.dispatchEvent(new Event("pagehide"));
  visit.flush();
  vi.runAllTimers();
  expect(record).toHaveBeenCalledTimes(1);
});

it("cancels idle work when the tracker is removed", () => {
  const record = vi.fn();
  const cancelIdleCallback = vi.fn();
  Object.assign(window, { requestIdleCallback: () => 7, cancelIdleCallback });
  const visit = deferVisit(record);
  vi.advanceTimersByTime(3000);
  visit.cancel();
  window.dispatchEvent(new Event("pagehide"));
  expect(cancelIdleCallback).toHaveBeenCalledWith(7);
  expect(record).not.toHaveBeenCalled();
});
