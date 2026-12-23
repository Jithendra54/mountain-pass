/*! Mountain Pass
 * A Three.js driving game
 */

import * as THREE from "three";

// ---------------------------------------------------------------------------
// Constants / tuning
// ---------------------------------------------------------------------------
const ROAD_SEGMENT_LEN = 60;      // meters per road patch
const TOTAL_DISTANCE_M = 24000;   // 24 km stage
const ROAD_WIDTH = 9;             // drivable width
const FOG_COLOR = 0x0b1111;

const CAR_PRESETS = [
  { name: "Verona Falco R",      mass: 1350, maxSpeedMS: 68,  accel: 10,  brake: 22, steerMax: 0.5,  grip: 0.92,   color: 0xb3271e, gearRatios: [3.6, 2.2, 1.5, 1.1, 0.9, 0.75] },
  { name: "Verona Corsa 6S",     mass: 1280, maxSpeedMS: 74,  accel: 11.5,brake: 24, steerMax: 0.55, grip: 0.96,   color: 0xe8b55b, gearRatios: [3.4, 2.0, 1.35, 1.0, 0.8, 0.65] },
  { name: "Verona Strale 82",    mass: 1420, maxSpeedMS: 62,  accel: 8.5, brake: 20, steerMax: 0.45, grip: 0.88,   color: 0x4c8c9b, gearRatios: [4.0, 2.5, 1.7, 1.25, 1.0, 0.82] },
];

const CAMERA_CHASE = 0;
const CAMERA_HOOD = 1;
const CAMERA_COCKPIT = 2;
const CAMERA_TRACK = 3;

// ---------------------------------------------------------------------------
// Globals
// ---------------------------------------------------------------------------
let renderer, camera, scene, clock;
let car, road, scenery, physics, hud, menu, loader;
let lastTime = 0;

// ---------------------------------------------------------------------------
// Entry
// ---------------------------------------------------------------------------
window.addEventListener("error", (e) => {
  console.error("Game error:", e.message);
  const load = document.getElementById("load");
  if (load) {
    load.hidden = true;
  }
  const overlay = document.getElementById("overlay");
  if (overlay) {
    overlay.hidden = false;
    overlay.innerHTML = "<div style='padding:24px;color:#ff6b6b;background:#161d1d;border:1px solid #ff6b6b;border-radius:10px;max-width:340px;margin:40px auto;text-align:center;'><strong>Game failed to load</strong><br><small style='color:#9aa0a6'>" + (e.message || "Unknown error") + "</small><br><button onclick='location.reload()' style='margin-top:12px;padding:8px 16px;background:#ff6b6b;color:#000;border:none;border-radius:4px;cursor:pointer'>Reload</button></div>";
  }
});

function main() {
  const canvas = document.getElementById("world");
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a1010);
  scene.fog = new THREE.FogExp2(FOG_COLOR, 0.0008);

  camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.5, 5000);

  clock = new THREE.Clock();

  // Lights
  const amb = new THREE.AmbientLight(0xffffff, 0.35);
  scene.add(amb);

  const dir = new THREE.DirectionalLight(0xffffff, 0.9);
  dir.position.set(80, 120, 60);
  dir.castShadow = true;
  dir.shadow.mapSize.width = 2048;
  dir.shadow.mapSize.height = 2048;
  dir.shadow.camera.near = 10;
  dir.shadow.camera.far = 400;
  dir.shadow.camera.left = -120;
  dir.shadow.camera.right = 120;
  dir.shadow.camera.top = 120;
  dir.shadow.camera.bottom = -120;
  scene.add(dir);

  const hemi = new THREE.HemisphereLight(0x445566, 0x111a1a, 0.5);
  scene.add(hemi);

  // Subsystems
  hud = new HUD();
  menu = new Menu();
  loader = new Loader(() => {
    document.getElementById("load").style.opacity = "0";
    setTimeout(() => {
      document.getElementById("load").hidden = true;
      document.getElementById("overlay").hidden = true;
      document.getElementById("hud").hidden = false;
      physics = new Physics();
      road = new Road();
      scenery = new Scenery();
      car = new Car();
      lastTime = performance.now();
      requestAnimationFrame(loop);
    }, 400);
  });

  window.addEventListener("resize", onResize);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);

  // Click-to-focus (browsers block autoplay / pointerlock until gesture)
  canvas.addEventListener("click", () => {
    if (menu.isPaused()) return;
    canvas.focus();
  });

  // Expose for console debugging
  window.__mountainPass = { getCar: () => car, getRoad: () => road };
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

