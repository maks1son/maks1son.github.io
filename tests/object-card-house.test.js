import assert from "node:assert/strict";
import test from "node:test";
import { previousObjectHouse,separateObjectHouse,renderPreviousObjectHouses } from "../src/night/object-card-house.js";

test("смена квартиры не инвалидирует сведения о том же доме",()=>{
  const old={address:"ул. Тестовая, д. 12А, корп. 2, кв. 37",stopDistance:"0 м"};
  assert.equal(previousObjectHouse(old,{...old,address:"Ул. Тестовая, д. 12А, корп. 2, кв. 48"}),null);
});
test("другой дом не наследует прежние сведения, но данные остаются в деле",()=>{
  const old={address:"ул. Тестовая, д. 12А, корп. 2, кв. 37",totalFloors:5,wallMaterial:"",
    stopDistance:0,envDesc:"<старое окружение>",infra:{school:false,partner:true},fieldSources:{infra:{confirmedKeys:["school","partner"]}},
    objectCard:{wallMaterialText:"монолитно-кирпичный",buildingType:"МКД",future:{legacy:true}}};
  const next=structuredClone({...old,address:"ул. Тестовая, д. 12А, корп. 3, кв. 37",totalFloors:8});
  assert.ok(separateObjectHouse(old,next,new Set(["totalFloors"])));
  assert.equal(next.totalFloors,8);
  assert.equal(next.stopDistance,"");
  assert.equal(next.objectCard.wallMaterialText,undefined);
  assert.equal(next.objectCard.previousHouses[0].values.stopDistance,0);
  assert.equal(next.objectCard.previousHouses[0].details.wallMaterialText,"монолитно-кирпичный");
  assert.equal(next.objectCard.previousHouses[0].infra.school,false);
  assert.deepEqual(next.fieldSources.infra.confirmedKeys,["partner"]);
  assert.equal(next.infra.partner,true);
  assert.equal(next.objectCard.future.legacy,true);
  assert.match(renderPreviousObjectHouses(next),/&lt;старое окружение&gt;/u);
});
