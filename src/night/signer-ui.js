import "./signer-ui.css";
import { reportAppraiser, reportSnapshot } from "./quality.js";
import {
  readSignerRegistry, initialSignerSnapshot, signerOptions, organizationOptions, signerDate,
  signerReadiness, getSignerSnapshot, applySignerSnapshot
} from "./signer-model.js";
import { verifySignerFiles } from "./signer-files.js";
import { openSignerProfiles } from "./signer-ui-dialog.js";
import { esc, button, options, staffEntries, dateText, pageCount } from "./signer-ui-fields.js";
export { openSignerProfiles };

const manual = "__manual";
const say = (data, date) => date ? (data.signingDate ? "На дату подписания" : data.reportDate ?
  "На дату отчёта" : "На дату оценки") + " · " + dateText(date) : "Дата не указана";
const staffItems = staff => typeof staff === "function" ? staff() : staff || [];
const readOnlyRegistry = () => {
  try { return readSignerRegistry(); } catch { return null; }
};
function selectedId(snapshot, item, staff) {
  if (snapshot?.kind === "external") return manual;
  if (snapshot) return staff.some(person=>person.id === snapshot.personId) ? snapshot.personId : "";
  const profile = reportAppraiser(item,staff);
  return staff.some(person=>person.id === profile?.id) ? profile.id : "";
}
function signerOptionsHtml(staff,registry,id,snapshot,original) {
  const selectedName = snapshot?.person?.name || original;
  const entries = staffEntries(staff,registry,{keep:id}).map(([key,name,disabled]) =>
    [key,key === id && selectedName && selectedName !== staff.find(p=>p.id===key)?.name ? selectedName : name,disabled]);
  if (!id) entries.unshift(["",original || "Не указан",true]);
  entries.push([manual,id === manual && snapshot ? snapshot.person.name + " · вручную" : "Указать вручную"]);
  return options(entries,id);
}

export function renderSignerField({item,staff,canManage = false}) {
  const data = item.objectData;
  const saved = getSignerSnapshot(item);
  const people = staffItems(staff);
  const registry = readOnlyRegistry();
  const id = selectedId(saved,item,people);
  const assignee = people.find(p=>p.id === item.assignedTo);
  const ownerOptions = staffEntries(people,registry,{keep:item.assignedTo});
  if (!assignee) ownerOptions.unshift(["", item.assignedTo ? "Нет в штате" : "Не назначен",true]);
  const imported = data.importedAppraiser;
  return `<div class="sg-case" data-signer-field>
    <div class="sg-case-row">
      <div class="form-field">
        <div class="sg-choice-label"><label for="case-appraiser-select">Оценщик по делу</label>
          ${button("manual","Указать вручную","link", id===manual ? "hidden" : "")}</div>
        <select id="case-appraiser-select" name="appraiserId">
          ${signerOptionsHtml(people,registry,id,saved,reportSnapshot(item)?.name || data.appraiser)}
        </select>
      </div>
      <div class="form-field">
        <label for="sg-signed">Дата подписания</label>
        <input id="sg-signed" type="date" name="signingDate" value="${esc(data.signingDate)}">
      </div>
      <div class="form-field">
        <label${canManage ? ' for="sg-assignee"' : ""}>Исполнитель</label>
        ${canManage ? `<select id="sg-assignee" name="assignedTo">${options(ownerOptions,assignee?.id || "")}</select>` :
          `<span class="sg-readonly">${esc(assignee?.name || (item.assignedTo ? "Нет в штате" : "Не назначен"))}</span>`}
      </div>
    </div>
    <input type="hidden" name="signerSelection" aria-label="Реквизиты оценщика" value="${esc(saved ? JSON.stringify(saved) : "")}">
    <div class="sg-case-footer">
      <div class="sg-status" data-sg-status aria-live="polite"></div>
      <div class="sg-actions">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-edit-appraiser-profile">
          <i data-lucide="user-check"></i>Реквизиты оценщика
        </button>
      </div>
    </div>
    <small data-imported-appraiser${imported ? "" : " hidden"}>${imported ? esc("В документе: " + imported + ". Сверьте подписанта.") : ""}</small>
  </div>`;
}

