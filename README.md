# 断潮行动 · Breakwater

**[在线试玩 / Play](https://lookme2012.github.io/Breakwater-FPS/)　·　[离线单文件 / Download](https://github.com/lookme2012/Breakwater-FPS/releases/latest/download/Breakwater.html)　·　[30 秒实机 / Gameplay MP4](https://github.com/lookme2012/Breakwater-FPS/releases/latest/download/Breakwater-30s.mp4)　·　[English](#english)**

[![断潮行动实机画面，直升机飞过夕阳下的隔离车站](docs/media/breakwater.jpg)](https://lookme2012.github.io/Breakwater-FPS/#op5)

由 [抓耳挠腮](https://github.com/lookme2012) 使用 **Codex 和 Three.js** 制作的单人第一人称射击游戏。从挪威海岸的水电站出发，穿过货运港、油库和船坞，夺回隔离车站的信号系统。入夜后，同样的五张地图会迎来感染者。

## 开始游戏

用支持 WebGL 2 的桌面浏览器打开[在线版](https://lookme2012.github.io/Breakwater-FPS/)，或从 [Releases](https://github.com/lookme2012/Breakwater-FPS/releases/latest) 下载 `Breakwater.html`，双击即可离线游玩。推荐使用 Chrome 或 Edge、鼠标和键盘。游戏界面为简体中文。

起点周围 **5 米** 内可以一直准备。离开准备区或按 **F** 后，5 秒倒计时开始。首批敌人从至少 17 米外接近。准备期不计入行动用时。

| 模式 | 玩法 |
| --- | --- |
| [战役](https://lookme2012.github.io/Breakwater-FPS/#op1) | 选择水电站、货运港、油库、船坞或隔离车站。清场后操作终端，守住目标并撤离。 |
| [无尽](https://lookme2012.github.io/Breakwater-FPS/#endless1) | 抵挡持枪小队。每波结束补给并休整 9 秒，选择火力、护甲或快换强化。 |
| [僵尸](https://lookme2012.github.io/Breakwater-FPS/#zombies5) | 在夜间对抗普通、快速和重型感染者。利用掩体躲开扑击，每五波迎战重型尸潮。 |

| 冷雾断流 · Whiteout | 重型尸潮 · Outbreak |
| --- | --- |
| [![油库的手雷爆炸和油桶](docs/media/oil-yard.jpg)](https://lookme2012.github.io/Breakwater-FPS/#op3) | [![夜间车站的近战](docs/media/outbreak.jpg)](https://lookme2012.github.io/Breakwater-FPS/#zombies5) |

### 操作 / Controls

| 输入 / Input | 动作 | Action |
| --- | --- | --- |
| WASD · 鼠标 / Mouse | 移动、转向 | Move and look |
| 左键 / 右键 | 开火 / 按住瞄准 | Fire / hold to aim |
| Shift · Space | 冲刺、跳跃 | Sprint and jump |
| C · Ctrl | 蹲伏，冲刺时滑铲 | Crouch or slide while sprinting |
| R · G | 换弹、投掷手雷 | Reload and throw a grenade |
| F | 开始倒计时、按住接入终端、提前迎战 | Start, hold to interact, or skip rest |
| 1 · 2 · 3 | 波间强化火力、护甲、快换 | Upgrade damage, armor or reload speed |
| P · Esc | 暂停，生存模式可主动结算 | Pause or end a survival run |

## English

**Breakwater** is a single-player FPS built with **Codex and Three.js** by [抓耳挠腮](https://github.com/lookme2012). Play five campaign missions, defend against endless armed squads, or fight infected dockworkers, sprinters and heavy divers at night. All three modes work on every map.

[Play in your browser](https://lookme2012.github.io/Breakwater-FPS/) or [download one HTML file](https://github.com/lookme2012/Breakwater-FPS/releases/latest/download/Breakwater.html) for offline play. Use a desktop browser with WebGL 2, a keyboard and a mouse. The interface is in Simplified Chinese. Select **战役模式** for Campaign, **无尽模式** for Endless, or **僵尸模式** for Zombies, then click **开始行动** or press Enter.

Stay within five meters of spawn for as long as you need. Press F or walk out to begin the five-second countdown. In survival modes, choose one upgrade during each nine-second break. Best scores and settings are stored locally in your browser.

## 本地开发 / Development

需要 Node.js 20.6 或更新版本。Use Node.js 20.6+ and npm.

```sh
npm ci
npm start
```

浏览器打开 [http://127.0.0.1:8732](http://127.0.0.1:8732)。Open the local URL after starting the server. Use the development server for `index.html`. For a standalone file, run the build command below.

```sh
npm run build
```

生成的 `断潮行动.html` 包含游戏代码、模型、贴图与许可信息。The release file is the same offline build renamed to `Breakwater.html`.

| 路径 | 用途 / Purpose |
| --- | --- |
| `src/operations.js`, `src/director.js` | 关卡配置、开局保护与波次 / Missions, deployment and waves |
| `src/enemies.js`, `src/infected.js` | 寻路、骨骼动画与受击 / Navigation, animation and hit reactions |
| `src/game.js`, `src/weapon.js`, `src/physics.js` | 战斗、枪械、移动与投掷 / Combat, weapon handling and physics |
| `assets/` | 已打包的场景模型和贴图 / Game-ready models and textures |
| `tools/` | 构建、录制和验证 / Build, capture and test scripts |

**测试 / Tests**　浏览器测试需要本机安装 Chrome。The browser tests require Google Chrome.

```sh
npm test
npm run test:campaign
npm run test:survival
```

更多开发与录屏说明见 [CONTRIBUTING.md](CONTRIBUTING.md)。See the contributing guide for test coverage and recording instructions.

## 许可 / License

原创项目代码按 [MIT](LICENSE) 许可发布。第三方素材保留各自许可。Three.js 使用 MIT 许可，Poly Haven 素材采用 CC0，NVIDIA SimReady 衍生模型采用 [CC BY 4.0](SIMREADY_LICENSE.txt)。

The MIT license applies to original project code. Keep the separate third-party notices when redistributing the game. [Credits, source links and modifications](CREDITS.md).
