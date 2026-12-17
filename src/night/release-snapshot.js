import {
  calculateAreaAdjustment, calculateFinishAdjustment, calculateFloorAdjustment, calculateWallAdjustment
} from "../model.js";

// The release test checks this value and Word's own byte check against the
// shipped template. Old snapshots retain the digest of their actual build.
export const apartmentTemplate = Object.freeze({
  name: "rusocenka_apartment_template.docx",
  sha256: "31fd64c60d9716e31e220e8c3a9b847d01536c9690bea40bdb5a1c4e2b212f6f"
});

// Number offers in the primary list, not in the filtered calculation. The map,
// Word tables, appendices, explanations and Excel sheets must agree.
export function numberedSelection(analogs, resultRows) {
  const rows = [];
  for (const [ordinal,offer] of (analogs || []).entries()) {
    if (offer.selected) rows.push({...(resultRows?.[rows.length] ?? offer),documentOrdinal:ordinal+1});
  }
  return rows;
}

function coefficients(object, analog) {
  return {
    finishAdj: calculateFinishAdjustment(object.finish,analog.finish),
    wallAdj: calculateWallAdjustment(object.wallMaterial,analog.wallMaterial),
    floorAdj: calculateFloorAdjustment(object.floor,object.totalFloors,analog.floor,analog.totalFloors),
    areaAdj: calculateAreaAdjustment(object.area,analog.area)
  };
}

export function releaseContext(item, calculation, reason) {
  const object = item.objectData;
  let selectedIndex = 0;
  const selection = item.analogs.map((analog,index) => {
    const row = analog.selected ? calculation.rows?.[selectedIndex++] : null;
    const corrections = {};
    if (calculation.calc17) {
      for (const step of row?.steps || []) corrections[step.factorId] = structuredClone(step);
    } else
    for (const [field,calculated] of Object.entries(coefficients(object,analog))) {
      // A manually entered zero intentionally differs from “use the method”.
      const manual = Number.isFinite(analog[field]) ? analog[field] : null;
      corrections[field] = {calculated,manual,applied:row?.[field] ?? null};
    }
    return {
      index,id:analog.id ?? null,number:index+1,selected:!!analog.selected,
      price:analog.price,area:analog.area,corrections,
      listingId:analog.libraryListingId || analog.listingId || null,
      observationId:analog.libraryObservationId || analog.observationId || null
    };
  });
  return {
    releaseSchema:2,
    build:globalThis.document?.querySelector?.("meta[name=rusocenka-build]")?.content || null,
    template:{...apartmentTemplate},
    reason:reason?.trim() || item.reissue?.reason || "Чистовая выгрузка",
    method:{
      name:"Сравнительный подход",
      ...(calculation.calc17 ? {
        schema:"CALC-17",weightMode:calculation.weightMode,shareMode:calculation.shareMode,
        sequence:object.calc17.factors.map(factor=>factor.id),
        groups:object.calc17.factors.map(factor=>factor.groupBase || null),
        weights:calculation.rows.map(row=>({id:row.id,weight:row.weight,formula:row.weightFormula}))
      } : {
        tradeAdjustment:calculation.rows?.[0]?.tradeAdjustment ?? object.tradeAdjustment ?? null,
        sequence:["tradeAdjustment","finishAdj","wallAdj","floorAdj","areaAdj"]
      }),
      rounding:"Цепочка без промежуточного округления; цена аналога и взвешенная цена до рубля; итог и стоимость долей до тысячи.",
      selection
    }
  };
}

const groups = ["photos","maps","analogScreenshots","documents"];
const invalid = () => new Error("Исходное вложение выпуска отсутствует или относится к другому делу.");

// Only immutable earlier releases of this very case may own shared bytes. The
// archive and IDB use exactly the same resolver. Never follow a chain of links.
export async function materializeRelease(record, id, read) {
  if (!record?.attachments) return record;
  const attachments = {...record.attachments};
  const sourceFiles = new Map();
  for (const group of groups) {
    const rows = attachments[group];
    if (!Array.isArray(rows)) continue;
    attachments[group] = await Promise.all(rows.map(async row => {
      if (!row?.dataRef) return row;
      const {dataRef,...metadata} = row;
      const {versionId,group:target,index} = dataRef;
      if (row.data != null || !Number.isSafeInteger(id) || !Number.isSafeInteger(versionId) ||
          versionId < 1 || versionId >= id || !groups.includes(target) ||
          !Number.isSafeInteger(index) || index < 0 || !record.integrity) throw invalid();
      if (!sourceFiles.has(versionId)) sourceFiles.set(versionId,read(versionId));
      const source = await sourceFiles.get(versionId);
      const file = source?.attachments?.[target]?.[index];
      if (!source?.integrity || !source.snapshot?.caseItem?.id ||
          source.snapshot.caseItem.id !== record.snapshot?.caseItem?.id ||
          !file || file.dataRef || file.data == null) throw invalid();
      return {...metadata,data:file.data};
    }));
  }
  return {...record,attachments};
}

// Use SHA-256, not filenames, to share bytes. Metadata (position, caption,
// exclusions and map binding) always belongs to the individual release.
export function compactRelease(record, hashes, previous) {
  const byHash = new Map();
  if (previous?.verified && previous.record.snapshot.caseItem.id === record.snapshot.caseItem.id) {
    for (const group of groups) {
      const files = previous.record.attachments?.[group];
      for (const [index,entry] of (previous.hashes[group] || []).entries()) {
        const file = files?.[index];
        if (!entry.sha256 || !file) continue;
        byHash.set(entry.sha256, file.dataRef || {versionId:previous.id,group,index});
      }
    }
  }
  const sources = new Set();
  const unique = new Map();
  let bytes = (record.word?.size || 0) + (record.excel?.size || 0) + (record.package?.size || 0);
  for (const group of groups) {
    const files = record.attachments?.[group];
    if (!Array.isArray(files)) continue;
    for (const [index,file] of files.entries()) {
      const sha = hashes[group][index].sha256;
      if (!sha) throw invalid();
      const ref = byHash.get(sha);
      if (ref) {
        const {data,...metadata} = file;
        files[index] = {...metadata,dataRef:ref};
        sources.add(ref.versionId);
      } else if (unique.has(sha)) file.data = unique.get(sha);
      else {
        unique.set(sha,file.data);
        bytes += file.data.size ?? file.data.byteLength;
      }
    }
  }
  return {bytes,sources};
}
