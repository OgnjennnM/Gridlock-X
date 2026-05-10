const canvas = document.getElementById('gameCanvas');
const bootOverlay = document.getElementById('bootOverlay');
const winOverlay = document.getElementById('winOverlay');
const loseOverlay = document.getElementById('loseOverlay');
const enterBtn = document.getElementById('enterBtn');
const backBtn = document.getElementById('backBtn');
const gameSettingsBtn = document.getElementById('gameSettingsBtn');
const gameSettingsModal = document.getElementById('gameSettingsModal');
const gameSettingsBackdrop = document.getElementById('gameSettingsBackdrop');
const closeGameSettingsBtn = document.getElementById('closeGameSettingsBtn');
const resumeFromSettingsBtn = document.getElementById('resumeFromSettingsBtn');
const settingsBackMenuBtn = document.getElementById('settingsBackMenuBtn');
const gameRadarToggleBtn = document.getElementById('gameRadarToggleBtn');
const gameDroneToggleBtn = document.getElementById('gameDroneToggleBtn');
const restartBtn = document.getElementById('restartBtn');
const menuBtn = document.getElementById('menuBtn');
const retryBtn = document.getElementById('retryBtn');
const loseMenuBtn = document.getElementById('loseMenuBtn');
const settingsReadout = document.getElementById('settingsReadout');
const difficultyHud = document.getElementById('difficultyHud');
const radarHud = document.getElementById('radarHud');
const droneHud = document.getElementById('droneHud');
const loseTitle = document.getElementById('loseTitle');
const loseText = document.getElementById('loseText');
const radarWrap = document.getElementById('radarWrap');
const radarCanvas = document.getElementById('radarCanvas');
const radarCtx = radarCanvas.getContext('2d');

const savedSettings = JSON.parse(localStorage.getItem('gridlockSettings') || '{}');
const difficulty = savedSettings.difficulty || 'Normal';
const radarDefault = typeof savedSettings.radarDefault === 'boolean' ? savedSettings.radarDefault : true;
const droneEnabledSetting = typeof savedSettings.droneEnabled === 'boolean' ? savedSettings.droneEnabled : true;

settingsReadout.textContent = `Saved settings: Difficulty = ${difficulty} · Radar by default = ${radarDefault ? 'ON' : 'OFF'} · Drone = ${droneEnabledSetting ? 'ON' : 'OFF'}`;
difficultyHud.textContent = `Difficulty: ${difficulty}`;
radarHud.textContent = `Radar: ${radarDefault ? 'ON' : 'OFF'}`;
droneHud.textContent = `Drone: ${droneEnabledSetting ? 'ON' : 'OFF'}`;

let radarEnabled = radarDefault;
const radarRange = difficulty === 'Extreme' ? 8 : difficulty === 'Hard' ? 9 : 10;

function gameClickSound(freq = 620, duration = 0.06, type = 'triangle', volume = 0.055) {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;

  const ctx = window.__gxGameAudioCtx || new AudioContextClass();
  window.__gxGameAudioCtx = ctx;

  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.value = volume;

  osc.connect(gain);
  gain.connect(ctx.destination);

  const now = ctx.currentTime;
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.start(now);
  osc.stop(now + duration);
}

const soundSystem = {
  ready: false,
  loops: {},
  oneShots: {},
  footstepIndex: 0,
  footstepCooldown: 0,
};

function makeAudio(src, loop = false, volume = 0) {
  const audio = new Audio(src);
  audio.loop = loop;
  audio.volume = volume;
  audio.preload = 'auto';
  return audio;
}

function initGameSounds() {
  if (soundSystem.ready) return;

  soundSystem.loops.ambient = makeAudio('sounds/ambient_loop.wav', true, 0);
  soundSystem.loops.laser = makeAudio('sounds/laser_loop.wav', true, 0);
  soundSystem.loops.drone = makeAudio('sounds/drone_loop.wav', true, 0);
  soundSystem.loops.chase = makeAudio('sounds/drone_chase_loop.wav', true, 0);
  soundSystem.loops.exitPortal = makeAudio('sounds/portal_loop.wav', true, 0);
  soundSystem.loops.teleportIdle = makeAudio('sounds/teleport_idle.wav', true, 0);

  soundSystem.oneShots.footsteps = [
    'sounds/move_loop1.wav',
    'sounds/move_loop2.wav'
  ];
  soundSystem.oneShots.teleport = 'sounds/teleport_activation.wav';
  soundSystem.oneShots.win = 'sounds/win.wav';
  soundSystem.oneShots.lose = 'sounds/lose.wav';
  soundSystem.oneShots.laserHit = 'sounds/laser_hit.wav';
  soundSystem.oneShots.droneCaught = 'sounds/drone_caught.wav';

  Object.values(soundSystem.loops).forEach(audio => {
    audio.play().catch(() => {});
  });

  soundSystem.ready = true;
}

function smoothVolume(name, target, speed = 0.08) {
  const audio = soundSystem.loops[name];
  if (!audio) return;

  target = Math.max(0, Math.min(1, target));
  audio.volume += (target - audio.volume) * speed;

  if (target > 0.002 && audio.paused) {
    audio.play().catch(() => {});
  }
}

function playGameSound(name, volume = 0.5) {
  const src = soundSystem.oneShots[name];
  if (!src) return;

  const audio = new Audio(src);
  audio.volume = Math.max(0, Math.min(1, volume));
  audio.play().catch(() => {});
}

function playFootstepSound() {
  const steps = soundSystem.oneShots.footsteps;
  if (!steps || steps.length === 0) return;

  const src = steps[soundSystem.footstepIndex % steps.length];
  soundSystem.footstepIndex += 1;

  const audio = new Audio(src);
  audio.volume = 0.22;
  audio.play().catch(() => {});
}

function stopGameplayLoops() {
  smoothVolume('laser', 0, 0.18);
  smoothVolume('drone', 0, 0.18);
  smoothVolume('chase', 0, 0.18);
  smoothVolume('exitPortal', 0, 0.18);
  smoothVolume('teleportIdle', 0, 0.18);
}

function updateGameSounds(delta) {
  if (!soundSystem.ready) return;

  soundSystem.footstepCooldown = Math.max(0, soundSystem.footstepCooldown - delta);

  if (!gameStarted) {
    smoothVolume('ambient', 0, 0.12);
    stopGameplayLoops();
    return;
  }

  if (gameWon || gameLost) {
    smoothVolume('ambient', 0.05, 0.08);
    stopGameplayLoops();
    return;
  }

  smoothVolume('ambient', 0.14, 0.035);

  const playerMoving = move.forward || move.backward || move.left || move.right;
  if (playerMoving && soundSystem.footstepCooldown <= 0) {
    playFootstepSound();
    soundSystem.footstepCooldown = 0.42;
  }

  let nearestLaser = Infinity;
  let activeLaserNear = false;

  for (const trap of laserTraps) {
    const d = Math.hypot(camera.position.x - trap.centerX, camera.position.z - trap.centerZ);
    if (d < nearestLaser) nearestLaser = d;
    if (trap.active && d < 6.5) activeLaserNear = true;
  }

  const laserLevel = nearestLaser < 9 ? Math.max(0, 1 - nearestLaser / 9) : 0;
  smoothVolume('laser', activeLaserNear ? 0.07 + laserLevel * 0.25 : laserLevel * 0.06, 0.12);

  if (droneEnabled && drone) {
    const droneDistance = Math.hypot(camera.position.x - drone.position.x, camera.position.z - drone.position.z);
    const droneLevel = droneDistance < 22 ? Math.max(0, 1 - droneDistance / 22) : 0;

    smoothVolume('drone', 0.055 + droneLevel * 0.34 + (droneMode === 'chase' ? 0.08 : 0), 0.11);
    smoothVolume('chase', droneMode === 'chase' ? 0.28 : 0, 0.14);
  } else {
    smoothVolume('drone', 0, 0.12);
    smoothVolume('chase', 0, 0.12);
  }

  if (exitTriggerPosition) {
    const exitDistance = Math.hypot(camera.position.x - exitTriggerPosition.x, camera.position.z - exitTriggerPosition.z);
    const exitLevel = exitDistance < 9 ? Math.max(0, 1 - exitDistance / 9) : 0;
    smoothVolume('exitPortal', exitLevel * 0.28, 0.10);
  } else {
    smoothVolume('exitPortal', 0, 0.10);
  }

  if (teleportPortal && teleportPortal.userData && teleportPortal.userData.portalGroup) {
    const portalPosition = teleportPortal.userData.portalGroup.position;
    const teleportDistance = Math.hypot(camera.position.x - portalPosition.x, camera.position.z - portalPosition.z);
    const teleportLevel = teleportDistance < 8 ? Math.max(0, 1 - teleportDistance / 8) : 0;
    smoothVolume('teleportIdle', teleportLevel * 0.24, 0.10);
  } else {
    smoothVolume('teleportIdle', 0, 0.10);
  }
}



const scene = new THREE.Scene();
scene.background = new THREE.Color(0x090c12);
scene.fog = new THREE.Fog(0x090c12, 20, 145);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 500);
camera.position.set(0, 1.8, 0);

scene.add(new THREE.AmbientLight(0xd7deea, 0.82));

const cyanLight = new THREE.PointLight(0x8fd8ff, 10, 68);
cyanLight.position.set(-18, 8, -14);
scene.add(cyanLight);

const redAccentLight = new THREE.PointLight(0xff4338, 7, 56);
redAccentLight.position.set(18, 6, 14);
scene.add(redAccentLight);

const dirLight = new THREE.DirectionalLight(0xe8edf4, 1.18);
dirLight.position.set(4, 12, 2);
scene.add(dirLight);

const hemiLight = new THREE.HemisphereLight(0xa9b8c8, 0x090c12, 0.45);
scene.add(hemiLight);

const floorGeo = new THREE.PlaneGeometry(260, 260, 40, 40);
const floorMat = new THREE.MeshStandardMaterial({
  color: 0x40454b,
  emissive: 0x0a0b0d,
  emissiveIntensity: 0.06,
  metalness: 0.40,
  roughness: 0.50,
});
const floor = new THREE.Mesh(floorGeo, floorMat);
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

function addFloorSciFiDetails() {
  const seamMat = new THREE.MeshBasicMaterial({ color: 0x23272d, transparent: true, opacity: 0.85 });
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0xa77a4f, transparent: true, opacity: 0.26 });
  const centerMat = new THREE.MeshBasicMaterial({ color: 0x20242a, transparent: true, opacity: 0.55 });

  for (let x = -117; x <= 117; x += 13) {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 260), seamMat);
    seam.position.set(x, 0.012, 0);
    scene.add(seam);
  }

  for (let z = -117; z <= 117; z += 13) {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(260, 0.012, 0.05), seamMat);
    seam.position.set(0, 0.012, z);
    scene.add(seam);
  }

  for (const laneX of [-1.8, 1.8]) {
    const lane = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.015, 260), centerMat);
    lane.position.set(laneX, 0.018, 0);
    scene.add(lane);
  }

  for (let z = -112; z <= 112; z += 16) {
    for (const x of [-32, 32]) {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.016, 0.22), edgeMat);
      tread.position.set(x, 0.02, z);
      scene.add(tread);
    }
  }
}
addFloorSciFiDetails();


