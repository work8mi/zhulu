# 逐鹿中原 · 灰模 MVP

这是《逐鹿中原》的最简可玩灰模。当前版本只验证黄巾营寨的一条循环。

> 找到敌人 → 打到技能石或装备 → 换技能或装备 → 看到招式改变 → 再刷一局

## 本轮工程方法

开发流程参考了 [awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) 中的 game loop、快速原型、输入系统和性能优化工作流。技能仓库只作为开发期参考，不会打包进游戏运行目录。

## 打开游戏

直接双击 `index.html`。推荐使用 Chrome 或 Edge。

右侧「测试台」可以切换固定场景、逐帧推进、运行全部自检和输入控制台命令。测试场景不会覆盖正常局的本地存档。

## 控制台命令

游戏页面右侧控制台和浏览器开发者工具都可以调用 `window.zl`。

```js
zl.scene("volley", 42)
zl.cmd("cast Q 900 740")
zl.step(1000)
zl.state()
zl.inspect()
zl.test()
```

常用命令也可以直接输入右侧控制台。

```text
scene boss 42
step 800
state
hit 1 530
revive
retry
atlas
map grain 42
```

输入 `help` 查看完整命令表。`give`、`warp`、`hit`、`hurt`、`spawn` 只允许在测试场景中执行。

`state()` 适合调试完整内部状态。`inspect()` 是给 AI 和自动化测试使用的稳定精简状态，包含场景、阶段、玩家、技能、装备、敌人和最近事件。

`atlas()` 返回三张异界战场的可读目录。回到营地后可以用 `map grain 42`、`map arsenal 42` 或 `map thunder 42` 出征。每张图会根据种子选择一个战场词条，击杀累积威胁后可能引来援军，完成后记录区域进度并获得朱砂。

## 自动测试

需要 Node.js 22 或更高版本。

```powershell
npm test
npm run check
npm run properties
npm run perf
npm run verify
```

测试覆盖鼠标移动与撤离、QWERT 技能、辅助兼容、火矢分裂与折返、Boss 预警、复活、掉落保障、做装、存档和确定性重放。

`properties` 会跨多个固定种子检查固定步长、生命与法力边界、事件序列、词条唯一性、弹道命中上限、存档往返和测试指令隔离。

`perf` 会分别测量空场景和 Boss 战场景的模拟吞吐量。它用于比较改动前后的同机结果，不能替代浏览器帧时间验收。

`verify` 串联逻辑回归、属性测试和命令行回归，适合交给 AI 在每次改动后执行。

不变量、证明草图和已知反例记录在 [`INVARIANTS.md`](INVARIANTS.md)。

本阶段说明记录在 [PHASE-02-ENDGAME.md](PHASE-02-ENDGAME.md)。

浏览器回归测试需要本机安装 Chrome 或 Edge。

```powershell
node browser-check.js
```

它使用临时浏览器配置，不读取玩家的正常存档。需要截图时使用 `node browser-check.js --screenshots`，截图会写入 `.qa/`。

命令行可以把每条命令加引号，也可以用分号串联。

```powershell
node cli.js "scene volley 42" "cast Q 900 740" "step 1000" inspect
node cli.js "scene boss 42; step 800; inspect"
```

## 当前范围

已做灰模

- 一张黄巾营寨
- 鼠标移动、左键连攻、右键撤离或施法、QWERT
- 火矢、横斩、震地
- 分裂、穿透、扩散、疾风、吸血
- 迅捷、坚守两个光环
- 普通怪、弓兵、黄巾力士、黄巾守将
- 白装、蓝装、稀有、传奇回锋
- 加词条三选一、传奇提取和赋予
- 有限复活、通关、失败和重刷
- 浏览器本地存档
- 控制台场景和自动测试接口
- 白马粮道、广宗军械营、巨鹿雷坛三张异界战场
- 战场词条、威胁增援、区域完成次数和异界地图面板
- 白马粮道、广宗军械营、巨鹿雷坛三张异界战场
- 战场词条、威胁增援、区域完成次数和异界地图面板

暂缓完整剧情、四势力、导师转职、升华、天赋大盘、三才符、朱砂拓印、联机和商业化。当前异界切片只验证选图、战场变化、威胁增援和重复挑战，尚未接入完整六档难度与赛季符文。
