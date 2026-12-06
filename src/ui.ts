import { DISTRICTS, type Weather, WEATHERS } from './simulation.ts';

const paths = {
  aperture: '<circle cx="12" cy="12" r="8"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/><circle cx="12" cy="12" r="2"/>',
  arrow: '<path d="M5 12h13m-5-5 5 5-5 5"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  chevronUp: '<path d="m6 15 6-6 6 6"/>',
  cloud: '<path d="M6 16a4 4 0 1 1 1.6-7.7A5.5 5.5 0 0 1 18 9a3.5 3.5 0 0 1 0 7"/>',
  compass: '<circle cx="12" cy="12" r="8"/><path d="m15.6 8.4-2 5.2-5.2 2 2-5.2 5.2-2Z"/>',
  crosshair: '<path d="M8 4H4v4m12-4h4v4m0 8v4h-4m-8 0H4v-4"/><path d="M12 9v6m-3-3h6"/>',
  expand: '<path d="M9 4H4v5m11-5h5v5m0 6v5h-5m-6 0H4v-5"/>',
  fog: '<path d="M6 13a4 4 0 0 1 .5-7.9 5.4 5.4 0 0 1 10.2 1.1A3.5 3.5 0 0 1 19 13M4 16h16m-12 4h8"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.2 9a2.8 2.8 0 1 1 4.4 2.3c-1 .6-1.6 1.2-1.6 2.2m0 3.2h.01"/>',
  layers: '<path d="m3 9 9-5 9 5-9 5-9-5Zm0 5 9 5 9-5"/>',
  minus: '<path d="M5 12h14"/>',
  moon: '<path d="M20.4 14.2A8.6 8.6 0 0 1 9.8 3.6a8.7 8.7 0 1 0 10.6 10.6Z"/>',
  pause: '<path d="M9 5v14m6-14v14"/>',
  play: '<path d="m8 5 11 7-11 7V5Z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  rain: '<path d="M6 15a4 4 0 1 1 .7-7.9 5.2 5.2 0 0 1 9.9 1A3.5 3.5 0 0 1 18 15M9 16l-2 4m6-4-2 4m6-4-2 4"/>',
  reset: '<path d="M3.5 11a8.5 8.5 0 1 1 1.8 6M4 5v6h6"/>',
  route: '<circle cx="5" cy="17" r="2"/><circle cx="19" cy="7" r="2"/><path d="M7 17h8a3 3 0 1 0 0-6H9a2 2 0 0 1 0-4h8"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M19 5l-1.4 1.4M6.4 17.6 5 19"/>',
  train: '<rect x="6" y="3" width="12" height="15" rx="3"/><path d="M6 11h12m-9 7-2 3m8-3 2 3m-7-7h.01m4 0h.01"/>',
  car: '<path d="m5 11 2-5h10l2 5m-14 0h14a2 2 0 0 1 2 2v4H3v-4a2 2 0 0 1 2-2Zm0 6v2m14-2v2M7 14h1m8 0h1"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
} as const;

export function icon(name: keyof typeof paths, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
}

export const weatherIcon: Record<Weather, keyof typeof paths> = { rain: 'rain', fog: 'fog', clear: 'sun' };

const mark = `<svg width="29" height="29" viewBox="0 0 32 32" fill="none" aria-hidden="true">
  <path d="M4 24V8l12 16V8m4 16V8l8 16V8" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"/>
  <path d="M4 27h24" stroke="currentColor" stroke-width=".75" opacity=".6"/>
</svg>`;

