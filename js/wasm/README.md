# 布料约束 WebAssembly 模块 / WebAssembly cloth constraints

本目录包含原创求解内核和供网页直接加载的编译结果。WebAssembly 只负责 XPBD / PBD 的约束求解和 XPBD 的弹簧阻尼。碰撞、拖拽、刀割和渲染仍由原有代码处理。浏览器无需安装编译器；模块无法加载时会继续使用 JavaScript。Cannon.js 不使用此模块。

This directory contains the project’s constraint kernels and the binary loaded by the browser. WebAssembly handles XPBD / PBD constraint passes and XPBD spring damping; the rest of the simulation stays on the existing path. Cannon.js is not affected.

从项目根目录重新编译 / Rebuild from the project root:

```sh
npx --yes --package assemblyscript@0.28.21 asc js/wasm/cloth-solver.ts --outFile js/wasm/cloth-solver.wasm --runtime stub --optimize --noAssert
```

通过 HTTP(S) 提供项目文件，确保同时部署 `js/wasm/cloth-solver.wasm`。 / Serve the project over HTTP(S) and deploy the `.wasm` file alongside the JavaScript.
