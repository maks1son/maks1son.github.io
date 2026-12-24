// Only newly created working cases adopt this policy. Old files and examples
// retain their recorded values and the historical legacy fallback.
export const tradeDecisionMessage = 'Укажите поправку на торг на вкладке «Аналоги и поправки». Если поправка не нужна, явно введите 0%.';
export const tradeRateValid = value => Number.isFinite(value) && value >= -25 && value <= 0;
export const pendingTradeDecision = object => object?.requireTradeDecision === true &&
  object.calc17?.enabled !== true && !tradeRateValid(object.tradeAdjustment);
export const newTradeFields = settings => ({
  requireTradeDecision:true,
  tradeAdjustment:null,
  tradeSuggestion:tradeRateValid(settings?.defaultTradeAdjustment) ? settings.defaultTradeAdjustment : null,
});
export function manualTradeBasis(object) {
  if (object?.requireTradeDecision !== true || !tradeRateValid(object.tradeAdjustment)) return "";
  return object.tradeDecisionValue === object.tradeAdjustment && typeof object.tradeDecisionNote === "string" && object.tradeDecisionNote.trim() ?
    object.tradeDecisionNote : "Ручная поправка оценщика. Рыночный источник не назначен.";
}
