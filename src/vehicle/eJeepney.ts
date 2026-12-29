import * as THREE from 'three';

export interface JeepneyLivery {
  id: string;
  name: string;
  primary: number;
  accent: number;
  body: number;
}

export const JEEPNEY_LIVERIES: JeepneyLivery[] = [
  {
    id: 'lucban-emerald',
    name: 'Lucban Emerald',
    primary: 0x0f8a5f,
    accent: 0xf4b936,
    body: 0xf7f9fb,
  },
  {
    id: 'pahiyas-sunset',
    name: 'Pahiyas Fiesta',
    primary: 0xd64538,
    accent: 0xf7c948,
    body: 0xfcf8f2,
  },
  {
    id: 'banahaw-cobalt',
    name: 'Banahaw Express',
    primary: 0x1b5fa8,
    accent: 0x38bdf8,
    body: 0xf4f8fc,
  },
];

export class ModernEJeepney {
  public readonly root = new THREE.Group();
  public readonly bodyGroup = new THREE.Group();

  private readonly frontLeftPivot = new THREE.Group();
  private readonly frontRightPivot = new THREE.Group();
  private readonly wheelMeshes: THREE.Object3D[] = [];

  private readonly primaryMat: THREE.MeshStandardMaterial;
  private readonly accentMat: THREE.MeshStandardMaterial;
  private readonly bodyMat: THREE.MeshStandardMaterial;
  private readonly brakeLightMat: THREE.MeshStandardMaterial;
  private readonly reverseLightMat: THREE.MeshStandardMaterial;
  private readonly headlightMat: THREE.MeshStandardMaterial;
  private readonly leftBeam: THREE.SpotLight;
  private readonly rightBeam: THREE.SpotLight;

  private readonly ledCanvas: HTMLCanvasElement;
  private readonly ledTexture: THREE.CanvasTexture;
  private liveryIndex = 0;