const grid = new THREE.GridHelper(260, 130, 0x59f3ff, 0x17395d);
grid.material.opacity = 0.028;
grid.material.transparent = true;
scene.add(grid);

const wallBoxes = [];
const laserTraps = [];
let teleportPortal = null;
let teleportCore = null;
let teleportParticles = [];
let teleportTarget = null;
let teleportCooldown = 0;
let teleportFlash = 0;
let drone = null;
let droneLight = null;
let droneBeam = null;
let droneEnabled = droneEnabledSetting;
let droneMode = 'patrol';
let droneTargetIndex = 0;
let dronePath = [];
let droneScanPulse = 0;
let exitMarker = null;
let exitCenter = null;
let exitTriggerPosition = null;
let exitAura = null;
let exitRings = [];
let exitParticles = [];
let winEffectGroup = null;
let loseEffectGroup = null;
let endScreenPulse = 0;
let gameWon = false;
let gameLost = false;
let gameStarted = false;
let initialYaw = 0;

function registerWall(mesh) {
  const box = new THREE.Box3().setFromObject(mesh);
  box.min.x -= 0.06;
  box.max.x += 0.06;
  box.min.z -= 0.06;
  box.max.z += 0.06;
  wallBoxes.push(box);
}


function addWallSciFiDetails(mesh, w, h, d) {
  if (Math.max(w, d) < 1.2) return;

  const isHorizontal = w >= d;

  const panelMat = new THREE.MeshStandardMaterial({
    color: 0x171a1f,
    emissive: 0x020203,
    metalness: 0.32,
    roughness: 0.48
  });

  const bevelMat = new THREE.MeshStandardMaterial({
    color: 0x555a60,
    emissive: 0x070809,
    metalness: 0.48,
    roughness: 0.34
  });

  const redLineMat = new THREE.MeshBasicMaterial({
    color: 0xff3030,
    transparent: true,
    opacity: 0.82
  });

  const ribMat = new THREE.MeshStandardMaterial({
    color: 0x292d33,
    emissive: 0x040405,
    metalness: 0.40,
    roughness: 0.40
  });

  for (const sign of [1, -1]) {
    if (isHorizontal) {
      const faceZ = sign * (d / 2 + 0.015);

      const lowerPanel = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(1.0, w * 0.84), 0.64, 0.035),
        panelMat
      );
      lowerPanel.position.set(0, 0.90 - h / 2, faceZ);
      mesh.add(lowerPanel);

      const redLine = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(1.2, w * 0.88), 0.032, 0.038),
        redLineMat
      );
      redLine.position.set(0, 1.40 - h / 2, sign * (d / 2 + 0.024));
      mesh.add(redLine);

      const topBevel = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(1.2, w * 0.92), 0.16, 0.055),
        bevelMat
      );
      topBevel.position.set(0, h / 2 - 0.30, faceZ);
      mesh.add(topBevel);

      const ribOffset = Math.min(Math.max(0.9, w * 0.18), Math.max(0.9, w / 2 - 0.7));
      for (const rx of [-ribOffset, 0, ribOffset]) {
        if (Math.abs(rx) < 0.1 && w < 3.2) continue;
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.50, 0.042), ribMat);
        rib.position.set(rx, -0.05, faceZ);
        mesh.add(rib);
      }
    } else {
      const faceX = sign * (w / 2 + 0.015);

      const lowerPanel = new THREE.Mesh(
        new THREE.BoxGeometry(0.035, 0.64, Math.max(1.0, d * 0.84)),
        panelMat
      );
      lowerPanel.position.set(faceX, 0.90 - h / 2, 0);
      mesh.add(lowerPanel);

      const redLine = new THREE.Mesh(
        new THREE.BoxGeometry(0.038, 0.032, Math.max(1.2, d * 0.88)),
        redLineMat
      );
      redLine.position.set(sign * (w / 2 + 0.024), 1.40 - h / 2, 0);
      mesh.add(redLine);

      const topBevel = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.16, Math.max(1.2, d * 0.92)),
        bevelMat
      );
      topBevel.position.set(faceX, h / 2 - 0.30, 0);
      mesh.add(topBevel);

      const ribOffset = Math.min(Math.max(0.9, d * 0.18), Math.max(0.9, d / 2 - 0.7));
      for (const rz of [-ribOffset, 0, ribOffset]) {
        if (Math.abs(rz) < 0.1 && d < 3.2) continue;
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.042, 1.50, 0.07), ribMat);
        rib.position.set(faceX, -0.05, rz);
        mesh.add(rib);
      }
    }
  }
}

function createWall(x, y, z, w, h, d, color = 0x132546) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x62686f,
    emissive: 0x08090a,
    emissiveIntensity: 0.10,
    metalness: 0.44,
    roughness: 0.34
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  addWallSciFiDetails(mesh, w, h, d);
  scene.add(mesh);
  registerWall(mesh);
  return mesh;
}

function createPillar(x, z) {
  const pillar = createWall(x, 2.5, z, 0.45, 5, 0.45, 0x50555b);
  pillar.material.color = new THREE.Color(0x50555b);
  pillar.material.emissive = new THREE.Color(0x090a0b);
  pillar.material.emissiveIntensity = 0.10;
  return pillar;
}

function getMazeConfig(level) {
  if (level === 'Hard') return { cols: 11, rows: 11, cellSize: 6 };
  if (level === 'Extreme') return { cols: 15, rows: 15, cellSize: 5 };
  return { cols: 9, rows: 9, cellSize: 7 };
}

function generateMaze(cols, rows) {
  const cells = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => ({
      row,
      col,
      visited: false,
      walls: { top: true, right: true, bottom: true, left: true }
    }))
  );

  const stack = [];
  let current = cells[0][0];
  current.visited = true;

  const directions = [
    { dr: -1, dc: 0, wall: 'top', opposite: 'bottom' },
    { dr: 0, dc: 1, wall: 'right', opposite: 'left' },
    { dr: 1, dc: 0, wall: 'bottom', opposite: 'top' },
    { dr: 0, dc: -1, wall: 'left', opposite: 'right' }
  ];

  while (true) {
    const neighbors = [];
    for (const dir of directions) {
      const nr = current.row + dir.dr;
      const nc = current.col + dir.dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !cells[nr][nc].visited) {
        neighbors.push({ cell: cells[nr][nc], dir });
      }
    }

    if (neighbors.length > 0) {
      const nextChoice = neighbors[Math.floor(Math.random() * neighbors.length)];
      current.walls[nextChoice.dir.wall] = false;
      nextChoice.cell.walls[nextChoice.dir.opposite] = false;
      stack.push(current);
      current = nextChoice.cell;
      current.visited = true;
    } else if (stack.length > 0) {
      current = stack.pop();
    } else {
      break;
    }
  }

  cells[rows - 1][cols - 1].walls.right = false;
  return cells;
}


function createExitSecurityBarrier(exitX, exitZ, cellSize) {
  const barrierX = exitX + cellSize * 0.50;
  const barrierY = 1.55;
  const barrierHeight = 3.1;
  const barrierWidth = cellSize + 0.95;

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x242a31,
    emissive: 0x07090a,
    emissiveIntensity: 0.32,
    metalness: 0.68,
    roughness: 0.24
  });

  const energyMat = new THREE.MeshBasicMaterial({
    color: 0x59f3ff,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  const blocker = createWall(barrierX, barrierY, exitZ, 0.42, barrierHeight, barrierWidth, 0x2c333b);
  blocker.material.color = new THREE.Color(0x2c333b);
  blocker.material.emissive = new THREE.Color(0x061014);
  blocker.material.emissiveIntensity = 0.24;

  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, barrierWidth), frameMat);
  frameTop.position.set(barrierX - 0.02, barrierHeight + 0.08, exitZ);
  scene.add(frameTop);

  const frameBottom = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, barrierWidth), frameMat);
  frameBottom.position.set(barrierX - 0.02, 0.12, exitZ);
  scene.add(frameBottom);

  const energyPlane = new THREE.Mesh(new THREE.PlaneGeometry(barrierWidth * 0.96, barrierHeight * 0.82, 1, 1), energyMat);
  energyPlane.position.set(barrierX - 0.26, barrierY, exitZ);
  energyPlane.rotation.y = Math.PI / 2;
  energyPlane.userData.exitBarrier = true;
  scene.add(energyPlane);

  return { blocker, energyPlane };
}


