import { createMapUI } from './ui.js';
import { addressBuilding, buildingAt, pointBuilding, matchesLandmark } from './building-match.js';
import { mapBinding } from './binding.js';
import { createMapMotion } from './motion.js';
import { loadGeography, createAddressSearch } from './gis.js';
import { analogId, buildPoints } from './points.js';
import { makeLocation, publicAddress, validCoordinates } from './location.js';
import { mapVersionIndex } from '../versions.js';
import { defaultFilters, filterPoints, densityPoints, districtSummary, renderFilters, renderSummary } from './analytics.js';
import { renderDetails, renderList, syncTable, prepareArchiveAnalog, confirmArchiveAnalog } from './case.js';
import { button, element, hint, renderLayers, renderLocationTool, renderAreaTool, renderPOI } from './tools.js';
import './analytics.css';
import './case.css';
import './tools.css';

const preferences = 'rosocenka_map_prefs_v1';
const sessions = new Map();

function initialState(id) {
  const saved = sessions.get(id);
  const state = {
    filters: defaultFilters(), area: null, camera: null, selectedId: null, heatmap: 'off', knownHeightsOnly:false,
    layers: id ? ['analog'] : ['analog', 'valuation', 'case'], surroundings: [],
    ...saved,
  };
  if (!saved) {
    try {
      const keys = JSON.parse(localStorage.getItem(preferences));
      if (Array.isArray(keys)) state.surroundings = keys.filter(k => typeof k === 'string').slice(0, 12);
    } catch { /* Работает и с отключённым локальным хранилищем. */ }
  }
  return state;
}

function sourceRow(c, point) {
  return point?.analogId != null ? c?.analogs.find(a => a.id === point.analogId) : c?.objectData;
}

