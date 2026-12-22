// Wait until initial resources and the dashboard's priority requests have started.
// Flush short visits on hide, and never send a second time after tab restoration.
export function deferVisit(run: () => void) {
  let timer: number | undefined;
  let idle: number | undefined;
  let done = false;

  function cancel() {
    window.clearTimeout(timer);
    if (idle !== undefined) window.cancelIdleCallback(idle);
    window.removeEventListener("load", schedule);
    window.removeEventListener("pagehide", flush);
    document.removeEventListener("visibilitychange", onVisibility);
  }
  function flush() {
    if (done) return;
    done = true;
    cancel();
    run();
  }
  function onVisibility() {
    if (document.hidden) flush();
  }
  function schedule() {
    timer = window.setTimeout(() => {
      if (window.requestIdleCallback) idle = window.requestIdleCallback(flush, { timeout: 1500 });
      else flush();
    }, 3000);
  }

  if (document.readyState === "complete") schedule();
  else window.addEventListener("load", schedule, { once: true });
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", onVisibility);
  return { cancel, flush };
}
