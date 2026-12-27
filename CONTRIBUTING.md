# 参与开发 / Contributing

在项目根目录运行 `npm ci` 和 `npm start`。开发时编辑 `src/`、`assets/` 和 `index.html`。独立 HTML、录屏、测试截图和依赖目录只在本地生成。

Start with `npm ci` and `npm start`. Edit the source files, then build the offline version before testing. Keep generated files, captures and installed dependencies out of commits.

## 测试 / Tests

- `npm test` 构建独立文件，验证波次、感染者近战和首关流程。It simulates the wave director for 100 waves per survival mode and checks the first mission in Chrome.
- `npm run test:campaign` 测试五关连续通关。Run `node tools/campaign.mjs --normal` after building to test regular difficulty.
- `npm run test:survival` 验证全部 15 种地图与模式的开局、强化、结算和重开。The scripted player also fights through five zombie waves and two armed waves.
- `node tools/menu-check.mjs` 测试选图和模式切换。Run it against a current offline build.

提交问题时请附浏览器版本、显卡、关卡、模式和复现步骤。修改玩法时请说明如何测试，新增素材请补充 [来源与许可](CREDITS.md)。

For bug reports include the browser version, graphics hardware, mission, mode and steps to reproduce. Explain how to verify changes in a pull request. Document the source and redistribution terms for new assets.

## 实机录制 / Optional recording

在安装了 Chrome、FFmpeg 和 ffprobe 的电脑上，先运行 `npm run build`。以下脚本用游戏里的输入系统驱动角色，录制画布、界面及游戏内部音轨。实际战斗时机因机器而异，重新录制后请检查剪辑点。

Run the commands below with Chrome, FFmpeg and ffprobe installed. The recording script sends simulated inputs and captures the game and its audio. Check the cut points after recording, as combat timing may vary. The original titles use Microsoft YaHei and Bahnschrift.

```sh
node tools/horizontal.mjs op5
node tools/horizontal.mjs op1
node tools/horizontal.mjs op2
node tools/horizontal.mjs op4
node tools/horizontal.mjs op3-blast
node tools/horizontal.mjs endless1
node tools/horizontal.mjs zombies5
node tools/horizontal.mjs zombies5-elite
node tools/horizontal-cut.mjs --titles
node tools/horizontal-cut.mjs --mix
node tools/horizontal-cut.mjs
node tools/horizontal-cut.mjs --plain
```

## 网页版 / Web build

运行 `npm run build` 后，将 `断潮行动.html` 复制为静态站点的 `index.html`。可直接托管在子路径。发布时保留 MIT 和第三方许可信息。

For static hosting, serve the standalone build as `index.html`. The published site uses a separate `gh-pages` branch. Retain all license notices and attribution when publishing your own build.