function buildMaze(cells, cellSize) {
  const rows = cells.length;
  const cols = cells[0].length;
  const mazeWidth = cols * cellSize;
  const mazeHeight = rows * cellSize;
  const halfWidth = mazeWidth / 2;
  const halfHeight = mazeHeight / 2;

  const wallThickness = 0.45;
  const wallHeight = 4;
  const createdWalls = new Set();
  const pillars = [];
  const cellData = [];

  function cellCenter(row, col) {
    const x = col * cellSize - halfWidth + cellSize / 2;
    const z = row * cellSize - halfHeight + cellSize / 2;
    return { x, z };
  }

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const cell = cells[row][col];
      const center = cellCenter(row, col);
      cellData.push({ row, col, x: center.x, z: center.z, walls: { ...cell.walls } });

      if (cell.walls.top) {
        const key = `h-${row}-${col}`;
        if (!createdWalls.has(key)) {
          createdWalls.add(key);
          createWall(center.x, wallHeight / 2, center.z - cellSize / 2, cellSize + wallThickness, wallHeight, wallThickness);
        }
      }

      if (cell.walls.left) {
        const key = `v-${row}-${col}`;
        if (!createdWalls.has(key)) {
          createdWalls.add(key);
          createWall(center.x - cellSize / 2, wallHeight / 2, center.z, wallThickness, wallHeight, cellSize + wallThickness);
        }
      }

      if (row === rows - 1 && cell.walls.bottom) {
        createWall(center.x, wallHeight / 2, center.z + cellSize / 2, cellSize + wallThickness, wallHeight, wallThickness);
      }

      if (col === cols - 1 && cell.walls.right) {
        createWall(center.x + cellSize / 2, wallHeight / 2, center.z, wallThickness, wallHeight, cellSize + wallThickness);
      }

      const px = center.x - cellSize / 2;
      const pz = center.z - cellSize / 2;
      pillars.push(createPillar(px, pz));
      if (row === rows - 1) pillars.push(createPillar(px, pz + cellSize));
      if (col === cols - 1) pillars.push(createPillar(px + cellSize, pz));
      if (row === rows - 1 && col === cols - 1) pillars.push(createPillar(px + cellSize, pz + cellSize));
    }
  }

  const startCenter = cellCenter(0, 0);
  camera.position.set(startCenter.x, 1.8, startCenter.z);

  const startCell = cells[0][0];
  if (!startCell.walls.right) {
    initialYaw = -Math.PI / 2; 
  } else if (!startCell.walls.bottom) {
    initialYaw = Math.PI; 
  } else if (!startCell.walls.left) {
    initialYaw = Math.PI / 2; 
  } else {
    initialYaw = 0; 
  }

  exitCenter = cellCenter(rows - 1, cols - 1);

  const exitGroup = new THREE.Group();
  exitGroup.position.set(exitCenter.x + cellSize * 0.25, 0.05, exitCenter.z);
  exitTriggerPosition = new THREE.Vector3(exitGroup.position.x, 1.8, exitGroup.position.z);
  scene.add(exitGroup);

  const exitBaseGeo = new THREE.CylinderGeometry(1.15, 1.32, 0.16, 48);
  const exitBaseMat = new THREE.MeshStandardMaterial({
    color: 0x20262d,
    emissive: 0x082b33,
    emissiveIntensity: 0.35,
    metalness: 0.62,
    roughness: 0.24
  });
  const exitBase = new THREE.Mesh(exitBaseGeo, exitBaseMat);
  exitBase.position.y = 0.03;
  exitGroup.add(exitBase);

  const exitGeo = new THREE.CylinderGeometry(0.72, 0.92, 3.15, 36, 1, true);
  const exitMat = new THREE.MeshStandardMaterial({
    color: 0x62f6ff,
    emissive: 0x19dfff,
    emissiveIntensity: 0.95,
    metalness: 0.34,
    roughness: 0.16,
    transparent: true,
    opacity: 0.74,
    side: THREE.DoubleSide
  });
  exitMarker = new THREE.Mesh(exitGeo, exitMat);
  exitMarker.position.set(0, 1.62, 0);
  exitMarker.userData.exitGroup = exitGroup;
  exitGroup.add(exitMarker);

  const auraGeo = new THREE.CylinderGeometry(1.05, 1.28, 3.45, 48, 1, true);
  const auraMat = new THREE.MeshBasicMaterial({
    color: 0x59f3ff,
    transparent: true,
    opacity: 0.13,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  exitAura = new THREE.Mesh(auraGeo, auraMat);
  exitAura.position.y = 1.62;
  exitGroup.add(exitAura);

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x9af4ff,
    transparent: true,
    opacity: 0.46,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.82 + i * 0.18, 0.025, 10, 64), ringMat.clone());
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.62 + i * 0.82;
    ring.userData.spin = i % 2 === 0 ? 1 : -1;
    ring.userData.baseY = ring.position.y;
    exitGroup.add(ring);
    exitRings.push(ring);
  }

  const exitLight = new THREE.PointLight(0x59f3ff, 3.0, 9);
  exitLight.position.set(0, 1.8, 0);
  exitLight.userData.exitLight = true;
  exitGroup.add(exitLight);
  exitParticles.push(exitLight);

  const particleGeo = new THREE.SphereGeometry(0.035, 8, 8);
  const particleMat = new THREE.MeshBasicMaterial({
    color: 0x9af4ff,
    transparent: true,
    opacity: 0.68,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  for (let i = 0; i < 20; i++) {
    const p = new THREE.Mesh(particleGeo, particleMat.clone());
    const angle = (i / 20) * Math.PI * 2;
    const radius = 0.45 + Math.random() * 0.75;
    p.position.set(Math.cos(angle) * radius, 0.35 + Math.random() * 2.6, Math.sin(angle) * radius);
    p.userData.angle = angle;
    p.userData.radius = radius;
    p.userData.speed = 0.5 + Math.random() * 0.9;
    p.userData.baseY = p.position.y;
    exitGroup.add(p);
    exitParticles.push(p);
  }

  createExitSecurityBarrier(exitCenter.x, exitCenter.z, cellSize);

  return { pillars, cellData, cellSize, startCenter, exitCenter };
}

function createLaserBeam(axis, span, centerX, centerZ, height) {
  const auraGeo = axis === 'horizontal'
    ? new THREE.BoxGeometry(span, 0.34, 0.34)
    : new THREE.BoxGeometry(0.34, 0.34, span);

  const coreGeo = axis === 'horizontal'
    ? new THREE.BoxGeometry(span, 0.095, 0.095)
    : new THREE.BoxGeometry(0.095, 0.095, span);

  const hotGeo = axis === 'horizontal'
    ? new THREE.BoxGeometry(span, 0.035, 0.035)
    : new THREE.BoxGeometry(0.035, 0.035, span);

  const auraMat = new THREE.MeshBasicMaterial({
    color: 0xff235d,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xff3a66,
    transparent: true,
    opacity: 0.86,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  const hotMat = new THREE.MeshBasicMaterial({
    color: 0xfff0f4,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  const aura = new THREE.Mesh(auraGeo, auraMat);
  const core = new THREE.Mesh(coreGeo, coreMat);
  const hot = new THREE.Mesh(hotGeo, hotMat);

  aura.position.set(centerX, height, centerZ);
  core.position.set(centerX, height, centerZ);
  hot.position.set(centerX, height, centerZ);

  aura.userData.baseY = height;
  core.userData.baseY = height;
  hot.userData.baseY = height;

  aura.renderOrder = 2;
  core.renderOrder = 3;
  hot.renderOrder = 4;

  scene.add(aura, core, hot);

  return { aura, core, hot };
}

function createLaserTrap(cell, variant, cellSize, phaseOffset) {
  const margin = 0.08;
  const span = cellSize - margin * 2;

const heights = variant.pattern === 'wall'
  ? [0.48, 1.05, 1.62]
  : (variant.mode === 'movingVertical'
      ? [0.95]
      : [variant.height === 'low' ? 0.92 : 1.45]);

  const postGeo = new THREE.CylinderGeometry(0.18, 0.23, 2.15, 18);
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x2b3036,
    emissive: 0x08090a,
    emissiveIntensity: 0.24,
    metalness: 0.68,
    roughness: 0.24
  });

  const emitterGeo = new THREE.SphereGeometry(0.18, 14, 14);
  const emitterMat = new THREE.MeshBasicMaterial({
    color: 0xff344f,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending
  });

  const capGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.08, 18);
  const capMat = new THREE.MeshStandardMaterial({
    color: 0x111318,
    emissive: 0x260707,
    emissiveIntensity: 0.35,
    metalness: 0.62,
    roughness: 0.28
  });

  const posts = [];
  const lights = [];
  const beams = [];

  const postA = new THREE.Mesh(postGeo, postMat);
  const postB = new THREE.Mesh(postGeo, postMat);

  if (variant.axis === 'horizontal') {
    postA.position.set(cell.x - cellSize / 2 + margin, 1.02, cell.z);
    postB.position.set(cell.x + cellSize / 2 - margin, 1.02, cell.z);
  } else {
    postA.position.set(cell.x, 1.02, cell.z - cellSize / 2 + margin);
    postB.position.set(cell.x, 1.02, cell.z + cellSize / 2 - margin);
  }

  scene.add(postA, postB);
  posts.push(postA, postB);

  const emitterA = new THREE.Mesh(emitterGeo, emitterMat.clone());
  const emitterB = new THREE.Mesh(emitterGeo, emitterMat.clone());
  const capA = new THREE.Mesh(capGeo, capMat);
  const capB = new THREE.Mesh(capGeo, capMat);

  emitterA.position.copy(postA.position);
  emitterB.position.copy(postB.position);
  capA.position.copy(postA.position);
  capB.position.copy(postB.position);

  emitterA.position.y = heights[0] || 1.1;
  emitterB.position.y = heights[0] || 1.1;
  capA.position.y = 2.08;
  capB.position.y = 2.08;

  scene.add(emitterA, emitterB, capA, capB);
  posts.push(emitterA, emitterB, capA, capB);

  const glowA = new THREE.PointLight(0xff304c, 3.2, 5.0);
  const glowB = new THREE.PointLight(0xff304c, 3.2, 5.0);
  glowA.position.copy(postA.position);
  glowB.position.copy(postB.position);
  glowA.position.y = heights[0] || 1.1;
  glowB.position.y = heights[0] || 1.1;
  scene.add(glowA, glowB);
  lights.push(glowA, glowB);

  for (const h of heights) {
    beams.push(createLaserBeam(variant.axis, span, cell.x, cell.z, h));
  }

  const trap = {
    beams,
    posts,
    lights,
    axis: variant.axis,
    pattern: variant.pattern,
    mode: variant.mode,
    centerX: cell.x,
    centerZ: cell.z,
    originX: cell.x,
    originZ: cell.z,
    span,
    cellSize,
    active: true,
    phaseOffset,
    moveAmplitude: variant.mode === 'movingVertical' ? 0 : (variant.mode === 'moving' ? Math.max(0.35, cellSize * 0.16) : 0),
    verticalAmplitude: variant.mode === 'movingVertical' ? 1.35 : 0,
    moveSpeed: variant.mode === 'movingVertical' ? 1.2 : (variant.mode === 'moving' ? (variant.pattern === 'wall' ? 1.3 : 1.6) : 0)
  };

  laserTraps.push(trap);
}

function selectLaserCells(cellData) {
  const valid = [];
  const maxRow = Math.max(...cellData.map(c => c.row));
  const maxCol = Math.max(...cellData.map(c => c.col));

  for (const cell of cellData) {
    const { top, right, bottom, left } = cell.walls;
    if (cell.row === 0 && cell.col === 0) continue;
    if (cell.row === maxRow && cell.col === maxCol) continue;

    const horizontalCorridor = top && bottom && !left && !right;
    const verticalCorridor = left && right && !top && !bottom;

    if (horizontalCorridor) valid.push({ ...cell, axis: 'vertical' });
    if (verticalCorridor) valid.push({ ...cell, axis: 'horizontal' });
  }

  return valid;
}

function createLaserSet(cellData, level, cellSize) {
  const straightCells = selectLaserCells(cellData);
  const desiredCount = level === 'Extreme' ? 8 : level === 'Hard' ? 6 : 4;
  const used = new Set();

  const variants = [
    { pattern: 'single', height: 'mid', mode: 'blink' },
    { pattern: 'wall', height: 'mid', mode: 'blink' },
    { pattern: 'single', height: 'low', mode: 'movingVertical' },
    { pattern: 'single', height: 'mid', mode: 'movingVertical' },
    { pattern: 'wall', height: 'mid', mode: 'blink' },
    { pattern: 'single', height: 'mid', mode: 'movingVertical' },
    { pattern: 'single', height: 'low', mode: 'blink' },
    { pattern: 'single', height: 'mid', mode: 'movingVertical' }
  ];

  if (level === 'Normal' && straightCells.length > 0) {
    const cell = straightCells[Math.floor(Math.random() * straightCells.length)];

    createLaserTrap(
      cell,
      { axis: cell.axis, pattern: 'single', height: 'mid', mode: 'movingVertical' },
      cellSize,
      0
    );

    used.add(`${cell.row}-${cell.col}`);
  }

  const startIndex = level === 'Normal' ? 1 : 0;

  for (let i = startIndex; i < desiredCount && straightCells.length > 0; i++) {
    let cell = straightCells[Math.floor((i + 1) * straightCells.length / (desiredCount + 1))];
    if (!cell) cell = straightCells[Math.floor(Math.random() * straightCells.length)];

    let guard = 0;
    while (used.has(`${cell.row}-${cell.col}`) && guard < 30) {
      cell = straightCells[Math.floor(Math.random() * straightCells.length)];
      guard++;
    }

    used.add(`${cell.row}-${cell.col}`);
    const variant = { ...variants[i % variants.length], axis: cell.axis };
    createLaserTrap(cell, variant, cellSize, i * 0.85);
  }
}

function updateTrapPosition(trap, timeSeconds) {
  let offset = 0;

  if (trap.mode === 'moving') {
    offset = Math.sin((timeSeconds + trap.phaseOffset) * trap.moveSpeed) * trap.moveAmplitude;
  }

  if (trap.axis === 'horizontal') {
    trap.centerX = trap.originX + offset;
    trap.centerZ = trap.originZ;
  } else {
    trap.centerX = trap.originX;
    trap.centerZ = trap.originZ + offset;
  }

  for (const beam of trap.beams) {
    if (trap.mode === 'movingVertical') {
      const verticalOffset = Math.sin((timeSeconds + trap.phaseOffset) * trap.moveSpeed) * trap.verticalAmplitude;
      const baseY = beam.core.userData.baseY;

      beam.aura.position.y = baseY + verticalOffset;
      beam.core.position.y = baseY + verticalOffset;
      if (beam.hot) beam.hot.position.y = baseY + verticalOffset;

      beam.aura.position.x = trap.centerX;
      beam.aura.position.z = trap.centerZ;
      beam.core.position.x = trap.centerX;
      beam.core.position.z = trap.centerZ;
      if (beam.hot) {
        beam.hot.position.x = trap.centerX;
        beam.hot.position.z = trap.centerZ;
      }
      if (beam.hot) {
        beam.hot.position.x = trap.centerX;
        beam.hot.position.z = trap.centerZ;
      }
    } else {
      beam.aura.position.x = trap.centerX;
      beam.aura.position.z = trap.centerZ;
      beam.core.position.x = trap.centerX;
      beam.core.position.z = trap.centerZ;
    }
  }

  for (const post of trap.posts) {
    if (trap.axis === 'horizontal') {
      const sign = post.position.x < trap.originX ? -1 : 1;
      post.position.x = trap.centerX + sign * (trap.cellSize / 2 - 0.08);
      post.position.z = trap.centerZ;
    } else {
      const sign = post.position.z < trap.originZ ? -1 : 1;
      post.position.z = trap.centerZ + sign * (trap.cellSize / 2 - 0.08);
      post.position.x = trap.centerX;
    }
  }

  trap.lights[0].position.copy(trap.posts[0].position);
  trap.lights[1].position.copy(trap.posts[1].position);
  trap.lights[0].position.y = trap.beams[0].core.position.y;
  trap.lights[1].position.y = trap.beams[0].core.position.y;
}

function isInsideLaser(trap) {
  const dx = Math.abs(camera.position.x - trap.centerX);
  const dz = Math.abs(camera.position.z - trap.centerZ);

  const hitThickness = trap.mode === 'movingVertical' ? 0.38 : 0.24;

  if (trap.axis === 'horizontal') {
    if (!(dx <= trap.span / 2 && dz <= hitThickness)) return false;
  } else {
    if (!(dz <= trap.span / 2 && dx <= hitThickness)) return false;
  }

  if (trap.mode === 'movingVertical') {
    const currentY = trap.beams[0].core.position.y;

    if (currentY < 0.35) return false;

    if (currentY > 2.05) return false;

    return true;
  }

  return true;
}


function isCellTooCloseToLaser(cell, cellSize, extraClearance = 0.85) {
  if (!cell || !laserTraps || laserTraps.length === 0) return false;

  for (const trap of laserTraps) {
    const dx = Math.abs(cell.x - trap.originX);
    const dz = Math.abs(cell.z - trap.originZ);

    if (dx < cellSize * 0.55 && dz < cellSize * 0.55) {
      return true;
    }

    if (Math.hypot(cell.x - trap.originX, cell.z - trap.originZ) < cellSize * 0.75 + extraClearance) {
      return true;
    }
  }

  return false;
}

function createTeleportSystem(cellData, cellSize, startCenter, endCenter) {
  const safeCells = cellData.filter(cell => {
    const fromStart = Math.hypot(cell.x - startCenter.x, cell.z - startCenter.z);
    const fromExit = Math.hypot(cell.x - endCenter.x, cell.z - endCenter.z);
    return fromStart > cellSize * 2.2 && fromExit > cellSize * 2.2 && !isCellTooCloseToLaser(cell, cellSize, 0.25);
  });

  if (safeCells.length < 2) return;

  const entryCell = safeCells[Math.floor(safeCells.length * 0.35)];

  const targetCandidates = safeCells.filter(cell => {
    const farFromEntry = Math.hypot(cell.x - entryCell.x, cell.z - entryCell.z) > cellSize * 2.0;
    return farFromEntry && !isCellTooCloseToLaser(cell, cellSize);
  });

  const fallbackCandidates = safeCells.filter(cell => {
    const farFromEntry = Math.hypot(cell.x - entryCell.x, cell.z - entryCell.z) > cellSize * 2.0;
    return farFromEntry;
  });

  const targetPool = targetCandidates.length > 0 ? targetCandidates : fallbackCandidates;
  const targetCell = targetPool[Math.floor(targetPool.length * 0.78)] || targetPool[targetPool.length - 1] || safeCells[safeCells.length - 1];

  teleportTarget = new THREE.Vector3(targetCell.x, 1.8, targetCell.z);

  const portalGroup = new THREE.Group();
  portalGroup.position.set(entryCell.x, 0.08, entryCell.z);
  scene.add(portalGroup);

  const ringGeo = new THREE.TorusGeometry(1.12, 0.075, 18, 72);
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x62f6ff,
    emissive: 0x18d9ff,
    emissiveIntensity: 1.45,
    metalness: 0.48,
    roughness: 0.16
  });

  teleportPortal = new THREE.Mesh(ringGeo, ringMat);
  teleportPortal.rotation.x = Math.PI / 2;
  teleportPortal.userData.portalGroup = portalGroup;
  portalGroup.add(teleportPortal);

  const outerRingGeo = new THREE.TorusGeometry(1.38, 0.025, 12, 84);
  const outerRingMat = new THREE.MeshBasicMaterial({
    color: 0x9af4ff,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
  outerRing.rotation.x = Math.PI / 2;
  outerRing.userData.teleportPart = 'outerRing';
  portalGroup.add(outerRing);

  const innerRingGeo = new THREE.TorusGeometry(0.78, 0.02, 12, 64);
  const innerRingMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
  innerRing.rotation.x = Math.PI / 2;
  innerRing.userData.teleportPart = 'innerRing';
  portalGroup.add(innerRing);

  const coreGeo = new THREE.CircleGeometry(1.02, 72);
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0x59f3ff,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  teleportCore = new THREE.Mesh(coreGeo, coreMat);
  teleportCore.rotation.x = -Math.PI / 2;
  teleportCore.position.y = 0.012;
  portalGroup.add(teleportCore);

  const vortexGeo = new THREE.CircleGeometry(0.72, 72);
  const vortexMat = new THREE.MeshBasicMaterial({
    color: 0xff4fd8,
    transparent: true,
    opacity: 0.08,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const vortex = new THREE.Mesh(vortexGeo, vortexMat);
  vortex.rotation.x = -Math.PI / 2;
  vortex.position.y = 0.018;
  vortex.userData.teleportPart = 'vortex';
  portalGroup.add(vortex);

  const baseGeo = new THREE.CylinderGeometry(1.42, 1.52, 0.08, 64);
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x20252c,
    emissive: 0x082a33,
    emissiveIntensity: 0.28,
    metalness: 0.62,
    roughness: 0.26
  });
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.position.y = -0.035;
  portalGroup.add(base);

  const light = new THREE.PointLight(0x59f3ff, 3.0, 10);
  light.position.set(entryCell.x, 1.3, entryCell.z);
  light.userData.teleportPart = 'mainLight';
  scene.add(light);
  teleportParticles.push(light);

  const particleGeo = new THREE.SphereGeometry(0.045, 10, 10);
  const particleMat = new THREE.MeshBasicMaterial({
    color: 0x9af4ff,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  for (let i = 0; i < 28; i++) {
    const p = new THREE.Mesh(particleGeo, particleMat.clone());
    const angle = (i / 28) * Math.PI * 2;
    const radius = 0.42 + Math.random() * 0.82;
    p.position.set(
      entryCell.x + Math.cos(angle) * radius,
      0.25 + Math.random() * 1.65,
      entryCell.z + Math.sin(angle) * radius
    );
    p.userData.angle = angle;
    p.userData.radius = radius;
    p.userData.speed = 0.75 + Math.random() * 1.1;
    p.userData.baseY = p.position.y;
    p.userData.teleportParticle = true;
    scene.add(p);
    teleportParticles.push(p);
  }

  const sparkGeo = new THREE.BoxGeometry(0.035, 0.035, 0.22);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  for (let i = 0; i < 12; i++) {
    const spark = new THREE.Mesh(sparkGeo, sparkMat.clone());
    const angle = (i / 12) * Math.PI * 2;
    spark.position.set(
      entryCell.x + Math.cos(angle) * 1.22,
      0.11,
      entryCell.z + Math.sin(angle) * 1.22
    );
    spark.rotation.y = -angle;
    spark.userData.angle = angle;
    spark.userData.radius = 1.22;
    spark.userData.speed = 0.9;
    spark.userData.baseY = 0.11;
    spark.userData.teleportSpark = true;
    scene.add(spark);
    teleportParticles.push(spark);
  }
}

function updateTeleport(delta, elapsed) {
  if (!teleportPortal || !teleportTarget || gameWon || gameLost) return;

  if (teleportCooldown > 0) teleportCooldown -= delta;
  if (teleportFlash > 0) teleportFlash -= delta;

  const portalGroup = teleportPortal.userData.portalGroup;
  const pulse = 0.5 + Math.sin(elapsed * 4.2) * 0.5;
  const slowPulse = 0.5 + Math.sin(elapsed * 2.1) * 0.5;

  teleportPortal.rotation.z += delta * 1.45;
  teleportPortal.material.emissiveIntensity = 1.15 + pulse * 0.65;
  teleportPortal.scale.setScalar(1 + Math.sin(elapsed * 3.1) * 0.025);

  if (portalGroup) {
    for (const child of portalGroup.children) {
      if (child.userData.teleportPart === 'outerRing') {
        child.rotation.z -= delta * 0.9;
        child.material.opacity = 0.30 + slowPulse * 0.22;
        child.scale.setScalar(1 + Math.sin(elapsed * 2.6) * 0.035);
      }

      if (child.userData.teleportPart === 'innerRing') {
        child.rotation.z += delta * 2.2;
        child.material.opacity = 0.18 + pulse * 0.22;
      }

      if (child.userData.teleportPart === 'vortex') {
        child.rotation.z -= delta * 1.8;
        child.material.opacity = 0.06 + pulse * 0.08;
        child.scale.setScalar(1 + Math.sin(elapsed * 4.6) * 0.08);
      }
    }
  }

  if (teleportCore) {
    teleportCore.material.opacity = 0.16 + pulse * 0.12;
    teleportCore.scale.setScalar(1 + Math.sin(elapsed * 3.4) * 0.07);
    teleportCore.rotation.z += delta * 0.8;
  }

  for (const p of teleportParticles) {
    if (p.isLight) {
      p.intensity = 2.2 + pulse * 1.2;
      continue;
    }

    p.userData.angle += delta * p.userData.speed;

    const wobble = Math.sin(elapsed * 2 + p.userData.angle) * 0.08;

    if (p.userData.teleportSpark) {
      p.position.x = teleportPortal.userData.portalGroup.position.x + Math.cos(p.userData.angle) * (p.userData.radius + wobble);
      p.position.z = teleportPortal.userData.portalGroup.position.z + Math.sin(p.userData.angle) * (p.userData.radius + wobble);
      p.position.y = p.userData.baseY + Math.sin(elapsed * 5 + p.userData.angle) * 0.035;
      p.rotation.y = -p.userData.angle;
      p.material.opacity = 0.24 + pulse * 0.32;
      continue;
    }

    p.position.x = teleportPortal.userData.portalGroup.position.x + Math.cos(p.userData.angle) * p.userData.radius;
    p.position.z = teleportPortal.userData.portalGroup.position.z + Math.sin(p.userData.angle) * p.userData.radius;
    p.position.y = p.userData.baseY + Math.sin(elapsed * 2 + p.userData.angle) * 0.25;
    p.material.opacity = 0.45 + pulse * 0.35;
  }

  const portalPosition = teleportPortal.userData.portalGroup
    ? teleportPortal.userData.portalGroup.position
    : teleportPortal.position;

  const dx = camera.position.x - portalPosition.x;
  const dz = camera.position.z - portalPosition.z;
  const distance = Math.hypot(dx, dz);

  if (distance < 0.95 && teleportCooldown <= 0) {
    camera.position.set(teleportTarget.x, 1.8, teleportTarget.z);
    teleportCooldown = 2.0;
    teleportFlash = 0.32;
    playGameSound('teleport', 0.50);
  }
}



function droneCollidesWithWall(position, radius = 0.42) {
  for (const box of wallBoxes) {
    const closestX = Math.max(box.min.x, Math.min(position.x, box.max.x));
    const closestZ = Math.max(box.min.z, Math.min(position.z, box.max.z));
    const dx = position.x - closestX;
    const dz = position.z - closestZ;

    if ((dx * dx + dz * dz) < radius * radius) return true;
  }
  return false;
}

function moveDroneWithCollision(offset) {
  if (!drone) return;

  offset.x = Math.max(-0.18, Math.min(0.18, offset.x));
  offset.z = Math.max(-0.18, Math.min(0.18, offset.z));

  const testX = drone.position.clone();
  testX.x += offset.x;
  if (!droneCollidesWithWall(testX)) {
    drone.position.x = testX.x;
  }

  const testZ = drone.position.clone();
  testZ.z += offset.z;
  if (!droneCollidesWithWall(testZ)) {
    drone.position.z = testZ.z;
  }
}

function hasDroneLineOfSight(targetPosition) {
  if (!drone) return false;

  const start = new THREE.Vector3(drone.position.x, 1.8, drone.position.z);
  const end = new THREE.Vector3(targetPosition.x, 1.8, targetPosition.z);
  const totalDistance = start.distanceTo(end);

  if (totalDistance < 0.01) return true;

  const steps = Math.ceil(totalDistance / 0.45);

  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const probe = start.clone().lerp(end, t);

    if (droneCollidesWithWall(probe, 0.22)) {
      return false;
    }
  }

  return true;
}


function createDroneModel() {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x20252c,
    emissive: 0x16061c,
    emissiveIntensity: 0.55,
    metalness: 0.72,
    roughness: 0.20
  });

  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x3c4148,
    emissive: 0x050607,
    emissiveIntensity: 0.22,
    metalness: 0.76,
    roughness: 0.18
  });

  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x101216,
    emissive: 0x020202,
    emissiveIntensity: 0.18,
    metalness: 0.62,
    roughness: 0.28
  });

  const cyanGlowMat = new THREE.MeshBasicMaterial({
    color: 0x59f3ff,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  const pinkGlowMat = new THREE.MeshBasicMaterial({
    color: 0xff4fd8,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  const bodyGeo = new THREE.SphereGeometry(0.36, 24, 18);
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.scale.set(1.18, 0.62, 1.02);
  body.userData.dronePart = 'body';
  group.add(body);

  const topArmor = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.12, 0.48), armorMat);
  topArmor.position.set(0, 0.22, 0.02);
  topArmor.userData.dronePart = 'armor';
  group.add(topArmor);

  const bottomCore = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.26, 0.16, 18), darkMat);
  bottomCore.position.set(0, -0.26, 0);
  bottomCore.userData.dronePart = 'bottomCore';
  group.add(bottomCore);

  const frontEyeGeo = new THREE.SphereGeometry(0.145, 16, 16);
  const frontEye = new THREE.Mesh(frontEyeGeo, pinkGlowMat.clone());
  frontEye.position.set(0, 0.03, -0.39);
  frontEye.scale.set(1.0, 0.75, 0.55);
  frontEye.userData.dronePart = 'eye';
  group.add(frontEye);

  const eyeGlass = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 16), cyanGlowMat.clone());
  eyeGlass.position.set(0, 0.03, -0.405);
  eyeGlass.scale.set(1.15, 0.78, 0.35);
  eyeGlass.material.opacity = 0.23;
  eyeGlass.userData.dronePart = 'eyeGlass';
  group.add(eyeGlass);

  const ringGeo = new THREE.TorusGeometry(0.50, 0.025, 10, 48);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x59f3ff,
    transparent: true,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const energyRing = new THREE.Mesh(ringGeo, ringMat);
  energyRing.rotation.x = Math.PI / 2;
  energyRing.userData.dronePart = 'energyRing';
  group.add(energyRing);

  const stabilizerRing = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.014, 8, 40), pinkGlowMat.clone());
  stabilizerRing.rotation.x = Math.PI / 2;
  stabilizerRing.position.y = -0.04;
  stabilizerRing.material.opacity = 0.42;
  stabilizerRing.userData.dronePart = 'stabilizerRing';
  group.add(stabilizerRing);

  const armMat = new THREE.MeshStandardMaterial({
    color: 0x252a31,
    emissive: 0x06070a,
    emissiveIntensity: 0.24,
    metalness: 0.70,
    roughness: 0.22
  });

  const rotorRingMat = new THREE.MeshBasicMaterial({
    color: 0x59f3ff,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  const propMat = new THREE.MeshBasicMaterial({
    color: 0xdffcff,
    transparent: true,
    opacity: 0.32,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  const armGeo = new THREE.BoxGeometry(0.62, 0.045, 0.075);
  const rotorGuardGeo = new THREE.TorusGeometry(0.205, 0.015, 8, 32);
  const propGeo = new THREE.BoxGeometry(0.36, 0.012, 0.055);

  const rotorPositions = [
    [-0.58, 0.04, -0.36],
    [0.58, 0.04, -0.36],
    [-0.58, 0.04, 0.36],
    [0.58, 0.04, 0.36]
  ];

  for (const [x, y, z] of rotorPositions) {
    const arm = new THREE.Mesh(armGeo, armMat);
    arm.position.set(x * 0.48, y, z * 0.48);
    arm.rotation.y = Math.atan2(x, z);
    arm.userData.dronePart = 'arm';
    group.add(arm);

    const rotorGroup = new THREE.Group();
    rotorGroup.position.set(x, y, z);
    rotorGroup.userData.dronePart = 'rotorGroup';

    const guard = new THREE.Mesh(rotorGuardGeo, rotorRingMat.clone());
    guard.rotation.x = Math.PI / 2;
    guard.userData.dronePart = 'rotorGuard';
    rotorGroup.add(guard);

    const propA = new THREE.Mesh(propGeo, propMat.clone());
    propA.userData.dronePart = 'propeller';
    rotorGroup.add(propA);

    const propB = new THREE.Mesh(propGeo, propMat.clone());
    propB.rotation.y = Math.PI / 2;
    propB.userData.dronePart = 'propeller';
    rotorGroup.add(propB);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.035, 12), darkMat);
    hub.rotation.x = Math.PI / 2;
    hub.userData.dronePart = 'rotorHub';
    rotorGroup.add(hub);

    group.add(rotorGroup);
  }

  const sideLightA = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), cyanGlowMat.clone());
  const sideLightB = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), cyanGlowMat.clone());
  sideLightA.position.set(-0.33, 0.06, -0.23);
  sideLightB.position.set(0.33, 0.06, -0.23);
  sideLightA.userData.dronePart = 'sideLight';
  sideLightB.userData.dronePart = 'sideLight';
  group.add(sideLightA, sideLightB);

  const antennaMat = new THREE.MeshBasicMaterial({
    color: 0xff4fd8,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 8), antennaMat);
  antenna.position.set(0, 0.48, 0.08);
  antenna.userData.dronePart = 'antenna';
  group.add(antenna);

  const antennaTip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), pinkGlowMat.clone());
  antennaTip.position.set(0, 0.70, 0.08);
  antennaTip.userData.dronePart = 'antennaTip';
  group.add(antennaTip);

  const beamGeo = new THREE.ConeGeometry(0.52, 2.35, 32, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xff4fd8,
    transparent: true,
    opacity: 0.13,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  droneBeam = new THREE.Mesh(beamGeo, beamMat);
  droneBeam.rotation.x = Math.PI;
  droneBeam.position.set(0, -1.32, 0);
  droneBeam.userData.dronePart = 'scanBeam';
  group.add(droneBeam);

  droneLight = new THREE.PointLight(0xff4fd8, 2.8, 10);
  droneLight.position.set(0, 0.3, -0.12);
  group.add(droneLight);

  const cyanLight = new THREE.PointLight(0x59f3ff, 1.2, 4);
  cyanLight.position.set(0, 0.1, -0.35);
  group.add(cyanLight);

  return group;
}


