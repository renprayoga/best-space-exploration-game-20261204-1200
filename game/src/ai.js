// Autopilot: flies the ship to a target the way a player would — lead the
// moving target, turn toward it, thrust on a straight run, brake on
// approach — and drives the scan / mine / dock actions when it arrives.
// The screenshot scenes and the click-to-fly control both use it.
import { SHIP_MAX_SPEED, SCAN_RANGE, MINE_RANGE, DOCK_RANGE, DOCK_MAX_SPEED } from './config.js';
import { wrapAngle, clamp } from './random.js';

// One autopilot decision for a step. `target` is { kind, x, y, vx, vy,
// radius } in world space; `want` says what to do on arrival.
export function autopilotInput(world, target, want = 'arrive') {
  const ship = world.ship;
  const out = { thrust: false, left: false, right: false, brake: false, scan: false, mine: false };

  // Lead the target: aim where it will be when we get there. The lead is
  // capped at ~6 s of the target's own motion — an unbounded lead chases a
  // phantom point far ahead of a slow planet and never closes in.
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);
  const toward = (ship.vx * dx + ship.vy * dy) / (dist || 1); // >0: closing
  const leadSeconds = Math.min(dist / Math.max(toward, 80), 6);
  const aimX = target.x + (target.vx || 0) * leadSeconds;
  const aimY = target.y + (target.vy || 0) * leadSeconds;
  const desired = Math.atan2(aimY - ship.y, aimX - ship.x);
  const diff = wrapAngle(desired - ship.angle);

  // Arrived: hold position relative to the (moving) target and do the job.
  const arriveDist = target.radius || 60;
  if (dist < arriveDist) {
    const relVx = ship.vx - (target.vx || 0);
    const relVy = ship.vy - (target.vy || 0);
    const relSpeed = Math.hypot(relVx, relVy);
    const away = (relVx * dx + relVy * dy) / (dist || 1); // >0: drifting away
    if (want === 'scan') out.scan = true;
    if (want === 'mine') out.mine = true;
    if (want === 'dock') {
      if (speed > DOCK_MAX_SPEED * 0.7) out.brake = true;
      return out;
    }
    if (away > 5 || relSpeed > 45) out.brake = true;
    // Gentle station-keeping so a slow planet cannot drift out from under us.
    if (dist > arriveDist * 0.72 && Math.abs(diff) < 0.9 && relSpeed < 60) out.thrust = true;
    return out;
  }

  // Approach with a speed profile: fast far away, slow close in, so the
  // ship arrives instead of blowing past the target and oscillating.
  const desiredSpeed = clamp(dist * 0.5, 22, 230);
  if (toward < -30 && dist < 500) out.brake = true; // kill wrong-way drift
  else if (toward > desiredSpeed + 25) out.brake = true;
  else if (Math.abs(diff) < 0.5 && speed < desiredSpeed + 40) out.thrust = true;
  // Turn toward the aim point.
  if (diff > 0.12) out.right = true;
  else if (diff < -0.12) out.left = true;
  return out;
}

// Build a target descriptor from a survey site.
export function siteTarget(world, site) {
  const p = world.sitePosition(site);
  return {
    kind: 'site', x: p.x, y: p.y, vx: p.vx, vy: p.vy,
    radius: site.size + SCAN_RANGE * 0.45, site,
  };
}

export function stationTarget(world) {
  const st = world.stationPosition();
  // The station trails Nusa Prime; approximate its velocity from the planet.
  const home = world.planetPosition(world.allSites()[0]);
  return {
    kind: 'station', x: st.x, y: st.y, vx: home.vx, vy: home.vy,
    radius: DOCK_RANGE * 0.8,
  };
}

export function asteroidTarget(asteroid) {
  return {
    kind: 'asteroid', x: asteroid.x, y: asteroid.y, vx: 0, vy: 0,
    radius: asteroid.size + MINE_RANGE * 0.5, asteroid,
  };
}

// Pick the next thing to do on a full survey tour: the nearest unsurveyed
// site, or home when fuel is low or everything is charted.
export function nextTourTarget(world) {
  const ship = world.ship;
  // Refuel early: the far sites sit 1500+ units from home, and the trip
  // back costs fuel too — never let the tank drop below the ride home.
  if (ship.fuel < 55 && !world.docked) return { target: stationTarget(world), want: 'dock' };
  for (const site of world.allSites()) {
    if (!world.scanned[site.id]) return { target: siteTarget(world, site), want: 'scan' };
  }
  return { target: stationTarget(world), want: 'dock' };
}

export { clamp };
