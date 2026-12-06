import * as T from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { type CitySimulation, type Vehicle, randomGenerator, signal, NODES, vehiclePose } from './simulation.ts';
import { type CameraPose, daylight } from './view.ts';
import { createWorld } from './world.ts';

export interface CityRenderer {
  readonly mode: '3d' | '2d';
  resize(width: number, height: number): void;
  render(simulation: CitySimulation, camera: CameraPose): void;
  pick(x: number, y: number, simulation: CitySimulation): Vehicle | null;
}

const box = new T.BoxGeometry(1, 1, 1);
const electric = (hex: string, level: number) => new T.Color(hex).multiplyScalar(level);
const basic = (hex: string, level: number) => new T.MeshBasicMaterial({ color: electric(hex, level), toneMapped: false });
const ambientSurface = new T.MeshStandardMaterial({ color: '#536277', metalness: 0.53, roughness: 0.43 });

function sky(scene: T.Scene) {
  const uniforms = { daylight: { value: 0 }, time: { value: 0 }, fog: { value: 0.3 }, hour: { value: 21.6 } };
  const mesh = new T.Mesh(new T.SphereGeometry(1900, 32, 20), new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 direction;
      uniform float daylight;
      uniform float time;
      uniform float fog;
      uniform float hour;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3. - 2. * f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      void main() {
        vec3 dir = normalize(direction);
        float up = max(0., dir.y);
        float horizon = exp(-abs(dir.y + .027) * 7.0);
        float pink = pow(max(0., dot(dir, normalize(vec3(-.98,.03,-.87)))),7.);
        float blue = pow(max(0., dot(dir, normalize(vec3(.28,.04,-.96)))),9.);
        float clouds = noise(vec2(atan(dir.z,dir.x) * 9. + time * .002, dir.y * 31.)) * .55
          + noise(vec2(atan(dir.z,dir.x) * 22. + time * .003, dir.y * 76.)) * .25;
        float cloudMask = smoothstep(.25,.74,clouds) * exp(-abs(dir.y - .13) * 2.6);
        vec3 night = mix(vec3(.023,.029,.063),vec3(.082,.071,.15),horizon);
        night += horizon * (pink * vec3(.21,.055,.17) + blue * vec3(.027,.084,.169));
        night += cloudMask * vec3(.048,.045,.096);
        vec3 noon = mix(vec3(.15,.31,.54),vec3(.58,.49,.43),horizon) + cloudMask * vec3(.19,.17,.16);
        float dusk = exp(-pow((hour - 18.5) / 1.35, 2.)) + exp(-pow((hour - 5.8) / 1.1, 2.));
        night += dusk * horizon * vec3(.49,.125,.067);
        vec3 result = mix(night, noon, daylight);
        result = mix(result, vec3(.107,.123,.163), fog * .39 * horizon);
        float stars = step(.9987, hash(floor(vec2(atan(dir.z,dir.x), dir.y) * 405.)));
        result += stars * up * (1.-daylight) * (1.-fog) * .19;
        gl_FragColor = vec4(result, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  scene.add(mesh);
  return { mesh, uniforms };
}

function rainLayer(scene: T.Scene, count: number) {
  const random = randomGenerator(99255);
  const positions = new Float32Array(count * 6);
  const drops = Array.from({ length: count }, () => ({
    x: (random() - 0.5) * 780,
    y: random() * 256,
    z: (random() - 0.5) * 780,
    speed: 45 + random() * 55,
    length: 2.2 + random() * 5.5,
  }));
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3).setUsage(T.DynamicDrawUsage));
  const material = new T.LineBasicMaterial({
    color: '#a2c8ef', transparent: true, opacity: 0.36, depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const lines = new T.LineSegments(geometry, material);
  lines.frustumCulled = false;
  scene.add(lines);
  return (elapsed: number, strength: number, x: number, z: number) => {
    lines.visible = strength > 0.025 && count > 0;
    if (!lines.visible) return;
    lines.position.set(x * 0.46, 0, z * 0.46);
    material.opacity = strength * 0.44;
    geometry.setDrawRange(0, Math.floor(count * Math.min(1, strength + 0.15)) * 2);
    for (let i = 0; i < drops.length; i++) {
      const drop = drops[i];
      const height = ((drop.y - elapsed * drop.speed) % 256 + 256) % 256;
      const wind = (256 - height) * 0.22;
      positions.set([
        drop.x + wind, height, drop.z, drop.x + wind - drop.length * 0.24,
        height + drop.length, drop.z - 0.45,
      ], i * 6);
    }
    geometry.attributes.position.needsUpdate = true;
  };
}

function trainCar(scene: T.Scene, lead: boolean) {
  const car = new T.Group();
  const light = basic('#89fff2', 2.5);
  const red = basic('#ff5890', 2.8);
  const glass = basic('#a4dafa', 1.7);
  const add = (w: number, h: number, d: number, x: number, y: number, z: number, material: T.Material) => {
    const mesh = new T.Mesh(box, material);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    car.add(mesh);
  };
  add(4.08, 2.78, 8.0, 0, 1.45, 0, ambientSurface);
  add(3.84, 0.5, 7.62, 0, 3.0, 0, ambientSurface);
  add(4.17, 0.22, 7.85, 0, 0.69, 0, light);
  for (const side of [-1, 1]) {
    for (const z of [-2.8, -1.0, 1.0, 2.8]) add(0.09, 0.85, 1.15, side * 2.07, 2.05, z, glass);
    add(0.1, 0.24, 7.3, side * 2.1, 2.6, 0, light);
  }
  if (lead) {
    for (const x of [-1.4, 1.4]) add(0.62, 0.47, 0.13, x, 1.0, 4.1, light);
    add(2.7, 0.9, 0.15, 0, 2.1, 4.09, glass);
  } else {
    for (const x of [-1.4, 1.4]) add(0.51, 0.4, 0.17, x, 1.02, -4.1, red);
  }
  scene.add(car);
  return car;
}

function cars(scene: T.Scene, count: number) {
  const instances = (material: T.Material, total: number) => {
    const mesh = new T.InstancedMesh(box, material, total);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };
  const body = instances(new T.MeshStandardMaterial({ color: 'white', metalness: 0.54, roughness: 0.42 }), count);
  const windshield = instances(new T.MeshStandardMaterial({ color: '#293955', metalness: 0.61, roughness: 0.21 }), count);
  const head = instances(basic('#b4efff', 2.9), count * 2);
  const tail = instances(new T.MeshBasicMaterial({ color: 'white', toneMapped: false }), count * 2);
  return { body, windshield, head, tail };
}

export function createRenderer(canvas: HTMLCanvasElement, simulation: CitySimulation, reduced: boolean): CityRenderer {
  const context = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!context) throw new Error('WebGL 2 is unavailable');
  const compact = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
  const software = context.getExtension('WEBGL_debug_renderer_info');
  const rendererName = software ? String(context.getParameter(software.UNMASKED_RENDERER_WEBGL)) : '';
  const softwareGpu = /swiftshader|llvmpipe/i.test(rendererName);
  const renderer = new T.WebGLRenderer({ canvas, context, antialias: false });
  renderer.setClearColor('#111724');
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.28;
  const scene = new T.Scene();
  const fogColor = new T.Color('#252a49');
  scene.fog = new T.FogExp2(fogColor, 0.00135);
  const camera = new T.PerspectiveCamera(44, 1, 0.5, 2450);
  const atmosphere = sky(scene);
  const hemisphere = new T.HemisphereLight('#b9c9fa', '#4d4168', 1.37);
  scene.add(hemisphere);
  const sun = new T.DirectionalLight('#91b8ed', 1.25);
  sun.position.set(-250, 390, -110);
  scene.add(sun);
  const rim = new T.DirectionalLight('#fa70d0', 0.48);
  rim.position.set(-210, 80, 180);
  scene.add(rim);

  const lightPools = (softwareGpu ? [] : [
    { color: '#f658a5', x: 57, z: 63, y: 43, intensity: 1550 },
    { color: '#46d5ff', x: 153, z: 117, y: 22, intensity: 1750 },
    { color: '#4deed9', x: -24, z: 48, y: 38, intensity: 1850 },
  ]).map(({ color, x, y, z, intensity }) => {
    const light = new T.PointLight(color, intensity, 111, 2);
    light.position.set(x, y, z);
    scene.add(light);
    return { light, intensity };
  });

  const world = createWorld(scene, compact || softwareGpu);
  const precipitation = rainLayer(scene, reduced ? 0 : compact ? 600 : 1350);
  const fleet = cars(scene, simulation.vehicles.length);
  const trains = simulation.trains.map(() => [trainCar(scene, true), trainCar(scene, false), trainCar(scene, false)]);
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new T.Vector2(1, 1), compact ? 0.61 : 0.71, 0.51, 0.79);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const carDummy = new T.Object3D();
  const tint = new T.Color();
  const green = electric('#66ffca', 2.25);
  const red = electric('#ff4775', 2.05);
  const brake = electric('#ff4c68', 3.1);
  const tail = electric('#ff5379', 1.65);
  const nightFog = new T.Color('#262b4b');
  const dayFog = new T.Color('#7c8391');
  const grayFog = new T.Color('#66647e');
  const nightSun = new T.Color('#9bb6ef');
  const daySun = new T.Color('#ffdfb3');
  let width = 1;
  let height = 1;
  let signalTime = -1;
  let frameN = 0;
  let lastPaint = -100;
  let gpuFrame: WebGLSync | null = null;
  const paintInterval = softwareGpu ? 42 : compact ? 26 : 14;

  for (const vehicle of simulation.vehicles) {
    fleet.body.setColorAt(vehicle.id, tint.set(vehicle.color).lerp(new T.Color('#384456'), 0.44));
  }

  function setPart(mesh: T.InstancedMesh, index: number, heading: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    carDummy.position.set(x, y, z);
    carDummy.rotation.set(0, heading, 0);
    carDummy.scale.set(w, h, d);
    carDummy.updateMatrix();
    mesh.setMatrixAt(index, carDummy.matrix);
  }

  function updateVehicles(sim: CitySimulation) {
    for (const vehicle of sim.vehicles) {
      const { x, z, heading } = vehiclePose(vehicle);
      const dx = Math.sin(heading);
      const dz = Math.cos(heading);
      setPart(fleet.body, vehicle.id, heading, x, 0.8, z, 1.88, 0.86, 4.0);
      setPart(fleet.windshield, vehicle.id, heading, x - dx * 0.2, 1.41, z - dz * 0.2, 1.68, 0.61, 1.98);
      for (let part = 0; part < 2; part++) {
        const side = part === 0 ? -0.64 : 0.64;
        const index = vehicle.id * 2 + part;
        setPart(fleet.head, index, heading, x + dx * 2.04 + dz * side, 0.87, z + dz * 2.04 - dx * side, 0.51, 0.29, 0.19);
        setPart(fleet.tail, index, heading, x - dx * 2.04 + dz * side, 0.87, z - dz * 2.04 - dx * side, 0.49, 0.29, 0.19);
        fleet.tail.setColorAt(index, vehicle.waiting ? brake : tail);
      }
    }
    for (const mesh of Object.values(fleet)) mesh.instanceMatrix.needsUpdate = true;
    if (fleet.tail.instanceColor) fleet.tail.instanceColor.needsUpdate = true;

    for (const train of sim.trains) {
      for (const [index, car] of trains[train.id].entries()) {
        const offset = (train.progress - index * 9.15 / world.rail.getLength() + 1) % 1;
        const point = world.rail.getPointAt(offset);
        const dir = world.rail.getTangentAt(offset);
        car.position.copy(point);
        car.rotation.y = Math.atan2(dir.x, dir.z);
      }
    }
  }

  return {
    mode: '3d',
    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      camera.aspect = width / height;
      camera.fov = width / height < 1 ? 56 : 42;
      camera.updateProjectionMatrix();
      const pixelRatio = Math.min(devicePixelRatio, compact ? 1.25 : 1.65, softwareGpu ? 0.66 : 2);
      const limit = softwareGpu ? 400_000 : compact ? 1_120_000 : 2_350_000;
      const ratio = Math.min(pixelRatio, Math.sqrt(limit / (width * height)));
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      composer.setPixelRatio(ratio);
      composer.setSize(width, height);
      if (softwareGpu || compact) bloom.setSize(Math.floor(width * ratio * 0.62), Math.floor(height * ratio * 0.62));
    },
    render(sim, pose) {
      const now = performance.now();
      if (now - lastPaint < paintInterval) return;
      if (gpuFrame) {
        if (context.clientWaitSync(gpuFrame, 0, 0) === context.TIMEOUT_EXPIRED) return;
        context.deleteSync(gpuFrame);
        gpuFrame = null;
      }
      lastPaint = now;
      const radius = pose.distance * (camera.aspect < 0.83 ? 1.15 : 1);
      const orbit = radius * Math.sin(pose.phi);
      camera.position.set(pose.x + orbit * Math.sin(pose.theta), pose.y + radius * Math.cos(pose.phi), pose.z + orbit * Math.cos(pose.theta));
      camera.lookAt(pose.x, pose.y, pose.z);
      camera.updateMatrixWorld();

      const day = daylight(sim.hour);
      const { fog, rain, wet } = sim.climate;
      atmosphere.mesh.position.copy(camera.position);
      atmosphere.uniforms.daylight.value = day;
      atmosphere.uniforms.time.value = sim.elapsed;
      atmosphere.uniforms.fog.value = fog;
      atmosphere.uniforms.hour.value = sim.hour;
      (scene.fog as T.FogExp2).density = 0.00089 + fog * 0.00185;
      scene.fog!.color.copy(nightFog).lerp(dayFog, day).lerp(grayFog, fog * 0.37);
      sun.color.copy(nightSun).lerp(daySun, day);
      sun.intensity = 0.93 + day * 2.08 - fog * 0.17;
      hemisphere.intensity = 1.25 + day * 0.70;
      rim.intensity = (1 - day) * 0.62;
      for (const { light, intensity } of lightPools) light.intensity = intensity * (1 - day * 0.91);
      bloom.strength = (compact ? 0.62 : 0.75) - 0.32 * day;
      world.waterUniforms.time.value = sim.elapsed;
      world.waterUniforms.day.value = day;
      world.waterUniforms.rain.value = rain;
      world.roadMaterial.roughness = 0.81 - wet * 0.53;
      precipitation(sim.elapsed, rain, pose.x, pose.z);

      if (Math.floor(sim.elapsed * 4) !== signalTime) {
        signalTime = Math.floor(sim.elapsed * 4);
        world.signalLocations.forEach(({ id, rotated }, index) => {
          const value = signal(NODES[id], sim.elapsed);
          world.signals.setColorAt(index, value === (rotated ? 'x' : 'z') ? green : red);
        });
        if (world.signals.instanceColor) world.signals.instanceColor.needsUpdate = true;
      }
      updateVehicles(sim);
      frameN++;
      if (frameN % 8 === 1) canvas.dataset.frame = String(frameN);
      composer.render();
      if (softwareGpu) {
        gpuFrame = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
        context.flush();
      }
    },
    pick(x, y, sim) {
      const point = new T.Vector3();
      let best: Vehicle | null = null;
      let distance = compact ? 23 : 16;
      for (const vehicle of sim.vehicles) {
        const pose = vehiclePose(vehicle);
        point.set(pose.x, 1.25, pose.z).project(camera);
        if (point.z < -1 || point.z > 1) continue;
        const delta = Math.hypot(x - (point.x + 1) * width / 2, y - (1 - point.y) * height / 2);
        if (delta < distance) {
          distance = delta;
          best = vehicle;
        }
      }
      return best;
    },
  };
}
