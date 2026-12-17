import { workspaceStorage } from "./storage.js";
import { pi, Ke } from "./activity.js";
import { samaraDay } from "./orders-time.js";
import { readSignerRegistry, signerOptions } from "./signer-model.js";

function getAppraiserProfileOverrides() {
  try {
    if (Ke()) {
      const t = workspaceStorage().getItem(pi);
      if (t) {
        const e = JSON.parse(t);
        if (e && typeof e == "object" && !Array.isArray(e)) return e;
      }
    }
  } catch {
    // JSON errors can include parts of a personal record. Do not log them.
    console.error("Не удалось прочитать карточки оценщиков.");
  }
  return {};
}
const Yg = /^[А-Яа-яЁёA-Za-z-]+(?: [А-Яа-яЁёA-Za-z-]+)+$/u;
function Xg(t, e) {
  const [a, n] = e.split(" ");
  return {
    id: t,
    name: e,
    shortName: a + " " + n,
    initials: (n[0] + a[0]).toUpperCase(),
    role: "appraiser",
    roleLabel: "Оценщик",
    education: []
  };
}

export { getAppraiserProfileOverrides, Yg, Xg };

// Project the current name and profile onto existing staff rows, never create a
// second roster. This is a directory view only. Report selection always uses
// the case's own signing/report/valuation date and a detached snapshot.
export function directoryProfiles(staff, date = samaraDay()) {
  let registry;
  try { registry = readSignerRegistry(); }
  catch { return staff; } // Keep the rest of the app usable for recovery.
  return staff.map(entry => {
    const active = signerOptions(registry,entry.id,date).selected?.person;
    return active ? {...active,id:entry.id,role:entry.role,roleLabel:entry.roleLabel,
      initials:entry.initials,shortName:active.shortName || active.name} : entry;
  });
}