export function createMap(host, initial, actions, { focusSubject = false } = {}) {
  const abort = new AbortController();
  const { signal } = abort;
  const search = createAddressSearch();
  const context = initial.activeCase?.id ?? null;
  const state = initialState(context);
  const cache = new Map();
  host.replaceChildren();
  const ui = createMapUI(host, emit);
  let data = initial;
  let geo, renderer, nearby, noticeTimer, searchTimer;
  let loading = true;
  let versions = [];
  let points = [];
  let subject = null;
  let current = [];
  let displayed = [];
  let selected = null;
  let density = [];
  let districts = [];
  let panel = '';
  let tool = '';
  let candidate = null;
  let searchPoint = null;
  let searchBuilding = null;
  let inspectedBuilding = null;
  let beforeLandmark = null;
  let group = null;
  let reportPending = false;
  const theme = new MutationObserver(paint);
  theme.observe(document.documentElement, { attributes:true, attributeFilter:['data-theme', 'data-font-family', 'data-font-size', 'data-contrast', 'data-density'] });

  function notify(message, found = false) {
    clearTimeout(noticeTimer);
    ui.announce(message, found);
    if (message) noticeTimer = setTimeout(() => ui.announce(''), 4300);
  }

  const hasPriceContext = () => Boolean(ui.summary.offsetWidth && ui.summary.offsetHeight);

  function paint() {
    if (signal.aborted) return;
    const camera = renderer?.getCamera() || state.camera;
    ui.update({
      mode: data.mode, hasObject: Boolean(subject), selectedId: state.selectedId,
      threeD: renderer?.threeD ?? Boolean(camera?.pitch), can3d: Boolean(renderer?.can3d), bearing: camera?.bearing || 0, pitch: camera?.pitch || 0,
      filterCount: Object.entries(state.filters).filter(([k, v]) => v !== defaultFilters()[k]).length,
      areaMode: state.area?.type || null, tool, panelName:panel, loading, count: current.length,
      listOpen: panel === 'list', detailsOpen: panel === 'details', toolsOpen: !!panel && !['list','details'].includes(panel),
    });
    renderer?.update({
      mode: data.mode, points: displayed, selectedId: state.selectedId, area: state.area, tool, padding:ui.getPadding(),
      occlusions:ui.getOcclusions?.(), focusedCard:panel==='details' && Boolean(selected?.coordinates),
      knownHeightsOnly:state.knownHeightsOnly, priceContext:hasPriceContext(),
      subjectBuilding:pointBuilding(geo, subject), selectedBuilding:pointBuilding(geo, selected),
      searchBuilding: tool === 'place' ? null : inspectedBuilding || searchBuilding,
      layers: state.surroundings, districtStats: districts, heatmap: state.heatmap, densityPoints: density,
      dark: document.documentElement.dataset.theme === 'dark', priceMode: state.filters.priceMode,
      searchPoint: tool === 'place' ? candidate?.coordinates || null : searchPoint,
    });
  }

  function table(reveal = false) {
    if (data.mode === 'split') syncTable(host.closest('.pm-workspace'), current, state.selectedId, {
      reveal, subject, priceMode:state.filters.priceMode,
    });
  }

  function detail() {
    const building = pointBuilding(geo, selected);
    const buildingLabel = building ? renderer?.buildingHeightLabel(building,state.knownHeightsOnly) || '' :
      geo && selected?.coordinates ? 'Адресная точка · контур не подтверждён' : '';
    const analogAddress = selected?.kind === 'analog' && selected.current
      ? sourceRow(data.activeCase,selected)?.address || '' : '';
    renderDetails(ui.details, { point:selected, subject, points:current, mode:data.mode, buildingLabel, analogAddress, emit });
  }

  function list() {
    const subset = group ? displayed.filter(p => group.has(p.id)) : current;
    const unplaced = subset.filter(p => !p.coordinates);
    const render = items => {
      renderList(ui.list, { points:items, selectedId:state.selectedId, subject, mode:group ? 'group' : data.mode, contextMode:data.mode, emit });
      if (group) ui.list.prepend(button('Вся выборка', () => { group = null; list(); }));
      else if (unplaced.length) {
        const only = items === unplaced;
        const label = only ? 'Все объекты · ' + subset.length : 'Без координат · ' + unplaced.length;
        ui.list.prepend(button(label, () => render(only ? subset : unplaced)));
      }
    };
    render(subset);
  }

  function selectVisible() {
    const source = points.filter(p => {
      if (p === subject) return true;
      if (context && !p.current && p.kind === 'analog') return state.layers.includes('archive');
      return state.layers.includes(p.kind);
    });
    const area = state.area?.type === 'polygon' && state.area.vertices.length < 3 ? null : state.area;
    current = filterPoints(source, state.filters, area);
    // Объект-ориентир остаётся на плане даже вне выбранного района, но не попадает в счётчик.
    displayed = subject && !current.includes(subject) ? [subject, ...current] : current;
    selected = displayed.find(p => p.id === state.selectedId) || null;
    if (!selected && !loading) {
      state.selectedId = null;
      if (panel === 'details' || tool === 'place') { panel = ''; tool = ''; }
    }
    const names = geo?.districts.map(d => d.properties.name) || [];
    districts = districtSummary(current, state.filters.priceMode, names);
    density = state.heatmap === 'density' ? densityPoints(current) : [];
    renderSummary(ui.summary, { points:current, filters:state.filters, districtStats:districts, heatmap:state.heatmap });
    if (panel === 'details') detail();
    if (panel === 'list') list();
    table();
    paint();
  }

  function rebuild() {
    points = buildPoints({ cases:data.cases, activeCaseId:context, geo, versions, calculation:data.calculation, cache });
    subject = points.find(p => p.kind === 'subject') || null;
    selectVisible();
  }

  function leaveTool(next = '') {
    if (next !== 'building') inspectedBuilding = null;
    if (next !== 'polygon' && tool === 'polygon' && state.area?.vertices?.length < 3) state.area = null;
    tool = '';
    candidate = null;
  }

  function openTools(name, title) {
    leaveTool(name);
    panel = name;
    ui.tools.replaceChildren();
    ui.showTools(true, title);
    paint();
  }

  function closePanel() {
    leaveTool();
    panel = ''; group = null;
    paint();
  }

  function highlight(point, reveal = false) {
    search.cancel();
    clearTimeout(searchTimer);
    ui.input.value = '';
    ui.results.replaceChildren();
    ui.showResults(false);
    notify('');
    selected = point;
    state.selectedId = point.id;
    searchPoint = null;
    searchBuilding = null;
    table(reveal);
  }

  // In the split workspace the list is the accessible counterpart of the
  // markers. A selection is not a request to edit the case, or to fly away.
  function selectSplit(id, reveal = false) {
    const point = displayed.find(p => p.id === id);
    if (!point) return;
    if (data.mode !== 'split' || !point.current || point.kind !== 'analog') return choose(id);
    // A pin editor or a nearby-place card belongs to its original target.
    // Selecting another row must never retarget an outstanding confirmation.
    if (['details','list','place','nearby','building','poi'].includes(panel)) closePanel();
    highlight(point, reveal);
    paint();
    if (!point.coordinates) notify('Точный дом не определён. Откройте карточку, чтобы указать его вручную.');
  }

  function aim(coordinates, zoom = 17, animate = true) {
    beforeLandmark = null;
    if (coordinates && renderer) renderer.setCamera({ center: coordinates, zoom }, { animate, padding:ui.getPadding() });
  }

  function choose(id, animate = true) {
    const point = displayed.find(p => p.id === id);
    if (!point) return;
    closePanel();
    highlight(point,true);
    panel = 'details';
    detail();
    paint();
    if (point.coordinates) aim(point.coordinates, Math.max(renderer?.getCamera()?.zoom || 0, 16.8), animate);
    // For an unplaced point the detailed card already offers manual placement.
    // Do not cover it with a second, transient instruction on narrow screens.
  }

  function overview(animate = true) {
    if (!renderer) return;
    beforeLandmark = null;
    // The municipal boundary, an outlying offer or a filter must never set
    // the opening view. A case has its own explicit "show all" command.
    const coords = context ? displayed.map(p => p.coordinates).filter(Boolean) : [];
    if (coords.length) renderer.fit(coords, { padding:ui.getPadding(), maxZoom:17, animate });
    else renderer.showCity({animate});
  }

  function home() {
    if (subject) choose(subject.id);
    else {
      closePanel();
      state.selectedId = null;
      selected = null;
      ui.input.value = '';
      searchFor('');
      overview();
    }
  }

  function setSurroundings(keys) {
    state.surroundings = keys;
    try { localStorage.setItem(preferences, JSON.stringify(keys)); } catch { /* Настройка останется в сеансе. */ }
    paint();
  }

  function layers() {
    openTools('layers','Слои');
    renderLayers(ui.tools, {
      currentCase:context, active:state.layers, categories:nearby?.categories || [], surroundings:state.surroundings,
      heatmap:state.heatmap, knownHeightsOnly:state.knownHeightsOnly, can3d:renderer?.can3d, priceMode:state.filters.priceMode,
    }, {
      layers: keys => { state.layers = keys; selectVisible(); },
      heatmap: type => { state.heatmap = type; selectVisible(); },
      priceMode: type => { state.filters = { ...state.filters, priceMode:type }; selectVisible(); },
      surroundings: setSurroundings,
      knownHeightsOnly(value) { state.knownHeightsOnly = value; paint(); },
    });
  }

  function filters() {
    openTools('filters','Фильтры');
    renderFilters(ui.tools, {
      filters:state.filters, points,
      apply(next) { state.filters = next; selectVisible(); },
      close: closePanel,
    });
  }

  function drawArea(area) {
    state.area = area;
    tool = area.type;
    renderAreaTool(ui.tools, area, {
      apply(next) {
        if (next.type !== 'radius') return drawArea(next);
        // Не заменяем активный input: иначе Enter → blur → change вызывает повторную замену.
        if (tool !== 'radius' || state.area?.meters === next.meters) return;
        state.area = next;
        selectVisible();
      },
      finish:closePanel, clear:resetArea,
      addCenter:() => tap(renderer.getAnchor()),
    });
    selectVisible();
  }

  function startArea(type) {
    const radius = type === 'radius';
    openTools(type, radius ? 'Радиус' : 'Контур');
    const center = selected?.coordinates || subject?.coordinates || renderer.getAnchor();
    drawArea(state.area?.type === type ? state.area : radius ?
      { type, center, meters:1000 } : { type, vertices:[] });
    if (radius) aim(state.area.center, Math.min(16, 14 - Math.log2(state.area.meters / 1000)));
  }

  function resetArea() {
    state.area = null;
    closePanel();
    selectVisible();
  }

  function saveLocation(pos) {
    if (!selected?.current || !data.activeCase) return;
    if (pos && (!validCoordinates(pos.coordinates, geo.meta.bbox) || !geo.districtAt(pos.coordinates))) {
      notify('Укажите точку в границах городского округа Тольятти.');
      return;
    }
    const point = selected;
    const saved = actions.save(context, c => {
      const row = sourceRow(c, point);
      if (!row || publicAddress(row.address) !== point.address) return false;
      if (pos) {
        const source = pos.source || (pos.precision === 'house' ? 'OpenStreetMap' : 'Отмечено вручную');
        row.mapLocation = makeLocation(row.address, pos.coordinates, { source, precision:pos.precision });
      } else delete row.mapLocation;
    }, 'location');
    if (!saved) return notify('Положение не сохранено. Проверьте адрес и свободное место.');
    closePanel();
    choose(point.id);
    actions.notify(pos ? 'Положение сохранено' : 'Ручная привязка снята');
  }

  function locationTool() {
    const point = selected;
    const commit = pos => {
      if (!signal.aborted && tool === 'place' && selected?.id === point.id) saveLocation(pos);
    };
    renderLocationTool(ui.tools, { point, candidate, onSave:commit, onReset:() => commit(null), close:closePanel });
    paint();
  }

  function place(id) {
    const target = id ? displayed.find(p => p.id === id) : selected?.current ? selected : subject;
    if (!target?.current) return notify('Точки можно менять только у объектов текущего дела в Тольятти.');
    openTools('place', 'Положение на карте');
    highlight(target);
    tool = 'place';
    candidate = target.coordinates ? { coordinates:target.coordinates, source:target.coordSource, precision:target.precision } : null;
    locationTool();
    if (candidate) aim(candidate.coordinates);
    else { ui.input.value = target.address; searchFor(target.address); }
  }

  function tap(coordinates) {
    if (tool === 'place') {
      if (!geo.districtAt(coordinates)) return notify('Выберите место внутри городского округа Тольятти.');
      candidate = { coordinates, precision:'manual' };
      locationTool();
    } else if (tool === 'radius') drawArea({ ...state.area, center:coordinates });
    else if (tool === 'polygon') drawArea({ ...state.area, vertices:[...state.area.vertices, coordinates] });
    else {
      closePanel();
      searchPoint = null;
      searchBuilding = null;
      state.selectedId = null;
      selected = null;
      table();
      paint();
    }
  }

  function searchFor(query) {
    clearTimeout(searchTimer);
    search.cancel();
    ui.results.replaceChildren();
    ui.showResults(false);
    if (!query) { searchPoint = null; searchBuilding = null; paint(); return; }
    searchTimer = setTimeout(async () => {
      try {
        const results = await search.search(publicAddress(query), {limit:9});
        if (signal.aborted || query !== ui.input.value.trim()) return;
        const buttons = [];
        const landmark = renderer?.landmark;
        if (landmark && tool !== 'place' && matchesLandmark(query, landmark.name)) {
          // The named landmark is an explicit search destination, never a
          // default camera, a layer shortcut or a candidate case address.
          const show = button('', () => {
            beforeLandmark ??= {...renderer.getCamera(),anchor:renderer.getAnchor()};
            closePanel();
            ui.input.value = landmark.name;
            ui.showResults(false);
            state.selectedId = null;
            selected = searchPoint = null;
            searchBuilding = buildingAt(geo, landmark.coordinates);
            table();
            paint();
            const pose = renderer.landmark;
            renderer.setCamera(pose, {padding:ui.getPadding()});
            notify(landmark.name + ' · Тольятти');
          });
          show.className = 'pm-result-item';
          show.append(element('strong',landmark.name),element('span','Достопримечательность · Автозаводский район'));
          buttons.push(show);
        }
        for (const result of results) {
          const exact = result.precision === 'house';
          if (!result.district && !geo?.districtAt(result.coordinates)) continue;
          const resultButton = button('', () => {
            ui.showAddress(result);
            ui.showResults(false);
            if (tool === 'place') {
              candidate = exact ? result : null;
              locationTool();
            } else {
              closePanel();
              state.selectedId = null;
              selected = null;
              table();
              searchPoint = exact ? result.coordinates : null;
              searchBuilding = addressBuilding(geo,result);
            }
            paint();
            aim(result.coordinates, exact ? 17.7 : 14);
            const warning = exact && tool !== 'place' && !searchBuilding ? ' · адресная точка без подтверждённого контура' : '';
            notify(result.variant ? 'Сверьте здание на карте · ' + result.variant :
              exact ? 'Дом найден · ' + result.address + warning : 'Показана улица. Уточните дом или поставьте точку вручную.',
              exact && !warning && !result.variant);
          });
          resultButton.className = 'pm-result-item';
          resultButton.append(element('strong',result.address), element('span', [exact ? 'Дом' : 'Примерно · улица',result.district, result.variant].filter(Boolean).join(' · ')));
          buttons.push(resultButton);
        }
        ui.results.replaceChildren(...(buttons.length ? buttons : [hint('В Тольятти ничего не найдено. Проверьте улицу и номер дома.')]));
        ui.showResults(true);
      } catch (error) {
        if (error?.name !== 'AbortError' && !signal.aborted) notify('Локальный поиск пока недоступен. Откройте список объектов.');
      }
    }, 140);
  }

  function showGroup(ids) {
    const idsSet = new Set(ids);
    const members = displayed.filter(p => idsSet.has(p.id) && p.coordinates);
    if (!members.length) return;
    if (members.length === 1) return selectSplit(members[0].id,true);
    const first = members[0].coordinates;
    const oneHouse = members.every(p => Math.abs(p.coordinates[0] - first[0]) < 0.00004 && Math.abs(p.coordinates[1] - first[1]) < 0.00004);
    closePanel();
    if (oneHouse || renderer.getCamera().zoom >= 18) {
      panel = 'list';
      group = idsSet;
      list();
      paint();
      aim(first, Math.max(17, renderer.getCamera().zoom));
    } else renderer.fit(members.map(p => p.coordinates), { padding:ui.getPadding(), maxZoom:18.3 });
  }

  async function copyAnalog(id) {
    const point = current.find(p => p.id === id);
    if (!point || point.current || point.kind !== 'analog' || !subject) return;
    const origin = data.cases.find(c => c.id === point.caseId);
    const row = sourceRow(origin, point);
    if (!origin || !row) return;
    const result = prepareArchiveAnalog(row, origin, data.activeCase, {local:true});
    if (result.duplicate || !result.analog) return notify(result.warnings.join(' ') || 'Этот аналог уже есть в деле.');
    if (!await confirmArchiveAnalog(result) || signal.aborted) return;
    const saved = actions.save(context, c => {
      const check = prepareArchiveAnalog(row, origin, c, {local:true});
      if (check.duplicate || !check.analog) return false;
      c.analogs.push(result.analog);
    }, 'copy');
    if (!saved) return notify('Не удалось добавить аналог. Проверьте дубли и доступное место.');
    if (!state.layers.includes('analog')) { state.layers.push('analog'); selectVisible(); }
    const key = analogId(context, result.analog.id);
    closePanel();
    choose(key);
    actions.notify('Аналог добавлен. Включение в расчёт — отдельно.');
  }

  function surroundings(id) {
    const point = displayed.find(p => p.id === id);
    if (!nearby || !point?.coordinates) return notify('Нет данных об окружении.');
    openTools('nearby','Окружение');
    const editable = point.kind === 'subject';
    nearby.renderNearby(ui.tools, {
      geo, point, layers:state.surroundings, caseRevision:data.activeCase?.updatedAt, description:editable ? data.activeCase.objectData.envDesc || '' : '',
      apply:editable ? text => {
        if (!actions.save(context, c => { c.objectData.envDesc = text; }, 'environment')) {
          notify('Не удалось сохранить описание.');
          return false;
        }
        actions.notify('Описание местоположения сохранено в деле');
        closePanel();
        return true;
      } : null,
      close:closePanel, onLayers:setSurroundings,
      onLocate(coords) { if (geo.districtAt(coords)) { searchPoint = coords; searchBuilding = null; paint(); aim(coords,16.7); } },
    });
    if (renderer) aim(point.coordinates, Math.max(15,renderer.getCamera().zoom));
  }

  async function report() {
    if (reportPending || !context || !subject) return notify('Откройте дело с объектом в Тольятти.');
    if (!subject.coordinates) return notify('Сначала укажите положение объекта.');
    reportPending = true;
    try {
      const [{ openReportMap }, binding] = await Promise.all([import('./report-map.js'), mapBinding(data.activeCase)]);
      if (signal.aborted) return;
      await openReportMap({
        geo, caseId:context, mapBinding:binding, points:points.filter(p => p.current), subject, camera:renderer.getCamera(),
        onSaved:() => actions.notify('Карта добавлена в раздел 8.2 отчёта'), notify:actions.notify,
      });
    } catch { notify('Не удалось открыть карту для отчёта. Проверьте доступность хранилища.'); }
    finally { reportPending = false; }
  }

  function changeProjection() {
    if (!renderer.can3d) return notify('3D недоступно. План работает в 2D.');
    // Tilt the current view, regardless of search, selected point or zoom.
    // Do not call choose(), fit(), or closePanel() as side effects.
    ui.update({threeD:renderer.toggleProjection() > 0});
  }

  function showBuilding(feature) {
    if (!feature) return;
    const label = renderer.buildingHeightLabel(feature,state.knownHeightsOnly);
    inspectedBuilding = feature;
    openTools('building','Здание');
    renderPOI(ui.tools,feature,geo,label);
  }

  function emit(type, payload) {
    if (signal.aborted) return;
    // При медленной загрузке геоданных локальный список готовим только по запросу.
    if (loading && !points.length && (type === 'list' || type === 'filters')) rebuild();
    switch (type) {
      case 'back': return actions.back();
      case 'openCase': return actions.openCase(payload);
      case 'editAnalog': return actions.editAnalog(payload);
      case 'toggleAnalog': return actions.toggle(payload.id, payload.selected);
      case 'copyAnalog': return copyAnalog(payload);
      case 'point': return choose(payload);
      case 'mapPoint': return selectSplit(payload,true);
      case 'nearby': return surroundings(payload);
      case 'search': return searchFor(payload);
      case 'clearSearch': return searchFor('');
      case 'list':
        if (panel === 'list') return closePanel();
        closePanel(); panel = 'list'; list(); paint(); return;
      case 'closeDetails':
      case 'closeTools': return closePanel();
      case 'filters': return panel === 'filters' ? closePanel() : filters();
      case 'layers': return panel === 'layers' ? closePanel() : layers();
      case 'resetArea': return resetArea();
      case 'fallback':
        notify(payload || 'Аппаратное ускорение недоступно. Работаем в 2D.');
        ui.update({ can3d:false, threeD:false });
        if (panel === 'layers') layers();
        return;
      case 'occlusions':
        renderer?.update({occlusions:ui.getOcclusions?.()});
        return;
      case 'moveend':
        state.camera = payload;
        if (beforeLandmark && renderer?.landmark) {
          const [x,y] = renderer.project(renderer.landmark.coordinates);
          if (payload.zoom < 15 || x < 0 || y < 0 || x > ui.viewport.clientWidth || y > ui.viewport.clientHeight) {
            beforeLandmark = null;
          }
        }
        ui.update({ threeD:payload.pitch > 0, bearing:payload.bearing, pitch:payload.pitch, can3d:Boolean(renderer?.can3d) });
        return;
    }
    if (!renderer || !geo) return notify(loading ? 'Данные карты загружаются…' : 'Геоданные недоступны. Откройте список объектов.');
    switch (type) {
      case 'place': return place(payload);
      case 'report': return report();
      case 'home': return home();
      case 'overview': return overview();
      case 'building': return showBuilding(payload);
      case 'cluster': return showGroup(payload);
      case 'tap': return tap(payload);
      case 'poi':
        openTools('poi','На карте');
        renderPOI(ui.tools, payload, geo);
        if (payload.geometry?.type === 'Point') aim(payload.geometry.coordinates, renderer.getCamera().zoom);
        return;
      case 'radius':
      case 'polygon': return startArea(type);
      case 'vertex':
        if (state.area?.type === 'polygon' && state.area.vertices[payload.index]) {
          state.area.vertices[payload.index] = payload.coordinates;
          selectVisible();
        }
        return;
      case 'bounds':
        closePanel();
        state.area = { type:'bounds', bounds:renderer.getBounds(), vertices:renderer.getCorners() };
        selectVisible();
        return;
      case 'toggle3d': return changeProjection();
      case 'north': return renderer.setCamera({ bearing:0 });
      case 'zoomIn':
      case 'zoomOut': return renderer.setCamera({ zoom:renderer.getCamera().zoom + (type === 'zoomIn' ? 1 : -1) });
    }
  }

  function escape() {
    if (reportPending || document.querySelector('dialog[open]')) return false;
    if (panel) { closePanel(); return true; }
    if (searchPoint || ui.input.value) {
      ui.input.value = '';
      searchFor('');
      return true;
    }
    return false;
  }

  async function load() {
    if (loading && renderer) return;
    loading = true;
    paint();
    const versionTask = mapVersionIndex().catch(() => []);
    try {
      const [geography, engine, extra, records] = await Promise.all([
        loadGeography({signal}), import('./renderer.js'), import('./nearby.js'), versionTask,
      ]);
      if (signal.aborted) return;
      versions = records;
      geo = geography;
      nearby = extra;
      renderer = engine.createRenderer(ui.viewport, {
        geo, camera:state.camera ?? undefined, readPadding:ui.getPadding, readPriceContext:hasPriceContext,
        compass:ui.compass, readOcclusions:ui.getOcclusions,
        onOrientation:(bearing,pitch)=>ui.update({bearing,pitch}),
        emit:(type,payload) => emit(type === 'point' ? 'mapPoint' : type,payload),
      });
      loading = false;
      rebuild();
      if (!state.camera || focusSubject) overview(false);
      if (focusSubject && subject) choose(subject.id, false);
      if (context && !subject) notify('Карта доступна только для городского округа Тольятти.');
      if (panel === 'layers') layers();
      if (ui.input.value) searchFor(ui.input.value.trim());
    } catch (error) {
      if (signal.aborted) return;
      loading = false;
      renderer?.destroy();
      renderer = null;
      versions = await versionTask;
      if (signal.aborted) return;
      rebuild();
      const retry = button('Повторить загрузку', () => { ui.viewport.replaceChildren(); load(); });
      const fallback = element('div','','pm-retry');
      fallback.append(hint('План не загрузился. Дела по-прежнему доступны в списке.'), retry);
      ui.viewport.replaceChildren(fallback);
      if (!panel) emit('list');
    }
  }

  const motion = createMapMotion(ui.root, { onEscape:escape });
  load();

  return {
    home,
    selectAnalog(id) { selectSplit(analogId(context,id)); },
    openAnalog(id) { choose(analogId(context,id)); },
    update(next) {
      data = next;
      rebuild();
      renderer?.resize();
    },
    destroy() {
      if (signal.aborted) return;
      // A deliberately opened landmark is an excursion, not a startup view.
      // Capture the useful centre before the panel disappears: it may be a
      // phone sheet now and a wide desktop list when this case is reopened.
      if (renderer) state.camera = beforeLandmark || {...renderer.getCamera(),anchor:renderer.getAnchor()};
      closePanel();
      sessions.delete(context);
      sessions.set(context, state);
      if (sessions.size > 12) sessions.delete(sessions.keys().next().value);
      abort.abort();
      clearTimeout(noticeTimer);
      clearTimeout(searchTimer);
      search.cancel();
      theme.disconnect();
      motion?.destroy();
      renderer?.destroy();
      ui.destroy();
    },
  };
}