const KEYS = {};
function onKeyDown(e) {
  KEYS[e.code] = true;
  if (e.code === "Escape") menu.togglePause();
  if (e.code === "KeyC" && car && !menu.isPaused()) car.cycleCamera();
}
function onKeyUp(e) {
  KEYS[e.code] = false;
}

function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (!menu.isPaused() && car && road && physics) {
    physics.update(dt);
    car.update(dt);
    road.update(car.positionZ());
    scenery.update(car.positionZ());
    hud.update(car, physics);
    cameraControls(dt);
  }

  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

function cameraControls(dt) {
  // Smooth follow handled inside Car.update via camera offset; keep minimal here.
}

// ---------------------------------------------------------------------------
// Loader
// ---------------------------------------------------------------------------
class Loader {
  constructor(onComplete) {
    this.onComplete = onComplete;
    this.total = 40;
    this.loaded = 0;
    this.msg = document.getElementById("loadMessage");
    this.num = document.getElementById("loadNumber");
    this.bar = document.getElementById("bar");

    // Simulate progressive asset loading (models are binary bundles on the
    // original site; here we generate geometry procedurally so there is
    // nothing to download — keep the same loading UX).
    const steps = [
      "Opening the route",
      "Reading surface data",
      "Loading terrain mesh",
      "Compiling shaders",
      "Building scenery",
      "Preparing vehicle",
      "Finalizing",
    ];
    let stepIdx = 0;
    const tick = () => {
      this.loaded++;
      const pct = Math.min(100, Math.round((this.loaded / this.total) * 100));
      this.bar.style.width = pct + "%";
      this.num.textContent = pct;
      if (this.loaded % 6 === 0) {
        this.msg.textContent = steps[Math.min(steps.length - 1, stepIdx++)] || "Ready";
      }
      if (this.loaded >= this.total) {
        this.msg.textContent = "Green light";
        setTimeout(this.onComplete, 300);
        return;
      }
      setTimeout(tick, 35);
    };
    setTimeout(tick, 100);
  }
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
class HUD {
  constructor() {
    this.els = {
      speed: document.getElementById("speedo"),
      gear: document.getElementById("gear"),
      dist: document.getElementById("dist"),
      timer: document.getElementById("timer"),
      carname: document.getElementById("carname"),
    };
    this.startTime = performance.now();
  }

  update(car, physics) {
    const kmh = Math.abs(car.speedMS) * 3.6;
    this.els.speed.textContent = Math.round(kmh);
    this.els.gear.textContent = car.gearName();
    const km = (car.positionZ() / 1000).toFixed(1);
    this.els.dist.textContent = km + " km";

    const ms = Math.max(0, performance.now() - this.startTime);
    const s = Math.floor(ms / 1000);
    const cs = Math.floor((ms % 1000) / 10);
    this.els.timer.textContent =
      Math.floor(s / 60) + ":" + (s % 60).toString().padStart(2, "0") + "." + cs.toString().padStart(2, "0");
  }
}

// ---------------------------------------------------------------------------
// Menu
// ---------------------------------------------------------------------------
class Menu {
  constructor() {
    this.overlay = document.getElementById("overlay");
    this.menu = document.getElementById("menu");
    this.paused = false;

    document.getElementById("btnResume").addEventListener("click", () => this.togglePause());
    document.getElementById("btnRestart").addEventListener("click", () => {
      car.reset();
      physics.reset();
      this.togglePause();
    });
    document.getElementById("btnQuit").addEventListener("click", () => {
      location.reload();
    });

    const carList = document.getElementById("carList");
    const btnCar = document.getElementById("btnCar");
    btnCar.addEventListener("click", () => {
      carList.hidden = !carList.hidden;
    });
    document.querySelectorAll(".carBtn").forEach((b) => {
      b.addEventListener("click", () => {
        const idx = parseInt(b.dataset.car, 10);
        car.setCar(idx);
        document.querySelectorAll(".carBtn").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        carList.hidden = true;
        hud.els.carname.textContent = CAR_PRESETS[idx].name;
      });
    });

    // Click overlay to resume
    this.overlay.addEventListener("click", () => {
      if (this.paused) this.togglePause();
    });
  }

  togglePause() {
    this.paused = !this.paused;
    this.overlay.hidden = !this.paused;
    this.menu.hidden = !this.paused;
    if (this.paused) {
      lastTime = performance.now(); // freeze dt on resume
    }
  }

