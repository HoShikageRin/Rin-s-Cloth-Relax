import { CannonCloth } from './cannon-cloth.js';
import { initWasmCloth, getWasmCloth } from './wasm-cloth.js';

// Kick off the local WASM fetch once. The solver stays on the JS path until
// the module is ready, so a missing/blocked .wasm never breaks the cloth.
initWasmCloth();
// ==============================================================
// 🧵 通用布料求解器（ClothSolver）
// XPBD is selected through params.engine. It uses accumulated multipliers per
// substep, compliance / h², raw inverse masses, and unilateral bend/stretch
// constraints. The comments below describe the preserved legacy PBD path.
// Bending remains a second-neighbor distance approximation, not a dihedral model.
// --------------------------------------------------------------
// 经典模式与低配模式共用这一套热循环，差别只在于质量档位
// （迭代上限 / 自碰撞频率 / 单步时间预算）。这样性能优化只需做一次，
// 也不会再出现「两种模式手感不一致」的老问题。
//
// 算法参考：本机安装的 Blender 4.2.3 LTS（blender-v420）
//   · 参数定义：bpy.types.ClothSettings / ClothCollisionSettings
//       quality                = 每帧子步数（默认 5），dt = 1/quality
//       tension / compression / shear / bending_stiffness 与对应 *_damping
//       air_damping（线性空气阻力，没有 v² 项）/ collider_friction 等
//       shrink_min / shrink_max = 静止长度的静态缩放（不是塑性流动）
//   · 自带预设：4.2/scripts/presets/cloth/{Cotton,Denim,Leather,Rubber,Silk}.py
//       Cotton : tension 15 / compression 15 / shear 15 / bend 0.5 / damp 5
//       Denim  : tension 40 / compression 40 / shear 40 / bend 10  / damp 25
//       Leather: tension 80 / compression 80 / shear 80 / bend 150 / damp 25
//       Rubber : tension 15 / compression 15 / shear 15 / bend 25  / damp 25
//       Silk   : tension 5  / compression 5  / shear 5  / bend 0.05/ damp 0
//   · ClothSolverResult 记录 max_error / avg_error / avg_iterations：
//     Blender 的速度求解是「按相对残差收敛」的 CG，本文件把同一思路
//     用在迭代遍数上（残差降到首遍的 1% 就收工）。
//
// 为什么不直接照搬 Blender 的隐式求解器（source/blender/simulation/intern/implicit_blender.cc）：
//   它每个子步要组装 3×3 块稀疏矩阵 + 预条件共轭梯度，几千个质点在浏览器
//   主线程上不划算。所以这里保留 PBD（位置投影）的骨架，只搬它值得学的地方：
//     1) 刚度按「每帧总步数」归一化（对应 Blender 的 quality 缩放）
//     2) 相对残差阈值提前收敛（对应 ClothSolverResult 的误差统计）
//     3) 各向异性刚度（经 / 纬 / 剪切）+ 与旧版一致的拉伸硬上限钳制
//     4) 拉伸硬上限逐弹簧钳制（对应 max_stretch / shrink 的思路）
//     5) 显式的压缩刚度分支（对应 compression_stiffness）
//     6) 弯曲弹簧只在「被压短」时出力（对应 Blender LINEAR 弯曲模型）
//
// 浏览器端特有的性能手段（Blender 不需要，网页必须）：
//   · SoA：位置 / 质量 / 锁定状态全部 TypedArray，热循环里没有对象属性查找
//   · 每帧预计算弹簧权重 sWa/sWb（两端固定 = 0），热循环里没有除法、没有 Set.has
//   · 每帧只读一次 DOM / 全局参数（由宿主注入同一个复用对象）
//   · 1024 项正弦查找表代替 sin/cos
//   · 积分常量（massRatio、retention、风加速度）提到循环外，绝不逐质点 Math.pow
//   · 正反交替遍历（symmetric Gauss-Seidel）：同样的迭代数下布料明显更不可拉伸
//   · 残差提前退出 + 静止休眠（挂机时整帧跳过解算）
//   · 自动迭代调节器：单步超预算就少跑几遍，并同步抬高每遍刚度
//     保证「垂感 / 软硬」不变 —— 就是 Blender 用 quality 缩放刚度的同一套数学
//
// 实测（tests/solver.test.mjs，32×32 / 1089 质点 / 4160 弹簧）：
//   对比出厂默认的经典热循环：有风 2.2×、静置 2.0×、长时挂机 9.2×
// ==============================================================

/** 低配模式的各项限幅（script.js 也会用到） */
export const LOW_SPEC = Object.freeze({
    MAX_RES: 36,          // 网格分辨率上限（生成布料时生效）
    // ⚠️ 物理频率不要往下砍：静平衡下垂量 ∝ 步长²，低配砍到 60Hz 而经典跑 100Hz
    //    会让布料明显垂得更狠。所以这里跟随 UI 设置（预设最高 120），只挡极端值。
    MAX_HZ: 120,
    MAX_ITERS: 10,        // 低配迭代上限（经典模式跟随滑块，最高 20）
    SUBSTEPS: 3,          // 子步数（与经典模式一致，绝不能改成 1）
    MIN_PASS_STIFF: 0.02, // 单遍刚度下限
    MAX_PASS_STIFF: 0.95, // 单遍刚度上限（>1 会过冲抖动）
    SLEEP_FRAMES: 60,     // 连续静止多少帧后休眠
    SLEEP_EPS2: 1e-8,     // 静止判定阈值（位移平方）
    SHADOW_SIZE: 1024,    // 低配阴影贴图尺寸
    MAX_COLLISION_PASSES: 2
});

// --------------------------------------------------------------
// 质量档位：经典 / 低配
// --------------------------------------------------------------
export const SOLVER_PROFILES = Object.freeze({
    normal: Object.freeze({
        name: "normal",
        maxIterations: 20,          // 与「约束迭代数」滑块上限一致
        minAutoIterations: 3,       // 自动降迭代的下限
        autoIterations: true,       // 单步超预算时自动少跑几遍
        stepBudgetMs: 6.0,          // 单个物理步的时间预算
        collisionEveryNFrames: 1,   // 自碰撞：每帧
        sleepEnabled: true
    }),
    lowSpec: Object.freeze({
        name: "lowSpec",
        maxIterations: LOW_SPEC.MAX_ITERS,
        minAutoIterations: 2,
        autoIterations: true,
        stepBudgetMs: 3.5,
        collisionEveryNFrames: 2,   // 自碰撞：隔帧
        sleepEnabled: true
    })
});

// --------------------------------------------------------------
// 关于剪切（shear）刚度：这里刻意不改动它的语义
// --------------------------------------------------------------
// 网页预设里 shear 是 0.2~2.0 的倍率，有些软面料（果冻 0.20、蛛丝 0.30、
// 橡胶 0.40）明显低于 Blender 自带预设（五套预设里 shear_stiffness
// 全部等于 tension_stiffness）。
// 起初想给 shear 加一个刚度下限来"防歪斜"，但实测（tests/_diag.mjs）：
//   悬挂平衡态下剪切弹簧的应变只有 1~3.5%，四边形剪切角均值 0.16°~0.24°；
//   真正让布料"生成出来就是歪的"的是① 旧初速度里的剪切场（第 1 帧 24°）
//   ② REST_POSE 里 10~18° 的面内旋转。这两处已单独修掉（见 script.js）。
// 所以这里不给预设的软硬手感做没有证据的 retune。

// 位置死区：单根弹簧偏差小于静止长度的 0.2% 就不做任何修正。
// 作用：① 静置时不再微抖 → 能进入休眠 ② 残差能真正降到 0 → 能提前退出迭代
const SPRING_DEAD_ZONE = 0.002;
// 自由运动（没被手抓着）时的拉伸硬上限。
// 摆在 1.85：高于任何面料的自重悬挂应变（实测最大 1.27），低于"橡皮筋"的观感上限。
// 抓着拖拽时仍用材料自己的 stretchCap —— 手感不变，松手后布片才真的能往下掉。
const FREE_STRETCH_CAP = 1.85;
// 拖拽硬上限的下限：不能低于布料自重悬挂时的自然应变（实测棉布 1.02~1.27）。
// 低于它的后果不是"更硬"，而是"全场每根弹簧都处于超限状态"，
// 每遍迭代都在做硬投影 + 速度清零，布料被顶成橡皮筋（实测最大应变 2.5~2.9 反复抖动）。
const REST_STRAIN_FLOOR = 1.3;
// 拉伸超过硬上限时额外吃掉的动能比例（抑制回弹）
const OVERSHOOT_ENERGY_LOSS = 0.35;
// 绝对收敛阈值：最大偏差 < 静止长度 × 该系数 就认为本子步已经解算干净
const CONVERGE_EPS = 2e-4;
// 相对收敛阈值：偏差降到「本子步首遍残差」的 1% 就收工。
// Blender 的 CG 用的就是 1% 相对残差判据（conjgrad_epsilon = 0.01f）；
// 这里把同一思路用在迭代遍数上：重力/风每个子步都会重新注入位移，
// 残差按 (1-刚度) 逐遍衰减，降到 1% 之后继续迭代已经没有可见收益。
const CONVERGE_REL = 0.01;
// 休眠守卫阈值：最大相对应变（|当前长度 − 静止长度| / 静止长度）超过这个值就不休眠。
// 用"相对应变"而不是"绝对偏差"：弯曲弹簧的静止长度是结构弹簧的 2 倍，
// 同样 10% 应变它的绝对偏差会大出一倍，混在一起判断会把正常垂坠误判成"卡住"。
// 实测（900 帧后）：正常悬挂 24/32 格 2.6% / 4.2%；侧向折叠 19%；翻卷 20%；被拉开 46%。
const SLEEP_MAX_STRAIN = 0.12;
// 守卫兜底：连续"有残余形变"最多让它醒这么久（约 15 秒 @100Hz），之后照常休眠。
// 否则某些本来就收敛不了的姿态（例如 48 行的高分辨率布）会永远醒着烧电。
const SLEEP_GUARD_MAX_FRAMES = 1500;

// --------------------------------------------------------------
// 卡住自动解缠（auto-rescue）
// --------------------------------------------------------------
// 判定"卡住"：每帧位移几乎为 0（< 0.2% 格距）+ 最大相对应变 > 8%。
// 一旦判定成立，就临时打开小半径自接触（半径 0.35 格、1 遍、每帧），持续 RESCUE_FRAMES 帧；
// 之后冷却 RESCUE_COOLDOWN 帧再评估，一块布最多救援 MAX_RESCUES 次，避免无休止地打扰。
// 为什么用它而不是一直开自碰撞：只有"已经卡住"时才付出这点开销，正常悬挂/飘动完全不受影响。
const JAM_STRAIN = 0.05;
const JAM_MOVE_FRAC = 0.005;     // 平滑后每帧位移 < 0.5% 格距（能抓住"肉眼静止但还在缓慢蠕动"）
const JAM_STILL_FRAMES = 24;     // 先静止 0.6 秒再开始检查
const JAM_CHECK_EVERY = 12;     // 之后每 120 帧做一次拓扑自检
const RESCUE_FRAMES = 150;        // 每次救援持续 90 帧（0.9 秒 @100Hz，够长才不会看起来只是"抽一下"）
const RESCUE_COOLDOWN = 90;     // 救援后冷却 200 帧
const MAX_RESCUES = 12;          // 一块布最多救援次数
// 救援半径阶梯（单位：静止网格间距）。
// ⚠ 不要超过 ~1.4：碰撞网格只跳过「自己 ±1 格」的邻居，半径再大就会把平整布面上
//   "隔一格"的正常邻居也当成重叠去排斥 —— 整块布会鼓成刺猬并疯狂抽搐。
//   宿主那边还有一道硬钳位（MAX_COLLISION_RADIUS_MUL），填大了也不会真的生效。
const RESCUE_RADII = [1.0, 1.2];
// 救援窗口里给碰撞的额外推力倍率（平时碰撞滑块默认 1.0）
const RESCUE_PUSH_MUL = 2.0;

// --------------------------------------------------------------
// 撞击检测（布料"啪"一声的音效用，不影响解算）
// --------------------------------------------------------------
// 判据是"有足够多的点同时被刹住"：整块布拍下来才是"啪"，只有一角被拨停不算。
// 速度以"格/秒"为单位，靠 baseRestLength 归一化，换网格密度也一致。
const IMPACT_MIN_VEL = 4;        // 慢于 4 格/秒的点不算"飞着"，自然摆动本来就这么慢
const IMPACT_MAX_RATIO = 0.55;   // 速度掉到 55% 以下才算"刹住"（自然减速是平缓的）
// 刹住的点占全部自由点的比例，直接当作 0~1 的音量。实测（默认参数、1089 点的布）：
//   静止 0.000；轻轻拨一下 0.07~0.11；猛甩 0.17~0.20。
// 低于 0.14 不出声（松手后的自然收敛、正常摆动、轻拨），0.18 以上就是整块布拍下来。
// 门槛从 0.10 抬到 0.14：0.10 时轻拨（0.114）刚好越过，会误报成"啪"的一声。
const IMPACT_MIN_FRACTION = 0.14;
const IMPACT_FULL_FRACTION = 0.18;

// --------------------------------------------------------------
// 塑性形变闸门
// --------------------------------------------------------------
// 松手后再保留多少帧的"还在塑变"窗口（100Hz 下 12 帧 ≈ 0.12 秒，
// 足够让收势那一瞬间的褶皱定型，又不会让布料自由摆动时继续被拉长）。
const PLASTIC_TAIL = 12;
// 相对"抓下去那一刻"的长度，至少要被拉长这么多才算真的拉过头（12%）。
// 低于它的只是自重应变和手的轻微晃动，不该产生永久形变。
const PLASTIC_YIELD = 1.12;

