# Интерактивная карта Тольятти • контракты модулей

Первый выпуск `ee412fec` основан на `8b7b963`. Эта версия развивает его в локальной ветке `codex/map-polish`. Для сборки рекомендован Node.js 24. Нумерация ниже относится к модулям, а не к этапам разработки второй версии. Общие файлы, зависимости и состояние интегрируются в одном месте, без изменений `src/model.js` и исходных документов. Модули экспортируют именованные функции. Значения из дел вставляются через `textContent` или экранирование. Ни один поисковый или картографический сервис не получает данных дела.

География ограничена **городским округом Тольятти**, тремя административными районами. Рамка годится только для быстрого отбора кандидатов. Поиск, ручное размещение, окружение и статистика используют точные границы. Соседние населённые пункты в карту не попадают. Прежняя работа с делами других городов и их расчёт остаются доступными вне карты.

## Данные и управление — 1
Координаты исключительно WGS84 [lng,lat], bounds [west,south,east,north]. Камера {center:[lng,lat],zoom:number,bearing:number,pitch:number} градусы, zoom стандарт 256 px XYZ, 2D pitch=0. ids: существующие case.id, analog.id (уникален внутри дела), версия — постоянный ключ архива IndexedDB. Публичный для модулей shape Point, без ПД и исходного дела:
```
{id, caseId, analogId:null|string, versionId:null|number,
 kind:'subject'|'case'|'valuation'|'analog', current:boolean, number:null|number,
 address, district, coordinates:[lng,lat]|null, precision:'house'|'street'|'manual'|'unknown',
 source, url, date:'YYYY-MM-DD'|'', published, area, rooms, floor, totalFloors, propertyType,
 price:number|null, priceKind:'offer'|'valuation'|null, perSqm:number|null,
 adjustedPerSqm:number|null, weight:number|null, selected:boolean, status, explanation,
 coordSource:string, confirmed:boolean}
```
Все поля кроме числовых и массивов строковые по умолчанию ''. number — позиция аналога в реальной таблице с 1. Объект выбранного дела kind=subject в режиме дела и рядом. 'case' для текущих дел города, 'valuation' для готовых и версий, 'analog' — объявление. Цена предложения price в ₽, скорректированная adjustedPerSqm в ₽/м². В аналитике нельзя смешивать priceKind, выставить mode фильтра. У неподтверждённой позиции улицы/неоднозначного адреса coordinates=null, не показывать как дом. На клиенте у objectData и analog необязательное .mapLocation={coordinates,source,precision,at,confirmed,addressKey}; нигде не сохранять в localStorage геобазу, инфраструктуру или растр плана.
Единый `src/map/controller.js` обслуживает три входа из `src/app.js`, долговечные слоты UI, фильтрацию, отрисовку, статистику, поиск и ручные действия. `points.js` готовит безопасные DTO из записей дел и облегчённого индекса `mapVersionIndex`. `location.js` валидирует привязку к адресу при чтении и перед штатным `saveCases`. Подробности и границы хранилищ: [путь данных](map-storage.md).

## Оболочка — 2
src/map/ui.js и ui.css, icons.js: createMapUI(host,emit) → {viewport,list,details,tools,summary,results,status,update(view),destroy(),showDetails(bool),showTools(bool,title),showResults(bool),showAddress(result),announce(message,found),getPadding()}. Поля DOM — постоянные слоты. Emit(type,payload) типы 'search' (string), 'filters', 'layers', 'radius', 'polygon', 'bounds', 'resetArea', 'list', 'closeDetails', 'closeTools', 'zoomIn', 'zoomOut', 'north', 'toggle3d', 'home', 'overview', 'report', 'place', 'clearSearch', 'back'. update(view) {mode:'city'|'case'|'split',hasObject,selectedId,threeD,can3d,bearing,filterCount,areaMode:null|'polygon'|'bounds'|'radius',loading,detailsOpen,toolsOpen,listOpen,count,tool,panelName}. Владелец оболочки предоставляет кнопки, общий стиль и геометрию, не заполняет слоты кроме viewport самостоятельно.

