import * as THREE from 'three';
import { chunkKey, getChunkCoords } from '../geo/projection';
import { getFallbackChunk } from '../osm/fallbackData';
import { OverpassClient } from '../osm/overpassClient';
import type { BuildingCollider, OsmRoad } from '../osm/types';
import {
  buildChunkObject,
  disposeChunkObject,
  setChunkPropsNightMode,
  type BuiltChunk,
} from './chunkMeshBuilder';
import {
  createLucbanLandmarks,
  type CustomLandmarksResult,
} from './lucbanLandmarks';

export type TimeOfDay = 'day' | 'sunset' | 'night';

interface LightingPreset {
  skyTop: number;
  skyHorizon: number;
  fogColor: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
}

const LIGHTING_PRESETS: Record<TimeOfDay, LightingPreset> = {
  day: {
    skyTop: 0x3b8eea,
    skyHorizon: 0xb8e0ff,
    fogColor: 0xb8dff8,
    sunColor: 0xfff5de,
    sunIntensity: 1.9,
    sunPos: [95, 145, 70],
    hemiSky: 0xdff2ff,
    hemiGround: 0x5c7c48,
    hemiIntensity: 0.9,
  },
  sunset: {
    skyTop: 0x2e3b6e,
    skyHorizon: 0xf7995b,
    fogColor: 0xe89668,
    sunColor: 0xff9a52,
    sunIntensity: 1.65,
    sunPos: [-130, 48, 85],
    hemiSky: 0xffbd8a,
    hemiGround: 0x45353a,
    hemiIntensity: 0.72,
  },
  night: {
    skyTop: 0x070d1f,
    skyHorizon: 0x162442,
    fogColor: 0x0f1a33,
    sunColor: 0x8bb6ff,
    sunIntensity: 0.45,
    sunPos: [-70, 120, -60],
    hemiSky: 0x29406e,
    hemiGround: 0x101824,
    hemiIntensity: 0.42,
  },
};

export interface StreamStatus {
  liveChunks: number;
  totalChunks: number;
  loading: boolean;
}