  constructor() {
    this.root.add(this.bodyGroup);

    const livery = JEEPNEY_LIVERIES[0];
    this.bodyMat = new THREE.MeshStandardMaterial({
      color: livery.body,
      roughness: 0.35,
      metalness: 0.18,
    });
    this.primaryMat = new THREE.MeshStandardMaterial({
      color: livery.primary,
      roughness: 0.38,
      metalness: 0.15,
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: livery.accent,
      roughness: 0.32,
      metalness: 0.22,
    });

    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: 0x222730,
      roughness: 0.72,
      metalness: 0.1,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x1b2e42,
      roughness: 0.12,
      metalness: 0.65,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd9e1e8,
      roughness: 0.22,
      metalness: 0.85,
    });

    this.headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfff8dc,
      emissive: 0xfff1b8,
      emissiveIntensity: 0.8,
      roughness: 0.2,
    });
    this.brakeLightMat = new THREE.MeshStandardMaterial({
      color: 0xcc2222,
      emissive: 0xff2222,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    this.reverseLightMat = new THREE.MeshStandardMaterial({
      color: 0xdce6f0,
      emissive: 0xffffff,
      emissiveIntensity: 0.0,
      roughness: 0.3,
    });

    // Vehicle faces -Z (Three.js forward convention)
    // 1:1 dimensions: 6.1m long, 2.08m wide, 2.62m tall

    // 1. Chassis lower skirt (primary livery color)
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.78, 5.95), this.primaryMat);
    lowerHull.position.set(0, 0.76, 0);
    lowerHull.castShadow = true;
    lowerHull.receiveShadow = true;
    this.bodyGroup.add(lowerHull);

    // 2. Main upper cabin (clean white modern PUV body)
    const upperCabin = new THREE.Mesh(new THREE.BoxGeometry(2.04, 1.32, 5.88), this.bodyMat);
    upperCabin.position.set(0, 1.78, 0.02);
    upperCabin.castShadow = true;
    upperCabin.receiveShadow = true;
    this.bodyGroup.add(upperCabin);

    // 3. Signature PUV accent stripe running along both sides & front
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.09, 0.16, 5.98), this.accentMat);
    stripe.position.set(0, 1.15, 0);
    this.bodyGroup.add(stripe);

    // 4. Rounded modern roof cap & rooftop AC unit
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.12, 5.65), this.bodyMat);
    roofCap.position.set(0, 2.48, 0.04);
    roofCap.castShadow = true;
    this.bodyGroup.add(roofCap);

    const acPod = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.24, 1.85), this.bodyMat);
    acPod.position.set(0, 2.62, -0.2);
    acPod.castShadow = true;
    this.bodyGroup.add(acPod);

    const acVent = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.14, 0.12), darkTrimMat);
    acVent.position.set(0, 2.62, -1.1);
    this.bodyGroup.add(acVent);

    // 5. Panoramic front windshield
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.88, 0.08), glassMat);
    windshield.position.set(0, 1.72, -2.92);
    windshield.rotation.x = -0.1;
    this.bodyGroup.add(windshield);

    // 6. Glowing LED Destination Signboard above windshield
    this.ledCanvas = document.createElement('canvas');
    this.ledCanvas.width = 512;
    this.ledCanvas.height = 96;
    this.ledTexture = new THREE.CanvasTexture(this.ledCanvas);
    this.ledTexture.colorSpace = THREE.SRGBColorSpace;
    this.setRouteSign('LUCBAN - POBLACION');

    const ledHousing = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.28, 0.12), darkTrimMat);
    ledHousing.position.set(0, 2.26, -2.94);
    this.bodyGroup.add(ledHousing);

    const ledMat = new THREE.MeshStandardMaterial({
      map: this.ledTexture,
      emissiveMap: this.ledTexture,
      emissive: new THREE.Color(0xffaa22),
      emissiveIntensity: 1.35,
      roughness: 0.3,
    });
    const ledFace = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 0.22), ledMat);
    ledFace.position.set(0, 2.26, -3.005);
    ledFace.rotation.y = Math.PI; // Face -Z
    this.bodyGroup.add(ledFace);

    // 7. Side panoramic passenger windows (3 bays per side) + sliding door accent
    const sideWindowGeom = new THREE.BoxGeometry(0.06, 0.78, 4.65);
    const leftWin = new THREE.Mesh(sideWindowGeom, glassMat);
    leftWin.position.set(-1.01, 1.82, 0.15);
    const rightWin = new THREE.Mesh(sideWindowGeom, glassMat);
    rightWin.position.set(1.01, 1.82, 0.15);
    this.bodyGroup.add(leftWin, rightWin);

    // Window pillars
    for (const zPos of [-1.4, 0.1, 1.6]) {
      const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.82, 0.12), this.bodyMat);
      pillarL.position.set(-1.01, 1.82, zPos);
      const pillarR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.82, 0.12), this.bodyMat);
      pillarR.position.set(1.01, 1.82, zPos);
      this.bodyGroup.add(pillarL, pillarR);
    }

    // Rear window
    const rearWin = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.76, 0.08), glassMat);
    rearWin.position.set(0, 1.82, 2.94);
    this.bodyGroup.add(rearWin);

    // 8. Front & rear bumpers, EV grille, and side mirrors
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.28, 0.24), darkTrimMat);
    frontBumper.position.set(0, 0.48, -2.96);
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.28, 0.24), darkTrimMat);
    rearBumper.position.set(0, 0.48, 2.96);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 0.08), darkTrimMat);
    grille.position.set(0, 0.86, -2.97);
    const chromeBar = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.05, 0.1), chromeMat);
    chromeBar.position.set(0, 0.96, -2.98);
    this.bodyGroup.add(frontBumper, rearBumper, grille, chromeBar);

    // Side mirrors
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.05), darkTrimMat);
      arm.position.set(side * 1.12, 1.72, -2.68);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.16), darkTrimMat);
      mirror.position.set(side * 1.24, 1.66, -2.72);
      this.bodyGroup.add(arm, mirror);
    }

    // 9. Headlights, brake lights & reverse lights
    const hlGeom = new THREE.BoxGeometry(0.32, 0.18, 0.08);
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(hlGeom, this.headlightMat);
      hl.position.set(side * 0.74, 0.84, -2.97);
      this.bodyGroup.add(hl);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.08), this.brakeLightMat);
      tl.position.set(side * 0.78, 0.92, 2.97);
      this.bodyGroup.add(tl);

      const rl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.08), this.reverseLightMat);
      rl.position.set(side * 0.52, 0.92, 2.97);
      this.bodyGroup.add(rl);
    }

    // Night headlight spotlights
    this.leftBeam = this.createHeadlightSpot(-0.72);
    this.rightBeam = this.createHeadlightSpot(0.72);
    this.setHeadlightsNightMode(false);

    // 10. Four 1:1 wheels (front pair steered)
    this.frontLeftPivot.position.set(-1.02, 0.42, -1.85);
    this.frontRightPivot.position.set(1.02, 0.42, -1.85);
    this.root.add(this.frontLeftPivot, this.frontRightPivot);

    const flWheel = this.createWheel();
    const frWheel = this.createWheel();
    const rlWheel = this.createWheel();
    const rrWheel = this.createWheel();

    this.frontLeftPivot.add(flWheel);
    this.frontRightPivot.add(frWheel);
    rlWheel.position.set(-1.02, 0.42, 1.82);
    rrWheel.position.set(1.02, 0.42, 1.82);
    this.root.add(rlWheel, rrWheel);

    this.wheelMeshes.push(flWheel, frWheel, rlWheel, rrWheel);
  }

  private createHeadlightSpot(xOffset: number): THREE.SpotLight {
    const spot = new THREE.SpotLight(0xfff4d6, 0, 58, Math.PI / 4.8, 0.5, 1.2);
    spot.position.set(xOffset, 0.95, -2.95);
    const target = new THREE.Object3D();
    target.position.set(xOffset * 1.4, 0.0, -24);
    this.bodyGroup.add(spot, target);
    spot.target = target;
    return spot;
  }

  private createWheel(): THREE.Group {
    const group = new THREE.Group();
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e2126, roughness: 0.88 });
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xd0d7de,
      roughness: 0.3,
      metalness: 0.72,
    });

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 16), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    group.add(tire);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.30, 12), rimMat);
    rim.rotation.z = Math.PI / 2;
    group.add(rim);

    // Spoke bar so wheel rotation is visibly crisp
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.06, 0.38), tireMat);
    group.add(spoke);

    return group;
  }

  setRouteSign(text: string): void {
    const ctx = this.ledCanvas.getContext('2d')!;
    ctx.fillStyle = '#0c0d10';
    ctx.fillRect(0, 0, 512, 96);

    // Subtle LED dot matrix glow
    ctx.fillStyle = '#ffaa1d';
    ctx.font = 'bold 42px "Space Grotesk", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text.toUpperCase().slice(0, 20), 256, 50);

    this.ledTexture.needsUpdate = true;
  }

  cycleLivery(): JeepneyLivery {
    this.liveryIndex = (this.liveryIndex + 1) % JEEPNEY_LIVERIES.length;
    const liv = JEEPNEY_LIVERIES[this.liveryIndex];
    this.primaryMat.color.setHex(liv.primary);
    this.accentMat.color.setHex(liv.accent);
    this.bodyMat.color.setHex(liv.body);
    return liv;
  }

  setHeadlightsNightMode(isNightOrSunset: boolean): void {
    const intensity = isNightOrSunset ? 32 : 0;
    this.leftBeam.intensity = intensity;
    this.rightBeam.intensity = intensity;
    this.headlightMat.emissiveIntensity = isNightOrSunset ? 2.2 : 0.75;
  }

  updateVisuals(
    dt: number,
    speedMps: number,
    steerAngle: number,
    braking: boolean,
    reversing: boolean,
    accelRate: number
  ): void {
    // Steer front wheels
    this.frontLeftPivot.rotation.y = steerAngle;
    this.frontRightPivot.rotation.y = steerAngle;

    // Spin all 4 wheels according to linear speed (r = 0.42m)
    const wheelDelta = (speedMps / 0.42) * dt;
    for (const w of this.wheelMeshes) {
      w.rotation.x -= wheelDelta;
    }

    // Subtle GTA-like suspension pitch & roll
    const targetRoll = -steerAngle * Math.min(Math.abs(speedMps) / 14, 1.0) * 0.14;
    const targetPitch = Math.max(-0.04, Math.min(0.04, accelRate * 0.0035));
    this.bodyGroup.rotation.z += (targetRoll - this.bodyGroup.rotation.z) * Math.min(1, dt * 8);
    this.bodyGroup.rotation.x += (targetPitch - this.bodyGroup.rotation.x) * Math.min(1, dt * 8);

    // Brake & reverse lights
    this.brakeLightMat.emissiveIntensity = braking ? 2.4 : 0.35;
    this.reverseLightMat.emissiveIntensity = reversing ? 1.8 : 0.0;
  }
}
