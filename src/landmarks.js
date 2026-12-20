// World landmarks standing in the country north and south of town. The models are procedural Three.js geometry from
// OpenCityMaker by Derek Wang (MIT, see landmarks/LICENSE), copied into src/landmarks and scaled up to the game's size.
import { paEiffelFactory } from './landmarks/models/paris/pa-eiffel.ts';
import { ldBigbenFactory } from './landmarks/models/london/ld-bigben.ts';
import { nyLibertyFactory } from './landmarks/models/newyork/ny-liberty.ts';
import { syOperaFactory } from './landmarks/models/sydney/sy-opera.ts';
import { tkTowerFactory } from './landmarks/models/tokyo/tk-tower.ts';

export { ModelKit } from './landmarks/kit.ts';

// Each one takes a whole city block (cell); gen.js fills in x and z. solid: [x0, z0, x1, z1, height] boxes you cannot walk through
export const LANDMARKS = [
  // the Eiffel Tower only blocks its four feet, so you can walk under the arches
  { id: 'eiffel', name: '🗼 Eiffel Tower', cell: '6,4', scale: 10, ry: 0, build: paEiffelFactory, solid: [-1, 1].flatMap((sx) => [-1, 1].map((sz) => [sx * 5 - 1, sz * 5 - 1, sx * 5, sz * 5, 3])) },
  { id: 'tokyo', name: '🗼 Tokyo Tower', cell: '3,5', scale: 10, ry: 0, build: tkTowerFactory, solid: [[-4, -3, 3, 2, 2]] },
  { id: 'bigben', name: '🕰 Big Ben', cell: '8,6', scale: 11, ry: 0, build: ldBigbenFactory, solid: [[-3, -3, 2, 2, 17]] },
  { id: 'liberty', name: '🗽 Statue of Liberty', cell: '1,9', scale: 10, ry: Math.PI, build: nyLibertyFactory, solid: [[-5, -5, 4, 4, 5]] },
  { id: 'opera', name: '🎭 Opera House', cell: '1,2', scale: 10, ry: 0, build: syOperaFactory, solid: [[-7, -7, 6, 6, 2]] },
];
