import * as T from 'three';
import { BUILDINGS, RAIL_POINTS } from './layout.ts';
import { GRID, NODES, ROAD_WIDTH, STATIONS, randomGenerator } from './simulation.ts';

const box = new T.BoxGeometry(1, 1, 1);
const dummy = new T.Object3D();

type Box = [x: number, y: number, z: number, w: number, h: number, d: number, color?: T.ColorRepresentation, ry?: number];

function batch(scene: T.Object3D, entries: Box[], material: T.Material | T.Material[], flat = false) {
  const meshes = new T.InstancedMesh(flat ? new T.PlaneGeometry() : box, material, entries.length);
  const color = new T.Color();
  entries.forEach(([x, y, z, w, h, d, tint, ry], index) => {
    dummy.position.set(x, y, z);
    const side = flat && w < 0.2;
    dummy.scale.set(side ? d : w, h, flat ? 1 : d);
    dummy.rotation.set(0, side ? Math.PI / 2 : ry ?? 0, 0);
    dummy.updateMatrix();
    meshes.setMatrixAt(index, dummy.matrix);
    if (tint !== undefined) meshes.setColorAt(index, color.set(tint));
  });
  meshes.computeBoundingSphere();
  scene.add(meshes);
  return meshes;
}

const dark = new T.MeshStandardMaterial({ color: '#20263b', roughness: 0.79, metalness: 0.32 });
const trim = new T.MeshStandardMaterial({ color: '#323e53', roughness: 0.59, metalness: 0.46 });
const emissive = new T.MeshBasicMaterial({ color: 'white', toneMapped: false });
const hot = (color: T.ColorRepresentation, intensity = 2) => new T.Color(color).multiplyScalar(intensity);

function trimLight(color: string, strength = 1.6) {
  return new T.MeshBasicMaterial({ color: hot(color, strength), toneMapped: false });
}

function tower(scene: T.Scene, accent: Box[], roof: Box[]) {
  const x = -14;
  const z = -18;
  const rings: [y: number, width: number, height: number, color: string][] = [
    [9, 26, 18, '#333a55'], [41, 20, 49, '#363a56'], [89, 16, 52, '#3b4561'],
    [128, 12, 31, '#3c4965'], [154, 9, 23, '#37485e'], [170, 5, 13, '#37465b'],
  ];
  for (const [y, width, height, color] of rings) {
    const mesh = new T.Mesh(
      new T.CylinderGeometry(width * 0.83, width, height, 8, 1, false),
      new T.MeshStandardMaterial({ color, roughness: 0.36, metalness: 0.52 }),
    );
    mesh.rotation.y = Math.PI / 8;
    mesh.position.set(x, y, z);
    scene.add(mesh);
    for (let level = y - height * 0.39; level < y + height * 0.41; level += 5.1) {
      const radius = width * (1 - 0.17 * ((level - y) / height + 0.5)) + 0.45;
      const ring = new T.Mesh(
        new T.TorusGeometry(radius, level % 3 < 1 ? 0.31 : 0.16, 4, 8),
        trimLight(level > 150 ? '#9efaff' : '#62f4ed', level > 140 ? 2.3 : 1.25),
      );
      ring.rotation.set(Math.PI / 2, 0, 0);
      ring.position.set(x, level, z);
      scene.add(ring);
    }
  }
  for (const offset of [-1, 1]) {
    accent.push([x + offset * 10.2, 111, z + 9.6, 0.55, 66, 0.55, hot('#74ffff', 2.3)]);
    accent.push([x + offset * 4.8, 156, z + 6.1, 0.34, 28, 0.34, hot('#9ffff4', 2.4)]);
  }
  roof.push([x, 183, z, 1.5, 24, 1.5]);
  accent.push([x, 195, z, 0.75, 6, 0.75, hot('#b7ffff', 3)]);
  accent.push([x, 200, z, 0.4, 1.8, 0.4, hot('#ff648c', 3)]);
}

interface Billboard { x: number; y: number; z: number; width: number; height: number; text: string; sub: string; tint: string; rotate?: number }