function hasClearDronePathBetweenCells(a, b) {
  if (!a || !b) return false;

  const start = new THREE.Vector3(a.x, 1.8, a.z);
  const end = new THREE.Vector3(b.x, 1.8, b.z);
  const totalDistance = start.distanceTo(end);

  if (totalDistance < 0.01) return true;

  const steps = Math.ceil(totalDistance / 0.55);

  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const probe = start.clone().lerp(end, t);

    if (droneCollidesWithWall(probe, 0.34)) {
      return false;
    }
  }

  return true;
}

function createDroneSystem(cellData, cellSize, startCenter, endCenter) {
  if (!droneEnabled) return;

  const safeCells = cellData.filter(cell => {
    const fromStart = Math.hypot(cell.x - startCenter.x, cell.z - startCenter.z);
    const fromExit = Math.hypot(cell.x - endCenter.x, cell.z - endCenter.z);
    return fromStart > cellSize * 2.3 && fromExit > cellSize * 1.6;
  });

  if (safeCells.length < 4) return;

  const sortedByProgress = [...safeCells].sort((a, b) => {
    const pa = a.row + a.col;
    const pb = b.row + b.col;
    return pa - pb;
  });

  const candidates = [
    sortedByProgress[Math.floor(sortedByProgress.length * 0.12)],
    sortedByProgress[Math.floor(sortedByProgress.length * 0.28)],
    sortedByProgress[Math.floor(sortedByProgress.length * 0.44)],
    sortedByProgress[Math.floor(sortedByProgress.length * 0.60)],
    sortedByProgress[Math.floor(sortedByProgress.length * 0.76)],
    sortedByProgress[Math.floor(sortedByProgress.length * 0.90)]
  ].filter(Boolean);

  dronePath = [];
  for (const candidate of candidates) {
    const duplicate = dronePath.some(p => p.row === candidate.row && p.col === candidate.col);
    if (duplicate) continue;

    if (dronePath.length === 0 || hasClearDronePathBetweenCells(dronePath[dronePath.length - 1], candidate)) {
      dronePath.push(candidate);
    }
  }

  if (dronePath.length < 3) {
    for (const candidate of safeCells) {
      if (dronePath.length >= 5) break;

      const duplicate = dronePath.some(p => p.row === candidate.row && p.col === candidate.col);
      if (duplicate) continue;

      if (dronePath.length === 0 || hasClearDronePathBetweenCells(dronePath[dronePath.length - 1], candidate)) {
        dronePath.push(candidate);
      }
    }
  }

  if (dronePath.length < 2) return;

  drone = createDroneModel();
  drone.position.set(dronePath[0].x, 2.25, dronePath[0].z);
  drone.userData.velocity = new THREE.Vector3();
  drone.userData.lastSeenTime = -999;
  drone.userData.stuckTime = 0;
  droneTargetIndex = dronePath.length > 1 ? 1 : 0;
  droneMode = 'patrol';
  scene.add(drone);
}

