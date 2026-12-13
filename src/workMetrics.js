// Карточка дела может перейти в «Готов» несколько раз за период.
export function countReport(day, event) {
  const { caseId, actionType } = event;
  if (actionType === 'status_ready' && caseId) {
    day.ready ??= [];
    if (!day.ready.includes(caseId)) day.ready.push(caseId);
  }
  if (actionType === 'export_word') {
    const draft = event.draft ?? (event.isWarning || /проект|черновик/i.test(event.label));
    const key = draft ? 'drafts' : 'finals';
    day[key] = (day[key] || 0) + 1;
    if (!draft && caseId) {
      day.exported ??= [];
      if (!day.exported.includes(caseId)) day.exported.push(caseId);
    }
  }
}

export function workMetrics(store, from, to, select = () => true) {
  const ready = new Set(), exported = new Set(), seconds = new Map();
  let activeSec = 0, idleSec = 0, drafts = 0, finals = 0;
  for (const [date, employees] of Object.entries(store.timeByDayEmp || {})) {
    if (date < from || date > to) continue;
    for (const [id, day] of Object.entries(employees)) {
      if (!select(id)) continue;
      activeSec += day.activeSec || 0;
      idleSec += day.idleSec || 0;
      drafts += day.drafts || 0;
      finals += day.finals || 0;
      day.ready?.forEach(key => ready.add(key));
      day.exported?.forEach(key => exported.add(key));
      for (const [key, time] of Object.entries(day.caseSeconds || {})) {
        seconds.set(key, (seconds.get(key) || 0) + time);
      }
    }
  }
  const timed = [...ready].map(key => seconds.get(key)).filter(t => t > 0);
  const mean = timed.length ? timed.reduce((a,b) => a+b, 0) / timed.length : null;
  return { activeSec, idleSec, drafts, finals, exported: exported.size, ready: ready.size,
    avgMinPerReport: mean == null ? null : Math.max(1, Math.round(mean / 60)) };
}
