// Final boxes, not the animated translation of sheets. Never inspect a live
// canvas transform during a gesture. Coordinates are CSS pixels without bleed.
const UI = [
  '.pm-top > .pm-control', '.pm-search', '.pm-toolbar', '.pm-secondary',
  '.pm-case-actions', '.pm-camera > .pm-float', '.pm-bottom > *', '.pm-panel',
  '.pm-map-key > *', '.pm-results', '.pm-area', '.pm-help', '.pm-messages > *',
  '.pm-as[open] .pm-as-panel', '.pm-depth[open] p',
].join(',');

export function observeOcclusions(root, notify, signal) {
  let last = '', frame = 0;
  function read() {
    const origin = root.getBoundingClientRect();
    const boxes = [];
    for (const item of root.querySelectorAll(UI)) {
      if (!item.offsetWidth || !item.offsetHeight) continue;
      const rect = item.getBoundingClientRect();
      let left = rect.left - origin.left, top = rect.top - origin.top;
      if (item.parentElement === root) {
        left = item.offsetLeft;
        top = item.offsetTop;
      }
      boxes.push({left, top, right: left + rect.width, bottom: top + rect.height});
    }
    last = JSON.stringify(boxes);
    return boxes;
  }
  function schedule() {
    if (frame || signal.aborted) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const previous = last;
      read();
      if (previous !== last) notify();
    });
  }
  const sizes = new ResizeObserver(schedule);
  for (const item of root.querySelectorAll(UI)) sizes.observe(item);
  const popups = new MutationObserver(schedule);
  // Watch disclosures and new content, not compass rotation or canvas styles.
  popups.observe(root, { subtree: true, attributes: true, attributeFilter: ['hidden', 'open'] });
  for (const slot of root.querySelectorAll('.pm-summary, .pm-messages, .pm-results')) {
    popups.observe(slot, { childList: true });
  }
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    sizes.disconnect();
    popups.disconnect();
  }, { once: true });
  return read;
}