function updateDrone(delta, elapsed) {
  if (!droneEnabled || !drone || gameWon || gameLost) return;

  const playerPos = new THREE.Vector3(camera.position.x, 1.8, camera.position.z);
  const dronePos2D = new THREE.Vector3(drone.position.x, 1.8, drone.position.z);
  const distToPlayer = dronePos2D.distanceTo(playerPos);

  const detectRange = difficulty === 'Extreme' ? 13 : difficulty === 'Hard' ? 11 : 9;
  const catchRange = 0.95;
  const patrolSpeed = difficulty === 'Extreme' ? 3.25 : difficulty === 'Hard' ? 2.9 : 2.55;
  const chaseSpeed = difficulty === 'Extreme' ? 4.15 : difficulty === 'Hard' ? 3.65 : 3.15;

  const canSeePlayer = distToPlayer < detectRange && hasDroneLineOfSight(playerPos);

  if (canSeePlayer) {
    droneMode = 'chase';
    drone.userData.lastSeenTime = elapsed;
  } else if (elapsed - drone.userData.lastSeenTime > 1.2) {
    if (droneMode === 'chase') {
      let bestIndex = droneTargetIndex;
      let bestDist = Infinity;

      for (let i = 0; i < dronePath.length; i++) {
        const node = dronePath[i];
        const d = Math.hypot(drone.position.x - node.x, drone.position.z - node.z);
        if (d < bestDist) {
          bestDist = d;
          bestIndex = i;
        }
      }

      droneTargetIndex = (bestIndex + 1) % dronePath.length;
    }

    droneMode = 'patrol';
  }

  let target;
  if (droneMode === 'chase') {
    target = playerPos;
  } else {
    const node = dronePath[droneTargetIndex % dronePath.length];
    target = new THREE.Vector3(node.x, 2.25, node.z);

    const nodeDist = Math.hypot(drone.position.x - node.x, drone.position.z - node.z);
    if (nodeDist < 0.85) {
      droneTargetIndex = (droneTargetIndex + 1) % dronePath.length;
    }
  }

  const desired = new THREE.Vector3(
    target.x - drone.position.x,
    0,
    target.z - drone.position.z
  );

  if (desired.length() > 0.01) {
    desired.normalize();
    const speed = droneMode === 'chase' ? chaseSpeed : patrolSpeed;
    const step = desired.clone().multiplyScalar(speed * delta);

    const beforeX = drone.position.x;
    const beforeZ = drone.position.z;

    moveDroneWithCollision(step);

    const movedEnough = Math.hypot(drone.position.x - beforeX, drone.position.z - beforeZ) > 0.002;

    if (!movedEnough) {
      drone.userData.stuckTime = (drone.userData.stuckTime || 0) + delta;
    } else {
      drone.userData.stuckTime = 0;
    }

    if (!movedEnough && droneMode === 'chase') {
      droneMode = 'patrol';
      drone.userData.lastSeenTime = 0;
      droneTargetIndex = (droneTargetIndex + 1) % dronePath.length;
    }

    if (droneMode === 'patrol' && drone.userData.stuckTime > 0.55) {
      droneTargetIndex = (droneTargetIndex + 1) % dronePath.length;
      drone.userData.stuckTime = 0;
    }

    drone.rotation.y = Math.atan2(desired.x, desired.z);
  }

  drone.position.y = 2.25 + Math.sin(elapsed * 3.2) * 0.14;

  droneScanPulse = 0.5 + Math.sin(elapsed * 5) * 0.5;

  drone.traverse((child) => {
    if (!child.userData) return;

    if (child.userData.dronePart === 'energyRing') {
      child.rotation.z += delta * 4.4;
      child.material.opacity = droneMode === 'chase'
        ? 0.72 + droneScanPulse * 0.12
        : 0.48 + droneScanPulse * 0.10;
    }

    if (child.userData.dronePart === 'stabilizerRing') {
      child.rotation.z -= delta * 2.8;
      child.material.opacity = droneMode === 'chase'
        ? 0.50 + droneScanPulse * 0.18
        : 0.32 + droneScanPulse * 0.10;
    }

    if (child.userData.dronePart === 'rotorGroup') {
      child.rotation.y += delta * (droneMode === 'chase' ? 18 : 12);
    }

    if (child.userData.dronePart === 'eye' || child.userData.dronePart === 'eyeGlass') {
      child.material.opacity = droneMode === 'chase'
        ? 0.88 + droneScanPulse * 0.10
        : 0.42 + droneScanPulse * 0.18;
    }

    if (child.userData.dronePart === 'sideLight' || child.userData.dronePart === 'antennaTip') {
      child.material.opacity = droneMode === 'chase'
        ? 0.75 + droneScanPulse * 0.20
        : 0.42 + droneScanPulse * 0.18;
    }
  });

  drone.rotation.z = Math.sin(elapsed * 2.4) * 0.045;

  if (droneBeam) {
    droneBeam.material.opacity = droneMode === 'chase'
      ? 0.22 + droneScanPulse * 0.10
      : 0.07 + droneScanPulse * 0.035;
    droneBeam.scale.setScalar(droneMode === 'chase' ? 1.08 : 0.92);
  }

  if (droneLight) {
    droneLight.intensity = droneMode === 'chase'
      ? 3.4 + droneScanPulse * 1.0
      : 1.4 + droneScanPulse * 0.42;
  }

  if (distToPlayer < catchRange && hasDroneLineOfSight(playerPos)) {
    triggerLose('drone');
  }
}