// A choice is transactional: the selector is restored until the user has seen
// the edition and the copies and confirmed them. The case itself is saved only
// by the host object form. An unconfirmed choice never changes the assignee.
export function mountSignerField(form, config) {
  const root = form?.querySelector("[data-signer-field]");
  if (!root) return null;
  const {item,creating,toast} = config;
  const original = getSignerSnapshot(item);
  const people = () => staffItems(config.staff);
  const select = root.querySelector("#case-appraiser-select");
  const field = form.elements.namedItem("signerSelection");
  const status = root.querySelector("[data-sg-status]");
  const manualAction = root.querySelector('[data-sg="manual"]');
  const dateData = () => Object.fromEntries(["signingDate","reportDate","valuationDate"]
    .map(key => [key,form.elements.namedItem(key)?.value || ""]));
  const stored = () => {
    if (!field.value) return null;
    try {
      const result = getSignerSnapshot({signerSnapshot:JSON.parse(field.value)});
      if (result) return result;
    } catch { /* Show one actionable warning, never mutate the historical case. */ }
    throw new Error("Не удалось прочитать выбор из черновика. Сверьте оценщика заново.");
  };
  let automatic = null, external = null, verification, showProblem = "";
  let initialId = selectedId(original,item,people());
  const posted = () => stored() || (creating ? automatic : null);
  function refreshDefault() {
    if (!creating || field.value || !initialId || initialId === manual) return;
    try {
      automatic = initialSignerSnapshot({...item.objectData,...dateData(),appraiserId:initialId},people(),readSignerRegistry());
      showProblem = "";
    } catch (error) { automatic = null; showProblem = error.message; }
  }
  function sync(value,registry) {
    const id = selectedId(value,item,people());
    select.innerHTML = signerOptionsHtml(people(),registry,id,value,reportSnapshot(item)?.name || item.objectData.appraiser);
    select.dispatchEvent(new Event("change")); // Synchronise the host's custom select only.
    manualAction.hidden = id === manual;
    return id;
  }
  function render() {
    verification?.abort();
    const signal = (verification = new AbortController()).signal;
    const registry = readOnlyRegistry();
    const dates = dateData(), date = signerDate(dates);
    let value;
    try { value = posted(); }
    catch (e) { status.innerHTML = `<span class="sg-problem">${esc(e.message)}</span>`; return; }
    const id = sync(value,registry);
    if (value?.kind === "external") external = value;
    const person = signerOptions(registry,id,date);
    const org = organizationOptions(registry,date);
    const legacy = !value && !item.objectData.signerSnapshot ? reportSnapshot(item) : null;
    const hasUpdate = value && value.kind !== "external" && !!(person.selected && person.selected.id !== value.personRevisionId ||
      org.selected && org.selected.id !== value.organizationRevisionId);
    const outdated = value && value.referenceDate !== date;
    const docs = value?.documents?.filter(d=>d.included) || [];
    const {ready,warnings,errors} = signerReadiness(value,{date,warningDays:registry?.warningDays});
    const metadata = value?.kind === "external" ? "Только в этом деле" : value?.revisionNumber ?
      `Редакция № ${value.revisionNumber}${value.validFrom ? " с " + dateText(value.validFrom) : value.revisionCreatedAt ?
        " от " + dateText(value.revisionCreatedAt) : ""}` : value?.kind === "legacy" || legacy ? "Реквизиты из старого дела" :
        value && docs.length ? "Без редакции" : "";
    const badge = !registry ? "Не удалось прочитать справочник" :
      showProblem || (legacy ? "Копии не сохранены" : !value && person.ambiguous ? "Несколько редакций на дату" :
      !value && !creating ? "Подписант не сверен" : !id && !value ? "Не выбран оценщик" :
      outdated ? "Дата дела изменилась" : !docs.length ? "Нет копий для приложения № 1" :
      ready ? "Проверяем копии…" : errors[0]?.toLowerCase().includes("диплом") ? "Нет диплома" : "Проверьте комплект");
    const helper = !value || outdated ? button("review",id || value ? "Сверить" : "Выбрать") :
      hasUpdate ? button("current","Доступно обновление") : (!docs.some(d=>d.type==="diploma")) && config.canManage && value.kind === "staff" && !!id ?
      button("documents","Добавить диплом") : "";
    status.innerHTML = `${metadata ? `<span>${esc(metadata)}</span>` : ""}
      <span data-sg-readiness class="${ready ? "" : "sg-flag"}">${esc(badge)}</span>${helper}
      <small>${esc(say(dates,date))}</small>`;
    if (ready && docs.length && registry) {
      const node = status.querySelector("[data-sg-readiness]");
      verifySignerFiles(docs,{signal}).then(({ok,issues})=>{
        if (!node.isConnected || signal.aborted) return;
        const timeWarning = warnings.find(m=>/срок|ист[её]к|ещё не|архивн|не действует/i.test(m));
        node.className = ok && !timeWarning ? "sg-positive" : "sg-flag";
        node.textContent = !ok ? "Копии недоступны" : timeWarning ? "Сверьте сроки" : `Комплект готов · ${pageCount(docs)} стр.`;
        if (!ok || timeWarning) node.insertAdjacentHTML("afterend",button("documents","Проверить"));
        if (!ok) node.title=issues[0]?.message || "";
      }).catch(()=>{ if (!signal.aborted) node.textContent = "Проверьте копии"; });
    }
  }
  function open(choice,action = "review",fromValidation = false) {
    if (!form.isConnected || document.querySelector("#modal-dialog[open]")) return;
    // The host may replace this form when an in-flight object save finishes.
    // Validation redirects are different: apply() aborts that very save.
    if (!fromValidation && config.canOpen?.() === false) {
      toast?.("Дождитесь сохранения карточки и повторите выбор подписанта.");
      return;
    }
    let current;
    try { current = posted(); } catch { current = original; }
    const id = choice || selectedId(current,item,people()) || current?.personId || "";
    const useExternal = id === manual || (current?.kind === "external" && id === current.personId);
    openSignerProfiles({
      ...config, personId:useExternal ? manual : id,
      current, date:signerDate(dateData()), dateLabel:say(dateData(),signerDate(dateData())),
      external, initialAction:action, legacy:!current && !item.objectData.signerSnapshot ? reportSnapshot(item) : null,
      onSaved:render, onChoose:value=>{
        if (!form.isConnected) throw new Error("Форма уже изменилась. Откройте дело снова.");
        if (!getSignerSnapshot({signerSnapshot:value})) throw new Error("Проверьте выбранные реквизиты.");
        if (current?.kind === "external") external = current;
        field.value = JSON.stringify(value);
        field.dispatchEvent(new Event("input",{bubbles:true}));
        field.dispatchEvent(new Event("change",{bubbles:true}));
        toast?.(creating ? "Подписант выбран. Завершите создание дела." : "Подписант выбран. Сохраните изменения дела.");
      }
    });
  }
  select.addEventListener("input",e=>e.stopPropagation());
  select.addEventListener("change",e=>{
    if (!e.bubbles) return;
    e.stopPropagation();
    const id = select.value;
    render();
    if (id) queueMicrotask(()=>open(id,"switch"));
  });
  field.addEventListener("input",render);
  root.addEventListener("click",e=>{
    const trigger=e.target.closest("button[data-sg],#btn-edit-appraiser-profile");
    if (!trigger) return;
    const action=trigger.dataset.sg || "review";
    open(action === "manual" ? manual : "",action);
  });
  for (const key of ["signingDate","reportDate","valuationDate"]) {
    const input=form.elements.namedItem(key);
    const update=()=>{refreshDefault(); render();};
    input?.addEventListener("change",update);
    input?.addEventListener("input",update);
  }
  refreshDefault();
  render();
  return {
    apply(data) {
      try {
        const value = posted();
        const date = signerDate({...data,...dateData()});
        if (value && field.value && date !== value.referenceDate &&
            (creating || !original || field.value !== JSON.stringify(original))) {
          toast?.("Дата изменилась. Сверьте редакцию оценщика и подтвердите её для новой даты.");
          open("","review",true); return false;
        }
        if (dateData().signingDate) data.signingDate = dateData().signingDate;
        else delete data.signingDate;
        if (value && (creating || field.value !== (original ? JSON.stringify(original) : ""))) applySignerSnapshot(data,value);
        if (creating && !value) {
          toast?.("Сначала выберите редакцию оценщика или укажите его вручную.");
          open("","review",true); return false;
        }
        return true;
      } catch (error) { toast?.(error.message); return false; }
    }
  };
}
