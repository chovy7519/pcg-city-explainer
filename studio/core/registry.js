/* ==========================================================================
 * PCG Visual Lab — Algorithm Card Registry & 29-Card Roadmap Catalog
 * Each live card registers itself via PCGLab.registerCard(cardDef).
 * ========================================================================== */
(function (global) {
  'use strict';
  const PCGLab = (global.PCGLab = global.PCGLab || {});

  PCGLab.MODULES = [
    { id: 'all', label: '全部模块' },
    { id: 'pipeline', label: '01 五段式流水线' },
    { id: 'roads', label: '02 道路网 9 派' },
    { id: 'blocks', label: '03 街区与地块' },
    { id: 'buildings', label: '04 建筑 CGA & 噪声' },
    { id: 'neural', label: '05 神经城市前沿' },
    { id: 'eval', label: '06 评估与工程加速' }
  ];

  // Full 29-card catalog matching implementation_plan.md (lights up automatically as cards register)
  PCGLab.ROADMAP = [
    { id: 'pipeline-e2e', num: '01', module: 'pipeline', batch: 'Batch 4B', title: '五段式城市生成全流水线', subtitle: '地形 → 路网 → 街区 → 地块 → 3D建筑 → 评估同城联动', formula: 'Terrain → Roads → Blocks → Lots → Buildings → Eval' },
    { id: 'pipeline-layered', num: '02', module: 'pipeline', batch: 'Batch 4B', title: '分层解耦架构与手作地标锚点', subtitle: '3D 垂直爆炸分层 · 30% 锚点约束 + 70% 程序化填充', formula: 'City = Anchor_handcrafted ⊕ PCG_fill(seed, constraints)' },
    { id: 'road-lsystem', num: '03', module: 'roads', batch: 'Batch 3A', title: '扩展 L-system 道路生长', subtitle: '字符串重写 + 海龟几何 + 全局目标与水域地形避让', formula: 'Axiom → F[+F]F[-F]  |  Turtle + Map Constraints' },
    { id: 'road-priority-queue', num: '04', module: 'roads', batch: 'Batch 3A', title: '优先队列段生长 + 局部约束三规则', subtitle: '按时间延迟 tᵢ 均匀扩张 · 相交 / 吸附 / 延展十字', formula: 'pop min(tᵢ)  |  Action: Intersect / Snap / Extend' },
    { id: 'road-tensor-field', num: '05', module: 'roads', batch: '标杆', title: '张量场超流线道路生成', subtitle: '网格场 + 放射场 + 滨河顺岸叠加 · RK2 积分与限额跨河桥', formula: 'T(p) = Σ wᵢ·Tᵢ(p)  |  pₙ₊₁ = pₙ + h·v(pₙ + ½h·v(pₙ))' },
    { id: 'road-cost-path', num: '06', module: 'roads', batch: 'Batch 3A', title: '代价场各向异性最短路径 (A*)', subtitle: '山地坡度/水系代价场寻路 + 沿轨迹雕刻路基桥隧', formula: 'Cost(e) = len · (1 + w₁·|∇h|² + w₂·Water)' },
    { id: 'road-abm', num: '07', module: 'roads', batch: 'Batch 3B', title: '多智能体 (ABM) 经济涌现路网', subtitle: '聚落高频通行流量驱动道路从土路自动升级为主干高架', formula: 'Qₑ(t+1) = decay·Qₑ(t) + Σ trips → Tier(Qₑ)' },
    { id: 'road-template', num: '08', module: 'roads', batch: 'Batch 3B', title: '模板 / 范例驱动路网组装', subtitle: '提取真实路口与街区原型库 · 拓扑对齐拼接成网', formula: 'arg min D_KL(P_generated ‖ P_exemplar)' },
    { id: 'road-axis-split', num: '09', module: 'roads', batch: 'Batch 3B', title: '递归长轴分割层级路网', subtitle: '沿长轴切两半中间留路 · 路宽随递归深度自然衰减', formula: 'Split(longAxis) → W_road(d) = W₀ · 0.72ᵈ' },
    { id: 'road-voronoi', num: '10', module: 'roads', batch: 'Batch 3B', title: 'Voronoi + 位移扰动与圆角平滑', subtitle: '泰森多边形功能区 → Lloyd 松弛去细胞感 → Bézier 平滑', formula: 'Voronoi(S) → Lloyd Relax → Quadratic Bézier' },
    { id: 'road-wfc', num: '11', module: 'roads', batch: '爆款标杆', title: '3D 波函数坍缩 (WFC) 量子造城', subtitle: '挑选最小香农熵格坍缩 + 邻接约束波纹传播生成零断头街块', formula: 'H(c) = -Σ pᵢ log₂ pᵢ  |  Collapse min H → AC-3 Propagate' },
    { id: 'block-left-turn', num: '12', module: 'blocks', batch: 'Batch 4A', title: '最小左转面遍历提取街区', subtitle: '半边有向路网逐路口选最小左转边 · 枚举闭合街区面', formula: 'next(u→v) = arg min θ_left(v→w)  |  Area > 0' },
    { id: 'lot-obb-split', num: '13', module: 'blocks', batch: '标杆', title: 'OBB 最小包围盒递归切割 + 概率衰减', subtitle: '枚举多边形边拟合最小 OBB · 短轴切分与四条概率终止规则', formula: 'min Area(OBB(θᵢ))  |  P(violate, k) = p₀^(2ᵏ)' },
    { id: 'lot-snap-threshold', num: '14', module: 'blocks', batch: 'Batch 4A', title: '分割线吸附阈值防碎条地块', subtitle: '对比关闭 vs 开启 Snap 阈值 · 自动消除尖锐无效废地', formula: 'dist(cut, vᵢ) < τ_snap  ⇒  snap(cut → vᵢ)' },
    { id: 'lot-straight-skeleton', num: '15', module: 'blocks', batch: 'Batch 4A', title: 'Straight Skeleton 直骨架细分', subtitle: '多边形各边等速内缩形成 3D 屋脊骨架 · 适配细长郊区地块', formula: 'Wavefront Inward Offset → Ridge Skeleton → Trim' },
    { id: 'bldg-cga-grammar', num: '16', module: 'buildings', batch: '标杆', title: 'CGA Shape 文法逐级派生', subtitle: 'Lot → Extrude → Setback → Comp → Split → Repeat 建楼', formula: 'Lot → Extrude(H) → Comp(f){ side: Split(y){Repeat} }' },
    { id: 'bldg-push-pop', num: '17', module: 'buildings', batch: 'Batch 4A', title: 'CGA Push/Pop 坐标栈与上下文规则', subtitle: '3D 局部坐标轴压栈悬挑 + 邻近遮挡检测自动关窗', formula: 'Push() · T/R · OcclusionCheck(adj) · Pop()' },
    { id: 'noise-fields-3d', num: '18', module: 'buildings', batch: 'Batch 4B', title: 'Perlin / Worley / fBm 程序化连续场', subtitle: '3D 地形与人口密度场实时切换与多八度分形叠加', formula: 'fBm(p) = Σ Aⁱ · noise(2ⁱ · p)  |  Worley(F₂ - F₁)' },
    { id: 'noise-domain-warp', num: '19', module: 'buildings', batch: 'Batch 4B', title: 'Domain Warping 域扭曲 + Uber 坡度导数', subtitle: '二次域扭曲造自然河谷 + 解析导数区分平地可建与陡坡禁建', formula: 'f(p + w·f(p))  |  |∇h(p)| < θ_build' },
    { id: 'neural-infinicity', num: '20', module: 'neural', batch: 'Batch 5A', title: 'InfiniCity：BEV 无限外推 + 单目升维', subtitle: '2D 鸟瞰语义块 Outpainting 无限扩展 → 高度场升维 3D', formula: '2D Diffusion Outpaint → Monocular Height Lift' },
    { id: 'neural-citydreamer', num: '21', module: 'neural', batch: 'Batch 5A', title: 'CityDreamer：建筑实例场与背景分离', subtitle: '道路绿地走 Stuff 场 + 每栋楼独立 Instance 场无变形融合', formula: 'Scene = NeRF_stuff ⊕ ⋃ NeRF_instance(id)' },
    { id: 'neural-gaussiancity', num: '22', module: 'neural', batch: 'Batch 5A', title: 'GaussianCity：BEV-Point + 3DGS 提速 60×', subtitle: '点云序列化单次前向泼溅数千 3D 高斯椭球（10.72 FPS）', formula: 'BEV-Point → Serializer → G(μ, Σ, α, c)' },
    { id: 'neural-blockfusion', num: '23', module: 'neural', batch: 'Batch 5A', title: 'BlockFusion：潜在 Tri-plane 重叠外推', subtitle: 'XY/XZ/YZ 三平面特征编码 + 25% 重叠区锚定无限扩张', formula: 'z_next = Diffuse(z | Overlap_25%(Tri-Plane))' },
    { id: 'neural-cityx', num: '24', module: 'neural', batch: 'Batch 5A', title: 'CityX / Unreal MCP：LLM 编排 PCG 管线', subtitle: '自然语言指令 → Agent 工具调用流实时重塑 3D 城市', formula: 'Prompt → Multi-Agent Plan → PCG Tool Calls' },
    { id: 'eval-space-syntax', num: '25', module: 'eval', batch: '标杆', title: 'Space Syntax 空间句法：集成度与选择度', subtitle: '全源最短路量化街道商业活力 · 点击封路全城热力瞬间重算', formula: 'Integration(i) ∝ (k - 1) / Σ d(i, j)  |  Choice = Betweenness' },
    { id: 'eval-fractal-dim', num: '26', module: 'eval', batch: 'Batch 5B', title: '城市分形维数 (Box-Counting) 真实感校验', subtitle: '多尺度 3D 计盒网格扫描 + 双对数斜率 D ∈ [1.6, 1.9] 校验', formula: 'D = lim(ε→0) log N(ε) / log(1/ε)' },
    { id: 'eng-quadtree', num: '27', module: 'eval', batch: 'Batch 5B', title: 'Quadtree 四叉树空间索引 vs 暴力搜索', subtitle: '实时对比 400 节点全城扫描 vs 四叉剪枝局部 7 次命中', formula: 'Query Time: O(log N + k)  vs  O(N²)' },
    { id: 'eng-sat-push', num: '28', module: 'eval', batch: 'Batch 5B', title: 'SAT 分离轴碰撞推离散布建筑', subtitle: '逐帧绘制最小穿透向量 MTV 推开重叠楼体，超时自动剔除', formula: 'MTV = arg min_axis overlap(Proj_A, Proj_B)' },
    { id: 'eng-grounding-winding', num: '29', module: 'eval', batch: 'Batch 5B', title: '实操避坑三连：绕向 / 贴地 / Mesh 焊接', subtitle: 'Shoelace 绕向修复缺墙 · 地形贴地防埋楼 · 空间哈希缝合裂缝', formula: 'Area < 0 → Reverse  |  Raycast Y  |  3×3 Hash Weld' }
  ];

  PCGLab.cards = [];

  PCGLab.registerCard = function (cardDef) {
    const idx = PCGLab.cards.findIndex((c) => c.id === cardDef.id);
    if (idx >= 0) {
      PCGLab.cards[idx] = cardDef;
    } else {
      PCGLab.cards.push(cardDef);
    }
  };

  PCGLab.getCard = function (id) {
    return PCGLab.cards.find((c) => c.id === id) || PCGLab.cards[0] || null;
  };
})(window);