## География — 3
src/map/gis.js: await loadGeography({signal}={}) → cached geo = {meta: {bbox, source, date, attribution, url, license}, buildings, roads, land, districts, pois, addresses, query(bounds, layers), searchAddress(text,{limit,signal}={}), resolveAddress(text), districtAt([lng,lat])}. Область [west,south,east,north], слои массив или строка ['buildings','roads','land','districts','pois','addresses']; query возвращает GeoJSON Feature[] с .bbox, .id, .geometry, .properties.{layer,kind,name}; geometry: Polygon/MultiPolygon land kinds water, forest, park, residential, industrial, block, districts полные названия района, buildings kind как OSM building, доп. levels, height, street, number (отсутствие — неизвестно), roads LineString kind как highway + river и rail, для POI Point kind stop,school,kindergarten,medical,shop,park,water,road,tree, .properties.source. geo.searchAddress синхронный массив {id,address,street,number,coordinates:[lng,lat],district,precision:'house'|'street',source:'OpenStreetMap',date}, geo.resolveAddress → один такой результат ТОЛЬКО для точного однозначного дома либо null, geo.districtAt → полное имя или ''. Импортирующие не требуют внешних запросов. Источники: gis.js, gis-*.js, public/map/togliatti/*, scripts/map/*, docs/map-data.md, tests/map-gis.test.js.

## 2D и объёмный движок — 4

`createRenderer(viewport,{geo,camera,emit,readPadding,readPriceContext})` из `src/map/renderer.js` создаёт один Canvas 2D с плоской и наклонной проекцией, методами `update(view)`, `setCamera(patch,{animate,padding})`, `fit(coordsArray,{padding,maxZoom,animate})`, `getCamera()`, `getAnchor()`, `toggleProjection()`, `getBounds()`, `project([lng,lat])`, `unproject([x,y])`, `resize()`, `destroy()` и полями `can3d`, `landmark`. Метод `update` получает видимые точки, выделение, режим инструмента, слои окружения, отдельные показатели районов и плотности, режим цен, тему, точку поиска и видимые отступы. Область — null, `{type:'polygon',vertices:[[lng,lat],...]}`, `{type:'radius',center:[lng,lat],meters}` или `{type:'bounds',bounds}`.

События: `point(id)`, `cluster(ids)`, `tap([lng,lat])`, `moveend(camera)`, `vertex({index,coordinates})`, `fallback(reason)`, `poi(feature)`, `building(feature)`. После остановки камера отправляет локальное событие `pm:moveend` на canvas с копией камеры, размерами, отступами и полезным центром WGS84, без адресов и идентификаторов дела. Для 3D `view.knownHeightsOnly` — фильтр визуализации; `subjectBuilding`, `selectedBuilding`, `searchBuilding` — конкретные GeoJSON-контуры либо null. Флаг `priceContext` включается только пока видна сводка с единицами цены. Фильтр 3D и условные высоты не попадают в данные дела или расчёта. Подробности: [движок и стилизация](map-renderer.md).

## Аналитика и фильтры — 5

`src/map/analytics.js` экспортирует `distanceMeters(a,b)`, `inPolygon(point,vertices)`, `filterPoints(points,filters,area)`, `summarize(points,priceMode)`, `districtSummary(points,priceMode,districtNames)`, `densityPoints(points)`, `defaultFilters()`, `renderFilters(el,{filters,points,apply,close})` и `renderSummary(el,{points,filters,districtStats,heatmap})`. Ценовой режим определяет статистику, подписи и диапазон в ₽/м². Фильтры не меняют расчёт. Дубликаты исключаются именно из аналитики: список и таблица сохраняют каждую отдельную запись и её ID. [Точные правила](map-analytics.md).

## Дело и аналоги — 6

`src/map/case.js`: `renderList`, `renderDetails`, `prepareArchiveAnalog`, `confirmArchiveAnalog`, `syncTable`. В «Рядом» `selectAnalog(id)` выделяет строку, `openAnalog(id)` открывает её полную карточку по явному действию. `syncTable(root,points,selectedId,{reveal,subject,priceMode})` получает объект дела независимо от фильтров и выбранный вид цены на карте. События карточек: `point`, `openCase`, `editAnalog`, `toggleAnalog`, `copyAnalog`, `place`, `nearby`. Номер аналога берётся из исходной строки, а не текущей сортировки. `case-modes.js` — лёгкий переключатель «Таблица / Карта / Рядом» и предпросмотр ручных правок. При копировании из архива создаётся отдельная запись с новым ID без старых поправок; до явного выбора она не участвует в расчёте. [Правила дела](map-case.md).

## Окружение — 7

`src/map/nearby.js` экспортирует категории и `renderNearby(el,{geo,point,layers,description,caseRevision,apply,close,onLayers,onLocate})`. При просмотре чужого дела или аналога `apply` отсутствует. Для текущего объекта запись `objectData.envDesc` требует явного подтверждения. Слои и наведение на POI не записывают данные в дело. [Детали окружения](map-nearby.md).

## Доступность и производительность — 8

`createMapMotion(root,{onEscape})` из `src/map/motion.js` управляет фокусом, клавиатурой, прерыванием переходов и режимом reduced motion. При уходе `destroy()` освобождает обработчики. [Проверка второй версии](map-polish-acceptance.md) и [замеры первой](map-performance.md) выполняются на синтетических делах.

## Карта для Word — 9

`openReportMap({geo,caseId,mapBinding,points,subject,camera,onSaved,notify})` из `src/map/report-map.js` возвращает Promise, который завершается после вставки или отмены. Точки печати принадлежат только текущему делу. `addAttachments` сохраняет PNG без повторного сжатия, `getReportAttachments` передаёт неизменённые байты нового снимка в раздел 8.2 Word, архив и ZIP. Контрольная подпись хранится отдельно от PNG, старые версии не изменяются. [Правила печати](map-report.md).

## Проверки — 10, 11

Вторая версия: [журнал и ссылки на приёмку](map-polish.md). Сценарии `scripts/map/check-ui.py` и `scripts/map/acceptance.py` сохранены и дополнены. Первый выпуск: [приёмка и автотесты](map-acceptance.md), [журнал интеграции](map-log.md).
