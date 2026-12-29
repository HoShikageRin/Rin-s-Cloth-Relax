# GitHub 更新描述（可直接复制）

> 说明：分三段——① 仓库右上角 About 一句话；② Release 正文（中文）；③ Release 正文（English）。按需取用。

---

## ① 仓库 About（一句话，填在 GitHub 仓库右上角的 Description 里）

```
把一张图片变成可以随手揉捏的布料 —— Three.js WebGPU 渲染，支持 Cannon.js、XPBD 和 PBD 的实时布料解压沙盒，全部运算在浏览器本地完成。
```

English:

```
Turn any image into a cloth you can grab, stretch and tear — a real-time cloth relaxation sandbox built on Three.js WebGPU with a choice of Cannon.js, XPBD or PBD. Everything runs locally in your browser.
```

---

## ② Release 正文（中文）

### 标题

```
v2.0 — WebGPU 重制版
```

### 正文

```markdown
这次不是小修小补，而是把整条渲染和解算的底子换掉了。

## ✨ 换了引擎
- 渲染后端从 WebGL 迁到 **three.js WebGPU**，材质改用新的节点材质体系，光影、反射、透明度的表现整体上一个台阶。
- 机器或浏览器不支持时可以在设置里**一键退回 WebGL2**，不会打不开。
- 可随时切换 **Cannon.js、自写 XPBD（默认）和自写 PBD**。共用 65 套预设，切换时保留固定点和剪切结果。
- Cannon.js 适配器限制过度拉扯时的回正距离和回弹速度，减少松手弹飞。感谢 Cannon.js 作者，库版本为 0.6.2，采用 MIT 许可。
- 自碰撞和休眠判定重做：布料不再自己穿进自己，静止后安静待着，不会周期性抽动。

## 🎨 材质
- 材质预设扩充到 **70 多套**：从平纹棉、真丝、雪纺、灯芯绒，到拉丝金属、镭射反光、扎染、蜡染、气泡膜。
- 新增**各向异性、虹彩、绒面**等参数，丝绸的顺向高光、涂层布的角度变色终于调得出来，每一项都配了中/英/日/韩说明。

## 🧵 物理预设
- 面料物理预设扩到 **65 套**，分「日常服装料 / 厚重工业料 / 特种料」三组。
- 修掉一个老问题：以前所有"硬挺面料"（帆布、皮革、金属丝网、纸、亚克力板……）实际手感全部塌成同一种硬纸板，刚度拉到满也没区别。现在它们各自有各自的脾气，橡胶像橡胶，纸像纸。

## 🔊 音效（全新）
- 拖拽摩擦、撕扯、刀割、泼水、碰撞、强风都有声音了。
- **9 种布料音色**（棉布、亚麻、丝绸、帆布、皮革、薄纱、纸、牛仔、金属涂层），音量可按项单独调。
- 碰撞和强风音效可以分别关掉。

## 🖱 交互
- 新增**悬浮工具条**：涂抹固定点和布料解算两个阶段各有自己的按钮（画笔 / 橡皮 / 笔刷大小 / 撤销 / 清空 / 四周全框 / 开始；暂停 / 抖一抖 / 复原 / 返回编辑）。涂抹或拖动时它会自动淡出，不挡手。
- 撕扯和刀割的边缘用 **Poly2Tri.js** 做局部三角剖分，撕口更细腻，不再是一刀切的锯齿。
- 泼水、动态模糊、厚度、描边、网格、阴影、三渲二等特效都可以单独开关并调强度。

## 🌏 多语言
- 界面支持**简体中文 / English / 日本語 / 한국어**。

## ⚠️ 注意
- 建议用 Chrome / Edge 打开；网格分辨率越高越吃性能，卡的话先降网格。
- 自定义挂件请用正面朝上（Z 轴正方向）的 GLB，最大宽度不超过 0.12m。
```

---

## ③ Release 正文（English）

```markdown
This one is not a patch — the whole rendering and solving foundation was replaced.

## ✨ New engine
- Rendering moved from WebGL to **three.js WebGPU**, with the new node-material system. Lighting, reflections and transparency all look noticeably better.
- A **one-click fallback to WebGL2** is available where WebGPU is unsupported.
- Switch between **Cannon.js, built-in XPBD (default) and built-in PBD**. All three share 65 presets and preserve pins and cuts.
- The Cannon.js adapter limits corrections and rebound under extreme stretch to reduce sudden launches. Thanks to the Cannon.js authors for the MIT-licensed library (0.6.2).
- Self-collision and sleeping were rebuilt — cloth no longer folds into itself and stays quiet once it settles.

## 🎨 Materials
- **70+ material presets**, from plain cotton, silk and chiffon to brushed metal, holographic film, tie-dye, wax print and bubble wrap.
- New **anisotropy, iridescence and sheen** controls with per-control tooltips in four languages.

## 🧵 Physics presets
- **65 fabric physics presets** grouped into everyday apparel, heavy/industrial, and specialty.
- Fixed an old bug where every "stiff" fabric (canvas, leather, wire mesh, paper, acrylic…) ended up feeling like the same piece of cardstock. Each one now has its own personality.

## 🔊 Sound (all new)
- Drag friction, tearing, cutting, water, collision and strong-wind sounds.
- **9 fabric timbres** (cotton, linen, silk, canvas, leather, tulle, paper, denim, metallic), each with its own volume.
- Collision and wind sound can be toggled separately.

## 🖱 Interaction
- **Floating toolbar** with stage-aware buttons for pin-painting and simulation. It fades out while you paint or drag.
- **Poly2Tri.js**-based local triangulation makes tear and cut edges finer.
- Water splash, motion blur, thickness, outline, wireframe, shadows and toon shading all switchable and adjustable.

## 🌏 Localization
- **Simplified Chinese / English / 日本語 / 한국어**.
```