function updateRadarUI() {
  radarHud.textContent = `Radar: ${radarEnabled ? 'ON' : 'OFF'}`;
  radarWrap.classList.toggle('hidden', !radarEnabled);
  updateGameSettingsUI();
}

function toggleRadar() {
  radarEnabled = !radarEnabled;
  updateRadarUI();
updateGameSettingsUI();
}


function setGameToggleButton(btn, active) {
  if (!btn) return;
  btn.classList.toggle('active', active);
  btn.textContent = active ? 'ON' : 'OFF';
}

function updateGameSettingsUI() {
  setGameToggleButton(gameRadarToggleBtn, radarEnabled);
  setGameToggleButton(gameDroneToggleBtn, droneEnabled);
  if (droneHud) droneHud.textContent = `Drone: ${droneEnabled ? 'ON' : 'OFF'}`;
}

function openGameSettings() {
  gameSettingsModal.classList.remove('hidden');
  gameSettingsModal.setAttribute('aria-hidden', 'false');
  updateGameSettingsUI();
}

function closeGameSettings() {
  gameSettingsModal.classList.add('hidden');
  gameSettingsModal.setAttribute('aria-hidden', 'true');
}

function updateBootOverlayMode() {
  if (!enterBtn) return;
  enterBtn.textContent = gameStarted ? 'Resume Game' : 'Enter Simulation';
}

function resumeGame() {
  initGameSounds();
  closeGameSettings();

  try {
    document.body.requestPointerLock();
  } catch (error) {
    console.warn('Pointer lock request failed.', error);
  }
}

function setDroneEnabled(enabled) {
  droneEnabled = enabled;

  if (!droneEnabled && drone) {
    scene.remove(drone);
    drone = null;
    droneMode = 'patrol';
  }

  if (droneEnabled && !drone) {
    createDroneSystem(builtMaze.cellData, builtMaze.cellSize, builtMaze.startCenter, builtMaze.exitCenter);
  }

  updateGameSettingsUI();
}