  isPaused() {
    return this.paused;
  }
}

// ---------------------------------------------------------------------------
// Physics (car dynamics)
// ---------------------------------------------------------------------------
class Physics {
  constructor() {
    this.reset();
  }

  reset() {
    this.speedMS = 0;
    this.gear = 1; // 1-based index into ratios
    this.rpm = 800;
    this.slipAngle = 0;
    this.lateralG = 0;
  }

  update(dt, inputs, car) {
    const preset = CAR_PRESETS[car.carIndex];
    const throttle = inputs.drive ? 1 : 0;
    const brake = inputs.brake ? 1 : 0;
    const steer = inputs.steer; // -1..1

    // ---------- Longitudinal ----------
    const dragCoeff = 0.32;
    const rolling = 0.12;
    const speed = this.speedMS;
    const absSpeed = Math.abs(speed);

    // Engine torque curve (rough): torque peaks mid-rpm
    const rpmNorm = Math.clamp(this.rpm / 6500, 0, 1);
    const torque = (0.5 + 0.5 * Math.sin(rpmNorm * Math.PI)) * preset.accel * preset.mass * 0.6;

    let force = 0;
    if (throttle > 0 && absSpeed < preset.maxSpeedMS) {
      force = torque * throttle;
    }

    // Brake force
    const brakeForce = brake * preset.brake * preset.mass;

    // Drag + rolling resistance (always opposes motion)
    const drag = dragCoeff * absSpeed * absSpeed * (speed < 0 ? -1 : 1);
    const resist = rolling * absSpeed * (speed < 0 ? -1 : 1);

    let accel = (force - brakeForce - drag - resist) / preset.mass;
    this.speedMS += accel * dt;

    // Clamp
    if (this.speedMS > preset.maxSpeedMS) this.speedMS = preset.maxSpeedMS;
    if (this.speedMS < -preset.maxSpeedMS * 0.35) this.speedMS = -preset.maxSpeedMS * 0.35;
    if (absSpeed < 0.05) this.speedMS = 0;

    // ---------- RPM / Gear ----------
    // Wheel rpm proportional to speed * gear ratio
    const wheelRpm = absSpeed * 60 / (2 * Math.PI * 0.33); // ~0.33m radius
    const targetRpm = wheelRpm * preset.gearRatios[this.gear - 1] * 1.05;
    const rpmDiff = targetRpm - this.rpm;
    this.rpm += rpmDiff * dt * 3;
    this.rpm = Math.clamp(this.rpm, 600, 7200);

    // Auto upshift / downshift
    if (this.rpm > 6400 && this.gear < preset.gearRatios.length && absSpeed > 8) {
      this.gear++;
      this.rpm *= preset.gearRatios[this.gear - 2] / preset.gearRatios[this.gear - 1];
    } else if (this.rpm < 1500 && this.gear > 1 && absSpeed > 4) {
      this.gear--;
      this.rpm *= preset.gearRatios[this.gear] / preset.gearRatios[this.gear - 1];
    }

    // ---------- Lateral / steering ----------
    const steerRad = steer * preset.steerMax;
    // Lateral grip reduced at speed & during braking/accel
    const grip = preset.grip * (1 - absSpeed * 0.006) * (1 - brake * 0.35);
    this.lateralG = steerRad * grip * (1 + absSpeed * 0.015);
    this.slipAngle = steerRad * 0.5;

    return { speed: this.speedMS, rpm: this.rpm, gear: this.gear, lateralG: this.lateralG };
  }
}

// ---------------------------------------------------------------------------
// Car
// ---------------------------------------------------------------------------
class Car {
  constructor() {
    this.carIndex = 1; // Corsa 6S default
    this.mesh = new THREE.Group();
    scene.add(this.mesh);

    this.pos = new THREE.Vector3(0, 1.2, 0);
    this.vel = new THREE.Vector3(0, 0, 0);
    this.yaw = 0; // radians, 0 = facing +Z
    this.speedMS = 0;

    this.cameraMode = CAMERA_CHASE;
    this.cameraOffset = new THREE.Vector3(0, 2.2, -5.5);
    this.cameraTarget = new THREE.Vector3();

    this.buildBody();
    this.reset();
  }

  buildBody() {
    // Chassis
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.9, 4.4),
      new THREE.MeshStandardMaterial({ color: CAR_PRESETS[this.carIndex].color, roughness: 0.4, metalness: 0.2 })
    );
    chassis.position.y = 0.35;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    this.mesh.add(chassis);
    this.chassis = chassis;