export const markup = `
  <header class="masthead">
    <div class="brand">
      <div class="brand-mark">${mark}</div>
      <div><div class="brand-name">NEON CITY</div><div class="brand-sub">赛博都市</div></div>
    </div>
    <div class="head-center"><span class="hairline"></span> CITY OBSERVATION SYSTEM <span class="hairline"></span></div>
    <div class="head-tools">
      <div class="live-flag" id="global-state"><i></i><span>模拟运行中</span></div>
      <button class="icon-button help-button" id="help-button" type="button" aria-label="操作指南" title="操作指南">${icon('help', 19)}</button>
    </div>
  </header>

  <main>
    <section class="stage" id="stage" aria-label="实时城市视图">
      <canvas id="city" class="city-canvas" aria-label="实时赛博都市，可拖拽环视并点击车辆"></canvas>
      <div class="vignette"></div>
      <div class="stage-grid"></div>
      <span class="corner top-left"></span><span class="corner top-right"></span>
      <span class="corner bottom-left"></span><span class="corner bottom-right"></span>
      <div class="stage-caption"><i></i><span id="render-label">LIVE FEED</span><span class="caption-divider"></span><span>城市全景</span></div>
      <div class="hero" id="hero">
        <div class="hero-kicker"><span></span> 赛博都市观测计划</div>
        <h1>NEON<br><em>CITY<span>.</span></em></h1>
        <p>一座由时间、天气与车流驱动的霓虹都市。</p>
      </div>
      <div class="hud-cross" aria-hidden="true">${icon('aperture', 36)}</div>
      <div class="telemetry" aria-label="实时交通统计">
        <div class="telemetry-main">
          <div><span>${icon('car', 15)} 道路车流</span><strong id="traffic-count">154</strong></div>
          <div><span>${icon('train', 15)} 运行列车</span><strong id="train-count">02</strong></div>
        </div>
        <div class="telemetry-bottom"><span class="telemetry-pulse"></span><span id="coordinates">X +000 / Z −028</span></div>
      </div>

      <aside class="navigation" aria-label="城市导航">
        <div class="nav-head"><span>${icon('compass', 16)} 城市导航</span><span class="nav-english">NAV MAP</span></div>
        <button class="map-button" id="map-button" aria-label="城市地图，点击定位，键盘激活返回全景" type="button">
          <canvas id="minimap" width="290" height="168" aria-hidden="true"></canvas>
          <span class="map-north">N</span>
          <span class="map-bracket tl"></span><span class="map-bracket br"></span>
          <span class="map-target">${icon('crosshair', 16)}</span>
        </button>
        <div class="nav-tabs" aria-label="导航分类">
          <button id="district-tab" type="button" aria-pressed="true">街区</button>
          <button id="traffic-tab" type="button" aria-pressed="false">车辆</button>
        </div>
        <div class="district-list" id="districts">
          ${DISTRICTS.map((district) => `<button class="district" data-district="${district.id}" style="--district:${district.color}" type="button" aria-pressed="false">
            <span class="district-indicator"></span><span><b>${district.name}</b><small>${district.english}</small></span>${icon('chevron', 14)}
          </button>`).join('')}
        </div>
        <div class="traffic-list" id="traffic-list" hidden>
          <div class="vehicle-options">
            <label for="vehicle-select">选择车辆</label><select id="vehicle-select" aria-label="选择车辆"></select>
          </div>
          <button class="follow-button" id="follow-button" type="button">${icon('crosshair', 15)} 跟随车辆</button>
          <p class="traffic-tip">也可直接点击画面中的车辆。</p>
        </div>
        <div class="inspection" id="inspection" hidden></div>
      </aside>

      <div class="camera-controls" aria-label="镜头控制">
        <button class="icon-button" id="zoom-in" type="button" aria-label="拉近镜头" title="拉近镜头">${icon('plus', 18)}</button>
        <button class="icon-button" id="zoom-out" type="button" aria-label="拉远镜头" title="拉远镜头">${icon('minus', 18)}</button>
        <button class="icon-button" id="reset-view" type="button" aria-label="返回全景" title="返回全景">${icon('crosshair', 18)}</button>
      </div>
      <div class="stage-bottom">
        <button id="roam-button" class="roam-button" type="button" aria-pressed="false">${icon('route', 17)} <span>自动巡航</span></button>
        <span class="camera-hint" id="camera-hint">拖拽环视 <i></i> 滚轮缩放</span>
        <button class="icon-button" id="fullscreen" type="button" aria-label="全屏" title="全屏">${icon('expand', 18)}</button>
      </div>
      <button class="mobile-nav" id="mobile-nav" type="button" aria-expanded="false">${icon('compass', 17)} 城市导航 ${icon('chevronUp', 15)}</button>
    </section>

    <section class="console" aria-label="模拟控制台">
      <div class="console-heading">
        <span>${icon('layers', 17)} 模拟控制台</span>
        <button class="console-toggle" id="console-toggle" type="button" aria-expanded="true" aria-controls="control-deck">${icon('chevronUp', 16)}<span class="visually-hidden">展开或收起控制台</span></button>
        <span class="console-index">SIMULATION CONTROL</span>
      </div>
      <div class="control-deck" id="control-deck">
        <div class="control-group playback">
          <div class="control-label">时间流速 <span>PLAYBACK</span></div>
          <div class="playback-actions">
            <button class="pause-button" id="pause-button" type="button" aria-label="暂停模拟" title="暂停模拟">${icon('pause', 19)}</button>
            <div class="segments speed-segments" aria-label="选择时间流速">
              ${[1, 2, 4].map((speed) => `<button data-speed="${speed}" aria-pressed="${speed === 1}" type="button">${speed}×</button>`).join('')}
            </div>
          </div>
        </div>
        <div class="control-group timeline">
          <div class="control-label">城市时钟 <span>CITY CLOCK</span></div>
          <div class="timeline-actions">
            <div class="clock"><span id="phase-icon">${icon('moon', 18)}</span><strong id="city-clock">21:37</strong></div>
            <div class="timeline-scale">
              <label class="visually-hidden" for="hour">调整城市时间</label>
              <input id="hour" type="range" min="0" max="1439" value="1297" step="1">
              <div class="timeline-labels"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div>
            </div>
          </div>
        </div>
        <div class="control-group weather">
          <div class="control-label">天气系统 <span>WEATHER</span></div>
          <div class="segments weather-segments" aria-label="选择天气模式">
            <button data-weather="auto" aria-pressed="true" type="button">自动</button>
            ${(['clear', 'fog', 'rain'] as const).map((weather) => `<button data-weather="${weather}" aria-pressed="false" type="button">${icon(weatherIcon[weather], 16)}<span>${WEATHERS[weather]}</span></button>`).join('')}
          </div>
        </div>
      </div>
    </section>

    <footer><span><i></i> <span id="weather-status">降雨 · 自动天气</span></span><span>NEON CITY <b>©</b> 2094</span></footer>
  </main>

  <dialog id="help-dialog">
    <div class="dialog-heading"><div><span>NEON CITY</span><h2>操作指南</h2></div><button class="icon-button" id="help-close" type="button" aria-label="关闭指南">${icon('x', 19)}</button></div>
    <div class="help-rows">
      <p><strong>环视与缩放</strong><span>拖拽或使用方向键环视，滚轮、双指捏合或 +/- 缩放。</span></p>
      <p><strong>观察城市</strong><span>点击小地图或街区名称定位。点击车辆，或从车辆列表中选择并跟随。</span></p>
      <p><strong>接管模拟</strong><span>使用下方控制台调整时间、流速与天气。按空格键暂停或恢复，按 R 返回全景。</span></p>
    </div>
    <button class="follow-button" id="help-done" type="button">返回城市 ${icon('arrow', 17)}</button>
  </dialog>
`;