// --------------------------------------------------------------
// 抖一抖（挠一挠）：力道与时长
// --------------------------------------------------------------
// amp 以"静止格距"归一化，所以换网格密度手感一致：
//   amp 0.3 ≈ 轻轻拨一下；1.1 ≈ 当前默认；3 ≈ 像抖湿毛巾；>5 基本是抽飞。
const SHAKE = {
    amp: 1.1,
    frames: 8,
    zWeight: 1.6,
    yWeight: 0.7
};
/** 给求解器 / 宿主读的当前抖动参数 */
function shakeParams() {
    return { amp: SHAKE.amp, frames: SHAKE.frames, zWeight: SHAKE.zWeight, yWeight: SHAKE.yWeight };
}

// --------------------------------------------------------------
// 查表 sin / cos（1024 项，视觉无差别，比 Math.sin 快 3~5 倍）
// --------------------------------------------------------------
const SIN_BITS = 10;
const SIN_SIZE = 1 << SIN_BITS;          // 1024
const SIN_MASK = SIN_SIZE - 1;
const SIN_QUARTER = SIN_SIZE >> 2;
const SIN_SCALE = SIN_SIZE / (Math.PI * 2);
const SIN_LUT = new Float32Array(SIN_SIZE);
for (let i = 0; i < SIN_SIZE; i++) {
    SIN_LUT[i] = Math.sin((i / SIN_SIZE) * Math.PI * 2);
}
// |0 先截断成 int32（负数也能正确落到下标 0..1023）
const fastSin = (x) => SIN_LUT[((x * SIN_SCALE) | 0) & SIN_MASK];
const fastCos = (x) => SIN_LUT[(((x * SIN_SCALE) | 0) + SIN_QUARTER) & SIN_MASK];

// 单次求解允许的最大位移修正（与经典解算一致）
const MAX_CORRECTION = 0.2;
const MAX_CORRECTION_BEND = 0.1;

// 弹簧类别
const SPRING_H = 0;
const SPRING_V = 1;
const SPRING_SHEAR = 2;
const FOLD_RELEASE_SECONDS = 0.12;

/** 宿主没传字段时的兜底值 */
const DEFAULT_PARAMS = {
    // 基础
    xpbd: false,
    simMult: 1, stiffness: 0.45, stretchLimit: 1.5, damping: 0.07, mass: 25,
    gravity: 0.1, gravityAngle: 0, iterations: 6,
    // 基础
    wind: 0, windDir: 0, noiseAmp: 0.4, noiseRandom: 0.5, noiseSpeed: 1.6,
    windSpatialFreq: 4, windZ: 0,
    // 高级
    airDampingExp: 0.2, velocityRetention: 1, maxVelocity: 0.2,
    shear: 1, stiffX: 1, stiffY: 1, bend: 0.1, springDamp: 0,
    // 压缩刚度倍率（Blender 的 compression_stiffness / tension_stiffness；
    // 自带五套预设都是 1.0，所以默认 1.0 = 与旧版行为完全一致）
    compression: 1,
    // 高级
    plasticity: false, plasticityRate: 0.05, plasticityThreshold: 1.05,
    plasticityRecovery: 0, plasticityMax: 3,
    // 环境
    groundEnabled: true, groundY: -1.5, groundFriction: 0.8,
    collision: false, collisionIters: 2,
    // 自碰撞的"轻量档"：隔帧跑（配合宿主把半径调小、只跑 1 遍）
    collisionLight: false,
    // 休眠守卫：残余形变过大时不休眠（防止"卡住后彻底冻住"）
    sleepGuard: true,
    // 休眠守卫：残余形变过大时不休眠（防止"卡住后彻底冻住"）
    // 环境
    autoRescue: true
};

export class ClothSolver {
    /**
     * @param {Object} opts
     * @param {Object} opts.cloth   布料实例（需要 particles / springs / bendSprings）
     * @param {Object} opts.host    宿主适配层：
     *        getParams(out)          每帧填一次参数（复用同一个对象）
     *        getLocks()              返回拖拽中的粒子下标数组（可复用数组）
     *        hasLocks()              当前是否有拖拽
     *        decorVersion()          装饰物版本号（数量变化即视为版本变化）
     *        getDecorations()        装饰物数组（额外重力）
     *        solveCollision(c, set)  可选：一趟自碰撞
     *        afterSolve(c)           可选：解算后刷新几何
     * @param {Object} [opts.profile] SOLVER_PROFILES 中的档位
     */
    constructor(opts) {
        this.cloth = opts.cloth;
        this.host = opts.host || {};
        this.profile = opts.profile || SOLVER_PROFILES.normal;
        this.params = Object.assign({}, DEFAULT_PARAMS);

        this.asleep = false;
        this.sleepFrames = 0;
        this._wakeFlag = true;
        this._decorVersion = -1;
        this._restDirty = false;
        this._collisionTick = 0;

        // 卡住自动解缠
        this._rescueLeft = 0;
        this._rescueCool = 0;
        this._jamTick = 0;
        this._rescues = 0;
        this._rescueActive = false;
        this._stillFrames = 0;
        this._moveEma = 0;

        // 卡住自动解缠
        this._iters = 0;
        this._sliderIters = 6;
        this._emaMs = 0;
        this._govFrames = 0;

        // 塑性形变闸门：只有"被手 / 刀 / 拖拽真正带着走"的时候才允许累积塑变。
        // 原因见 solveStructural：布料单纯挂着时静置应变就有 1%~11%，
        // 超过预设里 1.01~1.05 的阈值，于是每帧把静止长度拉长一点 ——
        // 挂着挂着越拉越长（实测 12 秒拉长 50%~90%，锡箔直接拖到地面）。
        this._plasticAllow = false;
        this._plasticTail = 0;
        // 拖拽开始那一刻每根弹簧的长度快照：塑性屈服必须相对"抓下去那一刻"真的被拉长，
        // 否则光是捏住不动（甚至只是点一下）也会被自重应变骗过。
        this._dragBase = null;
        this._wasLocked = false;

        // 诊断信息（测试 / FPS 角标 / 碰撞音效用）
        // maxMove：本帧质点最大位移（世界单位），用来判断"这块布动得多大"
        // groundHits / groundImpact：本帧落地次数与落地速度之和（碰撞音效用）
        this.stats = {
            passes: 0, iters: 0, effStiff: 0, maxViol: 0, maxStrain: 0,
            rescues: 0, rescueLeft: 0, intersections: 0, ms: 0,
            asleep: false, sleepFrames: 0, steps: 0,
            maxMove: 0, groundHits: 0, groundImpact: 0, impact: 0, impactVel: 0,
            windMotion: 0, windTension: 0
        };

        this.build();
    }

    // ==========================================================
    // 构建：把对象数据打包进 TypedArray
    // ==========================================================
    build() {
        const c = this.cloth;
        const P = c.particles;
        this.cannon = null;
        this._wasm = null;
        this._lastShear = this._lastX = this._lastY = NaN;
        const n = (this.n = P.length);

        this.px = new Float32Array(n);
        this.py = new Float32Array(n);
        this.pz = new Float32Array(n);
        this.ox = new Float32Array(n);
        this.oy = new Float32Array(n);
        this.oz = new Float32Array(n);
        // 上一帧位置：只用于休眠判定
        this.lx = new Float32Array(n);
        this.ly = new Float32Array(n);
        this.lz = new Float32Array(n);
        // 每个点上一帧的速率（格/秒），用来数"有多少点突然停住"
        this.lv = new Float32Array(n);
        this.iw = new Float32Array(n);      // 逆质量
        this.iwEff = new Float32Array(n);   // 含固定 / 抓取的等效逆质量（0 = 完全不动）
        this.pin = new Uint8Array(n);       // 1 = 固定点（红线上锁）
        this.lock = new Uint8Array(n);      // 1 = 本帧被手指 / 鼠标抓住
        this.extraG = new Float32Array(n);  // 装饰物带来的额外重力

        for (let i = 0; i < n; i++) {
            const p = P[i];
            this.iw[i] = p.invMass;
            this.pin[i] = p.pinned ? 1 : 0;
            this.lx[i] = p.x;
            this.ly[i] = p.y;
            this.lz[i] = p.z;
        }

        // ---- 结构 / 剪切弹簧 ----
        const ss = c.springs;
        const m = (this.m = ss.length);
        this.si = new Int32Array(m);
        this.sj = new Int32Array(m);
        this.sLambda = new Float64Array(m);
        this.sLimitLambda = new Float64Array(m);
        this.sRest = new Float32Array(m);
        this.sOrig = new Float32Array(m);
        this.sBroken = new Uint8Array(m);
        this.sKind = new Uint8Array(m);
        this.sMul = new Float32Array(m);    // 各向异性刚度倍率（每帧刷新）
        this.sWa = new Float32Array(m);     // 预计算的权重：a 端
        this.sWb = new Float32Array(m);     // 预计算的权重：b 端
        for (let k = 0; k < m; k++) {
            const s = ss[k];
            this.si[k] = s.i;
            this.sj[k] = s.j;
            this.sRest[k] = s.restLength;
            this.sOrig[k] = s.originalRestLength || s.restLength;
            this.sKind[k] = s.type === 'shear' ? SPRING_SHEAR
                          : (s.axis === 'h' ? SPRING_H : SPRING_V);
        }

        // ---- 弯曲弹簧（隔一个格点的抗弯约束）----
        const bs = c.bendSprings || [];
        const bm = (this.bm = bs.length);
        this.bi = new Int32Array(bm);
        this.bj = new Int32Array(bm);
        this.bLambda = new Float64Array(bm);
        this.bRest = new Float32Array(bm);
        this.bBroken = new Uint8Array(bm);
        this.bWa = new Float32Array(bm);
        this.bWb = new Float32Array(bm);
        for (let k = 0; k < bm; k++) {
            const s = bs[k];
            this.bi[k] = s.i;
            this.bj[k] = s.j;
            this.bRest[k] = s.restLength;
        }

        // Map each two-cell bend span to its two intact one-cell edges.
        // A fold must never bridge a cut, even if its bend spring survived.
        const structuralEdges = new Map();
        for (let k = 0; k < m; k++) {
            if (this.sKind[k] === SPRING_SHEAR) continue;
            const a = this.si[k], b = this.sj[k];
            structuralEdges.set(Math.min(a, b) * n + Math.max(a, b), k);
        }
        this.foldEdges = new Int32Array(bm * 4).fill(-1);
        const stride = c.resX + 1;
        if (Number.isInteger(stride) && stride > 1) {
            for (let k = 0; k < bm; k++) {
                const a = Math.min(this.bi[k], this.bj[k]);
                const b = Math.max(this.bi[k], this.bj[k]);
                if (b - a !== 2 && b - a !== stride * 2) continue;
                const mid = (a + b) / 2;
                const offset = k * 4;
                this.foldEdges[offset] = structuralEdges.get(a * n + mid) ?? -1;
                this.foldEdges[offset + 1] = structuralEdges.get(mid * n + b) ?? -1;
                const across = b - a === 2 ? stride : 1;
                if (across === 1 ? mid % stride > 0 : mid >= stride) {
                    this.foldEdges[offset + 2] = structuralEdges.get((mid - across) * n + mid) ?? -1;
                }
                if (across === 1 ? mid % stride < stride - 1 : mid + stride < n) {
                    this.foldEdges[offset + 3] = structuralEdges.get(mid * n + mid + across) ?? -1;
                }
            }
        }
        this.foldProfile = new Float32Array(n);
        this.foldSupport = new Uint8Array(n);
        this.gripStrain = new Float32Array(n);
        this.gripPlane = new Float32Array(n);
        this.grabTargets = new Float32Array(3*n);
        this.releaseTime = new Float64Array(n);
        this.releasing = new Set();
        this.releaseOrigin = new Float32Array(3*n);
        this.foldRelease = 0;
        this.foldAcross = new Float32Array(n);
        this.foldGrabs = new Map();
        this.foldWeight = new Float32Array(n);
        this.foldAxisX = new Float32Array(n);
        this.foldAxisY = new Float32Array(n);
        this.foldAxisZ = new Float32Array(n);
        this.foldX = new Float32Array(n);
        this.foldY = new Float32Array(n);
        this.foldZ = new Float32Array(n);
        this.lockSet = new Set();

        // 形状缩放：cloth.springs 里的 restLength 已经反映了这个倍率，
        // 所以重建后不要重复缩放，直接把"已应用的值"接过来。
        this._shapeScale = typeof c._shapeScale === "number" ? c._shapeScale : 0;
    }

    /**
     * 形状 → 缩放因子（−0.5 ~ 1.0）
     * 把所有静止长度按 (1+factor) 等比缩放：
     *   factor < 0 → 布"想"变得更小（绷紧、起皱、像 shrink_min）
     *   factor > 0 → 布"想"变得更大（松弛、被边界拖住、像 shrink_max）
     * 用"比例增量"的方式生效，所以可以和塑性形变叠加而不重复缩放。
     */
    setShapeScale(factor) {
        const f = Math.max(-0.5, Math.min(1.0, Number.isFinite(factor) ? factor : 0));
        const prev = typeof this._shapeScale === "number" ? this._shapeScale : 0;
        const ratio = (1 + f) / (1 + prev);
        this._shapeScale = f;
        this.cloth._shapeScale = f;
        if (Math.abs(ratio - 1) < 1e-9) return;
        const m = this.m, bm = this.bm;
        for (let k = 0; k < m; k++) {
            this.sRest[k] *= ratio;
            this.sOrig[k] *= ratio;
        }
        for (let k = 0; k < bm; k++) this.bRest[k] *= ratio;
        this._restDirty = true;
        this.wake();
    }

    /** 布料结构变了（重建 / 换分辨率）时调用 */
    invalidate() {
        this.build();
        this.wake();
    }

