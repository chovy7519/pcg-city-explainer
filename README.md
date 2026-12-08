# 🏙️ PCG City Explainer — 3D 城市生成爆款科普演播室 & Agent Skill

> **用真实算法驱动的 3D 移轴微缩沙盘 + 一键垂直爆炸分层拆解 + 手机直放 60fps 标准 MP4 科普视频生成器。**
>
> *An open-source Agent Skill & 100% offline 3D browser studio for turning Procedural City Generation (PCG) and urban algorithms into scroll-stopping interactive visual explainers and 60fps mobile-ready MP4 science videos.*

---

## ✨ 核心亮点

- **🔬 100% 真实几何 / 图论 / 量子约束求解器**：零假动画，浏览器离线实时真算（RK2 张量场积分、香农熵最小优先 + AC-3 波函数坍缩、旋转卡壳最小 OBB 切割、CGA 形状文法、Brandes 全源最短路空间句法）。
- **📷 移轴微缩沙盘摄影滤镜（Tilt-Shift Miniature Lens）**：双遍防锐边渗色移轴浅景深 + ACES 电影色调映射 + 选择性光晕 + 暖调微缩胶片调色，支持 **精装白模 / 暖金微缩 / 工程蓝图 / 暗夜流光** 4 套主题一键切换。
- **💥 全系 3D 垂直爆炸分层拆解（Exploded Urban Layers）**：一键将地形水系、数学向量场、主次路网、街区地皮、玻璃幕墙与摩天大楼群沿垂直轴弹簧悬浮展开，直观透视算法每一层的空间因果。
- **📱 手机 100% 直放的 60fps FastStart 标准 MP4 导出**：内置纯离线 **WebCodecs H.264 (Main/High L4.2) + ISO-BMFF FastStart 封装器**（`ftyp → moov → mdat`），配合固定时间步长零掉帧引擎与 **1.25s 青光激光扫屏切蓝图 + 爆炸分层舒缓环绕** 终幕演出，导出的 `3:4 小红书` / `9:16 抖音` / `16:9 B站` 视频在 iPhone、安卓、微信、剪映均可直接播放。
- **📝 内置爆款科普脚本文案包**：每张算法卡附带「黄金前 3 秒钩子标题」、真实论文/3A 游戏科学彩蛋、30 秒口播脚本与话题标签一键复制，及程序化五声音阶 Web Audio 实时预览音效。

---

## 🚀 快速安装（作为 Agent Skill）

支持 **Antigravity、Claude Code、Codex、OpenCode** 等主流 Coding Agent：

```bash
# 通过 skills CLI 全局安装
npx skills add chovy7519/pcg-city-explainer -g
```

或手动克隆到全局技能目录：

```bash
git clone https://github.com/chovy7519/pcg-city-explainer.git ~/.agents/skills/pcg-city-explainer
```

### 零依赖直接运行 3D 演播室

无需 `npm install`，无需构建工具，克隆后直接用 Chrome / Edge 打开：

```
studio/index.html
```

---

## 🗂 内置 11 大 3D 标杆科普演示（+ 29 卡全谱系图谱）

