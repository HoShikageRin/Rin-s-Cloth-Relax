<div align="center">
  <a href="./readme.md">简体中文</a> | <b>English</b>
</div>

# HoshikageRin's Cloth Relax

✨ Turn an image into interactive cloth with Three.js WebGPU. Choose Cannon.js, the built-in XPBD solver (default), or the built-in PBD solver.

All calculations are done locally in the browser, images are not uploaded to any server.

~~This website is actually just made for fun, haha~~ =w=


✅ Features

- Drag, tear, cut, and pin constraints (red lines)
- A large variety of cloth material presets: silk, chiffon, denim, tie-dye, batik, holographic, etc.
- Supports normal maps and procedural textures
- Cute decorative pendants (all pendant models are originally created by me Ow<✨), supports importing custom GLB models
- Wind, gravity, self-collision, water drop effects
- Great for relaxation

🎀 About Custom Decorations

Make sure the front faces up (front is on the Z-axis). Also, the maximum width of the object must not exceed 0.12m to avoid collision anomalies.
As shown in the image:
![alt text](./3dsample.png)

Export settings are as follows:

1 ![alt text](./3d_output1.png)
2 ![alt text](./3d_output2.png)
3 ![alt text](./3d_output3.png)

💡 Chrome / Edge recommended; higher mesh resolution increases performance overhead.

## Comparing solvers

Select a fabric preset, then switch solvers under **Physics & Wind → Basic Physics → Physics solver**. All three use the same 65 presets. Switching preserves the cloth, pins and cuts, but drape and rebound can vary. The Cannon.js adapter limits sudden corrections during extreme pulls to reduce sudden launches on release.

XPBD and PBD use WebAssembly for cloth constraints by default. Use **Basic Operations → WebAssembly Physics Acceleration** to switch back to JavaScript at any time. The page also falls back automatically if the module cannot load. Cannon.js is unaffected.

## Files

- [Shared simulation and built-in solvers](./js/physics-lowspec.js): gravity, wind, collision handling, XPBD and PBD.
- [Cannon.js adapter](./js/cannon-cloth.js): translates cloth constraints for the [bundled Cannon.js 0.6.2 library](./js/vendor/cannon-0.6.2.min.js).
- [Fabric presets](./js/fabric-presets.js) and [surface textures](./js/surface-relief.js): physics, materials and 25 procedural noise patterns.
- [Cut-edge triangulation](./js/cut-rim.js): uses [Poly2Tri.js 1.5.0](./js/vendor/poly2tri-1.5.0.min.js) to refine knife-cut and tear contours.

## License and credits

Original code and documentation are **source-available for personal, non-commercial study only**. You may inspect, run locally and modify them for that purpose. Commercial use, redistribution, public forks and public hosting are prohibited. See [LICENSE](./LICENSE).

Thanks to Three.js, Cannon.js, Poly2Tri.js, WebAssembly, AssemblyScript, Font Awesome, BaoTuXiaoBaiTi and JiYingHuiPianHeYuan. See [third-party notices](./NOTICE.md) for their separate licenses.
