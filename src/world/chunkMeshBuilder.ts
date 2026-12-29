import * as THREE from 'three';
import type {
  AreaKind,
  BuildingCollider,
  BuildingKind,
  OsmBuilding,
  OsmChunkData,
  OsmRoad,
  RoadClass,
} from '../osm/types';

// Shared procedural textures & materials for crisp stylized 60 FPS rendering
let sharedMaterials: ReturnType<typeof createSharedMaterials> | null = null;

function makeRoadTexture(hasYellowCenter: boolean, hasDashed: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Stylized warm charcoal asphalt
  ctx.fillStyle = '#383d46';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle asphalt grain
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 240; i++) {
    const rx = (i * 53) % 256;
    const ry = (i * 97) % 256;
    ctx.fillRect(rx, ry, 2, 2);
  }

  // Sidewalks / curbs on left and right edges
  ctx.fillStyle = '#aeb6bf';
  ctx.fillRect(0, 0, 14, 256);
  ctx.fillRect(242, 0, 14, 256);

  // Crisp edge lines
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(18, 0, 4, 256);
  ctx.fillRect(234, 0, 4, 256);

  // Center lane marking
  if (hasYellowCenter) {
    ctx.fillStyle = '#f5c542';
    ctx.fillRect(124, 0, 8, 256);
  } else if (hasDashed) {
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.fillRect(125, 24, 6, 92);
    ctx.fillRect(125, 152, 6, 92);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeFacadeTexture(baseHex: string, windowLit: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle floor ledge bands
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.fillRect(0, 0, 128, 6);
  ctx.fillRect(0, 64, 128, 6);

  // Stylized windows (2 rows x 3 columns)
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const wx = 12 + col * 40;
      const wy = 16 + row * 64;
      // Window frame
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillRect(wx - 2, wy - 2, 28, 34);
      // Glass
      ctx.fillStyle = windowLit ? '#ffe6a3' : '#3a5772';
      ctx.fillRect(wx, wy, 24, 30);
      // Highlight reflection
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(wx + 2, wy + 2, 8, 26);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSharedMaterials() {
  const roadPrimary = new THREE.MeshStandardMaterial({
    map: makeRoadTexture(true, false),
    roughness: 0.85,
    metalness: 0.05,
  });
  const roadSecondary = new THREE.MeshStandardMaterial({
    map: makeRoadTexture(false, true),
    roughness: 0.88,
    metalness: 0.04,
  });
  const roadLocal = new THREE.MeshStandardMaterial({
    map: makeRoadTexture(false, false),
    roughness: 0.92,
    metalness: 0.02,
  });

  // Vibrant stylized Philippine town building palette (Pahiyas & Quezon heritage inspired)
  const paletteHexes = [
    '#f6ebd8', // Warm Heritage Cream
    '#f2d3b1', // Sun-baked Ochre
    '#e8b49a', // Soft Terracotta Peach
    '#d9e6d0', // Tropical Sage
    '#cde2ec', // Lucban Sky Pastel
    '#f4e2c1', // Kapiz Shell Ivory
    '#e6c9c2', // Dusty Coral
  ];

  const facadeMaterials = paletteHexes.map(
    (hex) =>
      new THREE.MeshStandardMaterial({
        map: makeFacadeTexture(hex, false),
        roughness: 0.82,
        metalness: 0.04,
      })
  );

  const churchWall = new THREE.MeshStandardMaterial({
    color: 0xe8dfd0,
    roughness: 0.9,
    metalness: 0.02,
  });
  const civicWall = new THREE.MeshStandardMaterial({
    map: makeFacadeTexture('#edf1f4', false),
    roughness: 0.78,
    metalness: 0.06,
  });
  const schoolWall = new THREE.MeshStandardMaterial({
    map: makeFacadeTexture('#e2efe2', false),
    roughness: 0.8,
    metalness: 0.04,
  });

  const roofColors = [0xc2543d, 0x3b6782, 0x8b5a3c, 0x4d775b, 0x6f7a85];
  const roofMaterials = roofColors.map(
    (c) =>
      new THREE.MeshStandardMaterial({
        color: c,
        roughness: 0.72,
        metalness: 0.12,
      })
  );

  const areaMaterials: Record<AreaKind, THREE.MeshStandardMaterial> = {
    park: new THREE.MeshStandardMaterial({ color: 0x5ab868, roughness: 0.95 }),
    grass: new THREE.MeshStandardMaterial({ color: 0x6fc472, roughness: 0.96 }),
    campus: new THREE.MeshStandardMaterial({ color: 0x84c77b, roughness: 0.92 }),
    plaza: new THREE.MeshStandardMaterial({ color: 0xd9cbb8, roughness: 0.88 }),
    water: new THREE.MeshStandardMaterial({ color: 0x3ca3d8, roughness: 0.25, metalness: 0.15 }),
  };

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7b5438, roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f8f4e, roughness: 0.85 });
  const palmLeafMat = new THREE.MeshStandardMaterial({ color: 0x3ca355, roughness: 0.82 });

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x555e68, roughness: 0.78, metalness: 0.35 });
  const lampHeadMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffc857,
    emissiveIntensity: 0.2,
    roughness: 0.25,
  });
  const awningMats = [0xd64538, 0x168a63, 0x2665a8, 0xe89b2d].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.72 })
  );

  return {
    roadPrimary,
    roadSecondary,
    roadLocal,
    facadeMaterials,
    churchWall,
    civicWall,
    schoolWall,
    roofMaterials,
    areaMaterials,
    trunkMat,
    leafMat,
    palmLeafMat,
    poleMat,
    lampHeadMat,
    awningMats,
  };
}

