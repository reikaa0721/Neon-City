export type Weather = 'clear' | 'fog' | 'rain';
export type Axis = 'x' | 'z';
export interface Point { x: number; z: number }
export interface CityNode extends Point {
  id: number;
  column: number;
  row: number;
  neighbors: number[];
}
export interface Vehicle {
  id: number;
  from: number;
  to: number;
  distance: number;
  speed: number;
  cruise: number;
  color: number;
  waiting: boolean;
  turnFrom: number | null;
}
export interface Train { id: number; progress: number; dwell: number; station: number }
export interface District extends Point {
  id: string;
  name: string;
  english: string;
  description: string;
  color: string;
  radius: number;
}

export const GRID = [-238, -170, -102, -34, 34, 102, 170, 238];
export const BLOCK = 68;
export const ROAD_WIDTH = 15;
export const LANE_OFFSET = 3.6;
export const DAY_SECONDS = 720;
export const STEP = 1 / 30;
export const START_HOUR = 21 + 37 / 60;
export const VEHICLE_COUNT = 154;
export const TRAIN_LENGTH = 1940;
export const STATIONS = [0.145, 0.445, 0.73, 0.92];
export const WEATHERS: Record<Weather, string> = { clear: '晴朗', fog: '薄雾', rain: '降雨' };
const automaticWeather: Weather[] = ['rain', 'clear', 'fog', 'clear'];
const palette = [0x63faff, 0x8bb0f8, 0xff467e, 0xf2b46c, 0xe2ecff, 0x8cecc4];
const weatherWeights: Record<Weather, [number, number, number]> = {
  clear: [0, 0, 0], fog: [0, 1, 0.23], rain: [1, 0.34, 1],
};

export const DISTRICTS: District[] = [
  { id: '01', name: '霓虹中枢', english: 'NEON CORE', x: -22, z: 20, radius: 120, color: '#6cf6dc', description: '天穹塔和中央车站所在的商业核心。全城最密集的霓虹照明与夜间交通汇集于此。' },
  { id: '02', name: '零号港湾', english: 'ZERO HARBOR', x: 184, z: 18, radius: 82, color: '#76bfff', description: '靠近东侧防波堤的滨水街区。高架列车沿岸运行，灯光在水面上延伸。' },
  { id: '03', name: '铸造区', english: 'THE FOUNDRY', x: -157, z: -125, radius: 86, color: '#ff8cac', description: '低层厂房、储罐与能源塔组成的工业街区，连接城市西北侧货运道路。' },
];

export function randomGenerator(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), seed | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export const NODES: CityNode[] = GRID.flatMap((z, row) => GRID.map((x, column) => {
  const id = row * GRID.length + column;
  const neighbors = [
    column > 0 ? id - 1 : -1,
    column < GRID.length - 1 ? id + 1 : -1,
    row > 0 ? id - GRID.length : -1,
    row < GRID.length - 1 ? id + GRID.length : -1,
  ].filter((neighbor) => neighbor >= 0);
  return { x, z, id, column, row, neighbors };
}));

export function signal(node: CityNode, seconds: number): Axis | 'all-red' {
  const phase = (seconds + node.column * 1.7 + node.row * 2.9) % 28;
  if (phase < 12) return 'x';
  if (phase >= 14 && phase < 26) return 'z';
  return 'all-red';
}

function axis(from: CityNode, to: CityNode): Axis {
  return from.x === to.x ? 'z' : 'x';
}