    /** 切换质量档位 */
    setProfile(p) {
        if (p && this.profile !== p) {
            this.profile = p;
            this.wake();
        }
    }

    /** 切换质量档位 */
    wake() {
        this.asleep = false;
        this.sleepFrames = 0;
        this._wakeFlag = true;
    }

    // ==========================================================
    // 数据搬运（对象 ↔ TypedArray）
    // ==========================================================
    sync() {
        const P = this.cloth.particles;
        const n = this.n;
        const px = this.px, py = this.py, pz = this.pz;
        const ox = this.ox, oy = this.oy, oz = this.oz;
        const pin = this.pin;
        for (let i = 0; i < n; i++) {
            const p = P[i];
            px[i] = p.x; py[i] = p.y; pz[i] = p.z;
            ox[i] = p.oldX; oy[i] = p.oldY; oz[i] = p.oldZ;
            pin[i] = p.pinned ? 1 : 0;
        }
    }

    flush() {
        const P = this.cloth.particles;
        const n = this.n;
        const px = this.px, py = this.py, pz = this.pz;
        const ox = this.ox, oy = this.oy, oz = this.oz;
        for (let i = 0; i < n; i++) {
            const p = P[i];
            p.x = px[i]; p.y = py[i]; p.z = pz[i];
            p.oldX = ox[i]; p.oldY = oy[i]; p.oldZ = oz[i];
        }
        // 塑性形变改过静止长度，写回对象（撕裂逻辑 / 撤销重做也会用到 restLength）
        if (this._restDirty) {
            const ss = this.cloth.springs;
            const sRest = this.sRest;
            for (let k = 0; k < this.m; k++) {
                if (ss[k].restLength !== sRest[k]) ss[k].restLength = sRest[k];
            }
            const bs = this.cloth.bendSprings;
            const bRest = this.bRest;
            if (bs && this.bm) {
                for (let k = 0; k < this.bm; k++) {
                    if (bs[k].restLength !== bRest[k]) bs[k].restLength = bRest[k];
                }
            }
            this._restDirty = false;
        }
    }

    // ==========================================================
    // 每帧刷新：刚度倍率 / 断裂标记
    // ==========================================================
    refreshSpringMeta(pl) {
        const ss = this.cloth.springs;
        const m = this.m;
        const sBroken = this.sBroken;
        const sMul = this.sMul;
        const sKind = this.sKind;

        // 各向异性倍率只在参数变了才重算（避免每帧 m 次读对象）
        if (pl.shear !== this._lastShear || pl.stiffX !== this._lastX || pl.stiffY !== this._lastY) {
            this._lastShear = pl.shear;
            this._lastX = pl.stiffX;
            this._lastY = pl.stiffY;
            const shearK = pl.shear;
            const sxK = pl.stiffX;
            const syK = pl.stiffY;
            for (let k = 0; k < m; k++) {
                const kind = sKind[k];
                sMul[k] = kind === SPRING_SHEAR ? shearK : (kind === SPRING_H ? sxK : syK);
            }
        }

        // 撕裂 / 刀割会随时改 broken 标记（撤销、撕扯、复原都会），这里只读一次
        for (let k = 0; k < m; k++) {
            const b = ss[k].broken ? 1 : 0;
            if (sBroken[k] !== b) sBroken[k] = b;
        }
        const bs = this.cloth.bendSprings;
        if (bs && this.bm) {
            const bBroken = this.bBroken;
            for (let k = 0; k < this.bm; k++) {
                const b = bs[k].broken ? 1 : 0;
                if (bBroken[k] !== b) bBroken[k] = b;
            }
        }
    }

    /** 装饰物额外重力（数量很少，直接重建，数组复用不产生垃圾） */
    refreshDecorGravity(decorations) {
        const g = this.extraG;
        g.fill(0);
        const n = this.n;
        for (let d = 0; d < decorations.length; d++) {
            const item = decorations[d];
            const idx = item.particleIndex;
            if (idx >= 0 && idx < n) {
                let extra = 0;
                if (item.weight === 'heavy') extra = 2.5;
                else if (item.weight === 'medium') extra = 1.0;
                else if (item.weight === 'light') extra = -0.2;
                g[idx] += extra;
            }
        }
    }

    /**
     * 每帧预计算每根弹簧两端的权重（固定 / 抓取 → 0）与等效逆质量。
     * 热循环里因此不再需要 Set.has / 除法 / 分支判断，这是最大的一笔提速。
     */
    refreshWeights(locked) {
        const n = this.n;
        const iw = this.iw;
        const iwEff = this.iwEff;
        const pin = this.pin;
        const lock = this.lock;

        lock.fill(0);
        this.lockSet.clear();
        let lockCount = 0;
        for (let k = 0; k < locked.length; k++) {
            const idx = locked[k];
            if (idx >= 0 && idx < n && lock[idx] === 0) {
                lock[idx] = 1;
                this.lockSet.add(idx);
                lockCount++;
            }
        }
        for (let i = 0; i < n; i++) {
            iwEff[i] = (pin[i] | lock[i]) ? 0 : iw[i];
        }

        const si = this.si, sj = this.sj;
        const sWa = this.sWa, sWb = this.sWb;
        const m = this.m;
        for (let k = 0; k < m; k++) {
            const wa = iwEff[si[k]];
            const wb = iwEff[sj[k]];
            const wsum = wa + wb;
            if (wsum > 0) {
                const inv = 1 / wsum;
                sWa[k] = wa * inv;
                sWb[k] = wb * inv;
            } else {
                sWa[k] = 0;
                sWb[k] = 0;
            }
        }
        if (this.bm) {
            const bi = this.bi, bj = this.bj;
            const bWa = this.bWa, bWb = this.bWb;
            for (let k = 0; k < this.bm; k++) {
                const wa = iwEff[bi[k]];
                const wb = iwEff[bj[k]];
                const wsum = wa + wb;
                if (wsum > 0) {
                    const inv = 1 / wsum;
                    bWa[k] = wa * inv;
                    bWb[k] = wb * inv;
                } else {
                    bWa[k] = 0;
                    bWb[k] = 0;
                }
            }
        }
        return lockCount;
    }

    // ==========================================================
    // 拖拽起点快照：把每根弹簧"刚抓下去那一刻"的长度记下来
    // 塑性形变要跟这张快照比，才分得清"被真的拉过头"和"本来就被自重拉着"
    // ==========================================================
    snapshotDragBase() {
        const m = this.m;
        if (!this._dragBase || this._dragBase.length !== m) this._dragBase = new Float32Array(m);
        const base = this._dragBase;
        const px = this.px, py = this.py, pz = this.pz;
        const si = this.si, sj = this.sj;
        for (let k = 0; k < m; k++) {
            const a = si[k], b = sj[k];
            const dx = px[b] - px[a], dy = py[b] - py[a], dz = pz[b] - pz[a];
            const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
            base[k] = d > 1e-9 ? d : 1e-9;
        }
    }

    // ==========================================================
    // 约束求解：结构 + 剪切（一趟）
    // 返回本趟最大偏差（世界单位，用于收敛判定）
    // ==========================================================
    solveStructural(effStiff, compressionK, springDampV, plasticOn, pl, stretchCap, reverse, plasticCap, dragCap) {
        const px = this.px, py = this.py, pz = this.pz;
        const ox = this.ox, oy = this.oy, oz = this.oz;
        const si = this.si, sj = this.sj;
        const sRest = this.sRest, sBroken = this.sBroken;
        const sMul = this.sMul;
        const sWa = this.sWa, sWb = this.sWb;
        const sOrig = this.sOrig;
        const m = this.m;

        const plasticRate = pl.plasticityRate;
        const plasticThreshold = pl.plasticityThreshold;
        const plasticRecovery = pl.plasticityRecovery;
        // 永久伸长上限 = min(预设的 plasticityMax, 这块面料自己的拉伸上限)。
        // 预设里写的是 1.5~2.5 倍 —— 揉一把就永久拉长一倍，松手直接垂到地上。
        // 塑性形变本来就不该超过材料自己允许的最大拉伸量。
        const plasticMax = Math.min(pl.plasticityMax, plasticCap);
        const dead = SPRING_DEAD_ZONE;
        const sink = OVERSHOOT_ENERGY_LOSS;
        const dragBase = this._dragBase;
        // 本趟的拉伸硬上限：拖拽时是材料极限（但不低于自重悬挂的自然应变），
        // 松手自由运动时用 FREE_STRETCH_CAP（见上方常量注释）。
        const capNow = dragCap
            ? (stretchCap > REST_STRAIN_FLOOR ? stretchCap : REST_STRAIN_FLOOR)
            : FREE_STRETCH_CAP;

        let maxViol = 0;

        // 正反交替遍历（symmetric Gauss-Seidel）：
        // 弹簧数组是按网格行序生成的，单向遍历时"固定边的受力"每遍只能沿布面
        // 传递一格，24 行的布就要 24 遍才能把重量传到顶边 —— 这是 PBD 布料在
        // 固定边附近被拉长、看起来像橡皮筋的根源。
        // 交错反向遍历后，力的传递方向与遍历方向一致，一遍就能走完整列，
        // 同样的迭代次数下布料明显更"不可拉伸"（实测棉布最大应变 2.24% → 1.84%）。
        // ⚠️ 反向不能写成 for (k = m-1; k >= 0; k--)：那样 JIT 会丢掉 TypedArray
        // 的边界检查消除，每遍反而慢 40%（实测）。这里让循环变量 kk 依旧 0→m 递增，
        // 固定边附近被拉长、看起来像橡皮筋的根源。
        for (let kk = 0; kk < m; kk++) {
            const k = reverse ? (m - 1 - kk) : kk;
            if (sBroken[k]) continue;

            const a = si[k], b = sj[k];
            const wa = sWa[k], wb = sWb[k];
            if (wa === 0 && wb === 0) continue;   // 两端都固定

            const ax = px[a], ay = py[a], az = pz[a];
            const bx = px[b], by = py[b], bz = pz[b];
            const dx = bx - ax, dy = by - ay, dz = bz - az;
            const dist2 = dx * dx + dy * dy + dz * dz;
            if (dist2 < 1e-18) continue;
            const dist = Math.sqrt(dist2);

            let rest = sRest[k];

            // ---- 塑性形变：超阈值就把静止长度永久拉长 ----
            // 只在被手/刀带着走时累积（_plasticAllow）。布料光挂着时，自重产生的
            // 静置应变就有 1%~11%（实测棉布顶边 11%），比预设里 1.01~1.05 的屈服阈值
            // 还大，于是会被当成"超过屈服点"逐帧拉长静止长度 —— 这就是锡箔一路下垂
            // 到地面、纸张 12 秒拉长 60% 的原因。松手回落（recovery）不受闸门限制。
            if (plasticOn) {
                if (this._plasticAllow && dragBase && dist > dragBase[k] * PLASTIC_YIELD && dist > rest * plasticThreshold) {
                    rest += (dist - rest * plasticThreshold) * plasticRate;
                    const cap = sOrig[k] * plasticMax;
                    if (rest > cap) rest = cap;
                    sRest[k] = rest;
                    this._restDirty = true;
                } else if (plasticRecovery > 0 && rest > sOrig[k]) {
                    rest -= (rest - sOrig[k]) * plasticRecovery;
                    if (rest < sOrig[k]) rest = sOrig[k];
                    sRest[k] = rest;
                    this._restDirty = true;
                }
            }

            // 位置死区：偏差极小就直接跳过（静置不抖、残差能归零）
            const delta = dist - rest;
            if (delta < rest * dead && delta > -rest * dead) continue;

            // ---- 拉伸硬上限 ----
            // 松手自由运动时用 FREE_STRETCH_CAP（见上方常量注释）。
            // 拖拽时以前用 Infinity（完全不设硬上限），软布料就出问题：棉的刚度只有
            // 0.4，每遍只能拉回 40%，鼠标一拽，被抓点下面那几排根本追不上，实测被拉到
            // 3 倍长（用户说的"和橡胶似的、不像布料"）。现在拖拽也用硬上限，但取
            // max(材料极限, 自重悬挂自然应变 1.3)，否则会跟静置的 1.06 打架。
            // 配合下面"超限一次收干净"的投影，不会像老版本那样在 2.x 倍反复抖。
            const limit = rest * capNow;
            const lk = sMul[k] * effStiff;
            let cx, cy, cz;
            let hardPull = false;

            if (dist > limit) {
                // ===== 超过硬上限：把超出量投影掉（不是只拉回一半），杜绝橡皮筋 =====
                hardPull = true;
                // 硬上限投影一次到位：以前钳到 0.6，一遍只收掉 60% 的超长量，
                // 而实际只跑 1~3 遍迭代、且正反交替，两侧长出的拉力会互相抵消，
                // 稳态就一直停在 2~3 倍（用户看到的就是"像橡皮筋"）。
                // 现在直接收干净（留 2% 以免数值上互相顶着抖）。
                let pull = (dist - limit) / dist;
                if (pull > 0.98) pull = 0.98;
                cx = dx * pull; cy = dy * pull; cz = dz * pull;
                // 顺手吃掉超限弹簧 65% 动能，抑制回弹抖动
                ox[a] = px[a] - (px[a] - ox[a]) * sink;
                oy[a] = py[a] - (py[a] - oy[a]) * sink;
                oz[a] = pz[a] - (pz[a] - oz[a]) * sink;
                ox[b] = px[b] - (px[b] - ox[b]) * sink;
                oy[b] = py[b] - (py[b] - oy[b]) * sink;
                oz[b] = pz[b] - (pz[b] - oz[b]) * sink;
            } else if (delta < 0) {
                // ===== 压缩区：对应 Blender 的 compression_stiffness 分支 =====
                let comp = lk * compressionK;
                if (comp > 1) comp = 1;
                const diff = delta * (1 / dist) * comp;   // delta < 0 → 推开
                cx = dx * diff; cy = dy * diff; cz = dz * diff;
            } else {
                // ===== 弹性拉伸区：软约束回静止长度，应变超过 1.5% 后刚度非线性升高 =====
                const strain = dist / rest;
                let lk2 = lk;
                if (strain > 1.015) {
                    const t = (strain - 1.015) / (stretchCap - 1.015 + 1e-9);
                    lk2 = lk + (1 - lk) * (t > 1 ? 1 : t);
                }
                if (lk2 > 1) lk2 = 1;
                const diff = delta * (1 / dist) * lk2;
                cx = dx * diff; cy = dy * diff; cz = dz * diff;
            }

            // 弹簧阻尼（抑制振荡；只沿弹簧轴向，与 Blender 的 -c·d⊗d 一致）
            if (springDampV > 0) {
                const rvx = (px[b] - ox[b]) - (px[a] - ox[a]);
                const rvy = (py[b] - oy[b]) - (py[a] - oy[a]);
                const rvz = (pz[b] - oz[b]) - (pz[a] - oz[a]);
                const dot = (rvx * dx + rvy * dy + rvz * dz) / dist2;
                cx += dx * dot * springDampV;
                cy += dy * dot * springDampV;
                cz += dz * dot * springDampV;
            }

            if (cx > MAX_CORRECTION) cx = MAX_CORRECTION; else if (cx < -MAX_CORRECTION) cx = -MAX_CORRECTION;
            if (cy > MAX_CORRECTION) cy = MAX_CORRECTION; else if (cy < -MAX_CORRECTION) cy = -MAX_CORRECTION;
            if (cz > MAX_CORRECTION) cz = MAX_CORRECTION; else if (cz < -MAX_CORRECTION) cz = -MAX_CORRECTION;

            const viol = delta < 0 ? -delta : delta;
            if (viol > maxViol) maxViol = viol;

            px[a] = ax + cx * wa; py[a] = ay + cy * wa; pz[a] = az + cz * wa;
            px[b] = bx - cx * wb; py[b] = by - cy * wb; pz[b] = bz - cz * wb;

            // 硬上限投影必须是「纯位置修正」，不能再变成速度：
            // Verlet 里 v = (x - old)，一次 0.2 单位的修正会被当成 0.2/子步 的甩速，
            // 下一子步把质点又甩回去，形成 0.28 → 0.03 → 0.28 的往复振荡
            // （实测这一对弹簧每帧都在抖，整块布看着像橡皮筋）。
            // 硬限幅只在被拖过头时触发，这里把速度清掉不影响正常回弹。
            if (hardPull) {
                ox[a] = px[a]; oy[a] = py[a]; oz[a] = pz[a];
                ox[b] = px[b]; oy[b] = py[b]; oz[b] = pz[b];
            }
        }

        return maxViol;
    }