| # | 演示卡片 | 源码 | 3D 爆炸拆解与招牌交互 |
| :-: | :--- | :--- | :--- |
| **01** | **张量场超流线城市生成** | [demo-tensor-field.js](./studio/demos/demo-tensor-field.js) | 5 层立体拆解（地形水系 → 张量场 → 次干道 → 主干道与跨河拱桥 → 80+ 摩天楼）；左键点击地形实时放置放射/网格场笔刷 |
| **02** | **3D 波函数坍缩 (WFC) 量子造城** | [demo-wfc-city.js](./studio/demos/demo-wfc-city.js) | 4 层模块化 + 径向分离；悬浮香农熵叠加态方块、金色坍缩光束、AC-3 约束传播波纹与右上角实时香农熵矩阵 |
| **03** | **OBB 最小包围盒激光切割** | [demo-obb-split.js](./studio/demos/demo-obb-split.js) | 3 层地皮拆解（临街路缘 → 彩色地块 → 曼哈顿高层）；全息激光切刀、顶点磁吸防碎条冲击波、平方衰减概率曲线 |
| **04** | **CGA 文法摩天大楼逐级派生** | [demo-cga-building.js](./studio/demos/demo-cga-building.js) | 5 层体量分离 + **四面玻璃幕墙向外法向剥离**；全息扫描构建光环、实时高亮 CGA 代码规则栈、多款屋顶文法切换 |
| **05** | **Space Syntax 空间句法商业热力** | [demo-space-syntax.js](./studio/demos/demo-space-syntax.js) | 4 层城市分析透视（底盘 → 建筑肌理 → 对偶路网 → 3D 活力光墙与金色车流）；**左键点击任意红街实时封路重算全城热力** |
| **06** | **代价场各向异性最短路径 (A\*)** | [demo-cost-path.js](./studio/demos/demo-cost-path.js) | 山地坡度/水系代价场 3D 寻路 + 沿轨迹自动雕刻路基、高架桥与山体隧道；点击地面实时切换起点/终点重算最优路线 |
| **07** | **扩展 L-System 道路生长** | [demo-lsystem.js](./studio/demos/demo-lsystem.js) | 4 层拆解（水域地形 → 人口热力目标 → 递归主次路网与跨河桥 → 沿街建筑群）；点击地形投放人口热点吸引海龟路网转向 |
| **08** | **Straight Skeleton 直骨架细分** | [demo-straight-skeleton.js](./studio/demos/demo-straight-skeleton.js) | 4 层建筑屋面拆解（基座 → 建筑体量 → 3D 等速内缩四坡屋顶 → 发光屋脊直骨架）；点击画布循环切换 L/T/U/六边形复杂轮廓 |
| **09** | **Domain Warping 域扭曲 + 坡度导数** | [demo-domain-warp.js](./studio/demos/demo-domain-warp.js) | 4 层地质拆解（实时扭曲山地 → 解析导数 `|∇h|` 绿可建/红禁建分类层 → 河谷聚落 → 坡度探针）；点击地形部署实时坡度探针 |
| **10** | **GaussianCity：3DGS 神经城市提速 60×** | [demo-gaussiancity.js](./studio/demos/demo-gaussiancity.js) | 3 层升维架构（2D BEV 语义图 → 序列化 BEV-Point 特征点云 → 1,200+ 各向异性 3D 高斯椭球）；右上角实时对比 NeRF 0.18 vs 3DGS 10.72 FPS |
| **11** | **Quadtree 四叉树空间索引 vs 暴力搜索** | [demo-quadtree.js](./studio/demos/demo-quadtree.js) | 4 层空间加速拆解（底盘 → 320 栋非均匀城市建筑 → 3D 嵌套四叉树网格 → 红色范围检索探照灯与金色命中激光）；点击任意街区实时实测剪枝倍率 |

---

## 📁 项目结构

```text
pcg-city-explainer/
├── SKILL.md                     # Agent Skill 核心指令与 6 条视觉/科学铁律
├── references/
│   ├── visual-look.md           # 移轴微缩滤镜、4 套主题、ACES 色调与构图规范
│   ├── card-contract.md         # PCGLab.registerCard() 卡片开发与爆炸分层契约
│   └── export-pipeline.md       # WebCodecs FastStart MP4、零掉帧与蓝图扫屏管线
└── studio/                      # 100% 离线可运行的 3D 科普演播室
    ├── index.html
    ├── styles.css
    ├── app.js
    ├── core/
    │   ├── math.js              # 随机种子、噪声、空间哈希、RK2、OBB、空间句法
    │   ├── fx.js                # 夜景窗格贴图、冲击波、车流粒子、爆炸辅助线
    │   ├── audio.js             # 纯 Web Audio 五声音阶 ASMR 预览音效
    │   ├── scene3d.js           # Three.js 渲染、移轴滤镜、光晕、智能运镜
    │   ├── mp4-muxer.js         # 纯 JS 标准 FastStart ISO-BMFF H.264 MP4 封装器
    │   ├── recorder.js          # 1080P 原生 60fps 固定步长录制 + 蓝图激光扫屏
    │   └── registry.js          # 卡片注册表与 29 卡全谱系图谱
    ├── demos/                   # 11 个已上线 3D 科普卡片
    └── vendor/three.bundle.js   # 本地离线 Three.js 运行时
```

---

## 🙌 致谢与灵感来源

本项目在视觉工艺与架构设计上吸收了以下优秀开源科普 Skill 的精髓：
- [`factory-skill`](https://github.com/AirsupHQ/factory-skill)（移轴微缩沙盘摄影滤镜与暖胶片调色理念）
- [`machine-skill`](https://github.com/AirsupHQ/machine-skill) & [`teardown`](https://github.com/elvarofficial/teardown)（3D 爆炸视图、浅色展厅优先原则与确定性帧同步出片）
- [`anatomy`](https://github.com/wheresryan22/anatomy) & [`anima`](https://github.com/Garinmckayl/anima)（先建真实模型再驱动视觉 + 严格科学出处）

## 📄 License

[MIT](./LICENSE) © 2026 chovy7519
