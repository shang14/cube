# cube — 立方体切面交互演示

线上：https://cube.drkooo.com/
仓库：https://github.com/shang14/cube （分支 main、ui-test，目前都在 f28108d "init vite app"，2026-02-13）
部署：push 到 GitHub → Cloudflare 自动构建部署。**push 到 main = 直接上线**，新功能先在单独分支做，确认后再合并。
（Cloudflare 的构建设置推测是 `npm run build` / 输出 `dist`，需在 Cloudflare 控制台确认。）

工作方式：以本地 `~/demo/cube` 为准。Claude 可以执行 git 提交和推送，但**提交和推送前必须先征求用户同意**（说明要提交哪些文件、提交信息、推送到哪个分支）。日常开发在 `ui-test` 等分支上进行，不直接推送 main。

相关仓库：
- `~/github_code/drkooo-site`：主站 drkooo.com（Astro）
- `~/github_code/cubeCut_web`（shang14/cubeCut_web）：2025-07 的早期 Astro+Vue 骨架，已不用。
  但页面规划“例题讲解 / 练习题 / 自由切割”可作为将来整站结构参考。

## 技术栈与命令

- Vite 7 + three 0.182 + gsap 3.13，纯 JS，无框架
- `npm install` / `npm run dev`（5173，host 开放）/ `npm run build` / `npm run preview`
- `npm test`：vitest，跑 `test/*.test.js`（截面计算 + 三原则作图的回归测试）。**改几何 / 作图代码后必须跑。**
- `dist/` 和 `media/` 在 .gitignore 里

## 文件结构

| 文件 | 内容 |
|---|---|
| `index.html` | 全部 UI 标记：左上 HUD、右侧面板（点 P/Q/R 的边选择 + t 滑块/数字框、快速吸附、示例、锁定、受験向け结果（1辺の長さ输入、形、辺の比、体積）、教学模式按钮、状态） |
| `src/main.js` | 场景、UI、教学模式（约 710 行） |
| `src/geometry.js` | 纯几何计算：`verts` / `edgeDefs` / `edgeMap`、`edgePoint`、`buildPlane`、`planeCubeSection`、`polygonPerimeter`、`polygonArea`。不碰 DOM 和场景，可在 Node 里测试 |
| `src/construction.js` | “切割三原则”作图步骤生成 `buildConstruction(given)`：按面传播，优先级 ①同面两点相连 → ②平行面切线平行 → ③切线与棱的延长线交点。返回 points（given/vertex/section/ext）、steps（rule, face, text, segments, newPoints, aux 虚线）、polygon、complete/reason。纯几何，可在 Node 测试 |
| `src/analysis.js` | 受験向け答案 `analyzeSection([{edge, t: Frac}])`：BigInt 分数精确计算（单位立方体 [0,1]³），返回形状名（正三角形/二等辺三角形/正方形/長方形/ひし形/平行四辺形/等脚台形/台形/五角形/正六角形…）、各交点所在棱和比 u、`isFace`、两部分体积（包除原理公式）。`fracFromT`：t → 分数（小数 2 位一致的常见分母 2,3,4,5,6,8,10,12，否则 1/100）。`intRatio`、`mixed`（帯分数） |
| `test/analysis.test.js` | 22 个测试：分数转换、各形状、体积比（含锥台 7:17 等）、交点比、同面、40 个随机例与数值积分对照 |
| `test/geometry.test.js` | 12 个测试：菱形、正六边形、正三角形、梯形、对角矩形、含棱矩形、同面、任意点、共线/重合、凸性检查 |
| `test/construction.test.js` | 9 个测试：典型题的规则顺序和截面顶点名、③ 的延长线交点、同面、无法开始、全部棱组合 × t∈{0,1/3,1/2,1} 扫描（作出的线段必须覆盖整个截面） |
| `src/styles.css` | 样式 |
| `cube_cut.py` | Manim 场景 `CubeSliceByAIJ`：A + BF中点(I) + DH中点(J) 的切割动画，输出在 `media/`（不进 git）。`manim -pqh cube_cut.py CubeSliceByAIJ` |

### main.js 的结构（按出现顺序；几何部分已移到 geometry.js）

1. 场景搭建：scene / camera(5.4,4.4,6.4) / renderer / OrbitControls / 灯光；所有物体放在 `root` Group 里
2. 几何定义：从 `./geometry.js` 导入 `verts`（边长 2，中心在原点）、`edgeDefs`（12 条边，名字 = 起点→终点）
3. 显示对象：半透明立方体、顶点标签 `makeLabel`（canvas sprite）、可点选的边 `pickableEdges`、
   用户点 `userPoints`、三角形框 `triangleLine`、截面 `sectionMesh` / `sectionEdge` / `sectionVertexGroup`
