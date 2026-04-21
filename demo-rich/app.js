const DEFAULT_DURATION_MS = 12_000;
const TRANSITION_SETTLE_MS = 280;
const COUNTER_DURATION_MS = 2800;
const HIGHLIGHT_INTERVAL_MS = 1400;

const slides = Array.from(document.querySelectorAll('.slide'));
const pages = slides.map((element, index) => ({
  id: element.dataset.pageId ?? `page-${index}`,
  index,
  duration: Number(element.dataset.duration ?? DEFAULT_DURATION_MS),
  element,
}));

const startButton = document.querySelector('[data-export-start]');
const endButton = document.querySelector('[data-export-end]');

let running = false;
let stopRequested = false;

function emit(event) {
  return window.__EXPORT_RECORDER__?.emit(event) ?? Promise.resolve();
}

function showPage(pageId) {
  for (const slide of slides) {
    slide.classList.toggle('is-active', slide.dataset.pageId === pageId);
  }
}

function wait(milliseconds) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, milliseconds);
  });
}

function formatCounterValue(value, format, suffix) {
  if (format === 'compact') {
    if (value >= 1_000_000) {
      return `${(value / 1_000_000).toFixed(1)}M`;
    }
    if (value >= 1_000) {
      return `${(value / 1_000).toFixed(1)}k`;
    }
    return String(value);
  }
  return `${value.toLocaleString()}${suffix}`;
}

function resetRevealsFor(pageElement) {
  const reveals = pageElement.querySelectorAll('.reveal, .char-reveal');
  for (const node of reveals) {
    node.classList.remove('is-visible');
  }
}

function playRevealsFor(pageElement) {
  const reveals = pageElement.querySelectorAll('.reveal, .char-reveal');
  for (const node of reveals) {
    const delay = Number(node.dataset.delay ?? '0');
    window.setTimeout(() => node.classList.add('is-visible'), delay);
  }
}

function animateCountersFor(pageElement) {
  const targets = pageElement.querySelectorAll('[data-counter]');
  for (const target of targets) {
    const end = Number(target.dataset.target ?? '0');
    const startDelay = Number(target.dataset.start ?? '0');
    const suffix = target.dataset.suffix ?? '';
    const format = target.dataset.format ?? '';
    target.textContent = formatCounterValue(0, format, suffix);

    window.setTimeout(() => {
      const begin = performance.now();

      function step(now) {
        const progress = Math.min(1, (now - begin) / COUNTER_DURATION_MS);
        const eased = 1 - Math.pow(1 - progress, 3);
        const raw = Math.round(end * eased);
        target.textContent = formatCounterValue(raw, format, suffix);

        if (progress < 1) {
          window.requestAnimationFrame(step);
        }
      }

      window.requestAnimationFrame(step);
    }, startDelay);
  }
}

function cycleHighlights(pageElement, selector, options) {
  const items = pageElement.querySelectorAll(selector);
  if (items.length === 0) {
    return () => {};
  }

  const startAt = options.startAt ?? 4500;
  const intervalMs = options.intervalMs ?? HIGHLIGHT_INTERVAL_MS;
  const totalDurationMs = options.totalDurationMs;
  const cycles = Math.max(1, Math.floor((totalDurationMs - startAt) / intervalMs));
  const timers = [];
  let active = null;

  function setFocused(item) {
    if (active) {
      active.classList.remove('is-focused');
    }
    active = item ?? null;
    if (active) {
      active.classList.add('is-focused');
    }
  }

  for (let i = 0; i < cycles; i += 1) {
    const item = items[i % items.length];
    const t = window.setTimeout(() => setFocused(item), startAt + i * intervalMs);
    timers.push(t);
  }

  const clearT = window.setTimeout(() => setFocused(null), totalDurationMs - 300);
  timers.push(clearT);

  return () => {
    for (const t of timers) {
      window.clearTimeout(t);
    }
    if (active) {
      active.classList.remove('is-focused');
      active = null;
    }
  };
}

function triggerPageEffects(page) {
  playRevealsFor(page.element);
  animateCountersFor(page.element);

  const cleanups = [];

  if (page.id === 'dashboard') {
    cleanups.push(
      cycleHighlights(page.element, '[data-kpi]', {
        startAt: 4500,
        intervalMs: 1400,
        totalDurationMs: page.duration,
      }),
    );
  }

  if (page.id === 'table') {
    cleanups.push(
      cycleHighlights(page.element, '[data-row]', {
        startAt: 3500,
        intervalMs: 1200,
        totalDurationMs: page.duration,
      }),
    );
  }

  if (page.id === 'keyboard') {
    cleanups.push(
      cycleHighlights(page.element, '[data-key]', {
        startAt: 6000,
        intervalMs: 650,
        totalDurationMs: page.duration,
      }),
    );
  }

  if (page.id === 'network') {
    cleanups.push(
      cycleHighlights(page.element, '[data-net]', {
        startAt: 7000,
        intervalMs: 1600,
        totalDurationMs: page.duration,
      }),
    );
  }

  if (page.id === 'testimonials') {
    cleanups.push(
      cycleHighlights(page.element, '[data-quote]', {
        startAt: 3200,
        intervalMs: 2400,
        totalDurationMs: page.duration,
      }),
    );
  }

  if (page.id === 'kanban') {
    cleanups.push(
      cycleHighlights(page.element, '[data-card]', {
        startAt: 6000,
        intervalMs: 1100,
        totalDurationMs: page.duration,
      }),
    );
  }

  return () => {
    for (const cleanup of cleanups) {
      cleanup();
    }
  };
}

window.start = async function start() {
  if (running) {
    return;
  }

  running = true;
  stopRequested = false;

  for (const page of pages) {
    resetRevealsFor(page.element);
  }

  await emit({ type: 'export:start' });

  for (const page of pages) {
    if (stopRequested) {
      break;
    }

    showPage(page.id);
    await wait(TRANSITION_SETTLE_MS);
    await emit({ type: 'page:enter', pageId: page.id, index: page.index });
    const cleanup = triggerPageEffects(page);
    await wait(page.duration);
    cleanup();
    await emit({ type: 'page:leave', pageId: page.id, index: page.index });
  }

  await emit({ type: 'export:end' });
  running = false;
};

window.stop = function stop() {
  stopRequested = true;
};

startButton?.addEventListener('click', () => {
  void window.start();
});

endButton?.addEventListener('click', () => {
  window.stop();
});
