import { CHUNK_SIZE, latLonToWorld } from '../geo/projection';
import type {
  BuildingKind,
  OsmArea,
  OsmBuilding,
  OsmChunkData,
  OsmRoad,
  OsmTree,
} from './types';

function rectFootprint(cx: number, cz: number, w: number, d: number, angleRad = 0) {
  const hw = w / 2;
  const hd = d / 2;
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const corners = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
    [-hw, -hd],
  ];
  return corners.map(([lx, lz]) => ({
    x: cx + lx * c - lz * s,
    z: cz + lx * s + lz * c,
  }));
}

function seededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 10000) / 10000;
  };
}

// Build a faithful 1:1 starter layout of Lucban Poblacion + arterial corridors
// Used immediately on load (and offline), and automatically upgraded when live OSM chunks arrive.
let cachedStarterWorld: {
  roads: OsmRoad[];
  buildings: OsmBuilding[];
  areas: OsmArea[];
  trees: OsmTree[];
} | null = null;

function buildStarterWorld() {
  if (cachedStarterWorld) return cachedStarterWorld;

  const roads: OsmRoad[] = [];
  const buildings: OsmBuilding[] = [];
  const areas: OsmArea[] = [];
  const trees: OsmTree[] = [];

  // Key real-world Lucban coordinates converted to 1:1 meters
  const p = (lat: number, lon: number) => latLonToWorld(lat, lon);

  // Main arterial roads (1:1 GPS paths through Lucban Poblacion -> SLSU -> Kamay ni Hesus)
  roads.push(
    {
      id: 'fb-quezon-ave',
      name: 'Quezon Avenue',
      roadClass: 'primary',
      width: 10.5,
      points: [
        p(14.1144, 121.5495),
        p(14.1139, 121.5528),
        p(14.1135, 121.5553),
        p(14.1133, 121.5566),
        p(14.1128, 121.5592),
        p(14.1124, 121.5621),
        p(14.1112, 121.5646),
        p(14.1086, 121.5662),
        p(14.1052, 121.5670),
        p(14.1018, 121.5675),
        p(14.0980, 121.5682),
      ],
    },
    {
      id: 'fb-rizal-ave',
      name: 'Rizal Avenue',
      roadClass: 'secondary',
      width: 9.0,
      points: [
        p(14.1188, 121.5558),
        p(14.1162, 121.5559),
        p(14.1146, 121.5560),
        p(14.1135, 121.5560),
        p(14.1118, 121.5560),
        p(14.1095, 121.5562),
      ],
    },
    {
      id: 'fb-san-luis-st',
      name: 'San Luis Street',
      roadClass: 'tertiary',
      width: 7.6,
      points: [
        p(14.1168, 121.5572),
        p(14.1146, 121.5572),
        p(14.1133, 121.5572),
        p(14.1114, 121.5572),
        p(14.1096, 121.5572),
      ],
    },
    {
      id: 'fb-lopez-jaena',
      name: 'Lopez Jaena Street',
      roadClass: 'residential',
      width: 6.6,
      points: [
        p(14.1146, 121.5532),
        p(14.1146, 121.5548),
        p(14.1146, 121.5560),
        p(14.1146, 121.5572),
        p(14.1145, 121.5592),
      ],
    },
    {
      id: 'fb-del-pilar',
      name: 'M.H. del Pilar Street',
      roadClass: 'residential',
      width: 6.6,
      points: [
        p(14.1122, 121.5532),
        p(14.1122, 121.5548),
        p(14.1122, 121.5560),
        p(14.1122, 121.5572),
        p(14.1122, 121.5595),
      ],
    },
    {
      id: 'fb-bonifacio',
      name: 'A. Bonifacio Street',
      roadClass: 'residential',
      width: 6.4,
      points: [
        p(14.1157, 121.5536),
        p(14.1157, 121.5548),
        p(14.1157, 121.5560),
        p(14.1157, 121.5574),
        p(14.1156, 121.5588),
      ],
    },
    {
      id: 'fb-market-rd',
      name: 'Regidor Street (Public Market)',
      roadClass: 'tertiary',
      width: 7.4,
      points: [
        p(14.1170, 121.5548),
        p(14.1157, 121.5548),
        p(14.1146, 121.5548),
        p(14.1135, 121.5548),
        p(14.1122, 121.5548),
        p(14.1108, 121.5548),
      ],
    },
    {
      id: 'fb-sampaloc-rd',
      name: 'Lucban–Sampaloc Road',
      roadClass: 'secondary',
      width: 8.8,
      points: [
        p(14.1157, 121.5574),
        p(14.1175, 121.5595),
        p(14.1195, 121.5620),
      ],
    },
    {
      id: 'fb-slsu-loop',
      name: 'SLSU Campus Drive',
      roadClass: 'tertiary',
      width: 7.0,
      points: [
        p(14.1124, 121.5612),
        p(14.1136, 121.5615),
        p(14.1136, 121.5632),
        p(14.1121, 121.5632),
        p(14.1124, 121.5612),
      ],
    }
  );

  // Iconic Lucban Landmarks & Plazas
  const plazaCenter = p(14.1139, 121.5565);
  areas.push({
    id: 'fb-plaza-rizal',
    kind: 'park',
    polygon: rectFootprint(plazaCenter.x, plazaCenter.z, 54, 42),
  });

  // San Luis Obispo Parish Church (north-east side of Plaza Rizal)
  const churchPos = p(14.1140, 121.5578);
  buildings.push({
    id: 'fb-san-luis-church',
    name: 'San Luis Obispo Parish Church',
    kind: 'church',
    height: 18,
    footprint: rectFootprint(churchPos.x, churchPos.z, 26, 46),
    colorSeed: 101,
  });

  // Lucban Municipal Hall (Bahay Pamahalaan)
  const muniPos = p(14.1128, 121.5553);
  buildings.push({
    id: 'fb-municipal-hall',
    name: 'Lucban Municipal Hall',
    kind: 'civic',
    height: 13.5,
    footprint: rectFootprint(muniPos.x, muniPos.z, 34, 24),
    colorSeed: 202,
  });

  // Lucban Public Market
  const marketPos = p(14.1151, 121.5542);
  buildings.push({
    id: 'fb-public-market',
    name: 'Lucban Public Market',
    kind: 'commercial',
    height: 8.5,
    footprint: rectFootprint(marketPos.x, marketPos.z, 40, 30),
    colorSeed: 303,
  });

  // SLSU Main Campus buildings & green
  const slsuCenter = p(14.1129, 121.5624);
  areas.push({
    id: 'fb-slsu-campus',
    kind: 'campus',
    polygon: rectFootprint(slsuCenter.x, slsuCenter.z, 130, 110),
  });
  buildings.push(
    {
      id: 'fb-slsu-admin',
      name: 'SLSU Administration Building',
      kind: 'school',
      height: 13,
      footprint: rectFootprint(slsuCenter.x - 18, slsuCenter.z - 22, 46, 18),
      colorSeed: 401,
    },
    {
      id: 'fb-slsu-eng',
      name: 'SLSU College of Engineering',
      kind: 'school',
      height: 11,
      footprint: rectFootprint(slsuCenter.x + 28, slsuCenter.z + 8, 22, 44),
      colorSeed: 402,
    },
    {
      id: 'fb-slsu-gym',
      name: 'SLSU Gymnasium',
      kind: 'school',
      height: 10,
      footprint: rectFootprint(slsuCenter.x - 24, slsuCenter.z + 24, 38, 24),
      colorSeed: 403,
    }
  );

  // Kamay ni Hesus Shrine
  const kamayPos = p(14.1018, 121.5686);
  areas.push({
    id: 'fb-kamay-park',
    kind: 'park',
    polygon: rectFootprint(kamayPos.x + 20, kamayPos.z, 120, 110),
  });
  buildings.push(
    {
      id: 'fb-kamay-church',
      name: 'Kamay ni Hesus Healing Church',
      kind: 'church',
      height: 20,
      footprint: rectFootprint(kamayPos.x, kamayPos.z, 30, 40),
      colorSeed: 501,
    },
    {
      id: 'fb-kamay-ark',
      name: "Noah's Ark Retreat House",
      kind: 'civic',
      height: 14,
      footprint: rectFootprint(kamayPos.x + 38, kamayPos.z - 24, 24, 42),
      colorSeed: 502,
    }
  );

  // Populate Poblacion town blocks with colorful heritage & commercial buildings
  const rand = seededRand(4328);
  const blockCenters: Array<[number, number, BuildingKind]> = [
    // Along Quezon Ave & Rizal Ave
    [14.1139, 121.5553, 'commercial'],
    [14.1139, 121.5541, 'commercial'],
    [14.1128, 121.5566, 'commercial'],
    [14.1128, 121.5579, 'commercial'],
    [14.1141, 121.5586, 'residential'],
    [14.1151, 121.5554, 'commercial'],
    [14.1151, 121.5566, 'commercial'],
    [14.1151, 121.5578, 'residential'],
    [14.1162, 121.5553, 'residential'],
    [14.1162, 121.5566, 'residential'],
    [14.1116, 121.5553, 'residential'],
    [14.1116, 121.5566, 'residential'],
    [14.1116, 121.5578, 'residential'],
    [14.1134, 121.5594, 'commercial'],
    [14.1123, 121.5594, 'residential'],
    [14.1143, 121.5522, 'residential'],
    [14.1132, 121.5522, 'residential'],
  ];

  let bIdx = 1000;
  for (const [lat, lon, kind] of blockCenters) {
    const base = p(lat, lon);
    // 2x2 cluster of town houses / shophouses per block
    for (let gx = -1; gx <= 1; gx += 2) {
      for (let gz = -1; gz <= 1; gz += 2) {
        const w = 11 + rand() * 8;
        const d = 10 + rand() * 7;
        const bx = base.x + gx * 13 + (rand() - 0.5) * 2;
        const bz = base.z + gz * 12 + (rand() - 0.5) * 2;
        const h = kind === 'commercial' ? 6.5 + rand() * 5.0 : 4.2 + rand() * 4.0;
        buildings.push({
          id: `fb-b-${bIdx++}`,
          kind,
          height: h,
          footprint: rectFootprint(bx, bz, w, d),
          colorSeed: bIdx * 17,
        });
      }
    }
  }

  // Plaza Rizal & boulevard tropical trees
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2;
    trees.push({
      x: plazaCenter.x + Math.cos(angle) * 22,
      z: plazaCenter.z + Math.sin(angle) * 16,
      scale: 0.9 + (i % 3) * 0.15,
      isPalm: i % 2 === 0,
    });
  }

  // Trees along Lucban-Tayabas Rd & SLSU
  for (let i = 0; i < 24; i++) {
    const t = i / 24;
    const roadPt = p(14.1112 - t * 0.01, 121.5646 + t * 0.003);
    trees.push({
      x: roadPt.x + (i % 2 === 0 ? 13 : -13),
      z: roadPt.z,
      scale: 0.95 + (i % 4) * 0.12,
      isPalm: i % 3 === 0,
    });
  }

  cachedStarterWorld = { roads, buildings, areas, trees };
  return cachedStarterWorld;
}