    /**
     * 弯曲约束（隔一个格点的第二邻接约束）
     * Blender 的 LINEAR 弯曲模型只在「被压短」时出力：
     *   if (length < restlen) { ... }   // source/blender/simulation/intern/implicit_blender.cc
     * 弯曲约束（隔一个格点的第二邻接约束）
     * 弯曲约束（隔一个格点的第二邻接约束）
     * 这里照做：① 物理上更对 ② 少一半热循环工作量。
     */
    solveBend(bendStiff, reverse) {
        const px = this.px, py = this.py, pz = this.pz;
        const bi = this.bi, bj = this.bj;
        const bRest = this.bRest, bBroken = this.bBroken;
        const bWa = this.bWa, bWb = this.bWb;
        const bm = this.bm;
        let maxViol = 0;

        for (let kk = 0; kk < bm; kk++) {
            const k = reverse ? (bm - 1 - kk) : kk;
            if (bBroken[k]) continue;
            const a = bi[k], b = bj[k];
            const wa = bWa[k], wb = bWb[k];
            if (wa === 0 && wb === 0) continue;

            const ax = px[a], ay = py[a], az = pz[a];
            const bx = px[b], by = py[b], bz = pz[b];
            const dx = bx - ax, dy = by - ay, dz = bz - az;
            const dist2 = dx * dx + dy * dy + dz * dz;
            if (dist2 < 1e-18) continue;
            const dist = Math.sqrt(dist2);
            const rest = bRest[k];
            if (dist >= rest) continue;              // 只在压缩侧出力（Blender LINEAR 模型）

            const diff = (dist - rest) / dist * bendStiff;
            let cx = dx * diff, cy = dy * diff, cz = dz * diff;

            if (cx > MAX_CORRECTION_BEND) cx = MAX_CORRECTION_BEND; else if (cx < -MAX_CORRECTION_BEND) cx = -MAX_CORRECTION_BEND;
            if (cy > MAX_CORRECTION_BEND) cy = MAX_CORRECTION_BEND; else if (cy < -MAX_CORRECTION_BEND) cy = -MAX_CORRECTION_BEND;
            if (cz > MAX_CORRECTION_BEND) cz = MAX_CORRECTION_BEND; else if (cz < -MAX_CORRECTION_BEND) cz = -MAX_CORRECTION_BEND;

            const viol = rest - dist;                 // 压缩量（> 0）
            if (viol > maxViol) maxViol = viol;

            px[a] = ax + cx * wa; py[a] = ay + cy * wa; pz[a] = az + cz * wa;
            px[b] = bx - cx * wb; py[b] = by - cy * wb; pz[b] = bz - cz * wb;
        }
        return maxViol;
    }

    // ==========================================================
    // 主循环
    // ==========================================================
    /** Legacy sliders mapped to compliance at a fixed 100 Hz / 3-substep reference.
     * No iteration count or current dt enters this material property.
     * Units follow the application's particle masses and world distances.
     */
    xpbdCompliance(stiffness) {
        const k = Math.max(0.0001, Math.min(0.9999, stiffness));
        // Legacy applies the slider stiffness repeatedly; matching one pass made
        // dense cloth far too compliant. Calibrate against eight reference passes.
        // Eight is fixed material calibration, never the live iteration setting.
        return (2 / 25) * (1 / 300) ** 2 * (1 - k) / (k * 8);
    }

