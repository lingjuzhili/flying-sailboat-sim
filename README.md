# 飞行帆船样机 · Flying Sailboat Sim

一个跑在浏览器里的**飞行帆船（flying sailboat）航模模拟器**：6 自由度飞行动力学、程序化生成的海岛场景、可开关的红色拉烟、实时力矢量可视化。用键盘、手柄或真实遥控器（USB Joystick 模式）都能飞。

**在线玩**：<https://lingjuzhili.github.io/flying-sailboat-sim/> · **仓库**：<https://github.com/lingjuzhili/flying-sailboat-sim>

![screenshot](docs/screenshot.png)

---

## 在线打开 / 本地打开

- **在线**：直接在电脑浏览器打开 <https://lingjuzhili.github.io/flying-sailboat-sim/>，无需安装任何东西，也不需要插件宿主。
- **本地**：下载仓库，双击根目录的 `index.html` 即可离线运行（单文件 451 KB，含全部代码与模型，不请求网络）。

推荐浏览器：Chrome / Edge / Firefox 近两年的版本（需要 WebGL）。

## 这架飞机有什么特别的

- **没有副翼**：左右升降舵机械联动，只用一路舵机；滚转完全靠方向舵的侧力 + 大帆的侧向力 + 龙骨上反角耦合出来，所以"打舵 = 转向 + 滚转"。
- **共轴反转双桨**在机头，扭矩自抵消。
- 整机 2.00 m 高、1.37 m 翼展、12 kg 起飞重量、167 N 静态推力（推重比 1.42）。
- **所有舵面都在滑流里**：机头两副对转螺旋桨正对机翼、升降舵和垂尾，所以舵面的有效动压 = 自由流动压 + 滑流附加动压（动量理论 `Δq = T / A_disk`，满油门约 390 Pa，而 15 m/s 时自由流动压才 138 Pa）。**结论：越慢舵越"值钱"**，低速大迎角时升降舵和方向舵不会随速度掉而失效。参数 `slipWash`（0–2）整体缩放这个效应，`pitchWash`（默认 0.75）单独给升降舵打折——平尾只有内侧真正泡在尾流核心里，所以俯仰收得比偏航紧。
- 配平包线（模拟实测）：50 % 油门 87 km/h、70 % 108 km/h、满油门 129 km/h；**可控迎角上限 40°**（30° 以上开始掉升力，但 40° 内仍能稳定保持）。

## 操作

| 键盘 | 手柄 | 作用 |
|---|---|---|
| `W` / `S` | 左摇杆 Y | 俯仰（拉 / 推） |
| `A` / `D` | 左摇杆 X | 方向舵（左 / 右） |
| `Shift` / `空格` | `RT` / `LT` | 油门加 / 减（手柄松开自动回 50 %） |
| `I` | `RB` | 红色拉烟 开 / 关 |
| `L` | — | 力的箭头与名称 开 / 关 |
| `Y` | — | 反转俯仰轴 |
| `V` | — | 切换视角（追尾 / 跑道旁观 / 环视） |
| `P` | `Start` | 暂停 |
| `H` | — | 改平 |
| `N` | — | 回跑道重新起飞 |

鼠标拖拽可转视角，双击复位。

## 画面里能看到什么

- **海岛沙滩机场**：程序化地面（跑道、沙滩、湿沙带、岸线泡沫、会动的涌浪）、236 棵高低错落的树/灌木/花树、150 枚贝壳、远处层叠青山。
- **重心标识**：机身中线、共轴桨轴高度（y=0.13）上的红白四象限小球，位置在升力箭头前方 20 cm（重心 z=−0.20、升力箭头 z=0.00，均在机身中线、桨轴高度 y=0.13）；穿过机身绘制，任何角度都看得见，标签「重心」。
- **力矢量**：升力（绿）、推力（橙）、阻力（蓝）、侧向力（品红）四支半透明箭头，长度正比于力的大小；舵面还有两支细箭头（浅青 = 升降舵、黄绿 = 方向舵），箭头尖端带名称标签，永远正对屏幕。
- **红色拉烟**：从左右翼尖喷出，用"离涡心越近转得越快"的速度分布模拟翼尖涡，烟带会卷成螺旋。
- 坠毁后 1.6 秒自动回到跑道起点。

## 浏览器兼容性

2026-12 在 Windows 上用无头真跑的方式测过（`node tools/check-browsers.cjs`，见下）：

