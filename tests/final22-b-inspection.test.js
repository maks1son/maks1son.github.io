import test from 'node:test';
import assert from 'node:assert/strict';
import {objectCardReport,objectReportConflict,objectSheetRows,objectPrintRows} from '../src/night/object-card-report.js';
import {formatInspectionDraft} from '../src/night/object-card-inspection.js';
test('partial inspection: distinguish access to part from inspection of the whole',()=>{
 const o={inspectionAccess:'partial',inspectionDate:'2026-04-11',objectCard:{schema:1,inspection:{note:'Доступ в кухню не предоставлен. Осмотрены прихожая и комната.',materials:'План заказчика'}}};
 const c=objectCardReport(o);assert.equal(c.visit,true);assert.match(c.inspection,/частичн/iu);assert.match(c.inspection,/прихожая и комната/);assert.match(c.inspection,/11\.04\.2026/);assert.match(c.inspectionSource,/План заказчика/);assert.equal(objectReportConflict(o),'');
 assert.equal(formatInspectionDraft('inspectionAccess','partial'),'Частичный осмотр');
 for(const rows of [objectSheetRows(o),objectPrintRows(o)])assert.ok(JSON.stringify(rows).includes('прихожая и комната'));
});
test('partial access must identify inspected limits; cannot claim a complete visit',()=>{
 assert.match(objectReportConflict({inspectionAccess:'partial'}),/част|осмотрен/iu);
 const o={inspectionAccess:'partial',objectCard:{schema:1,inspection:{note:'Осмотрена кухня.'}},reportTextOverrides:{inspectionAccessText:'Все помещения осмотрены лично.'}};
 assert.match(objectReportConflict(o),/осмотр|противореч/iu);
 assert.equal(objectCardReport({inspectionAccess:'remote'}).visit,false);assert.equal(objectCardReport({inspectionAccess:'unavailable'}).visit,false);
});
