// World: the whole game state and one fixed step of it. Physics, survey,
// mining, docking, the economy, win/lose — no drawing here, no input here.
import {
  STEP, WORLD_RADIUS, SHIP_RADIUS, SHIP_ACCEL, SHIP_TURN, SHIP_MAX_SPEED,
  SHIP_DRAG, FUEL_MAX, HULL_MAX, THRUST_DRAIN, FUEL_LOW_WARN, SCAN_RANGE,
  SCAN_SECONDS, SCAN_CREDIT, SCAN_DATA, MINE_RANGE, MINE_SECONDS_PER_ORE,
  ORE_PRICE, REFUEL_PRICE, REPAIR_PRICE, REFUEL_RATE, REPAIR_RATE,
  DOCK_RANGE, DOCK_MAX_SPEED, WIN_BONUS, STAR, PLANETS, DERELICT,
  BELT_INNER, BELT_OUTER, BELT_COUNT, SITE_COUNT, MISSION,
} from './config.js';
import { mulberry32, range, wrapAngle, clamp, dist, formatTime } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const TAU = Math.PI * 2;

function bodyPosition(body, time) {
  const angle = body.angle0 + (TAU * time) / body.period;
  return {
    x: Math.cos(angle) * body.orbit,
    y: Math.sin(angle) * body.orbit,
    angle,
    // Tangential velocity, for the autopilot's lead prediction.
    vx: -Math.sin(angle) * body.orbit * (TAU / body.period),
    vy: Math.cos(angle) * body.orbit * (TAU / body.period),
  };
}

export class World {
  constructor(seed = 7) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.time = 0;
    this.screen = SCREEN_TITLE;
    this.started = false;
    this.paused = false;
    this.overReason = '';
    this.winStats = null;
    this.mission = MISSION;

    // Ship, parked beside the home station.
    const home = bodyPosition(PLANETS[0], 0);
    this.ship = {
      x: home.x + 120, y: home.y - 60, vx: 0, vy: 0,
      angle: -Math.PI / 2, fuel: FUEL_MAX, hull: HULL_MAX,
      ore: 0, credits: 40, data: 0, thrusting: false, turning: 0,
    };

    // Survey state.
    this.scanned = {}; // site id -> true
    this.surveyedCount = 0;
    this.log = [];
    this.addLog('Mission start — survey 7 sites, then dock home.', 'info');
    this.addLog('Nusa Prime station refuels and repairs. Ore sells on dock.', 'info');

    // Scan / mining / docking.
    this.scan = null; // { site, progress }
    this.mine = null; // { asteroid, progress }
    this.docked = false;
    this.undockGrace = 0; // seconds after undocking during which re-docking is off
    this.fuelWarned = false;
    this.strandedTimer = 0;

    // Asteroids, seeded so every seed builds the same belt.
    this.asteroids = [];
    for (let i = 0; i < BELT_COUNT; i += 1) {
      const angle = this.rng() * TAU;
      const radius = range(this.rng, BELT_INNER, BELT_OUTER);
      const size = range(this.rng, 9, 24);
      const verts = [];
      const n = 7 + Math.floor(this.rng() * 4);
      for (let v = 0; v < n; v += 1) verts.push(range(this.rng, 0.72, 1.18));
      this.asteroids.push({
        x: Math.cos(angle) * radius, y: Math.sin(angle) * radius,
        size, verts, spin: range(this.rng, -0.4, 0.4), rot: this.rng() * TAU,
        ore: 3 + Math.floor(this.rng() * 4), drift: range(this.rng, -1.5, 1.5),
      });
    }