export function setChunkPropsNightMode(isNightOrSunset: boolean): void {
  const mats = getMaterials();
  mats.lampHeadMat.emissiveIntensity = isNightOrSunset ? 2.6 : 0.2;
}

function getMaterials() {
  if (!sharedMaterials) {
    sharedMaterials = createSharedMaterials();
  }
  return sharedMaterials;
}

function roadElevationOffset(rc: RoadClass): number {
  switch (rc) {
    case 'primary':
      return 0.12;
    case 'secondary':
      return 0.10;
    case 'tertiary':
      return 0.08;
    case 'residential':
      return 0.06;
    default:
      return 0.04;
  }
}

function buildRoadMesh(road: OsmRoad): THREE.Mesh | null {
  const pts = road.points;
  if (pts.length < 2) return null;

  const halfW = road.width * 0.5;
  const y = roadElevationOffset(road.roadClass);

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  let distAcc = 0;
  let vCount = 0;

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.25) continue;

    // Perpendicular vector in XZ plane
    const nx = -dz / len;
    const nz = dx / len;

    const alx = a.x + nx * halfW;
    const alz = a.z + nz * halfW;
    const arx = a.x - nx * halfW;
    const arz = a.z - nz * halfW;

    const blx = b.x + nx * halfW;
    const blz = b.z + nz * halfW;
    const brx = b.x - nx * halfW;
    const brz = b.z - nz * halfW;

    const v0 = distAcc / 12;
    const v1 = (distAcc + len) / 12;
    distAcc += len;

    positions.push(
      alx, y, alz,
      arx, y, arz,
      blx, y, blz,
      brx, y, brz
    );
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    uvs.push(0, v0, 1, v0, 0, v1, 1, v1);

    indices.push(
      vCount, vCount + 2, vCount + 1,
      vCount + 1, vCount + 2, vCount + 3
    );
    vCount += 4;
  }

  if (vCount === 0) return null;

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);

  const mats = getMaterials();
  const mat =
    road.roadClass === 'primary'
      ? mats.roadPrimary
      : road.roadClass === 'secondary' || road.roadClass === 'tertiary'
      ? mats.roadSecondary
      : mats.roadLocal;

  const mesh = new THREE.Mesh(geom, mat);
  mesh.receiveShadow = true;
  return mesh;
}

