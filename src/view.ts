import { VIEWS } from './layout.ts';
import { type Point, type Vehicle, vehiclePose } from './simulation.ts';

export interface CameraPose { x: number; z: number; y: number; distance: number; theta: number; phi: number }
export type CameraMode = 'city' | 'district' | 'follow' | 'roam';

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export class CameraView {
  desired: CameraPose = { ...VIEWS.city.target, ...VIEWS.city };
  current = { ...this.desired };
  mode: CameraMode = 'city';
  followId: number | null = null;

  constructor(readonly reduced: boolean) {
    if (!reduced) {
      this.current.theta -= 0.19;
      this.current.distance *= 1.09;
      this.current.phi += 0.036;
    }
  }

  goCity() {
    this.mode = 'city';
    this.followId = null;
    this.desired = { ...VIEWS.city.target, ...VIEWS.city };
  }

  goDistrict(point: Point, radius = 98) {
    this.mode = 'district';
    this.followId = null;
    this.desired = { ...point, ...VIEWS.district, distance: Math.max(210, radius * 2.65) };
  }

  follow(vehicle: Vehicle) {
    this.mode = 'follow';
    this.followId = vehicle.id;
    this.desired = { ...vehiclePose(vehicle), ...VIEWS.vehicle };
  }

  toggleRoam() {
    if (this.mode === 'roam') {
      this.goCity();
      return;
    }
    this.goCity();
    this.mode = 'roam';
    this.desired.distance = 490;
    this.desired.phi = 1.17;
  }

  orbit(dx: number, dy: number) {
    if (this.mode === 'roam') this.mode = 'city';
    this.desired.theta -= dx * 0.006;
    this.desired.phi = clamp(this.desired.phi - dy * 0.005, 0.42, 1.44);
  }

  zoom(factor: number) {
    this.desired.distance = clamp(this.desired.distance * factor, 38, 880);
  }

  step(dt: number, vehicles: Vehicle[]) {
    if (this.mode === 'roam') this.desired.theta += dt * (this.reduced ? 0.039 : 0.105);
    if (this.followId !== null) {
      const vehicle = vehicles[this.followId];
      if (vehicle) {
        const pose = vehiclePose(vehicle);
        this.desired.x = pose.x;
        this.desired.z = pose.z;
      }
    }
    const weight = this.reduced ? 1 : 1 - Math.exp(-dt * (this.mode === 'follow' ? 5.5 : 3.6));
    for (const key of ['x', 'z', 'y', 'distance', 'theta', 'phi'] as const) {
      this.current[key] += (this.desired[key] - this.current[key]) * weight;
    }
  }
}

export function daylight(hour: number) {
  const altitude = Math.sin((hour - 6) / 24 * Math.PI * 2);
  const x = clamp((altitude + 0.12) / 0.62, 0, 1);
  return x * x * (3 - 2 * x);
}
