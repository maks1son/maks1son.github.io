import {
  Folder, FileCheck, Building2, Archive, Layers2, ChartNoAxesColumn, MapPinned, Bus, GraduationCap, Baby, Cross, Store, Trees, Waves, Route, createElement, ArrowLeft, Search, X, SlidersHorizontal, Layers, Scan,
  Radius, Pentagon, SquareDashed, List, Plus, Minus,
  LocateFixed, Map as City, Maximize, MapPinPlus, FileImage, Info, ChevronDown, Check, Ellipsis,
} from 'lucide';

// Use the same icon set as the case editor; no scanning or replacing the live map subtree.
const icons = {
  case: Folder, valuation: FileCheck, analog: Building2, archive: Archive,
  off: City, density: ChartNoAxesColumn, price: MapPinned, offer: Layers2, adjusted: SlidersHorizontal,
  known: Building2, stop: Bus, school: GraduationCap, kindergarten: Baby, medical: Cross,
  shop: Store, park: Trees, water: Waves, road: Route,
  back: ArrowLeft, search: Search, close: X, filters: SlidersHorizontal,
  layers: Layers, area: Scan, radius: Radius, polygon: Pentagon,
  bounds: SquareDashed, resetArea: X, list: List,
  zoomIn: Plus, zoomOut: Minus, home: LocateFixed, city: City, overview: Maximize, place: MapPinPlus,
  report: FileImage, help: Info, more: Ellipsis, down: ChevronDown, check: Check,
};

export function mapIcon(name) {
  const icon = createElement(icons[name]);
  icon.setAttribute('class', 'pm-icon');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('focusable', 'false');
  icon.setAttribute('width', '20');
  icon.setAttribute('height', '20');
  icon.setAttribute('stroke-width', '1.85');
  return icon;
}
