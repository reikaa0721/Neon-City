import type { CityRenderer } from './renderer.ts';
import { BUILDINGS, RAIL_POINTS, VIEWS } from './layout.ts';
import { type CitySimulation, type Point, type Vehicle, DISTRICTS, GRID, NODES, signal, vehiclePose } from './simulation.ts';
import { type CameraPose, daylight } from './view.ts';

const mapMin = -300;
const mapSize = 600;
const track = [...RAIL_POINTS, RAIL_POINTS[0]];
const trackLengths = track.slice(1).map(([x, z], index) => Math.hypot(x - track[index][0], z - track[index][1]));
const trackLength = trackLengths.reduce((sum, length) => sum + length, 0);

function trainPoint(progress: number) {
  let offset = trackLength * progress;
  for (const [index, length] of trackLengths.entries()) {
    if (offset > length) {
      offset -= length;
      continue;
    }
    const a = track[index];
    const b = track[index + 1];
    return { x: a[0] + (b[0] - a[0]) * offset / length, z: a[1] + (b[1] - a[1]) * offset / length };
  }
  return { x: track[0][0], z: track[0][1] };
}

function drawBase(ctx: CanvasRenderingContext2D, day: number, detail: boolean) {
  ctx.fillStyle = day > 0.5 ? '#3b5262' : '#111b2c';
  ctx.fillRect(-300, -294, 574, 564);
  ctx.fillStyle = day > 0.5 ? '#647884' : '#26344b';
  for (const x of GRID) ctx.fillRect(x - 5, -248, 10, 496);
  for (const z of GRID) ctx.fillRect(-248, z - 5, 496, 10);
  ctx.fillStyle = day > 0.5 ? '#66727d' : '#23334b';
  for (const b of BUILDINGS) {
    ctx.fillRect(b.x - b.width / 2, b.z - b.depth / 2, b.width, b.depth);
    if (detail) {
      ctx.fillStyle = b.accent;
      ctx.globalAlpha = day > 0.5 ? 0.23 : 0.47;
      ctx.fillRect(b.x - b.width / 2, b.z - b.depth / 2, b.width, 0.8);
      ctx.globalAlpha = 1;
      ctx.fillStyle = day > 0.5 ? '#66727d' : '#23334b';
    }
  }
  ctx.strokeStyle = '#356d78';
  ctx.lineWidth = detail ? 1.6 : 3;
  ctx.beginPath();
  ctx.moveTo(274, -294);
  ctx.lineTo(274, 272);
  ctx.lineTo(-300, 272);
  ctx.stroke();
  ctx.strokeStyle = '#62e6d3';
  ctx.globalAlpha = detail ? 0.68 : 0.33;
  ctx.lineWidth = detail ? 1.5 : 2.4;
  ctx.setLineDash(detail ? [5, 4] : [9, 6]);
  ctx.beginPath();
  for (const [index, [x, z]] of track.entries()) {
    if (index === 0) ctx.moveTo(x, z);
    else ctx.lineTo(x, z);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

function drawTraffic(ctx: CanvasRenderingContext2D, simulation: CitySimulation, scale: number, detail: boolean) {
  for (const vehicle of simulation.vehicles) {
    if (!detail && vehicle.id % 3) continue;
    const { x, z, heading } = vehiclePose(vehicle);
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(-heading);
    ctx.fillStyle = vehicle.waiting ? '#fb779e' : '#' + vehicle.color.toString(16).padStart(6, '0');
    const size = detail ? Math.max(1.2, 1.2 / scale) : 3.0;
    ctx.fillRect(-size / 2, -size, size, size * 2);
    ctx.restore();
  }
  for (const train of simulation.trains) {
    const { x, z } = trainPoint(train.progress);
    ctx.fillStyle = '#abfff0';
    ctx.beginPath();
    ctx.arc(x, z, detail ? 4 : 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function renderMinimap(canvas: HTMLCanvasElement, simulation: CitySimulation, camera: CameraPose, active: string) {
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;
  const scale = Math.min(width, height) / mapSize;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0c1421';
  ctx.fillRect(0, 0, width, height);
  ctx.setTransform(scale, 0, 0, scale, width / 2, height / 2);
  drawBase(ctx, 0, false);
  drawTraffic(ctx, simulation, scale, false);

  for (const district of DISTRICTS) {
    ctx.save();
    ctx.translate(district.x, district.z);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = district.color;
    ctx.globalAlpha = district.id === active ? 1 : 0.62;
    ctx.fillRect(-8, -8, 16, 16);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(camera.x, camera.z);
  ctx.rotate(camera.theta);
  ctx.fillStyle = '#83ffe523';
  ctx.strokeStyle = '#83ffe5be';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, 13);
  ctx.lineTo(-28, -38);
  ctx.lineTo(28, -38);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function mapClick(canvas: HTMLCanvasElement, clientX: number, clientY: number): Point {
  const bounds = canvas.getBoundingClientRect();
  const scale = Math.min(bounds.width, bounds.height) / mapSize;
  const x = (clientX - bounds.left - bounds.width / 2) / scale;
  const z = (clientY - bounds.top - bounds.height / 2) / scale;
  return { x: Math.max(mapMin, Math.min(-mapMin, x)), z: Math.max(mapMin, Math.min(-mapMin, z)) };
}

export function createMapRenderer(canvas: HTMLCanvasElement): CityRenderer {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable');
  let width = 1;
  let height = 1;
  let pixelRatio = 1;
  let lastPose: CameraPose | null = null;
  let scale = 1;
  let frame = 0;

  return {
    mode: '2d',
    resize(w, h) {
      width = w;
      height = h;
      pixelRatio = Math.min(devicePixelRatio, 1.5);
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
    },
    render(sim, pose) {
      lastPose = pose;
      const day = daylight(sim.hour);
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      ctx.fillStyle = day > 0.5 ? '#263e54' : '#10182b';
      ctx.fillRect(0, 0, width, height);
      scale = Math.min(width, height) * 0.9 / pose.distance;
      ctx.translate(width / 2, height / 2);
      ctx.scale(scale, scale);
      ctx.rotate(pose.theta - VIEWS.city.theta);
      ctx.translate(-pose.x, -pose.z);
      drawBase(ctx, day, true);
      drawTraffic(ctx, sim, scale, true);
      if (scale > 0.9) {
        for (const node of NODES) {
          ctx.fillStyle = signal(node, sim.elapsed) === 'all-red' ? '#ff7090' : '#73ffcf';
          ctx.fillRect(node.x + 7, node.z + 7, 2.3, 2.3);
        }
      }
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      ctx.fillStyle = `rgba(166,180,204,${sim.climate.fog * 0.27})`;
      ctx.fillRect(0, 0, width, height);
      if (sim.climate.rain > 0.08) {
        ctx.strokeStyle = `rgba(142,187,227,${sim.climate.rain * 0.23})`;
        ctx.beginPath();
        for (let i = 0; i < 75; i++) {
          const x = (i * 139.91 + sim.elapsed * 26) % width;
          const y = (i * 87.63 + sim.elapsed * 135) % height;
          ctx.moveTo(x, y);
          ctx.lineTo(x - 2, y + 13);
        }
        ctx.stroke();
      }
      frame++;
      if (frame % 8 === 1) canvas.dataset.frame = String(frame);
    },
    pick(x, y, sim) {
      if (!lastPose) return null;
      const angle = VIEWS.city.theta - lastPose.theta;
      const dx = (x - width / 2) / scale;
      const dz = (y - height / 2) / scale;
      const worldX = lastPose.x + dx * Math.cos(angle) - dz * Math.sin(angle);
      const worldZ = lastPose.z + dx * Math.sin(angle) + dz * Math.cos(angle);
      let choice: Vehicle | null = null;
      let closest = 15 / scale;
      for (const vehicle of sim.vehicles) {
        const pose = vehiclePose(vehicle);
        const gap = Math.hypot(pose.x - worldX, pose.z - worldZ);
        if (gap < closest) {
          closest = gap;
          choice = vehicle;
        }
      }
      return choice;
    },
  };
}
