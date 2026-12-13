const ease = 'cubic-bezier(.22,.68,.26,1)';
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Возвращаемся к текущей позиции даже при повторном клике в середине перехода.
export function captureRole() {
  if (reduce()) return null;
  const pill = document.querySelector('.role-pill.active .role-indicator');
  const nav = document.querySelector('.sidebar-nav [data-nav=settings]');
  const select = document.querySelector('.sidebar-role-box .rc-select');
  return {
    pill: pill?.getBoundingClientRect(),
    navTop: nav?.getBoundingClientRect().top,
    select: select?.cloneNode(true),
    selectBox: select?.getBoundingClientRect(),
    scroll: document.querySelector('.sidebar-nav')?.scrollTop
  };
}

export function animateRole(before) {
  if (!before || reduce()) return;
  const sidebar = document.getElementById('app-sidebar');
  const nav = sidebar.querySelector('.sidebar-nav');
  nav.scrollTop = before.scroll || 0;
  const indicator = sidebar.querySelector('.role-pill.active .role-indicator');
  const rect = indicator.getBoundingClientRect();
  const options = { duration: 480, easing: ease };
  if (before.pill?.width && rect.width) {
    const dx = before.pill.left - rect.left;
    indicator.animate([
      {transform:'translateX(' + dx + 'px) scaleX(' + before.pill.width / rect.width + ')'},
      {transform:'none'}
    ], options);
  }
  const dy = before.navTop - nav.querySelector('[data-nav=settings]').getBoundingClientRect().top;
  if (dy) {
    for (const item of nav.querySelectorAll('[data-tab],.sidebar-divider,[data-nav=settings]')) {
      item.animate([{translate:'0 ' + dy + 'px'},{translate:'0 0'}],options);
    }
  }
  for (const el of sidebar.querySelectorAll('.sidebar-role-box .rc-select, .sidebar-profile, [data-nav=control]')) {
    el.animate([{opacity:0,translate:'0 4px'},{opacity:1,translate:'0 0'}],options);
  }
  if (before.select && before.selectBox.width) {
    const ghost = before.select;
    ghost.inert = true;
    ghost.setAttribute('aria-hidden','true');
    ghost.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
    const box = sidebar.getBoundingClientRect();
    Object.assign(ghost.style, {position:'absolute',margin:'0',left:before.selectBox.left-box.left+'px',
      top:before.selectBox.top-box.top+'px', width:before.selectBox.width+'px',pointerEvents:'none'});
    sidebar.append(ghost);
    const exit = ghost.animate([{opacity:1},{opacity:0,translate:'0 4px'}],{duration:240,easing:'ease-out'});
    exit.onfinish = () => ghost.remove();
  }
}

const frames = new WeakMap();
export function rollNumber(el, next, format = String) {
  if (!el) return;
  const old = el.dataset.value;
  const target = next == null ? '' : String(next);
  if (old === target) return;
  el.dataset.value = target;
  cancelAnimationFrame(frames.get(el));
  el.getAnimations().filter(a => a.id === 'number-roll').forEach(a => a.cancel());
  const end = next == null ? '—' : format(next);
  if (reduce()) {
    delete el.dataset.current;
    el.textContent = end;
    return;
  }

  const direction = Number(target) >= Number(old) ? 1 : -1;
  const duration = 560;
  const swapping = !target || !old;
  const start = performance.now();
  const from = Number(el.dataset.current ?? old);
  const to = Number(target);
  el.animate(swapping ? [
    {opacity:1,translate:'0 0'},
    {opacity:0,translate:'0 '+(-4*direction)+'px',offset:.27},
    {opacity:0,translate:'0 '+(4*direction)+'px',offset:.29},
    {opacity:1,translate:'0 0'}
  ] : [
    {opacity:1,translate:'0 0'},
    {opacity:.55,translate:'0 '+(-2*direction)+'px',offset:.26},
    {opacity:1,translate:'0 0'}
  ],{id:'number-roll',duration,easing:'linear'});
  function tick(now) {
    if (!el.isConnected) return;
    const t = Math.min(1,Math.max(0,(now-start)/duration));
    if (t >= 1) {
      el.textContent = end;
      delete el.dataset.current;
      frames.delete(el);
      return;
    }
    if (swapping) {
      if (t >= .28) el.textContent = end;
    } else {
      const current = from + (to-from) * (1-(1-t)**3);
      el.dataset.current = String(current);
      const text = format(current);
      if (el.textContent !== text) el.textContent = text;
    }
    frames.set(el,requestAnimationFrame(tick));
  }
  frames.set(el,requestAnimationFrame(tick));
}
