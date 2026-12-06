import { GRID, randomGenerator } from './simulation.ts';

export interface Building {
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  tone: string;
  accent: string;
  industrial: boolean;
}

const palettes = [
  ['#354059', '#58cbdc'],
  ['#3d3149', '#f09d56'],
  ['#303046', '#ee68ba'],
  ['#253749', '#86f1fa'],
  ['#353652', '#b290ff'],
  ['#34354c', '#b8c6ff'],
];

export const BUILDINGS: Building[] = (() => {
  const random = randomGenerator(314246);
  const buildings: Building[] = [];
  for (let row = 0; row < GRID.length - 1; row++) {
    for (let column = 0; column < GRID.length - 1; column++) {
      for (const [ox, oz] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) {
        const x = GRID[column] + 34 + ox + (random() - 0.5) * 3.5;
        const z = GRID[row] + 34 + oz + (random() - 0.5) * 3.5;
        if (Math.abs(x) < 28 && Math.abs(z) < 27) continue;
        if (column === 6 && row >= 4 && (ox > 0 || random() < 0.22)) continue;
        const industrial = x < -95 && z < -70;
        const centrality = Math.exp(-((x + 15) ** 2 + (z + 24) ** 2) / 19000);
        const height = industrial
          ? 9 + random() * 21 + (random() > 0.86 ? 24 : 0)
          : 14 + random() * 32 + centrality * (12 + random() ** 1.7 * 128);
        const [tone, accent] = palettes[Math.floor(random() * palettes.length)];
        buildings.push({
          x, z, width: 12 + random() * 9, depth: 12 + random() * 9,
          height: z > 178 ? height * 0.60 : height, tone, accent, industrial,
        });
      }
    }
  }
  return buildings;
})();

export const RAIL_POINTS = [
  [-258, 102], [-215, 102], [-128, 102], [-47, 102], [49, 102], [138, 102], [233, 102],
  [261, 82], [267, 22], [267, -63], [267, -139], [245, -206], [173, -229],
  [87, -235], [-4, -235], [-97, -235], [-193, -235], [-259, -216], [-282, -151],
  [-282, -54], [-282, 35], [-279, 81],
] as const;

export const VIEWS = {
  city: { target: { x: 0, z: -28 }, distance: 514, theta: 0.73, phi: 1.24, y: 53 },
  district: { distance: 268, theta: 0.70, phi: 1.14, y: 34 },
  vehicle: { distance: 75, theta: 0.69, phi: 1.10, y: 8 },
};
