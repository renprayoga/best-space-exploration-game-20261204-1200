// Main: boot the canvas, run the fixed-step loop, wire input to the world,
// and serve the staged screenshot scenes (?shot=name&seed=n) for the maker.
// A shot scene sets window.__shotReady once its frame is drawn.
import { STEP, CAMERA_ZOOM } from './config.js';
import { World, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_OVER, SCREEN_WIN } from './world.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { autopilotInput, siteTarget, stationTarget } from './ai.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 7) || 7;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = new Renderer(canvas);
const audio = new AudioEngine();

function fitCanvas() {
  renderer.resize(window.innerWidth, window.innerHeight);
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

let world;
let shotWorld = null;
if (shotName) {
  shotWorld = stageShot(shotName, seed);
  world = shotWorld;
  // Snap the camera to the ship before the first frame, and frame each
  // scene close enough that the ship reads at a glance when shrunk.
  const shotZoom = { explore: 0.85, planet: 1.0, complete: 0.62, start: CAMERA_ZOOM }[shotName] ?? CAMERA_ZOOM;
  renderer.setZoom(shotZoom);
  renderer.camX = world.ship.x;
  renderer.camY = world.ship.y;
} else {
  world = new World(seed);
}

let autopilot = null; // { target, want } — set by clicking a site
let lastScreen = world.screen;
let lastLogCount = world.log.length;

const input = new Input(canvas, {
  onEnter: () => {
    audio.ensure();
    if (world.screen === SCREEN_TITLE) world.startGame();
    else if (world.screen === SCREEN_OVER || world.screen === SCREEN_WIN) world.restart();
  },
  onPause: () => {
    if (world.screen === SCREEN_PLAY) world.screen = SCREEN_PAUSED;
    else if (world.screen === SCREEN_PAUSED) world.screen = SCREEN_PLAY;
  },
  onRestart: () => {
    if (world.screen !== SCREEN_TITLE) {
      world.restart();
      autopilot = null;
    }
  },
  onMute: () => {
    audio.ensure();
    const muted = audio.toggleMute();
    world.addLog(muted ? 'Sound muted.' : 'Sound on.', 'info');
  },
});

function setStatus(text) {
  if (status) status.textContent = text;
}

function handleClick(click) {
  if (!click) return;
  audio.ensure();
  if (world.screen === SCREEN_TITLE) {
    const b = world.titleButton;
    if (b && click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
      world.startGame();
    }
    return;
  }
  if (world.screen !== SCREEN_PLAY) return;
  // Click a site to autopilot to it; click empty space to clear.
  const wpt = renderer.toWorld(click.x, click.y);
  let best = null;
  let bestD = Infinity;
  for (const site of world.allSites()) {
    const p = world.sitePosition(site);
    const d = Math.hypot(wpt.x - p.x, wpt.y - p.y);
    if (d < site.size + 60 && d < bestD) { bestD = d; best = site; }
  }
  if (best) {
    autopilot = { target: siteTarget(world, best), want: world.scanned[best.id] ? 'arrive' : 'scan', site: best };
    input.autoTarget = { x: world.sitePosition(best).x, y: world.sitePosition(best).y, label: best.name };
    world.addLog(`Autopilot set: ${best.name}.`, 'info');
  } else {
    const st = world.stationPosition();
    if (Math.hypot(wpt.x - st.x, wpt.y - st.y) < 90) {
      autopilot = { target: stationTarget(world), want: 'dock', site: null };
      input.autoTarget = { x: st.x, y: st.y, label: 'Nusa Station' };
      world.addLog('Autopilot set: Nusa Station.', 'info');
    } else {
      autopilot = null;
      input.autoTarget = null;
    }
  }
}

function handleHover() {
  const m = input.mouse;
  const wpt = renderer.toWorld(m.x, m.y);
  let best = null;
  let bestD = Infinity;
  for (const site of world.allSites()) {
    const p = world.sitePosition(site);
    const d = Math.hypot(wpt.x - p.x, wpt.y - p.y);
    if (d < site.size + 40 && d < bestD) { bestD = d; best = site; }
  }
  renderer.hoverSite = best;
}

// Sound effects on state changes.
function watchTransitions() {
  if (world.screen !== lastScreen) {
    if (world.screen === SCREEN_WIN) audio.win();
    if (world.screen === SCREEN_OVER) audio.lose();
    if (world.screen === SCREEN_PLAY && lastScreen === SCREEN_TITLE) audio.dock();
    lastScreen = world.screen;
  }
  if (world.log.length > lastLogCount) {
    const entry = world.log[world.log.length - 1];
    if (entry.kind === 'good' && entry.text.startsWith('DISCOVERED')) audio.discovery();
    lastLogCount = world.log.length;
  }
  if (world.docked && !watchTransitions.wasDocked) audio.dock();
  watchTransitions.wasDocked = world.docked;
  audio.setThrust(world.screen === SCREEN_PLAY && world.ship.thrusting && !world.docked);
}

// Fixed-step loop with an accumulator; rendering interpolates nothing —
// the sim is the frame, which keeps screenshots deterministic.
let acc = 0;
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;

  const wheel = input.consumeWheel();
  if (wheel !== 0) renderer.setZoom(renderer.zoom * (wheel > 0 ? 0.92 : 1.09));

  handleClick(input.consumeClick());
  handleHover();

  if (!shotName && world.screen === SCREEN_PLAY) {
    acc += dt;
    let guard = 0;
    while (acc >= STEP && guard < 8) {
      let controls = input.read();
      if (autopilot) {
        // Refresh a moving target every step; drop the autopilot on manual input.
        const manual = controls.thrust || controls.left || controls.right || controls.brake;
        if (manual) {
          autopilot = null;
          input.autoTarget = null;
        } else {
          const t = autopilot.site
            ? siteTarget(world, autopilot.site)
            : stationTarget(world);
          controls = autopilotInput(world, t, autopilot.want);
          input.autoTarget = { x: t.x, y: t.y, label: autopilot.site ? autopilot.site.name : 'Nusa Station' };
          if (autopilot.want === 'scan' && autopilot.site && world.scanned[autopilot.site.id]) {
            autopilot = null;
            input.autoTarget = null;
          }
          if (autopilot.want === 'dock' && world.docked) {
            autopilot = null;
            input.autoTarget = null;
          }
        }
      }
      world.step(STEP, controls);
      acc -= STEP;
      guard += 1;
    }
    if (guard >= 8) acc = 0;
  }

  watchTransitions();
  renderer.draw(world, input, now);

  // Screen-reader status line.
  if (world.screen === SCREEN_PLAY) {
    setStatus(`Fuel ${Math.floor(world.ship.fuel)}, hull ${Math.floor(world.ship.hull)}, ` +
      `surveyed ${world.surveyedCount} of 7 sites, ${Math.floor(world.ship.credits)} credits.`);
  }

  if (shotName && !window.__shotReady) {
    // The staged world is already simulated; one drawn frame is the shot.
    window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
