import assert from "node:assert/strict";
import test from "node:test";
import { applyObjectMeasures, measureContradictions, objectMeasureText, parseObjectMeasure, renderObjectMeasure } from "../src/night/object-card-measurements.js";

test("точные площади, запятая и ноль не подменяются", () => {
  assert.deepEqual(parseObjectMeasure("area","46,875"), {value:46.875,label:"",error:""});
  assert.equal(parseObjectMeasure("livingArea","0").value,0);
  assert.equal(parseObjectMeasure("kitchenArea","").value,null);
  assert.ok(parseObjectMeasure("area","46,").error);
  assert.ok(parseObjectMeasure("area","−10").error);
  assert.ok(parseObjectMeasure("area","1e3").error);
  assert.ok(parseObjectMeasure("area","46,0000000000000001").error);
  assert.ok(parseObjectMeasure("totalFloors","2.5").error);
});
test("этаж 0 или цоколь отличается от отсутствия сведений", () => {
  assert.equal(parseObjectMeasure("floor","0").value,0);
  assert.equal(parseObjectMeasure("floor","-1").value,-1);
  assert.deepEqual(parseObjectMeasure("floor","Цоколь"),{value:null,label:"Цоколь",error:""});
  assert.equal(parseObjectMeasure("floor","").label,"");
  const data={floor:4,area:53.567,objectCard:{future:{enabled:true}}};
  applyObjectMeasures(data,new URLSearchParams({floor:"Цоколь",area:"50"}),new Set(["floor"]));
  assert.equal(data.floor,null);
  assert.equal(objectMeasureText(data,"floor"),"Цоколь");
  assert.deepEqual(data.objectCard.future,{enabled:true});
  assert.equal(data.area,53.567);
  applyObjectMeasures(data,new URLSearchParams({floor:"0",livingArea:"0"}),new Set(["floor","livingArea"]));
  assert.equal(data.floor,0);
  assert.equal(data.livingArea,0);
  assert.equal(Object.hasOwn(data.objectCard,"floorLabel"),false);
});
test("противоречия видны рядом с полем и данные не подставляются", () => {
  assert.equal(Object.keys(measureContradictions({floor:0,totalFloors:9,area:46.875,livingArea:0,kitchenArea:12})).length,0);
  assert.ok(measureContradictions({floor:10,totalFloors:9,area:40,livingArea:39,kitchenArea:10}).floor);
  assert.ok(measureContradictions({floor:10,totalFloors:9,area:40,livingArea:39,kitchenArea:10}).livingArea);
  assert.match(renderObjectMeasure("floor",{floor:'"<тест>'}), /&quot;&lt;тест&gt;/u);
});