| 浏览器 | 版本 | WebGL 渲染 | 面板 / 7 个分区 | 运行时报错 | 结果 |
|---|---|---|---|---|---|
| Microsoft Edge | 159.0.4402.72 | ✅ | ✅ 264 节点 | 0 | **通过** |
| Google Chrome | 159.0.8154.59 | ✅ | ✅ 264 节点 | 0 | **通过** |
| Mozilla Firefox | 119.0 | ✅ | ✅ 264 节点 | 0；动画循环 70+ 帧 | **通过** |

三个浏览器的中心像素读回值完全一致（137,144,157），说明 WebGL 场景画的是同一个东西。

- **Safari 没有在 Windows 上实测**（Windows 没有现代 Safari）。静态审查：只用了 **WebGL 1**（不依赖 WebGL 2 / 扩展）、语法为 ES2015 级别（class / const / 模板字符串 / Set / 展开，没有可选链、nullish、箭头函数、async）、CSS 只用到 flex gap / `inset` / CSS 变量 / `backdrop-filter`（已补 `-webkit-` 前缀）。按这些特性的最低版本推算，**Safari 15+（2021 年秋以后）应可正常运行**；Safari 14 可能有个别布局差异。iOS / iPadOS 未测。
- **必须支持 WebGL**：不支持时页面会显示一条降级提示，不会白屏。
- `file://` 直接双击打开在 Chrome / Edge / Firefox 都可以（页面完全自包含，不请求任何网络资源）；不需要起服务器。
- 手柄走浏览器 Gamepad API，三家都支持；没有手柄时键盘 / 鼠标照常可用。
- Firefox 119 是 2023 年的版本，已经能通过全部探针项，说明更新的 Firefox 也没问题。

### 复跑兼容性检查

```bash
node tools/check-browsers.cjs           # 自动发现 Edge / Chrome / Firefox 并逐一跑
node tools/check-browsers.cjs firefox   # 只测某一个（edge / chrome / firefox）
```

Chromium 系用 `?probe=1` + `--dump-dom` 读内置探针；Firefox 用本地 HTTP + 注入的 beacon 回传同一份探针（还会统计 `requestAnimationFrame` 帧数确认动画循环在跑）。每个通过的浏览器会在 `standalone/` 里留一张 `check-<浏览器>.png` 截图。

## 目录结构

```
index.html                构建好的单文件版（GitHub Pages 入口）
standalone/               同一个单文件版 + 截图
src/                      插件源码（按序号拼接成 client.js）
client.js                 构建产物（DSH 插件用）
tools/                    构建与自检脚本
docs/                     文档与截图
```

### 重新构建

```bash
node tools/build.cjs        # 生成 client.js 与 standalone/flying-sailboat.html
node tools/selftest.cjs     # 139 项无头自检
node tools/check-standalone.cjs   # 用 Edge 无头真跑一遍出图检查
node tools/check-browsers.cjs     # Edge / Chrome / Firefox 三个浏览器逐一探针测试
```

构建后把 `standalone/flying-sailboat.html` 复制成根目录的 `index.html` 再提交即可。

## 发布（GitHub Pages）

1. 在 GitHub 新建仓库（公开），把本目录内容推上去；
2. 仓库 **Settings → Pages**，Source 选 `Deploy from a branch`，分支 `main`、目录 `/ (root)`，保存；
3. 等 1 分钟，访问 `https://<用户名>.github.io/<仓库名>/`。

不用 GitHub 也可以：把整个目录拖到 **Netlify Drop**（netlify.com/drop）或 **Cloudflare Pages**，几秒就能得到一个公网地址。

## 作为 DSH 插件使用

这个项目同时是一个 DeepSeek Harness 客户端插件（`package.json` 里的 `dsh` 字段）。在 DSH 里通过 `plugin_manager` 安装本目录即可在侧边栏出现「飞行帆船样机」面板。单文件版则是同一份代码的独立渲染，两者共用 `src/`。

## 说明

- 模型几何全部由代码参数化生成（或由作者导出的 STL 打包），场景贴图全部程序化，仓库里没有第三方美术资源。
- 飞行模型是按作者实机测量参数（12 kg / 167 N / 1.2 m² 升力面积 / 129 km/h 极速）反推标定的，**用于设计验证与娱乐，不用于真实飞行训练**。
- 参考画面风格来自作者自己的试飞视频。

## License

[PolyForm Noncommercial License 1.0.0](LICENSE) —— **不可商用**。

- **可以**：个人学习、研究、爱好项目、娱乐；学校 / 慈善 / 公共科研 / 政府机构等任何**非商业目的**的使用；修改、分享、再发布（保留许可与版权声明，不得转授权）。
- **不可以**：任何**商业用途** —— 出售、商业授权、放进商业产品或服务里、用于收费培训 / 演示 / 广告变现等。
- **不提供担保**：按现状提供（as is）。
- 想商用？请另行联系作者取得商业授权。
