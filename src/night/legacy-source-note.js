const legacyFields = [
  ["finishAdj","отделка"], ["wallAdj","материал стен"], ["floorAdj","этаж"], ["areaAdj","масштаб площади"]
];

// This text is about a fresh render of the old calculator, not a source
// record. It does not annotate manual inputs, zero effects or modern rules.
export function legacySourceNote(offers, rows) {
  const sources=(offers || []).filter(offer=>offer?.selected);
  const names=legacyFields.filter(([field])=>rows?.some((row,index)=>{
    const source=sources[index];
    return source && !Number.isFinite(source[field]) && Number.isFinite(row?.[field]) && Math.abs(row[field])>0.001;
  })).map(([,label])=>label);
  return names.length ? "Прежняя расчётная зависимость ("+names.join(", ")+"). Оригинальная таблица источника не подтверждена." : "";
}