function drawRadar() {
  if (!radarEnabled) return;

  const w = radarCanvas.width;
  const h = radarCanvas.height;
  const cx = w / 2;
  const cy = h / 2;
  const radius = 78;

  radarCtx.clearRect(0, 0, w, h);

  radarCtx.save();
  radarCtx.translate(cx, cy);

  radarCtx.beginPath();
  radarCtx.arc(0, 0, radius, 0, Math.PI * 2);
  radarCtx.clip();

  radarCtx.fillStyle = 'rgba(4,10,20,0.97)';
  radarCtx.fillRect(-cx, -cy, w, h);

  radarCtx.strokeStyle = 'rgba(89,243,255,0.13)';
  radarCtx.lineWidth = 1;
  for (let r of [radius * 0.38, radius * 0.7, radius]) {
    radarCtx.beginPath();
    radarCtx.arc(0, 0, r, 0, Math.PI * 2);
    radarCtx.stroke();
  }

  radarCtx.beginPath();
  radarCtx.moveTo(-radius, 0);
  radarCtx.lineTo(radius, 0);
  radarCtx.moveTo(0, -radius);
  radarCtx.lineTo(0, radius);
  radarCtx.strokeStyle = 'rgba(89,243,255,0.09)';
  radarCtx.stroke();

  const cos = Math.cos(-yaw);
  const sin = Math.sin(-yaw);

  radarCtx.fillStyle = 'rgba(89,243,255,0.28)';
  for (const box of wallBoxes) {
    const wx = (box.min.x + box.max.x) / 2 - camera.position.x;
    const wz = (box.min.z + box.max.z) / 2 - camera.position.z;
    const dist = Math.hypot(wx, wz);
    if (dist > radarRange) continue;

    const rx = wx * cos - wz * sin;
    const rz = wx * sin + wz * cos;
    const px = (rx / radarRange) * radius;
    const py = (rz / radarRange) * radius;

    const qx = Math.round(px / 10) * 10;
    const qy = Math.round(py / 10) * 10;

    const hash = Math.abs(Math.round((box.min.x * 7 + box.min.z * 11))) % 2;
    if (hash !== 0) continue;

    radarCtx.beginPath();
    radarCtx.arc(qx, qy, dist < radarRange * 0.45 ? 3 : 2.4, 0, Math.PI * 2);
    radarCtx.fill();
  }

  for (const trap of laserTraps) {
    const lx = trap.centerX - camera.position.x;
    const lz = trap.centerZ - camera.position.z;
    const dist = Math.hypot(lx, lz);
    if (dist > radarRange * 0.95) continue;

    const rx = lx * cos - lz * sin;
    const rz = lx * sin + lz * cos;
    const px = (rx / radarRange) * radius;
    const py = (rz / radarRange) * radius;

    radarCtx.fillStyle = trap.active ? 'rgba(255,79,216,0.88)' : 'rgba(255,79,216,0.22)';
    radarCtx.beginPath();
    radarCtx.arc(px, py, trap.pattern === 'wall' ? 4 : 3, 0, Math.PI * 2);
    radarCtx.fill();
  }



  if (droneEnabled && drone) {
    const dxDrone = drone.position.x - camera.position.x;
    const dzDrone = drone.position.z - camera.position.z;
    const dd = Math.hypot(dxDrone, dzDrone);

    if (dd <= radarRange) {
      const rx = dxDrone * cos - dzDrone * sin;
      const rz = dxDrone * sin + dzDrone * cos;
      const px = (rx / radarRange) * radius;
      const py = (rz / radarRange) * radius;

      radarCtx.fillStyle = droneMode === 'chase' ? 'rgba(255,79,216,0.95)' : 'rgba(255,180,240,0.75)';
      radarCtx.beginPath();
      radarCtx.arc(px, py, 4.5, 0, Math.PI * 2);
      radarCtx.fill();
    }
  }

  if (teleportPortal) {
    const portalPos = teleportPortal.userData.portalGroup ? teleportPortal.userData.portalGroup.position : teleportPortal.position;
    const tx = portalPos.x - camera.position.x;
    const tz = portalPos.z - camera.position.z;
    const td = Math.hypot(tx, tz);

    if (td <= radarRange * 0.8) {
      const rx = tx * cos - tz * sin;
      const rz = tx * sin + tz * cos;
      const px = (rx / radarRange) * radius;
      const py = (rz / radarRange) * radius;

      radarCtx.strokeStyle = 'rgba(89,243,255,0.95)';
      radarCtx.lineWidth = 2;
      radarCtx.beginPath();
      radarCtx.arc(px, py, 5, 0, Math.PI * 2);
      radarCtx.stroke();
    }
  }

  const ex = exitMarker.position.x - camera.position.x;
  const ez = exitMarker.position.z - camera.position.z;
  const ed = Math.hypot(ex, ez);
  if (ed <= radarRange * 0.28) {
    const rx = ex * cos - ez * sin;
    const rz = ex * sin + ez * cos;
    const px = (rx / radarRange) * radius;
    const py = (rz / radarRange) * radius;
    radarCtx.fillStyle = 'rgba(89,243,255,0.95)';
    radarCtx.beginPath();
    radarCtx.arc(px, py, 4, 0, Math.PI * 2);
    radarCtx.fill();
  }

  radarCtx.fillStyle = '#ffffff';
  radarCtx.beginPath();
  radarCtx.moveTo(0, -7);
  radarCtx.lineTo(-5, 6);
  radarCtx.lineTo(5, 6);
  radarCtx.closePath();
  radarCtx.fill();

  radarCtx.restore();

  radarCtx.beginPath();
  radarCtx.arc(cx, cy, radius, 0, Math.PI * 2);
  radarCtx.strokeStyle = 'rgba(89,243,255,0.32)';
  radarCtx.lineWidth = 1.2;
  radarCtx.stroke();
}

const config = getMazeConfig(difficulty);
const mazeData = generateMaze(config.cols, config.rows);
const builtMaze = buildMaze(mazeData, config.cellSize);
const neonPillars = builtMaze.pillars;
createLaserSet(builtMaze.cellData, difficulty, builtMaze.cellSize);
createTeleportSystem(builtMaze.cellData, builtMaze.cellSize, builtMaze.startCenter, builtMaze.exitCenter);
createDroneSystem(builtMaze.cellData, builtMaze.cellSize, builtMaze.startCenter, builtMaze.exitCenter);
updateRadarUI();

let yaw = initialYaw;
let pitch = 0;
let pointerLocked = false;
const move = { forward: false, backward: false, left: false, right: false };
const playerRadius = 0.32;

function collidesWithWall(position) {
  for (const box of wallBoxes) {
    const closestX = Math.max(box.min.x, Math.min(position.x, box.max.x));
    const closestZ = Math.max(box.min.z, Math.min(position.z, box.max.z));
    const dx = position.x - closestX;
    const dz = position.z - closestZ;

    if ((dx * dx + dz * dz) < playerRadius * playerRadius) return true;
  }
  return false;
}

function triggerWin() {
  if (gameWon || gameLost) return;
  gameWon = true;
  endScreenPulse = 1.0;
  move.forward = move.backward = move.left = move.right = false;

  try {
    const exitPos = exitTriggerPosition
      || (exitMarker && exitMarker.userData.exitGroup
        ? new THREE.Vector3(exitMarker.userData.exitGroup.position.x, 1.4, exitMarker.userData.exitGroup.position.z)
        : camera.position.clone());

    winEffectGroup = new THREE.Group();
    winEffectGroup.position.set(exitPos.x, 1.4, exitPos.z);
    scene.add(winEffectGroup);

    const burstMat = new THREE.MeshBasicMaterial({
      color: 0x9af4ff,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    for (let i = 0; i < 18; i++) {
      const ray = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 1.25), burstMat.clone());
      const angle = (i / 18) * Math.PI * 2;
      ray.position.set(Math.cos(angle) * 0.8, Math.sin(i) * 0.14, Math.sin(angle) * 0.8);
      ray.rotation.y = -angle;
      ray.userData.life = 1.0;
      ray.userData.angle = angle;
      winEffectGroup.add(ray);
    }

    const winLight = new THREE.PointLight(0x9af4ff, 6.5, 14);
    winLight.userData.life = 1.0;
    winEffectGroup.add(winLight);
  } catch (error) {
    console.warn('Win effect skipped:', error);
  }

  playGameSound('win', 0.56);

  if (document.pointerLockElement === document.body) document.exitPointerLock();
  winOverlay.classList.remove('hidden');
  winOverlay.classList.add('screen-polish-win');
}

