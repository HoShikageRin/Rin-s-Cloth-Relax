/* ==========================================================================
 * 布料音效系统（Web Audio API，无外部音频文件）
 * --------------------------------------------------------------------------
 * 所有声音都是程序化合成的：白噪声 + 滤波 + 包络 + 颗粒化。
 *   - 拉扯 / 摩擦：一条持续噪声，音量跟拖拽速度走
 *   - 松开 / 回弹：一段快速衰落的扫频噪声 + 一记低频"闷响"
 *   - 割布：高频、窄带、带锯齿颗粒感的持续声（和撕扯明显不同）
 *   - 撕扯：一串随机颗粒爆点，每次撕开纤维都是一记
 *   - 碰撞：布料自己撞自己 / 落到地面时的一记闷响（可单独关掉）
 *   - 强风：跟着布料真实抖动持续调制的一片风声（可单独关掉）
 *
 * 对外接口（script.js 调用）：
 *   ClothSFX.setEnabled(bool)          开关
 *   ClothSFX.unlock()                  首次用户手势时解锁 AudioContext
 *   ClothSFX.setPreset(id)             切换音色预设
 *   ClothSFX.setVolume(v) / setGain(kind, v)
 *   ClothSFX.dragStart() / dragMove(speed) / dragEnd()
 *   ClothSFX.cutStart() / cutMove() / cutEnd()
 *   ClothSFX.tearBurst(strength)
 *   ClothSFX.release()
 *   ClothSFX.collisionBurst(strength)  布料碰撞（强度 0~1）
 *   ClothSFX.windFlow(motion, tension, gust)  风吹布料的每帧调制（motion 格/秒）
 *   ClothSFX.windStop()                主动收掉风声
 *   ClothSFX.splash(strength)          泼水（强度 0~1）
 *   ClothSFX.setCollisionSound(bool) / setWindSound(bool)
 *   ClothSFX.onStateChange(fn)         状态变化回调（用于刷新 UI 文本）
 * ========================================================================== */
