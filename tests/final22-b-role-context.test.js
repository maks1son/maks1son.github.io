import test from 'node:test';import assert from 'node:assert/strict';
import {readPersonalFields,labelledText} from '../src/night/field-context.js';
const iso=v=>{const [d,m,y]=String(v||'').split('.');if(!y)return '';const s=y+'-'+m+'-'+d;return Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s?s:'';};
const parse=t=>readPersonalFields(labelledText(t),iso,new Set());
test('explicitly labelled customer passport ends at next participant; no foreign identity or dates',()=>{
 const text=['Заказчик: Макетный Лев Ильич','Паспорт заказчика: 00 11 000101','Кем выдан: Учебным отделом','Дата выдачи паспорта: 12.08.2020','Код подразделения: 000-101','Правообладатель: Макетова Вера Львовна','Паспорт собственника: 00 11 000102','Кем выдан: Другим отделом','Дата выдачи паспорта: 13.08.2020','Код подразделения: 000-102','Дата выписки ЕГРН: 14.08.2026'].join('\n');
 assert.deepEqual(parse(text),{client:'Макетный Лев Ильич',clientPassport:'00 11 000101, выдан Учебным отделом, 12.08.2020, код подразделения 000-101',egrnDate:'2026-08-14'});
});
test('unscoped passport in mixed records does not become customer passport',()=>{
 for(const role of ['Правообладатель','Собственник','Продавец','Представитель','Покупатель']){
  const result=parse('Заказчик: Макетный Лев Ильич\n'+role+': Иная Зоя Львовна\nПаспорт: 00 11 000303\nКем выдан: Учебным отделом\nДата выдачи: 12.08.2020\nКод подразделения: 000-303');
  assert.equal(result.clientPassport,undefined,role);assert.equal(result.egrnDate,undefined);
 }
});
test('dated fragments and duplicate explicit customer passports are not guessed',()=>{
 assert.equal(parse('Паспорт заказчика: 00 11 000101\nПредыдущая дата выдачи: 12.08.2020').clientPassport,'00 11 000101');
 assert.equal(parse('Паспорт заказчика: 00 11 000101\nПаспорт заказчика: 00 11 000102').clientPassport,undefined);
 assert.deepEqual(parse('Дата выдачи паспорта: 12.08.2020\nДата регистрации права: 13.08.2017'),{});
});
