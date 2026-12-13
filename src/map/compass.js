const INTRO_KEY = 'rosocenka_map_compass_hint_v3';
const directions = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'];
const RAD = Math.PI / 180;
let introduced = false;

// Azimuth describes the upper edge, not the direction in which north lies.
// In the tilted orthographic view vertical ground distances are foreshortened.
export function northAngle(bearing, pitch = 0) {
  if (!pitch) return -bearing || 0;
  const a = bearing * RAD;
  return Math.atan2(-Math.sin(a), Math.cos(a) * Math.cos(pitch * RAD)) / RAD || 0;
}

export function headingText(bearing) {
  const degrees = ((Math.round(bearing) % 360) + 360) % 360;
  return directions[Math.round(degrees / 45) % 8] + ' · ' + degrees + '°';
}

// Pointer capture, drag threshold and click suppression belong to the same
// input handler as the map. This component only presents the painted camera.
export function createCompass(button, id, root, signal) {
  button.classList.add('pm-compass');
  button.removeAttribute('title');
  button.setAttribute('aria-describedby', id);
  button.setAttribute('aria-keyshortcuts', 'N Т');
  button.innerHTML = `
    <svg class="pm-needle" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true" focusable="false">
      <path d="M22 12.6 30 25 22 22.25 14 25Z" fill="var(--primary)"/>
      <path d="M22 38 15 26.4 22 24 29 26.4Z" fill="var(--text-muted)"/>
      <text x="22" y="10" text-anchor="middle" fill="var(--primary)">С</text>
    </svg>
    <span class="pm-compass-tip" role="tooltip">Потяни для поворота. Клик вернёт север наверх.</span>
    <span class="pm-compass-readout" aria-hidden="true"></span>`;
  const needle = button.querySelector('svg');
  const letter = needle.querySelector('text');
  const tip = button.querySelector('[role=tooltip]');
  const readout = button.querySelector('.pm-compass-readout');
  tip.id = id;
  let previous, inclination, hideReadout, introTimer, asked = false;

  function dismiss() {
    clearTimeout(introTimer);
    button.removeAttribute('data-intro');
  }
  function introduce() {
    if (asked || introduced) return;
    asked = true;
    try { if (localStorage.getItem(INTRO_KEY)) return; } catch { /* session only */ }
    introTimer = setTimeout(() => {
      if (!button.offsetWidth || introduced) return;
      introduced = true;
      try { localStorage.setItem(INTRO_KEY, '1'); } catch { /* session only */ }
      button.dataset.intro = 'true';
      introTimer = setTimeout(dismiss, 3000);
    }, 550);
  }
  function update(bearing = 0, pitch = 0) {
    if (bearing === previous && pitch === inclination) return;
    const angle = northAngle(bearing, pitch);
    needle.style.transform = 'rotate(' + angle + 'deg)';
    letter.style.transform = 'rotate(' + -angle + 'deg)';
    const label = headingText(bearing);
    if (readout.textContent !== label) readout.textContent = label;
    if (previous != null && previous !== bearing) {
      dismiss();
      if (!button.hasAttribute('data-rotating')) button.dataset.rotating = 'true';
      clearTimeout(hideReadout);
      hideReadout = setTimeout(() => button.removeAttribute('data-rotating'), 760);
    }
    previous = bearing;
    inclination = pitch;
  }
  for (const event of ['pointerdown', 'keydown', 'wheel']) {
    root.addEventListener(event, dismiss, { capture: true, passive: true, signal });
  }
  signal.addEventListener('abort', () => { dismiss(); clearTimeout(hideReadout); }, { once: true });
  return { update, introduce };
}
