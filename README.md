# 赛博都市 · NEON CITY

一座在浏览器里实时运行的原创赛博朋克城市。打开即进入雨夜，交通信号、车辆、高架列车、昼夜和天气会自主推进。

## 本地运行

需要 Node.js 24 与 npm。

```sh
npm ci
npm run dev
```

生产构建使用 `npm run build`，通过 `npm run preview` 检查 `dist/`。Vercel 使用 Vite 静态构建，构建命令为 `npm run build`，输出目录为 `dist`，无需环境变量。

## 操作

拖拽或用方向键环视，滚轮、双指捏合或 +/- 缩放。地图和街区列表可以定位镜头。点击画面中的车辆，或从车辆列表里选择车辆并跟随。按 R 或使用回到全景按钮复位。

用模拟控制台暂停、调整流速和城市时间。晴朗、薄雾、降雨可手动覆盖，也可以恢复自动天气。移动端用舞台下缘入口打开城市导航和模拟控制台。支持减少动态效果设置，WebGL 2 不可用时会使用同一模拟的交互式 2D 地图。

## 代码结构

- `simulation.ts` 定义固定步长的交通、信号、列车停站与天气状态。一次模拟昼夜对应 12 分钟的 1× 播放时间。
- `layout.ts` 与 `world.ts` 用固定种子生成同一座城的建筑、道路、车站、港湾和标牌。
- `renderer.ts` 与 `map.ts` 读取同一份状态绘制 3D 城市、小地图及 2D 降级视图。
- `main.ts` 将用户操作接入模拟和镜头，`ui.ts` 与 `style.css` 提供控制界面。

几何、程序纹理与标牌均在本地生成。字体与 Three.js 的许可在 `public/licenses/`。

## 验证

```sh
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

用 `NEON_TEST_URL` 运行线上验收，用 `NEON_CAPTURE=1` 保存场景截图，用 `NEON_SOAK=1` 启用 60 秒连续运行测试。也可以通过 `NEON_CHROMIUM` 指定已安装的 Chromium。
