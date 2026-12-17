import test from "node:test";
import assert from "node:assert/strict";
import {localityGroups} from "../src/night/region-labels.js";

test("Группы на карте не изменяют точные координаты и не создают фиктивных точек для расчётов",()=>{
  const points=["г. Тольятти, мкрн Поволжский, д. 1","г. Самара, д. 2","г. Тольятти, д. 3","г. Самара, д. 4","ул. Самарская, д. 5"].map((address,id)=>({address,id,library:true}));
  points[3].coordinates=[50.2,53.2];
  const saved=structuredClone(points);
  assert.deepEqual(localityGroups(points).map(x=>x.ids),[[0],[1],[2]]);
  assert.deepEqual(points,saved);
});