(function (global) {
    "use strict";

    // ----------------------------------------------------------------
    // 音色预设：每个面料一种"性格"
    //   friction 摩擦：bandpass 中心频率 + Q + 颗粒感
    //   release  松开：降落扫频的落点 + 时长 + 闷响量
    //   cut      割布：高频窄带的中心频率 + 颗粒率
    //   tear     撕扯：颗粒中心频率 + 每秒颗粒数 + 单次时长
    //   gain     整体音量倍率
    // ----------------------------------------------------------------
    const PRESETS = {
        cotton: {
            name: "棉布",
            friction: { freq: 900, q: 1.15, grain: 0.16, grainFreq: 2400 },
            release: { freq: 780, dur: 0.30, sweep: 0.55, thump: 0.16 },
            cut: { freq: 5400, q: 2.6, grainRate: 26, grain: 0.55 },
            tear: { freq: 1900, rate: 30, dur: 0.26, jitter: 0.35 },
            gain: 1.0
        },
        linen: {
            name: "亚麻",
            friction: { freq: 1300, q: 0.85, grain: 0.30, grainFreq: 3400 },
            release: { freq: 950, dur: 0.26, sweep: 0.5, thump: 0.13 },
            cut: { freq: 6200, q: 2.2, grainRate: 34, grain: 0.65 },
            tear: { freq: 2400, rate: 40, dur: 0.22, jitter: 0.45 },
            gain: 1.0
        },
        silk: {
            name: "丝绸",
            friction: { freq: 2100, q: 1.9, grain: 0.05, grainFreq: 5200 },
            release: { freq: 1500, dur: 0.42, sweep: 0.7, thump: 0.07 },
            cut: { freq: 8200, q: 3.2, grainRate: 16, grain: 0.30 },
            tear: { freq: 3800, rate: 18, dur: 0.38, jitter: 0.20 },
            gain: 0.92
        },
        canvas: {
            name: "帆布 / 粗麻",
            friction: { freq: 620, q: 0.7, grain: 0.46, grainFreq: 1800 },
            release: { freq: 520, dur: 0.24, sweep: 0.4, thump: 0.24 },
            cut: { freq: 4200, q: 1.6, grainRate: 44, grain: 0.85 },
            tear: { freq: 1400, rate: 52, dur: 0.24, jitter: 0.55 },
            gain: 1.05
        },
        leather: {
            name: "皮革",
            friction: { freq: 480, q: 1.0, grain: 0.38, grainFreq: 1500 },
            release: { freq: 400, dur: 0.32, sweep: 0.35, thump: 0.32 },
            cut: { freq: 3600, q: 1.4, grainRate: 30, grain: 0.9 },
            tear: { freq: 1100, rate: 36, dur: 0.30, jitter: 0.5 },
            gain: 1.0
        },
        tulle: {
            name: "薄纱 / 雪纺",
            friction: { freq: 2800, q: 2.4, grain: 0.04, grainFreq: 7000 },
            release: { freq: 2000, dur: 0.30, sweep: 0.8, thump: 0.04 },
            cut: { freq: 9500, q: 3.6, grainRate: 20, grain: 0.25 },
            tear: { freq: 5200, rate: 26, dur: 0.28, jitter: 0.18 },
            gain: 0.85
        },
        paper: {
            name: "纸 / 硬挺料",
            friction: { freq: 1600, q: 0.9, grain: 0.42, grainFreq: 4800 },
            release: { freq: 1100, dur: 0.20, sweep: 0.45, thump: 0.10 },
            cut: { freq: 7200, q: 1.8, grainRate: 52, grain: 0.80 },
            tear: { freq: 3000, rate: 64, dur: 0.20, jitter: 0.60 },
            gain: 1.0
        },
        denim: {
            name: "牛仔布",
            friction: { freq: 780, q: 0.95, grain: 0.34, grainFreq: 2200 },
            release: { freq: 640, dur: 0.28, sweep: 0.45, thump: 0.20 },
            cut: { freq: 4800, q: 1.7, grainRate: 38, grain: 0.75 },
            tear: { freq: 1600, rate: 44, dur: 0.26, jitter: 0.5 },
            gain: 1.02
        },
        metallic: {
            name: "金属感涂层",
            friction: { freq: 3200, q: 3.4, grain: 0.02, grainFreq: 8600 },
            release: { freq: 2600, dur: 0.36, sweep: 0.9, thump: 0.06 },
            cut: { freq: 10800, q: 4.2, grainRate: 14, grain: 0.20 },
            tear: { freq: 6400, rate: 20, dur: 0.30, jitter: 0.15 },
            gain: 0.88
        }
    };

    const DEFAULT_PRESET = "cotton";

    // 拉扯摩擦声的速度门槛：低于它就是"手已经停住了"，不再发声。
    // 0.06 对应一次很慢的微调；0.16 是跟随关闭时的平滑时间常数（秒）。
    const DRAG_SILENT_BELOW = 0.06;
    const FRICTION_FADE = 0.16;
    // 风吹布料：低于这个运动量就判定布料静止，沙沙声立刻收掉（不留底噪）。
    // 实测（350 顶点、风力滑块 0.1→2.0）：无风 0.00、微风 0.62、中 1.34、
    // 较强 3.06、强 3.68、最大 8.78 —— 所以门槛落在 0.3 附近。
    const WIND_SILENT_BELOW = 0.30;
    // 多少格/秒算"满速的风"：取实测最大风（8.78）略高一点
    const WIND_FULL_MOTION = 9.0;
    // 绷紧度的满档：实测静止 0.0023、最大风 0.0165，取 0.018
    const WIND_FULL_TENSION = 0.018;
    // 布料停下后风声的收尾时间常数（秒）：短一点，用户要"立刻"消失
    const WIND_FADE_TAIL = 0.10;
    // 泼水声：同一时刻只发一次，避免连续水珠每帧都炸
    let splashCooldownUntil = 0;
    /**
     * 碰撞声 / 风声的参数由现有音色**推导**，不单独在 9 条预设里再写一遍：
     *   · 碰撞 = 一记闷响，取 release 的落点频率往下沉 + 它的 thump（厚重料子更闷）
     *   · 强风 = 一大团宽带噪声，取 friction 的中心频率往下拉、Q 压得很平
     * 这样换音色时碰撞/风会自动跟着"换性格"，不用维护两套表。
     */
    function deriveSpecs(p) {
        const r = p.release;
        const f = p.friction;
        const c = p.cut;
        return {
            collision: {
                freq: Math.max(90, r.freq * 0.45),
                thump: Math.max(0.06, r.thump * 1.1),
                dur: Math.max(0.10, r.dur * 0.55),
                crack: Math.max(0.05, f.grain * 0.5)
            },
            wind: {
                // 宽带：中心频率低、Q 小，听起来才是"一整片布被吹起来"而不是窄带啸叫
                freq: Math.max(180, f.freq * 0.55),
                q: 0.55,
                // 高频的"呼啦"层，取割布频率的 0.4 倍（不同料子的高频质感不同）
                hiss: Math.max(400, c.freq * 0.4),
                hissGain: Math.max(0.03, c.grain * 0.35),
                // 拍打感：厚料子（release 的 thump 大）拍打更响，薄纱几乎没有
                flapGain: Math.min(0.9, 0.25 + r.thump * 2.2),
                flapFreq: Math.max(220, r.freq * 0.7),
                // 绷紧时摩擦音变"细"的宽度：料子越滑（friction 的 Q 越高）越窄
                tightness: Math.max(0.6, Math.min(2.0, f.q * 1.1)),
                // 颗粒密度：直接取摩擦颗粒率，薄纱细碎、厚布粗砺
                grainRate: Math.max(0, f.grain)
            },
            splash: {
                // 泼水的主体冲刷频率：取摩擦落到水里之后的"湿"版本，往低走
                freq: Math.max(300, f.freq * 0.75),
                // 水团落下的低频重量感
                thump: Math.max(70, r.freq * 0.2)
            }
        };
    }

    // ----------------------------------------------------------------
    // 内部状态
    // ----------------------------------------------------------------
    let ctx = null;
    let master = null;
    let comp = null;
    // 🔬 输出电平表（验收脚本读它，判断"到底出没出声"）
    let meter = null;
    let meterBuf = null;
    let enabled = false;
    let presetId = DEFAULT_PRESET;
    let volume = 0.6;
    const gains = { drag: 1.0, cut: 1.0, tear: 1.0, collision: 1.0, wind: 1.0 };
    // 碰撞声 / 风声各自的总开关（默认都开，用户可单独关掉）
    let collisionSound = true;
    let windSound = true;
    // 风声链的运行状态：停吹后要记住"上一帧强度"，用来判断是不是该收声
    let lastWindLevel = 0;
    let stateCb = null;
    let noiseBuf = null;

    // 调用计数：自动化验收用来确认"手势真的触发了音效"（不影响听感）
    const calls = { dragStart: 0, dragMove: 0, dragEnd: 0, release: 0, cutStart: 0, cutMove: 0, cutEnd: 0, tearBurst: 0, cutBurst: 0, collisionBurst: 0, windFlow: 0, splash: 0, grains: 0 };

    // 摩擦声（持续）
    let dragChain = null;
    // 割布声（持续）
    let cutChain = null;
    // 风吹布料（持续）
    let windChain = null;

    function notifyState() {
        if (typeof stateCb === "function") {
            try { stateCb(enabled && !!ctx); } catch (e) { /* 忽略 UI 回调异常 */ }
        }
    }

    /** 生成一段循环白噪声缓冲，全系统复用 */
    function getNoiseBuffer() {
        if (noiseBuf) return noiseBuf;
        // 8 秒而不是 2 秒：风声是一条能连续响几分钟的持续链，
        // 2 秒的循环在长时间侧吹时会听出周期感（要求⑤"不能有重复循环采样的机械感"）。
        // 8 秒 × 48kHz × 4B ≈ 1.5MB，可接受。
        const len = Math.floor(ctx.sampleRate * 8);
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        // 首尾交叉淡化：播放到循环接缝时不会出现"咔"的一下
        const fade = Math.floor(ctx.sampleRate * 0.05);
        for (let i = 0; i < fade; i++) {
            const t = i / fade;
            const head = data[i];
            const tail = data[len - fade + i];
            data[i] = head * t + tail * (1 - t);
        }
        return noiseBuf;
    }

    /** 创建音频上下文（必须在用户手势之后才会真正出声） */
    function ensureContext() {
        if (ctx) {
            if (ctx.state === "suspended") ctx.resume().catch(() => {});
            return ctx;
        }
        const AC = global.AudioContext || global.webkitAudioContext;
        if (!AC) return null;
        try {
            ctx = new AC();
        } catch (e) {
            ctx = null;
            return null;
        }

        master = ctx.createGain();
        master.gain.value = 0;

        // 压缩器把撕扯的爆点压住，避免尖刺盖过一切
        comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -12;
        comp.knee.value = 18;
        comp.ratio.value = 4;
        comp.attack.value = 0.004;
        comp.release.value = 0.16;

        master.connect(comp);
        comp.connect(ctx.destination);

        // 🔬 验收用：在压缩器之后挂一个分析器，能读到"最终送到扬声器的电平"。
        // 不影响听感（analyser 是旁路读），只给自动化脚本一个客观判据 ——
        // 否则"静止时到底还响不响"只能靠耳朵猜。
        try {
            meter = ctx.createAnalyser();
            meter.fftSize = 2048;
            meterBuf = new Float32Array(meter.fftSize);
            comp.connect(meter);
        } catch (e) {
            meter = null;
        }

        return ctx;
    }

    /** 读一帧 RMS（0~1）。没在响返回 0。 */
    function readRms() {
        if (!meter || !meterBuf) return 0;
        meter.getFloatTimeDomainData(meterBuf);
        let sum = 0;
        for (let i = 0; i < meterBuf.length; i++) {
            const v = meterBuf[i];
            sum += v * v;
        }
        return Math.sqrt(sum / meterBuf.length);
    }

    function applyMasterLevel() {
        if (!ctx || !master) return;
        const target = enabled ? volume : 0;
        // 用短时斜坡，避免开关时的爆音
        const t = ctx.currentTime;
        master.gain.cancelScheduledValues(t);
        master.gain.setTargetAtTime(target, t, 0.05);
    }

    function preset() {
        return PRESETS[presetId] || PRESETS[DEFAULT_PRESET];
    }

    /** 颗粒爆点：截取一小段噪声，走带通 + 快包络，模拟"纤维崩断" */
    function spawnGrain(spec, opts) {
        if (!ctx || !master) return;
        calls.grains++;
        const t0 = opts && opts.at !== undefined ? opts.at : ctx.currentTime;
        const dur = opts && Number.isFinite(opts.dur) ? opts.dur : 0.05;
        // amp 必须是有限正数：调用方算错时退回一个安全值，否则整段包络会变成 NaN
        const amp = opts && Number.isFinite(opts.amp) && opts.amp > 0 ? opts.amp : 0.12;
        const freq = opts && Number.isFinite(opts.freq) ? opts.freq : spec.freq;

        const src = ctx.createBufferSource();
        src.buffer = getNoiseBuffer();
        src.loop = true;
        // 随机起点，避免每次颗粒都一模一样
        const offset = Math.random() * (noiseBuf.duration - 0.1);

        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = freq;
        bp.Q.value = (opts && opts.q) || 1.6;
        // glide：水珠那种"嘀——嗒"的下滑。0 表示平直的短爆点（纤维崩断、颗粒噪声）。
        if (opts && Number.isFinite(opts.glide) && opts.glide > 0) {
            bp.frequency.setValueAtTime(freq, t0);
            bp.frequency.exponentialRampToValueAtTime(Math.max(80, freq * (1 - opts.glide)), t0 + dur);
        }

        const env = ctx.createGain();
        env.gain.value = 0;
        env.gain.setValueAtTime(0.0001, t0);
        env.gain.exponentialRampToValueAtTime(Math.max(0.0001, amp), t0 + dur * 0.18);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

        src.connect(bp);
        bp.connect(env);
        env.connect(master);

        src.start(t0, offset);
        src.stop(t0 + dur + 0.02);
        // 让浏览器尽早回收节点
        src.onended = () => {
            try { src.disconnect(); bp.disconnect(); env.disconnect(); } catch (e) {}
        };
    }

    // ----------------------------------------------------------------
    // 摩擦声：持续噪声链，音量随拖拽速度
    // ----------------------------------------------------------------
    function buildDragChain() {
        const p = preset().friction;
        const src = ctx.createBufferSource();
        src.buffer = getNoiseBuffer();
        src.loop = true;

        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = p.freq;
        bp.Q.value = p.q;

        // 二级高通，去掉低频"轰鸣"，听起来更像织物而不是风
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = Math.max(120, p.freq * 0.22);

        const gain = ctx.createGain();
        gain.gain.value = 0;

        src.connect(bp);
        bp.connect(hp);
        hp.connect(gain);
        gain.connect(master);

        const offset = Math.random() * (noiseBuf.duration - 0.2);
        src.start(0, offset);

        return { src, bp, hp, gain, lastGrain: 0 };
    }

    function destroyChain(chain) {
        if (!chain) return;
        try {
            chain.gain.gain.cancelScheduledValues(ctx.currentTime);
            chain.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
            chain.src.stop(ctx.currentTime + 0.12);
        } catch (e) { /* 已停止的节点再停会抛，忽略 */ }
        setTimeout(() => {
            try {
                chain.src.disconnect();
                chain.bp.disconnect();
                chain.hp.disconnect();
                chain.gain.disconnect();
            } catch (e) {}
        }, 200);
    }

    // ----------------------------------------------------------------
    // 割布声：高频窄带 + 规律颗粒，和撕扯的随机爆破明显不同
    // ----------------------------------------------------------------
    function buildCutChain() {
        const p = preset().cut;
        const src = ctx.createBufferSource();
        src.buffer = getNoiseBuffer();
        src.loop = true;

        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = p.freq;
        bp.Q.value = p.q;

        const gain = ctx.createGain();
        gain.gain.value = 0;

        src.connect(bp);
        bp.connect(gain);
        gain.connect(master);

        const offset = Math.random() * (noiseBuf.duration - 0.2);
        src.start(0, offset);

        return { src, bp, gain, grainTimer: null };
    }

    // ----------------------------------------------------------------
    // 风吹布料：一条持续的风声链，由"布抖得多快"驱动
    // ----------------------------------------------------------------
    // 为什么不做成一次性爆发（旧 windGust）：用户要求"布料静止时沙沙声立刻
    // 衰减消失、不能一直有底噪"，同时要"强度跟随质点速度而不是风力线性放大"。
    // 一个被每帧重新调制的持续链天然满足这两条：抖动停了 gain 就直接归零，
    // 没有重新触发的循环采样，也就没有机械重复感。
    //
    // 三层：
    //   body  低频宽带噪声 —— 布整体被掀起来的那片"呼呼"
    //   hiss  高频高通噪声 —— 料子细碎的"簌簌"
    //   flap  随机拍打颗粒 —— 大幅摆动时混进来的"啪嗒"（厚料子更明显）
    function buildWindChain() {
        const spec = deriveSpecs(preset()).wind;
        const src = ctx.createBufferSource();
        src.buffer = getNoiseBuffer();
        src.loop = true;

        const body = ctx.createBiquadFilter();
        body.type = "bandpass";
        body.frequency.value = spec.freq;
        body.Q.value = spec.q;

        const bodyGain = ctx.createGain();
        bodyGain.gain.value = 0;

        const src2 = ctx.createBufferSource();
        src2.buffer = getNoiseBuffer();
        src2.loop = true;

        const hiss = ctx.createBiquadFilter();
        hiss.type = "highpass";
        hiss.frequency.value = spec.hiss;

        // 高频层再套一记低通，把最刺耳的那一截削掉（要求③"不要刺耳噪音"）
        const hissLp = ctx.createBiquadFilter();
        hissLp.type = "lowpass";
        hissLp.frequency.value = Math.min(12000, spec.hiss * 2.6);
        hissLp.Q.value = 0.5;

        const hissGain = ctx.createGain();
        hissGain.gain.value = 0;

        src.connect(body); body.connect(bodyGain); bodyGain.connect(master);
        src2.connect(hiss); hiss.connect(hissLp); hissLp.connect(hissGain); hissGain.connect(master);

        // 两条源用不同的随机起点，叠起来不会出现同相位的"嗡嗡"
        src.start(0, Math.random() * (noiseBuf.duration - 0.4));
        src2.start(0, Math.random() * (noiseBuf.duration - 0.4));

        return { src, src2, body, hiss, hissLp, bodyGain, hissGain, lastFlap: 0, phase: Math.random() * Math.PI * 2 };
    }

    function destroyWindChain() {
        const chain = windChain;
        if (!chain) return;
        windChain = null;
        try {
            chain.bodyGain.gain.cancelScheduledValues(ctx.currentTime);
            chain.bodyGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
            chain.hissGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
            chain.src.stop(ctx.currentTime + 0.2);
            chain.src2.stop(ctx.currentTime + 0.2);
        } catch (e) {}
        setTimeout(() => {
            try {
                chain.src.disconnect(); chain.body.disconnect(); chain.bodyGain.disconnect();
                chain.src2.disconnect(); chain.hiss.disconnect(); chain.hissLp.disconnect(); chain.hissGain.disconnect();
            } catch (e) {}
        }, 320);
    }

    // ----------------------------------------------------------------
    // 对外接口
    // ----------------------------------------------------------------
    const ClothSFX = {
        /** 可选音色列表：{ id, name } */
        listPresets() {
            return Object.keys(PRESETS).map((id) => ({ id, name: PRESETS[id].name }));
        },

        get state() {
            return {
                enabled, preset: presetId, volume,
                gains: { ...gains },
                collisionSound, windSound,
                ready: !!ctx,
                calls: { ...calls }
            };
        },

        onStateChange(fn) {
            stateCb = fn;
        },

        /** 🔬 当前输出电平 RMS（0~1）。自动化验收用；正常运行时也可拿来做电平表 UI。 */
        meterRms() {
            return readRms();
        },

        /** 首次用户手势时调用，创建并解锁 AudioContext */
        unlock() {
            if (!enabled) return false;
            const c = ensureContext();
            if (!c) return false;
            if (c.state === "suspended") c.resume().catch(() => {});
            applyMasterLevel();
            notifyState();
            return true;
        },

        setEnabled(on) {
            enabled = !!on;
            if (enabled) {
                // 先解锁：用户点击开关本身就是手势
                ensureContext();
                if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
            } else {
                // 关闭时把所有持续声音一起收掉
                this.dragEnd();
                this.cutEnd();
                this.windStop();
            }
            applyMasterLevel();
            notifyState();
        },

        setVolume(v) {
            volume = Math.max(0, Math.min(1, Number(v) || 0));
            applyMasterLevel();
            notifyState();
        },

        setGain(kind, v) {
            if (!(kind in gains)) return;
            gains[kind] = Math.max(0, Number(v) || 0);
            notifyState();
        },

        /** 碰撞声开关（不影响总开关：总开关关掉时一律不出声） */
        setCollisionSound(on) {
            collisionSound = !!on;
            notifyState();
        },

        /** 风声开关 */
        setWindSound(on) {
            windSound = !!on;
            if (!windSound && windChain) destroyWindChain();   // 关掉的瞬间就静音
            notifyState();
        },

        setPreset(id) {
            if (!PRESETS[id]) return;
            presetId = id;
            // 正在响的链路要按新音色重建
            if (dragChain) { this.dragEnd(); }
            if (cutChain) { this.cutEnd(); }
            if (windChain) { destroyWindChain(); }   // 下一帧 windFlow 会用新音色重新建链
            notifyState();
        },

        /** 开始拉扯：建立持续摩擦链 */
        dragStart() {
            calls.dragStart++;
            if (!enabled || !ctx) return;
            if (dragChain) return;
            const p = preset();
            dragChain = buildDragChain();
            const t = ctx.currentTime;
            dragChain.gain.gain.setTargetAtTime(0.05 * p.gain * gains.drag, t, 0.08);
        },

        /** dragging 时按速度调制（speed 传 0~1；低于静音阈值时完全不发声） */
        dragMove(speed) {
            calls.dragMove++;
            if (!enabled || !dragChain || !ctx) return;
            const p = preset();
            const s = Math.max(0, Math.min(1, Number(speed) || 0));
            const t = ctx.currentTime;

            // ✋ 接近静止就别出声了。以前是 (0.05 + s*0.55)——手停住了还有一层
            // 恒定底噪"沙沙"，听感上像是布料自己在响。现在低于小门槛直接归零，
            // 过了门槛再按速度线性抬起来（起步柔和，不会"啪"一下窜满）。
            if (s <= DRAG_SILENT_BELOW) {
                dragChain.gain.gain.setTargetAtTime(0, t, FRICTION_FADE);
                return;
            }
            const active = (s - DRAG_SILENT_BELOW) / (1 - DRAG_SILENT_BELOW);   // 0~1
            const level = active * active * 0.62 * p.gain * gains.drag;
            dragChain.gain.gain.setTargetAtTime(level, t, FRICTION_FADE);

            // 频率：拉得快，摩擦声更尖锐（中心频率在 p.friction 上，不在预设根上）
            const f = p.friction.freq * (1.0 + active * 0.9);
            dragChain.bp.frequency.setTargetAtTime(f, t, 0.06);

            // 颗粒感：按预设密度和当前速度抖一些短爆点
            if (p.friction.grain > 0 && Math.random() < active * p.friction.grain) {
                if (t - dragChain.lastGrain > 0.03) {
                    dragChain.lastGrain = t;
                    spawnGrain(
                        { freq: p.friction.grainFreq },
                        { dur: 0.045, amp: 0.10 * p.gain * gains.drag, freq: p.friction.grainFreq + Math.random() * 600, q: 2.2 }
                    );
                }
            }
        },

        /** 松开拉扯：摩擦声收掉 + 一记布料回弹 */
        dragEnd() {
            calls.dragEnd++;
            if (!dragChain || !ctx) return;
            destroyChain(dragChain);
            dragChain = null;
        },

        /** 松开 / 甩开的"呼"一声 */
        release() {
            calls.release++;
            if (!enabled || !ctx || !master) return;
            const full = preset();
            const p = full.release;
            const pGain = full.gain;
            const t = ctx.currentTime;

            const src = ctx.createBufferSource();
            src.buffer = getNoiseBuffer();
            src.loop = true;

            const bp = ctx.createBiquadFilter();
            bp.type = "bandpass";
            bp.frequency.setValueAtTime(p.freq * 1.6, t);
            bp.frequency.exponentialRampToValueAtTime(Math.max(120, p.freq * p.sweep), t + p.dur);
            bp.Q.value = 1.2;

            const env = ctx.createGain();
            env.gain.setValueAtTime(0.0001, t);
            env.gain.exponentialRampToValueAtTime(0.22 * pGain * gains.drag, t + 0.03);
            env.gain.exponentialRampToValueAtTime(0.0001, t + p.dur);

            src.connect(bp); bp.connect(env); env.connect(master);
            src.start(t, Math.random() * (noiseBuf.duration - 0.4));
            src.stop(t + p.dur + 0.05);

            // 低频"闷响"：布料落下时的那一下
            if (p.thump > 0.02) {
                const osc = ctx.createOscillator();
                const env2 = ctx.createGain();
                osc.type = "sine";
                osc.frequency.setValueAtTime(160, t + 0.02);
                osc.frequency.exponentialRampToValueAtTime(58, t + 0.20);
                env2.gain.setValueAtTime(0.0001, t + 0.02);
                env2.gain.exponentialRampToValueAtTime(p.thump * 0.5 * pGain * gains.drag, t + 0.05);
                env2.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
                osc.connect(env2); env2.connect(master);
                osc.start(t + 0.02); osc.stop(t + 0.26);
            }
        },

        /** 开始割布：持续高频链 + 规律颗粒 */
        cutStart() {
            calls.cutStart++;
            if (!enabled || !ctx) return;
            if (cutChain) return;
            const p = preset();
            cutChain = buildCutChain();
            const t = ctx.currentTime;
            cutChain.gain.gain.setTargetAtTime(0.10 * p.gain * gains.cut, t, 0.05);

            // 规律颗粒（割刀的"沙沙"）
            const tick = () => {
                if (!cutChain || !ctx) return;
                const rate = preset().cut.grainRate;
                spawnGrain(
                    { freq: preset().cut.freq },
                    {
                        dur: 0.035,
                        amp: 0.16 * preset().cut.grain * gains.cut,
                        freq: preset().cut.freq * (0.8 + Math.random() * 0.6),
                        q: 3.0
                    }
                );
                cutChain.grainTimer = setTimeout(tick, (1000 / rate) * (0.8 + Math.random() * 0.6));
            };
            cutChain.grainTimer = setTimeout(tick, 1000 / p.cut.grainRate);
        },

        cutMove() {
            calls.cutMove++;
            // 割布链本身是持续的，这里只做轻微的音量起伏，表示刀在走
            if (!enabled || !cutChain || !ctx) return;
            const t = ctx.currentTime;
            const p = preset();
            cutChain.gain.gain.setTargetAtTime(
                (0.08 + Math.random() * 0.06) * p.gain * gains.cut,
                t,
                0.04
            );
        },

        cutEnd() {
            calls.cutEnd++;
            if (!cutChain || !ctx) return;
            if (cutChain.grainTimer) clearTimeout(cutChain.grainTimer);
            destroyChain(cutChain);
            cutChain = null;
        },

        /** 撕扯：一串随机颗粒，强度 0~1 */
        tearBurst(strength) {
            calls.tearBurst++;
            if (!enabled || !ctx || !master) return;
            const full = preset();
            const p = full.tear;
            const pGain = full.gain;
            const s = Math.max(0.15, Math.min(1, Number(strength) || 0.5));
            const t0 = ctx.currentTime;
            const count = Math.max(2, Math.round(6 * s));

            for (let i = 0; i < count; i++) {
                const at = t0 + Math.random() * p.dur;
                const jitter = 1 + (Math.random() * 2 - 1) * p.jitter;
                spawnGrain(
                    { freq: p.freq },
                    {
                        at,
                        dur: 0.03 + Math.random() * 0.05,
                        amp: (0.10 + 0.20 * Math.random()) * s * pGain * gains.tear,
                        freq: p.freq * jitter,
                        q: 1.4 + Math.random() * 1.6
                    }
                );
            }
        },

        /** 割布"一刀"的单发（触屏 / 点击式切割用） */
        cutBurst() {
            calls.cutBurst++;
            if (!enabled || !ctx || !master) return;
            const full = preset();
            const p = full.cut;
            const t0 = ctx.currentTime;
            spawnGrain(
                { freq: p.freq },
                { at: t0, dur: 0.10, amp: 0.28 * full.gain * gains.cut, freq: p.freq, q: p.q }
            );
        },

        /**
         * 布料碰撞：自己撞自己（自碰撞推开时）或落到地面时的一记"噗"。
         * 由 release 的落点频率下沉 + thump 组成，厚重料子更闷、薄纱更脆。
         * strength 0~1（0 = 轻碰，1 = 重重拍上去）。
         */
        collisionBurst(strength) {
            calls.collisionBurst++;
            if (!collisionSound || !enabled || !ctx || !master) return;
            const full = preset();
            const spec = deriveSpecs(full).collision;
            const pGain = full.gain;
            const s = Math.max(0, Math.min(1, Number(strength) || 0.5));
            if (s <= 0.001) return;                       // 轻到听不见就不发声音，避免白烧 CPU
            const t = ctx.currentTime;

            // 低频闷响：布拍在地上 / 两层布叠在一起被顶开的"噗"
            const osc = ctx.createOscillator();
            const env = ctx.createGain();
            osc.type = "triangle";
            const f0 = spec.freq * (1.0 + s * 0.35);        // 撞得越重，起音越高（更有"拍"感）
            osc.frequency.setValueAtTime(f0, t);
            osc.frequency.exponentialRampToValueAtTime(Math.max(45, f0 * 0.45), t + spec.dur);
            env.gain.setValueAtTime(0.0001, t);
            env.gain.exponentialRampToValueAtTime(Math.max(0.0002, spec.thump * (0.25 + s * 0.65) * pGain * gains.collision), t + 0.012);
            env.gain.exponentialRampToValueAtTime(0.0001, t + spec.dur);
            osc.connect(env); env.connect(master);
            osc.start(t); osc.stop(t + spec.dur + 0.03);
            osc.onended = () => { try { osc.disconnect(); env.disconnect(); } catch (e) {} };

            // 一记短促的"纤维摩擦"颗粒，让重碰听起来有织物质感而不是纯低音鼓
            if (spec.crack > 0.05 && s > 0.35) {
                spawnGrain(
                    { freq: Math.max(400, spec.freq * 3.2) },
                    { at: t, dur: 0.05, amp: 0.10 * s * pGain * gains.collision, q: 1.8 }
                );
            }
        },

        /**
         * 风吹布料：**每帧**调用，用一块布当前的抖动状态来调制一条持续的风声链。
         * 参数全部由物理求解器实测，不是按风力线性放大：
         *   motion   自由点平均速率（格/秒）—— 决定"响不响、多响"
         *   tension  结构弹簧的平均正向拉伸率 —— 决定音色：绷紧则变细变亮
         *   gust     0~1，大幅摆动的程度 —— 混进多重的拍打声
         * 布料静止（motion 低于 WIND_SILENT_BELOW）时增益直接归零，不留底噪。
         */
        windFlow(motion, tension, gust) {
            calls.windFlow++;
            if (!windSound || !enabled || !ctx || !master) {
                // 关掉开关的瞬间要把正在响的链收掉，否则会一直"呼"下去
                if (windChain) destroyWindChain();
                return;
            }
            const m = Math.max(0, Number(motion) || 0);
            const ten = Math.max(0, Math.min(0.5, Number(tension) || 0));   // 拉伸率，正常悬挂 0.03~0.05
            const g = Math.max(0, Math.min(1, Number(gust) || 0));
            const t = ctx.currentTime;

            // 布不动了：直接收声。这是要求⑤的关键 —— 不留任何底噪。
            if (m <= WIND_SILENT_BELOW) {
                if (windChain) {
                    windChain.bodyGain.gain.setTargetAtTime(0, t, WIND_FADE_TAIL);
                    windChain.hissGain.gain.setTargetAtTime(0, t, WIND_FADE_TAIL);
                    lastWindLevel = 0;
                }
                return;
            }

            if (!windChain) windChain = buildWindChain();
            const chain = windChain;
            const full = preset();
            const spec = deriveSpecs(full).wind;
            const pGain = full.gain * gains.wind;

            // 强度：把"格/秒"折算成 0~1。实测（风力滑块 0.1→2.0）：
            // 微风 0.62、中 1.34、较强 3.06、强 3.68、最大 8.78。
            // 用 0.42 次幂做感知压缩：14 倍的运动量折成 3 倍的响度，
            // 微风听得见、大风不至于炸，中间是连续的而不是跳档。
            const intensity = Math.min(1, m / WIND_FULL_MOTION);
            const driven = Math.pow(intensity, 0.42);
            lastWindLevel = driven;

            // 音色随绷紧度走：越绷越"细"（中心频率抬高、Q 变窄），
            // 松弛抖动时频率回落、Q 放平 —— 听感更柔和（要求②④）。
            const tight = Math.min(1, ten / WIND_FULL_TENSION);
            const bodyFreq = spec.freq * (0.85 + driven * 0.5) * (1 + tight * 0.55);
            chain.body.frequency.setTargetAtTime(bodyFreq, t, 0.09);
            chain.body.Q.setTargetAtTime(spec.q + tight * spec.tightness, t, 0.09);

            // 音量：低频层跟着强度，高频层主要跟着"细碎程度"（绷紧 + 快抖）
            // 0.030 是"最小可闻"到"满响"的跨度：实测风力拉满时 RMS 约 0.05，
            // 和碰撞声（0.09）比起来不抢戏，但明显能听见。
            const bodyLevel = driven * 0.050 * pGain;
            const hissLevel = driven * spec.hissGain * (0.28 + tight * 0.60) * pGain;
            chain.bodyGain.gain.setTargetAtTime(Math.min(0.12, bodyLevel), t, 0.07);
            chain.hissGain.gain.setTargetAtTime(Math.min(0.085, hissLevel), t, 0.07);
            // 高频层的截止跟着强度走：抖得越猛，越放出一点高频（但仍被 lowpass 压住）
            chain.hissLp.frequency.setTargetAtTime(
                Math.min(13000, spec.hiss * (2.2 + driven * 1.6)), t, 0.1
            );

            // 拍打声：只有大幅摆动才混进来，厚料子（flapGain 大）更明显。
            // 密度随强度上升，但有最小间隔，避免变成机枪。
            if (g > 0.18 && spec.flapGain > 0 && t - chain.lastFlap > 0.075) {
                const rate = g * g * (0.4 + spec.grainRate * 3.5);
                if (Math.random() < rate * 0.5) {
                    chain.lastFlap = t;
                    spawnGrain(
                        { freq: spec.flapFreq },
                        {
                            dur: 0.05 + g * 0.06,
                            amp: (0.03 + 0.09 * g) * spec.flapGain * pGain,
                            freq: spec.flapFreq * (0.85 + Math.random() * 0.4),
                            q: 1.3
                        }
                    );
                }
            }
        },

        /** 停止风声（松手 / 关风 / 重置时主动收掉，不等下一次调用来判断） */
        windStop() {
            if (windChain) destroyWindChain();
            lastWindLevel = 0;
        },

        /**
         * 泼水：布被从水里拎起来或甩进水里的"哗啦"一下。
         * 三层叠出来：宽带噪声的快速冲刷（起音极陡、尾巴很短）+
         * 一串频率下滑的水珠"嘀嗒" + 一记很低的闷响（水团落下的重量感）。
         * strength 0~1。带冷却：一次泼水只响一记，不会变成持续的雨声。
         */
        splash(strength) {
            calls.splash++;
            if (!enabled || !ctx || !master) return;
            const s = Math.max(0, Math.min(1, Number(strength) || 0.5));
            if (s <= 0.001) return;
            const t = ctx.currentTime;
            if (t < splashCooldownUntil) return;
            splashCooldownUntil = t + 0.22 + Math.random() * 0.18;

            const full = preset();
            const pGain = full.gain;
            const spec = deriveSpecs(full).splash;

            // ① 主体：宽带噪声被"泼"出来。起音 8ms 到顶，然后 0.22~0.4 秒收干
            const dur = 0.26 + s * 0.22;
            const src = ctx.createBufferSource();
            src.buffer = getNoiseBuffer();
            src.loop = true;
            const bp = ctx.createBiquadFilter();
            bp.type = "bandpass";
            bp.frequency.setValueAtTime(spec.freq * (1.5 + s * 0.6), t);
            bp.frequency.exponentialRampToValueAtTime(Math.max(300, spec.freq * 0.55), t + dur);
            bp.Q.value = 0.7;
            const env = ctx.createGain();
            env.gain.setValueAtTime(0.0001, t);
            env.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.16 * (0.4 + s) * pGain * gains.wind), t + 0.008);
            env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            src.connect(bp); bp.connect(env); env.connect(master);
            src.start(t, Math.random() * (noiseBuf.duration - 0.8));
            src.stop(t + dur + 0.02);

            // ② 水珠：一串又短又脆的下滑颗粒，数量和强度都随力度走
            const drops = Math.max(3, Math.round(3 + s * 7));
            for (let i = 0; i < drops; i++) {
                const at = t + Math.random() * dur * 0.8;
                const f = (900 + Math.random() * 2200) * (1 + s * 0.5);
                spawnGrain(
                    { freq: f },
                    { at, dur: 0.03 + Math.random() * 0.05, amp: (0.05 + 0.08 * Math.random()) * pGain * gains.wind, freq: f, q: 3.5, glide: 0.55 }
                );
            }

            // ③ 低频重量感：水团落下的一记闷响
            const osc = ctx.createOscillator();
            const lenv = ctx.createGain();
            osc.type = "sine";
            const f0 = spec.thump * (1 + s * 0.4);
            osc.frequency.setValueAtTime(f0, t);
            osc.frequency.exponentialRampToValueAtTime(Math.max(60, f0 * 0.5), t + 0.18);
            lenv.gain.setValueAtTime(0.0001, t);
            lenv.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.075 * (0.4 + s) * pGain * gains.wind), t + 0.015);
            lenv.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
            osc.connect(lenv); lenv.connect(master);
            osc.start(t); osc.stop(t + 0.24);

            src.onended = () => {
                try { src.disconnect(); bp.disconnect(); env.disconnect(); osc.disconnect(); lenv.disconnect(); } catch (e) {}
            };
        }
    };

    // 页面切走时把持续声全部收掉，避免后台一直响
    if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", () => {
            if (document.hidden) {
                ClothSFX.dragEnd();
                ClothSFX.cutEnd();
            }
        });
    }

    global.ClothSFX = ClothSFX;
})(window);