export function vehiclePose(vehicle: Vehicle) {
  const from = NODES[vehicle.from];
  const to = NODES[vehicle.to];
  const dx = (to.x - from.x) / BLOCK;
  const dz = (to.z - from.z) / BLOCK;
  const endX = from.x + dx * vehicle.distance - dz * LANE_OFFSET;
  const endZ = from.z + dz * vehicle.distance + dx * LANE_OFFSET;
  let heading = Math.atan2(dx, dz);
  if (vehicle.turnFrom === null || vehicle.distance >= 12) return { x: endX, z: endZ, heading };

  // Blend lane offsets and orientation across the junction after a turn.
  const previous = NODES[vehicle.turnFrom];
  const previousX = (from.x - previous.x) / BLOCK;
  const previousZ = (from.z - previous.z) / BLOCK;
  const blend = Math.min(1, vehicle.distance / 12);
  const eased = blend * blend * (3 - 2 * blend);
  const entryHeading = Math.atan2(previousX, previousZ);
  const angle = Math.atan2(Math.sin(heading - entryHeading), Math.cos(heading - entryHeading));
  heading = entryHeading + angle * eased;
  return {
    x: from.x + dx * vehicle.distance - (previousZ + (dz - previousZ) * eased) * LANE_OFFSET,
    z: from.z + dz * vehicle.distance + (previousX + (dx - previousX) * eased) * LANE_OFFSET,
    heading,
  };
}