function billboard(scene: T.Scene, item: Billboard) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 180;
  const ctx = canvas.getContext('2d')!;
  const backdrop = ctx.createLinearGradient(0, 0, 512, 180);
  backdrop.addColorStop(0, '#1d112d');
  backdrop.addColorStop(1, '#091628');
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, 512, 180);
  ctx.strokeStyle = item.tint;
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, 500, 168);
  ctx.globalAlpha = 0.14;
  for (let y = 10; y < 176; y += 5) ctx.fillRect(12, y, 488, 1);
  ctx.globalAlpha = 1;
  ctx.fillStyle = item.tint;
  ctx.fillRect(18, 18, 7, 145);
  ctx.fillRect(477, 18, 17, 4);
  ctx.fillRect(477, 159, 17, 4);
  ctx.shadowColor = item.tint;
  ctx.shadowBlur = 17;
  ctx.font = 'bold 74px "Noto Sans CJK SC", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(item.text, 47, 76, 425);
  ctx.shadowBlur = 0;
  ctx.font = '600 25px monospace';
  ctx.fillText(item.sub, 49, 141, 413);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new T.MeshBasicMaterial({ map: texture, color: new T.Color(1.55, 1.55, 1.55), toneMapped: false });
  const sign = new T.Mesh(new T.PlaneGeometry(item.width, item.height), material);
  sign.position.set(item.x, item.y, item.z);
  sign.rotation.y = item.rotate ?? 0;
  scene.add(sign);
}

function alphaGlow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255,255,255,.86)');
  gradient.addColorStop(0.24, 'rgba(255,255,255,.58)');
  gradient.addColorStop(0.63, 'rgba(255,255,255,.15)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(canvas);
}

function terrainTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const pixels = ctx.createImageData(128, 128);
  const random = randomGenerator(503);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const dot = 95 + Math.floor(random() * 95);
    pixels.data.set([dot, dot, dot, 255], i);
  }
  ctx.putImageData(pixels, 0, 0);
  const texture = new T.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.repeat.set(95, 95);
  return texture;
}

