import '@fontsource/space-grotesk/latin-500.css';
import '@fontsource/space-grotesk/latin-700.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import './style.css';
import { CitySimulation, DISTRICTS, WEATHERS, clockLabel, type District, type Vehicle, type Weather } from './simulation.ts';
import { CameraView, daylight } from './view.ts';
import { createRenderer, type CityRenderer } from './renderer.ts';
import { createMapRenderer, mapClick, renderMinimap } from './map.ts';
import { icon, markup } from './ui.ts';

document.querySelector('#app')!.innerHTML = markup;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const stage = $('stage');
let canvas = $<HTMLCanvasElement>('city');
const map = $<HTMLCanvasElement>('minimap');
const hour = $<HTMLInputElement>('hour');
const select = $<HTMLSelectElement>('vehicle-select');
const pauseButton = $<HTMLButtonElement>('pause-button');
const dialogue = $<HTMLDialogElement>('help-dialog');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobileLayout = matchMedia('(max-width: 760px), (max-height: 540px) and (pointer: coarse)');
const simulation = new CitySimulation();
const view = new CameraView(reduced);
let renderer: CityRenderer;
let activeDistrict: District | null = null;
let activeVehicle: Vehicle | null = null;
let currentPhase: string | null = null;
let lastUIFrame = -1;
let lastMapFrame = -1;
let lastFrame = performance.now();

function mapFallback() {
  const replacement = canvas.cloneNode(false) as HTMLCanvasElement;
  canvas.replaceWith(replacement);
  canvas = replacement;
  renderer = createMapRenderer(canvas);
  stage.dataset.renderer = renderer.mode;
  $('render-label').textContent = '2D CITY MAP';
  renderer.resize(stage.clientWidth, stage.clientHeight);
}

try {
  renderer = createRenderer(canvas, simulation, reduced);
  stage.dataset.renderer = renderer.mode;
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    mapFallback();
  }, { once: true });
} catch {
  mapFallback();
}

new ResizeObserver(([entry]) => {
  const { width, height } = entry.contentRect;
  if (width > 0 && height > 0) renderer.resize(width, height);
}).observe(stage);

select.replaceChildren(...simulation.vehicles.map((vehicle) => {
  const option = document.createElement('option');
  option.value = String(vehicle.id);
  option.textContent = vehicleName(vehicle);
  return option;
}));

function vehicleName(vehicle: Vehicle) {
  return `NC-${String(vehicle.id + 1).padStart(3, '0')}`;
}

function setTab(traffic: boolean) {
  $('district-tab').setAttribute('aria-pressed', String(!traffic));
  $('traffic-tab').setAttribute('aria-pressed', String(traffic));
  $('districts').hidden = traffic;
  $('traffic-list').hidden = !traffic;
}

function setMobileNav(open: boolean) {
  stage.classList.toggle('nav-open', open);
  $('mobile-nav').setAttribute('aria-expanded', String(open));
}

function setConsole(open: boolean) {
  $('control-deck').hidden = !open;
  const toggle = $('console-toggle');
  toggle.setAttribute('aria-expanded', String(open));
  toggle.classList.toggle('closed', !open);
}

if (mobileLayout.matches) setConsole(false);
mobileLayout.addEventListener('change', (event) => {
  setConsole(!event.matches);
  setMobileNav(false);
  $('camera-hint').textContent = event.matches ? '拖拽环视 · 双指缩放' : '拖拽环视 · 滚轮缩放';
});
if (mobileLayout.matches) $('camera-hint').textContent = '拖拽环视 · 双指缩放';

function centerCity() {
  activeDistrict = null;
  activeVehicle = null;
  view.goCity();
  updateSelection();
}

function selectDistrict(district: District) {
  activeDistrict = district;
  activeVehicle = null;
  view.goDistrict(district, district.radius);
  updateSelection();
  if (mobileLayout.matches) setMobileNav(false);
}

function followVehicle(vehicle: Vehicle) {
  activeDistrict = null;
  activeVehicle = vehicle;
  view.follow(vehicle);
  select.value = String(vehicle.id);
  setTab(true);
  updateSelection();
  if (mobileLayout.matches) setMobileNav(false);
}

function updateSelection() {
  const inspection = $('inspection');
  const isDefault = !activeDistrict && !activeVehicle;
  stage.classList.toggle('is-inspecting', !isDefault || view.mode === 'roam');
  $('roam-button').setAttribute('aria-pressed', String(view.mode === 'roam'));
  $('roam-button').querySelector('span')!.textContent = view.mode === 'roam' ? '停止巡航' : '自动巡航';
  document.querySelectorAll<HTMLButtonElement>('[data-district]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.district === activeDistrict?.id));
  });
  inspection.hidden = isDefault;
  if (activeDistrict) {
    inspection.innerHTML = `<b>${activeDistrict.name}</b><p>${activeDistrict.description}</p>`;
  } else if (activeVehicle) {
    inspection.innerHTML = `<b>${vehicleName(activeVehicle)}</b><p id="vehicle-state"></p>`;
  } else {
    inspection.replaceChildren();
  }
}

