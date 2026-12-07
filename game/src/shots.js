// Staged screenshot scenes. Each one plays the real rules forward from a
// fresh world, steered by the same autopilot the player can use, so every
// frame is what real play looks like and the same seed always gives the
// same frame. No scene is posed by hand.
import { STEP, PLANETS, DERELICT } from './config.js';
import { World, SCREEN_TITLE, SCREEN_PLAY, SCREEN_WIN } from './world.js';
import { autopilotInput, siteTarget, stationTarget, asteroidTarget, nextTourTarget } from './ai.js';

function runSteps(world, input, seconds, stopWhen) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, input(world));
    if (stopWhen && stopWhen(world)) break;
    if (world.screen !== SCREEN_PLAY) break;
  }
  return world;
}

// Fly to a site and scan it. Returns true when the scan landed.
function flyAndScan(world, site, maxSeconds = 240) {
  runSteps(world, () => autopilotInput(world, siteTarget(world, site), 'scan'), maxSeconds, (w) => w.scanned[site.id]);
  return world.scanned[site.id];
}

export function stageShot(name, seed) {
  if (name === 'explore') {
    // Scan Sagara, then drift into the belt and mine an asteroid: ship in
    // flight, engine lit, ore coming in, log already telling a story.
    const world = new World(seed);
    world.screen = SCREEN_PLAY;
    world.started = true;
    flyAndScan(world, PLANETS[1]); // Sagara
    const rock = world.asteroids.find((a) => a.ore > 0);
    runSteps(world, () => autopilotInput(world, asteroidTarget(rock), 'mine'), 120, (w) => w.ship.ore >= 2);
    // Pull away toward Bara with the engine lit for the frame.
    runSteps(world, () => autopilotInput(world, siteTarget(world, PLANETS[2]), 'arrive'), 6);
    world.screen = SCREEN_PLAY;
    return world;
  }

  if (name === 'planet') {
    // Parked beside Bara mid-scan: scan ring, progress bar, lava world big.
    const world = new World(seed);
    world.screen = SCREEN_PLAY;
    world.started = true;
    flyAndScan(world, PLANETS[1]); // Sagara first, so the log has a story
    runSteps(world, () => autopilotInput(world, siteTarget(world, PLANETS[2]), 'scan'), 240, (w) => w.scan && w.scan.progress > 0.45);
    world.screen = SCREEN_PLAY;
    return world;
  }

  if (name === 'complete') {
    // The full tour: every site, then home to dock — the win screen.
    const world = new World(seed);
    world.screen = SCREEN_PLAY;
    world.started = true;
    // Tour until everything is charted (the autopilot refuels at home when low).
    let guard = 0;
    while (world.surveyedCount < world.allSites().length && guard < 40) {
      guard += 1;
      const leg = nextTourTarget(world);
      const want = leg.want;
      runSteps(world, () => {
        // Refresh the moving target every step: a planet's position captured
        // once is hundreds of units stale by the end of a long leg.
        const fresh = want === 'dock'
          ? stationTarget(world)
          : siteTarget(world, leg.target.site);
        return autopilotInput(world, fresh, want);
      }, 300, (w) => {
        // Docking is only "done" once the tank is actually full: stopping
        // the moment w.docked first turns true refuels ~0.4 units, then the
        // undock burn costs more than that — a death spiral of re-docks.
        if (want === 'dock') return w.docked && w.ship.fuel >= 95;
        if (want === 'scan') return w.scanned[leg.target.site.id];
        return false;
      });
      if (world.docked && world.surveyedCount >= world.allSites().length) break;
      if (world.docked) {
        // Refuelled: undock by thrusting away from the station.
        runSteps(world, () => ({ thrust: true, left: false, right: false, brake: false, scan: false, mine: false }), 2);
      }
      if (world.screen !== SCREEN_PLAY) break;
    }
    if (world.surveyedCount >= world.allSites().length && world.screen === SCREEN_PLAY) {
      runSteps(world, () => autopilotInput(world, stationTarget(world), 'dock'), 300, (w) => w.docked);
    }
    if (world.screen !== SCREEN_WIN) {
      // The autopilot should have finished; if it did not, the shot still
      // shows a real late-mission frame rather than a posed one.
      world.screen = SCREEN_PLAY;
    }
    return world;
  }

  // start: the title screen over the live system map.
  const world = new World(seed);
  world.screen = SCREEN_TITLE;
  return world;
}

export { SCREEN_TITLE, SCREEN_PLAY, SCREEN_WIN, DERELICT };