    // Roof
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.5, 2.6),
      new THREE.MeshStandardMaterial({ color: 0x111a1a, roughness: 0.8, metalness: 0.1 })
    );
    roof.position.set(0, 1.0, 0);
    roof.castShadow = true;
    chassis.add(roof);

    // Wheels
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
    const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.72, 16);
    wheelGeo.rotateX(Math.PI / 2);
    const wheelPositions = [
      [-1.05, 0.34, 1.6], [1.05, 0.34, 1.6],
      [-1.05, 0.34, -1.9], [1.05, 0.34, -1.9],
    ];
    this.wheels = [];
    wheelPositions.forEach((p) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(p[0], p[1], p[2]);
      w.castShadow = true;
      w.receiveShadow = true;
      chassis.add(w);
      this.wheels.push({ mesh: w, rot: 0 });
    });

    // Headlights (emissive)
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xffefc0 });
    const leftLight = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, 0.25), lightMat);
    leftLight.position.set(-0.95, 0.5, 2.3);
    chassis.add(leftLight);
    const rightLight = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, 0.25), lightMat);
    rightLight.position.set(0.95, 0.5, 2.3);
    chassis.add(rightLight);

    // Cockpit detail
    const cockpit = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.35, 1.6),
      new THREE.MeshStandardMaterial({ color: 0x0d1212, roughness: 0.9 })
    );
    cockpit.position.set(0, 1.25, -0.4);
    cockpit.castShadow = true;
    chassis.add(cockpit);
  }

  setCar(idx) {
    this.carIndex = idx;
    // Rebuild body color
    const preset = CAR_PRESETS[idx];
    this.chassis.material.color.setHex(preset.color);
  }

  reset() {
    this.pos.set(0, 1.2, 0);
    this.vel.set(0, 0, 0);
    this.yaw = 0;
    this.speedMS = 0;
    this.cameraMode = CAMERA_CHASE;
    physics.reset();
    this.updateMesh(0);
  }

  cycleCamera() {
    this.cameraMode++;
    if (this.cameraMode > CAMERA_TRACK) this.cameraMode = CAMERA_CHASE;
  }

  gearName() {
    return physics.gear.toString();
  }

  positionZ() {
    return -this.pos.z; // distance traveled positive
  }

  update(dt) {
    const inputs = {
      drive: KEYS["KeyW"] || KEYS["ArrowUp"],
      brake: KEYS["KeyS"] || KEYS["ArrowDown"],
      steer: (KEYS["KeyA"] || KEYS["ArrowLeft"] ? -1 : 0) + (KEYS["KeyD"] || KEYS["ArrowRight"] ? 1 : 0),
    };
    // Clamp steer
    if (inputs.steer > 1) inputs.steer = 1;
    if (inputs.steer < -1) inputs.steer = -1;

    const state = physics.update(dt, inputs, this);
    this.speedMS = state.speed;

    // Apply motion: car faces +Z when yaw=0
    const dir = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.pos.addScaledVector(dir, this.speedMS * dt);

    // Steering changes yaw based on speed & steer
    const steerFactor = inputs.steer * (1 + this.speedMS * 0.03);
    this.yaw += steerFactor * state.lateralG * dt * 1.6;

    // Gentle yaw damping to center when no input
    if (Math.abs(inputs.steer) < 0.01 && this.speedMS > 0.5) {
      this.yaw *= 1 - dt * 1.2;
    }

    this.updateMesh(dt);
    this.updateCamera(dt);
  }

  updateMesh(dt) {
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = -this.yaw; // Three.js: rotate around Y; +Z forward => -yaw

    // Wheel spin
    const wheelSpin = (this.speedMS / 0.34) * dt;
    this.wheels.forEach((w) => {
      w.rot += wheelSpin;
      w.mesh.rotation.x = w.rot;
      // Steer front wheels
    });
    // Front wheels steer
    const steerInput = (KEYS["KeyA"] || KEYS["ArrowLeft"] ? -1 : 0) + (KEYS["KeyD"] || KEYS["ArrowRight"] ? 1 : 0);
    const steerAngle = steerInput * 0.5;
    this.wheels[0].mesh.rotation.y = steerAngle;
    this.wheels[1].mesh.rotation.y = steerAngle;
    this.wheels[0].mesh.position.z = 1.6;
    this.wheels[1].mesh.position.z = 1.6;
  }

  updateCamera(dt) {
    // Desired camera position behind/above car
    const forward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const up = new THREE.Vector3(0, 1, 0);

    let eye, target;
    switch (this.cameraMode) {
      case CAMERA_CHASE:
        eye = this.pos.clone().add(forward.clone().multiplyScalar(-this.cameraOffset.z))
                         .add(up.clone().multiplyScalar(this.cameraOffset.y));
        target = this.pos.clone().add(forward.clone().multiplyScalar(25));
        break;
      case CAMERA_HOOD:
        eye = this.pos.clone().add(forward.clone().multiplyScalar(0.6))
                         .add(up.clone().multiplyScalar(1.3));
        target = this.pos.clone().add(forward.clone().multiplyScalar(60));
        break;
      case CAMERA_COCKPIT:
        eye = this.pos.clone().add(forward.clone().multiplyScalar(0.4))
                         .add(up.clone().multiplyScalar(1.55));
        target = this.pos.clone().add(forward.clone().multiplyScalar(40));
        break;
      case CAMERA_TRACK:
        // Static track-side camera that the car passes
        eye = new THREE.Vector3(18, 7, -this.pos.z + 30);
        target = this.pos.clone();
        break;
    }

    // Smooth
    camera.position.lerpVectors(camera.position, eye, Math.min(1, dt * 6));
    cameraTarget.lerpVectors(cameraTarget, target, Math.min(1, dt * 6));
    camera.lookAt(cameraTarget);
  }
}