function togglePause() {
  simulation.paused = !simulation.paused;
  const label = simulation.paused ? '恢复模拟' : '暂停模拟';
  pauseButton.innerHTML = icon(simulation.paused ? 'play' : 'pause', 19);
  pauseButton.setAttribute('aria-label', label);
  pauseButton.title = label;
  const flag = $('global-state');
  flag.classList.toggle('is-paused', simulation.paused);
  flag.querySelector('span')!.textContent = simulation.paused ? '模拟已暂停' : '模拟运行中';
  updateReadouts();
}

function updateReadouts() {
  const now = clockLabel(simulation.hour);
  stage.dataset.hour = now;
  stage.dataset.weather = simulation.weather;
  stage.dataset.mode = view.mode;
  stage.dataset.camera = [view.current.x, view.current.z, view.current.distance, view.current.theta, view.current.phi]
    .map((value) => value.toFixed(2)).join(',');
  stage.dataset.elapsed = simulation.elapsed.toFixed(2);
  stage.dataset.rain = simulation.climate.rain.toFixed(3);
  if ($('city-clock').textContent !== now) $('city-clock').textContent = now;
  if (document.activeElement !== hour) hour.value = String(Math.floor(simulation.hour * 60 + 0.000001) % 1440);
  hour.style.setProperty('--time', `${Number(hour.value) / 1439 * 100}%`);
  hour.setAttribute('aria-valuetext', now);
  const phase = daylight(simulation.hour) > 0.44 ? 'sun' : 'moon';
  if (currentPhase !== phase) {
    $('phase-icon').innerHTML = icon(phase, 18);
    currentPhase = phase;
  }
  $('traffic-count').textContent = String(simulation.moving).padStart(2, '0');
  $('train-count').textContent = String(simulation.trains.filter((train) => train.dwell === 0).length).padStart(2, '0');
  $('weather-status').textContent = `${WEATHERS[simulation.weather]} · ${simulation.override ? '手动天气' : '自动天气'}`;
  const coord = (n: number) => (n < 0 ? '−' : '+') + String(Math.round(Math.abs(n))).padStart(3, '0');
  $('coordinates').textContent = `X ${coord(view.current.x)} / Z ${coord(view.current.z)}`;
  if (activeVehicle) {
    const kph = Math.round(activeVehicle.speed * 3.6);
    $('vehicle-state').textContent = activeVehicle.waiting ? '道路信号或车队等待中' : `实时车速 ${kph} km/h`;
  }
}

$('pause-button').addEventListener('click', togglePause);
$('district-tab').addEventListener('click', () => setTab(false));
$('traffic-tab').addEventListener('click', () => setTab(true));
$('follow-button').addEventListener('click', () => followVehicle(simulation.vehicles[Number(select.value)]));
$('mobile-nav').addEventListener('click', () => setMobileNav(!stage.classList.contains('nav-open')));
$('console-toggle').addEventListener('click', () => setConsole($('console-toggle').classList.contains('closed')));
$('zoom-in').addEventListener('click', () => view.zoom(0.79));
$('zoom-out').addEventListener('click', () => view.zoom(1.26));
$('reset-view').addEventListener('click', centerCity);
$('roam-button').addEventListener('click', () => {
  activeDistrict = null;
  activeVehicle = null;
  view.toggleRoam();
  updateSelection();
});
$('map-button').addEventListener('click', (event) => {
  if (!event.detail) {
    centerCity();
    return;
  }
  const point = mapClick(map, event.clientX, event.clientY);
  const district = DISTRICTS.find((district) => Math.hypot(point.x - district.x, point.z - district.z) < 20);
  if (district) selectDistrict(district);
  else {
    activeDistrict = null;
    activeVehicle = null;
    view.goDistrict(point);
    updateSelection();
    if (mobileLayout.matches) setMobileNav(false);
  }
});

const full = $<HTMLButtonElement>('fullscreen');
if (!stage.requestFullscreen) full.hidden = true;
full.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await stage.requestFullscreen();
  } catch {
    full.title = '此设备无法进入全屏';
  }
});
document.addEventListener('fullscreenchange', () => {
  const label = document.fullscreenElement ? '退出全屏' : '全屏';
  full.setAttribute('aria-label', label);
  full.title = label;
});

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-district]')) {
  const district = DISTRICTS.find((district) => district.id === button.dataset.district)!;
  button.addEventListener('click', () => selectDistrict(district));
}

