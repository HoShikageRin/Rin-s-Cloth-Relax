<div align="center">
  <b>简体中文</b> | <a href="./readme_en.md">English</a>
</div>

# 星糖凛布料解压站

✨ 用 Three.js WebGPU 把图片变成可以拖拽、揉捏和撕扯的布料。支持 Cannon.js、自写 XPBD（默认）和自写 PBD。

所有运算在浏览器本地完成，图片不上传服务器。

~~这网站其实是我做着玩的 哈哈~~ =w=


✅ 功能

- 拖拽、撕扯、刀割、红线固定约束
- 大量布料材质预设：丝绸、雪纺、牛仔、扎染、蜡染、镭射等
- 支持法线贴图、程序化纹理
- 可爱装饰挂件，（挂件模型均为本人原创 Ow<✨）可导入自定义 GLB 模型
- 风力、重力、自碰撞、水珠特效
- 适合解压放松

🎀 关于自定义装饰

需确保正面朝向上（正面在Z轴上） 同时物体的最大宽度不得超过0.12m以免造成碰撞异常
具体如图所示
![alt text](./3dsample.png)

导出设置如下

1 ![alt text](./3d_output1.png)
2 ![alt text](./3d_output2.png)
3 ![alt text](./3d_output3.png)

💡 推荐 Chrome / Edge；网格分辨率越高，性能开销越大

## 对比三种求解器

先选一种物理预设，再到 **物理与风力 → 物理基础 → 物理求解器** 切换。三种求解器共用 65 套预设。切换时保留当前布料、固定点和剪切结果，垂坠和回弹表现会有差别。大幅拉扯时，Cannon.js 适配器会限制单次回正距离和回弹速度，减少松手时布料突然弹飞的情况。

XPBD 和 PBD 默认用 WebAssembly 计算布料约束。可以在 **基础操作 → WebAssembly 物理加速** 随时切回 JavaScript；如果浏览器无法加载模块，也会自动切回。这个开关不影响 Cannon.js。

## 主要文件

- [布料模拟与自写求解器](./js/physics-lowspec.js)：重力、风力、碰撞处理、XPBD 和 PBD。
- [Cannon.js 适配器](./js/cannon-cloth.js)：将布料约束交给[本地 Cannon.js 0.6.2](./js/vendor/cannon-0.6.2.min.js) 求解。
- [物理与材质预设](./js/fabric-presets.js)、[表面纹理](./js/surface-relief.js)：包括 25 种程序化噪波。
- [切口三角剖分](./js/cut-rim.js)：用 [Poly2Tri.js 1.5.0](./js/vendor/poly2tri-1.5.0.min.js) 细化刀割和撕扯的边缘网格。

## 许可与致谢

本项目原创代码和文档**仅供个人非商业学习**。可为此目的查看、在本地运行和修改。禁止商用、再分发、公开发布副本或公开托管，详见[项目许可](./LICENSE)。

感谢 Three.js、Cannon.js、Poly2Tri.js、WebAssembly、AssemblyScript、Font Awesome、包图小白体和极影毁片和圆。各组件的授权独立于本项目，详见[第三方致谢与许可](./NOTICE.md)。