// ---------------------------------------------------------------------------
// Road (procedural, infinite)
// ---------------------------------------------------------------------------
class Road {
  constructor() {
    this.segments = [];
    this.mesh = new THREE.Group();
    scene.add(this.mesh);

    // Road surface geometry (long strip)
    this.segCount = 200;
    const geometry = new THREE.PlaneGeometry(ROAD_WIDTH * 1.6, ROAD_SEGMENT_LEN * this.segCount);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(0, 0.02, -ROAD_SEGMENT_LEN * this.segCount / 2);
    const material = new THREE.MeshStandardMaterial({
      color: 0x3a4444,
      roughness: 0.9,
      metalness: 0.1,
    });
    this.surface = new THREE.Mesh(geometry, material);
    this.surface.receiveShadow = true;
    this.mesh.add(this.surface);

    // Lane markings (dashed center line)
    const markGeo = new THREE.PlaneGeometry(0.35, 8);
    const markMat = new THREE.MeshBasicMaterial({ color: 0xf4f4ed });
    this.marks = [];
    for (let i = 0; i < this.segCount * 12; i++) {
      const m = new THREE.Mesh(markGeo, markMat);
      m.position.set(0, 0.03, -i * 20);
      this.mesh.add(m);
      this.marks.push(m);
    }

    // Guardrails sides
    const railMat = new THREE.MeshStandardMaterial({ color: 0x8a9494, roughness: 0.6 });
    const railGeo = new THREE.CylinderGeometry(0.12, 0.12, ROAD_SEGMENT_LEN * this.segCount);
    railGeo.rotateX(Math.PI / 2);
    for (const sx of [-ROAD_WIDTH * 0.62, ROAD_WIDTH * 0.62]) {
      const r = new THREE.Mesh(railGeo, railMat);
      r.position.set(sx, 0.9, -ROAD_SEGMENT_LEN * this.segCount / 2);
      r.receiveShadow = true;
      this.mesh.add(r);
    }

    // Build initial curve profile (sine-based mountain road)
    this.curveOffset = 0;
    this.rebuild();
  }

  rebuild() {
    // Nothing to rebuild for static strip; handled by shader-like scrolling via shader would be ideal,
    // but we keep simple: surface is long enough; we shift it as the car advances.
  }