function pointInChunk(x: number, z: number, cx: number, cz: number, pad = 20): boolean {
  const minX = cx * CHUNK_SIZE - pad;
  const maxX = (cx + 1) * CHUNK_SIZE + pad;
  const minZ = cz * CHUNK_SIZE - pad;
  const maxZ = (cz + 1) * CHUNK_SIZE + pad;
  return x >= minX && x <= maxX && z >= minZ && z <= maxZ;
}

export function getFallbackChunk(key: string, cx: number, cz: number): OsmChunkData {
  const starter = buildStarterWorld();

  const roads = starter.roads.filter((r) =>
    r.points.some((pt) => pointInChunk(pt.x, pt.z, cx, cz, 45))
  );
  const buildings = starter.buildings.filter((b) => {
    const first = b.footprint[0];
    return first && pointInChunk(first.x, first.z, cx, cz, 0);
  });
  const areas = starter.areas.filter((a) => {
    const first = a.polygon[0];
    return first && pointInChunk(first.x, first.z, cx, cz, 25);
  });
  const trees = starter.trees.filter((t) => pointInChunk(t.x, t.z, cx, cz, 0));

  // Add subtle tropical trees on empty countryside chunks outside Poblacion
  if (buildings.length === 0 && trees.length < 6) {
    const rand = seededRand(cx * 73856093 ^ cz * 19349663);
    const minX = cx * CHUNK_SIZE + 20;
    const minZ = cz * CHUNK_SIZE + 20;
    for (let i = 0; i < 14; i++) {
      trees.push({
        x: minX + rand() * (CHUNK_SIZE - 40),
        z: minZ + rand() * (CHUNK_SIZE - 40),
        scale: 0.9 + rand() * 0.55,
        isPalm: rand() > 0.45,
      });
    }
  }

  return {
    key,
    cx,
    cz,
    source: 'fallback',
    roads,
    buildings,
    areas,
    trees,
  };
}
