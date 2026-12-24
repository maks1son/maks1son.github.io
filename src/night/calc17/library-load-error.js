// A lazy import can reject because of a transport error OR because the module's
// own initialization threw. Only the former has a connection-related remedy.
export function explainLibraryLoadError(error) {
  const message = typeof error?.message === "string" ? error.message : "";
  const network = error?.name === "TypeError" && (
    /^Failed to fetch dynamically imported module(?::|$)/i.test(message) ||
    /^Error loading dynamically imported module(?::|$)/i.test(message) ||
    /^Importing a module script failed\.?$/i.test(message) ||
    /^Load failed for module with source(?::|\s)/i.test(message)
  );
  const stylesheet = error?.name === "Error" && /^Unable to preload CSS for\b/.test(message);
  if (!network && !stylesheet) return error;
  return new Error("Не удалось загрузить базу знаний. Это действие не изменило ваши дела. Проверьте соединение и откройте базу знаний ещё раз.", {cause:error});
}
