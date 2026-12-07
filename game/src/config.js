// ARUNIKA — tuning and the star system. One file, one job: every number
// the rest of the game reads, and the definition of the seven survey sites.
export const STEP = 1 / 60;
export const WORLD_RADIUS = 2300;

// Ship.
export const SHIP_RADIUS = 11;
export const SHIP_ACCEL = 170; // world units per second squared
export const SHIP_TURN = 3.4; // radians per second
export const SHIP_MAX_SPEED = 330;
export const SHIP_DRAG = 0.1; // gentle drag, so drift is visible but controllable
export const FUEL_MAX = 100;
export const HULL_MAX = 100;
export const THRUST_DRAIN = 0.7; // fuel per second of full thrust
export const FUEL_LOW_WARN = 25;

// Survey.
export const SCAN_RANGE = 110; // past the body's own radius
export const SCAN_SECONDS = 2.0;
export const SCAN_CREDIT = 25;
export const SCAN_DATA = 10;
export const MINE_RANGE = 78;
export const MINE_SECONDS_PER_ORE = 0.8;
export const ORE_PRICE = 6; // credits per ore, sold automatically while docked
export const REFUEL_PRICE = 0.25; // credits per unit of fuel
export const REPAIR_PRICE = 0.5; // credits per point of hull
export const REFUEL_RATE = 26; // fuel per second while docked
export const REPAIR_RATE = 12; // hull per second while docked
export const DOCK_RANGE = 78;
export const DOCK_MAX_SPEED = 46;
export const WIN_BONUS = 200;

// Camera.
export const CAMERA_ZOOM = 0.62;
export const CAMERA_ZOOM_MIN = 0.3;
export const CAMERA_ZOOM_MAX = 1.5;

// The star system, in orbit order. Angles are the starting longitude;
// each body creeps around the star at its own slow period, so the map is
// alive but never rushes the player. All names, colours and blurbs are
// invented for this game.
export const STAR = { name: 'Arunika', color: '#ffd27a', glow: '#ff9d45', radius: 64 };

export const PLANETS = [
  {
    id: 'nusa', name: 'NUSA PRIME', kind: 'Homeworld', color: '#35c08d',
    deep: '#0d5c46', orbit: 430, size: 46, angle0: 0.6, period: 420,
    blurb: 'Home port. Emerald seas, green continents, and the only fuel dock in the system.',
  },
  {
    id: 'sagara', name: 'SAGARA', kind: 'Ocean world', color: '#3f8fe8',
    deep: '#123a6e', orbit: 720, size: 38, angle0: 2.4, period: 500,
    blurb: 'A world with no land at all — one endless sea, hiding reef-cities under the waves.',
  },
  {
    id: 'bara', name: 'BARA', kind: 'Lava world', color: '#ef6a2a',
    deep: '#7a1e05', orbit: 990, size: 34, angle0: 4.4, period: 580,
    blurb: 'Rivers of molten rock braid across black basalt. Something glints in the caldera.',
  },
  {
    id: 'rimba', name: 'RIMBA', kind: 'Jungle world', color: '#57b24a',
    deep: '#1d4d1a', orbit: 1260, size: 40, angle0: 1.2, period: 660,
    blurb: 'A single forest the size of a continent. The canopy hums at a frequency no one can explain.',
  },
  {
    id: 'pasir', name: 'PASIR', kind: 'Desert world', color: '#d9a441',
    deep: '#7a5410', orbit: 1530, size: 30, angle0: 5.5, period: 740,
    blurb: 'Dune seas and glass storms. Old survey beacons poke out of the sand, still blinking.',
  },
  {
    id: 'eska', name: 'ESKA', kind: 'Ice world', color: '#a8d8ea',
    deep: '#3d6f8e', orbit: 1810, size: 36, angle0: 3.3, period: 820,
    blurb: 'Frozen methane oceans under a violet sky. Warm water vents glow beneath the ice.',
  },
];

// A survey site that is not a planet: the wreck of a lost survey ship.
export const DERELICT = {
  id: 'melati', name: 'WRECK OF KRI MELATI', kind: 'Derelict', color: '#c9a86a',
  orbit: 1660, size: 15, angle0: 0.15, period: 700,
  blurb: 'The survey ship Melati vanished here in 2148. Her black box is still broadcasting.',
};

// Asteroid belt between Bara and Rimba.
export const BELT_INNER = 1075;
export const BELT_OUTER = 1185;
export const BELT_COUNT = 26;

export const SITE_COUNT = PLANETS.length + 1; // six planets + the wreck

// The mission, in the player's words.
export const MISSION =
  'Survey all 7 sites — six planets and the wreck of KRI Melati — then dock home at Nusa Prime.';