    // XPBD: deltaLambda = (-C - alphaTilde * lambda) / (sum(w) + alphaTilde).
    // Compression-only bend and maximum stretch use projected inequality multipliers.
    solveXPBDDistance(a, b, rest, compliance, dt2, lambdas, k, inequality = 0) {
        const wa = this.iwEff[a], wb = this.iwEff[b];
        if (wa + wb === 0) return 0;
        const dx = this.px[b] - this.px[a];
        const dy = this.py[b] - this.py[a];
        const dz = this.pz[b] - this.pz[a];
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 1e-12) return 0;
        const C = dist - rest;
        const alpha = compliance / dt2;
        const previous = lambdas[k];
        let next = previous + (-C - alpha * previous) / (wa + wb + alpha);
        if (inequality > 0) next = Math.max(0, next); // C >= 0 (bend support)
        if (inequality < 0) next = Math.min(0, next); // C <= 0 (stretch cap)
        const dl = next - previous;
        lambdas[k] = next;
        const scale = dl / dist;
        this.px[a] -= wa * dx * scale; this.py[a] -= wa * dy * scale; this.pz[a] -= wa * dz * scale;
        this.px[b] += wb * dx * scale; this.py[b] += wb * dy * scale; this.pz[b] += wb * dz * scale;
        // Return the KKT residual, not raw elastic extension (which needn't reach zero).
        if ((inequality > 0 && next === 0 && C >= 0) || (inequality < 0 && next === 0 && C <= 0)) return 0;
        return Math.abs(C + alpha * next);
    }

    updateXPBDPlasticity(pl, plasticCap, h) {
        if (!pl.plasticity) return;
        const rate = 1 - Math.pow(1 - Math.min(1, Math.max(0, pl.plasticityRate)), h * 300);
        const recovery = 1 - Math.pow(1 - Math.min(1, Math.max(0, pl.plasticityRecovery)), h * 300);
        for (let k = 0; k < this.m; k++) {
            if (this.sBroken[k]) continue;
            const a = this.si[k], b = this.sj[k];
            const dist = Math.hypot(this.px[b]-this.px[a], this.py[b]-this.py[a], this.pz[b]-this.pz[a]);
            let rest = this.sRest[k];
            if (this._plasticAllow && this._dragBase && dist > this._dragBase[k]*PLASTIC_YIELD && dist > rest*pl.plasticityThreshold) {
                rest = Math.min(rest + (dist-rest*pl.plasticityThreshold)*rate, this.sOrig[k]*Math.min(pl.plasticityMax, plasticCap));
            } else if (recovery > 0 && rest > this.sOrig[k]) {
                rest = Math.max(this.sOrig[k], rest-(rest-this.sOrig[k])*recovery);
            }
            if (rest !== this.sRest[k]) { this.sRest[k] = rest; this._restDirty = true; }
        }
    }

    solveXPBD(pl, dt2, reverse, stretchCap) {
        const px=this.px, py=this.py, pz=this.pz, iw=this.iwEff;
        const baseK=Math.min(0.97,pl.stiffness*1.5/Math.max(1.2,Math.min(3,pl.stretchLimit)));
        const baseAlpha=this.xpbdCompliance(baseK)/dt2;
        const bendAlpha=this.xpbdCompliance(pl.bend*0.05)*8/dt2;
        let residual=0;
        // Inline hot loop: one square root per constraint, shared by the elastic
        // update and stretch cap. No robust hypot or method dispatch per edge.
        for(let phase=0;phase<2;phase++) {
            const bend=phase===0;
            if(bend && pl.bend<=0.001)continue;
            const count=bend?this.bm:this.m;
            const ai=bend?this.bi:this.si, bj=bend?this.bj:this.sj;
            const rests=bend?this.bRest:this.sRest;
            const broken=bend?this.bBroken:this.sBroken;
            const lambdas=bend?this.bLambda:this.sLambda;
            for(let kk=0;kk<count;kk++) {
                const k=reverse?count-1-kk:kk;
                if(broken[k])continue;
                const a=ai[k],b=bj[k],wa=iw[a],wb=iw[b],ws=wa+wb;
                if(ws===0)continue;
                const mul=bend?1:this.sMul[k];
                if(mul<=0)continue;
                const dx=px[b]-px[a],dy=py[b]-py[a],dz=pz[b]-pz[a];
                const d2=dx*dx+dy*dy+dz*dz;
                if(d2<1e-24)continue;
                const dist=Math.sqrt(d2),rest=rests[k],C=dist-rest;
                const comp=(!bend && C<0)?Math.max(0,pl.compression):1;
                const alpha=bend?bendAlpha:baseAlpha/(mul*(comp||1));
                const prev=lambdas[k];
                let next=(bend||comp>0)?prev+(-C-alpha*prev)/(ws+alpha):0;
                if(bend && next<0)next=0;
                let dl=next-prev;
                lambdas[k]=next;
                if(!bend) {
                    // The elastic update only changes length along this normal.
                    // Evaluate the separate unilateral rigid cap without another sqrt.
                    const limitC=dist+ws*dl-rest*stretchCap;
                    const previousLimit=this.sLimitLambda[k];
                    const nextLimit=Math.min(0,previousLimit-limitC/ws);
                    dl+=nextLimit-previousLimit;
                    this.sLimitLambda[k]=nextLimit;
                }
                const scale=dl/dist;
                px[a]-=wa*dx*scale;py[a]-=wa*dy*scale;pz[a]-=wa*dz*scale;
                px[b]+=wb*dx*scale;py[b]+=wb*dy*scale;pz[b]+=wb*dz*scale;
                const error=(bend && next===0 && C>=0)?0:Math.abs(C+alpha*next);
                if(error>residual)residual=error;
            }
        }
        return residual;
    }

    dampXPBD(h, amount) {
        const damping = 1 - Math.pow(1-Math.min(1,Math.max(0,amount)), h*300);
        if (damping === 0) return;
        for (let k = 0; k < this.m; k++) {
            if (this.sBroken[k]) continue;
            const a=this.si[k], b=this.sj[k], wa=this.iwEff[a], wb=this.iwEff[b];
            if (wa+wb===0) continue;
            const dx=this.px[b]-this.px[a], dy=this.py[b]-this.py[a], dz=this.pz[b]-this.pz[a];
            const d2=dx*dx+dy*dy+dz*dz;
            if (d2<1e-18) continue;
            const dot=((this.px[b]-this.ox[b]-this.px[a]+this.ox[a])*dx+(this.py[b]-this.oy[b]-this.py[a]+this.oy[a])*dy+(this.pz[b]-this.oz[b]-this.pz[a]+this.oz[a])*dz)/d2;
            const t=dot*damping/(wa+wb);
            // Change velocity through old positions, never add a positional projection.
            this.ox[a]-=wa*dx*t; this.oy[a]-=wa*dy*t; this.oz[a]-=wa*dz*t;
            this.ox[b]+=wb*dx*t; this.oy[b]+=wb*dy*t; this.oz[b]+=wb*dz*t;
        }
    }

    // Measure displacement from pickup rather than integrating hand speed.
    // The ridge belongs to fabric coordinates: stretching a cell cannot sweep
    // the crease across neighbouring rows or shorten it in material space.
    updateFoldGrabs(dt) {
        const {px, py, pz, foldGrabs, foldWeight, foldAxisX, foldAxisY, foldAxisZ} = this;
        const cell = this.cloth.baseRestLength, stride = this.cloth.resX + 1;
        foldWeight.fill(0);
        if (!(cell > 0) || !(stride > 1)) return;
        const grabs = this.host.getFoldGrabs?.();
        const groups = grabs?.length ? grabs : [this.lockSet];
        for (const key of foldGrabs.keys()) if (!groups.includes(key)) foldGrabs.delete(key);
        const size = cell * Math.max(this.cloth.resX, this.cloth.resY || 0);
        const follow = 1 - Math.exp(-dt*24);
        for (const group of groups) {
            let cx=0, cy=0, cz=0, count=0, col=0, row=0, first=-1;
            for (const item of group) {
                const i = item.index ?? item;
                if (!this.lock[i]) continue;
                if (first < 0) first = i;
                cx += px[i]; cy += py[i]; cz += pz[i]; count++;
                col += i % stride; row += Math.floor(i/stride);
            }
            if (!count) continue;
            cx /= count; cy /= count; cz /= count; col /= count; row /= count;
            let g = foldGrabs.get(group);
            if (!g || g.first !== first || g.count !== count) {
                // Snapshot the local warp and weft before the hand deforms them.
                let x=0,y=0,z=0, hx=0,hy=0,hz=0, vx=0,vy=0,vz=0;
                for (const item of group) {
                    const i = item.index ?? item;
                    if (!this.lock[i]) continue;
                    x+=this.lx[i]; y+=this.ly[i]; z+=this.lz[i];
                    const a=i%stride ? i-1 : i, b=i%stride<stride-1 ? i+1 : i;
                    const u=i>=stride ? i-stride : i, v=i+stride<this.n ? i+stride : i;
                    hx+=this.lx[b]-this.lx[a]; hy+=this.ly[b]-this.ly[a]; hz+=this.lz[b]-this.lz[a];
                    vx+=this.lx[v]-this.lx[u]; vy+=this.ly[v]-this.ly[u]; vz+=this.lz[v]-this.lz[u];
                }
                const hlen=Math.hypot(hx,hy,hz), vlen=Math.hypot(vx,vy,vz);
                if (!(hlen>0 && vlen>0)) continue;
                g = {first,count,x:x/count,y:y/count,z:z/count,hx:hx/hlen,hy:hy/hlen,hz:hz/hlen,
                    vx:vx/vlen,vy:vy/vlen,vz:vz/vlen, ax:0,ay:0,az:0,load:0};
                foldGrabs.set(group,g);
            }
            const dx=cx-g.x, dy=cy-g.y, dz=cz-g.z;
            const pull=Math.max(0,Math.hypot(dx,dy,dz)-cell*0.025);
            // Fast onset for a light pinch, then progressively less gain as
            // the corner becomes taut. Returning to the origin unloads it.
            const load = 1-Math.exp(-Math.sqrt(pull/Math.max(cell*2,size*0.09)));
            g.load += (load-g.load)*follow;
            if (pull > 0) {
                g.ax += (dx-g.ax)*follow; g.ay += (dy-g.ay)*follow; g.az += (dz-g.az)*follow;
            }
            const mag = Math.hypot(g.ax,g.ay,g.az);
            if (mag < cell*0.001 || g.load < 0.001) continue;
            const ax=g.ax/mag, ay=g.ay/mag, az=g.az/mag;
            const h=ax*g.hx+ay*g.hy+az*g.hz, v=ax*g.vx+ay*g.vy+az*g.vz;
            const projected=Math.hypot(h,v);
            if (projected < 0.01) continue;
            const dirX=h/projected, dirY=v/projected;
            const reach = Math.max(6*cell, size*(0.18+0.34*g.load));
            // Keep the pitch in material space, independent of hand speed and load.
            // Leave at least three grid samples per crest even on coarse meshes.
            const pitch = Math.max(3.15*cell, size*0.032);
            const width = Math.max(1.85*pitch, size*0.105);
            // Compensate for straightening at long extensions, after the
            // initial grip response has nearly saturated. Bound the extra lift.
            const extension=Math.min(1,mag/size);
            const gain = 1 + g.load*g.load*g.load + 1.4*extension*extension;
            const nx=g.hy*g.vz-g.hz*g.vy, ny=g.hz*g.vx-g.hx*g.vz, nz=g.hx*g.vy-g.hy*g.vx;
            const norm=Math.hypot(nx,ny,nz);
            if (norm<1e-4) continue;
            for (let i=0; i<this.n; i++) {
                const x=(col-i%stride)*cell, y=(row-Math.floor(i/stride))*cell;
                const along=x*dirX+y*dirY;
                if (along<=0 || along>=reach) continue;
                const offset=x*dirY-y*dirX;
                // Fan out from a virtual point behind the grip. Each crest
                // follows offset = k * spacing, with slope k * flare.
                const flare=0.24;
                const spacing=pitch+flare*along;
                const cross=offset/(width+1.75*flare*along);
                if (Math.abs(cross)>=1) continue;
                const end=1-along/reach, side=1-cross*cross;
                const w=g.load*Math.min(1,along/cell)*end*end*(3-2*end)*side*side;
                if (w<=foldWeight[i]) continue;
                foldWeight[i]=w;
                foldAxisX[i]=nx/norm; foldAxisY[i]=ny/norm; foldAxisZ[i]=nz/norm;
                this.gripPlane[i]=(cx*nx+cy*ny+cz*nz)/norm;
                // Gather across each local ray, not across the centre line.
                const phase=offset/spacing, slope=phase*flare;
                const acrossX=dirY-slope*dirX;
                this.foldAcross[i]=acrossX*acrossX/(1+slope*slope);
                const pleat=Math.cos(2*Math.PI*phase);
                this.foldProfile[i]=w*gain*(0.42*Math.exp(-10*cross*cross)+0.58*pleat);
            }
        }
    }

    // Distribute excess strain away from the grip. Only stretched links
    // participate, so this does not straighten the compressed sides of a fold.
    spreadGripTension(limit) {
        const {si,sj,sRest,sBroken,sWa,sWb,px,py,pz,ox,oy,oz} = this;
        for (let pass=0; pass<2; pass++) {
            for (let q=0; q<this.m; q++) {
                const k=pass ? this.m-1-q : q;
                if (sBroken[k]) continue;
                const a=si[k], b=sj[k], max=sRest[k]*limit;
                const x=px[b]-px[a], y=py[b]-py[a], z=pz[b]-pz[a];
                const d2=x*x+y*y+z*z;
                if (d2<=max*max || !(max>0)) continue;
                const pull=0.65*(1-max/Math.sqrt(d2));
                const u=sWa[k]*pull, v=sWb[k]*pull;
                px[a]+=x*u; py[a]+=y*u; pz[a]+=z*u;
                px[b]-=x*v; py[b]-=y*v; pz[b]-=z*v;
                ox[a]+=x*u; oy[a]+=y*u; oz[a]+=z*u;
                ox[b]-=x*v; oy[b]-=y*v; oz[b]-=z*v;
            }
        }
    }

    // Model the pinch as a local bend constraint, not a rendering offset.
    // The two shoulders close across the pull while the centre rises. Use
    // the pickup frame, not a noisy instantaneous normal, for the fold sign.
    solvePinch(h, pl) {
        const {px,py,pz,ox,oy,oz,iwEff,foldEdges,si,sj,sBroken,bBroken,
            foldX,foldY,foldZ,foldWeight,foldProfile} = this;
        const cell = this.cloth.baseRestLength;
        if (!(cell > 0) || !this.bm || pl.compression === 0) return;
        const flex = Math.sqrt(Math.min(1,pl.stiffness*2)) / (1 + 1.6*Math.max(0,pl.bend));
        const response = 1 - Math.exp(-310*h);
        foldX.fill(0); foldY.fill(0); foldZ.fill(0);
        this.foldSupport.fill(0);
        for (let k=0; k<this.bm; k++) {
            const j=4*k, e=foldEdges[j], f=foldEdges[j+1];
            if (bBroken[k] || e<0 || f<0 || sBroken[e] || sBroken[f]) continue;
            const a=Math.min(si[e],sj[e]), m=Math.max(si[e],sj[e]), b=Math.max(si[f],sj[f]);
            if (!iwEff[m] || !foldWeight[m]) continue;
            const transverse = this.sKind[e] === SPRING_H ? this.foldAcross[m] : 1-this.foldAcross[m];
            if (transverse < 0.001) continue;
            const nx=this.foldAxisX[m], ny=this.foldAxisY[m], nz=this.foldAxisZ[m];
            const x=px[b]-px[a], y=py[b]-py[a], z=pz[b]-pz[a];
            const dot=x*nx+y*ny+z*nz;
            const tx=x-nx*dot, ty=y-ny*dot, tz=z-nz*dot;
            const span=Math.sqrt(tx*tx+ty*ty+tz*tz);
            const rest=(this.sRest[e]+this.sRest[f])*0.5;
            if (!(span>rest*0.25 && rest>0)) continue;
            const height=(px[m]-px[a]*0.5-px[b]*0.5)*nx+(py[m]-py[a]*0.5-py[b]*0.5)*ny+(pz[m]-pz[a]*0.5-pz[b]*0.5)*nz;
            this.foldSupport[m]=1;
            // As in Cannon's unilateral bend rows, compressed spans respond
            // more strongly. Keep some relief where the pull has removed slack.
            const compression=Math.max(0,1-span/(2*rest));
            const desired=rest*flex*foldProfile[m]*(1+Math.min(0.45,compression*2));
            const weight=response*transverse;
            // Both crests and valleys resist flattening under axial tension.
            const rise=(desired-height)*weight*Math.min(1,Math.abs(foldProfile[m])*5);
            // Keep the length of each sloping side close to its rest length.
            const width=2*Math.sqrt(Math.max(0.36*rest*rest,rest*rest-desired*desired));
            const close=Math.max(0,span-width)*weight*foldWeight[m]*0.45/span;
            const left=iwEff[a]>0 ? 1 : 0, right=iwEff[b]>0 ? 1 : 0;
            const lift=rise/(1+0.25*(left+right));
            foldX[m]+=nx*lift; foldY[m]+=ny*lift; foldZ[m]+=nz*lift;
            if (left) {
                foldX[a]+=tx*close-nx*lift*0.5; foldY[a]+=ty*close-ny*lift*0.5; foldZ[a]+=tz*close-nz*lift*0.5;
            }
            if (right) {
                foldX[b]-=tx*close+nx*lift*0.5; foldY[b]-=ty*close+ny*lift*0.5; foldZ[b]-=tz*close+nz*lift*0.5;
            }
        }
        const cap=cell*1.15*response;
        const normalDamping=1-Math.exp(-220*h);
        for (let i=0;i<this.n;i++) {
            if (this.foldSupport[i]) {
                // Keep a ridge even when axial tension pulls both shoulders
                // taut. Reference the grip plane rather than last step's bump.
                const nx=this.foldAxisX[i], ny=this.foldAxisY[i], nz=this.foldAxisZ[i];
                const h0=px[i]*nx+py[i]*ny+pz[i]*nz-this.gripPlane[i];
                const lift=(cell*1.65*flex*foldProfile[i]-h0)*response*Math.min(1,5*foldWeight[i]);
                foldX[i]+=nx*lift; foldY[i]+=ny*lift; foldZ[i]+=nz*lift;
                // Bleed off spring recoil across the fold, not along the drag.
                const vn=(px[i]-ox[i])*nx+(py[i]-oy[i])*ny+(pz[i]-oz[i])*nz;
                const brake=vn*normalDamping*Math.min(1,3*foldWeight[i]);
                ox[i]+=nx*brake; oy[i]+=ny*brake; oz[i]+=nz*brake;
            }
            const x=foldX[i],y=foldY[i],z=foldZ[i],d2=x*x+y*y+z*z;
            if (!d2 || !iwEff[i]) continue;
            // Like CannonCloth, bound the combined push, not just each row.
            const limit=Math.min(0.75*cell,cap*(1+0.45*Math.max(0,Math.abs(foldProfile[i])-1)*foldWeight[i]));
            const t=limit/Math.sqrt(limit*limit+d2);
            px[i]+=t*x; py[i]+=t*y; pz[i]+=t*z;
            ox[i]+=t*x; oy[i]+=t*y; oz[i]+=t*z;
        }
    }

    // During a grab, neighbouring free points can oscillate against each
    // other even while the cloth is moving smoothly as a whole. Diffuse only
    // their relative velocity, not positions, so loaded folds keep their shape.
    dampDragRipples(h, fade = 1, dampTaut = false) {
        const strain = this.gripStrain;
        if (dampTaut) strain.fill(0);
        const {px, py, pz, ox, oy, oz, si, sj, sRest, sKind, sBroken, iwEff, lock,
            foldX: dx, foldY: dy, foldZ: dz} = this;
        // A grid point has at most four structural neighbours. Keep the
        // explicit diffusion step bounded even at a large simulation timestep.
        const mix = 0.24 * fade * (1 - Math.exp(-145 * h));
        const extra = 0.24 * fade * (1 - Math.exp(-560 * h)) - mix;
        const recoil = this.releasing.size ? 0.22 * fade * (1 - Math.exp(-180*h)) : 0;
        dx.fill(0); dy.fill(0); dz.fill(0);
        for (let k = 0; k < this.m; k++) {
            if (sBroken[k] || sKind[k] === SPRING_SHEAR) continue;
            const a = si[k], b = sj[k];
            const freeA = iwEff[a] > 0, freeB = iwEff[b] > 0;
            if (!(freeA && freeB) && !(freeA && lock[b]) && !(freeB && lock[a])) continue;
            const ex = px[b] - px[a], ey = py[b] - py[a], ez = pz[b] - pz[a];
            const length2 = ex*ex + ey*ey + ez*ez;
            const rest = sRest[k];
            // Use squared strain to avoid a square root on every edge.
            const stress = rest > 0 ? Math.min(1, Math.max(0, (length2 / (rest*rest) - 1.08) / 0.32)) : 0;
            if (dampTaut && rest > 0) {
                const tension = Math.min(1, Math.max(0, (length2 / (rest*rest) - 1.025) / 0.24));
                if (tension > strain[a]) strain[a] = tension;
                if (tension > strain[b]) strain[b] = tension;
            }
            if (freeA && freeB) {
                const blend = mix + extra*stress;
                // Dissipate the recoil travelling through overstretched links,
                // including the next row outside the former grip.
                if (stress > 0 && recoil) {
                    const brake = stress * recoil;
                    dx[a] -= (px[a]-ox[a])*brake; dy[a] -= (py[a]-oy[a])*brake; dz[a] -= (pz[a]-oz[a])*brake;
                    dx[b] -= (px[b]-ox[b])*brake; dy[b] -= (py[b]-oy[b])*brake; dz[b] -= (pz[b]-oz[b])*brake;
                }
                const x = ((px[b] - ox[b]) - (px[a] - ox[a])) * blend;
                const y = ((py[b] - oy[b]) - (py[a] - oy[a])) * blend;
                const z = ((pz[b] - oz[b]) - (pz[a] - oz[a])) * blend;
                dx[a] += x; dy[a] += y; dz[a] += z;
                dx[b] -= x; dy[b] -= y; dz[b] -= z;
            } else if (stress > 0 && length2 > 0) {
                // A taut grab edge can feed ringing back into the cloth each
                // substep. Brake only axial motion, without copying pointer
                // velocity into the neighbouring particle or moving the grab.
                const i = freeA ? a : b;
                const axial = ((px[i]-ox[i])*ex + (py[i]-oy[i])*ey + (pz[i]-oz[i])*ez) / length2;
                const brake = axial * (mix + extra) * stress;
                dx[i] -= ex*brake; dy[i] -= ey*brake; dz[i] -= ez*brake;
            }
        }
        const tautBrake = dampTaut ? 1 - Math.exp(-180*h) : 0;
        for (let i = 0; i < this.n; i++) {
            if (!iwEff[i]) continue;
            ox[i] -= dx[i]; oy[i] -= dy[i]; oz[i] -= dz[i];
            // XPBD can carry a long travelling wave even when neighbouring
            // points move together. Drain velocity in stretched cloth only.
            // Keep positions untouched so gravity and hand movement still work.
            if (tautBrake && strain[i] > 0) {
                const brake = tautBrake*strain[i];
                ox[i] += (px[i]-ox[i])*brake;
                oy[i] += (py[i]-oy[i])*brake;
                oz[i] += (pz[i]-oz[i])*brake;
            }
        }
    }

    simulate(dt) {
        if (!(dt > 0) || !Number.isFinite(dt)) return;
        const c = this.cloth;
        const host = this.host;
        const n = this.n;
        if (!c || n === 0) return;

        const t0 = (typeof performance !== "undefined" && performance.now) ? performance.now() : 0;

        // ---------- 参数（每帧只读一次）----------
        const pl = host.getParams ? host.getParams(this.params) : this.params;
        const cannon = pl.engine === 'cannon';
        const xpbd = pl.engine ? pl.engine === 'xpbd' : !!pl.xpbd;
        const timed = cannon || xpbd;
        if (cannon && !this.cannon) this.cannon = new CannonCloth(n);

        // WebAssembly kernels mirror the XPBD / PBD constraint passes. The JS
        // arrays stay authoritative; if the module is still loading or the
        // browser blocks it, this frame simply takes the original JS path.
        if (!cannon && pl.wasm !== false) {
            const accel = getWasmCloth();
            if (accel && this._wasm === null) {
                try {
                    this._wasm = accel.create(this);
                } catch (err) {
                    console.warn('[cloth] WebAssembly solver unavailable, using JS:', err);
                    // Do not retry until the mesh is rebuilt.
                    this._wasm = false;
                }
            }
        }
        const useWasm = !cannon && pl.wasm !== false && !!this._wasm;

        // ---------- 休眠判定 ----------
        if (this.asleep) {
            const decorNow = host.decorVersion ? host.decorVersion() : 0;
            const canWake = this._wakeFlag || (host.hasLocks && host.hasLocks()) ||
                            pl.wind > 0.001 || pl.plasticity ||
                            decorNow !== this._decorVersion;
            if (!canWake) {
                this.stats.asleep = true;
                // 睡着了确实一点没动：把风声的观测量归零。
                // 不归零的话 stats 里留着上一帧的旧值，风声会一直"呼"下去。
                this.stats.windMotion = 0;
                this.stats.maxMove = 0;
                return;
            }
            this.wake();
        }
        this._wakeFlag = false;
        this.stats.asleep = false;

        // ---------- 物件 → 数组 ----------
        this.sync();
        // Live presets change mass without regenerating the mesh. Pins and
        // grabs are applied separately in refreshWeights for all engines.
        this.iw.fill(1 / Math.max(0.1, pl.mass));
        this.refreshSpringMeta(pl);
        this.refreshDecorGravity(host.getDecorations ? host.getDecorations() : EMPTY);
        const locks = host.getLocks ? host.getLocks() : EMPTY;
        if (cannon) this.releasing.clear();
        else if (this.lockSet.size) {
            for (const i of this.lockSet) {
                this.releasing.add(i);
                this.releaseTime[i] = FOLD_RELEASE_SECONDS;
            }
            // Include the first ring only when a grab is ending. On an
            // overextended corner the shear neighbours also carry grip load.
            if (locks.length < this.lockSet.size) {
                for (let k = 0; k < this.m; k++) {
                    if (this.sBroken[k]) continue;
                    const a = this.si[k], b = this.sj[k];
                    if (!this.lock[a] && !this.lock[b]) continue;
                    const i = this.lock[a] ? b : a;
                    if (this.pin[i]) continue;
                    this.releasing.add(i);
                    this.releaseTime[i] = FOLD_RELEASE_SECONDS;
                }
            }
        }
        // Gradually restore mobility at the grip, not across the entire cloth.
        for (const i of this.releasing) {
            const t = 1 - this.releaseTime[i]/FOLD_RELEASE_SECONDS;
            this.iw[i] *= 0.003 + 0.997*t*t;
        }
        const lockCount = this.refreshWeights(locks);

        // 塑性闸门：抓着的时候允许累积，松手后再延续十几帧（收势时的褶皱仍会定型），
        // 之后不再累积 —— 否则纯重力悬挂也会被当成"超过屈服点"一路拉长。
        this._plasticTail = lockCount > 0 ? PLASTIC_TAIL : Math.max(0, this._plasticTail - 1);
        this._plasticAllow = this._plasticTail > 0;
        // 抓下去的那一刻给每根弹簧拍一张长度快照。屈服要拿"现在的长度"跟"刚抓下去的长度"
        // 比：只点一下（手按住但没动）布料不会有任何真实拉伸，也就不会留下永久形变。
        if (lockCount > 0 && !this._wasLocked) {
            this.snapshotDragBase();
        }
        // A held point bypasses integration. Its previous pointer sample is
        // not a physical substep velocity, especially after a long stationary hold.
        if (!cannon) {
            for (const i of this.lockSet) {
                this.releasing.delete(i);
                this.grabTargets[3*i] = this.px[i];
                this.grabTargets[3*i+1] = this.py[i];
                this.grabTargets[3*i+2] = this.pz[i];
            }
            for (const i of this.releasing) {
                if (this.releaseTime[i] === FOLD_RELEASE_SECONDS) {
                    this.ox[i] = this.px[i]; this.oy[i] = this.py[i]; this.oz[i] = this.pz[i];
                }
            }
        }
        if (!cannon && lockCount > 0) {
            this.updateFoldGrabs(dt);
            this.foldRelease = FOLD_RELEASE_SECONDS;
        } else {
            this.foldGrabs.clear();
            if (cannon) this.foldRelease = 0;
        }
        this._wasLocked = lockCount > 0;

        // ---------- 参数换算 ----------
        const SUBSTEPS = LOW_SPEC.SUBSTEPS;
        const simMult = pl.simMult > 0 ? pl.simMult : 1;
        const subDt = (dt * simMult) / SUBSTEPS;
        const dt2 = subDt * subDt;
        // Precomputed once per frame for the WASM XPBD kernel (same formulas
        // solveXPBD uses on the JS path).
        const xpbdCompression = pl.compression === undefined ? 1 : Math.max(0, pl.compression);
        const xpbdBaseK = xpbd
            ? Math.min(0.97, pl.stiffness * 1.5 / Math.max(1.2, Math.min(3, pl.stretchLimit)))
            : 0;
        const xpbdBaseAlpha = xpbd ? this.xpbdCompliance(xpbdBaseK) / dt2 : 0;
        const xpbdBendAlpha = xpbd ? this.xpbdCompliance(pl.bend * 0.05) * 8 / dt2 : 0;
        // Verlet stores displacement; preserve velocity when the timestep changes.
        if (timed && this._previousTimed && this._previousSubDt > 0 && subDt !== this._previousSubDt) {
            const ratio = subDt / this._previousSubDt;
            for (let i=0;i<n;i++) {
                this.ox[i]=this.px[i]-(this.px[i]-this.ox[i])*ratio;
                this.oy[i]=this.py[i]-(this.py[i]-this.oy[i])*ratio;
                this.oz[i]=this.pz[i]-(this.pz[i]-this.oz[i])*ratio;
            }
        }
        this._previousSubDt = subDt;
        this._previousTimed = timed;

        // 下面这些常量以前写在质点循环里（每个质点每子步 2~3 次 Math.pow + 除法），
        // 其余情况跟随「碰撞迭代数」滑块；网格只建一次，遍数决定响应次数。
        const massRatio = Math.max(0.05, pl.mass / 25);
        const r0 = Math.max(0, 1 - pl.damping * Math.pow(massRatio, pl.airDampingExp));
        // ⚠️ 这里的指数决定「阻尼有多强」。以前是 3/SUBSTEPS（SUBSTEPS=3 时正好等于 1），
        // 等于每个子步都把速度扣掉 damping，一秒跑 300 个子步 → 百分之几的阻尼被放大
        // 成一个"降落伞"：布片被割下来以后要以 0.6 单位/秒的速度飘 2 秒才落地，
        // 用户看到的就是"下落太慢"。改成 1/SUBSTEPS：每个物理步（100Hz）总共衰减
        // (1-damping)，既保留悬垂时的稳定感，自由下落的末速也回到 2~3 单位/秒。
        const retention = Math.pow(r0, timed ? subDt * 100 : 1 / SUBSTEPS);
        const gAccel = pl.gravity * 150;
        const windAccel = pl.wind * 105 * Math.pow(massRatio, -0.5);

        const velRet = timed ? Math.pow(pl.velocityRetention, subDt * 300) : pl.velocityRetention;
        const maxDelta = timed ? pl.maxVelocity * subDt * 300 : pl.maxVelocity;

        const gAng = pl.gravityAngle * Math.PI / 180;
        const gravGX = Math.sin(gAng);
        const gravGY = -Math.cos(gAng);
        const windAng = pl.windDir * Math.PI / 180;
        const baseWindX = Math.cos(windAng);
        const baseWindY = Math.sin(windAng);

        const t = ((typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now()) * 0.001;
        const spatialFreq = pl.windSpatialFreq;
        const windZComp = pl.windZ;
        const noiseAmp = pl.noiseAmp;
        const noiseRandom = pl.noiseRandom;
        const timeWind = t * pl.noiseSpeed;

        const stretchLimit = Math.max(1.001, pl.stretchLimit);
        // 拉伸硬上限（公式与旧版一致：clamp(1+(maxStretch-1)*0.18, 1.012, 1.6)）
        const stretchCap = Math.min(1.6, Math.max(1.012, 1 + (stretchLimit - 1) * 0.18));
        // 抓取拖动时的硬上限 = max(材料极限, 自重悬挂自然应变的下限)。
        // 只比 1.036 大的那一点点并不能防橡皮筋 —— 真正超限的是"被抓的那几根
        // 连带邻边的第一圈"（实测拖到 300px 时那一圈应变 1.8~2.1，而硬投影
        // 每遍只收 60%，正反交替时两侧又互相顶回去，稳态就停在 2 倍附近）。
        // 解决方式不是抬上限，而是让超限那一圈真的收敛（见下面 pull 的一次到位）。
        const dragLimit = stretchCap > REST_STRAIN_FLOOR ? stretchCap : REST_STRAIN_FLOOR;
        this.stats.capNow = dragLimit;
        // 塑性形变的永久伸长上限：只取材料弹性行程的一小部分（0.6 倍）。
        // 揉一把就永久拉长三成，看起来就是"被揉松了、垂到地上"，不像被揉皱。
        // 这里只允许几个百分点的永久松弛，褶皱感还在，下垂不会失控。
        const plasticCap = 1 + (stretchLimit - 1) * 0.6;
        const plasticMax = Math.min(pl.plasticityMax, plasticCap);
        const wasmCapNow = lockCount > 0 ? dragLimit : FREE_STRETCH_CAP;
        const springDampV = pl.springDamp;
        const bendK = pl.bend;
        const bendStiff = bendK * 0.05;
        const bendOn = bendK > 0.001 && this.bm > 0;
        const compK = pl.compression === undefined ? 1 : pl.compression;

        const plasticOn = !!pl.plasticity;
        const groundOn = !!pl.groundEnabled;
        const groundY = pl.groundY;
        const groundFric = pl.groundFriction;
        const collisionOn = !!pl.collision && !!host.solveCollision;
        // 自碰撞的响应遍数：拖动时只跑 1 遍（旧版经典解算同款策略），
        // 其余情况跟随「碰撞迭代数」滑块；网格只建一次，遍数决定响应次数。
        const collisionPasses = lockCount > 0 ? 1 : Math.max(1, pl.collisionIters | 0);
        // 本帧是否处于"自动解缠"窗口（由上一帧的卡住检测设置）
        const rescueActive = this._rescueLeft > 0;

        // ---------- 迭代数（滑块 + 自动调节器）----------
        const profile = this.profile;
        let sliderIters = pl.iterations | 0;
        if (sliderIters < 1) sliderIters = 1;
        if (sliderIters > profile.maxIterations) sliderIters = profile.maxIterations;
        if (this._sliderIters !== sliderIters) {
            // 用户改了滑块：让调节器从新值重新开始
            this._sliderIters = sliderIters;
            this._iters = sliderIters;
        }
        if (this._iters < 1 || this._iters > sliderIters) this._iters = sliderIters;
        const iters = this._iters;

        // ---- 自适应刚度：让「少量迭代」达到「经典解算大量迭代」的收敛程度 ----
        // 经典解算每帧共做 3 × iterations 次约束迭代，每次残留 (1 - kc)；
        // 本求解器每帧做 SUBSTEPS × iters 次，那就把每次的刚度抬到
        //     k = 1 - (1 - kc)^(3·iterations / (SUBSTEPS·iters))
        // 这样整帧的残留误差和经典解算基本一致（等价于 Blender 用 quality
        // 本帧是否处于"自动解缠"窗口（由上一帧的卡住检测设置）
        const classicPasses = 3 * sliderIters;
        const ourPasses = Math.max(1, SUBSTEPS * iters);
        // 拉伸补偿：原本是 stiffness × (1.5 / stretchLimit)。
        // 问题在于 maxStretch < 1.5 的硬挺面料会被放大到 1.3 倍以上，
        // 再被 0.97 硬钳住 —— 于是 23 个预设（帆布、牛仔、金属板、竹席…）
        // 的每遍刚度全都变成同一个 0.95，看上去像同一张硬纸板，
        // 滑块拉到顶也分不出差别。
        // 现在把补偿因子的下限从 1.5 收到 1.2：
        //   · maxStretch ≤ 1.2 的硬挺面料（帆布、牛仔、金属板、硬纸…）仍然被抬到接近满刚度，
        //     不会像之前那样"声明很硬、动起来却像棉布"地塌下去；
        //   · maxStretch > 1.2 的面料按自己的行程递减补偿，软绸、氨纶的手感不变。
        const stretchDiv = stretchLimit < 1.2 ? 1.2 : (stretchLimit > 3 ? 3 : stretchLimit);
        const kc = Math.min(0.97, pl.stiffness * (1.5 / stretchDiv));
        let effStiff = 1 - Math.pow(1 - kc, classicPasses / ourPasses);
        if (!(effStiff >= LOW_SPEC.MIN_PASS_STIFF)) effStiff = LOW_SPEC.MIN_PASS_STIFF;
        if (effStiff > LOW_SPEC.MAX_PASS_STIFF) effStiff = LOW_SPEC.MAX_PASS_STIFF;

        // 其余情况跟随「碰撞迭代数」滑块；网格只建一次，遍数决定响应次数。
        const rest0 = c.baseRestLength > 0 ? c.baseRestLength : 0.03;
        const convEps = rest0 * CONVERGE_EPS;

        let totalPasses = 0;
        let maxIterUsed = 0;
        let frameViol = 0;      // 本帧最后一次迭代后的最大约束偏差（世界单位）
        // 🎵 碰撞音效用的观测量：本帧落地次数 / 落地冲击（速度）、自碰撞推开次数
        let groundHits = 0;
        let groundImpact = 0;
        let collisionHits = 0;
        let collisionEnergy = 0;

        // ---------- 子步 ----------
        for (let step = 0; step < SUBSTEPS; step++) {
            // Distribute the pointer displacement over the solver steps rather
            // than hitting all connected springs with the whole frame at once.
            if (!cannon && lockCount) {
                const t = (step+1)/SUBSTEPS, target = this.grabTargets;
                for (const i of this.lockSet) {
                    this.px[i] = this.lx[i] + (target[3*i]-this.lx[i])*t;
                    this.py[i] = this.ly[i] + (target[3*i+1]-this.ly[i])*t;
                    this.pz[i] = this.lz[i] + (target[3*i+2]-this.lz[i])*t;
                }
            }

            for (const i of this.releasing) {
                this.releaseOrigin[3*i] = this.px[i];
                this.releaseOrigin[3*i+1] = this.py[i];
                this.releaseOrigin[3*i+2] = this.pz[i];
            }
            // ===== 1. 积分（Verlet）=====
            for (let i = 0; i < n; i++) {
                if (this.iwEff[i] === 0) continue;   // 固定 / 被抓：整段跳过

                const xi = this.px[i], yi = this.py[i], zi = this.pz[i];
                const vx = (xi - this.ox[i]) * retention * velRet;
                const vy = (yi - this.oy[i]) * retention * velRet;
                const vz = (zi - this.oz[i]) * retention * velRet;
                this.ox[i] = xi; this.oy[i] = yi; this.oz[i] = zi;

                let fx = 0, fy = 0, fz = 0;
                if (windAccel !== 0) {
                    // 与经典解算相同的三组湍流，只是把 sin/cos 换成查表
                    const nx = xi * spatialFreq + timeWind;
                    const ny = yi * spatialFreq + timeWind * 1.2;
                    const nz = zi * spatialFreq + timeWind * 0.8;
                    const tx = fastSin(nx) * fastCos(ny) + fastSin(nz * 1.3) * fastCos(nx * 0.9);
                    const ty = fastSin(ny) * fastCos(nz) + fastSin(nx * 1.1) * fastCos(ny * 0.8);
                    const tz = fastSin(nz) * fastCos(nx) + fastSin(ny * 1.4) * fastCos(nz * 1.1);
                    const scale = windAccel * noiseAmp;
                    fx = (baseWindX + tx * noiseRandom) * scale;
                    fy = (baseWindY + ty * noiseRandom) * scale;
                    fz = (windZComp + tz * noiseRandom) * scale;
                }

                let dx = vx + (fx + gAccel * gravGX) * dt2;
                let dy = vy + (fy + gAccel * gravGY - this.extraG[i]) * dt2;
                let dz = vz + fz * dt2;

                if (dx > maxDelta) dx = maxDelta; else if (dx < -maxDelta) dx = -maxDelta;
                if (dy > maxDelta) dy = maxDelta; else if (dy < -maxDelta) dy = -maxDelta;
                if (dz > maxDelta) dz = maxDelta; else if (dz < -maxDelta) dz = -maxDelta;

                let nxp = xi + dx;
                let nyp = yi + dy;
                let nzp = zi + dz;

                // 地面碰撞
                if (groundOn && nyp < groundY) {
                    // 记一次"落地"：必须是"从上方砸下来"，
                    // 碰撞只改位置，权重（锁 / 固定）不变，无需重算
                    //   · 上一刻本来就在地面之上（oy 高于地面一小段）——否则躺在地上的
                    //     布料会每一子步都算一次落地，音效变成持续的哒哒声。
                    //   · 这一刻是往下走的、而且速度够快（dy 是负的且够大）——轻微沉降不算。
                    if (this.oy[i] > groundY + rest0 * 0.1 && dy < -rest0 * 0.12) {
                        groundHits++;
                        // 落地速度也换算成"格/秒"，和刹车式撞击同一把尺子；
                        groundImpact += (-dy / subDt) / rest0;
                    }
                    nyp = groundY;
                    const hvx = nxp - this.ox[i];
                    const hvz = nzp - this.oz[i];
                    this.ox[i] = nxp - hvx * groundFric;
                    this.oz[i] = nzp - hvz * groundFric;
                    this.oy[i] = nyp + (nyp - this.oy[i]) * 0.2;
                }

                this.px[i] = nxp; this.py[i] = nyp; this.pz[i] = nzp;
            }

            if (xpbd) {
                this.sLambda.fill(0); this.sLimitLambda.fill(0); this.bLambda.fill(0);
            }
            // ===== 2. 弹簧约束迭代（残差足够小就提前收工）=====
            let pass = 0;
            let firstViol = -1;
            let maxViol = 0;
            if (timed) this.updateXPBDPlasticity(pl, plasticCap, subDt);
            if (useWasm) this._wasm.load(this);
            if (cannon) {
                maxViol = this.cannon.solve(this, pl, subDt, iters, lockCount ? dragLimit : FREE_STRETCH_CAP, kc);
                pass = this.cannon.passes;
            } else while (pass < iters) {
                const reverse = (pass & 1) === 1;
                // ⚠️ 顺序很关键：弯曲约束必须走在结构约束前面。
                // 反过来的话（结构先、弯曲后），弯曲会把结构约束刚压下去的邻接距离
                // 又推开一点：被手拖着的那一格每遍都被"结构拉回 → 弯曲推散"来回挤，
                // 弹簧距离永远收不住（实测被拖时最大应变 3.3，看着就是橡皮筋）。
                // 让每一遍都以结构约束收尾，布料才真正"拉不动"。
                let viol = 0;
                if (xpbd) {
                    // Preset maxStretch was historically remapped, with a 1.3 floor
                    // while grabbed. Using the raw value (e.g. cotton 1.18) made
                    // XPBD hit a much tighter rigid limit than the legacy solver.
                    const xpbdCap = lockCount > 0 ? dragLimit : FREE_STRETCH_CAP;
                    maxViol = useWasm
                        ? this._wasm.solveXPBD(xpbdCompression, xpbdBaseAlpha, xpbdBendAlpha, xpbdCap, reverse, bendOn)
                        : this.solveXPBD(pl, dt2, reverse, xpbdCap);
                } else {
                    if (bendOn) viol = useWasm
                        ? this._wasm.solveBend(bendStiff, reverse, MAX_CORRECTION_BEND)
                        : this.solveBend(bendStiff, reverse);
                    maxViol = useWasm
                        ? this._wasm.solveStructural(
                            effStiff, compK, springDampV, plasticOn, this._plasticAllow,
                            pl.plasticityRate, pl.plasticityThreshold, pl.plasticityRecovery,
                            plasticMax, PLASTIC_YIELD, stretchCap, wasmCapNow,
                            SPRING_DEAD_ZONE, OVERSHOOT_ENERGY_LOSS, reverse, MAX_CORRECTION)
                        : this.solveStructural(effStiff, compK, springDampV, plasticOn, pl, stretchCap, reverse, plasticCap, lockCount > 0);
                }
                if (viol > maxViol) maxViol = viol;
                pass++;
                if (firstViol < 0) firstViol = maxViol;
                if (!xpbd && maxViol < convEps) break;                    // 已经解算干净
                if (!xpbd && maxViol < firstViol * CONVERGE_REL) break;   // 收益递减（Blender 的 1% 相对残差）
            }
            if (timed) {
                if (useWasm) {
                    const damping = 1 - Math.pow(1 - Math.min(1, Math.max(0, springDampV)), subDt * 300);
                    if (damping !== 0) this._wasm.dampXPBD(damping);
                } else {
                    this.dampXPBD(subDt, springDampV);
                }
            }
            if (useWasm) {
                this._wasm.store(this);
                if (!xpbd && plasticOn) this._restDirty = true;
            }
            if (!cannon) {
                if (lockCount > 0) {
                    this.spreadGripTension(1 + (dragLimit-1)*0.55);
                    this.solvePinch(subDt,pl);
                    this.dampDragRipples(subDt, 1, xpbd);
                } else if (this.foldRelease > 0) {
                    // Fade out only the short-wave damping; don't keep
                    // projecting folds after the hand lets go.
                    this.dampDragRipples(subDt, this.foldRelease / FOLD_RELEASE_SECONDS);
                    this.foldRelease = Math.max(0, this.foldRelease - dt / SUBSTEPS);
                }
            }
            // The stretch cap can still make a large positional correction
            // after an extreme pull. Bound the grip's recovery speed and keep
            // that correction out of the next Verlet velocity.
            for (const i of this.releasing) {
                const j = 3*i, origin = this.releaseOrigin;
                const x=this.px[i]-origin[j], y=this.py[i]-origin[j+1], z=this.pz[i]-origin[j+2];
                const dist2=x*x+y*y+z*z;
                const cap=rest0*subDt*185;
                if (dist2 > cap*cap && this.iwEff[i]) {
                    const t=cap/Math.sqrt(dist2);
                    this.px[i]=origin[j]+x*t; this.py[i]=origin[j+1]+y*t; this.pz[i]=origin[j+2]+z*t;
                    this.ox[i]=origin[j]; this.oy[i]=origin[j+1]; this.oz[i]=origin[j+2];
                }
                this.releaseTime[i]=Math.max(0,this.releaseTime[i]-dt/SUBSTEPS);
                // Extreme extension can outlast the fade. Never remove the
                // limiter while it is still taking up excess correction.
                if (!this.releaseTime[i] && dist2 <= cap*cap) this.releasing.delete(i);
            }
            this.stats.algorithm = cannon ? "Cannon.js" : xpbd ? "XPBD" : "PBD";
            frameViol = maxViol;
            totalPasses += pass;
            if (pass > maxIterUsed) maxIterUsed = pass;

            // ===== 3. 自碰撞（可选，交给宿主跑经典实现）=====
            // 自动解缠窗口里，即使自碰撞关着也要跑一遍小半径自接触（第 4 个参数通知宿主）
            if ((collisionOn || rescueActive) && step === SUBSTEPS - 1) {
                // 轻量档：隔帧跑一次（宿主会同时把半径调小、响应遍数压到 1）
                const rescueOnly = !collisionOn;
                const every = rescueOnly ? 1 : (pl.collisionLight ? 2 : profile.collisionEveryNFrames);
                this._collisionTick++;
                if ((this._collisionTick % every) === 0) {
                    this.flush();
                    const hits = host.solveCollision(c, this.lockSet, rescueOnly ? 6 : collisionPasses,
                        rescueOnly ? (this._rescueRadius || 0.8) : 0,
                        rescueOnly ? RESCUE_PUSH_MUL : 1);
// 作用：① 静置时不再微抖 → 能进入休眠 ② 残差能真正降到 0 → 能提前退出迭代
                    if (hits > 0) {
                        collisionHits++;
                        collisionEnergy += hits;
                    }
                    this.sync();
                    // 碰撞只改位置，权重（锁 / 固定）不变，无需重算
                }
            }
        }

        // ---------- 写回 + 刷新几何 ----------
        this.flush();
        if (host.afterSolve) host.afterSolve(c);

        // ---------- 自动迭代调节器（保软硬、保帧率）----------
        let maxMove2 = 0;
        const lx = this.lx, ly = this.ly, lz = this.lz;
        for (let i = 0; i < n; i++) {
            const ddx = this.px[i] - lx[i];
            const ddy = this.py[i] - ly[i];
            const ddz = this.pz[i] - lz[i];
            const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
            if (d2 > maxMove2) maxMove2 = d2;
            lx[i] = this.px[i]; ly[i] = this.py[i]; lz[i] = this.pz[i];
        }

        // ---------- 撞击检测（布料音效用）----------
        // 关键：用"拓扑自检"触发，而不是应变。
        // 被手指抓着的点要跳过：那几个点是被直接搬到鼠标位置的，
        // 位移一秒几十格，混进来会把普通拖拽误判成撞击（实测虚高到 1000 格/秒）。
        //
        // 要点：判据必须落在"整块布 vs 一小片布"上，不能落在"速度有多大"上。
        // 三角面求交才是真正的判据。这个回调比较贵，所以只在布料静止时每 120 帧查一次。
        // 关掉自碰撞时，布料可能已经穿过自己并被约束卡住（局部极小）：此时它确实不动，
        // 能分开的是"刹住的点占多少"：猛甩 0.20，轻拨 0.13，静止 0.00。
        const ox = this.ox, oy = this.oy, oz = this.oz;
        const lk = this.lock, lv = this.lv;
        const invSubDt = subDt > 0 ? 1 / subDt : 0;
        const restUnits = this.cloth && this.cloth.baseRestLength > 0 ? this.cloth.baseRestLength : 0.039;
        let brakedCount = 0, freeCount = 0;
        // 🎵 风吹布料的两个观测量（只在解算帧顺带累加，不额外遍历）：
        //   windMotion = 自由点平均速率（格/秒）——"布抖得多快"
        //   windTension = 结构弹簧的平均正向拉伸率——"布被绷得多紧"
        let sumVel = 0;
        for (let i = 0; i < n; i++) {
            if (lk[i] === 1) { lv[i] = 0; continue; }
            const vx = this.px[i] - ox[i];
            const vy = this.py[i] - oy[i];
            const vz = this.pz[i] - oz[i];
            const nowVel = Math.sqrt(vx * vx + vy * vy + vz * vz) * invSubDt / restUnits;   // 格/秒
            sumVel += nowVel;
            const wasVel = lv[i];
            freeCount++;
            // 这一点上一帧飞得快、这一帧停住了 = 这一点被刹住
            if (wasVel > IMPACT_MIN_VEL && nowVel / Math.max(wasVel, 1e-6) < IMPACT_MAX_RATIO) {
                brakedCount++;
            }
            lv[i] = nowVel;
        }
        const brakedFraction = freeCount > 0 ? brakedCount / freeCount : 0;
        // 平均速率不用再乘子步数：这里本来就是"每个子步的位移 / 子步时长"，已经是格/秒。
        const windMotion = freeCount > 0 ? sumVel / freeCount : 0;
        // 绷紧度：只统计结构弹簧，弯曲弹簧本来就有静态长度差，混进来会虚高。
        let sumStretch = 0, stretchCount = 0;
        {
            const si = this.si, sj = this.sj, sRest = this.sRest;
            const px = this.px, py = this.py, pz = this.pz;
            for (let k = 0; k < this.m; k++) {
                const a = si[k], b = sj[k];
                const dx = px[b] - px[a], dy = py[b] - py[a], dz = pz[b] - pz[a];
                const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
                const rest = sRest[k] || 1e-6;
                // 只有"被拉长"才算绷紧；被压短（布堆叠）不参与
                if (dist > rest) sumStretch += (dist - rest) / rest;
                stretchCount++;
            }
        }
        const windTension = stretchCount > 0 ? sumStretch / stretchCount : 0;
        // 松手的瞬间不用额外排除：那些被抓过的点在 lv[] 里记的是 0（抓着的帧被跳过），
        // 所以它们本来就不会被算成"刹住"，放开的声音仍由 release 音效负责。
        //
        // 强度直接用"刹住的点占多少"折算成 0~1，不再用速度当音量：
        // 速度分不开轻拨和猛甩（两者峰速都在 10 格/秒左右），但占比能分开。
        // 这一次额外扫描只在"即将休眠"的帧才做，所以动着的布料完全不受影响。
        // IMPACT_MIN_FRACTION 以下是正常摆动/松手后的自然收敛，完全不出声。
        let impact = 0;
        if (lockCount === 0 && brakedFraction > IMPACT_MIN_FRACTION) {
            impact = Math.min(1, (brakedFraction - IMPACT_MIN_FRACTION)
                / (IMPACT_FULL_FRACTION - IMPACT_MIN_FRACTION));
        }

        // 休眠守卫：除了"几乎不动"，还要求"没有明显残余形变"。
        // 不许睡，让解算继续尝试把它顶出来。
        // 但还带着 19%~46% 的相对应变（正常悬挂只有 2.6%~4.2%），说明它还在"较劲" ——
        // 不许睡，让解算继续尝试把它顶出来。
        // 这一次额外扫描只在"即将休眠"的帧才做，所以动着的布料完全不受影响。
        const stillBase = pl.wind <= 0.001 && !plasticOn && lockCount === 0 && !collisionOn && !this.releasing.size;
        if (profile.sleepEnabled && stillBase && maxMove2 < LOW_SPEC.SLEEP_EPS2) {
            let strainOk = true;
            if (pl.sleepGuard) {
                const maxRel = this.maxRelativeStrain();
                this.stats.maxStrain = maxRel;
                strainOk = maxRel < SLEEP_MAX_STRAIN;
                if (!strainOk) {
                    this._strainedFrames = (this._strainedFrames | 0) + 1;
                    if (this._strainedFrames > SLEEP_GUARD_MAX_FRAMES) {
                        strainOk = true;          // 兜底：别为了一个收敛不了的姿态一直烧电
                        this._strainedFrames = 0;
                    }
                } else {
                    this._strainedFrames = 0;
                }
            }
            if (strainOk) {
                this.sleepFrames++;
                if (this.sleepFrames >= LOW_SPEC.SLEEP_FRAMES) {
                    this.asleep = true;
                    this._decorVersion = host.decorVersion ? host.decorVersion() : 0;
                }
            } else {
                this.sleepFrames = 0;
            }
        } else {
            this.sleepFrames = 0;
            this._strainedFrames = 0;
        }

        // ---------- 卡住检测 / 自动解缠 ----------
        this.updateRescue(pl, collisionOn, maxMove2, rest0);

        // ---------- 自动迭代调节器（保软硬、保帧率）----------
        const ms = ((typeof performance !== "undefined" && performance.now) ? performance.now() : 0) - t0;
        this._lastMs = ms;
        this.updateIterationGovernor(ms, sliderIters, profile);

        // ---------- 诊断 ----------
        const st = this.stats;
        st.passes = totalPasses;
        st.iters = maxIterUsed;
        st.effStiff = effStiff;
        st.maxViol = frameViol;
        // 🎵 碰撞/风声的观测：本帧最大位移、落地次数与冲击、自碰撞推开次数
        st.maxMove = Math.sqrt(maxMove2);
        st.groundHits = groundHits;
        st.groundImpact = groundImpact;
        st.collisionHits = collisionHits;
        st.collisionEnergy = collisionEnergy;
        // 🎵 "啪"的一声：0~1 的撞击强度（0 表示没撞）
        st.impact = impact;
        // 调试用：本帧被刹住的点占比，用来标定门槛
        st.impactVel = brakedFraction;
        // 🎵 风吹布料：抖动速度与绷紧度（wallWind 音效用）
        st.windMotion = windMotion;
        st.windTension = windTension;
        st.rescues = this._rescues;
        st.rescueLeft = this._rescueLeft;
        st.rescueHot = this._rescueHot = Math.max(0, (this._rescueHot | 0) - 1);
        st.intersections = this.stats.intersections;
        st.ms = ms;
        st.asleep = this.asleep;
        st.sleepFrames = this.sleepFrames;
        st.steps++;
    }

    /**
     * 本帧最大相对应变（|当前长度 − 静止长度| / 静止长度），含弯曲弹簧。
     * 只在"即将休眠"这一刻调用一次 —— 动着的布料根本用不到，所以几乎不花性能。
     */
    maxRelativeStrain() {
        const px = this.px, py = this.py, pz = this.pz;
        const si = this.si, sj = this.sj, sRest = this.sRest;
        const m = this.m;
        let maxRel = 0;
        for (let k = 0; k < m; k++) {
            const a = si[k], b = sj[k];
            const dx = px[b] - px[a], dy = py[b] - py[a], dz = pz[b] - pz[a];
            const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
            const rest = sRest[k] || 1e-6;
            const rel = Math.abs(dist - rest) / rest;
            if (rel > maxRel) maxRel = rel;
        }
        const bi = this.bi, bj = this.bj, bRest = this.bRest;
        for (let k = 0; k < this.bm; k++) {
            const a = bi[k], b = bj[k];
            const dx = px[b] - px[a], dy = py[b] - py[a], dz = pz[b] - pz[a];
            const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
            const rest = bRest[k] || 1e-6;
            const rel = Math.abs(dist - rest) / rest;
            if (rel > maxRel) maxRel = rel;
        }
        return maxRel;
    }

    /**
     * 卡住检测 / 自动解缠
     * 触发条件（每 JAM_CHECK_FRAMES 帧评估一次）：
     *   · 本帧位移 < 静止长度 × 0.2%（肉眼不可见）
     *   · 但最大相对应变 > 8%（说明它还在"较劲"，不是自然垂坠）
     *   · 用户没有开自碰撞（开着的话本来就一直在处理）
     * 触发后连续 RESCUE_FRAMES 帧做小半径自接触（半径 0.35 格、1 遍），
     * 把贴在一起的两层顶开，通常就能让布料自己解开；最多 MAX_RESCUES 次。
     */
    updateRescue(pl, collisionOn, maxMove2, rest0) {
        if (this._rescueLeft > 0) this._rescueLeft--;
        if (this._rescueCool > 0) this._rescueCool--;
        this.stats.rescueLeft = this._rescueLeft;
        // 关键：用"拓扑自检"触发，而不是应变。
        const move = Math.sqrt(maxMove2);
        this._moveEma = this._moveEma > 0 ? this._moveEma * 0.75 + move * 0.25 : move;
        if (this._moveEma > rest0 * JAM_MOVE_FRAC) { this._stillFrames = 0; return; }
        this._stillFrames = (this._stillFrames | 0) + 1;
        if (collisionOn || !pl.autoRescue) return;
        if (this._rescueLeft > 0 || this._rescueCool > 0) return;
        if (this._rescues >= MAX_RESCUES) return;
        if (this._stillFrames < JAM_STILL_FRAMES) return;
        // 关键：用"拓扑自检"触发，而不是应变。
        // 半径阶梯：救得越多、半径越大（最终等同标准自碰撞）
        // 三角面求交才是真正的判据。这个回调比较贵，所以只在布料静止时每 120 帧查一次。
        if ((this._stillFrames - JAM_STILL_FRAMES) % JAM_CHECK_EVERY !== 0) return;
        const hits = this.host.countSelfIntersections ? (this.host.countSelfIntersections(this.cloth) | 0) : 0;
        this.stats.intersections = hits;
        if (hits <= 0) return;
        this._rescueLeft = RESCUE_FRAMES;
        this._rescueCool = RESCUE_COOLDOWN;
        // 半径阶梯：救得越多、半径越大（最终等同标准自碰撞）
        this._rescueRadius = RESCUE_RADII[Math.min(RESCUE_RADII.length - 1, this._rescues)];
        this._rescues++;
        this.stats.rescues = this._rescues;
        this.stats.rescueLeft = this._rescueLeft;
        this.stats.lastRescueStep = this.stats.steps;
        this._rescueHot = 300;          // 扳手图标再多亮 3 秒，避免一闪而过看不到
        this._stillFrames = 0;
    }

    /**
     * 自动迭代调节器
     * 单步耗时超过预算 → 少跑几遍迭代（同时 effStiff 会按同一套数学抬高，
     * 保证整帧的收敛程度不变，也就是"软硬不变、只是没那么精确"）；
     * 耗时富余 → 逐步恢复到滑块设定值。
     * 带迟滞 + 慢速调整，避免在阈值附近来回跳。
     */
    updateIterationGovernor(ms, sliderIters, profile) {
        if (!profile.autoIterations) return;
        this._emaMs = this._emaMs > 0 ? this._emaMs * 0.9 + ms * 0.1 : ms;
        this._govFrames++;
        if (this._govFrames < 20) return;
        this._govFrames = 0;

        const budget = profile.stepBudgetMs;
        const floor = Math.min(profile.minAutoIterations, sliderIters);
        let next = this._iters;

        if (this._emaMs > budget * 1.6) next = this._iters - 2;
        else if (this._emaMs > budget) next = this._iters - 1;
        else if (this._emaMs < budget * 0.5) next = this._iters + 1;

        if (next < floor) next = floor;
        if (next > sliderIters) next = sliderIters;
        this._iters = next;
    }
}

/** 兼容旧名字（script.js 之前 import 的是 LowSpecSolver） */
export const LowSpecSolver = ClothSolver;

export { SHAKE, shakeParams };

const EMPTY = [];
