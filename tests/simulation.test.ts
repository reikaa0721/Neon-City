import { deepEqual, equal, ok } from 'node:assert/strict';
import test from 'node:test';
import { BLOCK, CitySimulation, NODES, STATIONS, clockLabel, signal, vehiclePose } from '../src/simulation.ts';

function elapse(simulation: CitySimulation, seconds: number) {
  for (let i = 0; i < seconds * 4; i++) simulation.advance(0.25);
}

test('road edges are reciprocal and vehicle poses stay on the city grid', () => {
  for (const node of NODES) {
    for (const id of node.neighbors) {
      const neighbor = NODES[id];
      ok(neighbor.neighbors.includes(node.id));
      equal(Math.abs(node.x - neighbor.x) + Math.abs(node.z - neighbor.z), BLOCK);
    }
  }
  const simulation = new CitySimulation();
  const replay = new CitySimulation();
  elapse(simulation, 22);
  elapse(replay, 22);
  deepEqual(simulation.vehicles, replay.vehicles);
  for (const vehicle of simulation.vehicles) {
    ok(NODES[vehicle.from].neighbors.includes(vehicle.to));
    const pose = vehiclePose(vehicle);
    ok(Math.abs(pose.x) < 250 && Math.abs(pose.z) < 250);
  }
});

test('red signals queue cars at a safe gap and greens release the queue', () => {
  const simulation = new CitySimulation(2094, 2);
  simulation.elapsed = 10.5;
  equal(signal(NODES[9], simulation.elapsed), 'z');
  Object.assign(simulation.vehicles[0], { from: 8, to: 9, distance: 55, speed: 9, turnFrom: null });
  Object.assign(simulation.vehicles[1], { from: 8, to: 9, distance: 44, speed: 9, turnFrom: null });
  elapse(simulation, 5);
  const [lead, follower] = simulation.vehicles;
  equal(lead.from, 8);
  equal(follower.from, 8);
  ok(lead.distance <= BLOCK - 9);
  ok(lead.distance - follower.distance >= 6.19);
  ok(lead.waiting && follower.waiting);
  elapse(simulation, 19);
  ok(lead.from !== 8 || lead.to !== 9);
  ok(follower.from !== 8 || follower.to !== 9);
});

test('a train reaches a station, dwells and continues', () => {
  const simulation = new CitySimulation();
  const train = simulation.trains[0];
  for (let i = 0; i < 240 && train.dwell === 0; i++) simulation.advance(0.1);
  equal(train.progress, STATIONS[0]);
  ok(train.dwell > 5);
  elapse(simulation, 3);
  equal(train.progress, STATIONS[0]);
  elapse(simulation, 4);
  ok(train.progress > STATIONS[0]);
});

test('the clock crosses midnight and simulation time respects playback controls', () => {
  const simulation = new CitySimulation();
  simulation.setHour(23 + 59 / 60);
  elapse(simulation, 1);
  equal(clockLabel(simulation.hour), '00:01');
  const before = JSON.stringify(simulation.vehicles);
  simulation.paused = true;
  elapse(simulation, 5);
  equal(simulation.elapsed.toFixed(3), '1.000');
  equal(JSON.stringify(simulation.vehicles), before);
  simulation.paused = false;
  simulation.speed = 4;
  elapse(simulation, 2);
  equal(simulation.elapsed.toFixed(3), '9.000');
});

test('slow render frames preserve elapsed simulation time without unbounded catch-up', () => {
  const simulation = new CitySimulation(2094, 0);
  simulation.advance(0.8);
  equal(simulation.elapsed.toFixed(2), '0.80');
  simulation.advance(5);
  equal(simulation.elapsed.toFixed(2), '1.80');
});

test('weather overrides transition on the simulation clock and can return to automatic', () => {
  const simulation = new CitySimulation();
  equal(simulation.weather, 'rain');
  simulation.setWeather('clear');
  elapse(simulation, 1);
  ok(simulation.climate.rain > 0.25 && simulation.climate.rain < 0.75);
  elapse(simulation, 6);
  ok(simulation.climate.rain < 0.01);
  simulation.setWeather(null);
  equal(simulation.weather, 'rain');
  simulation.speed = 4;
  elapse(simulation, 21);
  equal(simulation.weather, 'clear');
  simulation.paused = true;
  simulation.setWeather('fog');
  equal(simulation.climate.fog, 1);
});