function buildBuildingMesh(
  b: OsmBuilding,
  colliders: BuildingCollider[]
): THREE.Object3D | null {
  const fp = b.footprint;
  if (fp.length < 3) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  // THREE.Shape works in 2D (x, y). After rotateX(-Math.PI / 2), (x, y) -> (x, 0, -y),
  // so we feed (pt.x, -pt.z) to map cleanly into world (x, z).
  const shape = new THREE.Shape();
  for (let i = 0; i < fp.length; i++) {
    const pt = fp[i];
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.z < minZ) minZ = pt.z;
    if (pt.z > maxZ) maxZ = pt.z;
    if (i === 0) shape.moveTo(pt.x, -pt.z);
    else shape.lineTo(pt.x, -pt.z);
  }
  shape.closePath();

  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;
  if (spanX < 1.5 || spanZ < 1.5) return null;

  // Register exact 2D polygon + AABB broadphase collider for smooth vehicle bumping on diagonal streets
  colliders.push({
    minX,
    maxX,
    minZ,
    maxZ,
    cx: (minX + maxX) * 0.5,
    cz: (minZ + maxZ) * 0.5,
    halfW: spanX * 0.5,
    halfD: spanZ * 0.5,
    polygon: fp,
  });

  const mats = getMaterials();
  const wallMat = pickWallMaterial(b.kind, b.colorSeed, mats);
  const roofMat = mats.roofMaterials[Math.abs(b.colorSeed) % mats.roofMaterials.length];

  const extrudeGeom = new THREE.ExtrudeGeometry(shape, {
    depth: b.height,
    bevelEnabled: false,
    curveSegments: 1,
  });
  extrudeGeom.rotateX(-Math.PI / 2);

  // Normalize UVs so window facades repeat at real-world 1:1 scale (~6m per repeat)
  const uvAttr = extrudeGeom.attributes.uv;
  for (let i = 0; i < uvAttr.count; i++) {
    uvAttr.setXY(i, uvAttr.getX(i) / 7.5, uvAttr.getY(i) / 6.5);
  }
  uvAttr.needsUpdate = true;

  const buildingMesh = new THREE.Mesh(extrudeGeom, [roofMat, wallMat]);
  buildingMesh.castShadow = true;
  buildingMesh.receiveShadow = true;

  // Add recognizable Filipino roof eaves & ground-floor shophouse/sari-sari awnings
  if (b.kind === 'commercial' || (b.kind === 'residential' && Math.abs(b.colorSeed) % 2 === 0)) {
    const group = new THREE.Group();
    group.add(buildingMesh);

    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;

    // Subtle overhanging corrugated/terracotta roof cap
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(spanX + 0.7, 36), 0.35, Math.min(spanZ + 0.7, 36)),
      roofMat
    );
    cap.position.set(cx, b.height + 0.16, cz);
    group.add(cap);

    // Colorful Filipino sari-sari store / shophouse front awning
    if (b.kind === 'commercial' && spanX >= 5 && spanZ >= 5) {
      const awningMat = mats.awningMats[Math.abs(b.colorSeed) % mats.awningMats.length];
      const awningW = Math.min(spanX * 0.78, 12);
      const awning = new THREE.Mesh(new THREE.BoxGeometry(awningW, 0.16, 1.5), awningMat);
      awning.position.set(cx, 3.1, minZ - 0.65);
      awning.rotation.x = 0.28;
      group.add(awning);
    }

    return group;
  }

  // Add a stylized church bell tower + cross on non-excluded chapels
  if (b.kind === 'church') {
    const group = new THREE.Group();
    group.add(buildingMesh);

    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const tower = new THREE.Mesh(
      new THREE.BoxGeometry(6.5, 9, 6.5),
      mats.churchWall
    );
    tower.position.set(cx, b.height + 4.5, cz);
    tower.castShadow = true;
    group.add(tower);

    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(4.8, 6.5, 4),
      mats.roofMaterials[0]
    );
    spire.position.set(cx, b.height + 12.2, cz);
    spire.rotation.y = Math.PI / 4;
    spire.castShadow = true;
    group.add(spire);

    return group;
  }

  return buildingMesh;
}

function pickWallMaterial(
  kind: BuildingKind,
  seed: number,
  mats: ReturnType<typeof createSharedMaterials>
): THREE.MeshStandardMaterial {
  if (kind === 'church') return mats.churchWall;
  if (kind === 'civic') return mats.civicWall;
  if (kind === 'school') return mats.schoolWall;
  return mats.facadeMaterials[Math.abs(seed) % mats.facadeMaterials.length];
}

function buildAreaMesh(
  polygon: Array<{ x: number; z: number }>,
  kind: AreaKind
): THREE.Mesh | null {
  if (polygon.length < 3) return null;
  const shape = new THREE.Shape();
  for (let i = 0; i < polygon.length; i++) {
    const pt = polygon[i];
    if (i === 0) shape.moveTo(pt.x, -pt.z);
    else shape.lineTo(pt.x, -pt.z);
  }
  shape.closePath();

  const geom = new THREE.ShapeGeometry(shape);
  geom.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geom, getMaterials().areaMaterials[kind]);
  mesh.position.y = kind === 'water' ? 0.025 : 0.015;
  mesh.receiveShadow = true;
  return mesh;
}