function triggerLose(reason = 'laser') {
  if (gameWon || gameLost) return;
  gameLost = true;
  endScreenPulse = 1.0;
  move.forward = move.backward = move.left = move.right = false;

  if (reason === 'drone') {
    loseTitle.textContent = 'DRONE CAUGHT YOU';
    loseText.textContent = 'The AI drone detected and intercepted you inside the maze.';
  } else {
    loseTitle.textContent = 'LASER HIT';
    loseText.textContent = 'You were caught by an active laser barrier.';
  }

  loseEffectGroup = new THREE.Group();
  loseEffectGroup.position.set(camera.position.x, 1.2, camera.position.z);
  scene.add(loseEffectGroup);

  const dangerMat = new THREE.MeshBasicMaterial({
    color: reason === 'drone' ? 0xff4fd8 : 0xff304c,
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  for (let i = 0; i < 10; i++) {
    const warningRing = new THREE.Mesh(new THREE.TorusGeometry(0.55 + i * 0.11, 0.018, 8, 48), dangerMat.clone());
    warningRing.rotation.x = Math.PI / 2;
    warningRing.position.y = -0.35 + i * 0.06;
    warningRing.userData.life = 1.0;
    warningRing.userData.spin = i % 2 === 0 ? 1 : -1;
    loseEffectGroup.add(warningRing);
  }

  const dangerLight = new THREE.PointLight(reason === 'drone' ? 0xff4fd8 : 0xff304c, 5.0, 10);
  dangerLight.userData.life = 1.0;
  loseEffectGroup.add(dangerLight);

  if (reason === 'drone') {
    playGameSound('droneCaught', 0.58);
  } else {
    playGameSound('laserHit', 0.58);
  }
  setTimeout(() => playGameSound('lose', 0.42), 130);

  if (document.pointerLockElement === document.body) document.exitPointerLock();
  loseOverlay.classList.remove('hidden');
  loseOverlay.classList.add(reason === 'drone' ? 'screen-polish-drone' : 'screen-polish-laser');
}

function checkExitReached() {
  if (!exitCenter || gameWon || gameLost) return;

  const exitPos = exitTriggerPosition
    || (exitMarker && exitMarker.userData.exitGroup
      ? new THREE.Vector3(exitMarker.userData.exitGroup.position.x, 1.8, exitMarker.userData.exitGroup.position.z)
      : new THREE.Vector3(exitCenter.x + config.cellSize * 0.25, 1.8, exitCenter.z));

  const dx = camera.position.x - exitPos.x;
  const dz = camera.position.z - exitPos.z;
  const distance = Math.sqrt(dx * dx + dz * dz);

  if (distance < 1.95) {
    triggerWin();
  }
}

function updateLasers(timeSeconds) {
  const onDuration = 1.6;
  const offDuration = 1.25;
  const cycle = onDuration + offDuration;

  for (const trap of laserTraps) {
    updateTrapPosition(trap, timeSeconds);

    if (trap.mode === 'moving' || trap.mode === 'movingVertical') {
      trap.active = true;
    } else {
      const t = (timeSeconds + trap.phaseOffset) % cycle;
      trap.active = t < onDuration;
    }

    for (const beam of trap.beams) {
      const flicker = 0.82 + Math.sin(timeSeconds * 10 + trap.phaseOffset) * 0.13 + Math.sin(timeSeconds * 23) * 0.05;

      beam.aura.visible = trap.active;
      beam.core.visible = trap.active;
      if (beam.hot) beam.hot.visible = trap.active;

      beam.aura.material.opacity = trap.active ? 0.30 * flicker : 0.035;
      beam.core.material.opacity = trap.active ? 0.78 * flicker : 0.06;
      if (beam.hot) beam.hot.material.opacity = trap.active ? 0.95 : 0.08;

      beam.aura.scale.setScalar(trap.active ? 1 + Math.sin(timeSeconds * 8 + trap.phaseOffset) * 0.035 : 1);
    }

    for (const light of trap.lights) {
      light.intensity = trap.active ? 2.6 + Math.sin(timeSeconds * 8 + trap.phaseOffset) * 0.45 : 0.04;
    }

    if (!trap.active || gameWon || gameLost) continue;
    if (isInsideLaser(trap)) triggerLose();
  }
}

document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === document.body;

  if (pointerLocked) {
    gameStarted = true;
  }

  updateBootOverlayMode();

  if (gameWon || gameLost) return;
  if (gameSettingsModal && !gameSettingsModal.classList.contains('hidden')) return;

  bootOverlay.classList.toggle('hidden', pointerLocked);
});

enterBtn?.addEventListener('click', () => {
  resumeGame();
  setTimeout(() => gameClickSound(760, 0.06, 'triangle', 0.06), 20);
});
gameSettingsBtn?.addEventListener('click', () => {
  gameClickSound(560, 0.06, 'square', 0.055);
  openGameSettings();
});
gameSettingsBackdrop?.addEventListener('click', closeGameSettings);
closeGameSettingsBtn?.addEventListener('click', () => {
  gameClickSound(420, 0.05, 'triangle', 0.045);
  closeGameSettings();
});
resumeFromSettingsBtn?.addEventListener('click', () => {
  resumeGame();
  setTimeout(() => gameClickSound(760, 0.06, 'triangle', 0.06), 20);
});
settingsBackMenuBtn?.addEventListener('click', () => {
  gameClickSound(320, 0.07, 'sawtooth', 0.055);
  setTimeout(() => window.location.href = 'index.html', 120);
});
gameRadarToggleBtn?.addEventListener('click', () => {
  gameClickSound(620, 0.05, 'triangle', 0.05);
  radarEnabled = !radarEnabled;
  updateRadarUI();
});
gameDroneToggleBtn?.addEventListener('click', () => {
  gameClickSound(520, 0.06, 'sawtooth', 0.05);
  setDroneEnabled(!droneEnabled);
});
backBtn?.addEventListener('click', () => window.location.href = 'index.html');
restartBtn?.addEventListener('click', () => window.location.reload());
menuBtn?.addEventListener('click', () => window.location.href = 'index.html');
retryBtn?.addEventListener('click', () => window.location.reload());
loseMenuBtn?.addEventListener('click', () => window.location.href = 'index.html');

document.addEventListener('mousemove', (event) => {
  if (!pointerLocked || gameWon || gameLost) return;

  const sensitivity = 0.0022;
  const maxMouseStep = 35;
  const moveX = Math.max(-maxMouseStep, Math.min(maxMouseStep, event.movementX));
  const moveY = Math.max(-maxMouseStep, Math.min(maxMouseStep, event.movementY));

  yaw -= moveX * sensitivity;
  pitch -= moveY * sensitivity;

  const maxPitch = Math.PI / 2 - 0.05;
  pitch = Math.max(-maxPitch, Math.min(maxPitch, pitch));
});

document.addEventListener('keydown', (event) => {
  if (gameWon || gameLost) return;
  if (gameSettingsModal && !gameSettingsModal.classList.contains('hidden')) return;
  switch (event.code) {
    case 'KeyW': move.forward = true; break;
    case 'KeyS': move.backward = true; break;
    case 'KeyA': move.left = true; break;
    case 'KeyD': move.right = true; break;
    case 'KeyR': toggleRadar(); break;
    case 'Escape':
      if (gameSettingsModal && !gameSettingsModal.classList.contains('hidden')) {
        closeGameSettings();
      } else {
        document.exitPointerLock();
      }
      break;
  }
});

document.addEventListener('keyup', (event) => {
  switch (event.code) {
    case 'KeyW': move.forward = false; break;
    case 'KeyS': move.backward = false; break;
    case 'KeyA': move.left = false; break;
    case 'KeyD': move.right = false; break;
  }
});

const clock = new THREE.Clock();

function tryMove(offset) {
  offset.x = Math.max(-0.22, Math.min(0.22, offset.x));
  offset.z = Math.max(-0.22, Math.min(0.22, offset.z));

  const testX = camera.position.clone();
  testX.x += offset.x;
  testX.y = 1.8;
  if (!collidesWithWall(testX)) camera.position.x = testX.x;

  const testZ = camera.position.clone();
  testZ.z += offset.z;
  testZ.y = 1.8;
  if (!collidesWithWall(testZ)) camera.position.z = testZ.z;
}

function updateExitAndEndEffects(delta, elapsed) {
  if (exitMarker) {
    const pulse = 0.5 + Math.sin(elapsed * 3.2) * 0.5;
    exitMarker.rotation.y += delta * 0.85;
    exitMarker.material.emissiveIntensity = 0.75 + pulse * 0.55;
    exitMarker.material.opacity = 0.66 + pulse * 0.12;
  }

  if (exitAura) {
    const auraPulse = 0.5 + Math.sin(elapsed * 2.4) * 0.5;
    exitAura.rotation.y -= delta * 0.35;
    exitAura.material.opacity = 0.08 + auraPulse * 0.09;
    exitAura.scale.setScalar(1 + Math.sin(elapsed * 2.6) * 0.035);
  }

  for (const ring of exitRings) {
    ring.rotation.z += delta * ring.userData.spin * (0.9 + ring.position.y * 0.18);
    ring.position.y = ring.userData.baseY + Math.sin(elapsed * 2.3 + ring.userData.baseY) * 0.045;
    ring.material.opacity = 0.32 + Math.sin(elapsed * 3.1 + ring.userData.baseY) * 0.12;
  }

  for (const p of exitParticles) {
    if (p.isLight) {
      p.intensity = 2.2 + Math.sin(elapsed * 3.5) * 0.8;
      continue;
    }

    p.userData.angle += delta * p.userData.speed;
    p.position.x = Math.cos(p.userData.angle) * p.userData.radius;
    p.position.z = Math.sin(p.userData.angle) * p.userData.radius;
    p.position.y = p.userData.baseY + Math.sin(elapsed * 2.0 + p.userData.angle) * 0.18;
    p.material.opacity = 0.45 + Math.sin(elapsed * 3.2 + p.userData.angle) * 0.22;
  }

  if (winEffectGroup) {
    winEffectGroup.children.forEach((child) => {
      if (typeof child.userData.life === 'number') {
        child.userData.life -= delta * 0.9;
        if (child.material) child.material.opacity = Math.max(0, child.userData.life * 0.65);
        if (child.isLight) child.intensity = Math.max(0, child.userData.life * 6.5);
        if (child.scale) child.scale.multiplyScalar(1 + delta * 1.4);
      }
    });
  }

  if (loseEffectGroup) {
    loseEffectGroup.children.forEach((child) => {
      if (typeof child.userData.life === 'number') {
        child.userData.life -= delta * 0.55;
        if (child.material) child.material.opacity = Math.max(0, child.userData.life * 0.52);
        if (child.isLight) child.intensity = Math.max(0, child.userData.life * 5.0);
        if (child.rotation) child.rotation.z += delta * (child.userData.spin || 1) * 2.2;
        if (child.scale) child.scale.multiplyScalar(1 + delta * 0.9);
      }
    });
  }
}

function animate() {
  requestAnimationFrame(animate);

  const delta = Math.min(clock.getDelta(), 0.033);
  const elapsed = clock.getElapsedTime();
  const speed = difficulty === 'Extreme' ? 7.0 : difficulty === 'Hard' ? 7.5 : 8;

  camera.rotation.order = 'YXZ';
  camera.rotation.y = yaw;
  camera.rotation.x = pitch;

  const forward = new THREE.Vector3();
  camera.getWorldDirection(forward);
  forward.y = 0;
  forward.normalize();

  const right = new THREE.Vector3();
  right.crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

  if (!gameWon && !gameLost) {
    if (move.forward) tryMove(forward.clone().multiplyScalar(speed * delta));
    if (move.backward) tryMove(forward.clone().multiplyScalar(-speed * delta));
    if (move.left) tryMove(right.clone().multiplyScalar(-speed * delta));
    if (move.right) tryMove(right.clone().multiplyScalar(speed * delta));

    updateLasers(elapsed);
    updateTeleport(delta, elapsed);
    updateDrone(delta, elapsed);
    checkExitReached();
  } else {
    updateLasers(elapsed);
    updateTeleport(delta, elapsed);
    updateDrone(delta, elapsed);
  }

  camera.position.y = 1.8;

  neonPillars.forEach((pillar, index) => {
    pillar.material.emissiveIntensity = 0.10 + Math.sin(performance.now() * 0.0016 + index) * 0.03;
  });

  updateExitAndEndEffects(delta, elapsed);

  drawRadar();

  if (teleportFlash > 0 || endScreenPulse > 0) {
    scene.fog.near = teleportFlash > 0 ? 4 : 6;
    endScreenPulse = Math.max(0, endScreenPulse - delta * 0.8);
  } else {
    scene.fog.near = 8;
  }

  updateGameSounds(delta);

  renderer.render(scene, camera);
}

animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});