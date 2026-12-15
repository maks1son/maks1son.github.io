import { workspaceStorage } from "./storage.js";
import { pi, Ke } from "./activity.js";

function getAppraiserProfileOverrides() {
  try {
    if (Ke()) {
      const t = workspaceStorage().getItem(pi);
      if (t) {
        const e = JSON.parse(t);
        if (e && typeof e == "object" && !Array.isArray(e)) return e;
      }
    }
  } catch (t) {
    console.error("Error loading appraiser profiles:", t);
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
