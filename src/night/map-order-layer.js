import { readLocation, j4 as inBounds } from "./common.js";
import { ya as parseAddress } from "./documents.js";
import { y3 as publicAddress } from "./listings.js";

// Keep the private order record/ID outside the renderer and map's view state.
// Display only addresses found in our public local street/house index. Never
// include the incoming free-form address, apartment, contact, number or notes.
export function orderLayer(orders, geo) {
  const keys = new Map(), points = [], cache = new Map();
  function findAddress(input) {
    if (!input || !geo) return null;
    if (cache.has(input)) return cache.get(input);
    let place = geo.resolveAddress(input);
    if (!place) {
      // An exact street may be a useful approximation. Do not select one
      // of several houses/streets or present fuzzy suggestions as matches.
      const key = parseAddress(input).key;
      const candidates = geo.searchAddress(input,{limit:4});
      const streets = candidates.filter(p=>p.precision==="street" && parseAddress(p.street).key===key);
      if (streets.length===1 && !candidates.some(p=>p.precision==="house" && parseAddress(p.street).key!==key)) place=streets[0];
    }
    cache.set(input,place);
    return place;
  }
  for (const order of orders || []) {
    if (typeof order?.id!=="string" || !order.id) continue;
    const input=publicAddress(order.address);
    const local=input && !parseAddress(input).foreign;
    const resolution = local && findAddress(input);
    const manual=local && readLocation(order);
    const location=manual && (manual.confirmed || resolution?.precision!=="house") ? manual : resolution;
    const coordinates = location && inBounds(location.coordinates,geo?.meta?.bbox) && geo?.districtAt(location.coordinates)
      ? [...location.coordinates] : null;
    const precision = !coordinates ? "unknown" : location.precision;
    const approximate = !!coordinates && (precision==="street" || precision==="manual" && !location.confirmed);
    const address = resolution?.address || (coordinates ? "Точка заказа" : "Адрес не распознан");
    const id = "order:" + points.length;
    points.push({id,kind:"order",address,coordinates,precision,approximate,
      confirmed:!!coordinates && !approximate,
      district:coordinates ? geo.districtAt(coordinates) : ""});
    keys.set(id,order.id);
  }
  return {points, getId:token=>keys.get(token)};
}
