import * as THREE from 'three';
import { latLonToWorld } from '../geo/projection';
import type { BuildingCollider } from '../osm/types';

export interface CustomLandmarksResult {
  group: THREE.Group;
  colliders: BuildingCollider[];
  exclusionZones: Array<{ x: number; z: number; radius: number }>;
  setNightMode: (isNightOrSunset: boolean) => void;
  setPahiyasMode: (enabled: boolean) => void;
}

function addBoxCollider(
  colliders: BuildingCollider[],
  cx: number,
  cz: number,
  w: number,
  d: number
): void {
  const hw = w * 0.5;
  const hd = d * 0.5;
  colliders.push({
    minX: cx - hw,
    maxX: cx + hw,
    minZ: cz - hd,
    maxZ: cz + hd,
    cx,
    cz,
    halfW: hw,
    halfD: hd,
  });
}

// Builds iconic 1:1 scale 3D landmarks of Lucban, Quezon at their exact real-world GPS positions
export function createLucbanLandmarks(): CustomLandmarksResult {
  const group = new THREE.Group();
  group.name = 'lucban_custom_landmarks';
  const colliders: BuildingCollider[] = [];
  const exclusionZones: Array<{ x: number; z: number; radius: number }> = [];
  const nightLamps: THREE.MeshStandardMaterial[] = [];
  const pahiyasDecorGroup = new THREE.Group();
  group.add(pahiyasDecorGroup);

  // Shared landmark materials
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xded3be, roughness: 0.88 });
  const stoneDarkMat = new THREE.MeshStandardMaterial({ color: 0xbdaea0, roughness: 0.92 });
  const terracottaMat = new THREE.MeshStandardMaterial({ color: 0xb84b36, roughness: 0.72 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x613c24, roughness: 0.82 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf4c430, roughness: 0.35, metalness: 0.55 });
  const whiteStuccoMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.76 });
  const slsuGreenMat = new THREE.MeshStandardMaterial({ color: 0x136f47, roughness: 0.6 });
  const plazaTileMat = new THREE.MeshStandardMaterial({ color: 0xd9cbb8, roughness: 0.85 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x4a3b2c, roughness: 0.45, metalness: 0.65 });
  const hillGreenMat = new THREE.MeshStandardMaterial({ color: 0x4e9652, roughness: 0.95, flatShading: true });
  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffc857,
    emissiveIntensity: 0.25,
    roughness: 0.2,
  });
  nightLamps.push(lampGlowMat);

  // =========================================================================
  // 1. SAN LUIS OBISPO PARISH CHURCH (1593 Baroque Heritage Church)
  // =========================================================================
  const churchPt = latLonToWorld(14.1140, 121.5578);
  exclusionZones.push({ x: churchPt.x, z: churchPt.z, radius: 28 });
  {
    const church = new THREE.Group();
    church.position.set(churchPt.x, 0, churchPt.z);

    // Paved church patio
    const patio = new THREE.Mesh(new THREE.BoxGeometry(34, 0.22, 52), plazaTileMat);
    patio.position.set(0, 0.11, 0);
    patio.receiveShadow = true;
    church.add(patio);

    // Main stone nave
    const nave = new THREE.Mesh(new THREE.BoxGeometry(20, 13, 38), stoneMat);
    nave.position.set(0, 6.6, 2);
    nave.castShadow = true;
    nave.receiveShadow = true;
    church.add(nave);

    // Pitched terracotta nave roof
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 14.5, 40, 4), terracottaMat);
    roof.rotation.z = Math.PI / 2;
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(0.32, 1, 1.05);
    roof.position.set(0, 15.2, 2);
    roof.castShadow = true;
    church.add(roof);

    // Baroque front facade (facing West toward Plaza Rizal, -X / -Z corner)
    const facade = new THREE.Mesh(new THREE.BoxGeometry(21.4, 15.5, 2.2), stoneMat);
    facade.position.set(0, 7.8, -17.2);
    facade.castShadow = true;
    church.add(facade);

    // Triangular pediment + pilasters
    const pediment = new THREE.Mesh(new THREE.ConeGeometry(11.5, 5.5, 4), stoneMat);
    pediment.rotation.y = Math.PI / 4;
    pediment.scale.set(1.25, 1, 0.18);
    pediment.position.set(0, 18.2, -17.2);
    pediment.castShadow = true;
    church.add(pediment);

    for (const px of [-8.2, -3.8, 3.8, 8.2]) {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(1.1, 15.2, 0.8), stoneDarkMat);
      pilaster.position.set(px, 7.7, -18.3);
      church.add(pilaster);
    }

    // Arched wooden main church door & rose window
    const door = new THREE.Mesh(new THREE.BoxGeometry(4.4, 5.8, 0.5), woodMat);
    door.position.set(0, 3.0, -18.3);
    const roseWin = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 0.4, 16), goldMat);
    roseWin.rotation.x = Math.PI / 2;
    roseWin.position.set(0, 11.4, -18.3);
    church.add(door, roseWin);

    // 3-tier Baroque Bell Tower (Belfry) on the left corner
    const belfryBase = new THREE.Mesh(new THREE.BoxGeometry(6.8, 16, 6.8), stoneMat);
    belfryBase.position.set(-11.8, 8.1, -14.8);
    belfryBase.castShadow = true;
    const belfryMid = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.6, 6.5, 8), stoneDarkMat);
    belfryMid.position.set(-11.8, 19.2, -14.8);
    belfryMid.castShadow = true;
    const belfryDome = new THREE.Mesh(new THREE.ConeGeometry(3.8, 5.2, 8), terracottaMat);
    belfryDome.position.set(-11.8, 25.0, -14.8);
    belfryDome.castShadow = true;
    // Golden cross
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.2, 0.35), goldMat);
    crossV.position.set(-11.8, 28.8, -14.8);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.35, 0.35), goldMat);
    crossH.position.set(-11.8, 29.4, -14.8);
    church.add(belfryBase, belfryMid, belfryDome, crossV, crossH);

    group.add(church);
    addBoxCollider(colliders, churchPt.x, churchPt.z + 1, 22, 40);
  }

  // =========================================================================
  // 2. PLAZA RIZAL (Town Square, Jose Rizal Monument & Ornate Gazebo)
  // =========================================================================
  const plazaPt = latLonToWorld(14.1139, 121.5565);
  exclusionZones.push({ x: plazaPt.x, z: plazaPt.z, radius: 24 });
  {
    const plaza = new THREE.Group();
    plaza.position.set(plazaPt.x, 0, plazaPt.z);

    // Tiled center court & cross walkways
    const centerCourt = new THREE.Mesh(new THREE.CylinderGeometry(11, 11.4, 0.25, 24), plazaTileMat);
    centerCourt.position.y = 0.14;
    centerCourt.receiveShadow = true;
    plaza.add(centerCourt);

    const walkEW = new THREE.Mesh(new THREE.BoxGeometry(48, 0.18, 4.5), plazaTileMat);
    walkEW.position.y = 0.1;
    const walkNS = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.18, 36), plazaTileMat);
    walkNS.position.y = 0.1;
    plaza.add(walkEW, walkNS);

    // Jose Rizal Monument (center pedestal + obelisk + bronze statue)
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.6, 5.2), whiteStuccoMat);
    step1.position.y = 0.45;
    const step2 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.2, 3.4), whiteStuccoMat);
    step2.position.y = 1.35;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.7, 3.2, 1.7), whiteStuccoMat);
    plinth.position.y = 3.55;
    plinth.castShadow = true;
    const statueBody = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 2.2, 8), bronzeMat);
    statueBody.position.y = 6.2;
    const statueHead = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), bronzeMat);
    statueHead.position.y = 7.5;
    plaza.add(step1, step2, plinth, statueBody, statueHead);

    // Ornate Lucban Bandstand / Gazebo (east side of plaza)
    const gazeboBase = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.8, 0.7, 8), whiteStuccoMat);
    gazeboBase.position.set(14, 0.45, -6);
    const gazeboRoof = new THREE.Mesh(new THREE.ConeGeometry(5.2, 2.8, 8), terracottaMat);
    gazeboRoof.position.set(14, 5.4, -6);
    gazeboRoof.castShadow = true;
    plaza.add(gazeboBase, gazeboRoof);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.6, 6), whiteStuccoMat);
      col.position.set(14 + Math.cos(a) * 3.8, 2.5, -6 + Math.sin(a) * 3.8);
      plaza.add(col);
    }

    // Heritage plaza lamp posts
    for (const [lx, lz] of [[-16, -12], [16, -12], [-16, 12], [16, 12]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 4.2, 6), bronzeMat);
      pole.position.set(lx, 2.1, lz);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 10), lampGlowMat);
      globe.position.set(lx, 4.4, lz);
      plaza.add(pole, globe);
    }

    group.add(plaza);
    addBoxCollider(colliders, plazaPt.x, plazaPt.z, 5.5, 5.5);
  }

  // =========================================================================
  // 3. LUCBAN MUNICIPAL HALL (Bahay Pamahalaan)
  // =========================================================================
  const muniPt = latLonToWorld(14.1128, 121.5553);
  exclusionZones.push({ x: muniPt.x, z: muniPt.z, radius: 22 });
  {
    const hall = new THREE.Group();
    hall.position.set(muniPt.x, 0, muniPt.z);

    const mainBlock = new THREE.Mesh(new THREE.BoxGeometry(32, 11.5, 18), whiteStuccoMat);
    mainBlock.position.set(0, 5.8, 0);
    mainBlock.castShadow = true;
    mainBlock.receiveShadow = true;
    hall.add(mainBlock);

    // Classic hipped terracotta roof
    const hallRoof = new THREE.Mesh(new THREE.ConeGeometry(23, 5.2, 4), terracottaMat);
    hallRoof.rotation.y = Math.PI / 4;
    hallRoof.scale.set(1.15, 1, 0.72);
    hallRoof.position.set(0, 14.1, 0);
    hallRoof.castShadow = true;
    hall.add(hallRoof);

    // Front portico columns
    const porticoRoof = new THREE.Mesh(new THREE.BoxGeometry(12, 1.0, 4.8), whiteStuccoMat);
    porticoRoof.position.set(0, 6.2, -10.8);
    hall.add(porticoRoof);
    for (const cx of [-4.8, -1.6, 1.6, 4.8]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 6.0, 8), whiteStuccoMat);
      col.position.set(cx, 3.0, -12.4);
      col.castShadow = true;
      hall.add(col);
    }

    // Philippine Flagpole out front
    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 11, 6), whiteStuccoMat);
    flagPole.position.set(9, 5.5, -13.5);
    const flagBlue = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.7, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x0038a8, roughness: 0.7 })
    );
    flagBlue.position.set(10.2, 10.2, -13.5);
    const flagRed = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.7, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xce1126, roughness: 0.7 })
    );
    flagRed.position.set(10.2, 9.5, -13.5);
    hall.add(flagPole, flagBlue, flagRed);

    group.add(hall);
    addBoxCollider(colliders, muniPt.x, muniPt.z, 33, 21);
  }

  // =========================================================================
  // 4. SOUTHERN LUZON STATE UNIVERSITY (SLSU Main Arch & Academic Hall)
  // =========================================================================
  const slsuGatePt = latLonToWorld(14.1125, 121.5616);
  const slsuHallPt = latLonToWorld(14.1131, 121.5624);
  exclusionZones.push({ x: slsuHallPt.x, z: slsuHallPt.z, radius: 24 });
  {
    // Iconic SLSU Emerald & Gold Welcome Arch (drivable underneath!)
    const arch = new THREE.Group();
    arch.position.set(slsuGatePt.x, 0, slsuGatePt.z);

    const pillarL = new THREE.Mesh(new THREE.BoxGeometry(1.6, 8.2, 1.6), slsuGreenMat);
    pillarL.position.set(-5.8, 4.1, 0);
    pillarL.castShadow = true;
    const pillarR = new THREE.Mesh(new THREE.BoxGeometry(1.6, 8.2, 1.6), slsuGreenMat);
    pillarR.position.set(5.8, 4.1, 0);
    pillarR.castShadow = true;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(13.8, 1.8, 2.0), slsuGreenMat);
    beam.position.set(0, 8.6, 0);
    beam.castShadow = true;
    const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(14.0, 0.35, 2.15), goldMat);
    goldTrim.position.set(0, 7.65, 0);
    arch.add(pillarL, pillarR, beam, goldTrim);
    group.add(arch);

    // SLSU Main Administration Hall
    const admin = new THREE.Group();
    admin.position.set(slsuHallPt.x, 0, slsuHallPt.z);
    const body = new THREE.Mesh(new THREE.BoxGeometry(44, 12.5, 16), whiteStuccoMat);
    body.position.set(0, 6.25, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(44.4, 1.1, 16.4), slsuGreenMat);
    trim.position.set(0, 12.3, 0);
    admin.add(body, trim);
    group.add(admin);
    addBoxCollider(colliders, slsuHallPt.x, slsuHallPt.z, 45, 17);
  }

  // =========================================================================
  // 5. KAMAY NI HESUS HEALING CHURCH & 50-FT RISEN CHRIST GROTTO HILL
  // =========================================================================
  const kamayPt = latLonToWorld(14.1017, 121.56795);
  exclusionZones.push({ x: kamayPt.x, z: kamayPt.z, radius: 42 });
  {
    const kamay = new THREE.Group();
    kamay.position.set(kamayPt.x, 0, kamayPt.z);

    // Healing Church at base
    const chapel = new THREE.Mesh(new THREE.BoxGeometry(22, 11, 30), whiteStuccoMat);
    chapel.position.set(-14, 5.5, 0);
    chapel.castShadow = true;
    const chapelRoof = new THREE.Mesh(new THREE.ConeGeometry(19, 6.5, 4), terracottaMat);
    chapelRoof.rotation.y = Math.PI / 4;
    chapelRoof.scale.set(0.85, 1, 1.1);
    chapelRoof.position.set(-14, 14.2, 0);
    chapelRoof.castShadow = true;
    kamay.add(chapel, chapelRoof);

    // Iconic Grotto Hill behind the church
    const hill = new THREE.Mesh(new THREE.ConeGeometry(34, 28, 9), hillGreenMat);
    hill.position.set(22, 14, 0);
    hill.receiveShadow = true;
    kamay.add(hill);

    // Winding white 300-step pilgrimage stairway climbing the hill
    for (let i = 0; i < 12; i++) {
      const t = i / 11;
      const stair = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.8, 3.6), whiteStuccoMat);
      stair.position.set(
        2 + t * 18,
        1.2 + t * 25.5,
        Math.sin(t * Math.PI * 2.5) * 6.5
      );
      kamay.add(stair);
    }

    // Giant Risen Christ Statue atop the Grotto Hill (~15m tall white statue with outstretched arms)
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.2, 3.5, 12), whiteStuccoMat);
    pedestal.position.set(22, 28.5, 0);
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.8, 11.5, 10), whiteStuccoMat);
    robe.position.set(22, 36.0, 0);
    robe.castShadow = true;
    const arms = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 11.5), whiteStuccoMat);
    arms.position.set(22, 39.2, 0);
    arms.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(1.35, 12, 12), whiteStuccoMat);
    head.position.set(22, 43.2, 0);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.2, 8, 20), goldMat);
    halo.rotation.y = Math.PI / 2;
    halo.position.set(22, 43.5, 0);
    kamay.add(pedestal, robe, arms, head, halo);

    group.add(kamay);
    addBoxCollider(colliders, kamayPt.x - 14, kamayPt.z, 23, 31);
  }

  // =========================================================================
  // 6. PAHIYAS FESTIVAL DECOR (Kiping arches & colorful Banderitas across Poblacion!)
  // =========================================================================
  const fiestaColors = [0xff4d6d, 0xffbe0b, 0x06d6a0, 0x3a86ff, 0xfb5607, 0x9b5de5];
  const fiestaMats = fiestaColors.map(
    (c) =>
      new THREE.MeshStandardMaterial({
        color: c,
        roughness: 0.55,
        side: THREE.DoubleSide,
      })
  );

  // String festive Banderitas & Kiping banners across Quezon Ave & Rizal Ave in Poblacion
  const bannerSpans: Array<[number, number, number, number]> = [
    [14.1135, 121.5556, 14.1133, 121.5568],
    [14.1133, 121.5566, 14.1130, 121.5578],
    [14.1144, 121.5560, 14.1134, 121.5560],
    [14.1146, 121.5550, 14.1146, 121.5572],
    [14.1124, 121.5612, 14.1124, 121.5625],
  ];

  for (const [lat1, lon1, lat2, lon2] of bannerSpans) {
    const a = latLonToWorld(lat1, lon1);
    const b = latLonToWorld(lat2, lon2);
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    const steps = Math.max(6, Math.floor(len / 9));

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = a.x + dx * t;
      const pz = a.z + dz * t;

      // Cross-street banderita rope with 7 colorful triangular flags
      const nx = -dz / Math.max(1, len);
      const nz = dx / Math.max(1, len);
      for (let f = -3; f <= 3; f++) {
        const fx = px + nx * (f * 1.9);
        const fz = pz + nz * (f * 1.9);
        const sag = 7.4 - (1 - Math.abs(f) / 3.5) * 1.1;
        const flag = new THREE.Mesh(
          new THREE.ConeGeometry(0.42, 0.85, 3),
          fiestaMats[(i + Math.abs(f)) % fiestaMats.length]
        );
        flag.rotation.x = Math.PI; // Point downward
        flag.position.set(fx, sag, fz);
        pahiyasDecorGroup.add(flag);
      }

      // Colorful roadside Kiping rosette clusters on left & right sides
      for (const side of [-1, 1]) {
        const kx = px + nx * side * 6.8;
        const kz = pz + nz * side * 6.8;
        const kiping = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.95, 0),
          fiestaMats[(i * 2 + (side > 0 ? 1 : 0)) % fiestaMats.length]
        );
        kiping.position.set(kx, 4.6, kz);
        kiping.scale.set(1.1, 1.4, 0.45);
        pahiyasDecorGroup.add(kiping);
      }
    }
  }

  // Pahiyas Festival mode starts ON for instant Lucban charm, toggleable in HUD!
  pahiyasDecorGroup.visible = true;

  return {
    group,
    colliders,
    exclusionZones,
    setNightMode: (isNightOrSunset: boolean) => {
      for (const m of nightLamps) {
        m.emissiveIntensity = isNightOrSunset ? 2.4 : 0.25;
      }
    },
    setPahiyasMode: (enabled: boolean) => {
      pahiyasDecorGroup.visible = enabled;
    },
  };
}
