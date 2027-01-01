export const RAF_AND_CLS_INIT_SCRIPT = `
(() => {
  const state = {
    cls: 0,
    longTasks: 0,
    rafBuckets: new Map(),
    peakConcurrentRaf: 0
  };

  const nativeRaf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = function(callback) {
    const bucket = Math.floor(performance.now() / 16);
    const nextCount = (state.rafBuckets.get(bucket) || 0) + 1;
    state.rafBuckets.set(bucket, nextCount);
    if (nextCount > state.peakConcurrentRaf) {
      state.peakConcurrentRaf = nextCount;
    }
    if (state.rafBuckets.size > 120) {
      const oldest = state.rafBuckets.keys().next().value;
      if (oldest !== undefined) state.rafBuckets.delete(oldest);
    }
    return nativeRaf(callback);
  };

  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput && typeof entry.value === "number") {
          state.cls += entry.value;
        }
      }
    }).observe({ type: "layout-shift", buffered: true });
  } catch {}

  try {
    new PerformanceObserver((list) => {
      state.longTasks += list.getEntries().length;
    }).observe({ type: "longtask", buffered: true });
  } catch {}

  window.__AWWWARDS_QA__ = state;
})();
`;