4. 状态：`pointState`（[{edge, t}] × 3）、`activePoint`、`appState`（validSection, sectionPoly, teaching{running, step, autoPlaying...}, pointsLocked）
5. 几何计算（在 `src/geometry.js`）：
   `edgePoint` → `buildPlane`（三点求法向量，共线返回 null）→ `planeCubeSection`（与 12 条边求交、去重、
   `orderedPolygon` 按角度排序）→ `polygonPerimeter` / `polygonArea`
6. 更新流程：UI 事件 → `pointState` → `updateSceneFromState()` → `updateSection()` → `updateMetrics()` + `refreshTeachingVisualState()`
7. 交互：下拉框、滑块、数字框、吸附按钮、示例按钮、Raycaster 点击边（设置活动点所在的边）
8. 教学模式（三原则作图）：开始时 `rebuildConstruction()` 调 `buildConstruction`；`setTeachStep(0..n+1)`：
   0 = 三个已知点，1..n = 作图步骤（`renderConstruction` 在 `constructionGroup` 里画线段、新点、虚线延长线、当前面高亮），
   n+1 = 完成（显示截面，相机转向截面法线）。底部字幕 `#teach-caption` 显示规则名 + 说明。
   教学中改点会重新生成步骤。自动播放用 setTimeout（autoDelayMs 3200）
9. 受験向け结果：`updateSceneFromState` 里每次 `rebuildConstruction` + `renderSectionLabels`（切り口顶点名 I,J,K… 在非教学时显示）+ `updateResults`（调 analyzeSection，用 construction 的名字对应点）。
   点名 `POINT_NAMES = P/Q/R`；显示用的 t 也经过 `snapT`（= fracFromT），保证 3D、作图、答案是同一个点
10. 渲染循环 `tick`：截面发光呼吸效果

### 坐标约定（重要）

`verts`（geometry.js）是 A(-1,-1,-1) B(1,-1,-1) C(1,1,-1) D(-1,1,-1) E(-1,-1,1) F(1,-1,1) G(1,1,1) H(-1,1,1)。
- Manim（z 轴朝上）里：ABCD 是底面、AE 竖直 → 和教材一致。
- Three.js（y 轴朝上）里同一组坐标：ABCD 变成竖直的面，AE 朝向镜头 → **和教材不一致**。
- 修法：所有物体都在 `root` 下，`root.rotation.x = -Math.PI / 2` 即可让 AE 竖直（ABCD 在下）；
  想让 ABCD 在上，用 `+Math.PI / 2`。点选边用世界坐标射线，不受影响。调整后要重新检查相机初始角度和标签偏移。

## 已验证（2026-12-08，用独立 Python 程序对照）

全部一致：正六边形（AB/BC/CG 中点，面积 5.1962）、正三角形（B,D,E，3.4641）、梯形、对角矩形（A,C,G，5.6569）、
任意点（AB 1/3, CG 2/3, HE 1/4）；共线、重复点 → “三点无效”；三点同面 → 截面为该面（面积 4）。控制台无报错。

## 产品方向

- 对象：日本中学受験（小学生 + 家长）。UI 已全部改为日语（2026-12-21；字体优先 Hiragino / Noto Sans JP，不要把 PingFang SC 放在前面，否则汉字会显示成中文字形）。代码注释仍是中文。
- 收费构想：免费版（正方体、三点、切面形状）+ 一次性“通行证”（1 年 / 到考试为止，Stripe Checkout，写 `pro_until`）。
  付费功能候选：三原则作图教学、交点位置与体积、长方体、二次切割、保存。

## 待办（按优先级）

1. ~~教学模式改成“切割三原则”作图步骤~~（2026-12-08 完成，ui-test 分支）。
   全组合扫描（12³ 棱 × 6 个 t 值，34 万例）：99.1% 能作完且正确；0.9% 是“三点两两不同面”，无法用三原则开始，
   目前只给说明并直接显示截面。后续：这类题的辅助作图（投影法等）。
2. ~~输出改成中学受験会问的东西~~（2026-12-21 完成）：形の名前、辺の比と長さ（帯分数）、体積比と体積。周长/面积小数已从界面去掉
   （`polygonPerimeter` / `polygonArea` 仍在 geometry.js 和测试里）。后续可加：切り口の面積（分数，当形状简单时）。
3. 坐标朝向修正（见上）。
4. 输入方式：t∈[0,1] → “AB 上，从 A 起 2cm” 或 “AP:PB = 1:2”。
5. 布局：820px / 390px 宽时面板挡住立方体下半部分，1024px 时挡住右侧 → 可收起的底部面板，横屏左右并排。
   标签重叠（A 与 P1、G 与截面）。
6. “切开后”效果：两部分沿切面分开的动画（也可用于短视频）。
7. ~~几何函数拆到 `src/geometry.js` + vitest~~（2026-12-08 完成）
