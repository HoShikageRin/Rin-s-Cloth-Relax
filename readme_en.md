<div align="center">
  <a href="./readme.md">简体中文</a> | <b>English</b>
</div>

# HoshikageRin's Cloth Relax

✨ A physics sandbox featuring cloth simulation using the XPBD algorithm ~~(Verlet + particles)~~ (rewritten on 11/26/12), implemented using three.js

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

📌 For personal learning and entertainment use only.

## License
This project is **source-available, NON-COMMERCIAL ONLY**.
You are allowed to view, run, modify and fork for personal learning.
Commercial use, monetization, selling or integration into commercial products is prohibited.
See [LICENSE](./LICENSE) for details.
> Note: Third-party dependencies (three.js, fonts) retain their original licenses independently.