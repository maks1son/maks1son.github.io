import { createNewCase } from "../src/night/cases.js";
export const syntheticCase = () => createNewCase({
  id: "case_synthetic_e", number: "У-403/26", status: "Готов",
  createdAt: "2026-09-10T12:15:00Z", updatedAt: "2026-09-11T13:02:00Z",
  valuationDate: "2026-09-10", reportDate: "2026-09-11", area: 51.5, rooms: 2,
  client: "Учебный Заказчик", appraiser: "Синтетический Оценщик",
  address: "г. Тольятти, ул. Учебная, д. 101", cadastralNumber: "00:00:000000:100",
  shares: [{id:"s1", holder:"Владелец А",num:1,den:3},{id:"s2",holder:"Владелец Б",num:2,den:3}],
  analogs: [4_100_000,4_550_000,4_000_000,4_700_000,4_375_000].map((price,i) => ({
    id:"syn_"+i, number:i+1, price, selected:i!==1, address:"Учебная улица, д. "+(i+1),
    url:"https://synthetic.example/offer/"+i, source:"Учебная", area:51+i,
    floor:i+1, totalFloors:14, finish:"простая", wallMaterial:"панель", floorAdj:i===0?0:null,
    finishAdj:null, wallAdj:null, areaAdj:null, published:"10.09.2026"
  }))
});
