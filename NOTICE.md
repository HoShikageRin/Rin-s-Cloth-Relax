# 开源项目与字体致谢 · Third-party notices

感谢以下项目和字体作者。本站原创代码和文档仅供个人非商业学习，禁止再分发或公开托管，详见 [项目许可](./LICENSE)。第三方组件按各自的许可使用；这些许可不适用于本站原创代码。

The [project license](./LICENSE) limits original code and documentation to personal, non-commercial study and prohibits redistribution and public hosting. Third-party components retain their own licenses. Their terms do not extend to this project's original code.

## Three.js

- 用途 / Use: WebGPU 渲染、材质和模型加载 / Rendering, materials and model loading.
- [Upstream](https://github.com/mrdoob/three.js) · [MIT license and copyright notice](./vendor/three/LICENSE)
- 本地目录 / Bundled directory: `vendor/three/`

## Cannon.js 0.6.2

- Copyright (c) 2015 cannon.js Authors
- 用途 / Use: 选择 Cannon.js 时，由 `GSSolver` 求解布料约束。 / Solves cloth constraints when Cannon.js is selected.
- [Upstream](https://github.com/schteppe/cannon.js) · [MIT license and copyright notice](./js/vendor/cannon-LICENSE.txt) · [Bundled library](./js/vendor/cannon-0.6.2.min.js)
- [布料适配代码 / Cloth adapter](./js/cannon-cloth.js) 是本站原创代码，适用[项目许可](./LICENSE)。The adapter is project code, not part of the MIT-licensed distribution.

## Poly2Tri.js 1.5.0

- Copyright (c) 2009-2014, Poly2Tri Contributors
- 用途 / Use: 对刀割和撕裂边缘的局部轮廓做三角剖分，不参与物理求解。 / Triangulates visual cut and tear contours, not physics constraints.
- [Upstream](https://github.com/r3mi/poly2tri.js) · [BSD-3-Clause](./js/vendor/poly2tri-LICENSE.txt) · [Bundled library](./js/vendor/poly2tri-1.5.0.min.js)

## WebAssembly / AssemblyScript

- 用途 / Use: WebAssembly 在浏览器中运行布料约束内核。模块由 [AssemblyScript 0.28.21](https://github.com/AssemblyScript/assemblyscript/tree/v0.28.21) 编译，使用其最小运行时（`stub`）。 / WebAssembly runs the cloth constraint kernels in the browser. The module is built with AssemblyScript 0.28.21 and its minimal `stub` runtime.
- [WebAssembly](https://webassembly.org/) · [AssemblyScript Apache-2.0 license](./js/wasm/AssemblyScript-LICENSE.txt)
- [原创内核源码 / Project kernel source](./js/wasm/cloth-solver.ts) · [构建说明 / Build notes](./js/wasm/README.md)

## Font Awesome Free 6.4.0

- 用途 / Use: 界面图标，样式表通过 CDN 加载。 / Interface icons, with the stylesheet loaded from a CDN.
- [Fonticons, Inc. · License terms](https://fontawesome.com/license/free): icons — CC BY 4.0; fonts — SIL OFL 1.1; code — MIT.

## 包图小白体 · BaoTuXiaoBaiTi

- 作者 / Author: 字体视界 / 包图网
- 字体文件 / Font: `BaoTuXiaoBaiTi-2.subset.woff2`
- 原作者标注为公益免费商用字体，具体使用和分发条件以权利人的授权为准。 / Listed as free for commercial use. The rights holder's terms govern use and redistribution.

## 极影毁片和圆 · JiYingHuiPianHeYuan

- 作者 / Author: 九阳飞羽 · [ZeoSeven Fonts](https://fonts.zeoseven.com/items/190/)
- 字体文件 / Font: `jyhphy-2.woff2`
- [SIL Open Font License 1.1](https://openfontlicense.org/open-font-license-official-text/)