export class WorldManager {
  private readonly scene: THREE.Scene;
  private readonly overpass = new OverpassClient();
  private readonly chunks = new Map<string, BuiltChunk>();
  private readonly pendingOsm = new Set<string>();
  private readonly fetchedOsm = new Set<string>();

  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly groundPlane: THREE.Mesh;
  private readonly mountainGroup: THREE.Group;
  private readonly landmarks: CustomLandmarksResult;
  private timeOfDay: TimeOfDay = 'day';
  private pahiyasEnabled = true;
  private lastCenterKey = '';

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // Ground plane that moves with the vehicle (stylized tropical Lucban grass/soil)
    const groundGeom = new THREE.PlaneGeometry(3600, 3600);
    groundGeom.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x7cb868,
      roughness: 0.96,
      metalness: 0.0,
    });
    this.groundPlane = new THREE.Mesh(groundGeom, groundMat);
    this.groundPlane.position.y = -0.02;
    this.groundPlane.receiveShadow = true;
    this.scene.add(this.groundPlane);

    // Distant stylized Mt. Banahaw silhouette on the SW horizon
    this.mountainGroup = this.createMountBanahawBackdrop();
    this.scene.add(this.mountainGroup);

    // Custom 1:1 hand-crafted Lucban, Quezon landmarks (San Luis Church, Plaza Rizal, Municipal Hall, SLSU, Kamay ni Hesus)
    this.landmarks = createLucbanLandmarks();
    this.scene.add(this.landmarks.group);

    // Lighting
    this.hemiLight = new THREE.HemisphereLight(0xdff2ff, 0x5c7c48, 0.9);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5de, 1.9);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    const d = 115;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.setTimeOfDay('day');
  }

  private createMountBanahawBackdrop(): THREE.Group {
    const group = new THREE.Group();
    const matFar = new THREE.MeshStandardMaterial({
      color: 0x3b6e5c,
      roughness: 0.95,
      flatShading: true,
    });
    const matMid = new THREE.MeshStandardMaterial({
      color: 0x4b8565,
      roughness: 0.95,
      flatShading: true,
    });

    // Main Mt. Banahaw cone (SW of Lucban: -X, +Z)
    const mainPeak = new THREE.Mesh(new THREE.ConeGeometry(460, 340, 7), matFar);
    mainPeak.position.set(-1050, 150, 920);
    group.add(mainPeak);

    // Mt. Banahaw de Lucban shoulder
    const shoulder = new THREE.Mesh(new THREE.ConeGeometry(340, 240, 7), matMid);
    shoulder.position.set(-760, 105, 680);
    group.add(shoulder);

    // Mt. Cristobal / Sierra Madre ridges
    const ridge1 = new THREE.Mesh(new THREE.ConeGeometry(360, 210, 6), matFar);
    ridge1.position.set(-1250, 90, 420);
    group.add(ridge1);

    const ridge2 = new THREE.Mesh(new THREE.ConeGeometry(380, 175, 6), matMid);
    ridge2.position.set(1100, 75, -950);
    group.add(ridge2);

    return group;
  }

  setTimeOfDay(mode: TimeOfDay): void {
    this.timeOfDay = mode;
    const p = LIGHTING_PRESETS[mode];

    this.scene.background = new THREE.Color(p.skyHorizon);
    this.scene.fog = new THREE.FogExp2(p.fogColor, mode === 'night' ? 0.0022 : 0.00145);

    this.sunLight.color.setHex(p.sunColor);
    this.sunLight.intensity = p.sunIntensity;
    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity;

    const isLowLight = mode === 'night' || mode === 'sunset';
    this.landmarks.setNightMode(isLowLight);
    setChunkPropsNightMode(isLowLight);
  }

  togglePahiyasMode(): boolean {
    this.pahiyasEnabled = !this.pahiyasEnabled;
    this.landmarks.setPahiyasMode(this.pahiyasEnabled);
    return this.pahiyasEnabled;
  }

  getTimeOfDay(): TimeOfDay {
    return this.timeOfDay;
  }

  update(playerX: number, playerZ: number): void {
    // Keep ground plane, distant mountains, and shadow frustum centered on player
    this.groundPlane.position.x = playerX;
    this.groundPlane.position.z = playerZ;
    this.mountainGroup.position.x = playerX;
    this.mountainGroup.position.z = playerZ;

    const p = LIGHTING_PRESETS[this.timeOfDay];
    this.sunLight.position.set(
      playerX + p.sunPos[0],
      p.sunPos[1],
      playerZ + p.sunPos[2]
    );
    this.sunLight.target.position.set(playerX, 0, playerZ);
    this.sunLight.target.updateMatrixWorld();

    // Stream 3x3 chunks around player
    const { cx, cz } = getChunkCoords(playerX, playerZ);
    const centerKey = chunkKey(cx, cz);
    if (centerKey === this.lastCenterKey) return;
    this.lastCenterKey = centerKey;

    const needed = new Set<string>();
    const radius = 1; // 3x3 = ~1.08km x 1.08km loaded at once
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dz = -radius; dz <= radius; dz++) {
        const ncx = cx + dx;
        const ncz = cz + dz;
        const key = chunkKey(ncx, ncz);
        needed.add(key);

        if (!this.chunks.has(key)) {
          // Immediately place starter/fallback chunk so there is never an empty void
          const fallback = getFallbackChunk(key, ncx, ncz);
          const built = buildChunkObject(fallback, this.landmarks.exclusionZones);
          this.chunks.set(key, built);
          this.scene.add(built.group);
        }

        if (!this.fetchedOsm.has(key) && !this.pendingOsm.has(key)) {
          this.requestLiveOsmChunk(key, ncx, ncz);
        }
      }
    }

    // Unload far chunks (> 2 chunks away) to keep memory & FPS rock-solid
    for (const [key, built] of this.chunks.entries()) {
      const dist = Math.max(Math.abs(built.data.cx - cx), Math.abs(built.data.cz - cz));
      if (dist > 2 && !needed.has(key)) {
        this.scene.remove(built.group);
        disposeChunkObject(built);
        this.chunks.delete(key);
        this.fetchedOsm.delete(key);
      }
    }
  }

  private requestLiveOsmChunk(key: string, cx: number, cz: number): void {
    this.pendingOsm.add(key);
    this.overpass
      .fetchChunk(key, cx, cz)
      .then((osmData) => {
        this.pendingOsm.delete(key);
        if (!osmData) return;

        // Only replace if chunk is still active and has meaningful OSM features
        const existing = this.chunks.get(key);
        if (!existing) return;

        const hasData =
          osmData.roads.length > 0 ||
          osmData.buildings.length > 0 ||
          osmData.areas.length > 0;
        if (!hasData) {
          this.fetchedOsm.add(key);
          return;
        }

        this.scene.remove(existing.group);
        disposeChunkObject(existing);

        const rebuilt = buildChunkObject(osmData, this.landmarks.exclusionZones);
        this.chunks.set(key, rebuilt);
        this.scene.add(rebuilt.group);
        this.fetchedOsm.add(key);
      })
      .catch(() => {
        this.pendingOsm.delete(key);
      });
  }

  getStreamStatus(): StreamStatus {
    let liveChunks = 0;
    for (const built of this.chunks.values()) {
      if (built.data.source === 'osm') liveChunks++;
    }
    return {
      liveChunks,
      totalChunks: this.chunks.size,
      loading: this.pendingOsm.size > 0,
    };
  }

  getAllRoads(): OsmRoad[] {
    const out: OsmRoad[] = [];
    for (const built of this.chunks.values()) {
      for (const r of built.data.roads) out.push(r);
    }
    return out;
  }

  getNearestRoadName(x: number, z: number): string {
    let bestDistSq = 45 * 45;
    let bestName = 'Lucban, Quezon';

    for (const built of this.chunks.values()) {
      for (const road of built.data.roads) {
        const pts = road.points;
        for (let i = 0; i < pts.length - 1; i++) {
          const dSq = distToSegmentSq(x, z, pts[i].x, pts[i].z, pts[i + 1].x, pts[i + 1].z);
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestName = road.name;
          }
        }
      }
    }
    return bestName;
  }

  findNearestRoadPose(
    x: number,
    z: number
  ): { x: number; z: number; headingDeg: number; name: string } | null {
    let bestDistSq = 90 * 90;
    let best: { x: number; z: number; headingDeg: number; name: string } | null = null;

    for (const built of this.chunks.values()) {
      for (const road of built.data.roads) {
        if (road.roadClass === 'footway') continue;
        const pts = road.points;
        for (let i = 0; i < pts.length - 1; i++) {
          const ax = pts[i].x;
          const az = pts[i].z;
          const bx = pts[i + 1].x;
          const bz = pts[i + 1].z;
          const abx = bx - ax;
          const abz = bz - az;
          const lenSq = abx * abx + abz * abz;
          if (lenSq < 0.25) continue;
          const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / lenSq));
          const cx = ax + t * abx;
          const cz = az + t * abz;
          const dx = x - cx;
          const dz = z - cz;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            // Convert road direction vector (abx, abz) to compass heading degrees (0 = North/-Z, 90 = East/+X)
            const headingDeg = (Math.atan2(abx, -abz) * 180) / Math.PI;
            best = { x: cx, z: cz, headingDeg, name: road.name };
          }
        }
      }
    }
    return best;
  }

  resolveCollision(
    x: number,
    z: number,
    radius: number
  ): { x: number; z: number; collided: boolean } {
    let nx = x;
    let nz = z;
    let collided = false;

    const colliderSets: BuildingCollider[][] = [this.landmarks.colliders];
    for (const built of this.chunks.values()) {
      colliderSets.push(built.colliders);
    }

    for (const colliders of colliderSets) {
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        // Quick broadphase check
        if (
          nx + radius < c.minX ||
          nx - radius > c.maxX ||
          nz + radius < c.minZ ||
          nz - radius > c.maxZ
        ) {
          continue;
        }

        if (c.polygon && c.polygon.length >= 3) {
          const poly = c.polygon;
          const inside = pointInPolygon(nx, nz, poly);
          let bestDistSq = Infinity;
          let bestCx = nx;
          let bestCz = nz;

          for (let j = 0; j < poly.length; j++) {
            const a = poly[j];
            const b = poly[(j + 1) % poly.length];
            const abx = b.x - a.x;
            const abz = b.z - a.z;
            const lenSq = abx * abx + abz * abz;
            if (lenSq < 0.0001) continue;
            const t = Math.max(0, Math.min(1, ((nx - a.x) * abx + (nz - a.z) * abz) / lenSq));
            const ex = a.x + t * abx;
            const ez = a.z + t * abz;
            const dSq = (nx - ex) * (nx - ex) + (nz - ez) * (nz - ez);
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              bestCx = ex;
              bestCz = ez;
            }
          }

          if (inside || bestDistSq < radius * radius) {
            collided = true;
            const dx = nx - bestCx;
            const dz = nz - bestCz;
            const dist = Math.sqrt(bestDistSq);
            if (inside) {
              // Push out past the nearest wall edge
              if (dist > 0.001) {
                nx = bestCx - (dx / dist) * radius;
                nz = bestCz - (dz / dist) * radius;
              } else {
                nx += radius;
              }
            } else if (dist > 0.001) {
              const push = radius - dist;
              nx += (dx / dist) * push;
              nz += (dz / dist) * push;
            }
          }
          continue;
        }

        // Closest point on AABB to circle center (for axis-aligned custom landmarks)
        const closestX = Math.max(c.minX, Math.min(nx, c.maxX));
        const closestZ = Math.max(c.minZ, Math.min(nz, c.maxZ));
        const dx = nx - closestX;
        const dz = nz - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          collided = true;
          if (distSq > 0.0001) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            nx += (dx / dist) * push;
            nz += (dz / dist) * push;
          } else {
            // Center is inside box; push out along shortest axis
            const ox = c.halfW - Math.abs(nx - c.cx);
            const oz = c.halfD - Math.abs(nz - c.cz);
            if (ox < oz) {
              nx += nx < c.cx ? -(ox + radius) : ox + radius;
            } else {
              nz += nz < c.cz ? -(oz + radius) : oz + radius;
            }
          }
        }
      }
    }

    return { x: nx, z: nz, collided };
  }
}

function distToSegmentSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 0.0001) {
    const dx = px - ax;
    const dz = pz - az;
    return dx * dx + dz * dz;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
  const cx = ax + t * abx;
  const cz = az + t * abz;
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz;
}

function pointInPolygon(
  x: number,
  z: number,
  poly: Array<{ x: number; z: number }>
): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    const intersect =
      zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}
