import * as THREE from 'three';
import './style.css';
import { SoundEngine } from './audio/soundEngine';
import { InputManager } from './controls/inputManager';
import {
  LUCBAN_LANDMARKS,
  latLonToWorld,
  worldToLatLon,
  type LucbanLandmark,
} from './geo/projection';
import { Minimap } from './ui/minimap';
import { DrivingPhysics } from './vehicle/drivingPhysics';
import { ModernEJeepney } from './vehicle/eJeepney';
import { WorldManager, type TimeOfDay } from './world/worldManager';

type CameraMode = 'chase' | 'hood' | 'topdown';
const CAMERA_MODES: CameraMode[] = ['chase', 'hood', 'topdown'];
const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Chase',
  hood: 'Hood',
  topdown: 'Top',
};

const TIME_MODES: TimeOfDay[] = ['day', 'sunset', 'night'];
const TIME_LABELS: Record<TimeOfDay, { label: string; glyph: string }> = {
  day: { label: 'Day', glyph: '☀' },
  sunset: { label: 'Sunset', glyph: '◐' },
  night: { label: 'Night', glyph: '☾' },
};

function bootstrap() {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;

  // Three.js Renderer
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / window.innerHeight,
    0.4,
    1800
  );

  // Core Game Systems
  const world = new WorldManager(scene);
  const jeepney = new ModernEJeepney();
  scene.add(jeepney.root);

  const physics = new DrivingPhysics();
  const sound = new SoundEngine();
  const minimap = new Minimap(minimapCanvas);

  let cameraModeIdx = 0;
  let timeModeIdx = 0;
  let streetQueryTimer = 0;
  let currentStreetName = 'Quezon Avenue';

  // Camera smoothing state
  const camPos = new THREE.Vector3();
  const camLookAt = new THREE.Vector3();

  // HUD Elements
  const streetNameEl = document.getElementById('street-name')!;
  const gpsReadoutEl = document.getElementById('gps-readout')!;
  const speedValueEl = document.getElementById('speed-value')!;
  const gearEl = document.getElementById('gear-indicator')!;
  const osmBadgeEl = document.getElementById('osm-status-badge')!;
  const osmTextEl = document.getElementById('osm-status-text')!;
  const camLabelEl = document.getElementById('cam-label')!;
  const timeLabelEl = document.getElementById('time-label')!;
  const timeGlyphEl = document.getElementById('time-glyph')!;
  const audioLabelEl = document.getElementById('audio-label')!;
  const audioGlyphEl = document.getElementById('audio-glyph')!;
  const teleportModal = document.getElementById('teleport-modal')!;
  const landmarkListEl = document.getElementById('landmark-list')!;
  const welcomeOverlay = document.getElementById('welcome-overlay')!;

  const spawnAtLandmark = (lm: LucbanLandmark) => {
    const rawPos = latLonToWorld(lm.lat, lm.lon);
    world.update(rawPos.x, rawPos.z);
    const snapped = world.findNearestRoadPose(rawPos.x, rawPos.z);
    const spawnX = snapped ? snapped.x : rawPos.x;
    const spawnZ = snapped ? snapped.z : rawPos.z;
    const spawnHeading = snapped ? snapped.headingDeg : lm.headingDeg;

    physics.teleport(spawnX, spawnZ, spawnHeading);
    jeepney.setRouteSign(lm.routeLabel);
    world.update(spawnX, spawnZ);
    currentStreetName = snapped ? snapped.name : lm.name;
    streetNameEl.textContent = currentStreetName;

    // Snap camera right behind vehicle immediately
    const fx = -Math.sin(physics.heading);
    const fz = -Math.cos(physics.heading);
    camPos.set(spawnX - fx * 12, 5.8, spawnZ - fz * 12);
    camLookAt.set(spawnX + fx * 6, 1.8, spawnZ + fz * 6);
  };

  // Populate Teleport Landmark Menu
  for (const lm of LUCBAN_LANDMARKS) {
    const btn = document.createElement('button');
    btn.className = 'landmark-item';
    btn.type = 'button';
    btn.innerHTML = `
      <div>
        <div class="landmark-item-title">${lm.name}</div>
        <div class="landmark-item-sub">${lm.subtitle}</div>
      </div>
      <span class="landmark-go">GO →</span>
    `;
    btn.addEventListener('click', () => {
      sound.unlock();
      spawnAtLandmark(lm);
      teleportModal.classList.add('hidden');
    });
    landmarkListEl.appendChild(btn);
  }

  // Actions
  const cycleCamera = () => {
    cameraModeIdx = (cameraModeIdx + 1) % CAMERA_MODES.length;
    camLabelEl.textContent = CAMERA_LABELS[CAMERA_MODES[cameraModeIdx]];
  };

  const toggleMapModal = () => {
    teleportModal.classList.toggle('hidden');
  };

  const cycleTime = () => {
    timeModeIdx = (timeModeIdx + 1) % TIME_MODES.length;
    const mode = TIME_MODES[timeModeIdx];
    world.setTimeOfDay(mode);
    jeepney.setHeadlightsNightMode(mode === 'night' || mode === 'sunset');
    timeLabelEl.textContent = TIME_LABELS[mode].label;
    timeGlyphEl.textContent = TIME_LABELS[mode].glyph;
  };

  const cycleLivery = () => {
    jeepney.cycleLivery();
  };

  const pahiyasLabelEl = document.getElementById('pahiyas-label')!;
  const togglePahiyas = () => {
    const enabled = world.togglePahiyasMode();
    pahiyasLabelEl.textContent = enabled ? 'Fiesta' : 'Plain';
  };

  const toggleAudio = () => {
    sound.unlock();
    const nextMuted = !sound.isMuted();
    sound.setMuted(nextMuted);
    audioLabelEl.textContent = nextMuted ? 'Muted' : 'Sound';
    audioGlyphEl.textContent = nextMuted ? '✕' : '♫';
  };

  // Input Manager (PC WASD + Mobile Portrait Touch)
  const inputManager = new InputManager({
    onCycleCamera: cycleCamera,
    onToggleMap: toggleMapModal,
    onCycleTime: cycleTime,
    onCycleLivery: cycleLivery,
    onTogglePahiyas: togglePahiyas,
    onFirstInteraction: () => sound.unlock(),
  });

  inputManager.bindMobileControls({
    steerPad: document.getElementById('touch-steer-pad')!,
    steerThumb: document.getElementById('touch-steer-thumb')!,
    steerLeftBtn: document.getElementById('touch-steer-left')!,
    steerRightBtn: document.getElementById('touch-steer-right')!,
    gasBtn: document.getElementById('touch-gas')!,
    brakeBtn: document.getElementById('touch-brake')!,
    driftBtn: document.getElementById('touch-drift')!,
    hornBtn: document.getElementById('touch-horn')!,
  });

  // HUD Button Wiring
  document.getElementById('btn-map')!.addEventListener('click', () => {
    sound.unlock();
    toggleMapModal();
  });
  document.getElementById('btn-close-map')!.addEventListener('click', () => {
    teleportModal.classList.add('hidden');
  });
  teleportModal.addEventListener('click', (e) => {
    if (e.target === teleportModal) teleportModal.classList.add('hidden');
  });
  document.getElementById('btn-time')!.addEventListener('click', () => {
    sound.unlock();
    cycleTime();
  });
  document.getElementById('btn-cam')!.addEventListener('click', () => {
    sound.unlock();
    cycleCamera();
  });
  document.getElementById('btn-livery')!.addEventListener('click', () => {
    sound.unlock();
    cycleLivery();
  });
  document.getElementById('btn-pahiyas')!.addEventListener('click', () => {
    sound.unlock();
    togglePahiyas();
  });
  document.getElementById('btn-audio')!.addEventListener('click', toggleAudio);
  document.getElementById('btn-touch-toggle')!.addEventListener('click', () => {
    document.body.classList.toggle('show-touch-controls');
  });

  document.getElementById('btn-start-drive')!.addEventListener('click', () => {
    sound.unlock();
    welcomeOverlay.classList.add('hidden');
  });

  // Initial Spawn at Plaza Rizal & San Luis Obispo Church
  spawnAtLandmark(LUCBAN_LANDMARKS[0]);

  // Responsive Resize (adjust FOV cleanly for vertical portrait phones vs wide PC monitors)
  const updateCameraProjection = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const aspect = w / Math.max(1, h);
    camera.aspect = aspect;
    // Wider vertical FOV in portrait mode so the street & buildings frame comfortably above mobile controls
    camera.fov = aspect < 0.85 ? 72 : 58;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  updateCameraProjection();
  window.addEventListener('resize', updateCameraProjection);

  // Main 60 FPS Game Loop
  let lastTime = performance.now();
  const desiredCamPos = new THREE.Vector3();
  const desiredLookAt = new THREE.Vector3();

  function tick(now: number) {
    requestAnimationFrame(tick);

    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    // 1. Read Controls & Step Physics
    const input = inputManager.getDrivingInput();
    const telemetry = physics.step(dt, input, world);

    // 2. Update 3D E-Jeepney Transform & Visuals
    jeepney.root.position.set(telemetry.x, 0, telemetry.z);
    jeepney.root.rotation.y = telemetry.heading;
    jeepney.updateVisuals(
      dt,
      telemetry.speedMps,
      telemetry.steerAngle,
      telemetry.isBraking,
      telemetry.gear === 'R',
      telemetry.accelRate
    );

    // 3. Stream OpenStreetMap Chunks Around Vehicle
    world.update(telemetry.x, telemetry.z);

    // 4. Update Web Audio EV Hum & Horn
    sound.update(telemetry.speedKmh, input.throttle, input.horn);

    // 5. Update Camera (Adaptive for PC Landscape & Mobile Vertical Portrait)
    const isPortrait = window.innerWidth / Math.max(1, window.innerHeight) < 0.85;
    const fx = -Math.sin(telemetry.heading);
    const fz = -Math.cos(telemetry.heading);
    const mode = CAMERA_MODES[cameraModeIdx];

    if (mode === 'chase') {
      const speedPull = Math.min(3.5, telemetry.speedKmh * 0.045);
      const dist = (isPortrait ? 13.5 : 10.8) + speedPull;
      const height = isPortrait ? 6.6 : 4.8;
      // In portrait mode, aim slightly lower/closer so the e-jeepney sits cleanly above the bottom controls
      const lookAhead = isPortrait ? 3.5 : 7.0;

      desiredCamPos.set(
        telemetry.x - fx * dist,
        height,
        telemetry.z - fz * dist
      );
      desiredLookAt.set(
        telemetry.x + fx * lookAhead,
        isPortrait ? 1.1 : 1.7,
        telemetry.z + fz * lookAhead
      );
      const followRate = Math.min(1, dt * 7.5);
      camPos.lerp(desiredCamPos, followRate);
      camLookAt.lerp(desiredLookAt, Math.min(1, dt * 10));
      camera.position.copy(camPos);
      camera.lookAt(camLookAt);
    } else if (mode === 'hood') {
      camera.position.set(
        telemetry.x + fx * 1.9,
        2.15,
        telemetry.z + fz * 1.9
      );
      camera.lookAt(
        telemetry.x + fx * 22,
        1.75,
        telemetry.z + fz * 22
      );
    } else {
      // Classic GTA Top-Down Cam
      const alt = isPortrait ? 62 : 48;
      desiredCamPos.set(telemetry.x - fx * 5, alt, telemetry.z - fz * 5);
      camPos.lerp(desiredCamPos, Math.min(1, dt * 6));
      camera.position.copy(camPos);
      camera.lookAt(telemetry.x + fx * 4, 0, telemetry.z + fz * 4);
    }

    // 6. Render 3D Scene & Rotating Minimap
    renderer.render(scene, camera);
    minimap.render(telemetry.x, telemetry.z, telemetry.heading, world.getAllRoads());

    // 7. Update HUD Readouts
    speedValueEl.textContent = String(Math.round(telemetry.speedKmh));
    gearEl.textContent = telemetry.gear;
    gearEl.classList.toggle('is-reverse', telemetry.gear === 'R');
    gearEl.classList.toggle('is-neutral', telemetry.gear === 'N');

    streetQueryTimer += dt;
    if (streetQueryTimer >= 0.35) {
      streetQueryTimer = 0;
      const nearest = world.getNearestRoadName(telemetry.x, telemetry.z);
      if (nearest !== currentStreetName) {
        currentStreetName = nearest;
        streetNameEl.textContent = nearest;
      }

      const ll = worldToLatLon(telemetry.x, telemetry.z);
      gpsReadoutEl.textContent = `Lucban, Quezon • ${ll.lat.toFixed(4)}° N, ${ll.lon.toFixed(4)}° E`;

      const status = world.getStreamStatus();
      osmBadgeEl.classList.toggle('is-live', status.liveChunks > 0);
      osmBadgeEl.classList.toggle('is-loading', status.loading);
      if (status.liveChunks > 0) {
        osmTextEl.textContent = `OSM Live (${status.liveChunks}/${status.totalChunks})`;
      } else if (status.loading) {
        osmTextEl.textContent = 'Streaming OSM…';
      } else {
        osmTextEl.textContent = 'Lucban Starter';
      }
    }
  }

  requestAnimationFrame(tick);
}

bootstrap();