function bindChoices(attribute: 'speed' | 'weather', apply: (value: string) => void) {
  const buttons = document.querySelectorAll<HTMLButtonElement>(`[data-${attribute}]`);
  for (const button of buttons) {
    button.addEventListener('click', () => {
      apply(button.dataset[attribute]!);
      buttons.forEach((choice) => choice.setAttribute('aria-pressed', String(choice === button)));
      updateReadouts();
    });
  }
}

bindChoices('speed', (speed) => {
  simulation.speed = Number(speed);
  stage.dataset.speed = speed;
});
bindChoices('weather', (weather) => simulation.setWeather(weather === 'auto' ? null : weather as Weather));
hour.addEventListener('input', () => {
  simulation.setHour(hour.valueAsNumber / 60);
  updateReadouts();
});
hour.addEventListener('blur', updateReadouts);

$('help-button').addEventListener('click', () => dialogue.showModal());
$('help-close').addEventListener('click', () => dialogue.close());
$('help-done').addEventListener('click', () => dialogue.close());
document.addEventListener('keydown', (event) => {
  if (dialogue.open || event.altKey || event.ctrlKey || event.metaKey ||
    (event.target instanceof HTMLElement && event.target.closest('input, select, textarea, button, a'))) return;
  switch (event.key.toLowerCase()) {
    case ' ': togglePause(); break;
    case 'r': centerCity(); break;
    case 'arrowleft': view.orbit(26, 0); break;
    case 'arrowright': view.orbit(-26, 0); break;
    case 'arrowup': view.orbit(0, -21); break;
    case 'arrowdown': view.orbit(0, 21); break;
    case '+': case '=': view.zoom(0.79); break;
    case '-': view.zoom(1.26); break;
    default: return;
  }
  event.preventDefault();
});

const pointers = new Map<number, { x: number; y: number }>();
let moved = false;
let clickOrigin = { x: 0, y: 0 };
stage.addEventListener('pointerdown', (event) => {
  if (event.target !== canvas || (event.pointerType === 'mouse' && event.button !== 0)) return;
  if (!pointers.size) {
    moved = false;
    clickOrigin = { x: event.clientX, y: event.clientY };
  }
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  stage.setPointerCapture(event.pointerId);
});
stage.addEventListener('pointermove', (event) => {
  const before = pointers.get(event.pointerId);
  if (!before) return;
  const after = { x: event.clientX, y: event.clientY };
  pointers.set(event.pointerId, after);
  if (pointers.size > 1) {
    const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)![1];
    const previous = Math.hypot(before.x - other.x, before.y - other.y);
    const next = Math.hypot(after.x - other.x, after.y - other.y);
    if (previous > 3 && next > 3) view.zoom(previous / next);
    moved = true;
  } else if (moved || Math.hypot(after.x - clickOrigin.x, after.y - clickOrigin.y) > 4) {
    view.orbit(after.x - before.x, after.y - before.y);
    if (view.mode !== 'roam' && $('roam-button').getAttribute('aria-pressed') === 'true') updateSelection();
    moved = true;
  }
  canvas.classList.toggle('dragging', moved);
});
stage.addEventListener('pointerup', (event) => {
  if (!pointers.delete(event.pointerId)) return;
  if (pointers.size) return;
  canvas.classList.remove('dragging');
  if (moved) return;
  const bounds = canvas.getBoundingClientRect();
  const vehicle = renderer.pick(event.clientX - bounds.left, event.clientY - bounds.top, simulation);
  if (vehicle) followVehicle(vehicle);
});
function cancelPointer(event: PointerEvent) {
  pointers.delete(event.pointerId);
  if (!pointers.size) canvas.classList.remove('dragging');
}
stage.addEventListener('pointercancel', cancelPointer);
stage.addEventListener('lostpointercapture', cancelPointer);
stage.addEventListener('wheel', (event) => {
  if (event.target !== canvas) return;
  event.preventDefault();
  view.zoom(Math.exp(Math.max(-240, Math.min(240, event.deltaY)) * 0.0015));
}, { passive: false });

function animate(time: number) {
  const seconds = Math.max(0, (time - lastFrame) / 1000);
  lastFrame = time;
  simulation.advance(seconds);
  view.step(Math.min(seconds, 0.1), simulation.vehicles);
  renderer.render(simulation, view.current);
  if (time - lastUIFrame > 140) {
    updateReadouts();
    lastUIFrame = time;
  }
  if (time - lastMapFrame > 120) {
    renderMinimap(map, simulation, view.current, activeDistrict?.id ?? '');
    lastMapFrame = time;
  }
  requestAnimationFrame(animate);
}

stage.dataset.speed = '1';
updateReadouts();
requestAnimationFrame(animate);