export function createWorld(scene: T.Scene, small: boolean) {
  const random = randomGenerator(31201);
  const walls: Box[] = [];
  const roofs: Box[] = [];
  const accents: Box[] = [];
  const windows: Box[] = [];
  const panes: Box[] = [];
  const roads: Box[] = [];
  const paint: Box[] = [];
  const infrastructure: Box[] = [];
  const pedestrian: Box[] = [];
  const reflectionTexture = alphaGlow();

  const roadMaterial = new T.MeshStandardMaterial({
    color: '#1b2031', roughness: 0.54, metalness: 0.32, roughnessMap: terrainTexture(),
  });
  const waterUniforms = {
    time: { value: 0 }, day: { value: 0 }, rain: { value: 1 },
  };
  const water = new T.Mesh(
    new T.PlaneGeometry(2650, 2650),
    new T.ShaderMaterial({
      uniforms: waterUniforms,
      vertexShader: `
        varying vec3 world;
        void main() {
          world = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
        }`,
      fragmentShader: `
        uniform float time;
        uniform float day;
        uniform float rain;
        varying vec3 world;
        float hash(float x) { return fract(sin(x * 37.419) * 32415.79); }
        void main() {
          float wave = sin(world.z * 1.42 + sin(world.x * .068 + time * .4) * 1.9 + time * 1.8);
          wave += sin(world.z * 2.6 + world.x * .079 - time * 2.4) * .45;
          float horizon = exp(-abs(world.z + 120.) / 380.);
          float distanceToShore = max(min(world.x - 270., world.z - 271.), 0.);
          vec3 base = mix(vec3(.016,.025,.052), vec3(.065,.115,.152), day) * (.75 + horizon * .35 + wave * .11);
                    vec3 light = vec3(0.);
          for (int i = 0; i < 11; i++) {
            float k = float(i);
            float shoreZ = -242. + k * 44.;
            float envelope = exp(-abs(world.z - shoreZ + wave * 2.) / (4. + distanceToShore * .062));
            float shimmer = pow(clamp(.48 + wave * .32 + hash(floor(world.x * .57 + k)) * .34, 0., 1.), 2.);
            float strip = envelope * shimmer * exp(-max(world.x - 273., 0.) / (35. + hash(k) * 80.));
            vec3 tint = mix(vec3(.14,.70,.92), vec3(.95,.22,.66), step(.54, hash(k + 6.9)));
            light += tint * strip * .38 * step(265., world.x);
          }
          float glow = exp(-abs(world.z - 272.) / 50.) * exp(-abs(world.x - 55.) / 120.);
          base += vec3(.12,.16,.26) * glow * (.35 + wave * .11);
          float ripple = smoothstep(.77, 1., sin(world.z * 4.1 + world.x * .24 + time * 3.));
          base += light * (1. - day * .77) + ripple * rain * .010;
          float far = smoothstep(440., 1340., length(world.xz));
          base = mix(base, mix(vec3(.071,.065,.125), vec3(.38,.40,.47),day), far);
          gl_FragColor = vec4(base, 1.);
          #include <colorspace_fragment>
        }`,
    }),
  );
  water.position.set(100, -3.3, 32);
  water.rotation.x = -Math.PI / 2;
  scene.add(water);

  const land = new T.Mesh(new T.BoxGeometry(577, 4, 565), dark);
  land.position.set(-11, -2.4, -10);
  scene.add(land);
  roads.push([-11, -0.29, -10, 574, 0.52, 562]);
  for (let row = 0; row < GRID.length - 1; row++) {
    for (let column = 0; column < GRID.length - 1; column++) {
      const x = GRID[column] + 34;
      const z = GRID[row] + 34;
      pedestrian.push([x, 0.14, z, 53, 0.48, 53, '#36374b']);
      pedestrian.push([x, 0.17, z, 49.9, 0.52, 49.9, '#232939']);
    }
  }

  for (const x of GRID) {
    for (let segment = -247; segment < 247; segment += 8) {
      if (GRID.some((crossing) => Math.abs(segment - crossing) < 10)) continue;
      paint.push([x, 0.007, segment, 0.21, 0.026, 3.4, '#9d8e92']);
      for (const side of [-1, 1]) paint.push([x + side * 6.3, 0.011, segment, 0.10, 0.027, 7.9, '#687584']);
    }
  }
  for (const z of GRID) {
    for (let segment = -247; segment < 247; segment += 8) {
      if (GRID.some((crossing) => Math.abs(segment - crossing) < 10)) continue;
      paint.push([segment, 0.008, z, 3.4, 0.026, 0.21, '#9d8e92']);
      for (const side of [-1, 1]) paint.push([segment, 0.012, z + side * 6.3, 7.9, 0.027, 0.1, '#687584']);
    }
  }

  const signalLocations: { x: number; z: number; id: number; rotated: boolean }[] = [];
  for (const node of NODES) {
    for (const offset of [-1, 1]) {
      for (let stripe = -5; stripe <= 5; stripe += 2.5) {
        paint.push([node.x + stripe, 0.02, node.z + offset * 8, 1.08, 0.024, 2.2, '#a2a9b9']);
        paint.push([node.x + offset * 8, 0.02, node.z + stripe, 2.2, 0.024, 1.08, '#a2a9b9']);
      }
    }
    infrastructure.push([node.x + 9.4, 2, node.z + 9.4, 0.35, 4, 0.35]);
    infrastructure.push([node.x + 9.4, 4.06, node.z + 9.4, 1.05, 0.94, 1.05]);
    signalLocations.push({ x: node.x + 9.4, z: node.z + 10.02, id: node.id, rotated: false });
    signalLocations.push({ x: node.x + 10.02, z: node.z + 9.4, id: node.id, rotated: true });
    if ((node.id % 3) !== 0) {
      infrastructure.push([node.x - 8.4, 4, node.z + 11, 0.33, 8, 0.33]);
      infrastructure.push([node.x - 7.2, 7.95, node.z + 11, 2.7, 0.35, 0.38]);
      accents.push([node.x - 6.1, 7.74, node.z + 11, 1.07, 0.15, 0.48, hot('#a6d9ff', 2.0)]);
    }
  }

  for (const building of BUILDINGS) {
    const { x, z, width: w, depth: d, height: h, tone, accent, industrial } = building;
    walls.push([x, h / 2, z, w, h, d, tone]);
    roofs.push([x, 1.3, z, w + 1.4, 2.5, d + 1.4]);
    roofs.push([x, h + 0.55, z, w + 0.6, 1.15, d + 0.6]);
    const crown = Math.floor(random() * 3);
    if (crown !== 0) {
      const rooftopHeight = 2 + random() * (crown === 2 && h > 50 ? 14 : 5);
      roofs.push([x - w * 0.12, h + rooftopHeight / 2, z + d * 0.1, w * 0.47, rooftopHeight, d * 0.48]);
      if (h > 63 && random() > 0.55) {
        roofs.push([x - w * 0.12, h + rooftopHeight + 4.3, z + d * 0.1, 0.55, 8.6, 0.55]);
        accents.push([x - w * 0.12, h + rooftopHeight + 8.9, z + d * 0.1, 0.6, 0.7, 0.6, hot('#f66588', 2.2)]);
      }
    }

    const horizontal = random() > 0.47;
    const step = industrial ? 4.2 : 3.7;
    for (let y = 5; y < h - 2.3; y += step) {
      const darkFloor = random() < 0.16;
      for (const side of [-1, 1]) {
        for (const face of [0, 1]) {
          if (small && side < 0 && (Math.floor(y / step) + face) % 2) continue;
          const along = face ? d : w;
          const columns = Math.max(3, Math.round(along / (horizontal ? 3.45 : 2.55)));
          for (let column = 0; column < columns; column++) {
            const offset = ((column + 0.5) / columns - 0.5) * (along - 1.1);
            const live = !darkFloor && random() > (industrial ? 0.69 : 0.45);
            if (!live && (small || random() < 0.5)) continue;
            const tint = live
              ? hot(random() < 0.84 ? accent : '#f4dfb3', (random() * 0.97 + 0.47) * (industrial ? 0.7 : 1))
              : '#182232';
            const span = along / columns * (horizontal ? 0.74 : 0.53);
            const position: Box = face
              ? [x + side * (w / 2 + 0.07), y, z + offset, 0.13, horizontal ? 0.76 : 1.55, span, tint]
              : [x + offset, y, z + side * (d / 2 + 0.07), span, horizontal ? 0.76 : 1.55, 0.13, tint];
            (live ? windows : panes).push(position);
          }
        }
      }
    }

    if (!industrial && (h > 55 || random() > 0.66)) {
      const neon = random() > 0.5 ? accent : '#6ce9fc';
      accents.push([x, h - 0.6, z + d / 2 + 0.1, w + 0.45, 0.34, 0.2, hot(neon, 2.05)]);
      accents.push([x + w / 2, h - 0.6, z, 0.25, 0.32, d, hot(neon, 1.8)]);
      if (h > 74) {
        accents.push([x, h * 0.55, z + d * 0.5 + 0.12, w * 0.98, 0.32, 0.23, hot(neon, 1.7)]);
        accents.push([x + w / 2 + 0.1, h * 0.65, z + d / 2, 0.28, h * 0.61, 0.36, hot(neon, 1.55)]);
        roofs.push([x, h * 0.43, z, w + 0.6, 0.42, d + 0.6]);
      }
      if (random() > 0.45) {
        const mat = new T.MeshBasicMaterial({
          map: reflectionTexture, color: new T.Color(neon), transparent: true,
          blending: T.AdditiveBlending, opacity: 0.28, depthWrite: false,
        });
        const puddle = new T.Mesh(new T.PlaneGeometry(w * 1.8, 21 + random() * 12), mat);
        puddle.position.set(x, 0.065, z + d / 2 + 10);
        puddle.rotation.x = -Math.PI / 2;
        scene.add(puddle);
      }
    }
  }

  tower(scene, accents, roofs);
  for (let index = 0; index < 10; index++) {
    const x = -225 + (index % 5) * 25;
    const z = -218 + Math.floor(index / 5) * 52;
    const height = 12 + random() * 18;
    const silo = new T.Mesh(new T.CylinderGeometry(3.15, 4.4, height, 8), trim);
    silo.position.set(x, height / 2, z);
    scene.add(silo);
    accents.push([x, height + 0.25, z, 0.64, 0.65, 0.64, hot('#ff6e71', 2.1)]);
  }

  for (let z = -264; z < 260; z += 12) {
    infrastructure.push([274, 0.65, z, 2.5, 1.68, 12]);
    accents.push([275.2, 0.95, z, 0.18, 0.24, 7.5, hot(z % 24 ? '#5be8fa' : '#b574ec', 2.0)]);
  }
  for (let x = -265; x < 271; x += 12) {
    infrastructure.push([x, 0.64, 272, 12, 1.7, 2.6]);
    accents.push([x, 0.94, 273.2, 7.6, 0.23, 0.18, hot('#57b7dd', 1.8)]);
  }
  for (const z of [116, 175, 216]) {
    infrastructure.push([283, -0.4, z, 24, 1, 5]);
    for (const x of [278, 289, 294]) {
      accents.push([x, 0.3, z + 2.5, 1.8, 0.4, 0.23, hot('#83f7ff', 2.3)]);
    }
  }

  const railY = 27;
  const rail = new T.CatmullRomCurve3(RAIL_POINTS.map(([x, z]) => new T.Vector3(x, railY, z)), true, 'centripetal');
  rail.arcLengthDivisions = 550;
  const railMaterial = new T.MeshStandardMaterial({ color: '#37475d', roughness: 0.42, metalness: 0.58 });
  for (let i = 0; i < 208; i++) {
    const p = rail.getPointAt(i / 208);
    const next = rail.getPointAt((i + 1) / 208);
    const dir = next.clone().sub(p);
    const mid = p.clone().lerp(next, 0.5);
    const angle = Math.atan2(dir.x, dir.z);
    const nx = Math.cos(angle);
    const nz = -Math.sin(angle);
    const length = dir.length() + 0.38;
    infrastructure.push([mid.x, railY - 1.26, mid.z, 7.4, 1.6, length, undefined, angle]);
    for (const side of [-1, 1]) {
      accents.push([mid.x + nx * 3.64 * side, railY - 0.62, mid.z + nz * 3.64 * side, 0.36, 0.37, length, hot('#62f9f6', 2.4), angle]);
      roofs.push([mid.x + nx * 1.1 * side, railY - 0.18, mid.z + nz * 1.1 * side, 0.27, 0.30, length, undefined, angle]);
    }
    if (i % 4 === 0) {
      infrastructure.push([p.x, (railY - 1) / 2, p.z, 1.6, railY - 1, 1.85]);
      roofs.push([p.x, railY - 2.85, p.z, 5.8, 0.86, 3.9, undefined, angle]);
    }
  }
  for (const [id, at] of STATIONS.entries()) {
    const p = rail.getPointAt(at - 0.008);
    const dir = rail.getTangentAt(at);
    const angle = Math.atan2(dir.x, dir.z);
    const nx = Math.cos(angle);
    const nz = -Math.sin(angle);
    infrastructure.push([p.x, railY - 1.5, p.z, 13, 2.1, 40, undefined, angle]);
    roofs.push([p.x, railY + 7.2, p.z, 12.9, 0.9, 38, undefined, angle]);
    for (const side of [-1, 1]) {
      accents.push([p.x + nx * 6.3 * side, railY + 6.84, p.z + nz * 6.3 * side, 0.36, 0.42, 37.8, hot(id === 0 ? '#f873dd' : '#7efce2', 2.5), angle]);
      for (const forward of [-17, 0, 17]) {
        infrastructure.push([p.x + nx * 5.9 * side + dir.x * forward, railY + 2.6, p.z + nz * 5.9 * side + dir.z * forward, 0.48, 7.7, 0.48]);
      }
    }
  }

  const skyline: Box[] = [];
  const outskirts = new T.Mesh(
    new T.BoxGeometry(2720, 5, 701),
    new T.MeshStandardMaterial({ color: '#293147', roughness: 1 }),
  );
  outskirts.position.set(-285, -5.45, -687);
  scene.add(outskirts);
  for (let index = 0; index < 84; index++) {
    const x = -850 + index * 19;
    const z = -355 - random() * 82;
    const height = 8 + random() * 16;
    skyline.push([x, height / 2 - 4, z, 21 + random() * 27, height, 23, '#2d344f']);
  }
  for (let index = 0; index < (small ? 68 : 112); index++) {
    const x = (random() - 0.5) * 1530 - 190;
    const z = -370 - random() * 430;
    const height = 9 + random() ** 2 * 94;
    skyline.push([x, height / 2 - 7, z, 8 + random() * 24, height, 10 + random() * 19, random() < 0.5 ? '#25324e' : '#3a3151']);
    if (height > 65) accents.push([x, height - 5, z, 0.32, 2.6, 0.32, hot('#f59bc6', 2)]);
  }
  batch(scene, skyline, new T.MeshStandardMaterial({ color: 'white', roughness: 1 }));
  batch(scene, roads, roadMaterial);
  batch(scene, pedestrian, new T.MeshStandardMaterial({ color: '#bcc5ce', roughness: 0.73, metalness: 0.18 }));
  batch(scene, paint, new T.MeshStandardMaterial({ color: 'white', roughness: 0.75 }));
  batch(scene, walls, new T.MeshStandardMaterial({ color: 'white', roughness: 0.57, metalness: 0.36 }));
  batch(scene, roofs, trim);
  batch(scene, infrastructure, railMaterial);
  batch(scene, panes, new T.MeshStandardMaterial({ color: 'white', roughness: 0.35, metalness: 0.38, side: T.DoubleSide }), true);
  batch(scene, windows, new T.MeshBasicMaterial({ color: 'white', side: T.DoubleSide }), true);
  batch(scene, accents, emissive);

  const northFace = BUILDINGS.filter((b) => b.z > 12 && b.z < 22);
  const signBuilding = (xref: number, zref: number) => BUILDINGS.reduce((best, b) =>
    Math.hypot(b.x - xref, b.z - zref) < Math.hypot(best.x - xref, best.z - zref) ? b : best);
  const signs = [
    { b: signBuilding(53, 56), text: '夜航', sub: 'NIGHT TRANSIT', tint: '#ff86db', height: 11 },
    { b: signBuilding(-55, 56), text: '星界', sub: 'ASTRAL SYSTEMS', tint: '#82ffea', height: 10 },
    { b: signBuilding(120, 127), text: '零号港', sub: 'ZERO HARBOR', tint: '#78c3ff', height: 10 },
    { b: signBuilding(-95, -17), text: '新生', sub: 'NOVA INDUSTRIES', tint: '#ffac79', height: 9 },
    { b: signBuilding(9, 97), text: '霓虹街区', sub: 'NEON DISTRICT', tint: '#f988df', height: 11 },
    { b: signBuilding(-158, -90), text: '铸造', sub: 'THE FOUNDRY', tint: '#ff898a', height: 10 },
  ];
  for (const { b, text, sub, tint, height } of signs) {
    billboard(scene, {
      x: b.x, y: Math.min(b.height - height * 0.6, 16 + b.height * 0.27), z: b.z + b.depth / 2 + 0.16,
      width: b.width * 0.95, height, text, sub, tint,
    });
  }
  billboard(scene, {
    x: 170, y: 18.5, z: 139, width: 25, height: 9.2,
    text: '零号港', sub: 'ZERO HARBOR', tint: '#85ddff',
  });
  billboard(scene, {
    x: 40, y: 31.5, z: 106.9, width: 24, height: 7.1,
    text: '霓虹中枢', sub: 'CENTRAL STATION', tint: '#fcb4f1', rotate: 0,
  });
  if (northFace.length) {
    const b = northFace[Math.floor(northFace.length * 0.66)];
    billboard(scene, {
      x: b.x + b.width / 2 + 0.18, y: b.height * 0.62, z: b.z,
      width: b.depth * 0.91, height: 8.8, text: '天际', sub: 'SKYLINE', tint: '#81ffef', rotate: Math.PI / 2,
    });
  }

  const signals = batch(scene, signalLocations.map(({ x, z, rotated }) =>
    [x, 4.15, z, 0.57, 0.4, 0.15, hot('#f26082'), rotated ? Math.PI / 2 : 0]), emissive);

  return { rail, railY, waterUniforms, roadMaterial, signals, signalLocations };
}
