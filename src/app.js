import { mapBinding, mapStamp, outdatedPlan, checkPlanVersions } from './map/binding.js';
import { caseReferences, captureReport, archiveReport, reportVersions, readVersion, versionZip, deleteVersions } from './versions.js';
import { captureRole, animateRole, rollNumber } from './motion.js';
import { bindDealImport } from './dealImport.js';
import { workMetrics } from './workMetrics.js';
import { createIcons, icons } from 'lucide';
import {
  calculateValuation,
  calculateAnalogAudit,
  calculateFloorAdjustment,
  calculateFinishAdjustment,
  calculateWallAdjustment,
  calculateAreaAdjustment,
  sumSharesFraction,
  getRemainingShareFraction,
  evaluateCaseQuality,
  TEAM_MEMBERS,
  DEFAULT_INFRA,
  money,
  moneyWithCents,
  moneyPerSqm,
  sqm,
  percent,
  weightFmt,
  createNewCase,
  defaultAnalogs,
  calculatePrimaryMarketStats,
  buildDistrictStats,
  buildMarketSeries,
  extractCityFromAddress,
  buildCityOptions,
  extractAppraiserSnapshot,
  diffAppraiserSnapshots,
  resolveCaseAppraiserProfile,
} from './model.js';
import {
  getStoredCases,
  saveCases,
  getActiveCaseId,
  setActiveCaseId,
  findCaseById,
  updateCase,
  deleteCaseById,
  resetAllCases,
  toggleCasePin,
  getCurrentProfile,
  setCurrentProfile,
  exampleActivity, isExample, getActivityStore,
  logActivityEvent,
  recordTimeTick,
  toLocalDateStr,
  getResolvedTeamMembers,
  getResolvedAppraiserProfile,
  saveAppraiserProfileOverride, addLocalAppraiser, loadLocalMembers,
  getPeriodicRefs,
  savePeriodicRefs,
  resetPeriodicRefs,
  createWorkspaceBackup,
  restoreWorkspaceBackup,
  getUserSettings,
  saveUserSettings,
  resetUserSettings,
  STORAGE_KEYS,
} from './storage.js';
import {
  parseBackup,
  buildCaseTransferPackage,
  parseCaseTransferPackage,
  mergeTransferredCase,
} from './backup.js';
import {
  listAttachments,
  addAttachments,
  deleteAttachment,
  deleteAttachmentsForCase,
  clearAllAttachments,
  getReportAttachments,
  summarizeAttachments,
  formatBytes,
} from './attachments.js';
import {
  exportApartmentReport,
  REPORT_TEXT_GROUPS,
  buildReportTextDrafts,
} from './report.js';
import { exportCalculationExcel } from './excel.js';
import { exportCaseZipBundle } from './bundle.js';
import { renderPrintableReport } from './print.js';
import {
  extractListingData,
  parseListingFile,
  parseEgrnDocument,
  parseEgrnFile,
  checkAnalogComparability,
  detectDocumentConflicts, applyDocumentFields, recordManualChanges, readableValue,
} from './extractors.js';
import {
  buildMarketplaceSearchUrls,
  scoreAllAnalogs,
  selectBestAnalogs,
  parseBulkListings,
} from './analogMatcher.js';
import { enhanceAllCustomControls, closeAllCustomPopovers } from './controls.js';
import '@fontsource-variable/onest';
import '@fontsource-variable/golos-text';
import '@fontsource-variable/inter';
import '@fontsource-variable/lora';
import '@fontsource-variable/nunito';
import '@fontsource-variable/roboto-condensed';
import '@fontsource-variable/jetbrains-mono';
import './styles.css';
import './mobile.css';
import './work.css';
import { renderModes, bindAdjustmentPreview } from './map/case-modes.js';
import { bindSplit, renderSplit } from './map/split.js';
import './map/workspace.css';

function showEnhancedModal(dialog) {
  closeAllCustomPopovers();
  enhanceAllCustomControls(dialog);
  if (typeof createIcons === 'function') createIcons({ icons, root: dialog });
  dialog.addEventListener('close', () => closeAllCustomPopovers(), { once: true });
  dialog.showModal();
}

// State
const NAV_STATE_KEY = 'rosocenka_nav_state_v1';
const VALID_VIEWS = new Set(['dashboard', 'cabinet', 'map', 'case', 'control', 'productivity', 'settings']);
const VALID_TABS = new Set(['object', 'analogs', 'calculation', 'report']);
const VALID_REPORT_SUBVIEWS = new Set(['overview', 'editor']);

function loadSavedNavState() {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(NAV_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function persistNavState() {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(NAV_STATE_KEY, JSON.stringify({
      view: currentView,
      tab: activeTab,
      mapMode,
      caseId: activeCaseId,
      reportSubView,
      filterStatus,
    }));
  } catch { /* ignore */ }
}

const savedNav = loadSavedNavState();
loadLocalMembers();
let cases = getStoredCases();
let activeCaseId = (savedNav?.caseId && findCaseById(cases, savedNav.caseId) ? savedNav.caseId : null)
  || getActiveCaseId()
  || (cases[0] ? cases[0].id : null);
let lastSavedAt = null;
let saveErrorMsg = null;
let currentView = (savedNav?.view && VALID_VIEWS.has(savedNav.view)) ? savedNav.view : 'dashboard';
if (currentView === 'case' && !findCaseById(cases, activeCaseId)) {
  currentView = 'dashboard';
}
let activeTab = (savedNav?.tab && VALID_TABS.has(savedNav.tab)) ? savedNav.tab : 'object';
let expandedAuditIds = new Set();
let analogCityFilter = 'all'; // 'all' | 'Тольятти' | 'Самара' | 'Сызрань'
let analogStatusFilter = 'all'; // 'all' | 'selected' | 'primary'
let dashTableFilter = 'all'; // 'all' | 'pinned' | 'В работе' | 'Готов' | 'Черновик'
let dashChartView = 'chart'; // 'chart' | 'table'
let dashDateFrom = `${new Date().getFullYear()}-01-01`;
let dashDateTo = toLocalDateStr(new Date());
let userSettings = getUserSettings();
let reportSubView = (savedNav?.reportSubView && VALID_REPORT_SUBVIEWS.has(savedNav.reportSubView)) ? savedNav.reportSubView : 'overview';
let rteActiveGroup = 'all';     // 'all' | 'location' | 'market' | 'adjustments' | 'summary' | 'refs'
let rteOnlyEdited = false;
let lastRenderedView = null;
let lastRenderedTab = null;

function applyUserSettings(settings = userSettings) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const isDark = settings.theme === 'dark';
  root.dataset.theme = isDark ? 'dark' : 'light';
  root.dataset.fontFamily = settings.fontFamily || 'golos';
  root.dataset.fontSize = settings.fontSize || 'large';
  root.dataset.contrast = settings.highContrast ? 'high' : 'normal';
  root.dataset.density = settings.tableDensity || 'comfortable';
  const metaTheme = document.getElementById('meta-theme-color');
  if (metaTheme) {
    metaTheme.setAttribute('content', isDark ? '#0f172a' : '#1e40af');
  }
}
applyUserSettings();

// Temporary Profile & Control Zone State
let currentProfile = getCurrentProfile();
let controlPeriod = 'today'; // 'today' | 'week' | 'month' | 'custom'
let controlDateFrom = toLocalDateStr(new Date());
let controlDateTo = toLocalDateStr(new Date());
const selectedStaff = new Set();
const includesStaff = id => !selectedStaff.size || selectedStaff.has(id);
let examples = false;
let staffExpanded = false;
let staffGroupMode = false;
function analyticsStore() {
  if (examples) return exampleActivity();
  const store = getActivityStore();
  return { ...store, events: store.events.filter(e => !isExample(e.caseId)) };
}
function exampleSwitch() {
  return `<button type="button" class="sample-switch" data-examples aria-pressed="${examples}">${icon('layers')} ${examples ? 'Примеры · к рабочим делам' : 'Примеры'}</button>`;
}
let prodScope = 'mine'; // 'mine' | 'all'
let lastUserInteractionAt = Date.now();

// URL Query routing for direct tab/view access & screenshots
if (typeof window !== 'undefined' && window.location) {
  try {
    const urlParams = new URLSearchParams(window.location.search);
    if (VALID_VIEWS.has(urlParams.get('view'))) currentView = urlParams.get('view');
    if (VALID_TABS.has(urlParams.get('tab'))) activeTab = urlParams.get('tab');
    if (urlParams.get('case')) {
      activeCaseId = urlParams.get('case');
      setActiveCaseId(activeCaseId);
    }
  } catch (e) {}
}
let filterStatus = (typeof savedNav?.filterStatus === 'string' && savedNav.filterStatus) ? savedNav.filterStatus : 'all';
let searchQuery = '';
let scrollObserver = null;
let isSidebarHovered = false;
let isSidebarPinned = typeof localStorage !== 'undefined' && localStorage.getItem('rosocenka_sidebar_pinned') === 'true';
let isMobileDrawerOpen = false;

function isMobileViewport() {
  return typeof window !== 'undefined' && window.innerWidth <= 900;
}

function setMobileDrawerOpen(open) {
  isMobileDrawerOpen = Boolean(open);
  if (typeof document === 'undefined') return;
  const sidebar = document.getElementById('app-sidebar');
  const backdrop = document.getElementById('mobile-sidebar-backdrop');
  if (sidebar) sidebar.classList.toggle('is-mobile-open', isMobileDrawerOpen);
  if (backdrop) backdrop.classList.toggle('is-open', isMobileDrawerOpen);
  document.body.classList.toggle('mobile-drawer-lock', isMobileDrawerOpen);
}

function closeMobileDrawer() {
  if (isMobileDrawerOpen) setMobileDrawerOpen(false);
}

function escAttr(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function safeHttpUrl(raw) {
  const s = String(raw || '').trim();
  return /^https?:\/\/.+/i.test(s) ? s : '';
}

function formatSavedTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// Glass Design System State
let glassSettings = {
  blur: 22,
  opacity: 0.35,
  saturation: 1.25,
  edge: 0.65,
  tint: '#ffffff',
};
let isGlassDrawerOpen = false;
let chartPeriod = 'month'; // 'week' | 'month' | 'year'

function applyGlassSettings() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--gw-blur', `${glassSettings.blur}px`);
  root.style.setProperty('--gw-opacity', glassSettings.opacity);
  root.style.setProperty('--gw-saturation', glassSettings.saturation);
  root.style.setProperty('--gw-edge', glassSettings.edge);
  root.style.setProperty('--gw-tint', glassSettings.tint);
}
applyGlassSettings();

const icon = name => `<i data-lucide="${name}"></i>`;
const CLOSE_ICON_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;

function renderRusocenkaCheckbox({ attrs = '', checked = false, title = '', asSpan = false } = {}) {
  const tag = asSpan ? 'span' : 'label';
  const titleAttr = title ? ` title="${title}"` : '';
  return `
    <${tag} class="ro-checkbox"${titleAttr}>
      <input type="checkbox" ${attrs} ${checked ? 'checked' : ''}>
      <span class="ro-checkbox-visual" aria-hidden="true">
        <svg viewBox="0 0 20 20" fill="none">
          <path class="ro-cb-check" pathLength="1" d="M5.2 10.3L8.4 13.5L14.8 6.8" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </span>
    </${tag}>
  `;
}

function renderInfoBadge(text) {
  return `
    <span class="info-tip-wrap">
      <button type="button" class="info-tip-btn" aria-label="Пояснение">${icon('info')}</button>
      <span class="info-tip-popover" role="tooltip">${text}</span>
    </span>
  `;
}

let toastHideTimer = null;
let toastPopoverTimer = null;
function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  if (toastHideTimer) clearTimeout(toastHideTimer);
  if (toastPopoverTimer) clearTimeout(toastPopoverTimer);
  try {
    if (typeof el.showPopover === 'function') el.showPopover();
  } catch { /* fallback if popover is unavailable */ }
  el.classList.add('visible');
  toastHideTimer = setTimeout(() => {
    el.classList.remove('visible');
    toastPopoverTimer = setTimeout(() => {
      try {
        if (typeof el.hidePopover === 'function' && el.matches(':popover-open')) {
          el.hidePopover();
        }
      } catch { /* ignore */ }
    }, 220);
  }, 3500);
}

function getActiveCase() {
  return findCaseById(cases, activeCaseId) || cases[0] || null;
}

const reducedMotion = () => typeof window !== 'undefined'
  && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Один CSS-переход на навигацию. Снимок документа повторно запускал вход страницы.
function transitionRender(actionFn) {
  actionFn();
  render();
}

function openCase(id) {
  activeCaseId = id;
  setActiveCaseId(id);
  currentView = 'case';
  activeTab = 'object';
  render();
}

// Список дел и обычная таблица не загружают ни движок, ни городской индекс.
let mapMode = ['case', 'split'].includes(savedNav?.mapMode) ? savedNav.mapMode : 'table';
const mapPlaceholder = '<div data-map-root><p class="pm-map-loading" role="status">Открываем карту…</p></div>';
let mapFrame = null;
let mapCalculation = null;
let focusSubject = false;

function switchMapMode(next, focus = false) {
  if (!['table', 'case', 'split'].includes(next) || !getActiveCase()) return;
  if (next !== 'table') {
    analogStatusFilter = 'all';
    analogCityFilter = 'all';
  }
  mapMode = next;
  currentView = 'case';
  activeTab = 'analogs';
  focusSubject = focus;
  render();
  document.querySelector('[data-map-mode][aria-pressed=true]')?.focus({ preventScroll: true });
}

function mapData() {
  const activeCase = currentView === 'map' ? null : getActiveCase();
  return { cases, activeCase, mode: activeCase ? mapMode : 'city', calculation: activeCase ? mapCalculation : null };
}

// Изменение из карты не подменяет исходное дело при переполнении localStorage.
function saveMapChange(caseId, edit, action) {
  const original = findCaseById(cases, caseId);
  if (!original) return false;
  const copy = structuredClone(original);
  if (edit(copy) === false) return false;
  if (action === 'environment') recordManualChanges(original.objectData, copy.objectData, getActiveMember().name);
  copy.updatedAt = new Date().toISOString();
  const next = cases.map(c => c === original ? copy : c);
  if (!saveCases(next).ok) return false;
  cases = next;
  if (action === 'copy') render({ animate: false });
  else mapFrame?.instance?.update(mapData());
  return true;
}

function attachMap(container) {
  const host = container.querySelector('[data-map-root]');
  mapFrame?.unbindSplit?.();
  const key = currentView === 'map' ? 'city' : 'case:' + getActiveCase()?.id;
  if (mapFrame && (!host || mapFrame.key !== key)) {
    mapFrame.instance?.destroy();
    mapFrame = null;
  }
  if (!host) return;
  const unbindSplit = bindSplit(host.closest('.pm-workspace'));
  if (mapFrame) {
    mapFrame.unbindSplit = unbindSplit;
    host.replaceWith(mapFrame.host);
    mapFrame.instance?.update(mapData());
    if (focusSubject && mapFrame.instance) {
      mapFrame.instance.home();
      focusSubject = false;
    }
    return;
  }
  const frame = mapFrame = { host, key, unbindSplit };
  import('./map/controller.js').then(({ createMap }) => {
    if (mapFrame !== frame) return;
    frame.instance = createMap(host, mapData(), {
      openCase, editAnalog: openEditAnalogModal, toggle: setAnalogSelection, save: saveMapChange, notify: toast,
      back() {
        if (currentView === 'map') transitionRender(() => { currentView = 'cabinet'; });
        else switchMapMode('table');
      },
    }, { focusSubject });
    focusSubject = false;
  }).catch(() => {
    if (mapFrame !== frame) return;
    frame.unbindSplit?.();
    mapFrame = null;
    host.innerHTML = '<div class="notice">Не удалось загрузить карту. Данные дела доступны в таблице. <button class="btn btn-secondary btn-sm" type="button">Повторить</button></div>';
    host.querySelector('button').onclick = () => render({ animate: false });
  });
}

function renderAnalogWorkspace(activeCase, res) {
  mapCalculation = res;
  const modes = renderModes(mapMode);
  if (mapMode === 'table') return modes + renderTabAnalogs(activeCase, res);
  const table = mapMode === 'split' ? renderSplit(activeCase.analogs || [], escAttr, renderRusocenkaCheckbox) : '';
  return modes + '<div class="pm-workspace" data-mode="' + mapMode + '">' + mapPlaceholder + table + '</div>';
}

function selectAnalogRow(id) {
  if (mapMode === 'split') mapFrame?.instance?.selectAnalog(id);
  else openAnalogCard(id);
}

function setupSidebarEvents(sidebar) {
  function syncExpansion(hovered) {
    isSidebarHovered = hovered && !isMobileViewport();
    sidebar.classList.toggle('is-expanded', isSidebarPinned || isSidebarHovered);
  }
  sidebar.addEventListener('mouseenter', () => syncExpansion(true));
  sidebar.addEventListener('mouseleave', () => syncExpansion(false));

  // Свайп влево по мобильной шторке закрывает её
  let touchStartX = null;
  let touchStartY = null;
  sidebar.addEventListener('touchstart', e => {
    if (!isMobileDrawerOpen || !e.touches?.length) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  }, { passive: true });
  sidebar.addEventListener('touchend', e => {
    if (touchStartX === null || !e.changedTouches?.length) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = Math.abs(e.changedTouches[0].clientY - touchStartY);
    touchStartX = null;
    touchStartY = null;
    if (dx < -55 && dy < 70) {
      closeMobileDrawer();
    }
  }, { passive: true });

  window.matchMedia('(max-width: 900px)').addEventListener('change', () => {
    syncExpansion(sidebar.matches(':hover'));
    if (!isMobileViewport() && isMobileDrawerOpen) {
      setMobileDrawerOpen(false);
    }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && isMobileDrawerOpen) {
      closeMobileDrawer();
    }
  });
}

/**
 * HTML содержимое боковой панели
 */
function getActiveMember() {
  return TEAM_MEMBERS.find(m => m.id === currentProfile.employeeId) || TEAM_MEMBERS[0];
}

function formatDurationShort(sec) {
  if (sec > 0 && sec < 60) return 'до 1 мин';
  const s = Math.max(0, Math.round(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}ч ${m}м`;
  return `${m}м`;
}

function renderSidebarContent(activeCase) {
  const member = getActiveMember();
  const isManager = currentProfile.role === 'manager';
  const appraisers = TEAM_MEMBERS.filter(m => m.role === 'appraiser');
  const todayStr = toLocalDateStr(new Date());
  const actStore = getActivityStore();
  const todayTime = actStore.timeByDayEmp?.[todayStr]?.[member.id] || { activeSec: 0, idleSec: 0 };

  return `
    <div class="sidebar-header">
      <img class="brand-emblem-img" src="/images/rusocenka-emblem.png" alt="РусОценка">
      <div class="brand-title">
        <strong>РУСОЦЕНКА</strong>
      </div>
      <button type="button" class="btn-sidebar-pin ${isSidebarPinned ? 'pinned' : ''}" id="btn-sidebar-pin" title="${isSidebarPinned ? 'Открепить боковую панель' : 'Закрепить боковую панель'}">
        ${icon(isSidebarPinned ? 'pin-off' : 'pin')}
      </button>
      <button type="button" class="btn-mobile-drawer-close" id="btn-mobile-drawer-close" aria-label="Закрыть меню">
        ${icon('x')}
      </button>
    </div>

    <div class="sidebar-cta">
      <button class="btn-create-case" id="btn-create-case-sidebar" title="Создать новый отчёт">
        ${icon('plus')} <span class="nav-label">Новый отчёт</span>
      </button>
    </div>

    <nav class="sidebar-nav">
      <button class="nav-item ${currentView === 'dashboard' ? 'active' : ''}" data-nav="dashboard" title="Главная">
        <span class="nav-icon">${icon('layout-dashboard')}</span>
        <span class="nav-label">Главная</span>
      </button>

      <button type="button" class="nav-item ${currentView === 'cabinet' ? 'active' : ''}" data-nav="all-cases" title="Мои дела">
        <span class="nav-icon">${icon('folder')}</span>
        <span class="nav-label">Мои дела</span>
      </button>

      <button type="button" class="nav-item ${currentView === 'map' ? 'active' : ''}" data-nav="map" title="Карта">
        <span class="nav-icon">${icon('map')}</span>
        <span class="nav-label">Карта</span>
      </button>

      <button type="button" class="nav-item ${currentView === 'productivity' ? 'active' : ''}" data-nav="productivity" title="Моя работа">
        <span class="nav-icon">${icon('briefcase')}</span>
        <span class="nav-label">Моя работа</span>
      </button>

      ${isManager ? `
        <button type="button" class="nav-item ${currentView === 'control' ? 'active' : ''}" data-nav="control" title="Контроль команды">
          <span class="nav-icon">${icon('shield-check')}</span>
          <span class="nav-label">Контроль команды</span>
        </button>
      ` : ''}

      ${activeCase ? `
        <div class="sidebar-divider"></div>
        <button class="nav-item ${currentView === 'case' && activeTab === 'object' ? 'active' : ''}" data-tab="object" title="Объект оценки">
          <span class="nav-icon">${icon('home')}</span>
          <span class="nav-label">Объект оценки</span>
        </button>
        <button class="nav-item ${currentView === 'case' && activeTab === 'analogs' ? 'active' : ''}" data-tab="analogs" title="Аналоги и поправки">
          <span class="nav-icon">${icon('layers')}</span>
          <span class="nav-label">Аналоги и поправки</span>
        </button>
        <button class="nav-item ${currentView === 'case' && activeTab === 'calculation' ? 'active' : ''}" data-tab="calculation" title="Расчёт и доли">
          <span class="nav-icon">${icon('calculator')}</span>
          <span class="nav-label">Расчёт и доли</span>
        </button>
        <button class="nav-item ${currentView === 'case' && activeTab === 'report' ? 'active' : ''}" data-tab="report" title="Готовый документ">
          <span class="nav-icon">${icon('file-text')}</span>
          <span class="nav-label">Готовый документ</span>
        </button>
      ` : ''}

      <div class="sidebar-divider"></div>
      <button class="nav-item ${currentView === 'settings' ? 'active' : ''}" data-nav="settings" title="Настройки">
        <span class="nav-icon">${icon('settings')}</span>
        <span class="nav-label">Настройки</span>
      </button>
    </nav>

    <!-- Временный переключатель профиля: Руководитель / Оценщик -->
    <div class="sidebar-role-box">
      ${!isManager ? `
        <select id="sidebar-emp-select" class="sidebar-emp-select" title="Выбрать сотрудника">
          ${appraisers.map(m => `<option value="${m.id}" ${m.id === member.id ? 'selected' : ''}>${m.shortName}</option>`).join('')}
        </select>
      ` : ''}
      <div class="role-toggle-pills">
        <button type="button" class="role-pill ${isManager ? 'active' : ''}" data-role-switch="manager" aria-pressed="${isManager}" title="Режим руководителя (Анна)">
          <span class="role-indicator" aria-hidden="true"></span>Руководитель
        </button>
        <button type="button" class="role-pill ${!isManager ? 'active' : ''}" data-role-switch="appraiser" aria-pressed="${!isManager}" title="Режим оценщика">
          <span class="role-indicator" aria-hidden="true"></span>Оценщик
        </button>
      </div>
      <!-- Минималистичный переключатель темы -->
      <div class="sidebar-theme-wrap">
        <button type="button" class="theme-pill-toggle ${userSettings.theme === 'dark' ? 'is-dark' : ''}" id="btn-sidebar-theme-toggle" role="switch" aria-checked="${userSettings.theme === 'dark' ? 'true' : 'false'}" title="${userSettings.theme === 'dark' ? 'Переключить на светлую тему' : 'Переключить на тёмную тему'}">
          <span class="theme-pill-track">
            <span class="theme-pill-thumb"></span>
            <span class="theme-pill-opt sun" aria-hidden="true">${icon('sun')}</span>
            <span class="theme-pill-opt moon" aria-hidden="true">${icon('moon')}</span>
          </span>
          <span class="theme-pill-label">${userSettings.theme === 'dark' ? 'Тёмная' : 'Светлая'}</span>
        </button>
      </div>

      <div class="sidebar-profile" title="${member.name} · ${isManager ? 'Руководитель' : 'Оценщик'}">
        <div class="profile-avatar">${member.initials}</div>
        <div class="profile-info">
          <span class="profile-name">${member.shortName}</span>
          <span class="profile-role" id="sidebar-live-time">
            ${isManager ? 'Руководитель' : 'Оценщик'} · ${formatDurationShort(todayTime.activeSec)}
          </span>
        </div>
      </div>
    </div>
  `;
}

/**
 * Живая диаграмма динамики цен за 1 м² и портфеля оценки
 */
function buildSmoothMonotonePath(pts) {
  if (pts.length < 2) return '';
  const n = pts.length;
  const dx = [];
  const slope = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1][0] - pts[i][0]);
    slope.push((pts[i + 1][1] - pts[i][1]) / (dx[i] || 1));
  }
  const m = [slope[0]];
  for (let i = 1; i < n - 1; i++) {
    m.push(
      slope[i - 1] * slope[i] <= 0
        ? 0
        : (3 * (dx[i - 1] + dx[i])) /
            ((2 * dx[i] + dx[i - 1]) / slope[i - 1] + (dx[i] + 2 * dx[i - 1]) / slope[i])
    );
  }
  m.push(slope[n - 2]);
  let d = `M ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const h = dx[i] / 3;
    d += ` C ${(x0 + h).toFixed(2)} ${(y0 + m[i] * h).toFixed(2)}, ${(x1 - h).toFixed(2)} ${(y1 - m[i + 1] * h).toFixed(2)}, ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  }
  return d;
}

function renderSparklineSvg(values, strokeColor = '#0066cc', uid = 'sp') {
  const w = 78;
  const h = 32;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pts = values.map((v, i) => [
    (i / Math.max(1, values.length - 1)) * (w - 6) + 3,
    h - 4 - ((v - min) / (max - min || 1)) * (h - 8),
  ]);
  const d = buildSmoothMonotonePath(pts);
  const last = pts[pts.length - 1];
  return `
    <svg class="kpi-sparkline" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">
      <defs>
        <linearGradient id="spark-grad-${uid}" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stop-color="${strokeColor}" stop-opacity="0.16" />
          <stop offset="100%" stop-color="${strokeColor}" stop-opacity="0" />
        </linearGradient>
      </defs>
      <path d="${d} L ${last[0].toFixed(2)} ${h} L ${pts[0][0].toFixed(2)} ${h} Z" fill="url(#spark-grad-${uid})" />
      <path d="${d}" fill="none" stroke="${strokeColor}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.7" />
      <circle cx="${last[0].toFixed(2)}" cy="${last[1].toFixed(2)}" r="2.8" fill="${strokeColor}" stroke="#ffffff" stroke-width="1.5" />
    </svg>
  `;
}

function getDashboardMarketSeries(period) {
  return buildMarketSeries(cases, period, dashDateFrom, dashDateTo);
}

function getDashboardChartPoints(period) {
  return getDashboardMarketSeries(period).points;
}

function renderGlassChart(period) {
  const series = getDashboardMarketSeries(period);
  const points = series.points;

  if (!points.length) {
    return `
      <div style="padding: 28px 16px; text-align: center; color: var(--text-muted); font-size: 14px;">
        Нет выбранных аналогов за указанный период. Добавьте аналоги в дела — график построится автоматически.
      </div>
    `;
  }

  if (dashChartView === 'table') {
    return `
      <div class="dash-chart-table-wrap">
        <table class="dash-mini-table">
          <thead>
            <tr>
              <th>${series.mode === 'timeline' ? 'Дата / период' : 'Аналог'}</th>
              <th style="text-align: right;">Цена 1 м²</th>
              <th style="text-align: right;">Аналогов</th>
            </tr>
          </thead>
          <tbody>
            ${points.map(p => `
              <tr>
                <td>${escAttr(p.label)}</td>
                <td style="text-align: right; font-weight: 650;">${moneyPerSqm(p.price)}</td>
                <td style="text-align: right; color: var(--text-muted);">${p.count}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  const prices = points.map(p => p.price);
  const rawMin = Math.min(...prices);
  const rawMax = Math.max(...prices);
  const spread = Math.max(2000, rawMax - rawMin);
  const minPrice = Math.max(0, Math.floor((rawMin - spread * 0.25) / 1000) * 1000);
  const maxPrice = Math.ceil((rawMax + spread * 0.25) / 1000) * 1000;
  const priceSpan = Math.max(1000, maxPrice - minPrice);

  const width = 680;
  const height = 184;
  const padLeft = 14;
  const padRight = 14;
  const padTop = 26;
  const padBottom = 14;
  const usableW = width - padLeft - padRight;
  const usableH = height - padTop - padBottom;

  const getX = i => (points.length === 1 ? padLeft + usableW / 2 : padLeft + (i * usableW) / (points.length - 1));
  const getY = val => padTop + usableH - ((val - minPrice) / priceSpan) * usableH;

  const curPts = points.map((p, i) => [getX(i), getY(p.price)]);
  const lineD = buildSmoothMonotonePath(curPts);

  const baselineY = height - padBottom;
  const areaD = curPts.length >= 2
    ? `${lineD} L ${curPts[curPts.length - 1][0].toFixed(2)} ${baselineY} L ${curPts[0][0].toFixed(2)} ${baselineY} Z`
    : '';

  const activeIndex = points.length - 1;
  const activeCoord = curPts[activeIndex];
  const activePoint = points[activeIndex];
  const activePctX = ((activeCoord[0] / width) * 100).toFixed(2);
  const activePctY = ((activeCoord[1] / height) * 100).toFixed(2);

  const midPrice = Math.round((minPrice + maxPrice) / 2);
  const ticks = [maxPrice, midPrice, minPrice];

  return `
    <div class="gw-chart-wrap" data-chart-interactive="true">
      <div class="gw-chart-labels">
        ${ticks.map(t => `<span>${(t / 1000).toFixed(1).replace('.0', '')} тыс.</span>`).join('')}
      </div>
      <div class="gw-chart-canvas-wrap">
        <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">
          <defs>
            <linearGradient id="gw-chart-grad-${period}" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.16" />
              <stop offset="80%" stop-color="#3b82f6" stop-opacity="0.02" />
              <stop offset="100%" stop-color="#3b82f6" stop-opacity="0.0" />
            </linearGradient>
          </defs>

          ${ticks.map(t => {
            const ty = getY(t).toFixed(1);
            return `<line vector-effect="non-scaling-stroke" x1="0" y1="${ty}" x2="${width}" y2="${ty}" stroke="#e2e8f0" stroke-dasharray="3 4" stroke-width="1" />`;
          }).join('')}

          <line vector-effect="non-scaling-stroke" x1="${activeCoord[0].toFixed(1)}" y1="${padTop}" x2="${activeCoord[0].toFixed(1)}" y2="${baselineY}" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="3 3" id="chart-crosshair-line" />

          ${areaD ? `<path d="${areaD}" fill="url(#gw-chart-grad-${period})" />` : ''}
          ${curPts.length >= 2 ? `<path vector-effect="non-scaling-stroke" d="${lineD}" fill="none" stroke="#3b82f6" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />` : ''}
        </svg>

        ${curPts.map((c, idx) => {
          const px = ((c[0] / width) * 100).toFixed(2);
          const py = ((c[1] / height) * 100).toFixed(2);
          return `<span class="chart-html-dot ${idx === activeIndex ? 'active' : ''}" data-point-idx="${idx}" data-cx="${c[0].toFixed(1)}" data-px="${px}" data-py="${py}" style="left: ${px}%; top: ${py}%;"></span>`;
        }).join('')}

        <div class="gw-chart-pin-badge" id="chart-pin-badge" style="left: ${activePctX}%; top: ${activePctY}%;">
          ${activePoint.price.toLocaleString('ru-RU')} ₽
        </div>
      </div>
      <div class="gw-chart-months">
        ${points.map(p => `<span>${escAttr(p.label)}</span>`).join('')}
      </div>
    </div>
  `;
}

/**
 * Панель настроек стекла (Glass Appearance Adjuster)
 */
function renderGlassSettingsDrawer() {
  return '';
}

/**
 * Плавающий стеклянный док навигации внизу экрана
 */
function renderFloatingDock() {
  return '';
}

/**
 * HTML содержимое верхней панели
 */
function getMobileViewTitle(activeCase) {
  if (currentView === 'dashboard') return 'РусОценка';
  if (currentView === 'cabinet') return 'Мои дела';
  if (currentView === 'map') return 'Карта';
  if (currentView === 'control') return 'Контроль';
  if (currentView === 'productivity') return 'Моя работа';
  if (currentView === 'settings') return 'Настройки';
  return activeCase ? `Дело № ${activeCase.number}` : 'Дело';
}

function renderMobileBottomNav(activeCase) {
  const isManager = currentProfile.role === 'manager';
  if (currentView === 'case' && activeCase) {
    return `
      <button type="button" class="mobile-bnav-btn ${activeTab === 'object' ? 'active' : ''}" data-tab="object">
        ${icon('home')}
        <span>Объект</span>
      </button>
      <button type="button" class="mobile-bnav-btn ${activeTab === 'analogs' ? 'active' : ''}" data-tab="analogs">
        ${icon('layers')}
        <span>Аналоги</span>
      </button>
      <button type="button" class="mobile-bnav-btn ${activeTab === 'calculation' ? 'active' : ''}" data-tab="calculation">
        ${icon('calculator')}
        <span>Расчёт</span>
      </button>
      <button type="button" class="mobile-bnav-btn ${activeTab === 'report' ? 'active' : ''}" data-tab="report">
        ${icon('file-text')}
        <span>Отчёт</span>
      </button>
      <button type="button" class="mobile-bnav-btn" data-mobile-menu="toggle">
        ${icon('menu')}
        <span>Меню</span>
      </button>
    `;
  }

  return `
    <button type="button" class="mobile-bnav-btn ${currentView === 'dashboard' ? 'active' : ''}" data-nav="dashboard">
      ${icon('layout-dashboard')}
      <span>Главная</span>
    </button>
    <button type="button" class="mobile-bnav-btn ${currentView === 'cabinet' ? 'active' : ''}" data-nav="all-cases">
      ${icon('folder-open')}
      <span>Мои дела</span>
    </button>
    <button type="button" class="mobile-bnav-btn ${currentView === 'productivity' ? 'active' : ''}" data-nav="productivity">
      ${icon('briefcase')}
      <span>Моя работа</span>
    </button>
    <button type="button" class="mobile-bnav-btn mobile-bnav-create" data-mobile-action="new-case" aria-label="Создать дело">
      <span class="mobile-bnav-plus">${icon('plus')}</span>
      <span>Новое</span>
    </button>
    ${isManager ? `
      <button type="button" class="mobile-bnav-btn ${currentView === 'control' ? 'active' : ''}" data-nav="control">
        ${icon('bar-chart-3')}
        <span>Команда</span>
      </button>
    ` : ''}
    <button type="button" class="mobile-bnav-btn" data-mobile-menu="toggle">
      ${icon('menu')}
      <span>Меню</span>
    </button>
  `;
}

function renderTopbarContent(activeCase) {
  return `
    <div class="topbar-left">
      <button type="button" class="mobile-menu-btn" id="btn-mobile-menu" aria-label="Открыть меню">
        ${icon('menu')}
      </button>
      <div class="mobile-topbar-title">
        <strong>${escAttr(getMobileViewTitle(activeCase))}</strong>
        ${currentView === 'case' && activeCase ? `<span>${escAttr(activeCase.objectData.rooms)}-к. · ${sqm(activeCase.objectData.area)}</span>` : ''}
      </div>
      <div class="breadcrumb">
        ${currentView === 'dashboard' ? `
          <strong>Главная страница</strong>
        ` : currentView === 'cabinet' ? `
          <a href="#" id="crumb-dashboard">Главная</a>
          <span>/</span>
          <strong>Мои дела</strong>
        ` : currentView === 'map' ? `
          <a href="#" id="crumb-dashboard">Главная</a>
          <span>/</span>
          <strong>Карта Тольятти</strong>
        ` : currentView === 'control' ? `
          <a href="#" id="crumb-dashboard">Главная</a>
          <span>/</span>
          <strong>Зона управления и контроля</strong>
        ` : currentView === 'productivity' ? `
          <a href="#" id="crumb-dashboard">Главная</a>
          <span>/</span>
          <strong>Моя работа</strong>
        ` : currentView === 'settings' ? `
          <a href="#" id="crumb-dashboard">Главная</a>
          <span>/</span>
          <strong>Настройки</strong>
        ` : `
          <a href="#" id="crumb-dashboard">Главная</a>
          <span>/</span>
          <a href="#" id="crumb-cabinet">Мои дела</a>
          <span>/</span>
          <strong>Дело № ${activeCase ? escAttr(activeCase.number) : '—'}</strong>
          ${activeCase ? `<span>(${escAttr(activeCase.objectData.rooms)}-к. кв., ${sqm(activeCase.objectData.area)})</span>` : ''}
        `}
      </div>
    </div>

    <div class="topbar-right">
      ${currentView === 'case' && activeCase ? `
        <button class="btn btn-secondary btn-sm btn-top-print-wrap" id="btn-top-print" title="Открыть диалог печати и сохранить отчёт в PDF">
          ${icon('printer')} <span class="btn-label-desktop">Печать / PDF</span>
        </button>
        <button class="btn btn-primary btn-sm" id="btn-top-word">
          ${icon('file-text')} <span class="btn-label-desktop">Скачать Word (.docx)</span><span class="btn-label-mobile">Word</span>
        </button>
      ` : `
        <button class="btn btn-primary btn-sm" id="btn-top-new-case">
          ${icon('plus')} <span class="btn-label-desktop">Добавить объект</span><span class="btn-label-mobile">Новый</span>
        </button>
      `}
    </div>
  `;
}

function render(opts = {}) {
  syncWorkContext();
  closeAllCustomPopovers();
  const app = document.getElementById('app');
  let sidebar = document.getElementById('app-sidebar');
  let topbar = document.getElementById('app-topbar');
  let pageContainer = document.getElementById('page-container');
  let mobileBottomNav = document.getElementById('mobile-bottom-nav');

  // Создаем постоянный каркас приложения один раз, чтобы сайдбар не пересоздавался и не захлопывался
  if (!sidebar || !topbar || !pageContainer) {
    app.innerHTML = `
      <!-- Atmospheric Room Background & Ambient Shade -->
      <div class="gw-room" style="background-image: url('/images/dashboard-hero.jpg');"></div>
      <div class="gw-room-shade"></div>

      <!-- Mobile Drawer Backdrop -->
      <div class="mobile-sidebar-backdrop" id="mobile-sidebar-backdrop"></div>

      <!-- Chrome-like Expandable Sidebar (White & Light Blue) -->
      <aside class="app-sidebar ${isSidebarPinned ? 'is-pinned is-expanded' : ''}" id="app-sidebar"></aside>

      <!-- Main Content Area -->
      <div class="app-main">
        <header class="app-topbar gw-glass" id="app-topbar"></header>
        <main class="page-container" id="page-container"></main>
      </div>

      <!-- Mobile Bottom Navigation -->
      <nav class="mobile-bottom-nav" id="mobile-bottom-nav" aria-label="Мобильная навигация"></nav>

      <div id="toast" popover="manual" role="status" aria-live="polite"></div>
      <dialog id="modal-dialog"></dialog>
    `;
    sidebar = document.getElementById('app-sidebar');
    topbar = document.getElementById('app-topbar');
    pageContainer = document.getElementById('page-container');
    mobileBottomNav = document.getElementById('mobile-bottom-nav');
    setupSidebarEvents(sidebar);
    document.getElementById('mobile-sidebar-backdrop')?.addEventListener('click', closeMobileDrawer);
  }

  // Сохраняем состояние раскрытия/закрепления при перерисовке
  if (isSidebarPinned) {
    sidebar.classList.add('is-pinned');
    sidebar.classList.add('is-expanded');
  } else if (isSidebarHovered && !isMobileViewport()) {
    sidebar.classList.add('is-expanded');
  }
  sidebar.classList.toggle('is-mobile-open', isMobileDrawerOpen);

  if (currentView === 'control' && currentProfile.role !== 'manager') {
    currentView = 'productivity';
  }
  persistNavState();

  const switchingCaseTab = currentView === 'case' && lastRenderedView === 'case' && lastRenderedTab !== activeTab;
  const isNavigationChange = lastRenderedView !== null && (lastRenderedView !== currentView || switchingCaseTab);
  const shouldAnimate = opts.animate !== undefined ? opts.animate : (lastRenderedView === null || isNavigationChange);
  const prevScrollY = window.scrollY;

  lastRenderedView = currentView;
  lastRenderedTab = activeTab;

  pageContainer.classList.toggle('no-enter-anim', !shouldAnimate);
  pageContainer.classList.toggle('switching-case-tab', switchingCaseTab && shouldAnimate);
  pageContainer.classList.toggle('page-container-wide', currentView === 'case' && activeTab === 'analogs');

  const activeCase = getActiveCase();
  // Логотип остаётся смонтированным, даже когда меняется содержимое навигации.
  const header = sidebar.querySelector('.sidebar-header');
  const menuScroll = sidebar.querySelector('.sidebar-nav')?.scrollTop ?? 0;
  if (!header) {
    sidebar.innerHTML = renderSidebarContent(activeCase);
  } else {
    const template = document.createElement('template');
    template.innerHTML = renderSidebarContent(activeCase);
    const nextHeader = template.content.querySelector('.sidebar-header');
    header.querySelectorAll(':scope > :not(.brand-emblem-img)').forEach(el => el.remove());
    header.append(...nextHeader.querySelectorAll(':scope > :not(.brand-emblem-img)'));
    nextHeader.remove();
    while (header.nextSibling) header.nextSibling.remove();
    sidebar.append(template.content);
    sidebar.querySelector('.sidebar-nav').scrollTop = menuScroll;
  }
  topbar.innerHTML = renderTopbarContent(activeCase);
  if (mobileBottomNav) {
    mobileBottomNav.innerHTML = renderMobileBottomNav(activeCase);
  }
  pageContainer.innerHTML = `
    <div class="view-pane" data-view-pane="${currentView}">
      ${currentView === 'dashboard'
        ? renderDashboardView()
        : currentView === 'cabinet'
          ? renderCabinetView()
        : currentView === 'map'
          ? mapPlaceholder
        : currentView === 'control'
            ? renderControlView()
            : currentView === 'productivity'
              ? renderProductivityView()
              : currentView === 'settings'
                ? renderSettingsView()
                : renderCaseWorkspaceView(activeCase)}
    </div>
  `;

  createIcons({ icons });
  bindEvents();
  enhanceAllCustomControls(app);
  attachMap(pageContainer);

  // При переходе новый раздел начинается с заголовка. Локальные действия сохраняют прокрутку.
  if (isNavigationChange) {
    window.scrollTo({ top: 0, behavior: 'instant' });
  } else if (!shouldAnimate) {
    window.scrollTo({ top: prevScrollY, behavior: 'instant' });
  }

  // Подгружаем фотографии и документы после отрисовки вкладки объекта
  if (currentView === 'case' && activeTab === 'object' && activeCaseId) {
    hydrateAttachmentsPanel(activeCaseId);
  }
}

/**
 * Очистка адреса от префикса «Самарская область» для лаконичного отображения
 */
function cleanDisplayAddress(addr) {
  if (!addr) return '';
  // Keep the original in forms, search and exports.
  const parts = addr.split(/,\s*/);
  const street = parts.findIndex(part => /^(?:ул\.|улица |пр-т |проспект |б-р |бульвар |пер\.|шоссе |проезд |наб\.)| (?:б-р|пр-т|шоссе|проезд|проспект|бульвар)$/i.test(part.trim()));
  if (street > 0) return parts.slice(street).join(', ');
  return addr.replace(/^(Самарская область|Самарская обл\.),?\s*/i, '');
}

/**
 * Карточка дела для отображения на Главной и в Личном кабинете
 * Ультра-минималистичная, крупная, без визуального шума
 */
function renderCaseDashboardCard(c) {
  const res = calculateValuation(c.objectData, c.analogs, c.objectData.tradeAdjustment);
  const statusClass = c.status === 'Готов' ? 'ready' : (c.status === 'В работе' ? 'in-progress' : 'draft');
  const displayTotal = res.total
    ? money(res.total)
    : money(Math.round((c.objectData.area * 47000) / 1000) * 1000);
  const displayPerSqm = res.pricePerSqm
    ? moneyPerSqm(res.pricePerSqm)
    : '~47 000 ₽/м²';
  const displayAddr = cleanDisplayAddress(c.objectData.address);

  return `
    <div tabindex="0" class="case-card ${c.isPinned ? 'is-pinned-card' : ''}" data-card-open-case="${c.id}">
      <div class="case-card-main">
        <div class="case-card-header">
          <button class="btn-star ${c.isPinned ? 'pinned' : ''}" data-action="toggle-pin" data-id="${c.id}" title="${c.isPinned ? 'Открепить дело' : 'Закрепить дело на главной'}">
            ${icon('star')}
          </button>
          <span class="case-num">№ ${c.number}</span>
          <span class="badge-status ${statusClass}">${c.status}</span>
          <span class="case-date-tag">${c.objectData.valuationDate}</span>
        </div>
        <div class="case-addr">${displayAddr}</div>
        <div class="case-tags">
          <span class="case-tag">${sqm(c.objectData.area)}</span>
          <span class="case-tag">${c.objectData.floor}/${c.objectData.totalFloors} эт.</span>
          <span class="case-tag">${c.objectData.client}</span>
        </div>
      </div>

      <div class="case-card-side">
        <div class="case-price-box">
          <div class="case-val-amount">${displayTotal}</div>
          <div class="case-val-sub">${displayPerSqm}</div>
        </div>
        <div class="case-actions">
          ${c.status === 'Готов' ? `
            <button class="btn btn-secondary btn-sm" data-action="export-word" data-id="${c.id}" title="Скачать официальный Word (.docx)">
              ${icon('file-text')} Word
            </button>
          ` : ''}
          <button class="btn btn-danger btn-sm btn-icon-only" data-action="delete-case" data-id="${c.id}" title="Удалить дело">
            ${icon('trash-2')}
          </button>
        </div>
      </div>
    </div>
  `;
}

/**
 * Рендер Главной страницы (Executive Overview Dashboard)
 */
function renderPortfolioDonutSvg(statusSummary, totalCount, activeFilter) {
  const r = 110;
  const c = 2 * Math.PI * r;
  const nonZero = statusSummary.filter(st => st.count > 0);
  if (!totalCount || !nonZero.length) {
    return `
      <svg class="portfolio-donut-svg" viewBox="0 0 280 280" aria-hidden="true">
        <circle cx="140" cy="140" r="${r}" fill="none" stroke="var(--border)" stroke-width="27" opacity="0.5"/>
      </svg>
    `;
  }
  const gap = nonZero.length > 1 ? 6 : 0;
  let offset = 0;
  const segments = nonZero.map(st => {
    const rawLen = (st.count / totalCount) * c;
    const segLen = Math.max(5, rawLen - gap);
    const dashOffset = -offset;
    offset += rawLen;
    return `
      <circle
        class="portfolio-donut-seg ${activeFilter === st.id ? 'is-active' : ''}"
        cx="140"
        cy="140"
        r="${r}"
        fill="none"
        stroke="${st.color}"
        stroke-width="27"
        stroke-dasharray="${segLen.toFixed(2)} ${(c - segLen).toFixed(2)}"
        stroke-dashoffset="${dashOffset.toFixed(2)}"
        data-dash-filter="${st.id}"
      >
        <title>${escAttr(st.label)}: ${st.count} (${st.pct}%)</title>
      </circle>
    `;
  }).join('');

  return `
    <svg class="portfolio-donut-svg" viewBox="0 0 280 280" role="img" aria-label="Диаграмма распределения дел по статусам">
      <circle cx="140" cy="140" r="${r}" fill="none" stroke="var(--border)" stroke-width="27" opacity="0.2"/>
      <g transform="rotate(-90 140 140)">
        ${segments}
      </g>
    </svg>
  `;
}

function spawnStarSparkBurst(btn) {
  if (reducedMotion()) return;
  if (!btn || typeof document === 'undefined') return;
  const rect = btn.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const colors = ['#f59e0b', '#fbbf24', '#fcd34d', '#fb923c', '#fde68a', '#f59e0b', '#fbbf24', '#fcd34d'];
  const count = 8;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (i % 2 ? 0.14 : -0.14);
    const dist = 16 + (i % 3) * 5;
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist;
    const dot = document.createElement('span');
    dot.className = 'star-spark-particle';
    dot.style.left = `${cx}px`;
    dot.style.top = `${cy}px`;
    dot.style.backgroundColor = colors[i % colors.length];
    dot.style.setProperty('--sx', `${dx.toFixed(1)}px`);
    dot.style.setProperty('--sy', `${dy.toFixed(1)}px`);
    document.body.appendChild(dot);
    setTimeout(() => dot.remove(), 560);
  }
}

function renderDashboardView() {
  const inProgressCases = cases.filter(c => c.status === 'В работе');
  const readyCases = cases.filter(c => c.status === 'Готов');
  const draftCases = cases.filter(c => c.status === 'Черновик');
  const pinnedCases = cases.filter(c => c.isPinned);

  // Все KPI считаются из текущих дел и выбранных аналогов — без демо-констант.
  const caseStats = cases.map(c => {
    const res = calculateValuation(c.objectData, c.analogs, c.objectData.tradeAdjustment);
    return { c, res, q: evaluateCaseQuality(c, res) };
  });
  const valuedCases = caseStats.filter(x => x.res.total != null);
  const totalValuation = valuedCases.reduce((sum, x) => sum + x.res.total, 0);

  const selectedAnalogs = cases.flatMap(c => (c.analogs || []).filter(a => a.selected));
  const marketStats = calculatePrimaryMarketStats(selectedAnalogs);
  const avgPricePerSqm = marketStats.count > 0 ? marketStats.weightedPSqm : null;

  const variations = caseStats
    .map(x => x.res.variationCoeff)
    .filter(v => v != null && Number.isFinite(v));
  const avgVariation = variations.length
    ? variations.reduce((sum, v) => sum + v, 0) / variations.length
    : null;

  const readyPct = cases.length ? Math.round((readyCases.length / cases.length) * 100) : 0;
  const avgFsoScore = caseStats.length
    ? Math.round(caseStats.reduce((sum, x) => sum + x.q.score, 0) / caseStats.length)
    : 0;
  const statusSummary = [
    { id: 'Готов', label: 'Готов', color: '#10b981', badge: 'ready' },
    { id: 'В работе', label: 'В работе', color: '#f59e0b', badge: 'in-progress' },
    { id: 'Черновик', label: 'Черновик', color: '#94a3b8', badge: 'draft' },
  ].map(st => {
    const items = caseStats.filter(x => x.c.status === st.id);
    const sumVal = items.reduce((s, x) => s + (x.res.total || 0), 0);
    const pct = cases.length ? Math.round((items.length / cases.length) * 100) : 0;
    return { ...st, count: items.length, sumVal, pct };
  });
  const member = getActiveMember();
  const greetingName = (member.name || '').split(' ').slice(1).join(' ') || member.shortName || '';

  // Районы / города считаем динамически по выбранным аналогам всех дел (любой город РФ).
  const districts = buildDistrictStats(selectedAnalogs).slice(0, 6);
  const marketSeries = getDashboardMarketSeries(chartPeriod);
  const marketDeltaBadge = marketSeries.deltaPct != null
    ? `<span class="kpi-delta ${marketSeries.deltaPct >= 0 ? 'pos' : 'neg'}">${marketSeries.deltaPct >= 0 ? '+' : ''}${marketSeries.deltaPct.toFixed(1).replace('.', ',')}%</span>`
    : `<span class="kpi-delta neutral">${marketStats.count ? `${marketStats.count} выбранных аналогов` : 'Нет аналогов'}</span>`;

  return `
    <!-- Clean Minimalist Header (No clutter, no top period toggle) -->
    <section class="dash-top-row anim-fade-up">
      <h1 class="welcome-title">Здравствуйте, ${greetingName}!</h1>
      <button class="btn btn-primary" id="btn-hero-new">
        ${icon('plus')} Новый объект
      </button>
    </section>

    <!-- Tier 1: 4 Lightweight KPI Cards -->
    <section class="kpi-strip-grid anim-fade-up anim-delay-1" aria-label="Ключевые показатели">
      <article class="kpi-card">
        <div class="kpi-card-label">Портфель</div>
        <div class="kpi-card-body">
          <div class="kpi-card-main">
            <div class="kpi-card-val">${valuedCases.length ? money(totalValuation) : '—'}</div>
          </div>
          ${valuedCases.length >= 2 ? renderSparklineSvg(valuedCases.slice(-7).map(x => x.res.total), '#3b82f6', 'portfolio') : ''}
        </div>
      </article>

      <article class="kpi-card">
        <div class="kpi-card-label">Средняя цена м²</div>
        <div class="kpi-card-body">
          <div class="kpi-card-main">
            <div class="kpi-card-val">${moneyPerSqm(avgPricePerSqm)}</div>
          </div>
          ${selectedAnalogs.length >= 2 ? renderSparklineSvg(selectedAnalogs.slice(-7).map(a => a.price / a.area), '#10b981', 'sqm') : ''}
        </div>
      </article>

      <article class="kpi-card" style="cursor: pointer;" data-nav="all-cases" title="Открыть все дела">
        <div class="kpi-card-label">В работе / готово</div>
        <div class="kpi-card-body">
          <div class="kpi-card-main">
            <div class="kpi-card-val">${inProgressCases.length} <span style="font-size: 16px; color: var(--text-muted); font-weight: 500;">/ ${readyCases.length}</span></div>
          </div>
          ${cases.length ? renderSparklineSvg([inProgressCases.length, readyCases.length, draftCases.length], '#3b82f6', 'cases') : ''}
        </div>
      </article>

      <article class="kpi-card">
        <div class="kpi-card-top-row">
          <div class="kpi-card-label">Вариация</div>
          ${renderInfoBadge('Коэффициент вариации V по выбранным аналогам. По нормам ФСО должен быть ≤ 33% для достоверности расчёта.')}
        </div>
        <div class="kpi-card-body">
          <div class="kpi-card-main">
            <div class="kpi-card-val">${avgVariation != null ? avgVariation.toFixed(1).replace('.', ',') : '—'}%</div>
          </div>
          ${variations.length >= 2 ? renderSparklineSvg(variations.slice(-7), '#10b981', 'fso') : ''}
        </div>
      </article>
    </section>

    <!-- Tier 2: Designer Donut Chart & Readiness + Minimalist District Bars -->
    <div class="dash-analytics-grid anim-fade-up anim-delay-2">
      <section class="gw-panel dash-chart-panel portfolio-donut-panel">
        <div class="dash-chart-head portfolio-head-row">
          <h2 class="gw-cashflow-title">Статусы дел</h2>
          <div class="portfolio-head-right">
            ${renderInfoBadge(`Готовые отчёты: ${readyCases.length} из ${cases.length} (${readyPct}%). Выберите сектор или статус, чтобы отфильтровать реестр.`)}
          </div>
        </div>

        <div class="portfolio-donut-layout">
          <div class="portfolio-donut-wrap">
            ${renderPortfolioDonutSvg(statusSummary, cases.length, dashTableFilter)}
            <div class="portfolio-donut-center">
              <strong>${cases.length}</strong>
              <span>${cases.length === 1 ? 'дело' : (cases.length >= 2 && cases.length <= 4 ? 'дела' : 'дел')}</span>
            </div>
          </div>

          <div class="portfolio-right-col">
            <div class="portfolio-stage-grid">
              ${statusSummary.map(st => `
                <button type="button" class="portfolio-stage-card ${dashTableFilter === st.id ? 'is-active' : ''}" data-dash-filter="${st.id}" title="Фильтр по статусу «${st.label}». Повторное нажатие покажет все дела.">
                  <div class="portfolio-stage-card-head">
                    <span class="portfolio-stage-dot" style="background: ${st.color};"></span>
                    <span class="portfolio-stage-name">${st.label}</span>
                  </div>
                  <div class="portfolio-stage-card-num">
                    <strong>${st.count}</strong>
                    <span>${st.pct}%</span>
                  </div>
                  <div class="portfolio-stage-card-sum">${st.sumVal > 0 ? money(st.sumVal) : '—'}</div>
                </button>
              `).join('')}
            </div>

            <div class="portfolio-readiness-box">
              <div class="portfolio-readiness-head">
                <span class="portfolio-readiness-title">Готовность</span>
                <div class="portfolio-readiness-metrics">
                  <strong class="portfolio-readiness-pct">${avgFsoScore}%</strong>
                </div>
              </div>
              <div class="portfolio-readiness-segments" role="progressbar" aria-valuenow="${avgFsoScore}" aria-valuemin="0" aria-valuemax="100" aria-label="Средняя готовность дел">
                ${Array.from({ length: 10 }, (_, idx) => {
                  const threshold = (idx + 1) * 10;
                  const prevThreshold = idx * 10;
                  const fillPct = avgFsoScore >= threshold
                    ? 100
                    : (avgFsoScore > prevThreshold ? ((avgFsoScore - prevThreshold) / 10) * 100 : 0);
                  return `
                    <div class="portfolio-readiness-seg">
                      <div class="portfolio-readiness-seg-fill" style="width: ${fillPct.toFixed(0)}%;"></div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Крупный ранжированный список «1 м² по районам» с чёткой градацией -->
      <section class="gw-panel dash-breakdown-panel">
        <div class="panel-head-flex" style="margin-bottom: 12px;">
          <h2 class="gw-cashflow-title">Цена за м² по районам</h2>
          <div style="display: flex; align-items: center; gap: 8px;">
            ${renderInfoBadge('Средняя стоимость квадратного метра по районам от самых дорогих к доступным.')}
          </div>
        </div>

        <div class="district-clean-list">
          ${districts.length ? districts.map((d, idx) => {
            const tier = idx === 0 ? 'tier-1' : (idx === 1 ? 'tier-2' : (idx === 2 ? 'tier-3' : 'tier-4'));
            return `
              <div class="district-clean-row ${tier}">
                <span class="district-rank-num">${idx + 1}</span>
                <span class="district-clean-name" style="flex: 1; min-width: 0;">${escAttr(d.name)}</span>
                <strong class="district-clean-price">${d.price.toLocaleString('ru-RU')} ₽</strong>
              </div>
            `;
          }).join('') : `
            <div class="district-tile-empty">
              Добавьте аналоги в дела — разбивка по районам появится автоматически.
            </div>
          `}
        </div>

      </section>
    </div>

    <!-- Tier 3: Clean Filterable Registry Table -->
    <section class="gw-panel dash-table-panel anim-fade-up anim-delay-3">
      <div class="dash-table-header">
        <div class="dash-table-title-wrap">
          <h2 class="gw-cashflow-title">Реестр дел</h2>
          <span class="dash-count-pill" id="dash-table-count">${cases.length}</span>
        </div>

        <div class="dash-filter-pills" role="group" aria-label="Фильтр дел">
          ${[
            { id: 'all', label: 'Все', count: cases.length, dot: null },
            { id: 'pinned', label: 'Закреплённые', count: pinnedCases.length, dot: '#eab308' },
            { id: 'В работе', label: 'В работе', count: inProgressCases.length, dot: '#f59e0b' },
            { id: 'Готов', label: 'Готов', count: readyCases.length, dot: '#10b981' },
            { id: 'Черновик', label: 'Черновик', count: draftCases.length, dot: '#94a3b8' },
          ].map(f => `
            <button type="button" class="dash-filter-pill ${dashTableFilter === f.id ? 'active' : ''}" data-dash-filter="${f.id}">
              ${f.dot ? `<span class="filter-dot" style="background: ${f.dot};"></span>` : ''}
              <span>${f.label}</span>
              <span class="filter-count">${f.count}</span>
            </button>
          `).join('')}
        </div>
      </div>

      <div class="table-wrap" style="border: none; border-radius: 0;" id="dash-table-slot">
        ${renderDashRegistryTableBody(cases)}
      </div>
    </section>

    <!-- Compact Secondary Widget: Market Dynamics (Moved below as requested) -->
    <section class="gw-panel dash-chart-panel dash-chart-compact anim-fade-up anim-delay-3" style="margin-top: 16px;">
      <div class="dash-chart-head">
        <div>
          <h2 class="gw-cashflow-title">Динамика рынка</h2>
          <div class="dash-chart-kpi-line">
            <strong>${moneyPerSqm(avgPricePerSqm)}</strong>
            <span id="dash-market-delta-slot">${marketDeltaBadge}</span>
          </div>
        </div>
        <div class="dash-chart-tools">
          <div class="gw-segment gw-segment-subtle" role="group" aria-label="Период">
            <button type="button" class="${chartPeriod === 'month' ? 'active' : ''}" data-period="month">Месяц</button>
            <button type="button" class="${chartPeriod === 'year' ? 'active' : ''}" data-period="year">Год</button>
            <button type="button" class="${chartPeriod === 'custom' ? 'active' : ''}" data-period="custom">Свой период</button>
          </div>
          <div class="view-toggle-group" role="group" aria-label="Вид">
            <button type="button" class="view-toggle-btn ${dashChartView === 'chart' ? 'active' : ''}" data-chart-view="chart" title="График">
              ${icon('trending-up')}
            </button>
            <button type="button" class="view-toggle-btn ${dashChartView === 'table' ? 'active' : ''}" data-chart-view="table" title="Таблица">
              ${icon('table-2')}
            </button>
          </div>
          ${renderInfoBadge('Средняя удельная цена предложения 1 м² по рынку в сравнении с прошлым периодом.')}
        </div>
      </div>

      <div class="dash-custom-dates ${chartPeriod === 'custom' ? 'open' : ''}" id="dash-custom-dates">
        <span>Период:</span>
        <input type="date" id="dash-date-from" value="${dashDateFrom}">
        <span>—</span>
        <input type="date" id="dash-date-to" value="${dashDateTo}">
      </div>

      <div id="dash-chart-slot" class="dash-chart-slot">
        ${renderGlassChart(chartPeriod)}
      </div>
    </section>
  `;
}

function renderDashRegistryTableBody(cases) {
  return `
    <table class="dash-registry-table">
      <thead>
        <tr>
          <th style="width: 44px; text-align: center;"></th>
          <th>Дело</th>
          <th>Объект</th>
          <th>Статус</th>
          <th>Дата</th>
          <th style="text-align: right;">Стоимость</th>
          <th style="text-align: right; width: 64px;"></th>
        </tr>
      </thead>
      <tbody>
        ${cases.map(c => {
          const res = calculateValuation(c.objectData, c.analogs, c.objectData.tradeAdjustment);
          const valText = res.total ? money(res.total) : '—';
          const statusClass = c.status === 'Готов' ? 'ready' : (c.status === 'В работе' ? 'in-progress' : 'draft');
          return `
            <tr tabindex="0" class="dash-registry-row" data-case-row="${c.id}" data-card-open-case="${c.id}">
              <td style="text-align: center;">
                <button type="button" class="btn-pin-star ${c.isPinned ? 'pinned' : ''}" data-action="toggle-pin" data-id="${c.id}" title="${c.isPinned ? 'Открепить' : 'Закрепить'}">
                  ${icon('star')}
                </button>
              </td>
              <td class="reg-num-cell">
                <strong>№ ${escAttr(c.number)}</strong>
                <span>${escAttr((c.objectData.client || '').split(' ').slice(0, 2).join(' '))}</span>
              </td>
              <td class="reg-addr-cell">
                <strong>${escAttr(cleanDisplayAddress(c.objectData.address))}</strong>
              </td>
              <td>
                <span class="badge-status ${statusClass}">${escAttr(c.status)}</span>
              </td>
              <td class="reg-date-cell">${escAttr(c.objectData.valuationDate)}</td>
              <td class="reg-price-cell">${valText}</td>
              <td style="text-align: right;">
                <div class="reg-actions-wrap">

                  <button type="button" class="btn btn-secondary btn-xs" data-action="export-word" data-id="${c.id}" title="Скачать Word (.docx)">
                    ${icon('file-text')}
                  </button>
                </div>
              </td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;
}

/**
 * Рендер списка всех дел (Личный кабинет)
 */
function renderCabinetView() {
  const filtered = cases.filter(c => {
    const matchStatus = filterStatus === 'all' || c.status === filterStatus;
    const matchQuery = !searchQuery.trim() ||
      c.number.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.objectData.address.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.objectData.client.toLowerCase().includes(searchQuery.toLowerCase());
    return matchStatus && matchQuery;
  });

  const totalValuation = cases.reduce((sum, c) => {
    const res = calculateValuation(c.objectData, c.analogs, c.objectData.tradeAdjustment);
    return sum + (res.total || 0);
  }, 0);

  return `
    <div class="dashboard-heading">
      <div>
        <h2>Мои дела</h2>
      </div>
      <div class="cabinet-heading-actions">
        <details class="data-menu">
          <summary class="btn btn-secondary" title="Экспорт и импорт локальных данных">
            ${icon('database')} Данные
          </summary>
          <div class="data-menu-popover">
            <button type="button" class="data-menu-item" id="btn-export-backup">
              ${icon('download')}
              <span>
                <strong>Экспорт в JSON</strong>
                <small>Скачать все дела, профили и журнал</small>
              </span>
            </button>
            <button type="button" class="data-menu-item" id="btn-import-backup">
              ${icon('upload')}
              <span>
                <strong>Импорт из JSON</strong>
                <small>Восстановить данные из резервной копии</small>
              </span>
            </button>
            <p class="data-menu-hint">Данные хранятся локально в этом браузере. Делайте экспорт перед очисткой или сменой компьютера.</p>
          </div>
        </details>
        <button class="btn btn-primary" id="btn-new-case-head">
          ${icon('plus')} Новый объект
        </button>
      </div>
    </div>

    <!-- Stat Cards Ribbon -->
    <div class="stat-cards-ribbon">
      <div class="stat-card">
        <span class="stat-card-title">Всего дел</span>
        <div class="stat-card-value">${cases.length}</div>
      </div>
      <div class="stat-card">
        <span class="stat-card-title">В работе</span>
        <div class="stat-card-value" style="color: var(--amber);">${cases.filter(c => c.status === 'В работе').length}</div>
      </div>
      <div class="stat-card">
        <span class="stat-card-title">Готовые отчёты</span>
        <div class="stat-card-value" style="color: var(--green);">${cases.filter(c => c.status === 'Готов').length}</div>
      </div>
      <div class="stat-card">
        <span class="stat-card-title">Портфель</span>
        <div class="stat-card-value">${money(totalValuation)}</div>
      </div>
    </div>

    <!-- Toolbar: Search & Status Filters -->
    <div class="toolbar-card">
      <div class="search-field">
        ${icon('search')}
        <input type="text" id="search-cases-input" aria-label="Поиск по адресу, номеру или клиенту" placeholder="Адрес, номер или клиент" value="${searchQuery}">
      </div>

      <div class="filter-pills">
        <button class="filter-pill ${filterStatus === 'all' ? 'active' : ''}" data-filter="all">Все <span class="quiet-count">${cases.length}</span></button>
        <button class="filter-pill ${filterStatus === 'В работе' ? 'active' : ''}" data-filter="В работе">В работе <span class="quiet-count">${cases.filter(c=>c.status==='В работе').length}</span></button>
        <button class="filter-pill ${filterStatus === 'Готов' ? 'active' : ''}" data-filter="Готов">Готовы <span class="quiet-count">${cases.filter(c=>c.status==='Готов').length}</span></button>
        <button class="filter-pill ${filterStatus === 'Черновик' ? 'active' : ''}" data-filter="Черновик">Черновики <span class="quiet-count">${cases.filter(c => c.status === 'Черновик').length}</span></button>
      </div>
    </div>

    <!-- Cases List Grid -->
    <div class="cases-grid">
      ${filtered.length ? filtered.map(c => renderCaseDashboardCard(c)).join('') : `
        <div style="background: var(--bg-card); border: 1px dashed var(--border); border-radius: 10px; padding: 48px; text-align: center; color: var(--text-muted);">
          <div style="font-size: 18px; font-weight: 600; margin-bottom: 6px;">Дел не найдено</div>
          <p style="font-size: 15px; margin-bottom: 16px;">Попробуйте изменить параметры поиска или создайте новое дело.</p>
          <button class="btn btn-primary" id="btn-empty-create">${icon('plus')} Новый объект оценки</button>
        </div>
      `}
    </div>
  `;
}

/**
 * Скачивание резервной копии всех локальных данных.
 */
function handleExportBackup() {
  const backup = createWorkspaceBackup();
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `rusocenka-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  logActivityEvent({
    employeeId: currentProfile.employeeId,
    actionType: 'export_backup',
    label: 'Экспортирована резервная копия',
    details: `Дела: ${backup.cases.length}, аналоги: ${backup.cases.reduce((s, c) => s + (c.analogs?.length || 0), 0)}`,
  });
  document.querySelector('.data-menu')?.removeAttribute('open');
  toast('Резервная копия сохранена (фото и сканы хранятся отдельно в браузере)');
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const str = String(reader.result || '');
      const idx = str.indexOf(',');
      resolve(idx >= 0 ? str.slice(idx + 1) : str);
    };
    reader.onerror = () => reject(new Error('Не удалось прочитать файл вложения'));
    reader.readAsDataURL(blob);
  });
}

function base64ToFile(base64, name, mime) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes], { type: mime || 'application/octet-stream' });
  return typeof File !== 'undefined' ? new File([blob], name || 'file', { type: blob.type }) : Object.assign(blob, { name: name || 'file' });
}

async function exportSingleCaseTransfer(c, { preferShare = true } = {}) {
  if (!c) return;
  try {
    const rawAttachments = await listAttachments(c.id).catch(() => []);
    const serialized = [];
    for (const att of rawAttachments) {
      if (!att?.blob) continue;
      const dataBase64 = await blobToBase64(att.blob);
      serialized.push({
        id: att.id,
        kind: att.kind,
        name: att.name,
        mime: att.mime || att.blob.type || 'application/octet-stream',
        size: att.size || att.blob.size || 0,
        createdAt: att.createdAt,
        analogNumber: att.analogNumber ?? null,
        ...mapStamp(att.mapBinding),
        dataBase64,
      });
    }

    const deviceLabel = isMobileViewport() ? 'mobile' : 'desktop';
    const pkg = buildCaseTransferPackage(c, serialized, { device: deviceLabel });
    const safeNum = String(c.number || 'case').replace(/[^\wа-яА-ЯёЁ-]+/g, '_');
    const filename = `РусОценка_Дело_${safeNum}.json`;
    const jsonBlob = new Blob([JSON.stringify(pkg)], { type: 'application/json' });

    if (preferShare && typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File !== 'undefined') {
      const shareFile = new File([jsonBlob], filename, { type: 'application/json' });
      if (!navigator.canShare || navigator.canShare({ files: [shareFile] })) {
        try {
          await navigator.share({
            title: `РусОценка · Дело № ${c.number}`,
            text: `Дело № ${c.number} (${c.objectData?.address || 'без адреса'}), фото/файлов: ${serialized.length}`,
            files: [shareFile],
          });
          toast(`Дело № ${c.number} отправлено (файлов: ${serialized.length})`);
          return;
        } catch (shareErr) {
          if (shareErr?.name === 'AbortError') return;
        }
      }
    }

    const url = URL.createObjectURL(jsonBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast(`Пакет дела № ${c.number} сохранён (вложений: ${serialized.length})`);
  } catch (err) {
    console.error(err);
    toast('Ошибка упаковки дела: ' + err.message);
  }
}

async function importSingleCaseTransferText(text) {
  const parsed = parseCaseTransferPackage(text);
  if (!parsed.ok) return { ok: false, errors: parsed.errors };

  const incoming = parsed.data.caseItem;
  const incomingAttachments = Array.isArray(parsed.data.attachments) ? parsed.data.attachments : [];

  // 1. Сначала декодируем и проверяем все вложения до любых изменений в реестре и IndexedDB
  const preparedByKind = {};
  try {
    for (const att of incomingAttachments) {
      if (!att || !att.dataBase64 || !att.name) {
        throw new Error('Повреждено вложение в пакете дела');
      }
      const k = att.kind || 'photo';
      if (!preparedByKind[k]) preparedByKind[k] = [];
      preparedByKind[k].push(Object.assign(base64ToFile(att.dataBase64, att.name, att.mime), mapStamp(att.mapBinding)));
    }
  } catch (err) {
    const msg = err?.message || 'Не удалось прочитать вложения из пакета';
    toast('Ошибка импорта дела: ' + msg);
    return { ok: false, errors: [msg] };
  }

  // 2. При конфликте по id по умолчанию сохраняем отдельную копию, не затирая оригинал
  const existing = cases.find(c => c && c.id === incoming.id);
  let mode = 'replace';
  if (existing) {
    const saveAsCopy = typeof confirm === 'function'
      ? confirm(
          `В реестре уже есть дело № ${existing.number}.\n\n` +
          `ОК — сохранить импорт как отдельную копию (рекомендуется)\n` +
          `Отмена — заменить существующее дело`
        )
      : true;
    mode = saveAsCopy ? 'copy' : 'replace';
  }

  const prevCases = cases;
  const merged = mergeTransferredCase(cases, incoming, { mode });
  const targetCaseId = merged.caseId;
  const targetCase = merged.cases.find(c => c && c.id === targetCaseId) || incoming;

  cases = merged.cases;
  const saved = saveCases(cases);
  if (!saved.ok) {
    cases = prevCases;
    toast('Не удалось сохранить дело: ' + (saved.error || 'недостаточно места'));
    return { ok: false, errors: [saved.error || 'Ошибка сохранения'] };
  }

  let restoredFiles = 0;
  if (incomingAttachments.length) {
    try {
      if (merged.action === 'updated') {
        await deleteAttachmentsForCase(targetCaseId);
      }
      for (const [kind, fileList] of Object.entries(preparedByKind)) {
        const res = await addAttachments(targetCaseId, fileList, kind, { preserveOriginal: kind === 'map' });
        restoredFiles += res.added || 0;
      }
    } catch (err) {
      console.error('Ошибка восстановления вложений:', err);
      toast('Дело сохранено, но часть вложений не удалось восстановить');
    }
  }

  activeCaseId = targetCaseId;
  setActiveCaseId(activeCaseId);
  currentView = 'case';
  activeTab = 'object';

  const actionLabel = merged.action === 'updated'
    ? 'Обновлено дело с другого устройства'
    : (merged.action === 'copied' ? 'Импортирована копия дела' : 'Принято дело с другого устройства');

  logActivityEvent({
    employeeId: currentProfile.employeeId,
    caseId: targetCaseId,
    caseNumber: targetCase.number,
    actionType: 'import_case_transfer',
    label: actionLabel,
    details: `Дело № ${targetCase.number}, вложений: ${restoredFiles}`,
  });

  render();
  toast(
    `${merged.action === 'updated' ? 'Обновлено' : (merged.action === 'copied' ? 'Сохранена копия' : 'Принято')} дело № ${targetCase.number}` +
    (restoredFiles ? ` (вложений: ${restoredFiles})` : '')
  );
  return { ok: true, action: merged.action, restoredFiles };
}

function handleImportCaseTransfer() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.style.display = 'none';
  document.body.appendChild(input);

  const cleanup = () => input.remove();
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) {
      cleanup();
      return;
    }
    try {
      const text = await file.text();
      const res = await importSingleCaseTransferText(text);
      if (!res.ok) {
        // Если случайно выбрали полный бэкап — сообщим понятно
        const asBackup = parseBackup(text);
        if (asBackup.ok) {
          alert('Это полная резервная копия всех дел. Чтобы восстановить её, нажмите «Восстановить из копии» в Настройках.');
        } else {
          alert('Не удалось принять дело:\n\n' + res.errors.slice(0, 6).join('\n'));
        }
      }
    } catch (err) {
      alert('Ошибка чтения файла: ' + err.message);
    } finally {
      cleanup();
    }
  });
  input.click();
}

function openCaseTransferModal(c) {
  const dialog = document.getElementById('modal-dialog');
  if (!dialog || !c) return;

  const isMob = isMobileViewport();
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  dialog.innerHTML = `
    <div class="modal-header">
      <div>
        <h3>Связка ПК ↔ Телефон</h3>
        <p style="font-size: 13px; color: var(--text-muted); margin-top: 2px;">
          Дело № ${escAttr(c.number)} · перенос данных, ЕГРН и всех фото
        </p>
      </div>
      <button type="button" class="btn btn-secondary btn-sm" id="modal-close" aria-label="Закрыть">${CLOSE_ICON_SVG}</button>
    </div>
    <div class="modal-form" style="gap: 14px;">
      <div class="transfer-card">
        <div class="transfer-card-head">
          ${icon('share-2')}
          <div>
            <strong>${isMob ? 'Отправить дело на ПК' : 'Отправить дело на телефон'}</strong>
            <p>Упакует карточку, аналоги, расчёты и все фотографии в один файл. ${canNativeShare ? 'Можно сразу отправить в Telegram, AirDrop или WhatsApp.' : 'Отправьте скачанный файл себе в Telegram или почту и откройте на другом устройстве.'}</p>
          </div>
        </div>
        <div class="transfer-card-actions">
          <button type="button" class="btn btn-primary" id="btn-transfer-send">
            ${icon(canNativeShare && isMob ? 'share-2' : 'download')} ${canNativeShare && isMob ? 'Поделиться делом' : 'Скачать пакет дела (.json)'}
          </button>
          ${canNativeShare && !isMob ? `
            <button type="button" class="btn btn-secondary" id="btn-transfer-share">
              ${icon('share-2')} Поделиться
            </button>
          ` : ''}
        </div>
      </div>

      <div class="transfer-card">
        <div class="transfer-card-head">
          ${icon('upload')}
          <div>
            <strong>Принять дело с другого устройства</strong>
            <p>Загрузите полученный файл <code>РусОценка_Дело_*.json</code> — дело обновится без потери остальных дел в реестре, а все фото с осмотра загрузятся автоматически.</p>
          </div>
        </div>
        <div class="transfer-card-actions">
          <button type="button" class="btn btn-secondary" id="btn-transfer-receive">
            ${icon('upload')} Выбрать файл дела (.json)
          </button>
        </div>
      </div>

      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" id="modal-cancel">Закрыть</button>
      </div>
    </div>
  `;

  if (typeof createIcons === 'function') createIcons({ icons });
  dialog.querySelector('#modal-close').onclick = () => dialog.close();
  dialog.querySelector('#modal-cancel').onclick = () => dialog.close();

  dialog.querySelector('#btn-transfer-send').onclick = async () => {
    await exportSingleCaseTransfer(c, { preferShare: isMob });
  };
  dialog.querySelector('#btn-transfer-share')?.addEventListener('click', async () => {
    await exportSingleCaseTransfer(c, { preferShare: true });
  });
  dialog.querySelector('#btn-transfer-receive').onclick = () => {
    dialog.close();
    handleImportCaseTransfer();
  };

  dialog.showModal();
}

/**
 * Восстановление данных из JSON-файла с подтверждением и валидацией.
 */
function handleImportBackup() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.style.display = 'none';
  document.body.appendChild(input);

  const cleanup = () => input.remove();

  input.addEventListener('change', async () => {
    const file = input.files && input.files[0];
    if (!file) {
      cleanup();
      return;
    }
    try {
      const text = await file.text();
      // Если пользователь загрузил пакет одного дела с телефона/ПК — аккуратно сливаем его
      const asTransfer = parseCaseTransferPackage(text);
      if (asTransfer.ok) {
        await importSingleCaseTransferText(text);
        return;
      }
      const parsed = parseBackup(text);
      if (!parsed.ok) {
        alert('Не удалось импортировать данные:\n\n' + parsed.errors.slice(0, 6).join('\n'));
        return;
      }
      const s = parsed.summary;
      const statusLine = Object.entries(s.byStatus).map(([k, v]) => `${k}: ${v}`).join(', ');
      const ok = confirm(
        `Заменить дела в этом браузере?\n\n` +
        `В файле: ${s.caseCount} дел(а), ${s.analogCount} аналогов${statusLine ? ` (${statusLine})` : ''}.\n` +
        `Текущие дела (${cases.length}) будут заменены данными из резервной копии.\n` +
        `Локальные вложения (фото и сканы в этом браузере) сохранятся.\n` +
        `Внимание: JSON-бэкап не содержит прикреплённые фотографии и сканы.\n\n` +
        `Перед импортом рекомендуется сделать экспорт текущих данных.`
      );
      if (!ok) return;

      const restored = restoreWorkspaceBackup(parsed.data);
      cases = getStoredCases();
      currentProfile = getCurrentProfile();
      activeCaseId = cases[0] ? cases[0].id : null;
      setActiveCaseId(activeCaseId);
      currentView = 'cabinet';
      filterStatus = 'all';
      searchQuery = '';
      render();
      logActivityEvent({
        employeeId: currentProfile.employeeId,
        actionType: 'import_backup',
        label: 'Импортирована резервная копия',
        details: `Восстановлено дел: ${restored}`,
      });
      toast(`Данные восстановлены: ${restored} дел(а)`);
    } catch (err) {
      console.error(err);
      alert('Ошибка чтения файла: ' + err.message);
    } finally {
      cleanup();
    }
  });

  input.click();
}

function getControlPeriodBounds() {
  const now = new Date();
  const today = toLocalDateStr(now);
  if (controlPeriod === 'today') {
    return { from: today, to: today, label: 'Сегодня' };
  }
  if (controlPeriod === 'week') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
    return { from: toLocalDateStr(start), to: today, label: 'За последние 7 дней' };
  }
  if (controlPeriod === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
    return { from: toLocalDateStr(start), to: today, label: 'За последние 30 дней' };
  }
  const f = controlDateFrom || today;
  const t = controlDateTo || today;
  return f <= t
    ? { from: f, to: t, label: `${f} — ${t}` }
    : { from: t, to: f, label: `${t} — ${f}` };
}

/**
 * Экран руководителя: Зона управления и честного контроля команды
 */
function shortActivity(event) {
  const names = {
    export_word: 'Выгрузка Word', export_excel: 'Выгрузка Excel', export_zip_bundle: 'Архив ZIP',
    audit_formula: 'Сверка расчёта', add_analog: 'Новый аналог', edit_analog: 'Правка аналога',
    edit_trade: 'Правка торга', status_ready: 'Дело готово', status_blocked: 'Сдача отклонена',
    save_object: 'Правка объекта', create_case: 'Новое дело', import_analogs: 'Импорт аналогов',
    auto_select_analogs: 'Подбор аналогов', upload_attachment: 'Загрузка файла',
  };
  return names[event.actionType] || event.label;
}

function staffSummary() {
  if (!selectedStaff.size) return 'Вся команда';
  if (selectedStaff.size === 1) return TEAM_MEMBERS.find(m => selectedStaff.has(m.id))?.shortName || 'Сотрудник';
  return 'Выбрано сотрудников · ' + selectedStaff.size;
}

function renderControlView(bodyOnly = false) {
  const store = analyticsStore();
  const { from, to, label: periodTitle } = getControlPeriodBounds();

  const casesWithQuality = cases.filter(c => isExample(c.id) === examples).map(c => {
    const res = calculateValuation(c.objectData, c.analogs, c.objectData.tradeAdjustment);
    const quality = evaluateCaseQuality(c, res);
    const owner = TEAM_MEMBERS.find(m => m.id === c.assignedTo) || TEAM_MEMBERS[0];
    return { caseItem: c, res, quality, owner };
  });

  const periodEventsAll = (store.events || []).filter(ev => {
    const day = toLocalDateStr(new Date(ev.timestamp));
    return day >= from && day <= to;
  });

  const filteredEvents = periodEventsAll.filter(ev =>
    includesStaff(ev.employeeId)
  );

  // Агрегируем время и метрики по каждому сотруднику за период [from..to]
  const memberStats = getResolvedTeamMembers().map(emp => {
    const { activeSec, idleSec, exported: wordExports, avgMinPerReport, drafts, finals } =
      workMetrics(store, from, to, id => id === emp.id);
    const empEvents = periodEventsAll.filter(ev => ev.employeeId === emp.id);

    const totalSec = activeSec + idleSec;
    const efficiencyPct = totalSec > 0 ? Math.round((activeSec / totalSec) * 100) : 0;

    const empCases = casesWithQuality.filter(item => item.owner.id === emp.id);

    const avgQuality = empCases.length
      ? Math.round(empCases.reduce((s, i) => s + i.quality.score, 0) / empCases.length)
      : null;

    const varItems = empCases.filter(i => i.quality.variationCoeff != null && i.quality.selectedCount >= 3);
    const avgVariation = varItems.length
      ? varItems.reduce((s, i) => s + i.quality.variationCoeff, 0) / varItems.length
      : null;

    const srcItems = empCases.filter(i => i.quality.selectedCount > 0);
    const avgSourceCov = srcItems.length
      ? Math.round(srcItems.reduce((s, i) => s + i.quality.sourceCoveragePct, 0) / srcItems.length)
      : null;

    return {
      emp,
      activeSec,
      idleSec,
      efficiencyPct,
      wordExports, drafts, finals,
      avgQuality,
      avgVariation,
      avgSourceCov,
      avgMinPerReport,
      lastEvent: empEvents[0] || null,
    };
  });

  const visibleStats = memberStats.filter(s =>
    includesStaff(s.emp.id)
  );
  const visibleCases = casesWithQuality.filter(i =>
    includesStaff(i.owner.id)
  );

  // Сводные KPI за выбранный период
  const totals = workMetrics(store, from, to, id => includesStaff(id) && TEAM_MEMBERS.some(m => m.id === id));
  const { activeSec: sumActiveSec, idleSec: sumIdleSec } = totals;
  const sumTotalSec = sumActiveSec + sumIdleSec;
  const teamEfficiency = sumTotalSec > 0 ? Math.round((sumActiveSec / sumTotalSec) * 100) : 0;
  const avgTeamQuality = visibleCases.length
    ? Math.round(visibleCases.reduce((s, i) => s + i.quality.score, 0) / visibleCases.length)
    : null;
  const varList = visibleCases.filter(i => i.quality.variationCoeff != null && i.quality.selectedCount >= 3);
  const avgTeamVar = varList.length
    ? (varList.reduce((s, i) => s + i.quality.variationCoeff, 0) / varList.length)
    : null;

  const fmtTimeHM = sec => {
    if (sec > 0 && sec < 60) return 'до 1 мин';
    const m = Math.round((sec || 0) / 60);
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return h > 0 ? `${h}ч ${rem}м` : `${rem}м`;
  };

  const body = `
      <!-- 6 объективных KPI-метрик -->
      <div class="control-kpi-grid">
        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">${icon('check-circle-2')} Готово</div>
            ${renderInfoBadge('Уникальные дела, переведённые в «Готов» за период. Повторный перевод не увеличивает счётчик.')}
          </div>
          <div class="kpi-val">${totals.ready}</div>

        </div>

        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">${icon('file-text')} Дела в Word</div>
            ${renderInfoBadge(`Уникальные дела за период. Чистовых файлов — ${totals.finals}, черновиков — ${totals.drafts}.`)}
          </div>
          <div class="kpi-val">${totals.exported}</div>

        </div>

        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">${icon('award')} Готовность</div>
            ${renderInfoBadge('Текущая полнота дел выбранных сотрудников за всё время.')}
          </div>
          <div class="kpi-val" style="color: ${avgTeamQuality >= 85 ? 'var(--green)' : (avgTeamQuality >= 65 ? 'var(--amber)' : 'var(--red)')};">${avgTeamQuality == null ? "—" : avgTeamQuality + "%"}</div>

        </div>

        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">${icon('activity')} Вариация</div>
            ${renderInfoBadge('Средний коэффициент вариации стоимости аналогов. Выборка считается однородной при V ≤ 33%.')}
          </div>
          <div class="kpi-val">${avgTeamVar != null ? `${avgTeamVar.toFixed(2).replace('.', ',')}%` : '—'}</div>

        </div>

        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">${icon('clock')} Активность</div>
            ${renderInfoBadge(`Простой за период — ${fmtTimeHM(sumIdleSec)}. КПД — ${teamEfficiency}%. Время бездействия учитывается после 45 секунд.`)}
          </div>
          <div class="kpi-val">${fmtTimeHM(sumActiveSec)}</div>
        </div>

        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">${icon('briefcase')} В работе</div>
            ${renderInfoBadge('Все открытые сейчас дела, включая черновики.')}
          </div>
          <div class="kpi-val">${visibleCases.filter(i => i.caseItem.status !== 'Готов').length}</div>

        </div>
      </div>

      <!-- Таблица эффективности оценщиков -->
      <div class="panel control-team-panel" style="margin-bottom: 20px; margin-top: 16px;">
        <div class="panel-header">
          <div class="panel-title">
            <h3>Показатели сотрудников</h3>
          </div>
          ${renderInfoBadge('Оценивается реальная активность за экраном (пауза после 45 сек простоя), выгрузки Word и полнота заполнения дел.')}
        </div>
        <div class="table-wrap control-table-wrap">
          <table class="calc-table control-table">
            <thead>
              <tr>
                <th class="col-emp">Сотрудник</th>
                <th class="col-time">
                  <span class="th-with-info">Активность ${renderInfoBadge('Чистое время работы на экране и время бездействия (простой фиксируется после 45 сек без активности).')}</span>
                </th>
                <th class="col-eff">
                  <span class="th-with-info">КПД ${renderInfoBadge('Доля активного времени в окне приложения с фокусом. Фоновые вкладки исключены.')}</span>
                </th>
                <th class="col-word">Word</th>
                <th class="col-qual">
                  <span class="th-with-info">Готовность ${renderInfoBadge('Средняя полнота и качество заполнения дел сотрудника (ЕГРН, аналоги, доли 100%, без ошибок).')}</span>
                </th>
                <th class="col-links">
                  <span class="th-with-info">Ссылки / V ср. ${renderInfoBadge('Процент аналогов с активными ссылками на объявление и средний коэффициент вариации V (норма ≤ 33%).')}</span>
                </th>
                <th class="col-avg">Ср. время</th>
                <th class="col-last">Последнее</th>
              </tr>
            </thead>
            <tbody>
              ${visibleStats.map(s => {
                const isSelectedEmp = selectedStaff.has(s.emp.id);
                const isLive = s.emp.id === currentProfile.employeeId;
                const qColor = s.avgQuality == null ? 'var(--text-muted)' : (s.avgQuality >= 85 ? 'var(--green)' : (s.avgQuality >= 65 ? 'var(--amber)' : 'var(--red)'));
                return `
                  <tr class="${isSelectedEmp ? 'active-row' : ''}">
                    <td class="col-emp">
                      <div class="control-emp-cell">
                        <div class="profile-avatar" style="width: 40px; height: 40px; font-size: 16px; flex-shrink: 0;">${s.emp.initials}</div>
                        <div class="control-emp-meta">
                          <div class="control-emp-name" title="${escAttr(s.emp.name)}">
                            ${escAttr(s.emp.shortName)}
                            ${isLive ? '<span class="live-dot" title="Текущий активный профиль">●</span>' : ''}
                          </div>
                          <div class="control-emp-sub">${s.emp.roleLabel}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div style="font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap;">${fmtTimeHM(s.activeSec)}</div>
                      <div style="font-size: 11px; white-space: nowrap; color: ${s.idleSec > s.activeSec ? 'var(--red)' : 'var(--text-muted)'};">
                        простой: ${fmtTimeHM(s.idleSec)}
                      </div>
                    </td>
                    <td>
                      <strong class="staff-efficiency">${s.activeSec + s.idleSec ? s.efficiencyPct + '%' : '—'}</strong>
                    </td>
                    <td style="font-weight: 700; font-size: 14px;">
                      <span title="Чистовых файлов — ${s.finals}, черновиков — ${s.drafts}">${s.wordExports}</span>
                    </td>
                    <td>
                      ${s.avgQuality != null ? `
                        <span class="adj-chip" style="background: #f8fafc; border: 1px solid var(--border); color: ${qColor}; font-weight: 700;">
                          ${s.avgQuality}%
                        </span>
                      ` : '<span style="color: var(--text-dim);">—</span>'}
                    </td>
                    <td>
                      <div style="font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap;">
                        Ссылки: <b>${s.avgSourceCov != null ? s.avgSourceCov + '%' : '—'}</b>
                      </div>
                      <div style="font-size: 11px; color: var(--text-muted); white-space: nowrap;">
                        Vср: <b>${s.avgVariation != null ? s.avgVariation.toFixed(1).replace('.', ',') + '%' : '—'}</b>
                      </div>
                    </td>
                    <td style="font-variant-numeric: tabular-nums; white-space: nowrap;">
                      ${s.avgMinPerReport != null ? `<b>${s.avgMinPerReport} мин</b>` : '<span style="color: var(--text-dim);">—</span>'}
                    </td>
                    <td class="col-last">
                      ${s.lastEvent ? `
                        <div class="control-last-title" title="${escAttr(s.lastEvent.label)}">${escAttr(shortActivity(s.lastEvent))}</div>
                        <div class="control-last-sub">${new Date(s.lastEvent.timestamp).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</div>
                      ` : '<span style="color: var(--text-dim); font-size: 12px;">Нет активности</span>'}
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="control-bottom-grid">
        <!-- Аудит качества дел -->
        <div class="panel">
          <div class="panel-header">
            <div class="panel-title">
              <h3>Готовность дел ${renderInfoBadge('Для сдачи нужны все шесть проверок. В списке указаны причины, мешающие сдаче.')}</h3>
            </div>
          </div>
          <div style="display: flex; flex-direction: column; gap: 10px;">
            ${!visibleCases.length ? '<div class="control-empty">Нет дел для проверки</div>' : ''}
            ${visibleCases.map(({ caseItem: c, quality, owner }) => `
              <div class="audit-case-row">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px;">
                  <div>
                    <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                      <strong style="font-size: 13.5px;">Дело № ${c.number}</strong>
                      <span class="status-pill ${c.status === 'Готов' ? 'ready' : (c.status === 'В работе' ? 'work' : 'draft')}">${c.status}</span>
                      <span style="font-size: 12px; color: var(--text-muted);">· ${owner.shortName}</span>
                    </div>
                    <div style="font-size: 12px; color: var(--text-muted); margin-top: 3px;">${cleanDisplayAddress(c.objectData.address)}</div>
                  </div>
                  <div style="display: flex; align-items: center; gap: 8px;">
                    <span class="quality-pill ${quality.canMarkReady ? 'ok' : 'warn'}" style="cursor: default;">
                      ${quality.passedCount} из ${quality.totalChecks}
                    </span>
                    <button type="button" class="btn btn-secondary btn-sm" data-action="open-case" data-id="${c.id}">Открыть</button>
                  </div>
                </div>
                ${quality.blockers.length > 0 ? `
                  <div class="audit-blockers-list">
                    ${quality.blockers.map(b => `<span class="blocker-chip">${icon('alert-triangle')} ${b}</span>`).join('')}
                  </div>
                ` : ''}
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Хронология работы за выбранный период -->
        <div class="panel">
          <div class="panel-header">
            <div class="panel-title">
              <h3>Хронология работы <span class="quiet-count">${filteredEvents.length}</span></h3>
              <p>${periodTitle}</p>
            </div>
          </div>
          <div class="timeline-feed">
            ${filteredEvents.length > 0 ? filteredEvents.slice(0, 30).map(ev => {
              const emp = TEAM_MEMBERS.find(m => m.id === ev.employeeId) || TEAM_MEMBERS[0];
              const dt = new Date(ev.timestamp);
              const timeStr = dt.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
              return `
                <div class="timeline-item ${ev.isWarning ? 'is-warning' : ''}">
                  <div class="timeline-time">${timeStr}</div>
                  <div class="timeline-body">
                    <div class="timeline-title">
                      <strong>${emp.shortName}</strong> · <span>${ev.label}</span>
                      ${ev.caseNumber && ev.caseNumber !== '—' ? `<span class="timeline-case">№ ${ev.caseNumber}</span>` : ''}
                    </div>
                    ${ev.details ? `<div class="timeline-desc">${escAttr(ev.details)}</div>` : ''}
                  </div>
                </div>
              `;
            }).join('') : `
              <div style="padding: 24px; text-align: center; color: var(--text-muted); font-size: 13px;">
                Нет событий за этот период.
              </div>
            `}
          </div>
        </div>
      </div>
  `;
  if (bodyOnly) return body;

  return `
    <div class="control-view">
      <!-- Шапка и гибкий фильтр периодов -->
      <div class="control-header">
        <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
          <h2>Контроль команды</h2>${exampleSwitch()}
          <button type="button" class="btn btn-secondary btn-sm" id="btn-open-appraiser-profiles" title="Реквизиты оценщиков, таблица 7">
            ${icon('user-check')} Реквизиты оценщиков
          </button>
        </div>

        <div class="control-filters-box">
          <div class="period-pills">
            <button type="button" class="city-pill ${controlPeriod === 'today' ? 'active' : ''}" data-ctrl-period="today">Сегодня</button>
            <button type="button" class="city-pill ${controlPeriod === 'week' ? 'active' : ''}" data-ctrl-period="week">Неделя</button>
            <button type="button" class="city-pill ${controlPeriod === 'month' ? 'active' : ''}" data-ctrl-period="month">Месяц</button>
            <button type="button" class="city-pill ${controlPeriod === 'custom' ? 'active' : ''}" data-ctrl-period="custom">Свой период</button>
          </div>

          ${controlPeriod === 'custom' ? `<div class="period-date-range">
            <span>с</span>
            <input type="date" id="control-date-from" value="${from}">
            <span>по</span>
            <input type="date" id="control-date-to" value="${to}">
          </div>` : ''}
        </div>
      </div>

      <!-- Фильтр по сотрудникам -->
      <button class="staff-expand" type="button" aria-controls="staff-members" aria-expanded="${staffExpanded}">
        ${icon('users')} <span>${escAttr(staffSummary())}</span> ${icon('chevron-down')}
      </button>
      <div id="staff-members" class="city-filter-bar staff-filter" style="margin-bottom: 4px;">

        <button type="button" class="city-pill ${!selectedStaff.size ? 'active' : ''}" aria-pressed="${!selectedStaff.size}" data-ctrl-emp="all">Вся команда</button>
        <button type="button" class="city-pill staff-group" data-group-mode aria-pressed="${staffGroupMode}" title="Выбрать нескольких сотрудников">${icon('users')} Группа</button>
        ${TEAM_MEMBERS.map(m => `
          <button type="button" class="city-pill ${selectedStaff.has(m.id) ? 'active' : ''}" aria-pressed="${selectedStaff.has(m.id)}" data-ctrl-emp="${m.id}">
            ${escAttr(m.shortName)}
          </button>
        `).join('')}
      </div>

      <div id="control-body-slot" class="control-body-slot">
        ${body}
      </div>
    </div>
  `;
}

function openQualityDetailsModal(caseItem, quality, blockedAttempt = false) {
  const dialog = document.getElementById('modal-dialog');
  if (!dialog) return;

  dialog.innerHTML = `
    <div class="modal-header">
      <h3>${blockedAttempt ? 'Невозможно перевести отчёт в «Готов»' : `Аудит готовности дела № ${caseItem.number}`}</h3>
      <button type="button" class="btn btn-secondary btn-sm" id="modal-close" aria-label="Закрыть">${CLOSE_ICON_SVG}</button>
    </div>
    <div class="modal-form" style="gap: 12px;">
      ${blockedAttempt ? `
        <div style="background: var(--red-light); border: 1px solid #fecaca; color: #991b1b; padding: 12px 14px; border-radius: 8px; font-size: 13px; line-height: 1.45;">
          <strong>Сработала защита качества ФСО:</strong> нельзя закрыть отчёт как «Готов», пока не пройдены все обязательные проверки достоверности расчёта. Попытка зафиксирована в журнале контроля.
        </div>
      ` : ''}
      <div style="display: flex; flex-direction: column; gap: 8px;">
        ${quality.checks.map(ch => `
          <div style="display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border-radius: 8px; border: 1px solid ${ch.passed ? 'var(--green-border)' : '#fecaca'}; background: ${ch.passed ? 'var(--green-light)' : '#fff5f5'};">
            <span style="color: ${ch.passed ? 'var(--green)' : 'var(--red)'}; margin-top: 2px;">${icon(ch.passed ? 'check-circle-2' : 'x-circle')}</span>
            <div>
              <div style="font-size: 13px; font-weight: 700; color: var(--text-dark);">${ch.label}</div>
              <div style="font-size: 12px; color: var(--text-body); margin-top: 2px;">${ch.reason}</div>
            </div>
          </div>
        `).join('')}
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-primary" id="modal-ok">Понятно</button>
      </div>
    </div>
  `;
  createIcons({ icons });
  showEnhancedModal(dialog);
  dialog.querySelector('#modal-close').onclick = () => dialog.close();
  dialog.querySelector('#modal-ok').onclick = () => dialog.close();
}

/**
 * Экран оценщика: Личный кабинет продуктивности, плана работы и качества ФСО
 */
function renderProductivityView() {
  const member = getResolvedAppraiserProfile(currentProfile.employeeId);
  const store = analyticsStore();
  const { from, to } = getControlPeriodBounds();

  const allCasesWithQuality = cases.filter(c => isExample(c.id) === examples).map(c => {
    const res = calculateValuation(c.objectData, c.analogs, c.objectData.tradeAdjustment);
    const quality = evaluateCaseQuality(c, res);
    const owner = TEAM_MEMBERS.find(m => m.id === c.assignedTo) || TEAM_MEMBERS[0];
    return { caseItem: c, res, quality, owner };
  });

  const myCases = allCasesWithQuality.filter(i => i.owner.id === member.id);
  const scopedCases = prodScope === 'all' ? allCasesWithQuality : myCases;

  const doneCases = scopedCases.filter(i => i.caseItem.status === 'Готов');
  const inProgressCases = scopedCases.filter(i => i.caseItem.status === 'В работе');
  const draftCases = scopedCases.filter(i => i.caseItem.status === 'Черновик');
  const pendingCases = scopedCases.filter(i => i.caseItem.status !== 'Готов');

  const inScope = id => prodScope === 'all' || id === member.id;
  const { activeSec, idleSec, avgMinPerReport, ready, drafts, finals, exported } =
    workMetrics(store, from, to, inScope);
  const totalSec = activeSec + idleSec;
  const efficiencyPct = totalSec > 0 ? Math.round((activeSec / totalSec) * 100) : 0;

  const empEvents = (store.events || []).filter(ev => {
    const day = toLocalDateStr(new Date(ev.timestamp));
    return inScope(ev.employeeId) && day >= from && day <= to;
  });



  const avgQuality = scopedCases.length
    ? Math.round(scopedCases.reduce((s, i) => s + i.quality.score, 0) / scopedCases.length)
    : null;
  const varItems = scopedCases.filter(i => i.quality.variationCoeff != null && i.quality.selectedCount >= 3);
  const avgVariation = varItems.length
    ? varItems.reduce((s, i) => s + i.quality.variationCoeff, 0) / varItems.length
    : null;

  const inProgCount = inProgressCases.length;
  const draftCount = draftCases.length;


  // Анализ качества по 6 автоматическим проверкам («Как я делаю отчёты»)
  const fsoCriteria = [
    { key: 'objectComplete', label: 'ЕГРН и реквизиты объекта' },
    { key: 'sharesValid', label: 'Долевая собственность (100%)' },
    { key: 'analogsCount', label: 'Минимум 3 аналога в выборке' },
    { key: 'analogsSources', label: 'Ссылки-первоисточники и цены' },
    { key: 'variationPass', label: 'Однородность выборки (V ≤ 33%)' },
    { key: 'logicValid', label: 'Логика дат, этажей, цен и дублей' },
  ].map(crit => {
    const total = scopedCases.length;
    const passed = scopedCases.filter(i => {
      const found = i.quality.checks.find(ch => ch.key === crit.key);
      return found && found.passed;
    }).length;
    const pct = total > 0 ? Math.round((passed / total) * 100) : 0;
    return { ...crit, passed, total, pct };
  });

  const fmtTimeHM = sec => {
    if (sec > 0 && sec < 60) return 'до 1 мин';
    const m = Math.round((sec || 0) / 60);
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return h > 0 ? `${h}ч ${rem}м` : `${rem}м`;
  };

  return `
    <div class="control-view productivity-view">
      <div class="control-header">
        <div class="work-heading"><h2>Моя работа</h2>${exampleSwitch()}</div>
        <button type="button" class="btn btn-primary" id="btn-prod-new-case">
          ${icon('plus')} Новое дело
        </button>
      </div>

      <div class="prod-scope-bar">
        <div class="city-filter-bar" role="group" aria-label="Область дел">
          <button type="button" class="city-pill ${prodScope === 'mine' ? 'active' : ''}" data-prod-scope="mine">
            Мои дела <span>${myCases.length}</span>
          </button>
          <button type="button" class="city-pill ${prodScope === 'all' ? 'active' : ''}" data-prod-scope="all">
            Все дела <span>${allCasesWithQuality.length}</span>
          </button>
        </div>
        <div class="control-filters-box">
          <div class="period-pills">
            <button type="button" class="city-pill ${controlPeriod === 'today' ? 'active' : ''}" data-ctrl-period="today">Сегодня</button>
            <button type="button" class="city-pill ${controlPeriod === 'week' ? 'active' : ''}" data-ctrl-period="week">Неделя</button>
            <button type="button" class="city-pill ${controlPeriod === 'month' ? 'active' : ''}" data-ctrl-period="month">Месяц</button>
            <button type="button" class="city-pill ${controlPeriod === 'custom' ? 'active' : ''}" data-ctrl-period="custom">Свой период</button>
          </div>

          ${controlPeriod === 'custom' ? `
            <div class="period-date-range">
              <span>с</span>
              <input type="date" id="control-date-from" value="${from}">
              <span>по</span>
              <input type="date" id="control-date-to" value="${to}">
            </div>
          ` : ''}
        </div>
      </div>

      <!-- 6 ключевых показателей оценщика -->
      <div class="control-kpi-grid">
        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">Готово</div>
            ${renderInfoBadge(`Уникальные дела, отмеченные готовыми за период. В Word выгружено дел — ${exported}. Чистовых файлов — ${finals}, черновиков — ${drafts}.`)}
          </div>
          <div class="kpi-val"><span data-anim-key="prod-done" data-anim-val="${ready}" data-anim-fmt="int">${ready}</span></div>
        </div>

        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">В очереди</div>
            ${renderInfoBadge(`В работе: <b data-anim-key="prod-inprog" data-anim-val="${inProgCount}" data-anim-fmt="int">${inProgCount}</b>. Черновики: <b data-anim-key="prod-draft" data-anim-val="${draftCount}" data-anim-fmt="int">${draftCount}</b>.`)}
          </div>
          <div class="kpi-val"><span data-anim-key="prod-pending" data-anim-val="${pendingCases.length}" data-anim-fmt="int">${pendingCases.length}</span></div>
        </div>

        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">Готовность</div>
            ${renderInfoBadge(`Средняя полнота заполнения дел: реквизиты, аналоги, доли и проверки ФСО.`)}
          </div>
          <div class="kpi-val" style="color: ${avgQuality == null ? 'var(--text-muted)' : (avgQuality >= 85 ? 'var(--green)' : (avgQuality >= 65 ? 'var(--amber)' : 'var(--red)'))};">
            ${avgQuality != null ? `<span data-anim-key="prod-quality" data-anim-val="${avgQuality}" data-anim-fmt="pct">${avgQuality}%</span>` : '—'}
          </div>
        </div>

        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">Вариация</div>
            ${renderInfoBadge(`Средний коэффициент вариации цен аналогов. Однородная выборка: V ≤ 33%.`)}
          </div>
          <div class="kpi-val">${avgVariation != null ? `<span data-anim-key="prod-var" data-anim-val="${avgVariation}" data-anim-fmt="dec2pct">${avgVariation.toFixed(2).replace('.', ',')}%</span>` : '—'}</div>
        </div>

        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">Время</div>
            ${renderInfoBadge(`Активное время за период. Простой после 45 секунд бездействия: <b data-anim-key="prod-idle" data-anim-val="${idleSec}" data-anim-fmt="hm">${fmtTimeHM(idleSec)}</b>. КПД: <b data-anim-key="prod-eff" data-anim-val="${efficiencyPct}" data-anim-fmt="pct">${efficiencyPct}%</b>.`)}
          </div>
          <div class="kpi-val"><span data-anim-key="prod-active" data-anim-val="${activeSec}" data-anim-fmt="hm">${fmtTimeHM(activeSec)}</span></div>
        </div>

        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">На отчёт</div>
            ${renderInfoBadge('Среднее время работы за выбранный период по делам, отмеченным готовыми в этот период. Дела без замеров исключены.')}
          </div>
          <div class="kpi-val">${avgMinPerReport != null ? `<span data-anim-key="prod-speed" data-anim-val="${avgMinPerReport}" data-anim-fmt="min">${avgMinPerReport} мин</span>` : '—'}</div>
        </div>
      </div>

      <!-- Основная рабочая сетка: заказы в работе + критерии ФСО -->
      <div class="prod-main-grid">
        <div class="prod-col-stack">
          <section class="control-panel">
            <div class="control-panel-head">
              <h3>Очередь</h3>
            </div>

            ${pendingCases.length === 0 ? `
              <div class="prod-empty-box">
                <div class="prod-empty-icon">${icon('check-circle-2')}</div>
                <div>
                  <strong>Нет открытых дел</strong>
                </div>
              </div>
            ` : `
              <div class="prod-tasks-list">
                ${pendingCases.map(({ caseItem: c, res, quality, owner }) => {
                  const statusClass = c.status === 'В работе' ? 'status-work' : 'status-draft';
                  const missingChecks = quality.checks.filter(ch => !ch.passed);
                  return `
                    <article class="prod-task-card" tabindex="0" data-card-open-case="${c.id}">
                      <div class="prod-task-top">
                        <div>
                          <div class="prod-task-title-row">
                            <span class="prod-case-num">№ ${c.number}</span>
                            <span class="badge ${statusClass}">${c.status}</span>
                          </div>
                          <div class="prod-task-addr">${cleanDisplayAddress(c.objectData.address) || 'Адрес не указан'}</div>
                          <div class="prod-task-meta">
                            ${c.objectData.client || '—'} · ${sqm(c.objectData.area)}${prodScope === 'all' ? ` · ${owner.shortName}` : ''}
                          </div>
                        </div>

                        <div class="prod-task-price">
                          <strong>${res.total ? money(res.total) : 'В расчёте'}</strong>
                          <span>${res.pricePerSqm ? moneyPerSqm(res.pricePerSqm) : ''}</span>
                        </div>
                      </div>

                      <div class="prod-task-footer">
                        <div class="prod-missing-inline">
                          ${missingChecks.length === 0
                            ? `<span class="prod-missing-ok">${icon('check')} Готово к сдаче</span>`
                            : `<span class="prod-missing-lbl">Пройдено ${quality.passedCount} из ${quality.totalChecks}</span> ${missingChecks.map(ch => `<span class="prod-missing-tag">${ch.label}</span>`).join('')}`
                          }
                        </div>
                        <button type="button" class="case-forward" aria-label="Открыть дело № ${escAttr(c.number)}" data-action="open-case" data-id="${c.id}">${icon('arrow-right')}</button>
                      </div>
                    </article>
                  `;
                }).join('')}
              </div>
            `}
          </section>

          <!-- Уже сделанные отчёты -->
          <section class="control-panel">
            <div class="control-panel-head">
              <h3>Готовые отчёты</h3>
            </div>

            ${doneCases.length === 0 ? `
              <div class="control-empty">Пока нет отчётов</div>
            ` : `
              <div class="prod-done-list">
                ${doneCases.map(({ caseItem: c, res, quality, owner }) => `
                  <div class="prod-done-row" data-card-open-case="${c.id}">
                    <div class="prod-done-info">
                      <div class="prod-done-title">
                        <strong>№ ${c.number}</strong>
                      </div>
                      <div class="prod-done-sub">${cleanDisplayAddress(c.objectData.address)} · ${c.objectData.client}${prodScope === 'all' ? ` · ${owner.shortName}` : ''}</div>
                    </div>
                    <div class="prod-done-right">
                      <div class="prod-done-sum">${res.total ? money(res.total) : '—'}</div>
                      <button type="button" class="case-forward" aria-label="Открыть дело № ${escAttr(c.number)}" data-action="open-case" data-id="${c.id}">${icon('arrow-right')}</button>
                    </div>
                  </div>
                `).join('')}
              </div>
            `}
          </section>

          <section class="control-panel prod-history-full">
            <div class="control-panel-head" style="display: flex; justify-content: space-between; align-items: center;">
              <h3>История действий</h3>
              ${renderInfoBadge('Журнал последних действий по делам за выбранный период.')}
            </div>

            <div class="control-feed control-feed-wide">
              ${empEvents.length === 0 ? `
                <div class="control-empty">За выбранный период действий пока не зафиксировано.</div>
              ` : empEvents.slice(0, 12).map(ev => {
                const d = new Date(ev.timestamp);
                const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                const dateStr = `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
                return `
                  <div class="control-feed-item ${ev.isWarning ? 'warning' : ''}">
                    <div class="feed-time">${dateStr} ${timeStr}</div>
                    <div class="feed-body">
                      <div class="feed-top">
                        <span class="feed-action">${ev.label}</span>
                        ${ev.caseNumber ? `<span class="feed-case">Дело № ${ev.caseNumber}</span>` : ''}
                      </div>
                      ${ev.details ? `<div class="feed-details">${escAttr(ev.details)}</div>` : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </section>
        </div>

        <!-- Правая колонка: Готовность дел к сдаче + Мои реквизиты оценщика -->
        <div class="prod-col-stack">
          <section class="control-panel fso-dashboard-card">
            <div class="control-panel-head">
              <h3>Проверки ФСО</h3>
              <div style="display: flex; align-items: center; gap: 8px;">
                ${renderInfoBadge(`Выбрано дел: ${scopedCases.length}. Процент показывает среднюю готовность. В каждой строке указано число дел, прошедших проверку.`)}
              </div>
            </div>

            ${scopedCases.length === 0 ? `
              <div class="control-empty">Нет дел для анализа критериев.</div>
            ` : (() => {
              const overallPct = avgQuality != null ? avgQuality : 0;
              const fullReadyCases = scopedCases.filter(i => i.quality.canMarkReady).length;
              const weakCriterion = [...fsoCriteria].sort((a, b) => a.pct - b.pct)[0];
              const failedCritCount = fsoCriteria.filter(cr => cr.pct < 100).length;

              return `
                <div class="checks-summary">
                  <strong>${overallPct}%</strong>
                  <div>К сдаче · ${fullReadyCases} из ${scopedCases.length}
                    <div>${failedCritCount ? 'Требуют внимания · ' + failedCritCount : 'Все проверки пройдены'}</div>
                  </div>
                </div>
                <ul class="checks-list">
                  ${fsoCriteria.map(cr => `
                    <li class="${cr.pct === 100 ? 'passed' : 'pending'}">
                      ${icon(cr.pct === 100 ? 'check' : 'alert-circle')}
                      <span>${cr.label}</span>
                      <strong>${cr.passed} из ${cr.total}</strong>
                    </li>`).join('')}
                </ul>
                ${weakCriterion && weakCriterion.pct < 100 ? `
                  <div class="fso-focus-foot">
                    ${icon('info')}
                    <span><b>Проверить:</b> «${weakCriterion.label}» — выполнено у ${weakCriterion.passed} из ${weakCriterion.total} дел (${weakCriterion.pct}%).</span>
                  </div>
                ` : ''}
              `;
            })()}
          </section>

          <!-- Мои реквизиты для автоподстановки в дела и Таблицу 7 отчёта -->
          ${(() => {
            const profFields = [
              ['ФИО оценщика', member.name],
              ['СРО и свидетельство', member.sroCert || member.sroName],
              ['Квалаттестат', member.qualAttest],
              ['Страхование', member.insurance],
              ['Стаж и контакты', [member.experience, member.phone, member.email].filter(Boolean).join(' · ')],
            ];
            const filledCount = profFields.filter(([, v]) => String(v || '').trim().length > 0).length;
            return `
              <section class="control-panel prod-profile-card">
                <div class="control-panel-head">
                  <h3>Реквизиты ${renderInfoBadge('Сведения переносятся в новые дела и в таблицу 7 отчёта Word.')}</h3>
                  <button type="button" class="btn btn-secondary btn-sm" id="btn-prod-edit-profile">
                    ${icon('edit-3')} Изменить
                  </button>
                </div>
                <details class="prod-profile-details" ${filledCount < profFields.length ? 'open' : ''}>
                  <summary>Заполнено ${filledCount} из ${profFields.length} ${icon('chevron-down')}</summary>
                  <div class="prod-profile-list">
                  ${profFields.map(([lbl, val]) => {
                    const clean = String(val || '').trim();
                    return `
                      <div class="prod-profile-row ${clean ? '' : 'is-missing'}">
                        <span class="prod-profile-lbl">${lbl}</span>
                        <span class="prod-profile-val">${clean ? escAttr(clean) : 'Не заполнено — нажмите «Изменить»'}</span>
                      </div>
                    `;
                  }).join('')}
                  </div>
                </details>
              </section>
            `;
          })()}
        </div>
      </div>


    </div>
  `;
}

/**
 * Раздел «Настройки» — оформление, удобство для глаз, параметры оценки и резервные копии
 */
function renderSettingsView() {
  const s = userSettings;
  const member = getActiveMember();
  const isManager = currentProfile.role === 'manager';
  const appraisers = TEAM_MEMBERS.filter(m => m.role === 'appraiser');
  const inProgressCount = cases.filter(c => c.status === 'В работе').length;
  const readyCount = cases.filter(c => c.status === 'Готов').length;
  const baseCities = ['Тольятти', 'Самара', 'Сызрань', 'Новокуйбышевск', 'Жигулёвск'];
  const allCities = Array.from(new Set([...baseCities, ...(Array.isArray(s.customCities) ? s.customCities : []), s.defaultCity].filter(Boolean)));

  return `
    <div class="settings-page">
      <div class="dashboard-heading" style="margin-bottom: 22px;">
        <div>
          <h2>Настройки</h2>
        </div>
        <button type="button" class="btn btn-secondary" id="btn-settings-reset">
          ${icon('rotate-ccw')} Сбросить настройки
        </button>
      </div>

      ${isManager ? `
        <section class="settings-card staff-card">
          <h3>Команда</h3>
          <form id="staff-add">
            <input class="form-input" name="name" required maxlength="100" aria-label="ФИО оценщика" placeholder="Фамилия Имя Отчество">
            <button type="submit" class="btn btn-primary">${icon('plus')} Добавить оценщика</button>
          </form>
        </section>` : ''}
      <div class="settings-grid">
        <!-- 1. Внешний вид и комфорт для глаз -->
        <section class="settings-card">
          <div class="settings-card-head">
            <span class="settings-card-icon">${icon('eye')}</span>
            <div>
              <h3>Интерфейс ${renderInfoBadge('Крупный шрифт, контрастность и тема оформления')}</h3>
            </div>
          </div>

          <div class="settings-row">
            <div class="settings-row-info">
              <strong>Тема оформления ${renderInfoBadge('Переключает интерфейс между светлой дневной и тёмной вечерней темой. Сохраняется автоматически.')}</strong>
              <span>${s.theme === 'dark' ? 'Включена тёмная тема' : 'Включена светлая тема'}</span>
            </div>
            <button type="button" class="theme-pill-toggle theme-pill-inline ${s.theme === 'dark' ? 'is-dark' : ''}" id="btn-settings-theme-toggle" role="switch" aria-checked="${s.theme === 'dark' ? 'true' : 'false'}" title="Переключить тему">
              <span class="theme-pill-track">
                <span class="theme-pill-thumb"></span>
                <span class="theme-pill-opt sun" aria-hidden="true">${icon('sun')}</span>
                <span class="theme-pill-opt moon" aria-hidden="true">${icon('moon')}</span>
              </span>
            </button>
          </div>

          <div class="settings-row font-choice">
            <strong>Шрифт интерфейса</strong>
            <div class="font-options" role="group" aria-label="Шрифт интерфейса">
              ${Object.entries({
                golos: 'Golos Text', lora: 'Lora', nunito: 'Nunito', condensed: 'Roboto Condensed',
                mono: 'JetBrains Mono', inter: 'Inter', manrope: 'Manrope', onest: 'Onest',
              }).map(([id, name]) => `
                <button type="button" data-set-setting="fontFamily" data-set-val="${id}" aria-pressed="${s.fontFamily === id}">
                  <strong>${name}</strong><span>Оценка 123</span>
                </button>`).join('')}
            </div>
          </div>

          <div class="settings-row">
            <div class="settings-row-info">
              <strong>Размер текста ${renderInfoBadge('Масштаб текста в интерфейсе от 80% до 150%. Размер шрифта в отчёте не меняется.')}</strong>
            </div>
            <div class="analogs-seg settings-font-seg" role="group">
              ${['compact', 'small', 'normal', 'large', 'xlarge', 'xxlarge', 'xxxlarge', 'max'].map((size, index) => `
                <button type="button" class="analogs-seg-btn ${s.fontSize === size ? 'active' : ''}" aria-pressed="${s.fontSize === size}" data-set-setting="fontSize" data-set-val="${size}">${80 + 10 * index}%</button>
              `).join('')}
            </div>
          </div>

          <div class="settings-row">
            <div class="settings-row-info">
              <strong>Повышенная контрастность ${renderInfoBadge('Усиливает чёткость рамок, разделителей таблиц и второстепенных подписей.')}</strong>
            </div>
            <button type="button" class="settings-switch ${s.highContrast ? 'on' : ''}" data-toggle-setting="highContrast" aria-label="Повышенная контрастность" role="switch" aria-checked="${s.highContrast}">
              <span class="settings-switch-thumb"></span>
            </button>
          </div>

          <div class="settings-row">
            <div class="settings-row-info">
              <strong>Плотность таблиц ${renderInfoBadge('«Свободная» даёт больше воздуха между строками; «Компактная» умещает больше дел и аналогов на одном экране.')}</strong>
            </div>
            <div class="analogs-seg" role="group">
              <button type="button" class="analogs-seg-btn ${s.tableDensity === 'comfortable' ? 'active' : ''}" data-set-setting="tableDensity" data-set-val="comfortable">Свободная</button>
              <button type="button" class="analogs-seg-btn ${s.tableDensity === 'compact' ? 'active' : ''}" data-set-setting="tableDensity" data-set-val="compact">Компактная</button>
            </div>
          </div>

          <div class="settings-row">
            <div class="settings-row-info">
              <strong>Закрепить боковое меню ${renderInfoBadge('Если включено, левое меню всегда остаётся раскрытым с названиями разделов.')}</strong>
            </div>
            <button type="button" class="settings-switch ${isSidebarPinned ? 'on' : ''}" data-toggle-setting="sidebarPinned" aria-label="Закрепить боковое меню" role="switch" aria-checked="${isSidebarPinned}">
              <span class="settings-switch-thumb"></span>
            </button>
          </div>
        </section>

        <!-- 2. Параметры оценки по умолчанию -->
        <section class="settings-card">
          <div class="settings-card-head">
            <span class="settings-card-icon">${icon('sliders')}</span>
            <div>
              <h3>Новые дела ${renderInfoBadge('Подставляются автоматически при создании нового отчёта')}</h3>
            </div>
          </div>

          <div class="settings-form-grid">
            <div class="form-field">
              <label>Базовый город ${renderInfoBadge('Подставляется в поле адреса при создании нового дела. Ниже можно добавить любой свой город.')}</label>
              <select data-select-setting="defaultCity">
                ${allCities.map(city =>
                  `<option value="${escAttr(city)}" ${s.defaultCity === city ? 'selected' : ''}>г. ${escAttr(city)}</option>`
                ).join('')}
              </select>
            </div>

            <div class="form-field">
              <label>Скидка на торг по умолчанию ${renderInfoBadge('Корректировка к ценам предложений на открытом рынке по справочнику Лейфера (обычно −6%).')}</label>
              <select data-select-setting="defaultTradeAdjustment">
                ${[-5.0, -6.0, -7.0, -8.0, -10.0].map(v =>
                  `<option value="${v}" ${Number(s.defaultTradeAdjustment) === v ? 'selected' : ''}>${v.toFixed(1).replace('.', ',')}%</option>`
                ).join('')}
              </select>
            </div>
          </div>

          <div class="settings-add-city-row">
            <input type="text" id="input-settings-new-city" placeholder="Добавить свой город (например: Саратов, Казань)…">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-settings-add-city">
              ${icon('plus')} Добавить
            </button>
          </div>

          <div class="settings-form-grid">
            <div class="form-field">
              <label>Типовой материал стен ${renderInfoBadge('Используется по умолчанию для новых карточек и влияет на расчёт поправки на материал стен.')}</label>
              <select data-select-setting="defaultWallMaterial">
                ${[['панель', 'Панель'], ['кирпич', 'Кирпич'], ['монолит', 'Монолит']].map(([val, lbl]) =>
                  `<option value="${val}" ${s.defaultWallMaterial === val ? 'selected' : ''}>${lbl}</option>`
                ).join('')}
              </select>
            </div>

            <div class="form-field">
              <label>Формат осмотра по умолчанию ${renderInfoBadge('Определяет стандартную формулировку в разделе осмотра Word-отчёта.')}</label>
              <select data-select-setting="defaultInspectionAccess">
                <option value="provided" ${s.defaultInspectionAccess === 'provided' ? 'selected' : ''}>Натурный осмотр с фотофиксацией</option>
                <option value="no_access" ${s.defaultInspectionAccess === 'no_access' ? 'selected' : ''}>Без доступа (по документам и фото)</option>
              </select>
            </div>
          </div>

          <div class="form-field" style="margin-bottom: 0;">
            <label>Класс жилья по умолчанию (разд. 9.2) ${renderInfoBadge('Классификация квартир из «Справочника оценщика недвижимости» Лейфера Л.А., попадает в раздел 9.2 отчёта.')}</label>
            <select data-select-setting="defaultHousingClass">
              ${[
                'массовое жилье советской постройки',
                'современное жилье эконом-класса',
                'жилье комфорт-класса',
                'жилье бизнес-класса',
              ].map(cls => `<option value="${escAttr(cls)}" ${s.defaultHousingClass === cls ? 'selected' : ''}>${escAttr(cls)}</option>`).join('')}
            </select>
          </div>
        </section>

        <!-- 3. Генерация Word-отчёта и периодические справочники -->
        <section class="settings-card">
          <div class="settings-card-head">
            <span class="settings-card-icon">${icon('file-text')}</span>
            <div>
              <h3>Отчёт и справочники ${renderInfoBadge('Статика шаблона ООО «РусОценка» (неизменная основа) и общие справочники зелёной зоны (раз в 3–4 мес.)')}</h3>
            </div>
          </div>

          <div class="settings-row">
            <div class="settings-row-info">
              <strong>Предупреждать о критериях ФСО ${renderInfoBadge('Если в деле не хватает аналогов, ссылок или долей до 100%, программа предупредит перед скачиванием Word и добавит пометку _ПРОЕКТ.')}</strong>
              <span>Спрашивать подтверждение для черновиков</span>
            </div>
            <button type="button" class="settings-switch ${s.warnBeforeDraftWord ? 'on' : ''}" data-toggle-setting="warnBeforeDraftWord" aria-label="Предупреждать о критериях ФСО" role="switch" aria-checked="${s.warnBeforeDraftWord}">
              <span class="settings-switch-thumb"></span>
            </button>
          </div>

          <div class="settings-action-bar">
            <button type="button" class="btn btn-secondary" id="btn-settings-periodic-refs">
              ${icon('book-open')} Справочники отчёта (полис, 9.1, ссылки)
            </button>
          </div>
        </section>

        <!-- 4. Профиль оценщика и учёт времени -->
        <section class="settings-card">
          <div class="settings-card-head">
            <span class="settings-card-icon">${icon('user-check')}</span>
            <div>
              <h3>Профиль и доступ ${renderInfoBadge('Текущий специалист и реквизиты СРО для отчёта')}</h3>
            </div>
          </div>

          <div class="settings-row">
            <div class="settings-row-info">
              <strong>Режим работы ${renderInfoBadge('«Оценщик» — работа со своими делами. «Руководитель» — общий контроль команды, журнала активности и системных параметров.')}</strong>
            </div>
            <div class="analogs-seg" role="group">
              <button type="button" class="analogs-seg-btn ${!isManager ? 'active' : ''}" data-role-switch="appraiser">Оценщик</button>
              <button type="button" class="analogs-seg-btn ${isManager ? 'active' : ''}" data-role-switch="manager">Руководитель</button>
            </div>
          </div>

          ${!isManager ? `
            <div class="form-field" style="margin: 10px 0;">
              <label>Текущий оценщик</label>
              <select id="settings-emp-select">
                ${appraisers.map(m => `<option value="${m.id}" ${m.id === member.id ? 'selected' : ''}>${m.name}</option>`).join('')}
              </select>
            </div>
          ` : `
            <div class="form-field" style="margin: 10px 0;">
              <label>Порог простоя таймера активности (только руководитель) ${renderInfoBadge('Через сколько секунд без движения мыши и клавиатуры программа перестаёт засчитывать активное рабочее время и начинает считать простой. Менять может только руководитель.')}</label>
              <select data-select-setting="idleTimeoutSec">
                ${[[30, '30 секунд'], [45, '45 секунд (стандарт)'], [60, '60 секунд'], [90, '90 секунд']].map(([sec, lbl]) =>
                  `<option value="${sec}" ${Number(s.idleTimeoutSec) === sec ? 'selected' : ''}>${lbl}</option>`
                ).join('')}
              </select>
            </div>
          `}

          <div class="settings-action-bar">
            <button type="button" class="btn btn-secondary" id="btn-settings-edit-profile" title="СРО, аттестат, полис" aria-label="Реквизиты оценщика: СРО, аттестат, полис">
              ${icon('id-card')} Реквизиты оценщика
            </button>
          </div>
        </section>

        <!-- 5. Данные и резервные копии -->
        <section class="settings-card settings-card-wide">
          <div class="settings-card-head">
            <span class="settings-card-icon">${icon('database')}</span>
            <div>
              <h3>Данные и резервные копии ${renderInfoBadge('Все дела сохраняются локально в браузере. Резервная копия (.json) позволяет перенести все дела на другой компьютер или восстановить их.')}</h3>
              <p>В реестре: <b>${cases.length}</b> дел (${inProgressCount} в работе, ${readyCount} готовых).</p>
            </div>
          </div>

          <div class="settings-action-bar" style="flex-wrap: wrap; gap: 10px;">
            <button type="button" class="btn btn-primary" id="btn-settings-export-backup">
              ${icon('download')} Скачать резервную копию (.json)
            </button>
            <button type="button" class="btn btn-secondary" id="btn-settings-import-backup">
              ${icon('upload')} Восстановить из копии
            </button>
            <button type="button" class="btn btn-danger" id="btn-settings-reset-demo" style="margin-left: auto;">
              ${icon('refresh-cw')} Сбросить демо-дела
            </button>
          </div>
        </section>
      </div>
    </div>
  `;
}

/**
 * Рендер рабочего места по открытому делу
 */
function renderCaseWorkspaceView(activeCase) {
  if (!activeCase) return '<div class="notice">Дело не выбрано</div>';

  const res = calculateValuation(activeCase.objectData, activeCase.analogs, activeCase.objectData.tradeAdjustment);
  const quality = evaluateCaseQuality(activeCase, res);

  return `
    <!-- Case Sub-Tabs Navigation -->
    <div class="case-tabs-nav">
      <button class="case-tab-btn ${activeTab === 'object' ? 'active' : ''}" data-tab="object">
        ${icon('home')} Объект оценки
      </button>
      <button class="case-tab-btn ${activeTab === 'analogs' ? 'active' : ''}" data-tab="analogs">
        ${icon('layers')} Аналоги и поправки
      </button>
      <button class="case-tab-btn ${activeTab === 'calculation' ? 'active' : ''}" data-tab="calculation">
        ${icon('calculator')} Расчёт и доли
      </button>
      <button class="case-tab-btn ${activeTab === 'report' ? 'active' : ''}" data-tab="report">
        ${icon('file-text')} Готовый документ
      </button>
      <div class="case-tabs-right">
        <span class="case-status-label">Статус:</span>
        <div class="case-status-select-wrap">
          <select id="case-status-select" aria-label="Статус дела" class="compact-select">
            <option value="В работе" ${activeCase.status === 'В работе' ? 'selected' : ''}>В работе</option>
            <option value="Готов" ${activeCase.status === 'Готов' ? 'selected' : ''}>Готов</option>
            <option value="Черновик" ${activeCase.status === 'Черновик' ? 'selected' : ''}>Черновик</option>
          </select>
        </div>
      </div>
    </div>

    <!-- Active Tab Body with smooth slide-fade entrance -->
    <div class="case-tab-pane" data-tab-pane="${activeTab}" id="case-tab-pane">
      ${activeTab === 'object' ? renderTabObject(activeCase) : ''}
      ${activeTab === 'analogs' ? renderAnalogWorkspace(activeCase, res) : ''}
      ${activeTab === 'calculation' ? renderTabCalculation(activeCase, res) : ''}
      ${activeTab === 'report' ? renderTabReport(activeCase, res) : ''}
    </div>
  `;
}

/**
 * Вкладка 1: Параметры объекта оценки
 */
function renderTabObject(activeCase) {
  const o = activeCase.objectData;
  const shares = o.shares || [];
  const sharesSum = sumSharesFraction(shares);
  const remShare = getRemainingShareFraction(shares);
  const isFull100 = sharesSum.num === sharesSum.den && sharesSum.den > 0;

  return `
    <div class="object-flow">
      <div class="object-flow-top">
        <div>
          <h3>Параметры объекта ${renderInfoBadge('Последовательное заполнение данных по договору, выписке ЕГРН и акту осмотра')}</h3>
        </div>
        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-show-case-map">${icon('map-pin')} Показать на карте</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-case-sources">${icon('history')} Источники</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-import-egrn-modal" title="Автозаполнение из ЕГРН, техпаспорта БТИ, договора, заявки, фото или буфера">
            ${icon('file-up')} Импорт данных
          </button>
          <button class="btn btn-primary btn-sm" id="btn-save-obj">${icon('check')} Сохранить изменения</button>
        </div>
      </div>

      <form id="form-case-object" class="object-steps">
        <!-- Шаг 1: Реквизиты дела и договора -->
        <section class="obj-step-card">
          <div class="obj-step-head">
            <span class="obj-step-num">1</span>
            <div>
              <h4>Дело и договор ${renderInfoBadge('Основные реквизиты отчёта и заказчика')}</h4>
            </div>
          </div>
          <div class="form-grid-3" style="margin-bottom: 14px;">
            <div class="form-field">
              <label>Номер отчёта / дела</label>
              <input type="text" name="reportNumber" value="${escAttr(o.reportNumber)}" required>
            </div>
            <div class="form-field">
              <label>Дата оценки</label>
              <input type="date" name="valuationDate" value="${escAttr(o.valuationDate)}" required>
            </div>
            <div class="form-field">
              <label>Дата составления отчёта</label>
              <input type="date" name="reportDate" value="${escAttr(o.reportDate || o.valuationDate)}" required>
            </div>
          </div>
          <div class="form-grid-2" style="margin-bottom: 14px;">
            <div class="form-field">
              <label>Заказчик оценки (ФИО)</label>
              <input type="text" name="client" value="${escAttr(o.client)}" required>
            </div>
            <div class="form-field">
              <label>Паспортные данные заказчика</label>
              <input type="text" name="clientPassport" value="${escAttr(o.clientPassport)}" placeholder="Серия, номер, кем и когда выдан">
            </div>
          </div>
          <div class="form-grid-2" style="margin-bottom: 14px;">
            <div class="form-field">
              <label>Адрес регистрации заказчика</label>
              <input type="text" name="clientAddress" value="${escAttr(o.clientAddress)}" placeholder="г. Тольятти, ул. ...">
            </div>
            <div class="form-field">
              <label>Цель оценки</label>
              <input type="text" name="purpose" value="${escAttr(o.purpose)}">
            </div>
          </div>
          <div class="form-grid-2">
            <div class="form-field">
              <label>Оценщик по делу (Таблица 7 и подпись в отчёте)</label>
              <select name="appraiserId" id="case-appraiser-select">
                ${getResolvedTeamMembers().map(m => `
                  <option value="${m.id}" ${(o.appraiserId || activeCase.assignedTo) === m.id ? 'selected' : ''}>
                    ${m.name} (${m.roleLabel})
                  </option>
                `).join('')}
              </select>
            </div>
            <div class="form-field" style="display: flex; flex-direction: column; justify-content: flex-end;">
              <button type="button" class="btn btn-secondary" id="btn-edit-appraiser-profile" title="СРО, аттестат, полис" aria-label="Реквизиты оценщика: СРО, аттестат, полис">
                ${icon('user-check')} Реквизиты оценщика
              </button>
            </div>
          </div>
        </section>

        <!-- Шаг 2: Характеристики из ЕГРН -->
        <section class="obj-step-card">
          <div class="obj-step-head">
            <span class="obj-step-num">2</span>
            <div>
              <h4>ЕГРН и характеристики объекта ${renderInfoBadge('Сведения из выписки ЕГРН и правоустанавливающих документов')}</h4>
            </div>
          </div>
          <div class="form-field" style="margin-bottom: 14px;">
            <label>Полный адрес объекта оценки</label>
            <input type="text" name="address" value="${escAttr(o.address)}" required>
          </div>
          <div class="form-grid-3" style="margin-bottom: 14px;">
            <div class="form-field">
              <label>Кадастровый номер</label>
              <input type="text" name="cadastralNumber" value="${escAttr(o.cadastralNumber)}" required>
            </div>
            <div class="form-field">
              <label>Дата выписки ЕГРН</label>
              <input type="date" name="egrnDate" value="${escAttr(o.egrnDate)}">
            </div>
            <div class="form-field">
              <label>Материал стен здания</label>
              <select name="wallMaterial">
                <option value="панель" ${o.wallMaterial === 'панель' ? 'selected' : ''}>Панель</option>
                <option value="кирпич" ${o.wallMaterial === 'кирпич' ? 'selected' : ''}>Кирпич</option>
                <option value="монолит" ${o.wallMaterial === 'монолит' ? 'selected' : ''}>Монолит</option>
              </select>
            </div>
          </div>
          <div class="form-grid-2" style="margin-bottom: 14px;">
            <div class="form-field">
              <label>Основание регистрации права</label>
              <input type="text" name="basisDoc" value="${escAttr(o.basisDoc)}" placeholder="Договор купли-продажи от ...">
            </div>
            <div class="form-field">
              <label>Ограничения / обременения</label>
              <input type="text" name="encumbrances" value="${escAttr(o.encumbrances || 'Не зарегистрировано')}">
            </div>
          </div>
          <div class="form-grid-4">
            <div class="form-field">
              <label>Комнат</label>
              <input type="number" min="1" max="10" name="rooms" value="${escAttr(o.rooms || 1)}" required>
            </div>
            <div class="form-field">
              <label>Общая площадь (м²)</label>
              <input type="number" step="0.01" name="area" value="${escAttr(o.area)}" required>
            </div>
            <div class="form-field">
              <label>Этаж</label>
              <input type="number" name="floor" value="${escAttr(o.floor)}" required>
            </div>
            <div class="form-field">
              <label>Этажность дома</label>
              <input type="number" name="totalFloors" value="${escAttr(o.totalFloors)}" required>
            </div>
          </div>
        </section>

        <!-- Шаг 3: Акт осмотра -->
        <section class="obj-step-card">
          <div class="obj-step-head">
            <span class="obj-step-num">3</span>
            <div>
              <h4>Осмотр и состояние ${renderInfoBadge('Отделка, оснащение и формат проведения осмотра')}</h4>
            </div>
          </div>
          <div class="form-grid-3" style="margin-bottom: 14px;">
            <div class="form-field">
              <label for="field-finish">Тип внутренней отделки</label>
              <select name="finish" id="field-finish">
                <option value="улучшенная" ${o.finish === 'улучшенная' ? 'selected' : ''}>Улучшенная (современный ремонт)</option>
                <option value="простая" ${o.finish === 'простая' ? 'selected' : ''}>Простая (типовой ремонт)</option>
                <option value="дизайнерская" ${o.finish === 'дизайнерская' ? 'selected' : ''}>Дизайнерская (высококачественная)</option>
                <option value="черновая" ${o.finish === 'черновая' ? 'selected' : ''}>Без отделки (черновая)</option>
              </select>
            </div>
            <div class="form-field">
              <label for="field-condition">Физическое состояние</label>
              <select name="condition" id="field-condition">
                <option value="хорошее" ${o.condition === 'хорошее' ? 'selected' : ''}>Хорошее (дефекты отсутствуют)</option>
                <option value="отличное" ${o.condition === 'отличное' ? 'selected' : ''}>Отличное</option>
                <option value="удовлетворительное" ${o.condition === 'удовлетворительное' ? 'selected' : ''}>Удовлетворительное</option>
                <option value="требует ремонта" ${o.condition === 'требует ремонта' ? 'selected' : ''}>Требует ремонта</option>
              </select>
            </div>
            <div class="form-field">
              <label>Санузел</label>
              <select name="bathroom">
                <option value="Раздельный" ${(o.bathroom || 'Раздельный') === 'Раздельный' ? 'selected' : ''}>Раздельный</option>
                <option value="Совмещённый" ${o.bathroom === 'Совмещённый' ? 'selected' : ''}>Совмещённый</option>
                <option value="Несколько" ${o.bathroom === 'Несколько' ? 'selected' : ''}>Несколько</option>
              </select>
            </div>
          </div>
          <div class="form-grid-3">
            <div class="form-field">
              <label>Балкон / лоджия</label>
              <select name="balcony">
                <option value="да" ${(o.balcony || 'да') !== 'нет' ? 'selected' : ''}>Есть</option>
                <option value="нет" ${o.balcony === 'нет' ? 'selected' : ''}>Нет</option>
              </select>
            </div>
            <div class="form-field">
              <label>Мебель и техника</label>
              <select name="furniture">
                <option value="да" ${(o.furniture || 'да') !== 'нет' ? 'selected' : ''}>Есть</option>
                <option value="нет" ${o.furniture === 'нет' ? 'selected' : ''}>Нет</option>
              </select>
            </div>
            <div class="form-field">
              <label>Доступ при осмотре</label>
              <select name="inspectionAccess">
                <option value="provided" ${(o.inspectionAccess || 'provided') === 'provided' ? 'selected' : ''}>Натурный осмотр с фотофиксацией</option>
                <option value="no_access" ${o.inspectionAccess === 'no_access' ? 'selected' : ''}>Доступ не предоставлен (по документам и фото)</option>
              </select>
            </div>
          </div>
        </section>

        <!-- Дополнительно: дом и локальное окружение -->
        <details class="obj-step-card obj-accordion">
          <summary class="obj-accordion-summary">
            <span class="obj-step-num">+</span>
            <div style="flex: 1;">
              <h4>Дополнительно: дом и локальное окружение</h4>
              <p>ДомКлик, характеристики здания и инфраструктура в радиусе 1 км</p>
            </div>
            <span class="obj-accordion-chevron">${icon('chevron-down')}</span>
          </summary>
          <div class="obj-accordion-body">
            <div class="form-grid-3" style="margin-bottom: 14px;">
              <div class="form-field">
                <label>Ссылка на дом (ДомКлик)</label>
                <input type="url" name="domclickUrl" value="${escAttr(o.domclickUrl)}" placeholder="https://tolyatti.domclick.ru/building/...">
              </div>
              <div class="form-field">
                <label>Год постройки</label>
                <input type="text" name="buildYear" value="${escAttr(o.buildYear)}" placeholder="1983">
              </div>
              <div class="form-field">
                <label>Серия / тип дома</label>
                <input type="text" name="series" value="${escAttr(o.series)}" placeholder="121">
              </div>
            </div>
            <div class="form-grid-2" style="margin-bottom: 14px;">
              <div class="form-field">
                <label>Детская площадка</label>
                <select name="playground">
                  <option value="да" ${(o.playground || 'да') === 'да' ? 'selected' : ''}>да</option>
                  <option value="нет" ${o.playground === 'нет' ? 'selected' : ''}>нет</option>
                </select>
              </div>
              <div class="form-field">
                <label>Спортивная площадка</label>
                <select name="sportsGround">
                  <option value="да" ${o.sportsGround === 'да' ? 'selected' : ''}>да</option>
                  <option value="нет" ${(o.sportsGround || 'нет') === 'нет' ? 'selected' : ''}>нет</option>
                </select>
              </div>
            </div>
            <div class="form-grid-3" style="margin-bottom: 14px;">
              <div class="form-field">
                <label>Защищённость подъезда (домофон)</label>
                <input type="text" name="entranceSecurity" value="${escAttr(o.entranceSecurity || 'на входе в подъезд – железная дверь, домофон')}">
              </div>
              <div class="form-field">
                <label>Парковка</label>
                <input type="text" name="parking" value="${escAttr(o.parking || 'стихийная парковка возле дома')}">
              </div>
              <div class="form-field">
                <label>Расстояние до остановки</label>
                <input type="text" name="stopDistance" value="${escAttr(o.stopDistance || 'в шаговой доступности.')}">
              </div>
            </div>
            <div class="form-grid-2" style="margin-bottom: 14px;">
              <div class="form-field">
                <label>Класс жилья (Лейфер, разд. 9.2)</label>
                <select name="housingClass">
                  ${[
                    'массовое жилье советской постройки',
                    'современное жилье эконом-класса',
                    'жилье комфорт-класса',
                    'жилье бизнес-класса',
                    'жилье элитного класса',
                  ].map(cls => `<option value="${escAttr(cls)}" ${(o.housingClass || 'массовое жилье советской постройки') === cls ? 'selected' : ''}>${escAttr(cls)}</option>`).join('')}
                </select>
              </div>
              <div class="form-field">
                <label>Газоснабжение / плита (табл. 8.3)</label>
                <select name="gasSupply">
                  ${[
                    ['автономное', 'Газ (автономное)'],
                    ['центральное', 'Газ (центральное)'],
                    ['отсутствует (электроплиты)', 'Электроплиты (без газа)'],
                  ].map(([val, label]) => `<option value="${escAttr(val)}" ${(o.gasSupply || 'автономное') === val ? 'selected' : ''}>${escAttr(label)}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="form-field" style="margin-bottom: 14px;">
              <label>Описание окружения и благоустройства</label>
              <input type="text" name="envDesc" value="${escAttr(o.envDesc ?? '')}" placeholder="Проверьте на месте или добавьте с карты">
            </div>
            <div class="form-field">
              <label>Инфраструктура в пределах 1 км</label>
              <div class="infra-checks-grid">
                ${[
                  ['school', 'Школа'],
                  ['kindergarten', 'Детский сад'],
                  ['bank', 'Отделение банка'],
                  ['services', 'Служба быта'],
                  ['retail', 'Торговые предприятия'],
                  ['pharmacy', 'Аптека'],
                ].map(([key, label]) => {
                  const checked = (o.infra && typeof o.infra[key] === 'boolean') ? o.infra[key] : DEFAULT_INFRA[key];
                  return `
                    <label class="infra-check-item">
                      <input type="checkbox" name="infra_${key}" ${checked ? 'checked' : ''}>
                      <span>${label}</span>
                    </label>
                  `;
                }).join('')}
              </div>
            </div>
          </div>
        </details>
      </form>

      <!-- Шаг 4: Долевая собственность -->
      <section class="obj-step-card">
        <div class="obj-step-head" style="justify-content: space-between; flex-wrap: wrap; gap: 12px;">
          <div style="display: flex; align-items: center; gap: 12px;">
            <span class="obj-step-num">4</span>
            <div>
              <h4>Собственность и доли</h4>
              <p>${shares.length <= 1 && isFull100 ? 'Единоличная собственность на всю квартиру' : 'Распределение права собственности между владельцами'}</p>
            </div>
          </div>
          <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
            ${shares.length > 1 ? `
              <button type="button" class="btn btn-secondary btn-sm" id="btn-equal-shares" title="Разделить 100% поровну на всех">
                Поровну
              </button>
            ` : ''}
            <button type="button" class="btn btn-secondary btn-sm" id="btn-add-share">
              ${icon('plus')} Добавить собственника
            </button>
          </div>
        </div>

        ${(() => {
          const pctNum = Math.max(0, Math.min(100, Number(sharesSum.percent) || 0));
          const isOver = sharesSum.percent > 100.01;
          const statusClass = isOver ? 'is-err' : (isFull100 ? 'is-ok' : 'is-warn');
          const remPct = Math.max(0, 100 - sharesSum.percent).toFixed(1).replace('.', ',');
          const statusTitle = isOver
            ? `Сумма долей превышает 100% (${sharesSum.percent.toFixed(1).replace('.', ',')}%)`
            : isFull100
              ? (shares.length <= 1 ? 'Единоличная собственность' : 'Все доли распределены полностью')
              : `Распределено ${sharesSum.percent.toFixed(1).replace('.', ',')}% — осталось ${remPct}%`;
          const statusRight = isOver
            ? 'Уменьшите доли'
            : isFull100
              ? '100%'
              : `Остаток: ${remShare.num}/${remShare.den}`;
          return `
            <div class="share-status-panel ${statusClass}">
              <div class="share-status-top">
                <span class="share-status-title"><span class="share-status-dot"></span>${statusTitle}</span>
                <span class="share-status-meta">${statusRight}</span>
              </div>
              <div class="share-progress-track">
                <div class="share-progress-fill" style="width: ${isOver ? 100 : pctNum}%;"></div>
              </div>
            </div>
          `;
        })()}

        <div class="shares-list">
          ${shares.map((s, idx) => {
            const pct = ((Number(s.num) || 0) / Math.max(1, Number(s.den) || 1) * 100).toFixed(1).replace('.', ',');
            return `
              <div class="share-row">
                <span class="share-idx">${idx + 1}</span>
                <input type="text" data-share-holder="${idx}" value="${s.holder}" placeholder="ФИО собственника" class="share-holder-input">
                <div class="share-fraction-box">
                  <input type="number" min="0" data-share-num="${idx}" value="${s.num}" title="Числитель доли">
                  <span>/</span>
                  <input type="number" min="1" data-share-den="${idx}" value="${s.den}" title="Знаменатель доли">
                </div>
                <span class="share-pct">${pct}%</span>
                <button type="button" class="btn btn-danger btn-sm" data-action="delete-share" data-index="${idx}" title="Удалить собственника" ${shares.length <= 1 ? 'disabled style="opacity:0.4;pointer-events:none;"' : ''}>
                  ${icon('trash-2')}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <!-- Шаг 5: Фотографии и документы дела -->
      <section class="obj-step-card">
        <div class="obj-step-head" style="justify-content: space-between; flex-wrap: wrap; gap: 12px;">
          <div style="display: flex; align-items: center; gap: 12px;">
            <span class="obj-step-num">5</span>
            <div>
              <h4>Фотографии и документы ${renderInfoBadge('Фото объекта и сканы ЕГРН / акта осмотра — попадут в Word-отчёт и печатную версию')}</h4>
            </div>
          </div>
          <div class="attachments-actions">
            <button type="button" class="btn btn-primary btn-sm btn-camera-mobile" id="btn-camera-photos" title="Сделать фото объекта прямо на камеру телефона">
              ${icon('camera')} Снять на камеру
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-upload-photos">
              ${icon('image-plus')} Добавить фото
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-upload-maps" title="Заменят Рисунки 8.3–8.6 прямо внутри Word-отчёта">
              ${icon('map-pin')} Карты (8.2)
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-upload-analog-shots" title="Вставятся в Приложение №3 к ссылкам аналогов">
              ${icon('camera')} Скрины аналогов
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-upload-docs">
              ${icon('file-plus')} Добавить документ
            </button>
            <input type="file" id="input-camera-photos" accept="image/*" capture="environment" multiple hidden>
            <input type="file" id="input-upload-photos" accept="image/jpeg,image/png" multiple hidden>
            <input type="file" id="input-upload-maps" accept="image/jpeg,image/png" multiple hidden>
            <input type="file" id="input-upload-analog-shots" accept="image/jpeg,image/png" multiple hidden>
            <input type="file" id="input-upload-docs" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" multiple hidden>
          </div>
        </div>
        <div id="attachments-panel" data-case-id="${activeCase.id}">
          <div class="attachments-empty">Загрузка файлов…</div>
        </div>
      </section>
    </div>
  `;
}

/**
 * Вкладка 2: Таблица аналогов и поправок (Таблица 12.2)
 */
/**
 * Пошаговая карточка аудита вычислений по аналогу (для возрастных оценщиков и проверки на калькуляторе)
 */
function renderAnalogAuditDrawer(a, audit, o, analogNum) {
  return `
    <div class="analog-audit-card">
      <div class="audit-card-top">
        <div class="audit-card-title">
          <div class="audit-tag">${icon('calculator')} Формульный аудит расчёта (ФСО №7 + Лейфер)</div>
          <h4>Аналог №${analogNum}: ${escAttr(a.address)}</h4>
        </div>
        <div class="audit-card-badge">
          ${icon('check-circle')} Верификация: Citizen / Excel (округление шагов до 0,01 ₽)
        </div>
      </div>

      <div class="audit-steps-grid">
        <!-- Шаг 1: Исходная цена 1 м² -->
        <div class="audit-step-card">
          <div class="step-badge">Шаг 1</div>
          <div class="step-title">Исходная удельная цена</div>
          <div class="step-math">
            <code>Цена / S_общ = ${money(audit.price)} / ${sqm(audit.area)}</code>
          </div>
          <div class="step-value">
            <span class="exact-val">${moneyWithCents(audit.rawPricePerSqm)}</span>
            <span class="round-val">(в таблице: ${moneyPerSqm(audit.initialPricePerSqm)})</span>
          </div>
          <div class="step-note">Базовая цена предложения до внесения рыночных корректировок.</div>
        </div>

        <!-- Шаг 2: Торг -->
        <div class="audit-step-card">
          <div class="step-badge">Шаг 2</div>
          <div class="step-title">Поправка на торг (ФСО №7)</div>
          <div class="step-math">
            <code>P₁ = P_исх × (1 + Торг%) = ${audit.rawPricePerSqm.toFixed(2)} × (1 ${audit.tradeAdj >= 0 ? '+' : '-'} ${(Math.abs(audit.tradeAdj)/100).toFixed(4)})</code>
          </div>
          <div class="step-value">
            <span class="exact-val">${moneyWithCents(audit.pTrade)}</span>
            <span class="round-val">(в таблице: ${moneyPerSqm(audit.priceAfterTrade)})</span>
          </div>
          <div class="step-note">Скидка на уторгование ${percent(audit.tradeAdj)} по п. 11 ФСО №7 для открытого рынка.</div>
        </div>

        <!-- Шаг 3: Отделка -->
        <div class="audit-step-card">
          <div class="step-badge">Шаг 3</div>
          <div class="step-title">Поправка на отделку (Лейфер)</div>
          <div class="step-math">
            <code>P₂ = P₁ × (1 + Отделка%) = ${audit.pTrade.toFixed(2)} × (1 ${audit.finishAdj >= 0 ? '+' : '-'} ${(Math.abs(audit.finishAdj)/100).toFixed(4)})</code>
          </div>
          <div class="step-value">
            <span class="exact-val">${moneyWithCents(audit.pFinish)}</span>
            <span class="round-val">(в таблице: ${moneyPerSqm(audit.priceAfterFinish)})</span>
          </div>
          <div class="step-note">Объект: «${audit.objFinish}» vs Аналог: «${audit.analogFinish}» (${percent(audit.finishAdj)}, Лейфер).</div>
        </div>

        <!-- Шаг 4: Материал стен -->
        <div class="audit-step-card">
          <div class="step-badge">Шаг 4</div>
          <div class="step-title">Поправка на материал стен (Лейфер)</div>
          <div class="step-math">
            <code>P₃ = P₂ × (1 + Стены%) = ${audit.pFinish.toFixed(2)} × (1 ${audit.wallAdj >= 0 ? '+' : '-'} ${(Math.abs(audit.wallAdj)/100).toFixed(4)})</code>
          </div>
          <div class="step-value">
            <span class="exact-val">${moneyWithCents(audit.pWall)}</span>
            <span class="round-val">(в таблице: ${moneyPerSqm(audit.priceAfterWall)})</span>
          </div>
          <div class="step-note">Объект: «${audit.objWallMaterial}» vs Аналог: «${audit.analogWallMaterial}» (${percent(audit.wallAdj)}, Лейфер).</div>
        </div>

        <!-- Шаг 5: Этаж -->
        <div class="audit-step-card">
          <div class="step-badge">Шаг 5</div>
          <div class="step-title">Поправка на этаж (Лейфер)</div>
          <div class="step-math">
            <code>P₄ = P₃ × (1 + Этаж%) = ${audit.pWall.toFixed(2)} × (1 ${audit.floorAdj >= 0 ? '+' : '-'} ${(Math.abs(audit.floorAdj)/100).toFixed(4)})</code>
          </div>
          <div class="step-value">
            <span class="exact-val">${moneyWithCents(audit.pFloor)}</span>
            <span class="round-val">(в таблице: ${moneyPerSqm(audit.priceAfterFloor)})</span>
          </div>
          <div class="step-note">Объект: ${audit.objFloor}/${audit.objTotalFloors} эт. vs Аналог: ${audit.analogFloor}/${audit.analogTotalFloors} эт. (${percent(audit.floorAdj)}, Лейфер).</div>
        </div>

        <!-- Шаг 6: Масштаб -->
        <div class="audit-step-card">
          <div class="step-badge">Шаг 6</div>
          <div class="step-title">Поправка на масштаб площади (Лейфер)</div>
          <div class="step-math">
            <code>K_s = (${audit.analogArea} / ${audit.objArea})^0,10 - 1 = ${percent(audit.areaAdj)}</code>
          </div>
          <div class="step-value">
            <span class="exact-val">${moneyWithCents(audit.pArea)}</span>
            <span class="round-val">(в таблице: ${moneyPerSqm(audit.priceAfterArea)})</span>
          </div>
          <div class="step-note">Степенная функция масштабирования Лейфера для многоквартирных домов.</div>
        </div>

        <!-- Шаг 7: Вес в выборке -->
        <div class="audit-step-card highlight">
          <div class="step-badge">Шаг 7</div>
          <div class="step-title">Взвешивание в выборке (wi)</div>
          <div class="step-math">
            <code>w = (Σk - ki) / ((N - 1) × Σk) = (${audit.totalCorrections} - ${audit.correctionsCount}) / (${(audit.selectedCount - 1) * audit.totalCorrections || 1})</code>
          </div>
          <div class="step-value">
            <span class="exact-val" style="color: var(--primary);">${weightFmt(audit.weight)}</span>
            <span class="round-val">(поправок Ki = ${audit.correctionsCount} из 5)</span>
          </div>
          <div class="step-note">Принцип обратных весов: чем меньше корректировок, тем выше вес аналога.</div>
        </div>
      </div>

      <div class="audit-card-footer">
        ${icon('shield-check')} <span>Формулы сверены. Промежуточные результаты округлены до сотых по правилам финансовой математики. Оценщик может сверить результат на калькуляторе.</span>
      </div>
    </div>
  `;
}

function correctionLabel(n) {
  return n + ' ' + (n === 1 ? 'поправка' : n > 1 && n < 5 ? 'поправки' : 'поправок');
}

function renderWeightCell(row) {
  if (!row) return '<strong data-value="">—</strong><span class="correction-total"></span>';
  return `<strong data-value="${row.weight}">${weightFmt(row.weight)}</strong><span class="correction-total">${correctionLabel(row.correctionsCount)}</span>`;
}

function openAnalogCard(id) {
  const c = getActiveCase();
  const a = c?.analogs.find(item => String(item.id) === id);
  if (!a) return;
  const dialog = document.getElementById('modal-dialog');
  const o = c.objectData;
  const res = calculateValuation(o, c.analogs, o.tradeAdjustment);
  const row = res.rows.find(item => item.id === a.id);
  const audit = row?.audit || calculateAnalogAudit(a, o, o.tradeAdjustment, res.totalCorrections, res.selectedCount);
  const score = scoreAllAnalogs(o, c.analogs).get(a.id);
  const url = safeHttpUrl(a.url);
  const facts = [
    ['Площадь', sqm(a.area)], ['Этаж', a.floor + ' из ' + a.totalFloors],
    ['Отделка', a.finish], ['Материал стен', a.wallMaterial], ['Состояние', a.condition],
    ['Балкон', a.balcony], ['Мебель', a.furniture], ['Публикация', a.published],
    ['Источник', a.source], ['Сопоставимость', score && score.score + '%'],
  ];
  const adjustments = [['Торг', audit.tradeAdj], ['Отделка', audit.finishAdj], ['Стены', audit.wallAdj],
    ['Этаж', audit.floorAdj], ['Площадь', audit.areaAdj]].map(([key, val]) => [key, percent(val)]);
  const list = pairs => `<dl>${pairs.map(([label, value]) => `<div><dt>${label}</dt><dd>${escAttr(String(value ?? '—') || '—')}</dd></div>`).join('')}</dl>`;
  dialog.innerHTML = `
    <div class="modal-header">
      <h3>Аналог № ${c.analogs.indexOf(a) + 1} · ${a.selected ? 'В расчёте' : 'Вне расчёта'}</h3>
      <button class="btn btn-secondary" aria-label="Закрыть" id="modal-close">${CLOSE_ICON_SVG}</button>
    </div>
    <div class="analog-profile">
      <h3>${escAttr(a.address)}</h3>
      <div class="analog-value">${money(a.price)} <span>${moneyPerSqm(Math.round(a.price / a.area))}</span></div>
      ${list(facts)}
      <h4>Поправки</h4>
      ${list(adjustments)}
      ${row ? list([['После поправок', moneyPerSqm(row.finalAdjustedPrice)], ['Вес', weightFmt(row.weight)]]) : ''}
      <footer>
        ${url ? `<a href="${escAttr(url)}" target="_blank" rel="noopener noreferrer">Открыть объявление</a>` : ''}
        <button class="btn btn-primary" id="profile-edit">Изменить аналог</button>
      </footer>
    </div>`;
  dialog.querySelector('#modal-close').onclick = () => dialog.close();
  dialog.querySelector('#profile-edit').onclick = () => {
    dialog.close();
    openEditAnalogModal(a.id);
  };
  showEnhancedModal(dialog);
}

function saveAdjustment(c, title, changes, reason = '') {
  if (!changes.length) return;
  c.adjustmentHistory ??= [];
  c.adjustmentHistory.unshift({
    date: new Date().toISOString(), author: getResolvedAppraiserProfile(currentProfile.employeeId).name,
    title, changes, reason: reason.trim(),
  });
}

function renderAdjustmentHistory(c) {
  if (!c.adjustmentHistory?.length) return '';
  return `<details class="adjustment-history">
    <summary>${icon('history')} История поправок <span>${c.adjustmentHistory.length}</span>${icon('chevron-down')}</summary>
    <div>${c.adjustmentHistory.map(entry => `<article>
      <strong>${escAttr(entry.title)}</strong>
      <span>${escAttr(entry.author)} · ${new Date(entry.date).toLocaleString('ru-RU', {dateStyle:'short',timeStyle:'short'})}</span>
      <div>${entry.changes.map(escAttr).join(' · ')}</div>
      ${entry.reason ? `<div>${escAttr(entry.reason)}</div>` : ''}
    </article>`).join('')}</div>
  </details>`;
}

function renderTabAnalogs(activeCase, res) {
  const o = activeCase.objectData;
  const allAnalogs = activeCase.analogs || [];
  const marketStats = calculatePrimaryMarketStats(allAnalogs);
  const marketSearch = buildMarketplaceSearchUrls(o);
  const selectedCount = allAnalogs.filter(a => a.selected).length;
  const primaryOnlyCount = allAnalogs.length - selectedCount;
  const cityOptions = buildCityOptions(allAnalogs);
  const filteredAnalogs = allAnalogs.filter(a => {
    const cityOk = !analogCityFilter || analogCityFilter === 'all' || analogCityFilter === 'Все города'
      || extractCityFromAddress(a.address).toLowerCase() === analogCityFilter.toLowerCase()
      || (a.address || '').toLowerCase().includes(analogCityFilter.toLowerCase());
    if (!cityOk) return false;
    if (analogStatusFilter === 'selected') return Boolean(a.selected);
    if (analogStatusFilter === 'primary') return !a.selected;
    return true;
  });

  const fmtInt = v => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(Math.round(v || 0));

  return `
    <div class="panel analogs-panel">
      <!-- Единая компактная панель управления -->
      <div class="analogs-toolbar">
        <div class="analogs-toolbar-filters">
          <div class="analogs-seg" role="group" aria-label="Статус выборки">
            <button type="button" class="analogs-seg-btn ${analogStatusFilter === 'all' ? 'active' : ''}" data-analog-status="all">
              Все <span>${allAnalogs.length}</span>
            </button>
            <button type="button" class="analogs-seg-btn ${analogStatusFilter === 'selected' ? 'active' : ''}" data-analog-status="selected">
              В расчёте <span data-value="${selectedCount}">${selectedCount}</span>
            </button>
            <button type="button" class="analogs-seg-btn ${analogStatusFilter === 'primary' ? 'active' : ''}" data-analog-status="primary">
              Первичная <span data-value="${primaryOnlyCount}">${primaryOnlyCount}</span>
            </button>
          </div>
          ${cityOptions.length > 2 ? `
            <div class="analogs-city-pills">
              ${cityOptions.map(opt => {
                const isActive = (opt.value === 'all' && (analogCityFilter === 'all' || analogCityFilter === 'Все города')) || analogCityFilter === opt.value;
                return `
                  <button type="button" class="city-pill city-pill-sm ${isActive ? 'active' : ''}" data-city-filter="${escAttr(opt.value)}">
                    ${escAttr(opt.name)} <span>${opt.count}</span>
                  </button>
                `;
              }).join('')}
            </div>
          ` : ''}
        </div>

        <div class="analogs-toolbar-actions">
          <div class="trade-bar" title="Поправка на торг к ценам предложений (можно ввести любое значение вручную)">
            <label for="case-trade-input">Торг:</label>
            <input type="range" id="case-trade-slider" min="-15" max="0" step="0.5" value="${Math.max(-15, Math.min(0, Number(o.tradeAdjustment) || 0))}">
            <span class="trade-number-wrap">
              <input type="number" id="case-trade-input" step="0.1" value="${escAttr(o.tradeAdjustment)}" aria-label="Поправка на торг в процентах">
              <span>%</span>
            </span>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-auto-select-analogs" title="Автоматически подобрать 3–5 лучших аналогов из выборки (ФСО №7, V ≤ 33%, без ИИ)" ${allAnalogs.length < 3 ? 'disabled' : ''}>
            ${icon('sliders-horizontal')} Подобрать лучшие
          </button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-import-analogs-modal">
            ${icon('list-plus')} Импорт
          </button>
          <button class="btn btn-primary btn-sm" id="btn-add-analog-modal">
            ${icon('plus')} Аналог
          </button>
        </div>
      </div>

      ${renderAdjustmentHistory(activeCase)}
      <!-- Умный поиск на площадках в 1 клик (параметры объекта ±20% площади) -->
      <div class="marketplace-search-bar">
        <div class="marketplace-search-meta">
          ${icon('search')}
          <span class="marketplace-search-title">Поиск аналогов:</span>
          <span class="marketplace-search-params">${escAttr(marketSearch.summary.label)}</span>
        </div>
        <div class="marketplace-search-links">
          ${marketSearch.links.map(link => `
            <a class="marketplace-link-btn" href="${escAttr(link.url)}" target="_blank" rel="noopener noreferrer" title="${escAttr(link.hint)}">
              ${escAttr(link.name)}
            </a>
          `).join('')}
        </div>
      </div>

      <!-- Лаконичная строка сводки рынка -->
      <div class="analogs-summary-strip">
        <div class="analogs-summary-metrics">
          <span class="mobile-weight-info">Вес ${renderInfoBadge('Доля аналога в итоговой цене. Под весом указано число ненулевых поправок.')}</span>
          <span>Выборка: <b>${marketStats.count}</b></span>
          <span>1 м²: <b>${fmtInt(marketStats.minPSqm)}–${fmtInt(marketStats.maxPSqm)} ₽</b></span>
          <span>Медиана: <b>${fmtInt(marketStats.medianPSqm)} ₽/м²</b></span>
          <span>Вариация: <b>${Math.round(marketStats.variationPct)}%</b></span>
        </div>
        <details class="analogs-t16-details">
          <summary>Табл. 16</summary>
          <div class="analogs-t16-grid">
            <div>
              <b>Площадь, м²</b>
              <span>Мин/Макс: ${fmtInt(marketStats.minArea)} / ${fmtInt(marketStats.maxArea)} · Мед: ${fmtInt(marketStats.medianArea)}</span>
            </div>
            <div>
              <b>Цена, ₽</b>
              <span>Мин/Макс: ${fmtInt(marketStats.minPrice)} / ${fmtInt(marketStats.maxPrice)} · Мед: ${fmtInt(marketStats.medianPrice)}</span>
            </div>
            <div>
              <b>1 м², ₽</b>
              <span>Средневзв: ${fmtInt(marketStats.weightedPSqm)} · Среднее: ${fmtInt(marketStats.meanPSqm)}</span>
            </div>
          </div>
        </details>
      </div>

      <div class="table-wrap analogs-table-wrap">
        <table class="calc-table analogs-calc-table">
          <thead>
            <tr>
              <th style="width: 44px; text-align: center;"></th>
              <th class="analog-no">№</th>
              <th>Объект</th>
              <th>Цена</th>
              <th>Торг</th>
              <th>Отделка</th>
              <th>Стены</th>
              <th>Этаж</th>
              <th title="Поправка на площадь (эффект масштаба по Лейферу)">Площадь</th>
              <th>Итог 1 м²</th>
              <th class="analog-weight-head">Вес ${renderInfoBadge('Вес показывает вклад аналога в итоговую цену. Под ним указано количество ненулевых поправок (Kᵢ). Чем их меньше, тем больше вес аналога.')}</th>
              <th style="width: 112px; text-align: right;"></th>
            </tr>
          </thead>
          <tbody>
            ${filteredAnalogs.map(a => {
              const position = allAnalogs.indexOf(a) + 1;
              const row = res.rows.find(r => r.id === a.id);
              const isSelected = a.selected;
              const rawPerSqm = Math.round(a.price / a.area);
              const isExpanded = expandedAuditIds.has(a.id);
              const audit = (row && row.audit) ? row.audit : calculateAnalogAudit(a, o, o.tradeAdjustment, res.totalCorrections, res.selectedCount);
              const comp = checkAnalogComparability(o, a);
              const safeUrl = safeHttpUrl(a.url);

              return `
                <tr class="${isSelected ? 'active-row' : 'inactive-row'}" data-analog-row="${escAttr(a.id)}" tabindex="0" aria-label="Карточка аналога ${position}">
                  <td style="text-align: center;">
                    ${renderRusocenkaCheckbox({
                      attrs: `data-analog-toggle="${escAttr(a.id)}"`,
                      checked: isSelected,
                      title: 'Включить аналог в расчёт'
                    })}
                  </td>
                  <td class="analog-no">${position}</td>
                  <td>
                    <div class="analog-desc">
                      <div class="analog-address-row">
                        <span class="analog-address"><span>${escAttr(cleanDisplayAddress(a.address))}</span></span>
                        ${safeUrl ? `
                          <a class="analog-inline-src" href="${escAttr(safeUrl)}" target="_blank" rel="noopener noreferrer" title="Открыть объявление на ${escAttr(a.source || 'сайте')}">
                            ${escAttr(a.source || 'Ссылка')}
                          </a>
                        ` : ''}
                      </div>
                      <div class="analog-meta">
                        <span>${a.area} м²</span>
                        <span>·</span>
                        <span>${a.floor}/${a.totalFloors} эт.</span>
                        <span>·</span>
                        <span>${escAttr(a.finish)}</span>
                        ${comp.status === 'bad' ? `<span style="color: #dc2626; font-weight: 600;" title="${escAttr(comp.reasons.join('; '))}">· ⚠ ${escAttr(comp.reasons[0])}</span>` : ''}
                      </div>
                    </div>
                  </td>
                  <td class="price-cell" data-column="Цена">
                    ${money(a.price)}
                    <span class="price-sub">${moneyPerSqm(rawPerSqm)}</span>
                  </td>
                  <td data-column="Торг">
                    <span class="adj-chip neg">${percent(o.tradeAdjustment)}</span>
                  </td>
                  <td data-column="Отделка">
                    <button type="button" class="adj-chip adj-chip-btn ${audit.finishAdj > 0 ? 'pos' : (audit.finishAdj < 0 ? 'neg' : 'neutral')}" data-action="edit-analog" data-id="${escAttr(a.id)}" data-focus-adj="finishAdj" title="Нажмите, чтобы изменить поправку на отделку вручную">${percent(audit.finishAdj)}</button>
                  </td>
                  <td data-column="Стены">
                    <button type="button" class="adj-chip adj-chip-btn ${audit.wallAdj > 0 ? 'pos' : (audit.wallAdj < 0 ? 'neg' : 'neutral')}" data-action="edit-analog" data-id="${escAttr(a.id)}" data-focus-adj="wallAdj" title="${escAttr((a.wallMaterial || o.wallMaterial || 'панель') + ' — нажмите для ручной правки')}">${percent(audit.wallAdj)}</button>
                  </td>
                  <td data-column="Этаж">
                    <button type="button" class="adj-chip adj-chip-btn ${audit.floorAdj > 0 ? 'pos' : (audit.floorAdj < 0 ? 'neg' : 'neutral')}" data-action="edit-analog" data-id="${escAttr(a.id)}" data-focus-adj="floorAdj" title="Нажмите, чтобы изменить поправку на этаж вручную">${percent(audit.floorAdj)}</button>
                  </td>
                  <td data-column="Площадь">
                    <button type="button" class="adj-chip adj-chip-btn ${audit.areaAdj > 0 ? 'pos' : (audit.areaAdj < 0 ? 'neg' : 'neutral')}" data-action="edit-analog" data-id="${escAttr(a.id)}" data-focus-adj="areaAdj" title="Поправка на площадь (эффект масштаба по Лейферу) — нажмите для правки">${percent(audit.areaAdj)}</button>
                  </td>
                  <td class="price-cell" style="color: var(--primary);" data-cell="adj-price" data-column="Итог 1 м²">
                    <span data-value="${isSelected && row ? row.finalAdjustedPrice : ''}">${isSelected && row ? moneyPerSqm(row.finalAdjustedPrice) : '—'}</span>
                  </td>
                  <td data-cell="weight" data-column="Вес">
                    ${renderWeightCell(isSelected && row)}
                  </td>
                  <td>
                    <div class="analog-row-actions">
                      <button type="button" class="btn-icon-subtle ${isExpanded ? 'active' : ''}" data-action="toggle-audit" data-id="${escAttr(a.id)}" title="${isExpanded ? 'Скрыть ход расчёта' : 'Пошаговая сверка расчёта'}">${icon(isExpanded ? 'chevron-up' : 'calculator')}</button>
                      <button type="button" class="btn-icon-subtle" data-action="edit-analog" data-id="${escAttr(a.id)}" title="Редактировать">${icon('pencil')}</button>
                      <button type="button" class="btn-icon-subtle danger" data-action="delete-analog" data-id="${escAttr(a.id)}" title="Удалить">${icon('x')}</button>
                    </div>
                  </td>
                </tr>
                ${isExpanded ? `
                  <tr class="audit-drawer-row" data-audit-row="${escAttr(a.id)}">
                    <td colspan="12">
                      ${renderAnalogAuditDrawer(a, audit, o, position)}
                    </td>
                  </tr>
                ` : ''}
              `;
            }).join('')}
          </tbody>
        </table>
      </div>

      <div class="analogs-footnote">
        ${icon('info')} Поправки Лейфера (торг ${percent(o.tradeAdjustment)}, отделка, стены, этаж, площадь) · нажмите иконку калькулятора в строке для пошаговой сверки
      </div>
    </div>
  `;
}

/**
 * Вкладка 3: Итоговый расчет и согласование (Таблица 12.5 и 22)
 */
function renderTabCalculation(activeCase, res) {
  return `
    <div class="valuation-layout">
      <div class="valuation-column">
        <!-- Valuation Card -->
        <div class="panel valuation-summary">
          <h3>Рыночная стоимость объекта ${renderInfoBadge('Итоговая стоимость объекта целиком, доля 100%.')}</h3>
          <div class="valuation-amount">
            ${res.total ? money(res.total) : '—'}
          </div>
          <div class="valuation-meta">
            <span>Удельная цена: <b>${res.pricePerSqm ? moneyPerSqm(res.pricePerSqm) : '—'}</b></span>
            <span>Выборка: <b>${res.selectedCount} аналогов</b></span>
          </div>
        </div>

        <!-- Shares Distribution -->
        <div class="panel">
          <div class="panel-header">
            <div class="panel-title">
              <h3>Стоимость по долям ${renderInfoBadge('Таблица 12.5 отчёта. Рыночная стоимость права каждого владельца.')}</h3>
            </div>
          </div>

          <div style="display: grid; gap: 10px;">
            ${res.shares.map(s => `
              <div class="valuation-share">
                <div>
                  <strong style="font-size: 16px; color: var(--text-dark);">${escAttr(s.holder)}</strong>
                  <div style="font-size: 14px; color: var(--text-muted); margin-top: 2px;">
                    Доля: <b>${s.shareFraction}</b> (${s.percentOfTotal}%)
                  </div>
                </div>
                <div style="text-align: right;">
                  <div style="font-size: 19px; font-weight: 700; color: var(--primary); font-variant-numeric: tabular-nums;">
                    ${money(s.rounded)}
                  </div>
                  <small style="font-size: 13px; color: var(--text-muted);">номинал: ${money(s.nominal)}</small>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>

      <!-- Right Column: Variation Statistics -->
      <div class="valuation-column valuation-quality">
        <div class="panel">
          <div class="panel-header">
            <div class="panel-title">
              <h3>Качество выборки ${renderInfoBadge('Таблица 22 отчёта')}</h3>
            </div>
          </div>

          <div class="valuation-statistics">
            <div class="valuation-row">
              <span style="color: var(--text-muted);">Средняя цена (Pср)</span>
              <b>${res.meanPrice ? moneyPerSqm(res.meanPrice) : '—'}</b>
            </div>
            <div class="valuation-row">
              <span style="color: var(--text-muted);">Стандартное отклонение (σ)</span>
              <b>${res.stdDev ? `±${res.stdDev} ₽/м²` : '—'}</b>
            </div>
            <div class="valuation-row">
              <span style="color: var(--text-muted);">Коэффициент вариации (V)</span>
              <b style="font-size: 17px; color: ${res.variationPass ? 'var(--positive)' : 'var(--warning)'};">
                ${res.variationCoeff != null ? res.variationCoeff.toFixed(2) + '%' : '—'}
              </b>
            </div>
            <div style="margin-top: 8px;">
              ${res.variationPass ? `
                <div class="valuation-status green">
                  ${icon('check-circle')} Допуск соблюдён: V ≤ 33% (выборка однородна)
                </div>
              ` : `
                <div class="valuation-status amber">
                  ${icon('alert-triangle')} Внимание: V > 33%
                </div>
              `}
            </div>
          </div>
        </div>

        <div class="panel weights-rule">
          <h4>Формула весов аналогов</h4>
          <p style="font-size: 14px; color: var(--text-muted); line-height: 1.5; margin-bottom: 8px;">
            Чем меньше поправок, тем больше вес аналога.
          </p>
          <code>
            Вес = (ΣK − Kᵢ) / (ΣK × (N − 1))
          </code>
        </div>
      </div>
    </div>
  `;
}

/**
 * Вкладка 4: Готовый документ и предпросмотр
 */
function renderReportTextEditor(activeCase, res) {
  const o = activeCase.objectData;
  const sharedRefs = getPeriodicRefs();
  const periodicRefs = caseReferences(activeCase, sharedRefs);
  const drafts = buildReportTextDrafts(o, activeCase.analogs, { periodicRefs });
  const overrides = (o.reportTextOverrides && typeof o.reportTextOverrides === 'object') ? o.reportTextOverrides : {};

  const isEdited = item => {
    if (item.scope === 'periodic') {
      const cur = String(periodicRefs[item.key] || '').trim();
      const def = String(sharedRefs[item.key] || '').trim();
      return Boolean(cur && cur !== def);
    }
    const val = String(overrides[item.key] || '').trim();
    return Boolean(val && val !== String(drafts[item.key] || '').trim());
  };

  const allItems = REPORT_TEXT_GROUPS.flatMap(g => g.items.map(item => ({ ...item, groupId: g.id, groupTitle: g.title })));
  const totalCount = allItems.length;
  const editedCount = allItems.filter(it => isEdited(it)).length;
  const caseEditedCount = allItems.filter(it => it.scope !== 'periodic' && isEdited(it)).length;

  const visibleItems = allItems.filter(it => {
    if (rteActiveGroup !== 'all' && it.groupId !== rteActiveGroup) return false;
    if (rteOnlyEdited && !isEdited(it)) return false;
    return true;
  });

  const valDateRu = o.valuationDate
    ? o.valuationDate.split('-').reverse().join('.') + 'г.'
    : '';
  const snippets = [
    { label: '+ Адрес', val: o.address || '' },
    { label: '+ Итог ₽', val: res.total ? money(res.total) : '' },
    { label: '+ 1 м²', val: res.pricePerSqm ? moneyPerSqm(res.pricePerSqm) : '' },
    { label: '+ Дата оценки', val: valDateRu },
  ].filter(s => s.val);

  const countWords = txt => {
    const clean = String(txt || '').trim();
    return clean ? clean.split(/\s+/).length : 0;
  };

  return `
    <div class="rte-layout">
      <aside class="rte-sidebar panel">
        <div class="rte-sidebar-head">
          <h4>Разделы отчёта</h4>
          <span class="rte-edit-counter ${editedCount > 0 ? 'has-edits' : ''}">
            ${editedCount > 0 ? `Правок: ${editedCount}` : 'Автотекст'}
          </span>
        </div>

        <nav class="rte-nav">
          <button type="button" class="rte-nav-btn ${rteActiveGroup === 'all' ? 'active' : ''}" data-rte-group="all">
            <span>Все разделы</span>
            <small>${totalCount}</small>
          </button>
          ${REPORT_TEXT_GROUPS.map(g => {
            const gEdits = g.items.filter(it => isEdited(it)).length;
            return `
              <button type="button" class="rte-nav-btn ${rteActiveGroup === g.id ? 'active' : ''}" data-rte-group="${g.id}">
                <span class="rte-nav-main">
                  <strong>${escAttr(g.title)}</strong>
                  <em>${escAttr(g.badge)}</em>
                </span>
                <small class="${gEdits ? 'edited' : ''}">${gEdits ? `✎ ${gEdits}` : g.items.length}</small>
              </button>
            `;
          }).join('')}
        </nav>

        <div class="rte-sidebar-tools">
          <label class="rte-filter-check">
            <input type="checkbox" id="rte-only-edited" ${rteOnlyEdited ? 'checked' : ''}>
            <span>Только изменённые (${editedCount})</span>
          </label>

          <button type="button" class="btn btn-secondary btn-sm" id="btn-rte-reset-all" ${caseEditedCount === 0 ? 'disabled' : ''} style="width: 100%; justify-content: center;">
            ${icon('rotate-ccw')} Сбросить правки дела
          </button>

          <button type="button" class="btn btn-primary btn-sm" id="btn-export-word-rte" style="width: 100%; justify-content: center;">
            ${icon('download')} Скачать Word (.docx)
          </button>
        </div>
      </aside>

      <div class="rte-canvas">
        <div class="rte-intro-bar">
          <div class="rte-intro-main">
            ${icon('file-pen-line')}
            <div>
              <strong>Тексты и справочники ${renderInfoBadge('Формулировки дела (жёлтая зона) и периодические справочники (зелёная зона, раз в 3–4 мес.) сразу попадают в чистовой .docx.')}</strong>
            </div>
          </div>
          <span class="rte-autosave-badge" id="rte-autosave-badge" title="Кнопка сохранения не требуется — изменения записываются сразу при вводе">
            ${icon('check-circle-2')} Сохранено автоматически
          </span>
        </div>

        ${visibleItems.length === 0 ? `
          <div class="panel rte-empty">
            <p>В выбранной категории нет изменённых вручную разделов.</p>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-rte-show-all">Показать все разделы</button>
          </div>
        ` : visibleItems.map(item => {
          const isPeriodic = item.scope === 'periodic';
          const autoText = isPeriodic ? (sharedRefs[item.key] || '') : (drafts[item.key] || '');
          const edited = isEdited(item);
          const currentVal = isPeriodic
            ? (String(periodicRefs[item.key] ?? autoText))
            : (edited ? overrides[item.key] : autoText);
          const rows = isPeriodic
            ? Math.max(2, Math.min(5, Math.ceil(currentVal.length / 86) + 1))
            : Math.max(3, Math.min(9, Math.ceil(currentVal.length / 86) + 1));

          return `
            <article class="rte-card ${edited ? 'is-edited' : ''} ${isPeriodic ? 'is-periodic' : ''}" data-rte-card="${item.key}" data-rte-scope="${isPeriodic ? 'periodic' : 'case'}">
              <div class="rte-card-head">
                <div class="rte-card-title-wrap">
                  <span class="rte-section-badge">${escAttr(item.section)}</span>
                  ${isPeriodic ? `<span class="rte-scope-pill" title="Правка действует только в этом деле">Справочник дела</span>` : ''}
                  <h5>${escAttr(item.title)}</h5>
                  ${renderInfoBadge(item.hint)}
                </div>
                <div class="rte-card-status-wrap">
                  <span class="rte-status-pill ${edited ? 'edited' : 'auto'}" data-rte-pill="${item.key}">
                    ${edited ? 'Изменено вручную' : (isPeriodic ? 'Из настроек' : 'Автотекст')}
                  </span>
                  <button type="button" class="btn-icon-subtle rte-reset-btn" data-rte-reset="${item.key}" data-rte-scope="${isPeriodic ? 'periodic' : 'case'}" title="${isPeriodic ? 'Взять значение из настроек' : 'Вернуть исходный автотекст'}" ${edited ? '' : 'style="display:none;"'}>
                    ${icon('rotate-ccw')}
                  </button>
                </div>
              </div>

              <textarea class="rte-textarea" data-rte-key="${item.key}" data-rte-scope="${isPeriodic ? 'periodic' : 'case'}" rows="${rows}" spellcheck="true">${escAttr(currentVal)}</textarea>

              <div class="rte-card-foot">
                <div class="rte-snippets">
                  ${isPeriodic ? `<span class="rte-periodic-note">Только для этого дела</span>` : snippets.map(sn => `
                    <button type="button" class="rte-snippet-btn" data-rte-insert-key="${item.key}" data-rte-insert-val="${escAttr(sn.val)}" title="Вставить в текст: ${escAttr(sn.val)}">
                      ${sn.label}
                    </button>
                  `).join('')}
                </div>
                <span class="rte-char-count" data-rte-count="${item.key}">
                  ${currentVal.length} симв. · ${countWords(currentVal)} слов
                </span>
              </div>

              ${edited ? `
                <details class="rte-diff-box">
                  <summary>Сравнить с исходным автотекстом</summary>
                  <div class="rte-diff-orig">${escAttr(autoText)}</div>
                </details>
              ` : ''}
            </article>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function renderTabReport(activeCase, res) {
  const o = activeCase.objectData;
  const currentAppraiserProf = getResolvedAppraiserProfile(o.appraiserId || activeCase.assignedTo || o.appraiser);
  const appraiserProf = resolveCaseAppraiserProfile(activeCase, currentAppraiserProf);
  const snapshotDiffs = o.appraiserSnapshotAck ? [] : diffAppraiserSnapshots(o.appraiserProfile, currentAppraiserProf);
  const quality = evaluateCaseQuality(activeCase, res, appraiserProf);
  const cl = activeCase.checklist || {
    egrn: activeCase.status === 'Готов',
    inspection: activeCase.status === 'Готов',
    market: activeCase.status === 'Готов',
    leifer: activeCase.status === 'Готов',
    shares: activeCase.status === 'Готов',
  };
  const checkedCount = [cl.egrn, cl.inspection, cl.market, cl.leifer, cl.shares].filter(Boolean).length;
  const allChecked = checkedCount === 5;
  const diagErrors = (quality.diagnostics || []).filter(d => d.severity === 'error');

  const overrides = (o.reportTextOverrides && typeof o.reportTextOverrides === 'object') ? o.reportTextOverrides : {};
  const manualEditsCount = Object.values(overrides).filter(v => String(v || '').trim().length > 0).length;

  const subBarHtml = `
    <div class="report-subbar">
      <div class="analogs-seg" role="group" aria-label="Режим вкладки Готовый документ">
        <button type="button" class="analogs-seg-btn ${reportSubView === 'overview' ? 'active' : ''}" data-report-subview="overview">
          ${icon('file-check-2')} Обзор и выгрузка
        </button>
        <button type="button" class="analogs-seg-btn ${reportSubView === 'editor' ? 'active' : ''}" data-report-subview="editor">
          ${icon('file-pen-line')} Редактор
          <span>${manualEditsCount > 0 ? `✎ ${manualEditsCount}` : '13'}</span>
        </button>
      </div>
      <button type="button" class="btn btn-secondary btn-sm" id="case-versions">${icon('history')} Версии</button>

    </div>
  `;

  if (reportSubView === 'editor') {
    return `${subBarHtml}${renderReportTextEditor(activeCase, res)}`;
  }

  const snapshotBannerHtml = snapshotDiffs.length ? `
    <div class="appraiser-snapshot-banner" role="alert">
      <div class="appraiser-snapshot-banner-info">
        <strong>Реквизиты оценщика в этом деле (архив от ${escAttr(o.appraiserProfile?.capturedAt || 'даты отчёта')}) отличаются от текущих настроек:</strong>
        <div style="margin-top: 4px;">
          ${snapshotDiffs.map(d => `${escAttr(d.label)}: в деле «${escAttr(d.caseValue)}» → в настройках «${escAttr(d.currentValue)}»`).join(' · ')}
        </div>
      </div>
      <div class="appraiser-snapshot-banner-actions">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-keep-case-snapshot">Оставить данные дела</button>
        <button type="button" class="btn btn-primary btn-sm" id="btn-update-case-snapshot">Обновить на актуальные</button>
      </div>
    </div>
  ` : '';

  return `
    ${subBarHtml}
    ${snapshotBannerHtml}
    <div class="report-tab-grid">
      <div class="report-tab-col">
        <div class="panel">
          <div class="panel-header">
            <div class="panel-title">
              <h3>Отчёт об оценке № ${escAttr(o.reportNumber)} ${renderInfoBadge('Официальный документ ООО «РусОценка» по стандартам ФСО')}</h3>
            </div>
            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
              <button type="button" class="btn btn-secondary btn-sm" id="btn-open-periodic-refs-tab" title="Периодические справочники зелёной зоны (обновление 1 раз в 3–4 мес.)">
                ${icon('book-open')} Справочники
              </button>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-open-appraiser-profiles-tab">
                ${icon('user-check')} Оценщик
              </button>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-print-report-tab" title="Печать или сохранение в PDF">
                ${icon('printer')} PDF
              </button>
            </div>
          </div>

          <div class="document-preview">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 18px; border-bottom: 1px solid var(--border-light); padding-bottom: 14px;">
              <div style="display: flex; align-items: center; gap: 10px;">
                <img src="/images/rusocenka-emblem.png" style="width: 32px; height: 32px; object-fit: contain;">
                <div>
                  <strong style="color: var(--primary); font-size: 16.5px;">ООО «РусОценка»</strong><br>
                  <span>Тольятти · ro63.ru</span>
                </div>
              </div>
            </div>

            <div class="report-address">${escAttr(o.address)}</div>
            <p class="report-details">${escAttr(o.propertyType)} · ${sqm(o.area)} · КН ${escAttr(o.cadastralNumber)}</p>

            <div style="background: var(--primary-light); border: 1px solid var(--primary-border); border-radius: 10px; padding: 14px 18px; margin: 14px 0; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;">
              <div>
                <div style="font-size: 14px; color: var(--text-muted);">Итоговая рыночная стоимость:</div>
                <div style="font-size: 24px; font-weight: 750; color: var(--primary);">${money(res.total)}</div>
              </div>
              <div style="text-align: right;">
                <div style="font-size: 14px; color: var(--text-muted);">Цена за 1 кв.м:</div>
                <div style="font-size: 19px; font-weight: 650; color: var(--text-dark);">${moneyPerSqm(res.pricePerSqm)}</div>
              </div>
            </div>

            <details class="document-contents">
              <summary>Состав документа Word ${icon('chevron-down')}</summary>
              <ul style="margin-left: 18px; color: var(--text-body); font-size: 14.5px; display: grid; gap: 4px;">
                <li>Титульный лист ООО «РусОценка», сопроводительное письмо и Основные факты (Табл. 1.1, 1.2)</li>
                <li>Задание на оценку ФСО IV, сведения о заказчике, оценщике (${escAttr(o.appraiser || 'Орлова Анна Александровна')}) и компании</li>
                <li>Описание объекта, дома, прав ЕГРН и карты местоположения (разделы 5–8)</li>
                <li>Анализ рынка, сравнительный подход Лейфера (Табл. 12.1–12.5) и контроль вариации V ≤ 33%</li>
                <li>4 обязательных Приложения: документы оценщика, ЕГРН, ссылки/скрины аналогов, фото объекта</li>
              </ul>
            </details>
          </div>
        </div>

        <!-- Выгрузка чистового отчёта Word, Excel и ZIP-пакета -->
        <div class="panel report-export-box">
          <div class="report-export-head">
            <div>
              <strong>Выгрузка официального отчёта</strong>
            </div>
          </div>

          ${!quality.canMarkReady ? `
            <div class="report-draft-warn">
              ${icon('alert-triangle')}
              <span><strong>Проверка ФСО: ${quality.passedCount} из ${quality.totalChecks}.</strong> При выгрузке файл будет помечен как <b>ПРОЕКТ</b>.</span>
            </div>
          ` : ''}

          <button class="btn btn-primary" id="btn-export-word-sidebar" style="width: 100%; justify-content: center; padding: 13px; font-size: 16px; font-weight: 600; gap: 10px;">
            ${icon('download')} Скачать официальный Word (.docx)
          </button>

          <div class="report-export-secondary-row">
            <button type="button" class="btn btn-secondary" id="btn-export-excel-sidebar" title="Выгрузить расчёт Лейфера и статистику рынка в Excel (.xlsx) с живыми формулами">
              ${icon('file-spreadsheet')} Расчёт Excel (.xlsx)
            </button>
            <button type="button" class="btn btn-secondary" id="btn-export-zip-sidebar" title="Скачать единый архив: Word + Excel + все фото, карты и документы дела">
              ${icon('archive')} Пакет дела (.zip)
            </button>
          </div>
        </div>
      </div>

      <!-- Right Column: Полностью автоматический аудит отчёта (без ручных галочек) -->
      <div class="report-tab-col">
        <div class="checklist-panel unified-check-panel">
          <div class="checklist-panel-header">
            <div class="checklist-panel-title">
              <h4>Контроль ФСО ${renderInfoBadge('Программа сама проверяет все реквизиты, логику дат, этажность, доли 100%, ссылки, дубли, разброс цен V ≤ 33% и полноту данных для Word.')}</h4>
            </div>
            <div class="checklist-status-badge ${quality.canMarkReady ? 'verified' : 'pending'}">
              ${icon(quality.canMarkReady ? 'check-circle-2' : 'shield-alert')}
              <span>${quality.canMarkReady ? `Пройдено ${quality.passedCount} из ${quality.totalChecks}` : `Ошибки: ${quality.totalChecks - quality.passedCount}`}</span>
            </div>
          </div>

          <!-- 6 обязательных программных критериев ФСО -->
          <div class="auto-audit-checks">
            ${quality.checks.map(ch => `
              <div class="auto-audit-row ${ch.passed ? 'ok' : 'fail'}">
                <span class="auto-audit-ico">${icon(ch.passed ? 'check-circle-2' : 'x-circle')}</span>
                <div class="auto-audit-body">
                  <strong>${escAttr(ch.label)}</strong>
                  ${renderInfoBadge(escAttr(ch.reason))}
                </div>
                ${!ch.passed && ch.targetTab ? `
                  <button type="button" class="diag-fix-btn" data-diag-target="${escAttr(ch.targetTab)}">
                    Исправить →
                  </button>
                ` : ''}
              </div>
            `).join('')}
          </div>

          ${quality.diagnostics.length ? `
            <div class="unified-diag-block">
              <div class="unified-subhead">${diagErrors.length ? 'Ошибки и замечания' : 'Рекомендации'}</div>
              <div class="diag-list">
                ${quality.diagnostics.map(d => `
                  <div class="diag-item ${d.severity}">
                    <div class="diag-item-body">
                      <div class="diag-item-title">${escAttr(d.title)}</div>
                      <div class="diag-item-detail">${escAttr(d.detail)}</div>
                    </div>
                    ${d.targetTab ? `
                      <button type="button" class="diag-fix-btn" data-diag-target="${escAttr(d.targetTab)}">
                        Исправить →
                      </button>
                    ` : ''}
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      </div>
    </div>
  `;
}

/**
 * Обработчики событий UI
 */
/* ============================================================================
   Фотографии и документы дела (IndexedDB)
   ============================================================================ */

let attachmentObjectUrls = [];

function revokeAttachmentUrls() {
  attachmentObjectUrls.forEach(url => URL.revokeObjectURL(url));
  attachmentObjectUrls = [];
}

function renderAttachmentsPanel(records, binding) {
  const photos = records.filter(r => r.kind === 'photo');
  const maps = records.filter(r => r.kind === 'map');
  const analogShots = records.filter(r => r.kind === 'analog_screenshot');
  const documents = records.filter(r => r.kind === 'document');
  const summary = summarizeAttachments(records);

  const renderImgGrid = (items, emptyText, badgeFn = null) => items.length ? `
    <div class="attachment-photo-grid">
      ${items.map((item, idx) => {
        const url = URL.createObjectURL(item.blob);
        attachmentObjectUrls.push(url);
        const caption = outdatedPlan(item, binding) ? 'Обновите план · не в отчёте' : badgeFn ? `${badgeFn(idx)} · ${item.name}` : item.name;
        return `
          <figure class="attachment-photo">
            <a href="${url}" target="_blank" rel="noopener" title="Открыть изображение">
              <img src="${url}" alt="${escAttr(item.name)}" loading="lazy">
            </a>
            <figcaption title="${escAttr(caption)}">${escAttr(caption)}</figcaption>
            <button type="button" class="attachment-delete" data-delete-attachment="${escAttr(item.id)}" title="Удалить файл">
              ${icon('x')}
            </button>
          </figure>
        `;
      }).join('')}
    </div>
  ` : (emptyText ? `<p class="attachments-empty">${emptyText}</p>` : '');

  const photosHtml = renderImgGrid(photos, 'Фотографии не добавлены. Приложите 3–8 фото объекта для Приложения № 4.');
  const mapsHtml = maps.length
    ? `<div style="margin-top:12px;"><div class="attachments-subhead">Карты раздела 8.2 (заменяют Рисунки 8.3–8.6 в Word)</div>${renderImgGrid(maps, '', i => `Рис. 8.${i + 3}`)}</div>`
    : '';
  const analogShotsHtml = analogShots.length
    ? `<div style="margin-top:12px;"><div class="attachments-subhead">Скриншоты аналогов (Приложение № 3)</div>${renderImgGrid(analogShots, '', i => `Аналог №${i + 1}`)}</div>`
    : '';

  const docsHtml = documents.length ? `
    <div class="attachment-doc-list">
      ${documents.map(doc => {
        const url = URL.createObjectURL(doc.blob);
        attachmentObjectUrls.push(url);
        return `
          <div class="attachment-doc-row">
            <a href="${url}" download="${escAttr(doc.name)}" title="Скачать документ">
              ${icon('file-text')}
              <span class="attachment-doc-info">
                <strong>${escAttr(doc.name)}</strong>
                <small>${formatBytes(doc.size)}</small>
              </span>
            </a>
            <button type="button" class="attachment-delete attachment-delete-inline" data-delete-attachment="${escAttr(doc.id)}" title="Удалить документ">
              ${icon('trash-2')}
            </button>
          </div>
        `;
      }).join('')}
    </div>
  ` : `<p class="attachments-empty">Документы не добавлены. Приложите выписку ЕГРН и акт осмотра для Приложения № 2.</p>`;

  return `
    <div class="attachments-summary">
      <span>${icon('image')} Фото: <b>${summary.photos}</b></span>
      <span>${icon('map-pin')} Карты 8.2: <b>${summary.maps}/4</b></span>
      <span>${icon('camera')} Скрины аналогов: <b>${summary.analogScreenshots}</b></span>
      <span>${icon('file-text')} Документы: <b>${summary.documents}</b></span>
      <span>Объём: <b>${formatBytes(summary.totalBytes)}</b></span>
    </div>
    ${photosHtml}
    ${mapsHtml}
    ${analogShotsHtml}
    ${docsHtml}
  `;
}

async function hydrateAttachmentsPanel(caseId) {
  const panel = document.getElementById('attachments-panel');
  if (!panel || panel.dataset.caseId !== caseId) return;
  try {
    const records = await listAttachments(caseId);
    const binding = records.some(item => item.mapBinding) ? await mapBinding(findCaseById(cases, caseId)) : null;
    const current = document.getElementById('attachments-panel');
    if (!current || current !== panel) return;
    revokeAttachmentUrls();
    panel.innerHTML = renderAttachmentsPanel(records, binding);
    panel.querySelectorAll('[data-delete-attachment]').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('Удалить этот файл из дела?')) return;
        try {
          await deleteAttachment(btn.dataset.deleteAttachment);
          await hydrateAttachmentsPanel(caseId);
          logActivityEvent({
            employeeId: currentProfile.employeeId,
            caseId,
            actionType: 'delete_attachment',
            label: 'Удалён файл дела',
          });
          toast('Файл удалён');
        } catch (err) {
          console.error(err);
          toast('Не удалось удалить файл: ' + err.message);
        }
      });
    });
  } catch (err) {
    console.error(err);
    panel.innerHTML = `<div class="attachments-error">Не удалось загрузить файлы: ${escAttr(err.message)}</div>`;
  }
}

async function handleAttachmentUpload(input, kind) {
  const c = getActiveCase();
  if (!c || !input) return;
  const files = Array.from(input.files || []);
  input.value = '';
  if (!files.length) return;

  try {
    const { added, errors, savedBytes = 0 } = await addAttachments(c.id, files, kind);
    if (added) {
      const labelMap = {
        photo: 'Добавлены фотографии объекта',
        map: 'Добавлены карты раздела 8.2',
        analog_screenshot: 'Добавлены скриншоты аналогов',
        document: 'Добавлены документы объекта',
      };
      const savedNote = savedBytes > 20 * 1024 ? ` (сжато на ${formatBytes(savedBytes)} для Word)` : '';
      const toastMap = {
        photo: `Добавлено фото: ${added}${savedNote}`,
        map: `Добавлено карт (8.2): ${added}${savedNote}`,
        analog_screenshot: `Добавлено скриншотов аналогов: ${added}${savedNote}`,
        document: `Добавлено документов: ${added}`,
      };
      logActivityEvent({
        employeeId: currentProfile.employeeId,
        caseId: c.id,
        caseNumber: c.number,
        actionType: 'upload_attachment',
        label: labelMap[kind] || 'Добавлены файлы объекта',
        details: `Файлов: ${added}${savedNote}`,
      });
      await hydrateAttachmentsPanel(c.id);
      toast(toastMap[kind] || `Добавлено файлов: ${added}`);
    }
    if (errors.length) {
      alert('Не удалось добавить файлы:\n\n' + errors.slice(0, 8).join('\n'));
    }
  } catch (err) {
    console.error(err);
    toast('Ошибка загрузки файлов: ' + err.message);
  }
}

/**
 * Печать отчёта в отдельном печатном контейнере.
 * Позволяет сохранить читаемый PDF через диалог печати браузера.
 */
async function handlePrintReport() {
  const c = getActiveCase();
  if (!c) {
    toast('Сначала выберите дело');
    return;
  }
  const prof = getResolvedAppraiserProfile(c.objectData.appraiserId || c.assignedTo || c.objectData.appraiser);

  const photoUrls = [];
  let attachments = null;
  try {
    const raw = await checkPlanVersions(c, await getReportAttachments(c.id));
    if (raw.omitSampleMaps) toast('Устаревший план не попадёт в печать. Обновите карту в аналогах.');
    const printable = file => {
      const url = URL.createObjectURL(new Blob([file.data], { type: file.mime }));
      photoUrls.push(url);
      return { name: file.name, url };
    };
    attachments = {
      photos: raw.photos.map(printable),
      maps: raw.maps.map(printable),
      documents: raw.documents,
    };
  } catch (err) {
    console.warn('Не удалось прочитать вложения для печати:', err);
  }

  let root = document.getElementById('print-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'print-root';
    document.body.appendChild(root);
  }
  root.innerHTML = renderPrintableReport(c, prof, attachments);

  // Ждём декодирования фотографий, иначе в предпросмотре печати они могут остаться пустыми
  const images = Array.from(root.querySelectorAll('img'));
  await Promise.all(images.map(img => (
    img.decode ? img.decode().catch(() => {}) : Promise.resolve()
  )));

  const cleanup = () => photoUrls.forEach(url => URL.revokeObjectURL(url));
  window.addEventListener('afterprint', cleanup, { once: true });
  window.print();
  setTimeout(cleanup, 60000);
}

async function exportWithHistory(c, profile, calculation, isDraft, bundle) {
  // Данные фиксируются до первого await, чтобы параллельная правка не меняла выпуск.
  const snapshot = captureReport(c, getPeriodicRefs(), profile, calculation, getActiveMember().name);
  const copy = snapshot.caseItem;
  const attachments = await checkPlanVersions(copy, await getReportAttachments(c.id, { includeDocumentData: true }));
  const mapWarning = attachments.omitSampleMaps ? 'Файл выгружен без устаревшего плана. Обновите карту в аналогах.' : '';
  const options = {attachments,periodicRefs:copy.periodicRefs,preserveHighlights:false,isDraft};
  let word;
  if (bundle) {
    await exportCaseZipBundle(copy, snapshot.profile, {...options, onWord: file => { word = file; }});
  } else {
    word = await exportApartmentReport(copy.objectData, copy.analogs, snapshot.profile, options);
  }
  if (isDraft) return { attachments, warning:mapWarning };
  const current = cases.find(item => item.id === c.id);
  if (!current) return {attachments,warning:'Дело удалено во время выгрузки. Версия не сохранена.'};
  if (!current.periodicRefs) {
    current.periodicRefs = copy.periodicRefs;
    cases = updateCase(cases,current);
  }
  try {
    await archiveReport(snapshot,word,attachments);
  } catch (error) {
    console.error('Ошибка архива версий',error);
    return {attachments,warning:'Файл скачан, но версия не сохранена. Проверьте свободное место в браузере.'};
  }
  return {attachments, warning:saveErrorMsg ? 'Версия в архиве. Сохранить изменения дела не удалось.' : mapWarning};
}

function historyDialog(title, content) {
  const dialog = document.getElementById('modal-dialog');
  dialog.innerHTML = `<div class="modal-header">
    <h3>${escAttr(title)}</h3>
    <button class="btn btn-secondary btn-sm" aria-label="Закрыть" id="modal-close">${CLOSE_ICON_SVG}</button>
  </div><div class="case-history">${content}</div>`;
  dialog.querySelector('#modal-close').onclick = () => dialog.close();
  showEnhancedModal(dialog);
  return dialog;
}

const historyDate = date => new Date(date).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'});

function showSources(c) {
  const o = c.objectData;
  const sources = Object.entries(o.fieldSources || {});
  const history = o.importHistory || [];
  historyDialog('Источники и изменения',`
    ${!sources.length ? '<p>Для этого дела источники ещё не записаны.</p>' : ''}
    ${sources.map(([field,meta]) => `<article>
      <strong>${escAttr(meta.label)}</strong>
      <div>${escAttr(readableValue(field,o[field]) || '—')}</div>
      <p>${escAttr(meta.source)} · ${historyDate(meta.at)} · ${escAttr(meta.author)}</p>
    </article>`).join('')}
    ${history.length ? '<h3>История изменений</h3>' : ''}
    ${history.map(entry => `<details>
      <summary>${escAttr(entry.source)} · ${historyDate(entry.at)}</summary>
      <p>${escAttr(entry.author)} · Применено полей — ${entry.applied}</p>
      ${entry.decisions.map(d => `<article>
        <strong>${escAttr(d.label)}</strong>
        <div>${escAttr(d.existingSource)} · ${escAttr(d.existingValue ?? '—')}</div>
        <div>${escAttr(d.incomingSource)} · ${escAttr(d.incomingValue ?? '—')}</div>
        <p>${d.choice === 'incoming' ? 'Принято новое значение' : 'Оставлено прежнее значение'}</p>
      </article>`).join('')}
    </details>`).join('')}`);
}

async function showVersions(c) {
  const dialog = historyDialog('Версии отчёта',`
    <div class="version-head"><strong>Справочники</strong>
    ${c.periodicRefs ? '<button class="btn btn-secondary btn-sm" id="refresh-refs">Обновить из настроек</button>' : ''}</div>
    <p>${c.periodicRefs ? 'В деле сохранена отдельная копия. Обновление не меняет выпущенные файлы.' :
      'При первой чистовой выгрузке в деле сохранится копия данных из настроек.'}</p>
    ${c.periodicRefs ? `<details><summary>Данные текущего дела</summary>
      <p>${escAttr(c.periodicRefs.companyPolicy)}</p>
      <p>Период обзора · ${escAttr(c.periodicRefs.macroPeriod)}</p>
      <p>${escAttr(c.periodicRefs.statrieltUrl)}</p>
    </details>` : ''}
    <div id="version-list" aria-live="polite">Загрузка…</div>
    <p>Версии хранятся только в этом браузере. В резервную копию JSON они не входят. Для отдельной копии скачайте ZIP.</p>`);
  const list = dialog.querySelector('#version-list');
  dialog.querySelector('#refresh-refs')?.addEventListener('click', () => {
    if (!confirm('Заменить справочники этого дела данными из настроек? Локальные правки справочников будут заменены.')) return;
    c.periodicRefs = getPeriodicRefs();
    cases = updateCase(cases,c);
    dialog.close();
    render({animate:false});
    if (!saveErrorMsg) toast('Справочники дела обновлены');
  });
  let versions;
  try { versions = await reportVersions(c.id); }
  catch { list.textContent = 'Не удалось открыть хранилище версий.'; return; }
  list.innerHTML = versions.length ? versions.reverse().map((v,i) => `<article>
    <div class="version-head"><strong>Версия ${versions.length-i}</strong><span>${historyDate(v.createdAt)}</span></div>
    <div>№ ${escAttr(v.number)} · ${escAttr(money(v.total))}</div>
    <p>${escAttr(v.author)} · Аналогов — ${v.count}</p>
    <details><summary>Данные выпуска</summary>
      <div>${escAttr(v.address)}</div><div>${escAttr(v.company.name)} · ${escAttr(v.appraiser)}</div>
      <p>${escAttr(v.company.policy)}</p><p>Обзор рынка · ${escAttr(v.period)}</p>
    </details>
    <div class="version-actions">
      <button type="button" class="btn btn-secondary btn-sm" data-version="${i}">Скачать Word</button>
      <button type="button" class="btn btn-secondary btn-sm" data-version="${i}" data-zip>ZIP с исходниками</button>
    </div>
  </article>`).join('') : '<article>Здесь появятся чистовые отчёты после выгрузки Word или пакета дела.</article>';
  list.onclick = async event => {
    const button = event.target.closest('[data-version]');
    if (!button) return;
    const i = Number(button.dataset.version);
    button.disabled = true;
    try {
      const version = await readVersion(versions[i].id);
      const packed = button.hasAttribute('data-zip');
      const blob = packed ? await versionZip(version) : version.word;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'Отчёт_' + String(versions[i].number).replace(/[\\/]/g,'_') + '_версия_' +
        (versions.length-i) + (packed ? '.zip' : '.docx');
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href),30000);
    } catch { toast('Не удалось скачать версию. Проверьте хранилище браузера.'); }
    finally {button.disabled = false;}
  };
}

// Обе галочки вызывают одну и ту же запись, один расчёт и синхронизацию без новой навигации.
function setAnalogSelection(id, selected, cb = null) {
  const c = getActiveCase();
  const item = c?.analogs.find(a => String(a.id) === String(id));
  if (!item || Boolean(item.selected) === selected) return;
  const previous = { selected: item.selected, updatedAt: c.updatedAt };
  item.selected = selected;
  c.updatedAt = new Date().toISOString();
  if (!saveCases(cases).ok) {
    item.selected = previous.selected;
    c.updatedAt = previous.updatedAt;
    if (cb) cb.checked = Boolean(previous.selected);
    return;
  }
  const res = calculateValuation(c.objectData, c.analogs, c.objectData.tradeAdjustment);
  mapCalculation = res;
  mapFrame?.instance?.update(mapData());
  if (mapFrame && mapMode === 'split') return; // Строки «Рядом» уже обновлены по ID в syncTable.
  const count = c.analogs.filter(a => a.selected).length;
  rollNumber(document.querySelector('[data-analog-status="selected"] span'), count, Math.round);
  rollNumber(document.querySelector('[data-analog-status="primary"] span'), c.analogs.length - count, Math.round);
  c.analogs.forEach((a, idx) => {
    const rowEl = document.querySelector(`[data-analog-row="${CSS.escape(String(a.id))}"]`);
    if (!rowEl) return;
    const row = res.rows.find(r => r.id === a.id);
    const isSelected = a.selected;

    rowEl.classList.toggle('active-row', isSelected);
    rowEl.classList.toggle('inactive-row', !isSelected);

    const included = isSelected && row;
    rollNumber(rowEl.querySelector('[data-cell="adj-price"] span'),
      included ? row.finalAdjustedPrice : null, moneyPerSqm);
    rollNumber(rowEl.querySelector('[data-cell="weight"] strong'),
      included ? row.weight : null, weightFmt);
    const description = rowEl.querySelector('.correction-total');
    const text = included ? correctionLabel(row.correctionsCount) : '';
    if (description && description.textContent !== text) {
      description.textContent = text;
      if (!reducedMotion()) description.animate([{opacity:0},{opacity:1}], {duration:480});
    }

    const auditRow = document.querySelector(`[data-audit-row="${CSS.escape(String(a.id))}"] td`);
    if (auditRow) {
      const audit = (row && row.audit) ? row.audit : calculateAnalogAudit(a, c.objectData, c.objectData.tradeAdjustment, res.totalCorrections, res.selectedCount);
      auditRow.innerHTML = renderAnalogAuditDrawer(a, audit, c.objectData, idx + 1);
      createIcons({ icons, root: auditRow });
    }
  });
  if (cb && analogStatusFilter !== 'all') {
    const tr = cb.closest('tr');
    const remove = () => {
      if (!tr.isConnected || item.selected === (analogStatusFilter === 'selected')) return;
      const drawer = tr.nextElementSibling;
      if (drawer?.hasAttribute('data-audit-row')) drawer.remove();
      const next = tr.nextElementSibling;
      const previousTop = next?.getBoundingClientRect().top;
      tr.remove();
      if (!next || reducedMotion()) return;
      const offset = previousTop - next.getBoundingClientRect().top;
      for (let node = next; node; node = node.nextElementSibling) {
        node.animate([{translate: '0 ' + offset + 'px'}, {translate:'0 0'}],
          {duration:360, easing:'cubic-bezier(.22,.68,.26,1)'});
      }
    };
    tr.getAnimations().filter(a => a.id === 'filter-exit').forEach(a => a.cancel());
    if (item.selected !== (analogStatusFilter === 'selected')) {
      if (reducedMotion()) remove();
      else tr.animate([{opacity:1},{opacity:0}], {
        id:'filter-exit', delay:300, duration:300, fill:'forwards'
      }).onfinish = remove;
    }
  }
}

function bindEvents() {
  let edited = false;
  const form = document.getElementById('form-case-object');
  form?.addEventListener('input', () => { edited = true; });
  form?.addEventListener('change', () => { edited = true; });
  document.getElementById('btn-show-case-map')?.addEventListener('click', () => {
    if (edited) {
      if (!form.reportValidity() || !confirm('Сохранить изменения объекта и открыть карту?')) return;
      document.getElementById('btn-save-obj').click();
      if (saveErrorMsg) return;
    }
    switchMapMode('case', true);
  });
  document.querySelectorAll('[data-map-mode]').forEach(button => button.addEventListener('click', () => {
    if (mapMode !== button.dataset.mapMode) switchMapMode(button.dataset.mapMode);
  }));
  document.getElementById('case-versions')?.addEventListener('click', () => showVersions(getActiveCase()));
  document.getElementById('btn-case-sources')?.addEventListener('click', () => showSources(getActiveCase()));
  // Glass Appearance Adjuster Toggle & Close
  document.getElementById('btn-toggle-glass')?.addEventListener('click', e => {
    e.stopPropagation();
    isGlassDrawerOpen = !isGlassDrawerOpen;
    render();
  });
  document.getElementById('btn-close-glass')?.addEventListener('click', () => {
    isGlassDrawerOpen = false;
    render();
  });

  // Glass Sliders
  document.getElementById('range-blur')?.addEventListener('input', e => {
    glassSettings.blur = Number(e.target.value);
    applyGlassSettings();
    const out = document.getElementById('out-blur');
    if (out) out.textContent = `${glassSettings.blur} px`;
  });
  document.getElementById('range-opacity')?.addEventListener('input', e => {
    glassSettings.opacity = Number(e.target.value);
    applyGlassSettings();
    const out = document.getElementById('out-opacity');
    if (out) out.textContent = `${Math.round(glassSettings.opacity * 100)}%`;
  });
  document.getElementById('range-edge')?.addEventListener('input', e => {
    glassSettings.edge = Number(e.target.value);
    applyGlassSettings();
    const out = document.getElementById('out-edge');
    if (out) out.textContent = `${Math.round(glassSettings.edge * 100)}%`;
  });
  document.getElementById('picker-tint')?.addEventListener('input', e => {
    glassSettings.tint = e.target.value;
    applyGlassSettings();
  });

  // Glass Presets
  document.querySelectorAll('[data-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const preset = btn.dataset.preset;
      if (preset === 'clear') {
        glassSettings = { blur: 8, opacity: 0.15, saturation: 1.1, edge: 0.8, tint: '#ffffff' };
      } else if (preset === 'frosted') {
        glassSettings = { blur: 22, opacity: 0.35, saturation: 1.25, edge: 0.65, tint: '#ffffff' };
      } else if (preset === 'solid') {
        glassSettings = { blur: 32, opacity: 0.85, saturation: 1.0, edge: 0.35, tint: '#ffffff' };
      }
      applyGlassSettings();
      render();
      toast(`Применён стиль стекла: ${btn.textContent}`);
    });
  });

  document.getElementById('btn-reset-glass')?.addEventListener('click', () => {
    glassSettings = { blur: 22, opacity: 0.35, saturation: 1.25, edge: 0.65, tint: '#ffffff' };
    applyGlassSettings();
    render();
    toast('Свойства стекла сброшены по умолчанию');
  });

  function bindChartPointEvents() {
    document.querySelectorAll('[data-point-idx]').forEach(dot => {
      dot.addEventListener('mouseenter', () => {
        const idx = Number(dot.dataset.pointIdx);
        const pts = getDashboardChartPoints(chartPeriod);
        const p = pts[idx];
        if (!p) return;
        document.querySelectorAll('.chart-html-dot.active').forEach(d => d.classList.remove('active'));
        dot.classList.add('active');
        const badge = document.getElementById('chart-pin-badge');
        const line = document.getElementById('chart-crosshair-line');
        const px = dot.dataset.px;
        const py = dot.dataset.py;
        const cx = dot.dataset.cx;
        if (badge && px && py) {
          badge.style.left = `${px}%`;
          badge.style.top = `${py}%`;
          badge.textContent = `${p.price.toLocaleString('ru-RU')} ₽`;
        }
        if (line && cx) {
          line.setAttribute('x1', cx);
          line.setAttribute('x2', cx);
        }
      });
    });
  }
  bindChartPointEvents();

  let chartFadeTimer = null;
  function refreshChartSlotSmoothly() {
    const slot = document.getElementById('dash-chart-slot');
    if (!slot) {
      render({ animate: false });
      return;
    }
    if (chartFadeTimer) clearTimeout(chartFadeTimer);
    const immediate = reducedMotion();
    if (!immediate) {
      slot.style.opacity = '0';
      slot.style.transform = 'translateY(3px)';
    }
    chartFadeTimer = setTimeout(() => {
      slot.innerHTML = renderGlassChart(chartPeriod);
      const deltaSlot = document.getElementById('dash-market-delta-slot');
      if (deltaSlot) {
        const series = getDashboardMarketSeries(chartPeriod);
        const selCount = cases.flatMap(c => (c.analogs || []).filter(a => a.selected)).length;
        deltaSlot.innerHTML = series.deltaPct != null
          ? `<span class="kpi-delta ${series.deltaPct >= 0 ? 'pos' : 'neg'}">${series.deltaPct >= 0 ? '+' : ''}${series.deltaPct.toFixed(1).replace('.', ',')}%</span>`
          : `<span class="kpi-delta neutral">${selCount ? `${selCount} выбранных аналогов` : 'Нет аналогов'}</span>`;
      }
      bindChartPointEvents();
      requestAnimationFrame(() => {
        slot.style.opacity = '1';
        slot.style.transform = 'translateY(0)';
      });
    }, immediate ? 0 : 150);
  }

  // Chart Period Switcher (in-place, smooth crossfade)
  document.querySelectorAll('[data-period]').forEach(btn => {
    btn.addEventListener('click', () => {
      chartPeriod = btn.dataset.period;
      document.querySelectorAll('[data-period]').forEach(b => b.classList.toggle('active', b === btn));
      const customDates = document.getElementById('dash-custom-dates');
      if (customDates) customDates.classList.toggle('open', chartPeriod === 'custom');
      refreshChartSlotSmoothly();
    });
  });

  document.getElementById('dash-date-from')?.addEventListener('change', e => {
    dashDateFrom = e.target.value;
    refreshChartSlotSmoothly();
  });

  document.getElementById('dash-date-to')?.addEventListener('change', e => {
    dashDateTo = e.target.value;
    refreshChartSlotSmoothly();
  });

  // Chart / Table View Toggle (in-place, smooth crossfade)
  document.querySelectorAll('[data-chart-view]').forEach(btn => {
    btn.addEventListener('click', () => {
      dashChartView = btn.dataset.chartView;
      document.querySelectorAll('[data-chart-view]').forEach(b => b.classList.toggle('active', b === btn));
      refreshChartSlotSmoothly();
    });
  });

  // Мобильная навигация: бургер, закрытие шторки и кнопки нижнего таббара
  document.getElementById('btn-mobile-menu')?.addEventListener('click', () => {
    setMobileDrawerOpen(!isMobileDrawerOpen);
  });
  document.getElementById('btn-mobile-drawer-close')?.addEventListener('click', closeMobileDrawer);
  document.querySelectorAll('[data-mobile-menu="toggle"]').forEach(btn => {
    btn.addEventListener('click', () => setMobileDrawerOpen(!isMobileDrawerOpen));
  });
  document.querySelectorAll('[data-mobile-action="new-case"]').forEach(btn => {
    btn.addEventListener('click', () => {
      closeMobileDrawer();
      openCreateCaseModal();
    });
  });

  // Keep the SVG mounted so selection and deselection share one transition.
  const filters = document.querySelectorAll('[data-dash-filter]');
  if (filters.length) {
    const rows = document.querySelectorAll('#dash-table-slot [data-case-row]');
    const syncFilters = () => {
      const visible = new Set(cases.filter(c => dashTableFilter === 'all' ||
        (dashTableFilter === 'pinned' ? c.isPinned : c.status === dashTableFilter)).map(c => String(c.id)));
      rows.forEach(row => { row.hidden = !visible.has(row.dataset.caseRow); });
      document.getElementById('dash-table-count').textContent = String(visible.size);
      filters.forEach(control => {
        const selected = control.dataset.dashFilter === dashTableFilter;
        control.classList.toggle(control.matches('.dash-filter-pill') ? 'active' : 'is-active', selected);
        if (control.matches('button')) control.setAttribute('aria-pressed', String(selected));
      });
    };
    filters.forEach(control => control.addEventListener('click', () => {
      const next = control.dataset.dashFilter;
      dashTableFilter = next === dashTableFilter ? 'all' : next;
      syncFilters();
    }));
    syncFilters();
  }

  // Закрепление боковой панели (Pin toggle)
  document.getElementById('btn-sidebar-pin')?.addEventListener('click', e => {
    e.stopPropagation();
    isSidebarPinned = !isSidebarPinned;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('rosocenka_sidebar_pinned', String(isSidebarPinned));
    }
    const sb = document.getElementById('app-sidebar');
    if (sb) {
      if (isSidebarPinned) {
        sb.classList.add('is-pinned');
        sb.classList.add('is-expanded');
      } else {
        sb.classList.remove('is-pinned');
        sb.classList.toggle('is-expanded', isSidebarHovered);
      }
    }
    const pin = e.currentTarget;
    pin.classList.toggle('pinned', isSidebarPinned);
    pin.title = isSidebarPinned ? 'Открепить боковую панель' : 'Закрепить боковую панель';
    pin.innerHTML = icon(isSidebarPinned ? 'pin-off' : 'pin');
    createIcons({ icons, root: pin });
    toast(isSidebarPinned ? 'Боковая панель закреплена' : 'Боковая панель откреплена');
  });

  // Переключатель темы слева в боковом меню и в Настройках (с плавной анимацией без мгновенного пересоздания DOM)
  const handleThemeToggle = () => {
    const nextTheme = userSettings.theme === 'dark' ? 'light' : 'dark';
    userSettings = saveUserSettings({ theme: nextTheme });
    applyUserSettings();
    const isDark = nextTheme === 'dark';
    document.querySelectorAll('#btn-sidebar-theme-toggle, #btn-settings-theme-toggle').forEach(el => {
      el.classList.toggle('is-dark', isDark);
      el.setAttribute('aria-checked', String(isDark));
      const lbl = el.querySelector('.theme-pill-label');
      if (lbl) lbl.textContent = isDark ? 'Тёмная' : 'Светлая';
    });
    const sub = document.querySelector('#btn-settings-theme-toggle')?.closest('.settings-row')?.querySelector('.settings-row-info > span');
    if (sub) sub.textContent = isDark ? 'Включена тёмная тема' : 'Включена светлая тема';
  };
  document.getElementById('btn-sidebar-theme-toggle')?.addEventListener('click', handleThemeToggle);
  document.getElementById('btn-settings-theme-toggle')?.addEventListener('click', handleThemeToggle);

  // Добавление своего города в Настройках
  const addCustomCity = () => {
    const inp = document.getElementById('input-settings-new-city');
    const raw = String(inp?.value || '').trim().replace(/^г\.?\s*/i, '');
    if (!raw) return;
    const prev = Array.isArray(userSettings.customCities) ? userSettings.customCities : [];
    const nextCities = Array.from(new Set([...prev, raw]));
    userSettings = saveUserSettings({ customCities: nextCities, defaultCity: raw });
    render({ animate: false });
    toast(`Город «${raw}» добавлен и выбран по умолчанию`);
  };
  document.getElementById('btn-settings-add-city')?.addEventListener('click', addCustomCity);
  document.getElementById('input-settings-new-city')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addCustomCity();
    }
  });

  // Обработчики страницы «Настройки»
  document.querySelectorAll('[data-set-setting]').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.setSetting;
      const val = btn.dataset.setVal;
      userSettings = saveUserSettings({ [key]: val });
      applyUserSettings();
      render({ animate: false });
      toast('Настройка сохранена');
    });
  });

  document.querySelectorAll('[data-toggle-setting]').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.toggleSetting;
      if (key === 'sidebarPinned') {
        isSidebarPinned = !isSidebarPinned;
        try { localStorage.setItem('rosocenka_sidebar_pinned', String(isSidebarPinned)); } catch {}
        userSettings = saveUserSettings({ sidebarPinned: isSidebarPinned });
        btn.classList.toggle('on', isSidebarPinned);
        btn.setAttribute('aria-checked', String(isSidebarPinned));
        const sb = document.getElementById('app-sidebar');
        if (sb) {
          sb.classList.toggle('is-pinned', isSidebarPinned);
          sb.classList.toggle('is-expanded', isSidebarPinned);
        }
        toast(isSidebarPinned ? 'Боковое меню закреплено' : 'Боковое меню откреплено');
        return;
      }
      const next = !userSettings[key];
      userSettings = saveUserSettings({ [key]: next });
      btn.classList.toggle('on', next);
      btn.setAttribute('aria-checked', String(next));
      applyUserSettings();
      toast('Настройка сохранена');
    });
  });

  document.querySelectorAll('[data-select-setting]').forEach(sel => {
    sel.addEventListener('change', () => {
      const key = sel.dataset.selectSetting;
      const raw = sel.value;
      const val = (key === 'defaultTradeAdjustment' || key === 'idleTimeoutSec') ? Number(raw) : raw;
      userSettings = saveUserSettings({ [key]: val });
      applyUserSettings();
      toast('Параметр по умолчанию обновлён');
    });
  });

  document.getElementById('settings-emp-select')?.addEventListener('change', e => {
    currentProfile = setCurrentProfile({ role: 'appraiser', employeeId: e.target.value });
    render({ animate: false });
    toast(`Специалист: ${getActiveMember().name}`);
  });

  document.getElementById('btn-settings-periodic-refs')?.addEventListener('click', () => {
    openPeriodicRefsModal();
  });

  document.getElementById('btn-settings-edit-profile')?.addEventListener('click', () => {
    openAppraiserProfileModal(currentProfile.employeeId);
  });

  document.getElementById('btn-settings-export-backup')?.addEventListener('click', () => {
    handleExportBackup();
  });

  document.getElementById('btn-settings-import-backup')?.addEventListener('click', handleImportBackup);
  document.getElementById('btn-settings-import-case')?.addEventListener('click', handleImportCaseTransfer);
  document.getElementById('btn-case-transfer')?.addEventListener('click', () => {
    const c = getActiveCase();
    if (c) openCaseTransferModal(c);
  });

  document.getElementById('btn-settings-reset')?.addEventListener('click', () => {
    if (!confirm('Сбросить все персональные настройки интерфейса и параметров оценки?')) return;
    userSettings = resetUserSettings();
    isSidebarPinned = Boolean(userSettings.sidebarPinned);
    try { localStorage.setItem('rosocenka_sidebar_pinned', String(isSidebarPinned)); } catch {}
    applyUserSettings();
    render({ animate: false });
    toast('Настройки сброшены по умолчанию');
  });

  document.getElementById('btn-settings-reset-demo')?.addEventListener('click', () => {
    document.getElementById('btn-reset-demo')?.click();
  });

  // У разделов есть CSS-вход workspace-in. Не снимаем весь документ повторно.
  document.querySelectorAll('[data-nav]').forEach(btn => {
    btn.addEventListener('click', () => {
      closeMobileDrawer();
      const target = btn.dataset.nav;
      if (target === currentView) return;
      transitionRender(() => {
        if (target === 'dashboard') {
          currentView = 'dashboard';
        } else if (target === 'map') {
          currentView = 'map';
        } else if (target === 'control') {
          currentView = 'control';
        } else if (target === 'productivity') {
          currentView = 'productivity';
        } else if (target === 'settings') {
          currentView = 'settings';
        } else {
          currentView = 'cabinet';
          if (target === 'all-cases') filterStatus = 'all';
          if (target === 'in-progress') filterStatus = 'В работе';
          if (target === 'ready') filterStatus = 'Готов';
        }
      });
    });
  });

  // Temporary Profile Switcher (Руководитель / Оценщик)
  document.querySelectorAll('[data-role-switch]').forEach(btn => {
    btn.addEventListener('click', () => {
      const nextRole = btn.dataset.roleSwitch;
      if (nextRole === currentProfile.role) return;
      const before = captureRole();
      const previousView = currentView;
      if (nextRole === 'manager') {
        currentProfile = setCurrentProfile({ role: 'manager', employeeId: 'emp_anna' });
      } else {
        const defaultAppraiser = currentProfile.employeeId === 'emp_anna' ? 'emp_lyuda' : currentProfile.employeeId;
        currentProfile = setCurrentProfile({ role: 'appraiser', employeeId: defaultAppraiser });
        if (currentView === 'control') currentView = 'productivity';
      }
      render({animate: previousView !== currentView});
      if (before && previousView === currentView) {
        document.querySelector('.view-pane')?.animate([{opacity:.74},{opacity:1}], {duration:430, easing:'ease-out'});
      }
      animateRole(before);
      document.querySelector(`.role-pill[data-role-switch="${nextRole}"]`)?.focus({preventScroll:true});
    });
  });

  document.getElementById('sidebar-emp-select')?.addEventListener('change', e => {
    currentProfile = setCurrentProfile({ role: 'appraiser', employeeId: e.target.value });
    render({ animate: true });
    toast(`Активный оценщик: ${getActiveMember().shortName}`);
  });

  // Переключатель области дел в разделе «Продуктивность»
  document.querySelectorAll('[data-prod-scope]').forEach(btn => {
    btn.addEventListener('click', () => {
      prodScope = btn.dataset.prodScope;
      refreshControlSmoothly();
    });
  });

  document.getElementById('btn-prod-new-case')?.addEventListener('click', () => {
    openNewCaseModal();
  });
  document.getElementById('btn-prod-edit-profile')?.addEventListener('click', () => {
    openAppraiserProfileModal(currentProfile.employeeId);
  });

  // Control Zone period & employee filters
  function formatAnimNumber(val, fmt) {
    if (fmt === 'pct') return `${Math.round(val)}%`;
    if (fmt === 'dec2pct') return `${val.toFixed(2).replace('.', ',')}%`;
    if (fmt === 'min') return `${Math.round(val)} мин`;
    if (fmt === 'hm') {
      if (val > 0 && val < 60) return 'до 1 мин';
      const m = Math.round(val / 60);
      const h = Math.floor(m / 60);
      const rem = m % 60;
      return h > 0 ? `${h}ч ${rem}м` : `${rem}м`;
    }
    return `${Math.round(val)}`;
  }

  function refreshControlSmoothly() {
    if (reducedMotion()) return render({ animate: false });
    const prevNums = {};
    document.querySelectorAll('[data-anim-key]').forEach(el => {
      const v = parseFloat(el.dataset.animVal);
      if (!Number.isNaN(v)) prevNums[el.dataset.animKey] = v;
    });

    render({ animate: false });

    const slot = document.getElementById('control-body-slot');
    if (slot) {
      slot.classList.remove('is-fading');
      void slot.offsetWidth;
      slot.classList.add('is-fading');
    }

    const targets = [];
    document.querySelectorAll('[data-anim-key]').forEach(el => {
      const key = el.dataset.animKey;
      const to = parseFloat(el.dataset.animVal);
      if (Number.isNaN(to)) return;
      const from = Object.prototype.hasOwnProperty.call(prevNums, key) ? prevNums[key] : 0;
      if (Math.abs(to - from) < 0.001) return;
      targets.push({ el, from, to, fmt: el.dataset.animFmt || 'int' });
      el.classList.add('kpi-num-rolling');
    });

    if (targets.length > 0 && typeof requestAnimationFrame === 'function') {
      const duration = 520;
      const start = performance.now();
      const tick = now => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        for (const item of targets) {
          const cur = item.from + (item.to - item.from) * eased;
          item.el.textContent = formatAnimNumber(cur, item.fmt);
        }
        if (t < 1) {
          requestAnimationFrame(tick);
        } else {
          for (const item of targets) {
            item.el.textContent = formatAnimNumber(item.to, item.fmt);
            item.el.classList.remove('kpi-num-rolling');
          }
        }
      };
      requestAnimationFrame(tick);
    }
  }

  document.querySelectorAll('[data-ctrl-period]').forEach(btn => {
    btn.addEventListener('click', () => {
      controlPeriod = btn.dataset.ctrlPeriod;
      if (controlPeriod !== 'custom') {
        const bounds = getControlPeriodBounds();
        controlDateFrom = bounds.from;
        controlDateTo = bounds.to;
      }
      refreshControlSmoothly();
    });
  });

  document.getElementById('control-date-from')?.addEventListener('change', e => {
    controlPeriod = 'custom';
    controlDateFrom = e.target.value;
    refreshControlSmoothly();
  });

  document.getElementById('control-date-to')?.addEventListener('change', e => {
    controlPeriod = 'custom';
    controlDateTo = e.target.value;
    refreshControlSmoothly();
  });

  document.querySelector('[data-examples]')?.addEventListener('click', () => {
    examples = !examples;
    refreshControlSmoothly();
  });
  document.querySelector('.staff-expand')?.addEventListener('click', e => {
    staffExpanded = !staffExpanded;
    e.currentTarget.setAttribute('aria-expanded', String(staffExpanded));
  });
  const groupButton = document.querySelector('[data-group-mode]');
  function updateStaffSelection() {
    groupButton.setAttribute('aria-pressed', String(staffGroupMode));
    document.querySelector('.staff-expand span').textContent = staffSummary();
    for (const button of document.querySelectorAll('[data-ctrl-emp]')) {
      const id = button.dataset.ctrlEmp;
      const active = id === 'all' ? !selectedStaff.size : selectedStaff.has(id);
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('active', active);
    }
    // Фильтры и их фокус остаются на месте. Меняем только результаты.
    const slot = document.getElementById('control-body-slot');
    const scrollY = window.scrollY;
    const previousTable = slot.querySelector('.control-table-wrap');
    const oldHeight = previousTable.getBoundingClientRect().height;
    const oldLeft = previousTable.scrollLeft;
    // При коротком списке браузер иначе сам сдвинет страницу к новому низу.
    const top = slot.getBoundingClientRect().top + scrollY;
    slot.style.minHeight = scrollY ? Math.ceil(window.innerHeight + scrollY - top) + 'px' : '';
    slot.innerHTML = renderControlView(true);
    createIcons({ icons, root: slot });
    enhanceAllCustomControls(slot);
    const table = slot.querySelector('.control-table-wrap');
    table.scrollLeft = oldLeft;
    const newHeight = table.getBoundingClientRect().height;
    if (!reducedMotion() && oldHeight !== newHeight) {
      table.animate([
        {height: oldHeight + 'px', overflowY:'hidden'},
        {height: newHeight + 'px', overflowY:'hidden'}
      ], {duration:430, easing:'cubic-bezier(.22,.65,.25,1)'});
    }
    slot.querySelectorAll('[data-action="open-case"]').forEach(button => {
      button.onclick = () => openCase(button.dataset.id);
    });
    if (window.scrollY !== scrollY) window.scrollTo({top: scrollY, behavior:'instant'});
    if (!reducedMotion()) {
      slot.getAnimations().filter(a => a.id === 'staff-change').forEach(a => a.cancel());
      slot.animate([{opacity:.68}, {opacity:1}], {id:'staff-change', duration:420, easing:'ease-out'});
    }
  }
  groupButton?.addEventListener('click', () => {
    staffGroupMode = !staffGroupMode;
    if (!staffGroupMode && selectedStaff.size > 1) {
      selectedStaff.clear();
      updateStaffSelection();
    } else groupButton.setAttribute('aria-pressed', String(staffGroupMode));
  });
  document.querySelectorAll('[data-ctrl-emp]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.ctrlEmp;
      if (id === 'all') {
        selectedStaff.clear();
        staffGroupMode = false;
      } else if (staffGroupMode) {
        if (!selectedStaff.delete(id)) selectedStaff.add(id);
      } else {
        const deselect = selectedStaff.has(id);
        selectedStaff.clear();
        if (!deselect) selectedStaff.add(id);
      }
      updateStaffSelection();
    });
  });

  // Breadcrumbs navigation with smooth transition
  document.getElementById('crumb-dashboard')?.addEventListener('click', e => {
    e.preventDefault();
    transitionRender(() => {
      currentView = 'dashboard';
    });
  });
  document.getElementById('crumb-cabinet')?.addEventListener('click', e => {
    e.preventDefault();
    transitionRender(() => {
      currentView = 'cabinet';
    });
  });

  // Open case tab with smooth tab transition
  document.querySelectorAll('[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      closeMobileDrawer();
      const targetTab = btn.dataset.tab;
      if (currentView === 'case' && activeTab === targetTab) return;
      currentView = 'case';
      activeTab = targetTab;
      render();
    });
  });

  document.getElementById('staff-add')?.addEventListener('submit', e => {
    e.preventDefault();
    try {
      const member = addLocalAppraiser(e.currentTarget.elements.namedItem('name').value);
      render({ animate: false });
      toast(member.shortName + ' добавлен в команду');
    } catch (error) { toast(error.message); }
  });

  // Create new case buttons
  const openNewCaseModal = () => {
    closeMobileDrawer();
    openCreateCaseModal();
  };
  document.getElementById('btn-create-case-sidebar')?.addEventListener('click', openNewCaseModal);
  document.getElementById('btn-new-case-head')?.addEventListener('click', openNewCaseModal);
  document.getElementById('btn-export-backup')?.addEventListener('click', handleExportBackup);
  document.getElementById('btn-import-backup')?.addEventListener('click', handleImportBackup);
  document.getElementById('btn-empty-create')?.addEventListener('click', openNewCaseModal);
  document.getElementById('btn-hero-new')?.addEventListener('click', openNewCaseModal);
  document.getElementById('btn-top-new-case')?.addEventListener('click', openNewCaseModal);

  // Search cases input
  const searchInput = document.getElementById('search-cases-input');
  if (searchInput) {
    searchInput.addEventListener('input', e => {
      searchQuery = e.target.value;
      render();
      const input = document.getElementById('search-cases-input');
      if (input) {
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
      }
    });
  }

  // Filter status pills
  document.querySelectorAll('[data-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      filterStatus = btn.dataset.filter;
      render();
    });
  });

  // Клик по всей карточке или строке дела открывает его (игнорируя кнопки/ссылки внутри)
  document.querySelectorAll('[data-card-open-case]').forEach(card => {
    card.addEventListener('keydown', e => { if (e.target === card && e.key === 'Enter') card.click(); });
    card.addEventListener('click', e => {
      if (e.target.closest('button, a, input, select, label, [data-action]')) return;
      const id = card.dataset.cardOpenCase;
      if (!id) return;
      openCase(id);
    });
  });

  // Case card actions (open, toggle-pin, delete, export)
  document.querySelectorAll('[data-action]').forEach(btn => {
    btn.addEventListener('click', async e => {
      const action = btn.dataset.action;
      const id = btn.dataset.id;

      if (action === 'toggle-pin') {
        e.stopPropagation();
        cases = toggleCasePin(cases, id);
        const c = findCaseById(cases, id);
        const isPinned = Boolean(c && c.isPinned);
        btn.classList.toggle('pinned', isPinned);
        btn.title = isPinned ? 'Открепить' : 'Закрепить';
        if (isPinned) {
          btn.classList.remove('is-bursting');
          void btn.offsetWidth;
          btn.classList.add('is-bursting');
          spawnStarSparkBurst(btn);
          setTimeout(() => btn.classList.remove('is-bursting'), 450);
        }
        const pinnedPillCount = document.querySelector('[data-dash-filter="pinned"] .filter-count');
        if (pinnedPillCount) {
          pinnedPillCount.textContent = String(cases.filter(x => x.isPinned).length);
        }
        toast(isPinned ? `Дело № ${c.number} закреплено на главной` : `Дело № ${c.number} откреплено`);
        if (dashTableFilter === 'pinned' || currentView === 'all-cases') {
          setTimeout(() => render({ animate: false }), 380);
        }
      } else if (action === 'open-case') {
        openCase(id);
      } else if (action === 'delete-case') {
        if (confirm('Вы уверены, что хотите удалить дело, все версии отчёта и вложения?')) {
          cases = deleteCaseById(cases, id);
          if (cases.some(c => c.id === id)) return toast('Не удалось сохранить удаление дела');
          const removed = await Promise.allSettled([deleteVersions(id),deleteAttachmentsForCase(id)]);
          if (activeCaseId === id) {
            activeCaseId = cases[0] ? cases[0].id : null;
            setActiveCaseId(activeCaseId);
          }
          render();
          toast(removed.some(r => r.status === 'rejected') ? 'Не удалось удалить все локальные файлы' : 'Дело и его версии удалены');
        }
      } else if (action === 'export-word') {
        const c = findCaseById(cases, id);
        if (c) {
          await exportCaseWord(c);
        }
      }
    });
  });

  // Quality Gate details modal
  document.getElementById('btn-show-quality-gate')?.addEventListener('click', () => {
    const c = getActiveCase();
    if (c) {
      const res = calculateValuation(c.objectData, c.analogs, c.objectData.tradeAdjustment);
      const quality = evaluateCaseQuality(c, res);
      openQualityDetailsModal(c, quality, false);
    }
  });

  // Case status select (Anti-Cheat: блокировка «Готов» без прохождения критериев ФСО)
  const statusSelect = document.getElementById('case-status-select');
  if (statusSelect) {
    statusSelect.addEventListener('change', e => {
      const c = getActiveCase();
      if (!c) return;
      const nextStatus = e.target.value;
      const res = calculateValuation(c.objectData, c.analogs, c.objectData.tradeAdjustment);
      const quality = evaluateCaseQuality(c, res);

      if (nextStatus === 'Готов' && !quality.canMarkReady) {
        e.target.value = c.status;
        logActivityEvent({
          employeeId: currentProfile.employeeId,
          caseId: c.id,
          caseNumber: c.number,
          actionType: 'status_blocked',
          label: 'Блокировка статуса «Готов»',
          details: `Отклонено: ${quality.blockers.slice(0, 2).join('; ')}`,
          isWarning: true,
        });
        openQualityDetailsModal(c, quality, true);
        return;
      }

      c.status = nextStatus;
      if (nextStatus === 'Готов') {
        c.progress = 100;
        logActivityEvent({
          employeeId: currentProfile.employeeId,
          caseId: c.id,
          caseNumber: c.number,
          actionType: 'status_ready',
          label: 'Отчёт переведён в «Готов»',
          details: `Пройдены все 6 критериев ФСО (100%, V = ${quality.variationCoeff != null ? quality.variationCoeff.toFixed(2).replace('.', ',') + '%' : '—'})`,
          isWarning: false,
        });
      }
      cases = updateCase(cases, c);
      render();
      toast('Статус дела изменён: ' + c.status);
    });
  }

  // Topbar print & word (единый обработчик для реестра, шапки и вкладки отчёта)
  document.getElementById('btn-top-print')?.addEventListener('click', handlePrintReport);
  document.getElementById('btn-print-report-tab')?.addEventListener('click', handlePrintReport);

  async function exportCaseWord(c) {
    if (!c) return;
    const res = calculateValuation(c.objectData, c.analogs, c.objectData.tradeAdjustment);
    if (!Number.isFinite(res.total) || res.total <= 0) {
      toast('Расчёт не сформирован: выберите аналоги на вкладке «Аналоги и поправки» и повторите экспорт.');
      return;
    }

    const quality = evaluateCaseQuality(c, res);
    const isDraft = !quality.canMarkReady;
    if (isDraft && userSettings.warnBeforeDraftWord !== false) {
      const blockersList = quality.blockers.map(b => `• ${b}`).join('\n');
      const ok = confirm(
        `Дело № ${c.number} не прошло полную проверку ФСО (${quality.passedCount} из ${quality.totalChecks}):\n\n`
        + `${blockersList}\n\n`
        + 'Выгрузить черновой файл с пометкой ПРОЕКТ?'
      );
      if (!ok) return;
    }

    toast(isDraft ? 'Формирование черновика отчёта Word (ПРОЕКТ, .docx)...' : 'Формирование чистового отчёта Word (.docx)...');
    try {
      const currentProf = getResolvedAppraiserProfile(c.objectData.appraiserId || c.assignedTo || c.objectData.appraiser);
      if (!c.objectData.appraiserProfile) {
        const snap = extractAppraiserSnapshot(currentProf);
        if (snap) {
          c.objectData.appraiserProfile = snap;
          cases = updateCase(cases, c);
        }
      }
      const prof = resolveCaseAppraiserProfile(c, currentProf);
      const archived = await exportWithHistory(c, prof, res, isDraft, false);
      const { attachments } = archived;
      const attachCount = (attachments?.photos?.length || 0) + (attachments?.documents?.length || 0);
      logActivityEvent({
        employeeId: currentProfile.employeeId,
        caseId: c.id,
        caseNumber: c.number,
        actionType: 'export_word', draft: isDraft,
        label: isDraft ? 'Выгружен Word — ПРОЕКТ (.docx)' : 'Выгружен официальный Word (.docx)',
        details: `${isDraft ? 'Черновик (ПРОЕКТ)' : 'Чистовой отчёт'}, ФСО: ${quality.score}%, аналогов: ${quality.selectedCount}, вложений: ${attachCount}`,
        isWarning: isDraft,
      });
      if (archived.warning) return toast(archived.warning);
      toast(isDraft ? 'Черновик отчёта Word (ПРОЕКТ) сформирован и загружен' : 'Чистовой отчёт Word (.docx) сформирован и загружен');
    } catch (err) {
      console.error(err);
      toast('Ошибка при формировании отчёта: ' + err.message);
    }
  }

  const handleExportWord = async () => {
    const c = getActiveCase();
    if (c) await exportCaseWord(c);
  };
  document.getElementById('btn-top-word')?.addEventListener('click', handleExportWord);
  document.getElementById('btn-export-word-sidebar')?.addEventListener('click', handleExportWord);
  document.getElementById('btn-export-word-rte')?.addEventListener('click', handleExportWord);

  const handleExportExcel = async () => {
    const c = getActiveCase();
    if (!c) return;
    const res = calculateValuation(c.objectData, c.analogs, c.objectData.tradeAdjustment);
    if (!Number.isFinite(res.total) || res.total <= 0) {
      toast('Расчёт не сформирован: выберите аналоги на вкладке «Аналоги и поправки».');
      return;
    }
    toast('Формирование расчёта Excel (.xlsx) с живыми формулами…');
    try {
      const currentProf = getResolvedAppraiserProfile(c.objectData.appraiserId || c.assignedTo || c.objectData.appraiser);
      const prof = resolveCaseAppraiserProfile(c, currentProf);
      await exportCalculationExcel(c.objectData, c.analogs, {
        caseItem: c,
        appraiserProfile: prof,
      });
      logActivityEvent({
        employeeId: currentProfile.employeeId,
        caseId: c.id,
        caseNumber: c.number,
        actionType: 'export_excel',
        label: 'Выгружен расчёт Excel (.xlsx)',
        details: `Итого: ${money(res.total)}, V=${Number(res.variationPct || 0).toFixed(2)}%`,
      });
      toast('Расчёт Excel (.xlsx) с живыми формулами загружен');
    } catch (err) {
      console.error(err);
      toast('Ошибка при формировании Excel: ' + err.message);
    }
  };
  document.getElementById('btn-export-excel-sidebar')?.addEventListener('click', handleExportExcel);

  const handleExportZipBundle = async () => {
    const c = getActiveCase();
    if (!c) return;
    const res = calculateValuation(c.objectData, c.analogs, c.objectData.tradeAdjustment);
    if (!Number.isFinite(res.total) || res.total <= 0) {
      toast('Расчёт не сформирован: выберите аналоги перед выгрузкой пакета дела.');
      return;
    }
    const quality = evaluateCaseQuality(c, res);
    const isDraft = !quality.canMarkReady;
    toast('Сборка полного пакета дела (.zip): Word + Excel + вложения…');
    try {
      const currentProf = getResolvedAppraiserProfile(c.objectData.appraiserId || c.assignedTo || c.objectData.appraiser);
      if (!c.objectData.appraiserProfile) {
        const snap = extractAppraiserSnapshot(currentProf);
        if (snap) {
          c.objectData.appraiserProfile = snap;
          cases = updateCase(cases, c);
        }
      }
      const prof = resolveCaseAppraiserProfile(c, currentProf);
      const archived = await exportWithHistory(c, prof, res, isDraft, true);
      const { attachments } = archived;
      const attachCount = (attachments?.photos?.length || 0)
        + (attachments?.maps?.length || 0)
        + (attachments?.analogScreenshots?.length || 0)
        + (attachments?.documents?.length || 0);
      logActivityEvent({
        employeeId: currentProfile.employeeId,
        caseId: c.id,
        caseNumber: c.number,
        actionType: 'export_zip_bundle',
        label: 'Выгружен пакет дела (.zip)',
        details: `Word + Excel + вложений: ${attachCount}`,
      });
      toast(archived.warning || 'Пакет дела (.zip) сформирован и загружен');
    } catch (err) {
      console.error(err);
      toast('Ошибка при сборке пакета дела: ' + err.message);
    }
  };
  document.getElementById('btn-export-zip-sidebar')?.addEventListener('click', handleExportZipBundle);

  document.getElementById('btn-keep-case-snapshot')?.addEventListener('click', () => {
    const c = getActiveCase();
    if (!c) return;
    c.objectData.appraiserSnapshotAck = true;
    cases = updateCase(cases, c);
    render({ animate: false });
    toast('Сохранены архивные реквизиты дела');
  });

  document.getElementById('btn-update-case-snapshot')?.addEventListener('click', () => {
    const c = getActiveCase();
    if (!c) return;
    const currentProf = getResolvedAppraiserProfile(c.objectData.appraiserId || c.assignedTo || c.objectData.appraiser);
    const snap = extractAppraiserSnapshot(currentProf);
    if (snap) {
      c.objectData.appraiserProfile = snap;
    }
    delete c.objectData.appraiserSnapshotAck;
    cases = updateCase(cases, c);
    render({ animate: false });
    toast('Реквизиты оценщика в деле обновлены на актуальные');
  });

  // Редактор текстов отчёта (Блок 6)
  document.querySelectorAll('[data-report-subview]').forEach(btn => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.reportSubview === 'editor' ? 'editor' : 'overview';
      if (reportSubView !== next) {
        reportSubView = next;
        render({ animate: false });
      }
    });
  });

  document.querySelectorAll('[data-rte-group]').forEach(btn => {
    btn.addEventListener('click', () => {
      rteActiveGroup = btn.dataset.rteGroup || 'all';
      render({ animate: false });
    });
  });

  document.getElementById('rte-only-edited')?.addEventListener('change', e => {
    rteOnlyEdited = Boolean(e.target.checked);
    render({ animate: false });
  });

  document.getElementById('btn-rte-show-all')?.addEventListener('click', () => {
    rteActiveGroup = 'all';
    rteOnlyEdited = false;
    render({ animate: false });
  });

  const saveRteField = (key, rawVal, { rerender = false, scope = 'case' } = {}) => {
    const c = getActiveCase();
    if (!c || !key) return;
    const trimmed = String(rawVal || '').trim();
    let isCustom = false;

    if (scope === 'periodic') {
      const defVal = String(getPeriodicRefs()[key] || '').trim();
      const nextVal = trimmed || defVal;
      if (nextVal !== caseReferences(c, getPeriodicRefs())[key]) {
        c.periodicRefs = { ...caseReferences(c, getPeriodicRefs()), [key]: nextVal };
        cases = updateCase(cases, c);
      }
      isCustom = Boolean(nextVal && nextVal !== defVal);
    } else {
      const drafts = buildReportTextDrafts(c.objectData, c.analogs, { periodicRefs: caseReferences(c, getPeriodicRefs()) });
      const autoVal = String(drafts[key] || '').trim();
      if (!c.objectData.reportTextOverrides || typeof c.objectData.reportTextOverrides !== 'object') {
        c.objectData.reportTextOverrides = {};
      }
      isCustom = Boolean(trimmed && trimmed !== autoVal);
      if (isCustom) {
        c.objectData.reportTextOverrides[key] = rawVal;
      } else {
        delete c.objectData.reportTextOverrides[key];
      }
      cases = updateCase(cases, c);
    }

    // Мгновенно обновляем счётчик и плашку без потери фокуса ввода
    const card = document.querySelector(`[data-rte-card="${key}"]`);
    if (card) card.classList.toggle('is-edited', isCustom);
    const pill = document.querySelector(`[data-rte-pill="${key}"]`);
    if (pill) {
      pill.textContent = isCustom ? 'Изменено вручную' : (scope === 'periodic' ? 'Из настроек' : 'Автотекст');
      pill.classList.toggle('edited', isCustom);
      pill.classList.toggle('auto', !isCustom);
    }
    const resetBtn = document.querySelector(`[data-rte-reset="${key}"]`);
    if (resetBtn) resetBtn.style.display = isCustom ? '' : 'none';
    const countEl = document.querySelector(`[data-rte-count="${key}"]`);
    if (countEl) {
      const words = trimmed ? trimmed.split(/\s+/).length : 0;
      countEl.textContent = `${rawVal.length} симв. · ${words} слов`;
    }
    const badgeEl = document.getElementById('rte-autosave-badge');
    if (badgeEl) {
      badgeEl.classList.remove('saving');
      badgeEl.innerHTML = saveErrorMsg ? 'Не удалось сохранить' : `${icon('check-circle-2')} Сохранено автоматически`;
      if (typeof createIcons === 'function') createIcons({ icons, root: badgeEl });
    }
    if (rerender) render({ animate: false });
  };

  document.querySelectorAll('.rte-textarea[data-rte-key]').forEach(ta => {
    let timer = null;
    const scope = ta.dataset.rteScope || 'case';
    const owner = getActiveCase();
    let savedText = ta.value;
    ta.addEventListener('input', () => {
      const key = ta.dataset.rteKey;
      const val = ta.value;
      const countEl = document.querySelector(`[data-rte-count="${key}"]`);
      if (countEl) {
        const words = val.trim() ? val.trim().split(/\s+/).length : 0;
        countEl.textContent = `${val.length} симв. · ${words} слов`;
      }
      const badgeEl = document.getElementById('rte-autosave-badge');
      if (badgeEl) {
        badgeEl.classList.add('saving');
        badgeEl.textContent = 'Сохранение…';
      }
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (owner === getActiveCase() && ta.isConnected) saveRteField(key, val, { scope });
      }, 350);
    });
    ta.addEventListener('blur', () => {
      clearTimeout(timer);
      if (owner !== getActiveCase() || ta.value === savedText) return;
      saveRteField(ta.dataset.rteKey, ta.value, { scope });
      if (saveErrorMsg) return;
      savedText = ta.value;
      logActivityEvent({
        employeeId:currentProfile.employeeId, caseId:owner.id, caseNumber:owner.number,
        actionType:'edit_report_text', label:scope === 'periodic' ? 'Обновлён справочник дела' : 'Изменён текст отчёта',
        details:ta.closest('.rte-card')?.querySelector('h5')?.textContent || ta.dataset.rteKey,
      });
    });
  });

  document.querySelectorAll('[data-rte-insert-key]').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.rteInsertKey;
      const snippet = btn.dataset.rteInsertVal || '';
      const ta = document.querySelector(`.rte-textarea[data-rte-key="${key}"]`);
      if (!ta || !snippet) return;
      const start = ta.selectionStart ?? ta.value.length;
      const end = ta.selectionEnd ?? ta.value.length;
      const before = ta.value.slice(0, start);
      const after = ta.value.slice(end);
      const sepBefore = before && !/\s$/.test(before) ? ' ' : '';
      const sepAfter = after && !/^\s/.test(after) ? ' ' : '';
      ta.value = `${before}${sepBefore}${snippet}${sepAfter}${after}`;
      const nextPos = before.length + sepBefore.length + snippet.length;
      ta.focus();
      ta.setSelectionRange(nextPos, nextPos);
      saveRteField(key, ta.value, { scope: ta.dataset.rteScope || 'case' });
    });
  });

  document.querySelectorAll('[data-rte-reset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.rteReset;
      const scope = btn.dataset.rteScope || 'case';
      const c = getActiveCase();
      if (!c || !key) return;
      if (scope === 'periodic') {
        c.periodicRefs = { ...caseReferences(c, getPeriodicRefs()), [key]: getPeriodicRefs()[key] };
        cases = updateCase(cases,c);
        render({ animate: false });
        toast('Поле обновлено из настроек');
        return;
      }
      if (c.objectData.reportTextOverrides) {
        delete c.objectData.reportTextOverrides[key];
      }
      cases = updateCase(cases, c);
      render({ animate: false });
      toast('Восстановлен исходный автотекст');
    });
  });

  document.getElementById('btn-rte-reset-all')?.addEventListener('click', () => {
    const c = getActiveCase();
    if (!c) return;
    if (!confirm('Сбросить все ручные правки текстов этого дела и вернуться к автотексту?')) return;
    c.objectData.reportTextOverrides = {};
    cases = updateCase(cases, c);
    rteOnlyEdited = false;
    render({ animate: false });
    toast('Все тексты возвращены к автотексту');
  });

  // Reset demo cases
  document.getElementById('btn-reset-demo')?.addEventListener('click', async () => {
    if (confirm('Удалить все дела, версии отчётов и вложения и восстановить демонстрационные примеры?')) {
      cases = resetAllCases();
      try {
        await Promise.all([deleteVersions(), clearAllAttachments()]);
      } catch (e) {
        console.warn('Не удалось очистить вложения при сбросе:', e);
      }
      activeCaseId = cases[0] ? cases[0].id : null;
      render();
      toast('Реестр дел восстановлен');
    }
  });

  // Case trade slider + direct numeric input in tab analogs
  const tradeSlider = document.getElementById('case-trade-slider');
  const tradeInput = document.getElementById('case-trade-input');
  function commitTrade(event) {
    const c = getActiveCase();
    const val = event.target.valueAsNumber;
    if (!c) return;
    const before = c.objectData.tradeAdjustment;
    if (!Number.isFinite(val)) {
      event.target.value = before;
      return;
    }
    if (Number(before) === val) return;
    saveAdjustment(c, 'Торг', [`${before}% → ${val}%`]);
    c.objectData.tradeAdjustment = val;
    cases = updateCase(cases, c);
    logActivityEvent({
      employeeId: currentProfile.employeeId, caseId: c.id, caseNumber: c.number,
      actionType: 'edit_trade', label: 'Изменена поправка на торг',
      details: `${before}% → ${val}%`,
    });
    render({ animate: false });
  }
  tradeSlider?.addEventListener('input', () => {
    if (tradeInput) tradeInput.value = tradeSlider.value;
  });
  tradeSlider?.addEventListener('change', commitTrade);
  tradeInput?.addEventListener('change', commitTrade);

  // City filter in analogs tab
  document.querySelectorAll('[data-city-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      analogCityFilter = btn.dataset.cityFilter;
      render();
    });
  });

  // Status filter in analogs tab
  document.querySelectorAll('[data-analog-status]').forEach(btn => {
    btn.addEventListener('click', () => {
      analogStatusFilter = btn.dataset.analogStatus;
      render();
    });
  });

  // Toggle calculation audit drawer
  document.querySelectorAll('[data-action="toggle-audit"]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const id = btn.dataset.id;
      const opening = !expandedAuditIds.has(id);
      if (opening) {
        expandedAuditIds.add(id);
        const c = getActiveCase();
        if (c) {
          logActivityEvent({
            employeeId: currentProfile.employeeId,
            caseId: c.id,
            caseNumber: c.number,
            actionType: 'audit_formula',
            label: 'Сверка формул Лейфера',
            details: 'Раскрыт пошаговый формульный аудит аналога',
          });
        }
      } else {
        expandedAuditIds.delete(id);
      }
      render();
    });
  });

  // Interactive self-control checklist in tab 4 (in-place DOM update, no page jump)
  document.querySelectorAll('[data-checklist-key]').forEach(cb => {
    cb.addEventListener('change', e => {
      const key = e.target.dataset.checklistKey;
      const c = getActiveCase();
      if (!c) return;
      if (!c.checklist) {
        c.checklist = { egrn: false, inspection: false, market: false, leifer: false, shares: false };
      }
      c.checklist[key] = e.target.checked;
      cases = updateCase(cases, c);
      logActivityEvent({
        employeeId: currentProfile.employeeId,
        caseId: c.id,
        caseNumber: c.number,
        actionType: 'checklist_update',
        label: 'Обновлён самоконтроль оценщика',
        details: `Пройдено ${Object.values(c.checklist).filter(Boolean).length} из 5 пунктов`,
      });

      const itemEl = e.target.closest('.checklist-item');
      if (itemEl) {
        itemEl.classList.toggle('checked', e.target.checked);
      }

      const count = Object.values(c.checklist).filter(Boolean).length;
      const allOk = count === 5;
      const badgeEl = document.getElementById('checklist-status-badge');
      const textEl = document.getElementById('checklist-status-text');
      if (badgeEl) {
        badgeEl.classList.toggle('verified', allOk);
        badgeEl.classList.toggle('pending', !allOk);
      }
      if (textEl) {
        textEl.textContent = allOk
          ? 'Отчёт полностью проверен (5 из 5)'
          : `Самоконтроль: пройдено ${count} из 5`;
      }
      if (allOk) {
        toast('Все 5 пунктов самоконтроля подтверждены! Отчёт готов.');
      }
    });
  });

  // Toggle analog checkbox (in-place recalculation, no page jump or animation replay)
  document.querySelectorAll('[data-analog-row]').forEach(row => {
    row.addEventListener('click', event => {
      if (!event.target.closest('button,a,input,label,select,[data-action]') && !window.getSelection()?.toString()) {
        selectAnalogRow(row.dataset.analogRow);
      }
    });
    row.addEventListener('keydown', event => {
      if (event.target === row && (event.key === 'Enter' || (mapMode === 'split' && event.key === ' '))) {
        event.preventDefault();
        selectAnalogRow(row.dataset.analogRow);
      }
    });
  });
  document.querySelectorAll('[data-analog-toggle]').forEach(cb => {
    cb.addEventListener('change', () => setAnalogSelection(cb.dataset.analogToggle, cb.checked, cb));
  });
  document.querySelectorAll('[data-map-open-analog]').forEach(btn => {
    btn.addEventListener('click', () => mapFrame?.instance?.openAnalog(btn.dataset.mapOpenAnalog));
  });

  // Edit analog button (or clickable adjustment chip)
  document.querySelectorAll('[data-action="edit-analog"]').forEach(btn => {
    btn.addEventListener('click', () => openEditAnalogModal(btn.dataset.id, { focusAdj: btn.dataset.focusAdj || '' }));
  });

  // Delete analog button
  document.querySelectorAll('[data-action="delete-analog"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      const c = getActiveCase();
      if (c) {
        c.analogs = c.analogs.filter(a => a.id !== id);
        cases = updateCase(cases, c);
        render();
        toast('Аналог удалён из таблицы');
      }
    });
  });

  // Add & import analog modal buttons + EGRN import + Auto-select best analogs
  document.getElementById('btn-import-egrn-modal')?.addEventListener('click', () => openImportEgrnModal());
  document.getElementById('btn-add-analog-modal')?.addEventListener('click', () => openAddAnalogModal());
  document.getElementById('btn-import-analogs-modal')?.addEventListener('click', () => openImportAnalogsModal());
  document.getElementById('btn-auto-select-analogs')?.addEventListener('click', () => openAutoSelectAnalogsModal());

  // Attachments: upload triggers and inputs
  document.getElementById('btn-camera-photos')?.addEventListener('click', () => {
    document.getElementById('input-camera-photos')?.click();
  });
  document.getElementById('input-camera-photos')?.addEventListener('change', e => {
    handleAttachmentUpload(e.target, 'photo');
  });
  document.getElementById('btn-upload-photos')?.addEventListener('click', () => {
    document.getElementById('input-upload-photos')?.click();
  });
  document.getElementById('btn-upload-maps')?.addEventListener('click', () => {
    document.getElementById('input-upload-maps')?.click();
  });
  document.getElementById('btn-upload-analog-shots')?.addEventListener('click', () => {
    document.getElementById('input-upload-analog-shots')?.click();
  });
  document.getElementById('btn-upload-docs')?.addEventListener('click', () => {
    document.getElementById('input-upload-docs')?.click();
  });
  document.getElementById('input-upload-photos')?.addEventListener('change', e => {
    handleAttachmentUpload(e.target, 'photo');
  });
  document.getElementById('input-upload-maps')?.addEventListener('change', e => {
    handleAttachmentUpload(e.target, 'map');
  });
  document.getElementById('input-upload-analog-shots')?.addEventListener('change', e => {
    handleAttachmentUpload(e.target, 'analog_screenshot');
  });
  document.getElementById('input-upload-docs')?.addEventListener('change', e => {
    handleAttachmentUpload(e.target, 'document');
  });

  // Appraiser profile modal buttons
  document.getElementById('btn-edit-appraiser-profile')?.addEventListener('click', () => {
    const c = getActiveCase();
    const sel = document.getElementById('case-appraiser-select');
    const empId = sel?.value || c?.objectData?.appraiserId || c?.assignedTo || 'emp_anna';
    openAppraiserProfileModal(empId);
  });
  document.getElementById('btn-open-appraiser-profiles')?.addEventListener('click', () => {
    openAppraiserProfileModal(selectedStaff.size === 1 ? [...selectedStaff][0] : currentProfile.employeeId);
  });
  document.getElementById('btn-open-appraiser-profiles-tab')?.addEventListener('click', () => {
    const c = getActiveCase();
    openAppraiserProfileModal(c?.objectData?.appraiserId || c?.assignedTo || 'emp_anna');
  });
  document.getElementById('btn-open-periodic-refs-tab')?.addEventListener('click', () => {
    reportSubView = 'editor';
    rteActiveGroup = 'refs';
    rteOnlyEdited = false;
    render({ animate: false });
  });

  // Автопроверка проекта: быстрый переход к проблемному разделу
  document.querySelectorAll('[data-diag-target]').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.diagTarget;
      const c = getActiveCase();
      if (target === 'appraiser') {
        openAppraiserProfileModal(c?.objectData?.appraiserId || c?.assignedTo || 'emp_anna');
        return;
      }
      if (['object', 'analogs', 'calculation', 'report'].includes(target)) {
        transitionRender(() => {
          activeTab = target;
        });
      }
    });
  });

  // Immediate sync when appraiser select changes
  document.getElementById('case-appraiser-select')?.addEventListener('change', e => {
    const c = getActiveCase();
    if (!c) return;
    const emp = getResolvedTeamMembers().find(m => m.id === e.target.value);
    if (emp && emp.id !== c.objectData.appraiserId) {
      const before = structuredClone(c.objectData);
      delete c.objectData.appraiserProfile;
      delete c.objectData.appraiserSnapshotAck;
      c.objectData.appraiserId = emp.id;
      c.objectData.appraiser = emp.name;
      c.assignedTo = emp.id;
      recordManualChanges(before, c.objectData, getActiveMember().name);
      cases = updateCase(cases, c);
      render();
      toast(`Оценщик по делу: ${emp.name}`);
    }
  });

  // Save object form
  document.getElementById('btn-save-obj')?.addEventListener('click', () => {
    const form = document.getElementById('form-case-object');
    if (!form || !form.reportValidity()) return;
    const fd = new FormData(form);
    const c = getActiveCase();
    if (c) {
      const before = structuredClone(c.objectData);
      c.objectData.reportNumber = fd.get('reportNumber');
      c.objectData.valuationDate = fd.get('valuationDate');
      c.objectData.reportDate = fd.get('reportDate') || c.objectData.valuationDate;
      c.objectData.client = fd.get('client');
      c.objectData.clientPassport = String(fd.get('clientPassport') || '').trim();
      c.objectData.clientAddress = String(fd.get('clientAddress') || '').trim();
      c.objectData.purpose = fd.get('purpose');
      const selectedAppraiserId = String(fd.get('appraiserId') || c.objectData.appraiserId || c.assignedTo || 'emp_anna');
      const selectedAppraiser = getResolvedTeamMembers().find(m => m.id === selectedAppraiserId) || TEAM_MEMBERS[0];
      c.objectData.appraiserId = selectedAppraiser.id;
      c.objectData.appraiser = selectedAppraiser.name;
      c.assignedTo = selectedAppraiser.id;

      c.objectData.address = fd.get('address');
      c.objectData.cadastralNumber = fd.get('cadastralNumber');
      c.objectData.egrnDate = String(fd.get('egrnDate') || '').trim();
      c.objectData.wallMaterial = fd.get('wallMaterial');
      c.objectData.basisDoc = String(fd.get('basisDoc') || '').trim();
      c.objectData.encumbrances = String(fd.get('encumbrances') || 'Не зарегистрировано').trim();
      c.objectData.rooms = parseInt(fd.get('rooms'), 10) || 1;
      c.objectData.area = parseFloat(fd.get('area'));
      c.objectData.floor = parseInt(fd.get('floor'), 10);
      c.objectData.totalFloors = parseInt(fd.get('totalFloors'), 10);

      c.objectData.finish = fd.get('finish');
      c.objectData.condition = fd.get('condition');
      c.objectData.bathroom = fd.get('bathroom') || 'Раздельный';
      c.objectData.balcony = fd.get('balcony') || 'да';
      c.objectData.furniture = fd.get('furniture') || 'да';
      c.objectData.inspectionAccess = fd.get('inspectionAccess') || 'provided';

      c.objectData.domclickUrl = String(fd.get('domclickUrl') || '').trim();
      c.objectData.buildYear = String(fd.get('buildYear') || '').trim();
      c.objectData.series = String(fd.get('series') || '').trim();
      c.objectData.playground = fd.get('playground') || 'да';
      c.objectData.sportsGround = fd.get('sportsGround') || 'нет';
      c.objectData.entranceSecurity = String(fd.get('entranceSecurity') || '').trim();
      c.objectData.parking = String(fd.get('parking') || '').trim();
      c.objectData.stopDistance = String(fd.get('stopDistance') || '').trim();
      c.objectData.housingClass = String(fd.get('housingClass') || 'массовое жилье советской постройки').trim();
      c.objectData.gasSupply = String(fd.get('gasSupply') || 'автономное').trim();
      c.objectData.envDesc = String(fd.get('envDesc') || '').trim();

      c.objectData.infra = {};
      Object.keys(DEFAULT_INFRA).forEach(k => {
        c.objectData.infra[k] = Boolean(form.querySelector(`[name="infra_${k}"]`)?.checked);
      });

      if (before.appraiserId !== c.objectData.appraiserId) {
        delete c.objectData.appraiserProfile;
        delete c.objectData.appraiserSnapshotAck;
      }
      recordManualChanges(before, c.objectData, getActiveMember().name);
      c.number = c.objectData.reportNumber;
      cases = updateCase(cases, c);
      logActivityEvent({
        employeeId: currentProfile.employeeId,
        caseId: c.id,
        caseNumber: c.number,
        actionType: 'save_object',
        label: 'Сохранены параметры объекта',
        details: `${c.objectData.address}, ${c.objectData.area} м²`,
      });
      render();
      toast('Параметры объекта успешно сохранены');
    }
  });

  // Add share button (строго <= 100%: остаток или деление 1 поровну на всех)
  document.getElementById('btn-add-share')?.addEventListener('click', () => {
    const c = getActiveCase();
    const before = c && structuredClone(c.objectData);
    if (c) {
      if (!c.objectData.shares) c.objectData.shares = [];
      const shares = c.objectData.shares;
      const rem = getRemainingShareFraction(shares);

      if (rem.num > 0) {
        shares.push({
          id: 's_' + Date.now(),
          holder: 'Новый собственник',
          num: rem.num,
          den: rem.den,
        });
      } else {
        shares.push({
          id: 's_' + Date.now(),
          holder: 'Новый собственник',
          num: 1,
          den: 1,
        });
        const totalOwners = shares.length;
        shares.forEach(s => {
          s.num = 1;
          s.den = totalOwners;
        });
      }
      recordManualChanges(before, c.objectData, getActiveMember().name);
      cases = updateCase(cases, c);
      render();
      toast('Собственник добавлен, доли распределены на 100%');
    }
  });

  // Equal shares button (разделить 100% поровну)
  document.getElementById('btn-equal-shares')?.addEventListener('click', () => {
    const c = getActiveCase();
    const before = c && structuredClone(c.objectData);
    if (c && c.objectData.shares && c.objectData.shares.length > 0) {
      const n = c.objectData.shares.length;
      c.objectData.shares.forEach(s => {
        s.num = 1;
        s.den = n;
      });
      recordManualChanges(before, c.objectData, getActiveMember().name);
      cases = updateCase(cases, c);
      render();
      toast(`Единица разделена поровну (по 1/${n})`);
    }
  });

  // Delete share button
  document.querySelectorAll('[data-action="delete-share"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.index);
      const c = getActiveCase();
      const before = c && structuredClone(c.objectData);
      if (c && c.objectData.shares && c.objectData.shares.length > 1) {
        c.objectData.shares.splice(idx, 1);
        const shares = c.objectData.shares;
        if (shares.length === 1) {
          shares[0].num = 1;
          shares[0].den = 1;
        } else {
          const first = shares[0];
          const allEqual = shares.every(s => s.num === first.num && s.den === first.den);
          if (allEqual) {
            shares.forEach(s => {
              s.num = 1;
              s.den = shares.length;
            });
          }
        }
        recordManualChanges(before, c.objectData, getActiveMember().name);
        cases = updateCase(cases, c);
        render();
        toast('Собственник удалён');
      }
    });
  });

  // Live edit shares with strict <= 100% cap
  const applyShareChange = (idx, nextNum, nextDen) => {
    const c = getActiveCase();
    const before = c && structuredClone(c.objectData);
    if (!c || !c.objectData.shares[idx]) return;
    const shares = c.objectData.shares;
    const safeDen = Math.max(1, Math.round(nextDen) || 1);
    const safeNum = Math.max(0, Math.round(nextNum) || 0);
    const rem = getRemainingShareFraction(shares, idx);

    if (safeNum * rem.den > rem.num * safeDen) {
      shares[idx].num = rem.num;
      shares[idx].den = rem.den;
      toast('Сумма долей не может превышать 100%. Установлен доступный остаток.');
    } else {
      shares[idx].num = safeNum;
      shares[idx].den = safeDen;
    }
    recordManualChanges(before, c.objectData, getActiveMember().name);
    cases = updateCase(cases, c);
    render();
  };

  document.querySelectorAll('[data-share-holder]').forEach(inp => {
    inp.addEventListener('change', e => {
      const idx = parseInt(e.target.dataset.shareHolder);
      const c = getActiveCase();
      const before = c && structuredClone(c.objectData);
      if (c && c.objectData.shares[idx]) {
        c.objectData.shares[idx].holder = e.target.value;
        recordManualChanges(before, c.objectData, getActiveMember().name);
        cases = updateCase(cases, c);
      }
    });
  });
  document.querySelectorAll('[data-share-num]').forEach(inp => {
    inp.addEventListener('change', e => {
      const idx = parseInt(e.target.dataset.shareNum);
      const c = getActiveCase();
      if (c && c.objectData.shares[idx]) {
        applyShareChange(idx, parseInt(e.target.value), c.objectData.shares[idx].den);
      }
    });
  });
  document.querySelectorAll('[data-share-den]').forEach(inp => {
    inp.addEventListener('change', e => {
      const idx = parseInt(e.target.dataset.shareDen);
      const c = getActiveCase();
      if (c && c.objectData.shares[idx]) {
        applyShareChange(idx, c.objectData.shares[idx].num, parseInt(e.target.value));
      }
    });
  });

  setupScrollReveal();
}

/**
 * Плавная анимация появления блоков и графиков при прокрутке вниз
 */
function setupScrollReveal() {
  if (scrollObserver) {
    scrollObserver.disconnect();
    scrollObserver = null;
  }

  const els = document.querySelectorAll('.reveal-on-scroll');
  if (!els.length) return;

  if (reducedMotion() || typeof IntersectionObserver === 'undefined') {
    els.forEach(el => el.classList.add('is-visible'));
    return;
  }

  scrollObserver = new IntersectionObserver((entries, obs) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        obs.unobserve(entry.target);
      }
    });
  }, {
    threshold: 0.08,
    rootMargin: '0px 0px -30px 0px',
  });

  const scheduleVisible = el => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => el.classList.add('is-visible'));
    } else {
      el.classList.add('is-visible');
    }
  };

  els.forEach(el => {
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.94) {
      scheduleVisible(el);
    } else {
      scrollObserver.observe(el);
    }
  });
}

/**
 * Модальное окно создания нового дела
 */
function openCreateCaseModal() {
  const dialog = document.getElementById('modal-dialog');
  const nextNumber = `24/${String(Date.now()).slice(-4)}-1`;

  dialog.innerHTML = `
    <div class="modal-header">
      <h3>Новая оценка квартиры</h3>
      <button type="button" class="btn btn-secondary btn-sm" id="modal-close" aria-label="Закрыть">${CLOSE_ICON_SVG}</button>
    </div>
    <form id="form-new-case" class="modal-form">
      <details class="deal-import">
        <summary>${icon('clipboard-list')}<span>Вставить из Битрикс24</span>${icon('chevron-down')}</summary>
        <div>
          <textarea rows="3" aria-label="Текст сделки Битрикс24" placeholder="Вставьте поля из карточки сделки, каждое с новой строки"></textarea>
          <output aria-live="polite"></output>
          <button type="button" class="btn btn-primary btn-sm" hidden>Перенести выбранное</button>
        </div>
      </details>
      <div class="form-row">
        <div class="form-group">
          <label>Номер отчёта / дела</label>
          <input type="text" name="number" value="${nextNumber}" required>
        </div>
        <div class="form-group">
          <label>Дата оценки</label>
          <input type="date" name="valuationDate" value="${new Date().toISOString().slice(0, 10)}" required>
        </div>
      </div>

      <div class="form-group">
        <label>Адрес объекта оценки</label>
        <input type="text" name="address" value="г. ${escAttr(userSettings.defaultCity || 'Тольятти')}, " placeholder="г. Тольятти, ул. ..." required>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Кадастровый номер</label>
          <input type="text" name="cadastralNumber" placeholder="63:09:..." required>
        </div>
        <div class="form-group">
          <label>Общая площадь (м²)</label>
          <input type="number" step="0.01" name="area" placeholder="54.0" required>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Количество комнат</label>
          <select name="rooms">
            <option value="1">1-комнатная</option>
            <option value="2" selected>2-комнатная</option>
            <option value="3">3-комнатная</option>
            <option value="4">4-комнатная</option>
            <option value="5">5-комнатная</option>
          </select>
        </div>
        <div class="form-group">
          <label>Этаж / Этажность</label>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; min-width: 0;">
            <input type="number" name="floor" placeholder="Этаж" required>
            <input type="number" name="totalFloors" placeholder="Всего" required>
          </div>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Материал стен</label>
          <select name="wallMaterial">
            <option value="панель" ${(userSettings.defaultWallMaterial || 'панель') === 'панель' ? 'selected' : ''}>Панель</option>
            <option value="кирпич" ${userSettings.defaultWallMaterial === 'кирпич' ? 'selected' : ''}>Кирпич</option>
            <option value="монолит" ${userSettings.defaultWallMaterial === 'монолит' ? 'selected' : ''}>Монолит</option>
          </select>
        </div>
        <div class="form-group">
          <label>Тип отделки</label>
          <select name="finish">
            <option value="улучшенная">Улучшенная</option>
            <option value="простая">Простая</option>
            <option value="дизайнерская">Дизайнерская</option>
            <option value="черновая">Черновая</option>
          </select>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label for="new-client">Заказчик оценки (ФИО)</label>
          <input type="text" id="new-client" name="client" placeholder="Иванов Иван Иванович" required>
        </div>
        <div class="form-group">
          <label for="new-owner">Ответственный</label>
          <select id="new-owner" name="assignedTo">
            ${getResolvedTeamMembers().map(m => `<option value="${escAttr(m.id)}" ${m.id === currentProfile.employeeId ? 'selected' : ''}>${escAttr(m.shortName)}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="sample-choice">
        <input type="checkbox" id="check-include-sample-analogs" style="width: 16px; height: 16px; flex-shrink: 0;">
        <label for="check-include-sample-analogs" style="cursor: pointer;">
          Учебное дело с аналогами · вне рабочей статистики
        </label>
      </div>

      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" id="modal-cancel">Отмена</button>
        <button type="submit" class="btn btn-primary">Создать дело и открыть</button>
      </div>
    </form>
  `;
  showEnhancedModal(dialog);

  dialog.querySelector('#modal-close').onclick = () => dialog.close();
  dialog.querySelector('#modal-cancel').onclick = () => dialog.close();
  bindDealImport(dialog.querySelector('#form-new-case'), getResolvedTeamMembers());
  dialog.querySelector('#form-new-case').onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const includeAnalogs = dialog.querySelector('#check-include-sample-analogs').checked;

    const newCase = createNewCase({
      appraiser: getResolvedAppraiserProfile(fd.get('assignedTo')).name,
      number: fd.get('number'),
      valuationDate: fd.get('valuationDate'),
      address: fd.get('address'),
      cadastralNumber: fd.get('cadastralNumber'),
      area: parseFloat(fd.get('area')),
      rooms: parseInt(fd.get('rooms'), 10),
      floor: parseInt(fd.get('floor')),
      totalFloors: parseInt(fd.get('totalFloors')),
      wallMaterial: fd.get('wallMaterial'),
      finish: fd.get('finish'),
      client: fd.get('client'),
      assignedTo: fd.get('assignedTo'),
      status: includeAnalogs ? 'В работе' : 'Черновик',
      analogs: includeAnalogs ? defaultAnalogs() : [],
    });
    if (!includeAnalogs) newCase.objectData.envDesc = '';
    newCase.objectData.tradeAdjustment = Number(userSettings.defaultTradeAdjustment ?? -6.0);
    newCase.objectData.housingClass = userSettings.defaultHousingClass || 'массовое жилье советской постройки';
    newCase.objectData.inspectionAccess = userSettings.defaultInspectionAccess || 'provided';

    if (includeAnalogs) newCase.id = 'example_' + newCase.id;
    for (const field of e.target.querySelectorAll('[data-import-value]')) {
      if (field.dataset.importValue !== field.value) continue;
      const key = ({number:'reportNumber', assignedTo:'appraiser'})[field.name] || field.name;
      newCase.objectData.fieldSources ??= {};
      newCase.objectData.fieldSources[key] = {label:field.dataset.importLabel,source:'Битрикс24',
        at:newCase.createdAt,author:getActiveMember().name};
    }
    examples = includeAnalogs;
    cases.unshift(newCase);
    saveCases(cases);
    logActivityEvent({
      employeeId: currentProfile.employeeId,
      caseId: newCase.id,
      caseNumber: newCase.number,
      actionType: 'create_case',
      label: 'Создано новое дело',
      details: `${newCase.objectData.address}, ${newCase.objectData.area} м²`,
    });
    activeCaseId = newCase.id;
    setActiveCaseId(activeCaseId);
    currentView = 'case';
    activeTab = 'object';
    dialog.close();
    render();
    toast(`Дело № ${newCase.number} успешно создано`);
  };
}

/**
 * Модальное окно добавления аналога
 */
function openAddAnalogModal() {
  const dialog = document.getElementById('modal-dialog');
  const c = getActiveCase();
  if (!c) return;

  dialog.classList.add('modal-add-analog');
  dialog.addEventListener('close', () => dialog.classList.remove('modal-add-analog'), { once: true });

  dialog.innerHTML = `
    <div class="modal-header">
      <h3>Добавить аналог</h3>
      <button type="button" class="btn btn-secondary btn-sm" id="modal-close" aria-label="Закрыть">${CLOSE_ICON_SVG}</button>
    </div>
    <form id="form-add-analog" class="modal-form">
      <div class="form-group highlighted">
        <label>Ссылка на объявление</label>
        <div class="add-analog-url-row">
          <input type="url" name="url" id="add-analog-url" placeholder="https://avito.ru/... или cian.ru/..." required style="flex: 1;">
          <button type="button" class="btn btn-secondary" id="btn-parse-listing-url" style="white-space: nowrap;">Извлечь</button>
        </div>
        <div class="add-analog-quick-import">
          <button type="button" class="btn btn-secondary" id="btn-paste-listing-clipboard" title="Вставить скопированный текст объявления или скриншот из буфера обмена">
            ${icon('clipboard')} Из буфера
          </button>
          <button type="button" class="btn btn-secondary" id="btn-upload-listing-file" title="Распознать один или несколько скриншотов объявления (.png/.jpg), сохранённые страницы (.html), PDF или DOCX">
            ${icon('image')} Скриншоты / Файлы
          </button>
          <input type="file" id="input-listing-file" accept=".png,.jpg,.jpeg,.webp,.html,.htm,.pdf,.docx,.txt,image/*" multiple hidden>
        </div>
        <div id="add-analog-ocr-progress" class="add-analog-ocr-progress" style="display: none;"></div>
        <details id="add-analog-text-details" class="add-analog-text-details">
          <summary>Вставить текст объявления вручную</summary>
          <div style="margin-top: 8px; display: flex; flex-direction: column; gap: 8px;">
            <textarea id="add-analog-raw-text" rows="3" placeholder="Выделите на Авито/Циан/Домклик заголовок, цену, адрес и параметры (Ctrl+C) и вставьте сюда..."></textarea>
            <button type="button" class="btn btn-secondary" id="btn-parse-listing-text" style="align-self: flex-start;">Распознать</button>
          </div>
        </details>
      </div>
      <div class="form-group">
        <label>Адрес</label>
        <input type="text" name="address" placeholder="г. Тольятти, ул. ..." required>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Цена, ₽</label>
          <input type="number" name="price" placeholder="3600000" required>
        </div>
        <div class="form-group">
          <label>Площадь, м²</label>
          <input type="number" step="0.01" name="area" placeholder="68.0" required>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Этаж / Всего</label>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; min-width: 0;">
            <input type="number" name="floor" placeholder="Этаж" value="3" required>
            <input type="number" name="totalFloors" placeholder="Всего" value="5" required>
          </div>
        </div>
        <div class="form-group">
          <label>Отделка</label>
          <select name="finish">
            <option value="улучшенная">Улучшенная</option>
            <option value="простая">Простая</option>
            <option value="дизайнерская">Дизайнерская</option>
            <option value="черновая">Черновая</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Стены</label>
          <select name="wallMaterial">
            <option value="панель" ${(c.objectData?.wallMaterial || 'панель') === 'панель' ? 'selected' : ''}>Панель</option>
            <option value="кирпич" ${c.objectData?.wallMaterial === 'кирпич' ? 'selected' : ''}>Кирпич</option>
            <option value="монолит" ${c.objectData?.wallMaterial === 'монолит' ? 'selected' : ''}>Монолит</option>
          </select>
        </div>
        <div class="form-group">
          <label>Дата</label>
          <input type="text" name="published" value="текущий месяц" placeholder="декабрь 2026г.">
        </div>
      </div>
      <div id="add-analog-comp-box" class="add-analog-comp-box" style="display: none;"></div>
      <label class="add-analog-check">
        <input type="checkbox" name="includeInLeifer" checked>
        <span>Включить в расчёт</span>
      </label>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" id="modal-cancel">Отмена</button>
        <button type="submit" class="btn btn-primary">Добавить</button>
      </div>
    </form>
  `;
  showEnhancedModal(dialog);

  dialog.querySelector('#modal-close').onclick = () => dialog.close();
  dialog.querySelector('#modal-cancel').onclick = () => dialog.close();

  const form = dialog.querySelector('#form-add-analog');
  const compBox = dialog.querySelector('#add-analog-comp-box');

  const isCityOnlyAddress = val => /^г\.\s*[А-ЯЁа-яё-]+,\s*$/i.test(String(val || '').trim());

  const normalizeUrlInput = raw => {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (/^(?:www\.)?(?:avito|cian|domclick|volgainfo|realty\.yandex)\./i.test(trimmed)) {
      return `https://${trimmed}`;
    }
    return trimmed;
  };

  const setFieldMissing = (el, isMissing) => {
    if (!el) return;
    el.classList.toggle('field-missing', Boolean(isMissing));
    const customTrigger = el.closest('.rc-select')?.querySelector('.rc-select-trigger');
    if (customTrigger) {
      customTrigger.classList.toggle('field-missing', Boolean(isMissing));
    }
  };

  const updateComparabilityPreview = () => {
    const draft = {
      address: form.querySelector('[name="address"]').value,
      price: parseFloat(form.querySelector('[name="price"]').value),
      area: parseFloat(form.querySelector('[name="area"]').value),
      wallMaterial: form.querySelector('[name="wallMaterial"]').value,
      url: form.querySelector('[name="url"]').value,
    };
    const comp = checkAnalogComparability(c.objectData, draft);
    compBox.style.display = 'block';
    if (comp.status === 'bad') {
      compBox.style.background = '#fef2f2';
      compBox.style.border = '1px solid #fecaca';
      compBox.style.color = '#991b1b';
    } else if (comp.status === 'warn') {
      compBox.style.background = '#fffbeb';
      compBox.style.border = '1px solid #fde68a';
      compBox.style.color = '#92400e';
    } else {
      compBox.style.background = '#ecfdf5';
      compBox.style.border = '1px solid #a7f3d0';
      compBox.style.color = '#065f46';
    }
    compBox.innerHTML = comp.reasons.length
      ? `<strong>⚠</strong> ${comp.reasons.map(r => escAttr(r)).join(' · ')}`
      : `<strong>✓</strong> Аналог сопоставим с объектом`;
  };

  const applyExtractedListing = extracted => {
    const urlInput = form.querySelector('[name="url"]');
    const addrInput = form.querySelector('[name="address"]');
    const priceInput = form.querySelector('[name="price"]');
    const areaInput = form.querySelector('[name="area"]');
    const floorInput = form.querySelector('[name="floor"]');
    const totalFloorsInput = form.querySelector('[name="totalFloors"]');
    const wallSelect = form.querySelector('[name="wallMaterial"]');
    const finishSelect = form.querySelector('[name="finish"]');

    if (extracted.url && (!urlInput.value || normalizeUrlInput(urlInput.value) === extracted.url)) {
      urlInput.value = extracted.url;
    }

    const extractedHasStreet = Boolean(extracted.address && !isCityOnlyAddress(extracted.address));
    const currentAddr = String(addrInput.value || '').trim();
    if (extracted.address && (extractedHasStreet || !currentAddr || isCityOnlyAddress(currentAddr))) {
      addrInput.value = extracted.address;
    }
    if (extracted.price) priceInput.value = extracted.price;
    if (extracted.area) areaInput.value = extracted.area;
    if (extracted.floor) floorInput.value = extracted.floor;
    if (extracted.totalFloors) totalFloorsInput.value = extracted.totalFloors;
    if (extracted.wallMaterial) {
      wallSelect.value = extracted.wallMaterial;
      wallSelect.dispatchEvent(new Event('change'));
    }
    if (extracted.finish) {
      finishSelect.value = extracted.finish;
      finishSelect.dispatchEvent(new Event('change'));
    }
    if (extracted.published) {
      const pubInput = form.querySelector('[name="published"]');
      if (pubInput) pubInput.value = extracted.published;
    }

    const addrMissing = !String(addrInput.value || '').trim() || isCityOnlyAddress(addrInput.value);
    setFieldMissing(urlInput, !String(urlInput.value || '').trim());
    setFieldMissing(addrInput, addrMissing);
    setFieldMissing(priceInput, !priceInput.value);
    setFieldMissing(areaInput, !areaInput.value);
    setFieldMissing(floorInput, !extracted.floor);
    setFieldMissing(totalFloorsInput, !extracted.totalFloors);
    setFieldMissing(finishSelect, !extracted.finish);
    setFieldMissing(wallSelect, !extracted.wallMaterial);

    const hasAnyExtracted = Boolean(
      extracted.area || extracted.price || extracted.floor || extracted.totalFloors
      || extracted.wallMaterial || extracted.finish || extractedHasStreet || extracted.city
    );
    if (!hasAnyExtracted) {
      toast('Не удалось распознать параметры — заполните подсвеченные поля');
    }

    updateComparabilityPreview();
  };

  const progressEl = dialog.querySelector('#add-analog-ocr-progress');
  const setExtractProgress = info => {
    if (!progressEl) return;
    if (!info) {
      progressEl.style.display = 'none';
      progressEl.innerHTML = '';
      return;
    }
    progressEl.style.display = 'block';
    progressEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;font-weight:600;margin-bottom:4px;">
        <span>${escAttr(info.stage || 'Распознавание…')}</span>
        <span>${Number(info.pct) || 0}%</span>
      </div>
      <div style="height:6px;border-radius:999px;background:var(--border);overflow:hidden;">
        <div style="height:100%;width:${Number(info.pct) || 0}%;background:#2563eb;transition:width .2s ease;"></div>
      </div>
    `;
  };

  const handleListingFiles = async fileList => {
    const files = [...(fileList || [])].filter(Boolean);
    if (!files.length) return;
    const url = normalizeUrlInput(form.querySelector('[name="url"]').value);
    const mergedTexts = [];
    let merged = null;
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const prefix = files.length > 1 ? `Файл ${i + 1} из ${files.length}: ` : '';
        setExtractProgress({ stage: `${prefix}${file.name || 'изображение'}…`, pct: 8 });
        const res = await parseListingFile(file, file.name || `file_${i + 1}.png`, {
          url,
          onProgress: info => setExtractProgress({ stage: `${prefix}${info.stage || 'Распознавание…'}`, pct: info.pct }),
        });
        if (res.rawText) mergedTexts.push(res.rawText);
        if (!merged) {
          merged = { ...res };
        } else {
          if (!merged.url && res.url) merged.url = res.url;
          if ((!merged.address || isCityOnlyAddress(merged.address)) && res.address && !isCityOnlyAddress(res.address)) merged.address = res.address;
          else if (!merged.address && res.address) merged.address = res.address;
          if (!merged.price && res.price) merged.price = res.price;
          if (!merged.area && res.area) merged.area = res.area;
          if (!merged.rooms && res.rooms) merged.rooms = res.rooms;
          if (!merged.floor && res.floor) merged.floor = res.floor;
          if (!merged.totalFloors && res.totalFloors) merged.totalFloors = res.totalFloors;
          if (!merged.wallMaterial && res.wallMaterial) merged.wallMaterial = res.wallMaterial;
          if (!merged.finish && res.finish) merged.finish = res.finish;
          if (!merged.published && res.published) merged.published = res.published;
        }
      }
      if (mergedTexts.length) {
        const ta = dialog.querySelector('#add-analog-raw-text');
        if (ta) ta.value = mergedTexts.join('\n\n');
      }
      if (merged) applyExtractedListing(merged);
    } catch (err) {
      toast('Не удалось прочитать файл: ' + err.message);
    } finally {
      setExtractProgress(null);
    }
  };
  const handleListingFile = file => handleListingFiles(file ? [file] : []);

  const runUrlExtract = () => {
    const urlInput = form.querySelector('[name="url"]');
    const url = normalizeUrlInput(urlInput.value);
    if (url && url !== urlInput.value) urlInput.value = url;
    const text = dialog.querySelector('#add-analog-raw-text')?.value || '';
    applyExtractedListing(extractListingData({ url, text }));
  };

  dialog.querySelector('#btn-parse-listing-url').onclick = runUrlExtract;
  dialog.querySelector('#add-analog-url').addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      runUrlExtract();
    }
  });
  dialog.querySelector('#btn-parse-listing-text').onclick = () => {
    const url = normalizeUrlInput(form.querySelector('[name="url"]').value);
    const text = dialog.querySelector('#add-analog-raw-text').value;
    applyExtractedListing(extractListingData({ url, text }));
  };

  dialog.querySelector('#btn-upload-listing-file')?.addEventListener('click', () => {
    dialog.querySelector('#input-listing-file')?.click();
  });
  dialog.querySelector('#input-listing-file')?.addEventListener('change', e => {
    if (e.target.files?.length) handleListingFiles(e.target.files);
    e.target.value = '';
  });

  dialog.querySelector('#btn-paste-listing-clipboard')?.addEventListener('click', async () => {
    try {
      if (navigator.clipboard?.read) {
        try {
          const items = await navigator.clipboard.read();
          for (const item of items) {
            const imgType = item.types.find(t => t.startsWith('image/'));
            if (imgType) {
              const blob = await item.getType(imgType);
              await handleListingFile(new File([blob], 'clipboard.png', { type: imgType }));
              return;
            }
          }
        } catch { /* fallback to readText */ }
      }
      if (navigator.clipboard?.readText) {
        const clipText = await navigator.clipboard.readText();
        if (clipText && clipText.trim()) {
          const ta = dialog.querySelector('#add-analog-raw-text');
          if (ta) ta.value = clipText;
          const url = normalizeUrlInput(form.querySelector('[name="url"]').value);
          applyExtractedListing(extractListingData({ url, text: clipText }));
          return;
        }
      }
      dialog.querySelector('#add-analog-text-details').open = true;
      dialog.querySelector('#add-analog-raw-text')?.focus();
      toast('Нажмите Ctrl+V, чтобы вставить текст или скриншот объявления');
    } catch {
      dialog.querySelector('#add-analog-text-details').open = true;
      dialog.querySelector('#add-analog-raw-text')?.focus();
      toast('Браузер ограничил доступ к буферу — нажмите Ctrl+V прямо здесь');
    }
  });

  const onDialogPaste = e => {
    const items = [...(e.clipboardData?.items || [])];
    const imgItem = items.find(i => i.type.startsWith('image/'));
    if (imgItem) {
      e.preventDefault();
      const file = imgItem.getAsFile();
      if (file) handleListingFile(file);
    }
  };
  dialog.addEventListener('paste', onDialogPaste);
  dialog.addEventListener('close', () => dialog.removeEventListener('paste', onDialogPaste), { once: true });

  ['url', 'address', 'price', 'area', 'floor', 'totalFloors', 'finish', 'wallMaterial'].forEach(name => {
    const el = form.querySelector(`[name="${name}"]`);
    if (!el) return;
    const clearIfFilled = () => {
      if (name === 'address') {
        const val = String(el.value || '').trim();
        if (val && !isCityOnlyAddress(val)) setFieldMissing(el, false);
      } else if (String(el.value || '').trim()) {
        setFieldMissing(el, false);
      }
      if (['address', 'price', 'area', 'wallMaterial', 'url'].includes(name)) {
        updateComparabilityPreview();
      }
    };
    el.addEventListener('input', clearIfFilled);
    el.addEventListener('change', clearIfFilled);
  });
  dialog.querySelector('#form-add-analog').onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const rawUrl = (fd.get('url') || '').trim();
    let srcName = 'Открытый рынок';
    if (rawUrl.includes('avito')) srcName = 'Авито';
    else if (rawUrl.includes('cian')) srcName = 'Циан';
    else if (rawUrl.includes('volga')) srcName = 'Волга-Инфо';
    else if (rawUrl.includes('domclick')) srcName = 'ДомКлик';

    const price = parseFloat(fd.get('price'));
    const area = parseFloat(fd.get('area'));
    const floor = parseInt(fd.get('floor'), 10);
    const totalFloors = parseInt(fd.get('totalFloors'), 10);
    const o = c.objectData;
    const finish = fd.get('finish');
    const wallMaterial = fd.get('wallMaterial') || o.wallMaterial || 'панель';
    const published = String(fd.get('published') || 'текущий месяц').trim();
    const includeInLeifer = fd.get('includeInLeifer') === 'on';

    const newAnalog = {
      id: 'a_' + Date.now(),
      number: c.analogs.length + 1,
      selected: includeInLeifer,
      address: fd.get('address'),
      price,
      area,
      floor,
      totalFloors,
      wallMaterial,
      finish,
      condition: 'хорошее',
      balcony: 'да',
      furniture: 'да',
      source: srcName,
      url: rawUrl,
      published,
      floorAdj: calculateFloorAdjustment(o.floor, o.totalFloors, floor, totalFloors),
      finishAdj: calculateFinishAdjustment(o.finish, finish),
      wallAdj: calculateWallAdjustment(o.wallMaterial, wallMaterial),
      areaAdj: calculateAreaAdjustment(o.area, area),
    };
    c.analogs.push(newAnalog);
    cases = updateCase(cases, c);
    logActivityEvent({
      employeeId: currentProfile.employeeId,
      caseId: c.id,
      caseNumber: c.number,
      actionType: 'add_analog',
      label: `Добавлен аналог (${srcName})`,
      details: `${newAnalog.address}, ${money(newAnalog.price)}`,
    });
    dialog.close();
    render();
    toast(includeInLeifer ? 'Аналог добавлен в расчёт Лейфера' : 'Предложение добавлено в первичную выборку');
  };
}

/**
 * Модальное окно быстрого импорта списка объявлений в первичную выборку
 */
function openImportAnalogsModal() {
  const dialog = document.getElementById('modal-dialog');
  const c = getActiveCase();
  if (!c) return;

  dialog.classList.add('modal-add-analog');
  dialog.addEventListener('close', () => dialog.classList.remove('modal-add-analog'), { once: true });

  dialog.innerHTML = `
    <div class="modal-header">
      <h3>Импорт аналогов</h3>
      <button type="button" class="btn btn-secondary btn-sm" id="modal-close" aria-label="Закрыть">${CLOSE_ICON_SVG}</button>
    </div>
    <form id="form-import-analogs" class="modal-form">
      <div class="form-group highlighted">
        <label>Загрузите файлы или вставьте объявления</label>
        <div class="add-analog-quick-import" style="margin-top: 4px;">
          <button type="button" class="btn btn-secondary" id="btn-import-analogs-files" title="Можно выбрать сразу несколько скриншотов, HTML-страниц, PDF, DOCX или TXT/CSV">
            ${icon('upload')} Выбрать файлы (можно несколько)
          </button>
          <button type="button" class="btn btn-secondary" id="btn-import-analogs-clipboard" title="Вставить скопированный список объявлений или скриншот">
            ${icon('clipboard')} Из буфера
          </button>
          <input type="file" id="import-analogs-files" accept=".png,.jpg,.jpeg,.webp,.html,.htm,.pdf,.docx,.txt,.csv,image/*" multiple hidden>
        </div>
        <div id="import-analogs-progress" class="add-analog-ocr-progress" style="display: none;"></div>
      </div>
      <div class="form-group">
        <label>Текст объявлений, ссылки или строки из Excel</label>
        <textarea name="rawList" id="import-raw-list" rows="6" placeholder="Карточки объявлений (через пустую строку), ссылки или строки Excel:&#10;г. Тольятти, ул. Юбилейная, д. 10 ; 67,5 ; 3/9 ; 3650000 ; https://..."></textarea>
      </div>
      <label class="add-analog-check">
        <input type="checkbox" name="includeInLeifer">
        <span>Сразу включить в расчёт</span>
      </label>
      <div id="import-preview-box" class="bulk-import-preview">
        Загрузите файлы выше или вставьте объявления — программа проверит дубли и рассчитает схожесть…
      </div>
      <div class="modal-actions" style="margin-top: 8px;">
        <button type="button" class="btn btn-secondary" id="modal-cancel">Отмена</button>
        <button type="submit" class="btn btn-primary" id="btn-submit-import">Импортировать выбранные</button>
      </div>
    </form>
  `;
  showEnhancedModal(dialog);

  const textarea = dialog.querySelector('#import-raw-list');
  const previewBox = dialog.querySelector('#import-preview-box');
  const progressBox = dialog.querySelector('#import-analogs-progress');
  let lastParsed = null;
  const checkedIndexes = new Set();

  const setBulkProgress = info => {
    if (!progressBox) return;
    if (!info) {
      progressBox.style.display = 'none';
      progressBox.innerHTML = '';
      return;
    }
    progressBox.style.display = 'block';
    progressBox.innerHTML = `
      <div style="display:flex;justify-content:space-between;font-weight:600;margin-bottom:4px;">
        <span>${escAttr(info.stage || 'Обработка файлов…')}</span>
        <span>${Number(info.pct) || 0}%</span>
      </div>
      <div style="height:6px;border-radius:999px;background:var(--border);overflow:hidden;">
        <div style="height:100%;width:${Number(info.pct) || 0}%;background:#2563eb;transition:width .2s ease;"></div>
      </div>
    `;
  };

  const formatExtractedAsCardBlock = res => {
    const lines = [];
    const headParts = [];
    if (res.rooms) headParts.push(`${res.rooms}-к. квартира`);
    if (res.area) headParts.push(`${res.area} м²`);
    if (res.floor && res.totalFloors) headParts.push(`${res.floor}/${res.totalFloors} эт.`);
    if (headParts.length) lines.push(headParts.join(', '));
    if (res.price) lines.push(`${res.price} ₽`);
    if (res.address) lines.push(`Адрес: ${res.address}`);
    const attrs = [];
    if (res.wallMaterial) attrs.push(`Тип дома: ${res.wallMaterial}`);
    if (res.finish) attrs.push(`Ремонт: ${res.finish}`);
    if (res.balcony) attrs.push(res.balcony === 'да' ? 'есть балкон' : 'без балкона');
    if (attrs.length) lines.push(attrs.join(', '));
    if (res.url) lines.push(res.url);
    return lines.length >= 2 ? lines.join('\n') : (res.rawText || lines.join('\n'));
  };

  const handleBulkFiles = async fileList => {
    const files = [...(fileList || [])].filter(Boolean);
    if (!files.length) return;
    const newBlocks = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const prefix = files.length > 1 ? `Файл ${i + 1} из ${files.length}: ` : '';
        const lowName = String(file.name || '').toLowerCase();
        setBulkProgress({ stage: `${prefix}${file.name || 'файл'}…`, pct: Math.round(((i + 0.15) / files.length) * 100) });

        if (/\.(txt|csv)$/i.test(lowName)) {
          const txt = (await file.text()).trim();
          if (txt) newBlocks.push(txt);
          continue;
        }

        const res = await parseListingFile(file, file.name || `file_${i + 1}.png`, {
          onProgress: info => setBulkProgress({
            stage: `${prefix}${info.stage || 'Распознавание…'}`,
            pct: Math.round(((i + (Number(info.pct) || 0) / 100) / files.length) * 100),
          }),
        });
        const cardText = formatExtractedAsCardBlock(res).trim();
        if (cardText) newBlocks.push(cardText);
      }

      if (newBlocks.length) {
        const prev = textarea.value.trim();
        textarea.value = prev ? `${prev}\n\n${newBlocks.join('\n\n')}` : newBlocks.join('\n\n');
        renderPreview();
        toast(`Обработано файлов: ${files.length}`);
      } else {
        toast('Не удалось извлечь данные из выбранных файлов');
      }
    } catch (err) {
      toast('Ошибка чтения файлов: ' + err.message);
    } finally {
      setBulkProgress(null);
    }
  };

  dialog.querySelector('#btn-import-analogs-files')?.addEventListener('click', () => {
    dialog.querySelector('#import-analogs-files')?.click();
  });
  dialog.querySelector('#import-analogs-files')?.addEventListener('change', e => {
    if (e.target.files?.length) handleBulkFiles(e.target.files);
    e.target.value = '';
  });
  dialog.querySelector('#btn-import-analogs-clipboard')?.addEventListener('click', async () => {
    try {
      if (navigator.clipboard?.read) {
        try {
          const items = await navigator.clipboard.read();
          const imgFiles = [];
          for (const item of items) {
            const imgType = item.types.find(t => t.startsWith('image/'));
            if (imgType) {
              const blob = await item.getType(imgType);
              imgFiles.push(new File([blob], 'clipboard.png', { type: imgType }));
            }
          }
          if (imgFiles.length) {
            await handleBulkFiles(imgFiles);
            return;
          }
        } catch { /* fallback to readText */ }
      }
      if (navigator.clipboard?.readText) {
        const txt = (await navigator.clipboard.readText()).trim();
        if (txt) {
          const prev = textarea.value.trim();
          textarea.value = prev ? `${prev}\n\n${txt}` : txt;
          renderPreview();
          return;
        }
      }
      textarea.focus();
      toast('Нажмите Ctrl+V, чтобы вставить объявления или скриншот');
    } catch {
      textarea.focus();
      toast('Нажмите Ctrl+V прямо в поле ниже');
    }
  });
  const onBulkPaste = e => {
    const imgFiles = [...(e.clipboardData?.items || [])]
      .filter(i => i.type.startsWith('image/'))
      .map(i => i.getAsFile())
      .filter(Boolean);
    if (imgFiles.length) {
      e.preventDefault();
      handleBulkFiles(imgFiles);
    }
  };
  dialog.addEventListener('paste', onBulkPaste);
  dialog.addEventListener('close', () => dialog.removeEventListener('paste', onBulkPaste), { once: true });

  const renderPreview = () => {
    const parsed = parseBulkListings(textarea.value, c.objectData, c.analogs);
    lastParsed = parsed;
    checkedIndexes.clear();
    parsed.items.forEach(item => {
      if (item.valid && item.recommended) checkedIndexes.add(item.index);
    });

    if (!parsed.items.length) {
      previewBox.innerHTML = 'Вставьте объявления или таблицу выше — программа сразу проверит дубли и рассчитает схожесть…';
      return;
    }

    const modeLabels = {
      tabular: 'Таблица Excel/CSV',
      urls: 'Список ссылок',
      cards: 'Карточки объявлений',
    };

    previewBox.innerHTML = `
      <div class="bulk-import-stats">
        <span>Режим: <b>${modeLabels[parsed.mode] || 'Авто'}</b></span>
        <span>Найдено: <b>${parsed.stats.total}</b></span>
        <span style="color: var(--success, #16a34a);">Подходят: <b>${parsed.stats.recommended}</b></span>
        ${parsed.stats.duplicates ? `<span style="color: #d97706;">Дублей: <b>${parsed.stats.duplicates}</b></span>` : ''}
        ${parsed.stats.outliers ? `<span style="color: #dc2626;">Проблемных: <b>${parsed.stats.outliers}</b></span>` : ''}
      </div>
      <table class="bulk-import-table">
        <thead>
          <tr>
            <th style="width: 28px; text-align: center;">✓</th>
            <th>Объект</th>
            <th>Пл. / Эт.</th>
            <th>Цена</th>
            <th style="width: 66px;">Схож.</th>
            <th>Статус</th>
          </tr>
        </thead>
        <tbody>
          ${parsed.items.map(r => {
            if (!r.valid) {
              return `
                <tr class="bulk-row-invalid">
                  <td style="text-align: center;">—</td>
                  <td colspan="4">${escAttr(r.raw || 'Пустой блок')}</td>
                  <td><span class="bulk-status-bad">${escAttr(r.reason)}</span></td>
                </tr>
              `;
            }
            const sc = r.scoring;
            const isChecked = checkedIndexes.has(r.index);
            let statusHtml = '<span class="bulk-status-ok">Подходит</span>';
            if (r.duplicateOf === 'case') statusHtml = '<span class="bulk-status-dup">Дубль (уже в деле)</span>';
            else if (r.duplicateOf === 'batch') statusHtml = '<span class="bulk-status-dup">Дубль в списке</span>';
            else if (sc && !sc.isEligible) statusHtml = `<span class="bulk-status-bad" title="${escAttr(sc.blockers.join('; '))}">⚠ ${escAttr(sc.blockers[0])}</span>`;
            else if (sc && sc.score < 55) statusHtml = '<span class="bulk-status-warn">Низкая схожесть</span>';

            return `
              <tr class="${r.duplicateOf || (sc && !sc.isEligible) ? 'bulk-row-muted' : ''}">
                <td style="text-align: center;">
                  <input type="checkbox" class="bulk-item-check" data-bulk-idx="${r.index}" ${isChecked ? 'checked' : ''}>
                </td>
                <td>
                  <div class="bulk-addr">${escAttr(r.address || 'Без адреса')}</div>
                  ${r.source ? `<small style="color: var(--text-muted);">${escAttr(r.source)}</small>` : ''}
                </td>
                <td>${r.area} м² · ${r.floor}/${r.totalFloors}</td>
                <td>${money(r.price)}</td>
                <td>
                  ${sc ? `<span class="score-pill score-${sc.grade}" title="${escAttr(sc.tooltipText)}">${sc.score}%</span>` : '—'}
                </td>
                <td>${statusHtml}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;

    previewBox.querySelectorAll('.bulk-item-check').forEach(cb => {
      cb.addEventListener('change', () => {
        const idx = Number(cb.dataset.bulkIdx);
        if (cb.checked) checkedIndexes.add(idx);
        else checkedIndexes.delete(idx);
      });
    });
  };
  textarea.addEventListener('input', renderPreview);

  dialog.querySelector('#modal-close').onclick = () => dialog.close();
  dialog.querySelector('#modal-cancel').onclick = () => dialog.close();
  dialog.querySelector('#form-import-analogs').onsubmit = e => {
    e.preventDefault();
    const parsed = lastParsed || parseBulkListings(textarea.value, c.objectData, c.analogs);
    const chosen = parsed.items.filter(p => p.valid && checkedIndexes.has(p.index));
    if (!chosen.length) {
      toast('Нет выбранных корректных объявлений для импорта');
      return;
    }
    const fd = new FormData(e.target);
    const includeInLeifer = fd.get('includeInLeifer') === 'on';
    const o = c.objectData;
    const baseTs = Date.now();
    chosen.forEach((item, idx) => {
      const wallMat = item.wallMaterial || o.wallMaterial || 'панель';
      const fin = item.finish || o.finish || 'улучшенная';
      c.analogs.push({
        id: `a_${baseTs}_${idx}`,
        number: c.analogs.length + 1,
        selected: includeInLeifer,
        address: item.address,
        price: item.price,
        area: item.area,
        rooms: item.rooms || o.rooms || null,
        floor: item.floor,
        totalFloors: item.totalFloors,
        wallMaterial: wallMat,
        finish: fin,
        condition: 'хорошее',
        balcony: item.balcony || 'да',
        furniture: 'да',
        source: item.source,
        url: item.url,
        published: 'текущий месяц',
        floorAdj: calculateFloorAdjustment(o.floor, o.totalFloors, item.floor, item.totalFloors),
        finishAdj: calculateFinishAdjustment(o.finish, fin),
        wallAdj: calculateWallAdjustment(o.wallMaterial, wallMat),
        areaAdj: calculateAreaAdjustment(o.area, item.area),
        note: `Импортировано списком (схожесть ${item.scoring ? item.scoring.score + '%' : '—'}).`,
      });
    });
    cases = updateCase(cases, c);
    logActivityEvent({
      employeeId: currentProfile.employeeId,
      caseId: c.id,
      caseNumber: c.number,
      actionType: 'import_analogs',
      label: `Импортировано ${chosen.length} предл. в выборку`,
      details: includeInLeifer ? 'Включены в расчёт Лейфера' : 'Добавлены в первичную выборку',
    });
    dialog.close();
    render();
    toast(`Импортировано предложений: ${chosen.length}`);
  };
}

/**
 * Модальное окно детерминированного автоподбора лучших 3–5 аналогов (ФСО №7 / Лейфер, без ИИ)
 * с наглядным предпросмотром «Было → Станет» перед применением.
 */
function openAutoSelectAnalogsModal() {
  const dialog = document.getElementById('modal-dialog');
  const c = getActiveCase();
  if (!c) return;

  let targetCount = 'auto';

  const renderModalContent = () => {
    const result = selectBestAnalogs(c.objectData, c.analogs || [], { targetCount });
    const fmtV = v => `${Number(v || 0).toFixed(1).replace('.', ',')}%`;

    dialog.innerHTML = `
      <div class="modal-header">
        <h3>Автоподбор лучших аналогов</h3>
        <button type="button" class="btn btn-secondary btn-sm" id="modal-close" aria-label="Закрыть">${CLOSE_ICON_SVG}</button>
      </div>
      <div class="modal-form">
        <div class="auto-select-controls">
          <span class="auto-select-label">Размер выборки в расчёте:</span>
          <div class="analogs-seg" role="group">
            ${[
              { val: 'auto', label: 'Авто (3–5)' },
              { val: 3, label: '3 аналога' },
              { val: 4, label: '4 аналога' },
              { val: 5, label: '5 аналогов' },
            ].map(opt => `
              <button type="button" class="analogs-seg-btn ${String(targetCount) === String(opt.val) ? 'active' : ''}" data-target-k="${opt.val}">
                ${opt.label}
              </button>
            `).join('')}
          </div>
        </div>

        ${!result.ok ? `
          <div class="auto-select-error">
            ${icon('alert-triangle')} <span>${escAttr(result.reason)}</span>
          </div>
        ` : `
          <div class="auto-select-compare">
            <div class="auto-compare-card">
              <div class="auto-compare-title">Было</div>
              <div class="auto-compare-row"><span>Аналогов в расчёте</span><b>${result.before.count}</b></div>
              <div class="auto-compare-row"><span>Вариация V</span><b class="${result.before.variationPct > 33 ? 'text-danger' : ''}">${fmtV(result.before.variationPct)}</b></div>
              <div class="auto-compare-row"><span>Средняя схожесть</span><b>${result.before.avgScore}%</b></div>
              <div class="auto-compare-row"><span>Стоимость (100%)</span><b>${result.before.total ? money(result.before.total) : '—'}</b></div>
            </div>
            <div class="auto-compare-arrow">${icon('arrow-right')}</div>
            <div class="auto-compare-card auto-compare-after">
              <div class="auto-compare-title">Станет ${result.withinFso ? '<span class="fso-ok-pill">V ≤ 33%</span>' : '<span class="fso-warn-pill">V > 33%</span>'}</div>
              <div class="auto-compare-row"><span>Аналогов в расчёте</span><b>${result.after.count}</b></div>
              <div class="auto-compare-row"><span>Вариация V</span><b class="${result.after.variationPct <= 33 ? 'text-success' : 'text-danger'}">${fmtV(result.after.variationPct)}</b></div>
              <div class="auto-compare-row"><span>Средняя схожесть</span><b class="text-success">${result.after.avgScore}%</b></div>
              <div class="auto-compare-row"><span>Стоимость (100%)</span><b>${money(result.after.total)}</b></div>
            </div>
          </div>

          <div class="auto-select-list-title">Выбранные аналоги (${result.selectedAnalogs.length}):</div>
          <div class="auto-select-list">
            ${result.selectedAnalogs.map((item, idx) => `
              <div class="auto-select-item">
                <span class="score-pill score-${item.grade}">${item.score}%</span>
                <div class="auto-select-item-body">
                  <div class="auto-select-item-addr">${idx + 1}. ${escAttr(item.analog.address)}</div>
                  <div class="auto-select-item-meta">
                    ${item.analog.area} м² · ${item.analog.floor}/${item.analog.totalFloors} эт. · ${money(item.analog.price)} · ${escAttr(item.reasons.join(' · '))}
                  </div>
                </div>
              </div>
            `).join('')}
          </div>

          ${result.excludedReasons.length ? `
            <details class="auto-select-excluded">
              <summary>Автоматически отсеяны (${result.excludedReasons.length})</summary>
              <ul>
                ${result.excludedReasons.map(ex => `
                  <li><b>${escAttr(ex.analog.address || 'Без адреса')}</b> — ${escAttr(ex.reason)}</li>
                `).join('')}
              </ul>
            </details>
          ` : ''}
        `}

        <div class="modal-actions" style="margin-top: 14px;">
          <button type="button" class="btn btn-secondary" id="modal-cancel">Отмена</button>
          <button type="button" class="btn btn-primary" id="btn-apply-auto-select" ${!result.ok ? 'disabled' : ''}>
            ${icon('check')} Применить выборку
          </button>
        </div>
      </div>
    `;

    createIcons({ icons, root: dialog });

    dialog.querySelector('#modal-close').onclick = () => dialog.close();
    dialog.querySelector('#modal-cancel').onclick = () => dialog.close();
    dialog.querySelectorAll('[data-target-k]').forEach(btn => {
      btn.addEventListener('click', () => {
        const raw = btn.dataset.targetK;
        targetCount = raw === 'auto' ? 'auto' : Number(raw);
        renderModalContent();
      });
    });

    const applyBtn = dialog.querySelector('#btn-apply-auto-select');
    if (applyBtn && result.ok) {
      applyBtn.addEventListener('click', () => {
        const chosenIds = new Set(result.after.ids);
        c.analogs.forEach(a => {
          a.selected = chosenIds.has(a.id);
        });
        cases = updateCase(cases, c);
        logActivityEvent({
          employeeId: currentProfile.employeeId,
          caseId: c.id,
          caseNumber: c.number,
          actionType: 'auto_select_analogs',
          label: `Автоподбор: выбрано ${result.after.count} аналогов (V=${result.after.variationPct}%)`,
          details: `Средняя схожесть ${result.after.avgScore}%, итого ${money(result.after.total)}`,
        });
        dialog.close();
        render();
        toast(`Выбрано ${result.after.count} лучших аналогов (V = ${result.after.variationPct}%, схожесть ${result.after.avgScore}%)`);
      });
    }
  };

  renderModalContent();
  showEnhancedModal(dialog);
}

/**
 * Модальное окно редактирования реквизитов оценщика (Таблица 7 отчёта)
 */
function openAppraiserProfileModal(initialEmployeeId = 'emp_anna') {
  const dialog = document.getElementById('modal-dialog');
  let selectedId = initialEmployeeId || 'emp_anna';

  const renderModal = () => {
    const members = getResolvedTeamMembers();
    const prof = members.find(m => m.id === selectedId) || members[0];
    selectedId = prof.id;

    dialog.innerHTML = `
      <div class="modal-header">
        <h3>Реквизиты оценщика (Таблица 7 отчёта)</h3>
        <button type="button" class="btn btn-secondary btn-sm" id="modal-close" aria-label="Закрыть">${CLOSE_ICON_SVG}</button>
      </div>
      <form id="form-appraiser-profile" class="modal-form">
        <div class="form-group">
          <label>Сотрудник</label>
          <select id="modal-appraiser-emp-select" name="employeeId">
            ${members.map(m => `<option value="${m.id}" ${m.id === prof.id ? 'selected' : ''}>${m.name} (${m.roleLabel})</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Название СРО</label>
          <input type="text" name="sroName" value="${escAttr(prof.sroName)}" placeholder="СРО «Деловой Союз Оценщиков»">
        </div>
        <div class="form-group">
          <label>Сведения о членстве и свидетельство СРО</label>
          <textarea name="sroCert" rows="2" placeholder="Является членом ... Свидетельство №...">${escAttr(prof.sroCert)}</textarea>
        </div>
        <div class="form-group">
          <label>Квалификационный аттестат</label>
          <textarea name="qualAttest" rows="2" placeholder="Квалификационный аттестат №...">${escAttr(prof.qualAttest)}</textarea>
        </div>
        <div class="form-group">
          <label>Образование, диплом, повышение квалификации</label>
          <textarea name="education" rows="3" placeholder="ВУЗ, диплом о профессиональной переподготовке...">${escAttr(prof.education)}</textarea>
        </div>
        <div class="form-group">
          <label>Страхование гражданской ответственности оценщика</label>
          <textarea name="insurance" rows="2" placeholder="Полис страхования №...">${escAttr(prof.insurance)}</textarea>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Стаж в оценочной деятельности</label>
            <input type="text" name="experience" value="${escAttr(prof.experience)}" placeholder="с 2015 года">
          </div>
          <div class="form-group">
            <label>Контактный телефон</label>
            <input type="text" name="phone" value="${escAttr(prof.phone)}" placeholder="8 (900) 000 00 00">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Электронная почта</label>
            <input type="email" name="email" value="${escAttr(prof.email)}" placeholder="name@example.ru">
          </div>
          <div class="form-group">
            <label>СНИЛС</label>
            <input type="text" name="snils" value="${escAttr(prof.snils)}" placeholder="000-000-000 00">
          </div>
        </div>
        <div class="form-group">
          <label>Почтовый адрес</label>
          <input type="text" name="mailAddress" value="${escAttr(prof.mailAddress)}" placeholder="Самарская область, г. Тольятти, ...">
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" id="modal-cancel">Закрыть</button>
          <button type="submit" class="btn btn-primary">Сохранить реквизиты</button>
        </div>
      </form>
    `;

    dialog.querySelector('#modal-close').onclick = () => dialog.close();
    dialog.querySelector('#modal-cancel').onclick = () => dialog.close();
    dialog.querySelector('#modal-appraiser-emp-select').onchange = e => {
      selectedId = e.target.value;
      renderModal();
    };
    dialog.querySelector('#form-appraiser-profile').onsubmit = e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      saveAppraiserProfileOverride(selectedId, {
        sroName: String(fd.get('sroName') || '').trim(),
        sroCert: String(fd.get('sroCert') || '').trim(),
        qualAttest: String(fd.get('qualAttest') || '').trim(),
        education: String(fd.get('education') || '').trim(),
        insurance: String(fd.get('insurance') || '').trim(),
        experience: String(fd.get('experience') || '').trim(),
        phone: String(fd.get('phone') || '').trim(),
        email: String(fd.get('email') || '').trim(),
        snils: String(fd.get('snils') || '').trim(),
        mailAddress: String(fd.get('mailAddress') || '').trim(),
      });
      dialog.close();
      render();
      toast(`Реквизиты оценщика сохранены: ${prof.shortName}`);
    };
  };

  renderModal();
  showEnhancedModal(dialog);
}

/**
 * Модальное окно редактирования аналога и ручных поправок
 */
function openEditAnalogModal(analogId, { focusAdj = '' } = {}) {
  const dialog = document.getElementById('modal-dialog');
  const c = getActiveCase();
  if (!c) return;
  const analog = (c.analogs || []).find(a => a.id === analogId);
  if (!analog) return;
  const o = c.objectData;

  const autoFinishAdj = calculateFinishAdjustment(o.finish, analog.finish);
  const autoWallAdj = calculateWallAdjustment(o.wallMaterial, analog.wallMaterial);
  const autoFloorAdj = calculateFloorAdjustment(o.floor, o.totalFloors, analog.floor, analog.totalFloors);
  const autoAreaAdj = calculateAreaAdjustment(o.area, analog.area);

  const curFinishAdj = Number.isFinite(analog.finishAdj) ? analog.finishAdj : autoFinishAdj;
  const curWallAdj = Number.isFinite(analog.wallAdj) ? analog.wallAdj : autoWallAdj;
  const curFloorAdj = Number.isFinite(analog.floorAdj) ? analog.floorAdj : autoFloorAdj;
  const curAreaAdj = Number.isFinite(analog.areaAdj) ? analog.areaAdj : autoAreaAdj;

  dialog.innerHTML = `
    <div class="modal-header">
      <h3>Редактировать аналог</h3>
      <button type="button" class="btn btn-secondary btn-sm" id="modal-close" aria-label="Закрыть">${CLOSE_ICON_SVG}</button>
    </div>
    <form id="form-edit-analog" class="modal-form">
      <div class="form-group">
        <label>Адрес предложения (аналога)</label>
        <input type="text" name="address" value="${escAttr(analog.address)}" required>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Цена предложения (руб.)</label>
          <input type="number" name="price" value="${escAttr(analog.price)}" required>
        </div>
        <div class="form-group">
          <label>Площадь (м²)</label>
          <input type="number" step="0.01" name="area" value="${escAttr(analog.area)}" required>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Этаж / Этажность</label>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; min-width: 0;">
            <input type="number" name="floor" value="${escAttr(analog.floor)}" required>
            <input type="number" name="totalFloors" value="${escAttr(analog.totalFloors)}" required>
          </div>
        </div>
        <div class="form-group">
          <label>Отделка</label>
          <select name="finish">
            <option value="улучшенная" ${analog.finish === 'улучшенная' ? 'selected' : ''}>Улучшенная</option>
            <option value="простая" ${analog.finish === 'простая' ? 'selected' : ''}>Простая</option>
            <option value="дизайнерская" ${analog.finish === 'дизайнерская' ? 'selected' : ''}>Дизайнерская</option>
            <option value="черновая" ${analog.finish === 'черновая' ? 'selected' : ''}>Черновая</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Материал стен</label>
          <select name="wallMaterial">
            <option value="панель" ${(analog.wallMaterial || 'панель') === 'панель' ? 'selected' : ''}>Панель</option>
            <option value="кирпич" ${analog.wallMaterial === 'кирпич' ? 'selected' : ''}>Кирпич</option>
            <option value="монолит" ${analog.wallMaterial === 'монолит' ? 'selected' : ''}>Монолит</option>
          </select>
        </div>
        <div class="form-group">
          <label>Состояние</label>
          <select name="condition">
            <option value="хорошее" ${(analog.condition || 'хорошее') === 'хорошее' ? 'selected' : ''}>Хорошее</option>
            <option value="отличное" ${analog.condition === 'отличное' ? 'selected' : ''}>Отличное</option>
            <option value="требует ремонта" ${analog.condition === 'требует ремонта' ? 'selected' : ''}>Требует ремонта</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Балкон / лоджия</label>
          <select name="balcony">
            <option value="да" ${(analog.balcony || 'да') !== 'нет' ? 'selected' : ''}>Есть</option>
            <option value="нет" ${analog.balcony === 'нет' ? 'selected' : ''}>Нет</option>
          </select>
        </div>
        <div class="form-group">
          <label>Мебель</label>
          <select name="furniture">
            <option value="да" ${(analog.furniture || 'да') !== 'нет' ? 'selected' : ''}>Есть</option>
            <option value="нет" ${analog.furniture === 'нет' ? 'selected' : ''}>Нет</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Ссылка на объявление</label>
          <input type="url" name="url" value="${escAttr(analog.url)}" placeholder="https://...">
        </div>
        <div class="form-group">
          <label>Дата публикации</label>
          <input type="text" name="published" value="${escAttr(analog.published || 'текущий месяц')}" placeholder="август 2026г.">
        </div>
      </div>
      <div class="form-group highlighted">
        <div class="adj-reset-row">
          <label style="margin: 0;">Ручные поправки (%)</label>
          <button type="button" class="btn-link-reset" id="btn-reset-leifer-adj">Сбросить на авторасчёт по Лейферу</button>
        </div>
        <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px;">
          <div>
            <small style="color: var(--text-muted); display: block; margin-bottom: 4px;">Отделка (%)</small>
            <input type="number" step="0.01" name="finishAdj" value="${escAttr(curFinishAdj)}" required>
          </div>
          <div>
            <small style="color: var(--text-muted); display: block; margin-bottom: 4px;">Стены (%)</small>
            <input type="number" step="0.01" name="wallAdj" value="${escAttr(curWallAdj)}" required>
          </div>
          <div>
            <small style="color: var(--text-muted); display: block; margin-bottom: 4px;">Этаж (%)</small>
            <input type="number" step="0.01" name="floorAdj" value="${escAttr(curFloorAdj)}" required>
          </div>
          <div>
            <small style="color: var(--text-muted); display: block; margin-bottom: 4px;" title="Степенная поправка Лейфера на площадь объекта">Площадь / масштаб (%)</small>
            <input type="number" step="0.01" name="areaAdj" value="${escAttr(curAreaAdj)}" required>
          </div>
        </div>
      </div>
      <div class="form-group" id="adj-note" hidden>
        <label for="adj-reason">Пояснение к поправкам</label>
        <input name="reason" id="adj-reason" maxlength="400" placeholder="Необязательно">
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" id="modal-cancel">Отмена</button>
        <button type="submit" class="btn btn-primary">Сохранить изменения</button>
      </div>
    </form>
  `;
  showEnhancedModal(dialog);

  if (focusAdj) {
    const targetInput = dialog.querySelector(`#form-edit-analog [name="${focusAdj}"]`);
    if (targetInput) {
      setTimeout(() => {
        targetInput.focus();
        targetInput.select?.();
      }, 40);
    }
  }

  dialog.querySelector('#modal-close').onclick = () => dialog.close();
  dialog.querySelector('#modal-cancel').onclick = () => dialog.close();

  bindAdjustmentPreview(dialog.querySelector('#form-edit-analog'));
  dialog.querySelector('#btn-reset-leifer-adj').onclick = () => {
    const form = dialog.querySelector('#form-edit-analog');
    const areaVal = parseFloat(form.querySelector('[name="area"]').value) || analog.area;
    const floorVal = parseInt(form.querySelector('[name="floor"]').value, 10) || analog.floor;
    const totalFloorsVal = parseInt(form.querySelector('[name="totalFloors"]').value, 10) || analog.totalFloors;
    const finishVal = form.querySelector('[name="finish"]').value || analog.finish;
    const wallVal = form.querySelector('[name="wallMaterial"]').value || analog.wallMaterial;

    form.querySelector('[name="finishAdj"]').value = calculateFinishAdjustment(o.finish, finishVal);
    form.querySelector('[name="wallAdj"]').value = calculateWallAdjustment(o.wallMaterial, wallVal);
    form.querySelector('[name="floorAdj"]').value = calculateFloorAdjustment(o.floor, o.totalFloors, floorVal, totalFloorsVal);
    form.querySelector('[name="areaAdj"]').value = calculateAreaAdjustment(o.area, areaVal);
    toast('Поправки сброшены на расчёт по Лейферу');
  };

  dialog.querySelector('#form-edit-analog').onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const rawUrl = String(fd.get('url') || '').trim();
    let srcName = analog.source || 'Открытый рынок';
    if (rawUrl.includes('avito')) srcName = 'Авито';
    else if (rawUrl.includes('cian')) srcName = 'Циан';
    else if (rawUrl.includes('volga')) srcName = 'Волга-Инфо';
    else if (rawUrl.includes('domclick')) srcName = 'ДомКлик';

    const oldPrice = analog.price;
    analog.address = String(fd.get('address') || '').trim();
    analog.price = parseFloat(fd.get('price'));
    analog.area = parseFloat(fd.get('area'));
    analog.floor = parseInt(fd.get('floor'), 10);
    analog.totalFloors = parseInt(fd.get('totalFloors'), 10);
    analog.finish = fd.get('finish');
    analog.wallMaterial = fd.get('wallMaterial');
    analog.condition = fd.get('condition');
    analog.balcony = fd.get('balcony');
    analog.furniture = fd.get('furniture');
    analog.url = rawUrl;
    analog.source = rawUrl ? srcName : analog.source;
    analog.published = String(fd.get('published') || 'текущий месяц').trim();

    const previous = { finishAdj: curFinishAdj, wallAdj: curWallAdj, floorAdj: curFloorAdj, areaAdj: curAreaAdj };
    const fAdj = parseFloat(fd.get('finishAdj'));
    const wAdj = parseFloat(fd.get('wallAdj'));
    const flAdj = parseFloat(fd.get('floorAdj'));
    const aAdj = parseFloat(fd.get('areaAdj'));
    analog.finishAdj = Number.isFinite(fAdj) ? fAdj : calculateFinishAdjustment(o.finish, analog.finish);
    analog.wallAdj = Number.isFinite(wAdj) ? wAdj : calculateWallAdjustment(o.wallMaterial, analog.wallMaterial);
    analog.floorAdj = Number.isFinite(flAdj) ? flAdj : calculateFloorAdjustment(o.floor, o.totalFloors, analog.floor, analog.totalFloors);
    analog.areaAdj = Number.isFinite(aAdj) ? aAdj : calculateAreaAdjustment(o.area, analog.area);

    const changes = Object.entries({
      finishAdj: 'Отделка', wallAdj: 'Стены', floorAdj: 'Этаж', areaAdj: 'Площадь',
    }).filter(([key]) => previous[key] !== analog[key]).map(([key, title]) =>
      `${title} · ${previous[key] == null ? 'авто' : previous[key] + '%'} → ${analog[key]}%`);
    if (analog.price !== oldPrice) changes.unshift('Цена · ' + money(oldPrice) + ' → ' + money(analog.price));
    saveAdjustment(c, cleanDisplayAddress(analog.address || '') || 'Аналог', changes, fd.get('reason') || '');
    cases = updateCase(cases, c);
    logActivityEvent({
      employeeId: currentProfile.employeeId,
      caseId: c.id,
      caseNumber: c.number,
      actionType: 'edit_analog',
      label: `Изменён аналог №${analog.number || ''}`,
      details: [analog.address, money(analog.price), ...changes].join(' · '),
    });
    dialog.close();
    // В карте редактируется одна запись: сохраняем разделитель, фильтры,
    // прокрутку списка и исходный canvas. Таблица обновляется как прежде.
    if (mapFrame?.instance && mapFrame.key === 'case:' + c.id && (mapMode === 'case' || mapMode === 'split')) {
      mapCalculation = calculateValuation(c.objectData, c.analogs, c.objectData.tradeAdjustment);
      mapFrame.instance.update(mapData());
    } else render();
    toast('Аналог и поправки обновлены');
  };
}

function openImportEgrnModal() {
  const dialog = document.getElementById('modal-dialog');
  const c = getActiveCase();
  if (!c) return;

  let parsed = null;
  let ocrStatus = null; // { stage, pct } | null
  let cameraStream = null;
  let cameraOpen = false;
  let cameraError = '';
  let incomingLabel = 'Новый документ';
  let conflictChoices = {};

  const refreshConflicts = () => {
    conflictChoices = {};
    if (!parsed?.ok || !parsed?.data) return;
    const conflicts = detectDocumentConflicts(c.objectData, parsed.data, {
      existingSource: 'Текущие данные дела',
      incomingSource: incomingLabel,
    });
    for (const cf of conflicts) {
      conflictChoices[cf.field] = '';
    }
  };

  const stopCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach(t => {
        try { t.stop(); } catch { /* ignore */ }
      });
      cameraStream = null;
    }
    cameraOpen = false;
  };

  dialog.classList.add('modal-add-analog');
  dialog.addEventListener('close', () => {
    stopCamera();
    dialog.classList.remove('modal-add-analog');
  }, { once: true });

  const processIncomingFile = async file => {
    if (!file) return;
    stopCamera();
    ocrStatus = { stage: `Чтение ${file.name || 'снимка'}…`, pct: 6 };
    renderModal();
    try {
      incomingLabel = file.name || parsed?.sourceFormat || 'Загруженный файл';
      parsed = await parseEgrnFile(file, file.name || 'photo.jpg', {
        onProgress: info => {
          ocrStatus = info;
          renderModal();
        },
      });
      if (parsed?.sourceFormat) incomingLabel = `${file.name || 'файл'} (${parsed.sourceFormat})`;
      refreshConflicts();
    } catch (err) {
      parsed = { ok: false, data: {}, fieldsCount: 0, error: `Ошибка чтения файла: ${err.message}` };
    } finally {
      ocrStatus = null;
    }
    renderModal();
  };

  const startLiveCamera = async () => {
    cameraError = '';
    if (!navigator.mediaDevices?.getUserMedia) {
      // На устройствах без getUserMedia — фолбэк на системную камеру/файл
      dialog.querySelector('#egrn-camera-input')?.click();
      return;
    }
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      cameraOpen = true;
      renderModal();
      const video = dialog.querySelector('#live-camera-video');
      if (video && cameraStream) {
        video.srcObject = cameraStream;
        await video.play().catch(() => {});
      }
    } catch (err) {
      stopCamera();
      cameraError = err?.name === 'NotAllowedError'
        ? 'Доступ к камере запрещён в браузере. Разрешите камеру или выберите фото файлом.'
        : 'Камера не найдена или занята другим приложением. Можно выбрать фото файлом.';
      renderModal();
    }
  };

  const renderModal = () => {
    const d = parsed?.data || {};
    const rows = [
      d.cadastralNumber && ['Кадастровый номер', d.cadastralNumber],
      d.address && ['Адрес', d.address],
      d.rooms && ['Комнат', String(d.rooms)],
      d.area && ['Общая площадь', `${d.area} м²`],
      d.livingArea && ['Жилая площадь', `${d.livingArea} м²`],
      d.kitchenArea && ['Кухня', `${d.kitchenArea} м²`],
      d.floor && ['Этаж', d.totalFloors ? `${d.floor} / ${d.totalFloors}` : String(d.floor)],
      !d.floor && d.totalFloors && ['Этажность дома', String(d.totalFloors)],
      d.buildYear && ['Год постройки', String(d.buildYear)],
      d.wallMaterial && ['Материал стен', d.wallMaterial],
      d.finish && ['Отделка', d.finish],
      d.balcony && ['Балкон / лоджия', d.balcony === 'да' ? 'Есть' : 'Нет'],
      d.bathroom && ['Санузел', d.bathroom],
      d.ceilingHeight && ['Высота потолков', `${d.ceilingHeight} м`],
      d.egrnDate && ['Дата документа', d.egrnDate],
      d.client && ['Заказчик / собственник', d.client],
      d.shares?.length && ['Доли собственности', d.shares.map(s => `${s.holder} (${s.num}/${s.den})`).join('; ')],
      d.basisDoc && ['Документ-основание', d.basisDoc],
      d.encumbrances && ['Обременения', d.encumbrances],
      d.purpose && ['Цель оценки', d.purpose],
    ].filter(Boolean);

    dialog.innerHTML = `
      <div class="modal-header">
        <div>
          <h3>Импорт данных объекта</h3>
          <p style="font-size: 15px; color: var(--text-muted); margin-top: 3px;">
            ЕГРН · Техпаспорт БТИ · Договор / ДДУ · Заявка клиента · Скриншот (Ctrl+V)
          </p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="modal-close" aria-label="Закрыть">${CLOSE_ICON_SVG}</button>
      </div>
      <div class="modal-form" style="gap: 14px;">
        <div class="form-group highlighted">
          <label>Выберите способ загрузки</label>
          <div class="add-analog-quick-import" style="margin-top: 4px;">
            <button type="button" class="btn btn-secondary" id="btn-egrn-choose-file">
              ${icon('upload')} Выбрать файл
            </button>
            <button type="button" class="btn btn-secondary" id="btn-egrn-camera">
              ${icon('camera')} Сфотографировать
            </button>
            <button type="button" class="btn btn-secondary" id="btn-egrn-clipboard">
              ${icon('clipboard')} Из буфера
            </button>
            <input type="file" id="egrn-file-input" accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,.xml,.zip,.txt,image/*,application/pdf,application/zip,text/xml,application/xml,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden>
            <input type="file" id="egrn-camera-input" accept="image/*" capture="environment" hidden>
          </div>
          ${cameraError ? `<div style="margin-top: 8px; color: #b45309; font-size: 14.5px; font-weight: 500;">${escAttr(cameraError)}</div>` : ''}
        </div>

        ${cameraOpen ? `
          <div class="live-camera-box">
            <video id="live-camera-video" autoplay playsinline muted></video>
            <div class="live-camera-actions">
              <button type="button" class="btn btn-primary" id="btn-capture-shot">${icon('camera')} Сделать снимок</button>
              <button type="button" class="btn btn-secondary" id="btn-cancel-camera">Закрыть камеру</button>
            </div>
          </div>
        ` : ''}

        ${ocrStatus ? `
          <div style="background: var(--primary-light); border: 1px solid var(--primary-border); border-radius: 10px; padding: 12px 14px; font-size: 15px; color: var(--text-dark);">
            <div style="display: flex; justify-content: space-between; margin-bottom: 6px; font-weight: 600;">
              <span>${escAttr(ocrStatus.stage)}</span>
              <span>${ocrStatus.pct}%</span>
            </div>
            <div style="height: 6px; border-radius: 999px; background: var(--border); overflow: hidden;">
              <div style="height: 100%; width: ${ocrStatus.pct}%; background: #2563eb; transition: width 0.2s ease;"></div>
            </div>
          </div>
        ` : ''}

        <div class="form-group">
          <label>Текст документа, заявки или ссылка (можно вставить Ctrl+V)</label>
          <textarea id="egrn-text-input" rows="4" placeholder="Вставьте текст из ЕГРН, техпаспорта БТИ, договора купли-продажи, сообщения клиента из WhatsApp/Telegram или ссылку...">${escAttr(parsed?.rawText || '')}</textarea>
          <button type="button" class="btn btn-secondary" id="btn-parse-egrn-text" style="align-self: flex-start; margin-top: 6px;">
            Распознать текст
          </button>
        </div>

        ${parsed && !ocrStatus ? (rows.length ? (() => {
          const conflicts = detectDocumentConflicts(c.objectData, d, {
            existingSource: 'Текущие данные дела',
            incomingSource: incomingLabel,
          });
          return `
            <div style="background: var(--bg-subtle, #f8fafc); border: 1px solid var(--primary-border); border-radius: 10px; padding: 14px 16px; font-size: 15.5px;">
              <div style="font-weight: 700; color: var(--primary); margin-bottom: 8px;">
                Распознано полей: ${rows.length} (${escAttr(parsed.sourceFormat || (parsed.format === 'xml' ? 'XML' : 'текст'))})
              </div>
              <div style="display: grid; gap: 6px;">
                ${rows.map(([k, v]) => `<div><span style="color: var(--text-muted);">${escAttr(k)}:</span> <b>${escAttr(v)}</b></div>`).join('')}
              </div>
            </div>
            ${conflicts.length ? `
              <div class="egrn-conflicts-box" role="alert">
                <div style="font-weight: 700; margin-bottom: 6px;">
                  Выберите верные значения · ${conflicts.length}
                </div>
                ${conflicts.map(cf => {
                  const chosen = conflictChoices[cf.field];
                  return `
                    <div class="egrn-conflict-item">
                      <div><b>${escAttr(cf.label)}</b></div>
                      <div class="egrn-conflict-options">
                        <label class="egrn-conflict-opt">
                          <input type="radio" name="egrn-cf-${escAttr(cf.field)}" data-conflict-field="${escAttr(cf.field)}" value="existing" ${chosen === 'existing' ? 'checked' : ''}>
                          <span>${escAttr(cf.existingSource)}: <b>${escAttr(String(cf.existingValue))}</b></span>
                        </label>
                        <label class="egrn-conflict-opt">
                          <input type="radio" name="egrn-cf-${escAttr(cf.field)}" data-conflict-field="${escAttr(cf.field)}" value="incoming" ${chosen === 'incoming' ? 'checked' : ''}>
                          <span>${escAttr(cf.incomingSource)}: <b>${escAttr(String(cf.incomingValue))}</b></span>
                        </label>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : ''}
          `;
        })() : `
          <div style="background: var(--amber-light); border: 1px solid var(--amber-border); border-radius: 10px; padding: 12px 14px; font-size: 15px; color: var(--text-dark);">
            ${escAttr(parsed.error || 'Не удалось распознать данные. Попробуйте другой файл или вставьте текст вручную.')}
          </div>
        `) : ''}

        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" id="modal-cancel">Отмена</button>
          <button type="button" class="btn btn-primary" id="btn-apply-egrn" ${!rows.length || ocrStatus || Object.values(conflictChoices).includes('') ? 'disabled' : ''}>
            Подставить в объект
          </button>
        </div>
      </div>
    `;

    if (typeof createIcons === 'function') createIcons({ icons, root: dialog });

    dialog.querySelector('#modal-close').onclick = () => dialog.close();
    dialog.querySelector('#modal-cancel').onclick = () => dialog.close();

    dialog.querySelector('#btn-egrn-choose-file')?.addEventListener('click', () => {
      dialog.querySelector('#egrn-file-input')?.click();
    });
    dialog.querySelector('#egrn-file-input').onchange = e => {
      const file = e.target.files?.[0];
      if (file) processIncomingFile(file);
    };
    dialog.querySelector('#btn-egrn-camera')?.addEventListener('click', startLiveCamera);
    dialog.querySelector('#egrn-camera-input').onchange = e => {
      const file = e.target.files?.[0];
      if (file) processIncomingFile(file);
    };

    dialog.querySelector('#btn-cancel-camera')?.addEventListener('click', () => {
      stopCamera();
      renderModal();
    });
    dialog.querySelector('#btn-capture-shot')?.addEventListener('click', async () => {
      const video = dialog.querySelector('#live-camera-video');
      if (!video || !video.videoWidth) return;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d').drawImage(video, 0, 0);
      canvas.toBlob(blob => {
        if (!blob) return;
        processIncomingFile(new File([blob], 'camera_doc.jpg', { type: 'image/jpeg' }));
      }, 'image/jpeg', 0.92);
    });

    dialog.querySelector('#btn-egrn-clipboard')?.addEventListener('click', async () => {
      try {
        if (navigator.clipboard?.read) {
          try {
            const items = await navigator.clipboard.read();
            for (const item of items) {
              const imgType = item.types.find(t => t.startsWith('image/'));
              if (imgType) {
                const blob = await item.getType(imgType);
                await processIncomingFile(new File([blob], 'clipboard.png', { type: imgType }));
                return;
              }
            }
          } catch { /* fallback to readText */ }
        }
        if (navigator.clipboard?.readText) {
          const txt = await navigator.clipboard.readText();
          if (txt && txt.trim()) {
            incomingLabel = 'Буфер обмена';
            parsed = { ...parseEgrnDocument(txt), rawText: txt, sourceFormat: 'буфер обмена' };
            refreshConflicts();
            renderModal();
            return;
          }
        }
        dialog.querySelector('#egrn-text-input')?.focus();
        toast('Нажмите Ctrl+V, чтобы вставить текст или скриншот');
      } catch {
        dialog.querySelector('#egrn-text-input')?.focus();
        toast('Браузер ограничил доступ к буферу — нажмите Ctrl+V в поле ниже');
      }
    });

    dialog.querySelectorAll('[data-conflict-field]').forEach(radio => {
      radio.addEventListener('change', () => {
        conflictChoices[radio.dataset.conflictField] = radio.value;
        dialog.querySelector('#btn-apply-egrn').disabled = Object.values(conflictChoices).includes('');
      });
    });

    dialog.querySelector('#btn-parse-egrn-text').onclick = () => {
      const content = dialog.querySelector('#egrn-text-input').value;
      incomingLabel = 'Вставленный текст';
      parsed = { ...parseEgrnDocument(content), rawText: content, sourceFormat: 'текст' };
      refreshConflicts();
      renderModal();
    };
    dialog.querySelector('#btn-apply-egrn')?.addEventListener('click', () => {
      if (!parsed?.ok) return;
      const d = parsed.data;
      const o = c.objectData;
      const applied = applyDocumentFields(o, d, incomingLabel, conflictChoices, getActiveMember().name);
      cases = updateCase(cases, c);
      logActivityEvent({
        employeeId: currentProfile.employeeId,
        caseId: c.id,
        caseNumber: c.number,
        actionType: 'save_object',
        label: 'Импортированы данные объекта',
        details: `Заполнено полей: ${applied}`,
      });
      dialog.close();
      render();
      toast(`Подставлено полей: ${applied}`);
    });
  };

  const onImportPaste = e => {
    const items = [...(e.clipboardData?.items || [])];
    const imgItem = items.find(i => i.type.startsWith('image/'));
    if (imgItem) {
      e.preventDefault();
      const file = imgItem.getAsFile();
      if (file) processIncomingFile(file);
    }
  };
  dialog.addEventListener('paste', onImportPaste);
  dialog.addEventListener('close', () => dialog.removeEventListener('paste', onImportPaste), { once: true });

  renderModal();
  showEnhancedModal(dialog);
}

/**
 * Модальное окно редактирования периодических справочников «зелёной зоны» (обновление раз в 3–4 месяца)
 */
function openPeriodicRefsModal() {
  const dialog = document.getElementById('modal-dialog');
  const activeCase = getActiveCase();
  const activeCity = extractCityFromAddress(activeCase?.objectData?.address) || 'Тольятти';
  let refs = getPeriodicRefs();
  const cityList = [...new Set(['Тольятти', 'Самара', 'Сызрань', 'Новокуйбышевск', 'Жигулёвск', ...(activeCity ? [activeCity] : []), ...Object.keys(refs.cityOverviews || {})])];
  let selectedCity = cityList.includes(activeCity) ? activeCity : 'Тольятти';

  const renderModal = () => {
    const overviewVal = refs.cityOverviews?.[selectedCity] || '';
    dialog.innerHTML = `
      <div class="modal-header">
        <div>
          <h3>Справочники отчёта (зелёная зона)</h3>
          <p style="font-size: 13px; color: var(--text-muted); margin-top: 2px;">
            Общие данные для дел без сохранённой копии справочников
          </p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="modal-close" aria-label="Закрыть">${CLOSE_ICON_SVG}</button>
      </div>
      <form id="form-periodic-refs" class="modal-form">
        <div class="form-group">
          <label>Период макроэкономического обзора РФ (Раздел 9.1.1)</label>
          <input type="text" name="macroPeriod" value="${escAttr(refs.macroPeriod)}" placeholder="в июле 2026 года" required>
        </div>
        <div class="form-group">
          <label>Полис страхования ответственности ООО «РусОценка» (Таблица 3.3)</label>
          <textarea name="companyPolicy" rows="3" required>${escAttr(refs.companyPolicy)}</textarea>
        </div>
        <div class="form-group">
          <label>Актуальная ссылка на статистику корректировок statrielt.ru</label>
          <input type="url" name="statrieltUrl" value="${escAttr(refs.statrieltUrl)}" placeholder="https://statrielt.ru/..." required>
        </div>
        <div class="form-group highlighted">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 6px;">
            <label style="margin: 0;">Обзор рынка города (Раздел 9.3)</label>
            <select id="periodic-city-select" style="width: auto; padding: 4px 10px; font-size: 13.5px;">
              ${cityList.map(city => `<option value="${escAttr(city)}" ${city === selectedCity ? 'selected' : ''}>${escAttr(city)}</option>`).join('')}
            </select>
          </div>
          <textarea name="cityOverview" rows="4" placeholder="Оставьте пустым для Тольятти, чтобы сохранить полный текст из мастер-шаблона">${escAttr(overviewVal)}</textarea>
          <small style="color: var(--text-muted); font-size: 12.5px; margin-top: 4px; display: block;">
            Для нетольяттинских дел заголовок и вводный обзор Раздела 9.3 автоматически подстраиваются под город объекта.
          </small>
        </div>
        <div class="modal-actions" style="justify-content: space-between;">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-reset-periodic">Сбросить к стандарту</button>
          <div style="display: flex; gap: 8px;">
            <button type="button" class="btn btn-secondary" id="modal-cancel">Отмена</button>
            <button type="submit" class="btn btn-primary">Сохранить справочники</button>
          </div>
        </div>
      </form>
    `;

    dialog.querySelector('#modal-close').onclick = () => dialog.close();
    dialog.querySelector('#modal-cancel').onclick = () => dialog.close();
    dialog.querySelector('#periodic-city-select').onchange = e => {
      const form = dialog.querySelector('#form-periodic-refs');
      refs = {
        ...refs,
        macroPeriod: form.querySelector('[name="macroPeriod"]').value,
        companyPolicy: form.querySelector('[name="companyPolicy"]').value,
        statrieltUrl: form.querySelector('[name="statrieltUrl"]').value,
        cityOverviews: {
          ...refs.cityOverviews,
          [selectedCity]: form.querySelector('[name="cityOverview"]').value,
        },
      };
      selectedCity = e.target.value;
      renderModal();
    };
    dialog.querySelector('#btn-reset-periodic').onclick = () => {
      if (confirm('Сбросить периодические справочники зелёной зоны к исходным значениям шаблона?')) {
        refs = resetPeriodicRefs();
        renderModal();
        toast('Справочники зелёной зоны сброшены');
      }
    };
    dialog.querySelector('#form-periodic-refs').onsubmit = e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      savePeriodicRefs({
        macroPeriod: String(fd.get('macroPeriod') || '').trim(),
        companyPolicy: String(fd.get('companyPolicy') || '').trim(),
        statrieltUrl: String(fd.get('statrieltUrl') || '').trim(),
        cityOverviews: {
          ...refs.cityOverviews,
          [selectedCity]: String(fd.get('cityOverview') || '').trim(),
        },
      });
      dialog.close();
      toast('Справочники зелёной зоны сохранены');
    };
  };

  renderModal();
  showEnhancedModal(dialog);
}

/**
 * Умный трекинг чистого активного времени (исключает простой при открытой вкладке)
 */
let trackedContext;
function syncWorkContext(now = Date.now()) {
  const focused = document.visibilityState === 'visible' && document.hasFocus();
  const caseId = currentView === 'case' ? activeCaseId : null;
  const viewingExamples = examples && ['control','productivity'].includes(currentView);
  const employeeId = currentProfile.employeeId;
  const prev = trackedContext;
  trackedContext = { employeeId, caseId, focused: focused && !viewingExamples, at: now };
  if (!prev?.focused || now <= prev.at || now - prev.at > 15000) return;
  const active = Math.max(0, Math.min(now, lastUserInteractionAt + 45000) - prev.at);
  recordTimeTick(prev.employeeId, true, active / 1000, prev.caseId);
  recordTimeTick(prev.employeeId, false, (now - prev.at - active) / 1000, prev.caseId);
}

function setupActivityTracker() {
  const markActive = () => {
    const now = Date.now();
    if (now - lastUserInteractionAt >= 45000) syncWorkContext(now);
    lastUserInteractionAt = now;
  };
  for (const evt of ['keydown', 'pointerdown', 'input', 'scroll', 'pointermove']) {
    window.addEventListener(evt, markActive, { passive: true });
  }
  for (const evt of ['focus','blur','pagehide','pageshow','visibilitychange']) {
    window.addEventListener(evt, () => {
      syncWorkContext();
      if (trackedContext.focused) markActive();
    });
  }
  setInterval(() => {
    syncWorkContext();
    const isWorking = trackedContext.focused && !isExample(trackedContext.caseId) && Date.now() - lastUserInteractionAt < 45000;
    const liveLabel = document.getElementById('sidebar-live-time');
    if (liveLabel) {
      const member = getActiveMember();
      const todayStr = toLocalDateStr(new Date());
      const store = getActivityStore();
      const todayTime = store.timeByDayEmp?.[todayStr]?.[member.id] || { activeSec: 0, idleSec: 0 };
      const roleText = currentProfile.role === 'manager' ? 'Руководитель' : 'Оценщик';
      liveLabel.textContent = `${roleText} · ${formatDurationShort(todayTime.activeSec)}${isWorking ? '' : ' (пауза)'}`;
    }
  }, 5000);
}

// Initial render & storage sync / error handling
window.addEventListener('rusocenka:cases-saved', event => {
  saveErrorMsg = null;
  lastSavedAt = event.detail?.at || new Date().toISOString();
  const badge = document.getElementById('save-status-badge');
  const text = document.getElementById('save-status-text');
  if (badge) {
    badge.classList.remove('save-error');
    badge.title = 'Все изменения автоматически сохраняются на этом устройстве';
  }
  if (text) {
    text.textContent = `Сохранено в ${formatSavedTime(lastSavedAt)}`;
  }
});

window.addEventListener('rusocenka:cases-save-error', event => {
  saveErrorMsg = event.detail?.message || 'Ошибка сохранения в хранилище браузера';
  const badge = document.getElementById('save-status-badge');
  const text = document.getElementById('save-status-text');
  if (badge) {
    badge.classList.add('save-error');
    badge.title = saveErrorMsg;
  }
  if (text) {
    text.textContent = 'Ошибка сохранения';
  }
  toast(`Ошибка сохранения: ${saveErrorMsg}`);
});

// Синхронизация между открытыми вкладками браузера (чтобы вкладки не перезаписывали друг друга)
window.addEventListener('storage', event => {
  if (!event.key) return;
  const watchedKeys = [
    STORAGE_KEYS.CASES,
    STORAGE_KEYS.PROFILE,
    STORAGE_KEYS.APPRAISER_PROFILES,
    STORAGE_KEYS.PERIODIC_REFS,
  ];
  if (!watchedKeys.includes(event.key)) return;
  cases = getStoredCases();
  currentProfile = getCurrentProfile();
  if (activeCaseId && !cases.some(c => c.id === activeCaseId)) {
    activeCaseId = cases[0] ? cases[0].id : null;
    setActiveCaseId(activeCaseId);
    if (!activeCaseId && currentView === 'case') {
      currentView = 'dashboard';
    }
  }
  render({ animate: false });
  toast('Данные синхронизированы с другой вкладкой');
});

setupActivityTracker();
render();