export function clockLabel(hour: number) {
  const minutes = Math.floor(hour * 60 + 0.000001) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export class CitySimulation {
  private random;
  private accumulator = 0;
  readonly vehicles: Vehicle[] = [];
  readonly trains: Train[] = [];
  elapsed = 0;
  hour = START_HOUR;
  speed = 1;
  paused = false;
  override: Weather | null = null;
  climate = { rain: 1, fog: 0.34, wet: 1 };
  moving = VEHICLE_COUNT;

  constructor(seed = 2094, vehicleCount = VEHICLE_COUNT) {
    this.random = randomGenerator(seed);
    const directedEdges = NODES.flatMap((node) => node.neighbors.map((to) => ({ from: node.id, to })));
    for (let index = directedEdges.length - 1; index > 0; index--) {
      const other = Math.floor(this.random() * (index + 1));
      [directedEdges[index], directedEdges[other]] = [directedEdges[other], directedEdges[index]];
    }
    const count = Math.min(vehicleCount, directedEdges.length);
    for (let id = 0; id < count; id++) {
      const edge = directedEdges[id];
      this.vehicles.push({
        id, ...edge, distance: 10 + this.random() * 43, speed: 10,
        cruise: 10 + this.random() * 8, color: palette[id % palette.length],
        waiting: false, turnFrom: null,
      });
    }
    this.moving = count;
    this.trains.push(
      { id: 0, progress: 0.054, dwell: 0, station: 0 },
      { id: 1, progress: 0.53, dwell: 0, station: 2 },
    );
  }

  get weather(): Weather {
    return this.override ?? automaticWeather[Math.floor(this.elapsed / 90) % automaticWeather.length];
  }

  setHour(hour: number) {
    if (Number.isFinite(hour)) this.hour = ((hour % 24) + 24) % 24;
  }

  setWeather(override: Weather | null) {
    this.override = override;
    if (this.paused) {
      const [rain, fog, wet] = weatherWeights[this.weather];
      this.climate = { rain, fog, wet };
    }
  }

  advance(seconds: number) {
    if (this.paused) return;
    // Slow renderers may deliver frames several hundred milliseconds apart.
    // Bound catch-up work after a long gap while preserving normal playback speed.
    this.accumulator += Math.min(seconds, 1) * this.speed;
    while (this.accumulator >= STEP - 1e-8) {
      this.step();
      this.accumulator -= STEP;
    }
  }

  private step() {
    this.elapsed += STEP;
    this.hour = (this.hour + STEP * 24 / DAY_SECONDS) % 24;
    const [rain, fog, wet] = weatherWeights[this.weather];
    this.climate.rain += (rain - this.climate.rain) * STEP * 0.9;
    this.climate.fog += (fog - this.climate.fog) * STEP * 0.65;
    this.climate.wet += (wet - this.climate.wet) * STEP * (wet > this.climate.wet ? 0.45 : 0.18);
    this.moveVehicles();
    this.moveTrains();
  }

  private moveVehicles() {
    const lanes = new Map<number, Vehicle[]>();
    for (const vehicle of this.vehicles) {
      const key = vehicle.from * NODES.length + vehicle.to;
      const lane = lanes.get(key);
      if (lane) lane.push(vehicle);
      else lanes.set(key, [vehicle]);
    }

    for (const lane of lanes.values()) lane.sort((a, b) => b.distance - a.distance);

    let moving = 0;
    for (const lane of [...lanes.values()].map((lane) => lane.slice())) {
      for (const [index, vehicle] of lane.entries()) {
        const from = NODES[vehicle.from];
        const to = NODES[vehicle.to];
        const leader = lane[index - 1];
        const atIntersection = vehicle.distance > BLOCK - 9;
        const allowed = atIntersection || signal(to, this.elapsed) === axis(from, to);
        const end = allowed ? BLOCK : BLOCK - 9;
        const gap = leader?.from === vehicle.from && leader.to === vehicle.to
          ? Math.min(end, leader.distance - 6.2)
          : end;
        const available = Math.max(0, gap - vehicle.distance);
        const target = Math.min(vehicle.cruise, Math.sqrt(2 * 10 * available));
        const acceleration = target > vehicle.speed ? 5 : 18;
        vehicle.speed += Math.sign(target - vehicle.speed) * Math.min(Math.abs(target - vehicle.speed), acceleration * STEP);
        vehicle.distance += Math.min(available, vehicle.speed * STEP);
        vehicle.waiting = vehicle.speed < 0.6;
        if (!vehicle.waiting) moving++;

        if (allowed && vehicle.distance > BLOCK - 0.08) {
          const next = this.chooseNext(vehicle, lanes);
          if (next === null) continue;
          vehicle.turnFrom = vehicle.from;
          vehicle.from = to.id;
          vehicle.to = next;
          vehicle.distance = 0;
          const outgoingKey = to.id * NODES.length + next;
          const outgoing = lanes.get(outgoingKey) ?? [];
          // Reserve the entry for other vehicles processed during this fixed step.
          if (!outgoing.length) lanes.set(outgoingKey, outgoing);
          outgoing.push(vehicle);
        }
      }
    }
    this.moving = moving;
  }

  private chooseNext(vehicle: Vehicle, lanes: Map<number, Vehicle[]>) {
    const from = NODES[vehicle.from];
    const node = NODES[vehicle.to];
    const dx = (node.x - from.x) / BLOCK;
    const dz = (node.z - from.z) / BLOCK;
    // Straight and right-turn routes avoid crossing the opposite green lane.
    const options = node.neighbors.filter((candidate) => {
      const next = NODES[candidate];
      return candidate !== from.id && dx * (next.z - node.z) - dz * (next.x - node.x) >= 0;
    });
    const routes = options.length ? options : node.neighbors.filter((candidate) => candidate !== from.id);
    const open = routes.filter((candidate) => {
      const lane = lanes.get(node.id * NODES.length + candidate);
      return !lane?.some((car) => car !== vehicle && car.from === node.id && car.to === candidate && car.distance < 8);
    });
    return open.length ? open[Math.floor(this.random() * open.length)] : null;
  }

  private moveTrains() {
    for (const train of this.trains) {
      if (train.dwell > 0) {
        train.dwell = Math.max(0, train.dwell - STEP);
        continue;
      }
      const stop = STATIONS[train.station];
      const remaining = (stop - train.progress + 1) % 1;
      const speed = Math.min(32, Math.max(4, Math.sqrt(remaining * TRAIN_LENGTH * 16)));
      const advance = speed * STEP / TRAIN_LENGTH;
      if (remaining <= advance) {
        train.progress = stop;
        train.dwell = 5.5;
        train.station = (train.station + 1) % STATIONS.length;
      } else {
        train.progress = (train.progress + advance) % 1;
      }
    }
  }
}
