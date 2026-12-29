import type { WorldPoint } from '../geo/projection';

export type RoadClass =
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'residential'
  | 'service'
  | 'footway';

export interface OsmRoad {
  id: string;
  name: string;
  roadClass: RoadClass;
  width: number;
  points: WorldPoint[];
  oneway?: boolean;
}

export type BuildingKind =
  | 'church'
  | 'civic'
  | 'school'
  | 'commercial'
  | 'residential';

export interface OsmBuilding {
  id: string;
  name?: string;
  kind: BuildingKind;
  height: number;
  footprint: WorldPoint[];
  colorSeed: number;
}

export type AreaKind = 'park' | 'grass' | 'water' | 'plaza' | 'campus';

export interface OsmArea {
  id: string;
  kind: AreaKind;
  polygon: WorldPoint[];
}

export interface OsmTree {
  x: number;
  z: number;
  scale: number;
  isPalm: boolean;
}

export interface BuildingCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  polygon?: WorldPoint[];
}

export interface OsmChunkData {
  key: string;
  cx: number;
  cz: number;
  source: 'osm' | 'fallback';
  roads: OsmRoad[];
  buildings: OsmBuilding[];
  areas: OsmArea[];
  trees: OsmTree[];
}