  update(carZ) {
    // Scroll road so it always extends ahead of the car.
    // The plane is centered; we move it so car stays near middle z-wise.
    const wrap = ROAD_SEGMENT_LEN * this.segCount; // length of plane
    // Keep surface centered around car position
    const targetZ = -carZ - wrap / 2;
    const diff = targetZ - this.surface.position.z;
    // Move in whole-segment increments to avoid marking drift
    const step = ROAD_SEGMENT_LEN * 2;
    const shifts = Math.round(diff / step);
    if (shifts !== 0) {
      this.surface.position.z += shifts * step;
      // Move lane marks similarly
      this.marks.forEach((m) => {
        m.position.z += shifts * step;
        if (m.position.z > 500) m.position.z -= wrap;
        if (m.position.z < -wrap - 500) m.position.z += wrap;
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Scenery (trees, mountains, lake)
// ---------------------------------------------------------------------------
class Scenery {
  constructor() {
    this.group = new THREE.Group();
    scene.add(this.group);

    this.trees = [];
    this.mountains = [];

    // Skybox-ish gradient handled by fog + a distant plane
    this.buildDistantMountains();
    this.buildLake();
    this.spawnTreesAround(0);
  }

  buildDistantMountains() {
    const mat = new THREE.MeshStandardMaterial({ color: 0x141c1c, roughness: 1, metalness: 0 });
    for (let i = 0; i < 12; i++) {
      const h = 200 + Math.random() * 400;
      const geo = new THREE.ConeGeometry(220 + Math.random() * 180, h, 4);
      geo.rotateY(Math.random() * Math.PI);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(
        (Math.random() - 0.5) * 2200,
        h / 2 - 20,
        (Math.random() - 0.5) * -3000 - 800
      );
      m.receiveShadow = true;
      this.group.add(m);
      this.mountains.push(m);
    }
  }

  buildLake() {
    // Starting area lake
    const lake = new THREE.Mesh(
      new CircleGeometry(520, 32),
      new THREE.MeshStandardMaterial({ color: 0x1b3a4a, roughness: 0.2, metalness: 0.8, transparent: true, opacity: 0.9 })
    );
    lake.rotateX(-Math.PI / 2);
    lake.position.set(0, 0.05, -700);
    lake.receiveShadow = true;
    this.group.add(lake);

    // Shore line
    const shore = new THREE.Mesh(
      new RingGeometry(500, 530, 64),
      new THREE.MeshStandardMaterial({ color: 0x2d5a6b, roughness: 0.8 })
    );
    shore.rotateX(-Math.PI / 2);
    shore.position.set(0, 0.06, -700);
    this.group.add(shore);
  }

  spawnTreesAround(carZ) {
    // Procedural trees along road edges
    const treeMat = new THREE.MeshStandardMaterial({ color: 0x1d3b1d, roughness: 1 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3e2723, roughness: 0.9 });
    const trunkGeo = new CylinderGeometry(0.25, 0.35, 2.2, 8);
    const leafGeo = new ConeGeometry(1.6, 4, 8);

    const startZ = Math.floor(carZ / ROAD_SEGMENT_LEN) * ROAD_SEGMENT_LEN - 120;
    const endZ = startZ + ROAD_SEGMENT_LEN * 12;

    for (let z = startZ; z < endZ; z += 14) {
      for (const side of [-1, 1]) {
        if (Math.random() < 0.7) {
          const x = side * (ROAD_WIDTH * 0.75 + Math.random() * 12);
          const g = new THREE.Group();
          const trunk = new THREE.Mesh(trunkGeo, trunkMat);
          trunk.position.y = 1.1;
          trunk.castShadow = true;
          trunk.receiveShadow = true;
          g.add(trunk);
          const leaves = new THREE.Mesh(leafGeo, treeMat);
          leaves.position.y = 3.4;
          leaves.castShadow = true;
          g.add(leaves);
          g.position.set(x, 0.02, -z);
          this.group.add(g);
          this.trees.push({ mesh: g, z: -z });
        }
      }
    }
  }

  update(carZ) {
    // Remove distant trees behind, spawn ahead
    const ahead = -carZ + ROAD_SEGMENT_LEN * 8;
    const behind = -carZ - ROAD_SEGMENT_LEN * 4;

    // Simple cull: if we have few trees ahead, spawn more
    const aheadCount = this.trees.filter((t) => t.z > ahead).length;
    if (aheadCount < 30) {
      const baseZ = Math.floor(carZ / ROAD_SEGMENT_LEN) * ROAD_SEGMENT_LEN;
      this.spawnTreesAround(baseZ);
    }
    // Dispose far behind trees
    this.trees = this.trees.filter((t) => {
      if (t.z < behind - 400) {
        this.group.remove(t.mesh);
        return false;
      }
      return true;
    });
  }
}

// ---------------------------------------------------------------------------
// Helpers (polyfill Math.clamp if missing)
// ---------------------------------------------------------------------------
if (!Math.clamp) Math.clamp = (v, min, max) => Math.min(max, Math.max(min, v));

// Geometry polyfills (Three.js r160 has these; keep safe)
const CircleGeometry = THREE.CircleGeometry;
const RingGeometry = THREE.RingGeometry;
const CylinderGeometry = THREE.CylinderGeometry;

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
main();