    // Cosmetic particles: exhaust, sparks, debris, discovery bursts.
    this.particles = [];
    this.shake = 0;
    this.flash = 0;
    this.stars = this.buildStars();
    this.nebulae = this.buildNebulae();
  }

  buildStars() {
    const layers = [];
    for (let layer = 0; layer < 3; layer += 1) {
      const stars = [];
      const count = [260, 170, 90][layer];
      for (let i = 0; i < count; i += 1) {
        stars.push({
          x: range(this.rng, -WORLD_RADIUS, WORLD_RADIUS),
          y: range(this.rng, -WORLD_RADIUS, WORLD_RADIUS),
          r: range(this.rng, 0.6, 1.4 + layer * 0.5),
          tw: range(this.rng, 0, TAU),
          tint: this.rng() < 0.12 ? '#ffd9a0' : this.rng() < 0.2 ? '#a8c8ff' : '#ffffff',
        });
      }
      layers.push({ depth: [0.25, 0.5, 0.85][layer], stars });
    }
    return layers;
  }

  buildNebulae() {
    const blobs = [];
    const hues = ['#3b2d7a', '#0d4d5c', '#5c1a3a', '#1a3a6e', '#4d2a6e'];
    for (let i = 0; i < 9; i += 1) {
      blobs.push({
        x: range(this.rng, -1900, 1900), y: range(this.rng, -1900, 1900),
        r: range(this.rng, 320, 640), color: hues[i % hues.length],
      });
    }
    return blobs;
  }

  // ---- derived positions -------------------------------------------------

  planetPosition(planet) {
    return bodyPosition(planet, this.time);
  }

  derelictPosition() {
    return bodyPosition(DERELICT, this.time);
  }

  // The station keeps a fixed offset from Nusa Prime, trailing it.
  stationPosition() {
    const home = this.planetPosition(PLANETS[0]);
    const a = home.angle + 0.55;
    return { x: home.x + Math.cos(a) * 96, y: home.y + Math.sin(a) * 96, angle: a };
  }

  sitePosition(site) {
    if (site.id === DERELICT.id) return this.derelictPosition();
    return this.planetPosition(site);
  }

  allSites() {
    return [...PLANETS, DERELICT];
  }

  nearestSite(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const site of this.allSites()) {
      const p = this.sitePosition(site);
      const d = dist(x, y, p.x, p.y) - site.size;
      if (d < bestD) { bestD = d; best = { site, pos: p, edge: d }; }
    }
    return best;
  }

  nearestAsteroid(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const a of this.asteroids) {
      if (a.ore <= 0) continue;
      const d = dist(x, y, a.x, a.y) - a.size;
      if (d < bestD) { bestD = d; best = { asteroid: a, edge: d }; }
    }
    return best;
  }

  addLog(text, kind = 'info') {
    this.log.push({ t: this.time, text, kind });
    if (this.log.length > 40) this.log.shift();
  }

  burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const a = this.rng() * TAU;
      const s = range(this.rng, speed * 0.3, speed);
      this.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: range(this.rng, 0.4, 0.9), max: 0.9, color,
        size: range(this.rng, 1.5, 3.5),
      });
    }
  }

  // ---- the step ----------------------------------------------------------

  step(dt, input) {
    this.time += dt;
    for (const a of this.asteroids) a.rot += a.spin * dt;

    // Particles always age, even on the title screen.
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 3);
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2);

    if (this.screen !== SCREEN_PLAY) return;

    const ship = this.ship;
    const speed = Math.hypot(ship.vx, ship.vy);

    // Docked: the station works on the ship; thrust leaves the dock.
    if (this.docked) {
      const st = this.stationPosition();
      ship.x = st.x;
      ship.y = st.y;
      ship.vx = 0;
      ship.vy = 0;
      this.dockTick(dt);
      if (input.thrust || input.left || input.right) {
        this.docked = false;
        this.undockGrace = 2.0; // do not snap straight back onto the dock
        const a = Math.atan2(ship.y - st.y, ship.x - st.x) || 0;
        ship.vx = Math.cos(a) * 70;
        ship.vy = Math.sin(a) * 70;
        this.addLog('Undocked from Nusa Prime station.', 'info');
      } else {
        return; // stay docked
      }
    }
    if (this.undockGrace > 0) this.undockGrace -= dt;

    // Steering.
    if (input.left) ship.angle -= SHIP_TURN * dt;
    if (input.right) ship.angle += SHIP_TURN * dt;
    ship.turning = (input.left ? -1 : 0) + (input.right ? 1 : 0);

    // Thrust burns fuel and pushes the ship along its nose.
    ship.thrusting = false;
    if (input.thrust && ship.fuel > 0) {
      ship.vx += Math.cos(ship.angle) * SHIP_ACCEL * dt;
      ship.vy += Math.sin(ship.angle) * SHIP_ACCEL * dt;
      ship.fuel = Math.max(0, ship.fuel - THRUST_DRAIN * dt);
      ship.thrusting = true;
      // Exhaust sparks behind the nozzle.
      const bx = ship.x - Math.cos(ship.angle) * 14;
      const by = ship.y - Math.sin(ship.angle) * 14;
      this.particles.push({
        x: bx, y: by,
        vx: -Math.cos(ship.angle) * 90 + range(this.rng, -18, 18),
        vy: -Math.sin(ship.angle) * 90 + range(this.rng, -18, 18),
        life: 0.35, max: 0.35, color: this.rng() < 0.5 ? '#ffb347' : '#7ec8ff',
        size: range(this.rng, 1.5, 3),
      });
    }
    if (input.brake) {
      const f = Math.max(0, 1 - 2.2 * dt);
      ship.vx *= f;
      ship.vy *= f;
    }

    // Soft speed cap + gentle drag, so drift reads but never runs away.
    const sp = Math.hypot(ship.vx, ship.vy);
    if (sp > SHIP_MAX_SPEED) {
      ship.vx *= SHIP_MAX_SPEED / sp;
      ship.vy *= SHIP_MAX_SPEED / sp;
    }
    ship.vx *= 1 - SHIP_DRAG * dt;
    ship.vy *= 1 - SHIP_DRAG * dt;
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;

    // The star is a wall of fire: stay out.
    const starD = dist(ship.x, ship.y, 0, 0);
    if (starD < STAR.radius + SHIP_RADIUS + 6) {
      const a = Math.atan2(ship.y, ship.x);
      ship.x = Math.cos(a) * (STAR.radius + SHIP_RADIUS + 6);
      ship.y = Math.sin(a) * (STAR.radius + SHIP_RADIUS + 6);
      const outward = (ship.vx * Math.cos(a) + ship.vy * Math.sin(a));
      if (outward < 0) {
        ship.vx -= Math.cos(a) * outward * 1.6;
        ship.vy -= Math.sin(a) * outward * 1.6;
      }
      this.damage(6 * dt, 'Solar flare burn');
    }

    // Asteroid impacts: damage scales with speed, ship bounces off.
    for (const a of this.asteroids) {
      const d = dist(ship.x, ship.y, a.x, a.y);
      if (d < a.size + SHIP_RADIUS) {
        const nx = (ship.x - a.x) / (d || 1);
        const ny = (ship.y - a.y) / (d || 1);
        ship.x = a.x + nx * (a.size + SHIP_RADIUS + 1);
        ship.y = a.y + ny * (a.size + SHIP_RADIUS + 1);
        const into = ship.vx * nx + ship.vy * ny;
        if (into < 0) {
          ship.vx -= nx * into * 1.7;
          ship.vy -= ny * into * 1.7;
          const dmg = clamp(-into * 0.09, 2, 22);
          this.damage(dmg, 'Asteroid impact');
          this.burst(ship.x, ship.y, '#ffb347', 10, 120);
          this.shake = 0.7;
        }
      }
    }

    // Planets are solid: bounce off, hard hits hurt.
    for (const planet of PLANETS) {
      const p = this.planetPosition(planet);
      const d = dist(ship.x, ship.y, p.x, p.y);
      if (d < planet.size + SHIP_RADIUS) {
        const nx = (ship.x - p.x) / (d || 1);
        const ny = (ship.y - p.y) / (d || 1);
        ship.x = p.x + nx * (planet.size + SHIP_RADIUS + 1);
        ship.y = p.y + ny * (planet.size + SHIP_RADIUS + 1);
        const into = ship.vx * nx + ship.vy * ny;
        if (into < 0) {
          ship.vx -= nx * into * 1.6;
          ship.vy -= ny * into * 1.6;
          if (-into > 90) this.damage((-into - 90) * 0.08, 'Hard landing on ' + planet.name);
        }
      }
    }

    // Scanning: hold near an unsurveyed site and press E (or the SCAN key).
    const near = this.nearestSite(ship.x, ship.y);
    if (input.scan && near && near.edge < SCAN_RANGE && !this.scanned[near.site.id]) {
      if (!this.scan || this.scan.site.id !== near.site.id) {
        this.scan = { site: near.site, progress: 0 };
      }
      this.scan.progress += dt / SCAN_SECONDS;
      // Scan ring sparkles.
      if (this.rng() < 0.4) {
        const a = this.rng() * TAU;
        this.particles.push({
          x: near.pos.x + Math.cos(a) * near.site.size,
          y: near.pos.y + Math.sin(a) * near.site.size,
          vx: 0, vy: 0, life: 0.5, max: 0.5, color: '#7ec8ff', size: 2,
        });
      }
      if (this.scan.progress >= 1) this.completeScan(near.site);
    } else if (this.scan) {
      // Drifting out of range pauses the scan; progress fades instead of
      // vanishing, so a brief wobble does not waste the whole scan.
      this.scan.progress -= dt / SCAN_SECONDS * 0.5;
      if (this.scan.progress <= 0) this.scan = null;
    }

    // Mining: hold SPACE near a live asteroid.
    const rock = this.nearestAsteroid(ship.x, ship.y);
    if (input.mine && rock && rock.edge < MINE_RANGE) {
      if (!this.mine || this.mine.asteroid !== rock.asteroid) {
        this.mine = { asteroid: rock.asteroid, progress: 0 };
      }
      this.mine.progress += dt / MINE_SECONDS_PER_ORE;
      if (this.rng() < 0.6) {
        this.particles.push({
          x: rock.asteroid.x + range(this.rng, -8, 8),
          y: rock.asteroid.y + range(this.rng, -8, 8),
          vx: range(this.rng, -40, 40), vy: range(this.rng, -40, 40),
          life: 0.4, max: 0.4, color: '#ffd27a', size: 2,
        });
      }
      if (this.mine.progress >= 1) {
        this.mine.progress = 0;
        rock.asteroid.ore -= 1;
        ship.ore += 1;
        if (rock.asteroid.ore <= 0) {
          this.addLog(`Asteroid depleted — ${ship.ore} ore in hold.`, 'info');
          this.mine = null;
        }
      }
    } else if (this.mine) {
      this.mine.progress -= dt / MINE_SECONDS_PER_ORE * 0.5;
      if (this.mine.progress <= 0) this.mine = null;
    }

    // Docking: slow and close to the station (not right after undocking).
    const st = this.stationPosition();
    const stD = dist(ship.x, ship.y, st.x, st.y);
    const spd = Math.hypot(ship.vx, ship.vy);
    if (stD < DOCK_RANGE && spd < DOCK_MAX_SPEED && !this.docked && this.undockGrace <= 0) {
      this.docked = true;
      this.addLog('Docked at Nusa Prime station.', 'good');
      if (this.surveyedCount >= SITE_COUNT) this.completeMission();
    }

    // Fuel warnings and the stranded end.
    if (ship.fuel <= FUEL_LOW_WARN && !this.fuelWarned) {
      this.fuelWarned = true;
      this.addLog('WARNING: fuel low — return to Nusa Prime to refuel.', 'bad');
    }
    if (ship.fuel > FUEL_LOW_WARN + 10) this.fuelWarned = false;
    if (ship.fuel <= 0 && !this.docked) {
      this.strandedTimer += dt;
      if (this.strandedTimer > 4) this.endGame('over', 'Stranded — out of fuel, drifting in the dark.');
    } else {
      this.strandedTimer = 0;
    }

    void speed;
  }

  dockTick(dt) {
    const ship = this.ship;
    // Sell ore first, so the player can afford fuel.
    if (ship.ore > 0) {
      const sell = Math.min(ship.ore, Math.ceil(8 * dt));
      ship.ore -= sell;
      ship.credits += sell * ORE_PRICE;
      if (ship.ore === 0) this.addLog(`Sold ore — +${ship.credits} credits total.`, 'good');
    }
    if (ship.fuel < FUEL_MAX && ship.credits > 0) {
      const want = Math.min(REFUEL_RATE * dt, FUEL_MAX - ship.fuel);
      const afford = Math.min(want, ship.credits / REFUEL_PRICE);
      ship.fuel += afford;
      ship.credits -= afford * REFUEL_PRICE;
    }
    if (ship.hull < HULL_MAX && ship.credits > 0) {
      const want = Math.min(REPAIR_RATE * dt, HULL_MAX - ship.hull);
      const afford = Math.min(want, ship.credits / REPAIR_PRICE);
      ship.hull += afford;
      ship.credits -= afford * REPAIR_PRICE;
    }
  }

  damage(amount, cause) {
    if (this.screen !== SCREEN_PLAY) return;
    this.ship.hull -= amount;
    this.flash = 0.5;
    if (this.ship.hull <= 0) {
      this.ship.hull = 0;
      this.burst(this.ship.x, this.ship.y, '#ff6b4a', 26, 200);
      this.endGame('over', `Ship destroyed — ${cause}.`);
    }
  }

  completeScan(site) {
    this.scanned[site.id] = true;
    this.surveyedCount += 1;
    this.ship.data += SCAN_DATA;
    this.ship.credits += SCAN_CREDIT;
    this.scan = null;
    const p = this.sitePosition(site);
    this.burst(p.x, p.y, '#7ec8ff', 22, 160);
    this.addLog(`DISCOVERED ${site.name} — ${site.kind}. ${site.blurb}`, 'good');
    this.addLog(`+${SCAN_DATA} survey data, +${SCAN_CREDIT} credits. (${this.surveyedCount}/${SITE_COUNT} sites)`, 'good');
    if (this.surveyedCount >= SITE_COUNT) {
      this.addLog('All sites surveyed! Return and dock at Nusa Prime to complete the mission.', 'good');
    }
  }

  completeMission() {
    const ship = this.ship;
    const timeBonus = Math.max(0, Math.round(600 - this.time));
    const score = Math.round(ship.credits + ship.data * 5 + timeBonus + WIN_BONUS);
    this.winStats = {
      time: formatTime(this.time), credits: Math.round(ship.credits),
      data: ship.data, sites: this.surveyedCount, score,
    };
    this.endGame('win', '');
  }

  endGame(kind, reason) {
    this.overReason = reason;
    this.screen = kind === 'win' ? SCREEN_WIN : SCREEN_OVER;
    this.scan = null;
    this.mine = null;
  }

  startGame() {
    // Fresh run, same seed: the map is identical every time.
    const fresh = new World(this.seed);
    Object.assign(this, fresh);
    this.screen = SCREEN_PLAY;
    this.started = true;
    this.addLog('KRI Arunika away — survey 7 sites, then dock home.', 'info');
  }

  restart() {
    this.startGame();
  }

  score() {
    return Math.round(this.ship.credits + this.ship.data * 5);
  }
}

export { STEP };
