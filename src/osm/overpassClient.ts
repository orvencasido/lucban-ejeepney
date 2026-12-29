import { getChunkBBox, latLonToWorld } from '../geo/projection';
import type {
  AreaKind,
  BuildingKind,
  OsmArea,
  OsmBuilding,
  OsmChunkData,
  OsmRoad,
  OsmTree,
  RoadClass,
} from './types';

const OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

const DB_NAME = 'lucban_ejeepney_osm_v1';
const STORE_NAME = 'chunks';

interface OverpassNode {
  type: 'node';
  id: number;
  lat: number;
  lon: number;
  tags?: Record<string, string>;
}

interface OverpassWay {
  type: 'way';
  id: number;
  nodes: number[];
  tags?: Record<string, string>;
}

interface OverpassResponse {
  elements?: Array<OverpassNode | OverpassWay>;
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function getCachedChunk(key: string): Promise<OsmChunkData | null> {
  const db = await openCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as OsmChunkData) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function setCachedChunk(key: string, data: OsmChunkData): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(data, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function classifyRoad(highway: string): { roadClass: RoadClass; width: number } | null {
  switch (highway) {
    case 'trunk':
    case 'primary':
    case 'primary_link':
      return { roadClass: 'primary', width: 10.5 };
    case 'secondary':
    case 'secondary_link':
      return { roadClass: 'secondary', width: 9.0 };
    case 'tertiary':
    case 'tertiary_link':
      return { roadClass: 'tertiary', width: 7.8 };
    case 'unclassified':
    case 'residential':
    case 'living_street':
      return { roadClass: 'residential', width: 6.4 };
    case 'service':
    case 'track':
      return { roadClass: 'service', width: 4.8 };
    default:
      return null;
  }
}

function classifyBuilding(tags: Record<string, string>): { kind: BuildingKind; defaultHeight: number } {
  const b = (tags.building || '').toLowerCase();
  const amenity = (tags.amenity || '').toLowerCase();
  const name = (tags.name || '').toLowerCase();

  if (b === 'church' || b === 'cathedral' || amenity === 'place_of_worship' || name.includes('church') || name.includes('parish') || name.includes('kamay ni hesus')) {
    return { kind: 'church', defaultHeight: 16 };
  }
  if (b === 'school' || b === 'university' || b === 'college' || amenity === 'school' || amenity === 'university' || name.includes('slsu') || name.includes('university')) {
    return { kind: 'school', defaultHeight: 10.5 };
  }
  if (b === 'civic' || b === 'public' || amenity === 'townhall' || name.includes('municipal') || name.includes('hall')) {
    return { kind: 'civic', defaultHeight: 11.5 };
  }
  if (b === 'commercial' || b === 'retail' || b === 'supermarket' || tags.shop || amenity === 'marketplace' || amenity === 'bank' || amenity === 'restaurant') {
    return { kind: 'commercial', defaultHeight: 8.2 };
  }
  return { kind: 'residential', defaultHeight: 5.5 };
}

function parseBuildingHeight(tags: Record<string, string>, defaultHeight: number, seed: number): number {
  if (tags.height) {
    const parsed = parseFloat(tags.height);
    if (!Number.isNaN(parsed) && parsed > 2 && parsed < 90) return parsed;
  }
  if (tags['building:levels']) {
    const levels = parseFloat(tags['building:levels']);
    if (!Number.isNaN(levels) && levels >= 1 && levels < 25) {
      return levels * 3.3 + 0.8;
    }
  }
  // Subtle natural variation for untagged Philippine town houses/shops
  const jitter = ((seed % 100) / 100 - 0.5) * 3.0;
  return Math.max(3.6, defaultHeight + jitter);
}

function classifyArea(tags: Record<string, string>): AreaKind | null {
  const leisure = tags.leisure || '';
  const landuse = tags.landuse || '';
  const natural = tags.natural || '';
  const amenity = tags.amenity || '';

  if (natural === 'water' || tags.waterway === 'riverbank') return 'water';
  if (leisure === 'park' || leisure === 'garden' || landuse === 'village_green' || landuse === 'recreation_ground') return 'park';
  if (amenity === 'university' || amenity === 'school') return 'campus';
  if (tags.place === 'square' || leisure === 'common') return 'plaza';
  if (landuse === 'grass' || landuse === 'forest' || landuse === 'meadow' || landuse === 'farmland' || natural === 'wood') return 'grass';
  return null;
}

function buildOverpassQuery(cx: number, cz: number): string {
  const { south, west, north, east } = getChunkBBox(cx, cz);
  const bbox = `${south.toFixed(6)},${west.toFixed(6)},${north.toFixed(6)},${east.toFixed(6)}`;
  return `[out:json][timeout:16];
(
  way["highway"~"^(trunk|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|service)$"](${bbox});
  way["building"](${bbox});
  way["leisure"~"^(park|garden|pitch|common)$"](${bbox});
  way["landuse"~"^(grass|forest|meadow|recreation_ground|village_green|farmland)$"](${bbox});
  way["natural"~"^(wood|water)$"](${bbox});
  node["natural"="tree"](${bbox});
);
out body;
>;
out skel qt;`;
}

function parseOverpassJson(key: string, cx: number, cz: number, json: OverpassResponse): OsmChunkData {
  const nodeMap = new Map<number, { lat: number; lon: number }>();
  const roads: OsmRoad[] = [];
  const buildings: OsmBuilding[] = [];
  const areas: OsmArea[] = [];
  const trees: OsmTree[] = [];

  const elements = json.elements ?? [];
  for (const el of elements) {
    if (el.type === 'node') {
      nodeMap.set(el.id, { lat: el.lat, lon: el.lon });
      if (el.tags?.natural === 'tree') {
        const pt = latLonToWorld(el.lat, el.lon);
        trees.push({
          x: pt.x,
          z: pt.z,
          scale: 0.85 + ((el.id % 5) * 0.1),
          isPalm: el.id % 3 === 0,
        });
      }
    }
  }

  for (const el of elements) {
    if (el.type !== 'way' || !el.tags || !el.nodes || el.nodes.length < 2) continue;
    const pts = [];
    for (const nid of el.nodes) {
      const n = nodeMap.get(nid);
      if (n) pts.push(latLonToWorld(n.lat, n.lon));
    }
    if (pts.length < 2) continue;

    if (el.tags.highway) {
      const roadInfo = classifyRoad(el.tags.highway);
      if (roadInfo) {
        const explicitWidth = el.tags.width ? parseFloat(el.tags.width) : NaN;
        const width = !Number.isNaN(explicitWidth) && explicitWidth >= 3 && explicitWidth <= 24
          ? explicitWidth
          : roadInfo.width;
        roads.push({
          id: `w${el.id}`,
          name: el.tags.name || el.tags.ref || formatRoadFallbackName(roadInfo.roadClass),
          roadClass: roadInfo.roadClass,
          width,
          points: pts,
          oneway: el.tags.oneway === 'yes',
        });
      }
    } else if (el.tags.building && pts.length >= 4) {
      const { kind, defaultHeight } = classifyBuilding(el.tags);
      const height = parseBuildingHeight(el.tags, defaultHeight, el.id);
      buildings.push({
        id: `b${el.id}`,
        name: el.tags.name,
        kind,
        height,
        footprint: pts,
        colorSeed: el.id,
      });
    } else if (pts.length >= 4) {
      const areaKind = classifyArea(el.tags);
      if (areaKind) {
        areas.push({
          id: `a${el.id}`,
          kind: areaKind,
          polygon: pts,
        });
      }
    }
  }

  return {
    key,
    cx,
    cz,
    source: 'osm',
    roads,
    buildings,
    areas,
    trees,
  };
}

function formatRoadFallbackName(rc: RoadClass): string {
  switch (rc) {
    case 'primary':
      return 'Lucban National Highway';
    case 'secondary':
      return 'Lucban Provincial Road';
    case 'tertiary':
      return 'Lucban Town Road';
    case 'residential':
      return 'Barangay Street';
    default:
      return 'Side Street';
  }
}

export class OverpassClient {
  private activeRequests = 0;
  private readonly maxConcurrent = 2;
  private queue: Array<() => void> = [];
  private mirrorIndex = 0;
  private consecutiveFailures = 0;
  private offlineUntil = 0;

  async fetchChunk(key: string, cx: number, cz: number): Promise<OsmChunkData | null> {
    // 1. Check IndexedDB cache first
    const cached = await getCachedChunk(key);
    if (cached) {
      return cached;
    }

    // Back off briefly if Overpass is completely unreachable (e.g. offline mode)
    if (Date.now() < this.offlineUntil) {
      return null;
    }

    return this.enqueue(async () => {
      const query = buildOverpassQuery(cx, cz);
      const body = `data=${encodeURIComponent(query)}`;

      for (let attempt = 0; attempt < OVERPASS_MIRRORS.length; attempt++) {
        const url = OVERPASS_MIRRORS[(this.mirrorIndex + attempt) % OVERPASS_MIRRORS.length];
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 14000);

        try {
          const resp = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
            body,
            signal: controller.signal,
          });
          window.clearTimeout(timer);

          if (!resp.ok) {
            continue;
          }

          const json = (await resp.json()) as OverpassResponse;
          const parsed = parseOverpassJson(key, cx, cz, json);
          this.consecutiveFailures = 0;
          this.mirrorIndex = (this.mirrorIndex + attempt) % OVERPASS_MIRRORS.length;
          await setCachedChunk(key, parsed);
          return parsed;
        } catch {
          window.clearTimeout(timer);
        }
      }

      this.consecutiveFailures++;
      if (this.consecutiveFailures >= 3) {
        this.offlineUntil = Date.now() + 25000;
      }
      return null;
    });
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      const run = () => {
        this.activeRequests++;
        task()
          .then(resolve)
          .catch(reject)
          .finally(() => {
            this.activeRequests--;
            const next = this.queue.shift();
            if (next) next();
          });
      };

      if (this.activeRequests < this.maxConcurrent) {
        run();
      } else {
        this.queue.push(run);
      }
    });
  }
}
