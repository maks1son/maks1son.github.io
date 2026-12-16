import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calculateValuation } from "../src/model.js";

// Expectations were committed from a separate Python Decimal worksheet before
// running the app. Do not copy any computed fields from the fixture as input.
const cases = JSON.parse(readFileSync(new URL("./fixtures/stability-e-reference.json",import.meta.url)));
const near = (x,y,label) => assert.ok(Number.isFinite(x) && Math.abs(x-Number(y)) < 1e-8, label+": "+x+" ≠ "+y);
for (const fixture of cases) for(const [stage,f] of [
  ["исходный",fixture],["возврат к авто",fixture.reset],["повторный выпуск",fixture.reissue]
].filter(([,data])=>data)) {
  test("Независимая сверка "+f.code+" ("+stage+"): "+f.description,()=>{
    const {area,floor,totalFloors,rooms,finish,wallMaterial}=f;
    const shares=f.shares.map(({num,den})=>({num,den}));
    const subject={area,floor,totalFloors,rooms,finish,wallMaterial,shares};
    const offers=f.offers.map(({index,price,area,floor,totalFloors,finish,wallMaterial,selected,manual})=>
      ({id:String(index),price,area,floor,totalFloors,finish,wallMaterial,selected,...manual}));
    const v=calculateValuation(subject,offers,f.trade);
    const chosen=f.offers.filter(a=>a.selected);
    assert.deepEqual(v.rows.map(a=>Number(a.id)),chosen.map(a=>a.index));
    assert.equal(v.selectedCount,chosen.length);
    for(const [i,row] of v.rows.entries()) {
      const expected=chosen[i], label=f.code+" №"+expected.index;
      assert.deepEqual([row.tradeAdjustment,row.finishAdj,row.wallAdj,row.floorAdj,row.areaAdj],expected.rates,label+" ставки");
      for(const [j,key] of ["rawPricePerSqm","pTrade","pFinish","pWall","pFloor","pArea"].entries()) {
        near(row.audit[key],expected.unrounded[j],label+" "+key);
      }
      assert.deepEqual([row.initialPricePerSqm,row.priceAfterTrade,row.priceAfterFinish,row.priceAfterWall,
        row.priceAfterFloor,row.finalAdjustedPrice],expected.rubles,label+" отображение в рублях");
      assert.equal(row.correctionsCount,expected.K,label+" число поправок");
      near(row.weight,expected.weight,label+" вес "+expected.weightFraction);
      near(row.audit.weight,expected.weight,label+" вес в истории");
    }
    near(v.exactWeightedPrice,f.weighted,"средневзвешенная до округления");
    assert.equal(v.pricePerSqm,f.meter);
    assert.equal(v.total,f.total);
    assert.equal(v.meanPrice,f.mean);
    assert.equal(v.stdDev,f.sigma);
    near(v.variationCoeff,Number(f.cv)*100,"коэффициент вариации");
    assert.deepEqual(v.shares.map(({num,den,nominal,rounded})=>({num,den,nominal,rounded})),f.shares);
  });
}
