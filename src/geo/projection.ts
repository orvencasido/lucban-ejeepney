// 1:1 Local Tangent-Plane Projection anchored at Lucban Poblacion, Quezon, Philippines
// 1 Three.js world unit = 1 real-world meter
// +X = East, -Z = North (right-handed Three.js coordinate system)

export const ORIGIN_LAT = 14.1135; // Plaza Rizal / San Luis Obispo Parish Church
export const ORIGIN_LON = 121.5566;

const METERS_PER_DEG_LAT = 110639.0; // Accurate at ~14.1° N
const METERS_PER_DEG_LON = 111320.0 * Math.cos((ORIGIN_LAT * Math.PI) / 180);

export const CHUNK_SIZE = 360; // 360m x 360m chunks for fast OSM Overpass streaming

export interface WorldPoint {
  x: number;
  z: number;
}

export interface LatLon {
  lat: number;
  lon: number;
}

export function latLonToWorld(lat: number, lon: number): WorldPoint {
  const x = (lon - ORIGIN_LON) * METERS_PER_DEG_LON;
  const z = -(lat - ORIGIN_LAT) * METERS_PER_DEG_LAT;
  return { x, z };
}

export function worldToLatLon(x: number, z: number): LatLon {
  const lat = ORIGIN_LAT - z / METERS_PER_DEG_LAT;
  const lon = ORIGIN_LON + x / METERS_PER_DEG_LON;
  return { lat, lon };
}

export function getChunkCoords(x: number, z: number): { cx: number; cz: number } {
  return {
    cx: Math.floor(x / CHUNK_SIZE),
    cz: Math.floor(z / CHUNK_SIZE),
  };
}

export function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export function getChunkBBox(cx: number, cz: number): {
  south: number;
  west: number;
  north: number;
  east: number;
} {
  // Small 14m overlap ensures roads & buildings crossing chunk borders connect seamlessly
  const pad = 14;
  const minX = cx * CHUNK_SIZE - pad;
  const maxX = (cx + 1) * CHUNK_SIZE + pad;
  const minZ = cz * CHUNK_SIZE - pad;
  const maxZ = (cz + 1) * CHUNK_SIZE + pad;

  const sw = worldToLatLon(minX, maxZ);
  const ne = worldToLatLon(maxX, minZ);
  return {
    south: sw.lat,
    west: sw.lon,
    north: ne.lat,
    east: ne.lon,
  };
}

export interface LucbanLandmark {
  id: string;
  name: string;
  subtitle: string;
  lat: number;
  lon: number;
  headingDeg: number; // Initial vehicle heading in degrees (0 = North, 90 = East)
  routeLabel: string;
}

export const LUCBAN_LANDMARKS: LucbanLandmark[] = [
  {
    id: 'plaza-rizal',
    name: 'Plaza Rizal & San Luis Church',
    subtitle: 'Poblacion Town Center',
    lat: 14.1135,
    lon: 121.5562,
    headingDeg: 90,
    routeLabel: 'LUCBAN - POBLACION',
  },
  {
    id: 'municipal-hall',
    name: 'Lucban Municipal Hall',
    subtitle: 'Bahay Pamahalaan • Quezon Ave',
    lat: 14.1132,
    lon: 121.5551,
    headingDeg: 90,
    routeLabel: 'POBLACION - BAYAN',
  },
  {
    id: 'slsu',
    name: 'Southern Luzon State University',
    subtitle: 'SLSU Main Campus • Quezon Ave',
    lat: 14.1124,
    lon: 121.5618,
    headingDeg: 110,
    routeLabel: 'POBLACION - SLSU',
  },
  {
    id: 'kamay-ni-hesus',
    name: 'Kamay ni Hesus Shrine',
    subtitle: 'Brgy. Tinamnan • Lucban–Tayabas Rd',
    lat: 14.1018,
    lon: 121.5675,
    headingDeg: 155,
    routeLabel: 'KAMAY NI HESUS',
  },
  {
    id: 'public-market',
    name: 'Lucban Public Market',
    subtitle: 'Longganisa & Pahiyas Hub',
    lat: 14.1151,
    lon: 121.5548,
    headingDeg: 180,
    routeLabel: 'PALENGKE - BAYAN',
  },
];