function buildTreesGroup(trees: OsmChunkData['trees']): THREE.Group | null {
  if (trees.length === 0) return null;
  const mats = getMaterials();
  const group = new THREE.Group();

  const count = trees.length;
  const trunkGeom = new THREE.CylinderGeometry(0.22, 0.35, 3.6, 6);
  const canopyGeom = new THREE.DodecahedronGeometry(2.3, 0);

  const trunks = new THREE.InstancedMesh(trunkGeom, mats.trunkMat, count);
  const canopies = new THREE.InstancedMesh(canopyGeom, mats.leafMat, count);
  trunks.castShadow = true;
  canopies.castShadow = true;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const t = trees[i];
    const s = t.scale;

    dummy.position.set(t.x, 1.8 * s, t.z);
    dummy.scale.set(s, t.isPalm ? s * 1.45 : s, s);
    dummy.rotation.set(0, i * 1.1, 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x, (t.isPalm ? 5.2 : 4.2) * s, t.z);
    dummy.scale.set(
      t.isPalm ? s * 1.15 : s * 1.05,
      t.isPalm ? s * 0.55 : s * 0.9,
      t.isPalm ? s * 1.15 : s * 1.05
    );
    dummy.updateMatrix();
    canopies.setMatrixAt(i, dummy.matrix);
  }

  trunks.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  group.add(trunks, canopies);
  return group;
}

function buildRoadStreetlights(roads: OsmRoad[]): THREE.Group | null {
  const spots: Array<{ x: number; z: number; angle: number }> = [];

  for (const road of roads) {
    if (road.roadClass !== 'primary' && road.roadClass !== 'secondary' && road.roadClass !== 'tertiary') {
      continue;
    }
    const pts = road.points;
    const offset = road.width * 0.5 + 1.1;
    let acc = 0;
    const spacing = 38;

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 1) continue;

      const nx = -dz / len;
      const nz = dx / len;
      const angle = Math.atan2(nx, nz);

      let d = spacing - (acc % spacing);
      while (d < len && spots.length < 70) {
        const t = d / len;
        const side = spots.length % 2 === 0 ? 1 : -1;
        spots.push({
          x: a.x + dx * t + nx * offset * side,
          z: a.z + dz * t + nz * offset * side,
          angle: side > 0 ? angle + Math.PI : angle,
        });
        d += spacing;
      }
      acc += len;
    }
  }

  if (spots.length === 0) return null;
  const mats = getMaterials();
  const group = new THREE.Group();

  const poleGeom = new THREE.CylinderGeometry(0.1, 0.14, 6.8, 6);
  const lampGeom = new THREE.BoxGeometry(0.45, 0.18, 0.85);
  const poles = new THREE.InstancedMesh(poleGeom, mats.poleMat, spots.length);
  const lamps = new THREE.InstancedMesh(lampGeom, mats.lampHeadMat, spots.length);

  const dummy = new THREE.Object3D();
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    dummy.position.set(s.x, 3.4, s.z);
    dummy.rotation.set(0, s.angle, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);

    dummy.position.set(
      s.x + Math.sin(s.angle) * 0.7,
      6.75,
      s.z + Math.cos(s.angle) * 0.7
    );
    dummy.updateMatrix();
    lamps.setMatrixAt(i, dummy.matrix);
  }

  poles.instanceMatrix.needsUpdate = true;
  lamps.instanceMatrix.needsUpdate = true;
  group.add(poles, lamps);
  return group;
}

export interface BuiltChunk {
  group: THREE.Group;
  colliders: BuildingCollider[];
  data: OsmChunkData;
}

export function buildChunkObject(
  data: OsmChunkData,
  exclusionZones: Array<{ x: number; z: number; radius: number }> = []
): BuiltChunk {
  const group = new THREE.Group();
  group.name = `chunk_${data.key}`;
  const colliders: BuildingCollider[] = [];

  for (const area of data.areas) {
    const mesh = buildAreaMesh(area.polygon, area.kind);
    if (mesh) group.add(mesh);
  }

  for (const road of data.roads) {
    const mesh = buildRoadMesh(road);
    if (mesh) group.add(mesh);
  }

  for (const b of data.buildings) {
    // Skip generic OSM boxes right on top of our custom hand-crafted Lucban landmarks
    const fp0 = b.footprint[0];
    if (
      fp0 &&
      exclusionZones.some(
        (ez) => (fp0.x - ez.x) ** 2 + (fp0.z - ez.z) ** 2 < ez.radius * ez.radius
      )
    ) {
      continue;
    }
    const obj = buildBuildingMesh(b, colliders);
    if (obj) group.add(obj);
  }

  const lightsObj = buildRoadStreetlights(data.roads);
  if (lightsObj) group.add(lightsObj);

  const treesObj = buildTreesGroup(data.trees);
  if (treesObj) group.add(treesObj);

  return { group, colliders, data };
}

export function disposeChunkObject(built: BuiltChunk): void {
  built.group.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
      obj.geometry.dispose();
    }
  });
}
