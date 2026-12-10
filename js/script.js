// script.js
import * as THREE from 'three/webgpu';
import {
    Fn, uniform, attribute, texture, uv, vec2, vec3, vec4, float, int,
    mix, clamp, normalize, dot, pow, abs, max, min, length, fract, sin, cos,
    select, If, Loop, Break, bool, step, sqrt, cross, saturate, mat3, mat4,
    time, screenUV, frontFacing, normalView, normalWorld, positionViewDirection,
    positionWorld, positionLocal, normalLocal, cameraProjectionMatrix, modelViewMatrix,
    normalMap, positionGeometry, output, materialColor, materialOpacity, textureSize,
    smoothstep, oneMinus, tangentView, bitangentView, TBNViewMatrix, faceDirection,
    cameraViewMatrix, cameraProjectionMatrixInverse, positionView, positionPrevious,
    transformNormalToView, materialReference, varying
} from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
//  physics-lowspec.js?
import { ClothSolver, LOW_SPEC, SOLVER_PROFILES, SHAKE } from './physics-lowspec.js';

const selDecorColor = document.getElementById("selDecorColor");
const previewCanvas = document.getElementById("previewCanvas");
const canvasHost = document.querySelector(".canvasWrap");
const dropZone = document.getElementById("dropZone");
const ctx = previewCanvas.getContext("2d");

let CANVAS_W = 520;
let CANVAS_H = 520;

let loadedImage = null;
let imageTexture = null;
let imgAspect = 1;
let textureEnabled = true;
let lightEnabled = false;
let shadowEnabled = false;
let collisionEnabled = false;
let showGrid = false;

let outlineEnabled = false;
let outlineMesh = null;
let outlineMat = null;

let thicknessEnabled = false;
let thicknessMesh = null;
let thicknessMat = null;
let thicknessTexEnabled = false;

let flatShadingEnabled = false;
let clothOpacity = 1.0;
//  ? ?
// ~2 ?
// /?
const MAX_COLLISION_RADIUS_MUL = 1.4;
//  ~0.5?
//  gl_FrontFacing ??
//   0??
//    ""
//    ?.10~0.15 ?
let backShadeStrength = 0;
//  ""~1?DoubleSide ?
// ?
// ""?
let backHidePrint = 1.0;

let clothTransmission = 0.0;
let clothClearcoat = 0.0;
let clothIor = 1.5;
let clothThickness = 0.0;
let clothAttenuation = 0.0;
let clothAttenuationColor = "#ffffff";
let clothIridescence = 0.0;
let clothIridescenceIor = 1.3;
let clothSheen = 0.0;
let clothSheenColor = "#ffffff";
let clothSheenRoughness = 0.5;

//  WebGPU three r187 MeshPhysicalNodeMaterial ?
    //    ?  /  /  / ?
    //      iterations ?0     jelly 15 / metalsheet…clingfilm…rubber 12?
//    ??
//  ? ?
//    /""?
let clothAnisotropy = 0.0;
let clothAnisotropyRotation = 0.0;
let clothDispersion = 0.0;
let clothSpecularIntensity = 1.0;
let clothSpecularColor = "#ffffff";
let clothIridescenceThicknessMin = 100.0;
let clothIridescenceThicknessMax = 400.0;
let clothRetroreflectivity = 0.0;

let currentPbrType = "none";
let pbrTexSize = 20.0;
let pbrNormalScale = 1.0;
let pbrBaseNormalTexture = null;
let pbrNoiseNormalTexture = null;
let pbrAlphaTexture = null;
let pbrCustomNormalTexture = null;

let pbrNoiseEnabled = false;
let pbrNoiseStyle = "sand";
let pbrNoiseIntensity = 0.5;
let pbrNoiseSize = 4.0;

let activeShaderRef = null;
let bgEnvReflectEnabled = false;

let waterEnabled = false;
let clothWetness = 0.0;
let waterDropNormalTexture = null;
let dummyNormalTexture = null;
let evaporationSpeed = 0.002;
let shakeDryingFactor = 0.01;
let lastWetnessPercent = -1;
const waterRepeat = 10.0;
const waterMaxWetness = 0.05;
const shakeSpeedThreshold = 0.02;
const shakeSpeedRange = 0.03;

let waterDropSize = 1.0;
let waterDropDensity = 1.0;
let waterNormalIntensity = 1.0;
let waterTexRebuildTimer = null;

let blurEnabled = false;
let blurStrength = 0.4;
let blurNeedsReset = false;

let rtScene = null;
let rtVelocity = null;
let postScene = null;
let postCamera = null;
let postMat = null;

let velocityMesh = null;
let velocityScene = null;
let velocityMat = null;

let flipH = false;
let flipV = false;

// ===== ?====
let clothMoveEnabled = false;
let isMovingCloth = false;
let lastClothMovePoint = null; 
const clothMovePlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

// =================  =================
let prevRotX = 0;
let prevRotY = 0;
let prevRotZ = 0;

let pinStrokeList = [];
let currentPinStroke = [];
let currentPinStrokeWidth = 0.04;

// ============  ============
let plasticityEnabled = false;
let plasticityRate = 0.05;
let plasticityThreshold = 1.05;
let plasticityRecovery = 0;
let plasticityMax = 3.0;
let bendStiffness = 0.1;
let shearStiffness = 1.0;
let stiffX = 1.0;
let stiffY = 1.0;
let springDamping = 0.0;
let windSpatialFreq = 4.0;
let windZ = 0.0;
let gravityAngle = 0;
let groundCollisionEnabled = true;
let groundY = -1.5;
let groundFriction = 0.8;
let collisionFriction = 0.6;
let dragStrength = 0.4;
let dragResistance = 0.35;
let airDampingExp = 0.2;
let maxVelocity = 0.20;
let velocityRetention = 1.0;

let drawMode = "pinstroke";
let eraserMode = "whole";
let isDrawing = false;
let isErasing = false;
let isCutting = false;
//  
let lastKnifePoint = null;
//  ?
let lastCutStats = { broken: 0, faces: 0, bend: 0 };
let editMode = true;
let isSimulating = true;
//  ?
let hasGeneratedOnce = false;
let userTouchedMeshRes = false;   //  ?
let scene, camera, renderer;
let sceneHolder = null;   //  3D group
let clothMesh = null;
let cloth = null;
let ambientLight = null;
let dirLight = null;
let groundMesh = null;
let groundShadowMesh = null;
let backWallMesh = null;
let raycaster, mouse;

let currentClothColor = "#9BCDEC";
let currentBgImageUrl = null;

const BOUND_SCALE = 0.5;
let zoom = 1;
let camX = 0, camY = 0, camZ = 3;

let touchDistStart = 0;
let isCanvasTouch = false;
let draggedParticles = [];
let multiTouchMap = new Map();
let dragOrigin = new THREE.Vector3();

// ---- 拖拽死区（像素）----
// 按下之后必须真的挪动这么多像素，才算"开始拖布"。
// 为什么需要：拖拽点是「镜头射线和拖拽平面求交」算出来的，屏幕上 1~2 像素的抖动
// （鼠标手抖、触控板轻触、按住时系统补发的坐标微调）在几百像素大的布料上会被放大成
// 明显的世界位移；再乘 dragStrength 落到质点上，并且每帧都会写出速度
// （p.oldX = p.x - dx * 0.6）。于是「点一下、手根本没动」也会被拽下去一小段，
// 按住不放时事件越多拽得越狠 —— 这就是用户说的"单击莫名其妙往下拉"。
// 死区之内一律不动布；越过死区那一刻再把拖拽原点挪到当前指针，避免布瞬移一截。
const DRAG_DEAD_ZONE_PX = 5;
const DRAG_DEAD_ZONE_TOUCH_PX = 12;   // 手指定位本来就粗，死区给大一点
let dragDownClientX = 0, dragDownClientY = 0;
let dragHasMoved = false;
const dragResistanceSample = {};

// Track pointer speed in cloth-local units per second, independently of sound effects.
// This is a dissipative grab response: it never adds a reverse kick or extra energy.
function sampleDragResponse(sample, target, nowMs) {
    let speed = 0;
    sample.dt = 1 / 60;
    if (Number.isFinite(sample.time)) {
        const dt = Math.max(0.008, (nowMs - sample.time) / 1000);
        sample.dt = Math.min(0.12, dt);
        speed = Math.hypot(target.x - sample.x, target.y - sample.y, target.z - sample.z) / dt;
    }
    sample.x = target.x; sample.y = target.y; sample.z = target.z; sample.time = nowMs;
    return 1 / (1 + dragResistance * Math.min(speed, 12) / 1.5);
}

function moveDraggedParticle(p, targetX, targetY, targetZ, response, elapsed = 1 / 60) {
    const xpbdGrab = typeof toggleXPBDEl !== "undefined" && toggleXPBDEl && toggleXPBDEl.checked;
    const timeScale = xpbdGrab ? Math.max(0.25, Math.min(7.2, elapsed * 60)) : 1;
    const follow = xpbdGrab
        ? 1 - Math.pow(1 - Math.min(1, dragStrength * response), timeScale)
        : dragStrength * response;
    let dx = (targetX - p.x) * follow;
    let dy = (targetY - p.y) * follow;
    let dz = (targetZ - p.z) * follow;
    const moveLen = Math.hypot(dx, dy, dz);
    // Scale XPBD grab travel by elapsed time, so coalesced pointer events at
    // low FPS do not reduce how far the hand can move the cloth per second.
    const stepLimit = xpbdGrab
        ? Math.max(0.025, (cloth.baseRestLength || 0.03) * 1.2)
        : Math.max(0.01, (cloth.baseRestLength || 0.03) * 0.55);
    const maxStep = stepLimit * response * timeScale;
    if (moveLen > maxStep) {
        const ratio = maxStep / moveLen;
        dx *= ratio; dy *= ratio; dz *= ratio;
    }
    p.x += dx; p.y += dy; p.z += dz;
    // Reduce release momentum as well as the grab displacement on a fast pull.
    const momentum = 0.6 * response;
    p.oldX = p.x - dx * momentum;
    p.oldY = p.y - dy * momentum;
    p.oldZ = p.z - dz * momentum;
}

/** 记录按下时的屏幕坐标，并把「是否真的动过」清零。两次 drag 起步都要调。 */
function markDragStart(e) {
    const { x, y } = getPointerClient(e);
    dragDownClientX = x;
    dragDownClientY = y;
    dragHasMoved = false;
    dragResistanceSample.time = undefined;
}

/**
 * 越过死区的那一下：把拖拽原点挪到当前指针，让这一帧不产生位移。
 * 固定点拖拽：每个质点的 ox/oy/oz 是相对 dragOrigin 记的，原点挪了多少偏移就补多少，
 * 固定点原地不动，不会"跳到手指下面"。
 * 区域拖拽：抓到的质点按「现在所在的位置」重新记偏移，越过死区时布不瞬移。
 * 两种情况都会把摩擦声的参考点一起对齐，避免刚越过死区就响一声。
 */
function rebaseDragOrigin(newTarget) {
    if (!newTarget) return;
    if (draggingPins) {
        const ax = newTarget.x - dragOrigin.x;
        const ay = newTarget.y - dragOrigin.y;
        const az = newTarget.z - dragOrigin.z;
        for (const item of draggedParticles) {
            item.ox += ax; item.oy += ay; item.oz += az;
        }
    } else if (cloth && draggedParticles.length) {
        for (const item of draggedParticles) {
            const p = cloth.particles[item.index];
            if (!p) continue;
            item.ox = p.x - newTarget.x;
            item.oy = p.y - newTarget.y;
            item.oz = p.z - newTarget.z;
        }
    }
    dragOrigin.copy(newTarget);
    sampleDragResponse(dragResistanceSample, newTarget, performance.now());
    if (typeof dragSfxLastPos !== "undefined") {
        dragSfxLastPos.copy(newTarget);
        dragSfxLastAt = performance.now();
    }
}
// 拖拽盒：布料四周被钉住时，拖动点不允许离开"两两固定边之间"的区间。
// 真实布料被四周固定时，中间怎么拉都只在框内凹下去，不会整条布从边框外面
// 钻出去再把边扯成一根尖角（用户看到的就是"能拉这么长、像橡胶"）。
const dragBox = { has: false, minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0 };

function computeDragReach(centerIdx) {
    dragBox.has = false;
    dragBox.minX = -Infinity; dragBox.maxX = Infinity;
    dragBox.minY = -Infinity; dragBox.maxY = Infinity;
    dragBox.minZ = -Infinity; dragBox.maxZ = Infinity;
    if (!cloth || !cloth.particles || !cloth.particles.length) return;
    const p = cloth.particles[centerIdx];
    if (!p) return;
    const unit = cloth.baseRestLength > 0 ? cloth.baseRestLength : 0.03;

    // 同一网格行的左右两侧、同一网格列的上下两侧都有固定点时，
    // 才限制对应方向；单独固定顶边时仍允许左右拖动。
    // 深度方向保持自由，避免布料起伏被误当成前后固定边。
    let minX = -Infinity, maxX = Infinity, minY = -Infinity, maxY = Infinity;
    let hasLeft = false, hasRight = false, hasLower = false, hasUpper = false;
    for (let i = 0; i < cloth.particles.length; i++) {
        const q = cloth.particles[i];
        if (!q.pinned) continue;

        // 固定点只约束与它同一网格行/列的运动方向：
        // 顶边固定点虽然分布在抓取点左右两边，但它们不应该挡住布料横向移动。
        if (Math.abs(q.iy - p.iy) <= 1) {
            if (q.x > p.x + 1e-6) { hasRight = true; if (q.x < maxX) maxX = q.x; }
            if (q.x < p.x - 1e-6) { hasLeft = true; if (q.x > minX) minX = q.x; }
        }
        if (Math.abs(q.ix - p.ix) <= 1) {
            if (q.y > p.y + 1e-6) { hasUpper = true; if (q.y < maxY) maxY = q.y; }
            if (q.y < p.y - 1e-6) { hasLower = true; if (q.y > minY) minY = q.y; }
        }
    }
    const margin = unit;
    dragBox.minX = hasLeft && hasRight ? minX - margin : -Infinity;
    dragBox.maxX = hasLeft && hasRight ? maxX + margin : Infinity;
    dragBox.minY = hasLower && hasUpper ? minY - margin : -Infinity;
    dragBox.maxY = hasLower && hasUpper ? maxY + margin : Infinity;
    dragBox.minZ = -Infinity;
    dragBox.maxZ = Infinity;
    dragBox.has = hasLeft && hasRight || hasLower && hasUpper;
}

let dragDepthMode = "auto";
let isTearingFrame = false;

let tearCanvas = null;
let tearCtx = null;
let tearTexture = null;

let customDecorGLTFScene = null;

let debrisList = [];
const MAX_DEBRIS = 300;

// =================  =================
let decorPlacementList = [];
let decorations = [];
//  (?
//  x, y, z 
// Math.PI / 2  90?
const modelCorrections = {
    'sphere': { x: 0, y: 0, z: Math.PI },
    // x  -Math.PI / 2 (90)
    'star': { x: -Math.PI / 2, y: 0, z: Math.PI }, 
    'heart': { x: -Math.PI / 2, y: 0, z: Math.PI }, 
    'cloud': { x: -Math.PI / 2, y: 0, z: Math.PI },
    'bow': { x: -Math.PI / 2, y: 0, z: Math.PI },
    'flower': { x: -Math.PI / 2, y: 0, z: Math.PI }, 
    'paw': { x: -Math.PI / 2, y: 0, z: Math.PI }, 
    'drop': { x: -Math.PI / 2, y: 0, z: Math.PI },
    'moon': { x: -Math.PI / 2, y: 0, z: Math.PI },
    'crown': { x: -Math.PI / 2, y: 0, z: Math.PI },
    'button': { x: -Math.PI / 2, y: 0, z: Math.PI }
};

// =================  =================
const MODEL_DIR = './model/';

const customModelUrls = {
    'sphere': MODEL_DIR + '小蓝珠.glb',
    'star': MODEL_DIR + '星星.glb',
    'heart': MODEL_DIR + '爱心.glb',
    'cloud': MODEL_DIR + '云朵.glb',
    'bow': MODEL_DIR + '蝴蝶结.glb',
    'flower': MODEL_DIR + '雏菊.glb',
    'paw': MODEL_DIR + '猫爪.glb',
    'drop': MODEL_DIR + '水滴.glb',
    'moon': MODEL_DIR + '月亮.glb',
    'crown': MODEL_DIR + '皇冠.glb',
    'button': MODEL_DIR + '纽扣.glb'
};

const loadedModels = {};
let modelsLoadedCount = 0;
let modelsLoaded = false;
const gltfLoader = new GLTFLoader();

//  ?
for (const [type, url] of Object.entries(customModelUrls)) {
    gltfLoader.load(url, (gltf) => {
        const model = gltf.scene;
        // 
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        
        //  (baseSize = 0.06)
        const targetSize = 0.06 * 2.2; // 
        const maxDim = Math.max(size.x, size.y, size.z);
        const autoScale = targetSize / maxDim;
        
        model.scale.setScalar(autoScale);
        // 
        model.position.sub(center.multiplyScalar(autoScale));
        
        // /?
        model.userData.baseRadius = targetSize * 0.5;

        // ?
        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
            }
        });
        
        loadedModels[type] = model;
        modelsLoadedCount++;
        if (modelsLoadedCount === Object.keys(customModelUrls).length) {
            modelsLoaded = true;
            console.log("");
        }
    }, undefined, (err) => {
        console.error(`: ${url}`, err);
        modelsLoadedCount++; // ?
    });
}

let selectedDecorIndex = -1;
let draggingDecorIndex = -1;
const MAX_DECORATIONS = 200;
const decorColors = [
  "#FFD1DC", "#C6E2FF", "#FFF6CC", "#E2D5F8", "#D0F4DE", "#FFE0D0",
  "#F8C8DC", "#B9DDFF", "#E9E2F5", "#D9F5E9", "#FFEBD8", "#F2D7E7",
  "#FFE6F2", "#CCE7FF", "#FFF9CC", "#E8DEFF", "#D3F6E8", "#FFE8D6",
  "#F5D7E9", "#C8E8FF", "#F0E8FF", "#D7F4E2", "#FFE2CF", "#F7D8E2"
];


// --- ?--
function createSoftMaterial(colorHex, type = 'plush') {
    const baseColor = new THREE.Color(colorHex);
    
    // ?
    const map = null;
    const matProps = {
        color: baseColor,
        side: THREE.DoubleSide,
        transparent: false,
        opacity: 1.0,
        alphaTest: 0.5
    };

    //  matType  type
    if (type === 'jelly') {
        return new THREE.MeshPhysicalNodeMaterial({
            ...matProps,
            transparent: true,
            opacity: 0.8,             
            roughness: 0.1,            
            metalness: 0.0,
            clearcoat: 1.0,            
            clearcoatRoughness: 0.05,
            transmission: 0.0,         
            depthWrite: false,          
            depthTest: true,
            side: THREE.DoubleSide,    
            emissive: baseColor.clone().multiplyScalar(0.2)
        });
    } else if (type === 'metal') {
        return new THREE.MeshStandardNodeMaterial({
            color: baseColor,
            roughness: 0.25,
            metalness: 0.9,
            envMapIntensity: 1.2
        });
    } else if (type === 'holographic') {
        return new THREE.MeshStandardNodeMaterial({
            color: 0xffffff,
            roughness: 0.08,
            metalness: 0.75,
            emissive: baseColor,
            emissiveIntensity: 0.35
        });
    } else {
        // /
        return new THREE.MeshPhysicalNodeMaterial({
            color: baseColor,
            roughness: 0.82,
            metalness: 0.0,
            clearcoat: 0.08,
            clearcoatRoughness: 0.75,
            sheen: 0.25,
            sheenColor: baseColor.clone().lerp(new THREE.Color(0xffffff), 0.35)
        });
    }
}

// ========== Shape?========
function createRoundedStarShape(size, roundRadius = 0.18) {
    const shape = new THREE.Shape();
    const outerR = size;
    const innerR = size * 0.42;
    const points = [];
    const count = 5;
    for (let i = 0; i < count * 2; i++) {
        const angle = (i / (count * 2)) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 === 0 ? outerR : innerR;
        points.push(new THREE.Vector2(Math.cos(angle) * r, Math.sin(angle) * r));
    }
    // ?
    const curvePoints = [];
    for (let i = 0; i < points.length; i++) {
        const p0 = points[i];
        const p1 = points[(i + 1) % points.length];
        curvePoints.push(p0.clone().lerp(p1, roundRadius));
        curvePoints.push(p1.clone().lerp(p0, roundRadius));
    }
    shape.moveTo(curvePoints[0].x, curvePoints[0].y);
    for (let i = 1; i < curvePoints.length; i++) {
        shape.lineTo(curvePoints[i].x, curvePoints[i].y);
    }
    shape.closePath();
    return shape;
}

// ========== Shape==========
function createHeartShape(size) {
    const s = size;
    const shape = new THREE.Shape();
    shape.moveTo(0, s * 0.25);
    shape.bezierCurveTo(-s * 1.0, s * 1.1, -s * 1.2, -s * 0.3, 0, -s * 1.1);
    shape.bezierCurveTo(s * 1.2, -s * 0.3, s * 1.0, s * 1.1, 0, s * 0.25);
    shape.closePath();
    return shape;
}

// ========== Shape==========
function createDropShape(size) {
    const s = size;
    const shape = new THREE.Shape();
    shape.moveTo(0, s * 1.1);
    shape.bezierCurveTo(s * 0.7, s * 0.25, s * 0.7, -s * 0.7, 0, -s * 1.0);
    shape.bezierCurveTo(-s * 0.7, -s * 0.7, -s * 0.7, s * 0.25, 0, s * 1.1);
    shape.closePath();
    return shape;
}

// --- ?--
function create3DDecorMesh(type, colorHex, matType, scale = 1.0) {
    const baseSize = 0.06;
        if (type === 'custom_upload' && customDecorSelect && customDecorSelect.value) {
        type = customDecorSelect.value;
    }
    // ======= 1.  =======
    else if (type === 'cherry') {
        const mat = createSoftMaterial(colorHex, matType);
        const mesh = new THREE.Group();
        const stemMat = createSoftMaterial("#88D49E", matType);
        const c1 = new THREE.Mesh(new THREE.SphereGeometry(baseSize * 0.44, 16, 16), mat);
        c1.position.set(-baseSize * 0.42, -baseSize * 0.22, 0);
        const c2 = new THREE.Mesh(new THREE.SphereGeometry(baseSize * 0.44, 16, 16), mat);
        c2.position.set(baseSize * 0.42, -baseSize * 0.22, 0);
        const stemGeo = new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3([
                new THREE.Vector3(-baseSize * 0.32, baseSize * 0.05, 0),
                new THREE.Vector3(0, baseSize * 0.28, 0),
                new THREE.Vector3(baseSize * 0.32, baseSize * 0.05, 0)
            ]),
            12, baseSize * 0.045, 8, false
        );
        const stem = new THREE.Mesh(stemGeo, stemMat);
        stem.userData.isSpecial = true;
        mesh.add(c1, c2, stem);
        
        mesh.scale.setScalar(scale);
        // 2. ?
        // 2. ?
        // 2. UI ?
        mesh.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true; 
                child.receiveShadow = true;

                if (child.material) {
                    const processMaterial = (oldM) => {
                        // ?
                        const map = oldM.map || null;
                        const baseColor = colorHex ? new THREE.Color(colorHex) : (oldM.color || new THREE.Color(0xffffff));
                        
                        // ?
                        let matProps = {
                            color: map ? new THREE.Color(0xffffff) : baseColor, // ?
                            map: map,
                            side: THREE.DoubleSide,
                            transparent: oldM.transparent,
                            opacity: oldM.opacity,
                            alphaTest: 0.5
                        };

                        if (matType === 'jelly') {
                            // 
                            return new THREE.MeshPhysicalNodeMaterial({
                                ...matProps,
                                color: baseColor,
                                transmission: 0.0, 
                                roughness: 0.1,    
                                metalness: 0.0,
                                clearcoat: 1.0,    
                                clearcoatRoughness: 0.05,
                                transparent: true,
                                opacity: 0.65,     // ?                               depthWrite: false, // 
                                depthTest: true,   //  ?
                                side: THREE.DoubleSide
                            });
                        } else if (matType === 'metal') {
                            // 
                            return new THREE.MeshStandardNodeMaterial({
                                ...matProps,
                                roughness: 0.2,
                                metalness: 0.9,
                                envMapIntensity: 1.5
                            });
                        } else if (matType === 'holographic') {
                            // 
                            return new THREE.MeshPhysicalNodeMaterial({
                                ...matProps,
                                roughness: 0.1,
                                metalness: 0.5,
                                iridescence: 1.0, // ?
                                iridescenceIOR: 1.5
                            });
                        } else if (matType === 'plush') {
                            // 
                            return new THREE.MeshPhysicalNodeMaterial({
                                ...matProps,
                                roughness: 1.0,
                                metalness: 0.0,
                                sheen: 1.0, // ?
                                sheenRoughness: 0.5,
                                sheenColor: baseColor.clone().lerp(new THREE.Color(0xffffff), 0.5)
                            });
                        } else {
                            // plastic () 
                            return new THREE.MeshStandardNodeMaterial({
                                ...matProps,
                                roughness: 0.6,
                                metalness: 0.1
                            });
                        }
                    };

                    if (Array.isArray(child.material)) {
                        child.material = child.material.map(processMaterial);
                    } else {
                        child.material = processMaterial(child.material);
                    }
                }
            }
        });
        mesh.userData.radius = baseSize * scale;
        return mesh;
    }

    // ======= 2. GLB?======
    if (loadedModels[type]) {
        const wrapper = new THREE.Group();
        const mesh = loadedModels[type].clone();
        
        const rot = modelCorrections[type] || { x: -Math.PI / 2, y: 0, z: 0 };
        mesh.rotation.set(rot.x, rot.y, rot.z);
        
        // 2. UI ?
        mesh.traverse((child) => {
            if (child.isMesh && child.material) {
                const processMaterial = (oldM) => {
                    // ?
                    const map = oldM.map || null;
                    const baseColor = colorHex ? new THREE.Color(colorHex) : (oldM.color || new THREE.Color(0xffffff));
                    
                    let matProps = {
                        color: map ? new THREE.Color(0xffffff) : baseColor,
                        map: map,
                        side: THREE.DoubleSide, // 
                        transparent: oldM.transparent,
                        opacity: oldM.opacity,
                        alphaTest: 0.5 // 
                    };

                    // 
                        if (matType === 'jelly') {
                            // 
                            return new THREE.MeshPhysicalNodeMaterial({
                                ...matProps,
                                color: baseColor,
                                transmission: 0.0, 
                                roughness: 0.1,    
                                metalness: 0.0,
                                clearcoat: 1.0,    
                                clearcoatRoughness: 0.05,
                                transparent: true,
                                opacity: 0.65,     // ?                               depthWrite: false, // 
                                depthTest: true,   //  ?
                                side: THREE.DoubleSide
                            });
                        } else if (matType === 'metal') {
                        return new THREE.MeshStandardNodeMaterial({
                            ...matProps,
                            roughness: 0.2,
                            metalness: 0.9, // 
                            envMapIntensity: 1.5
                        });
                    } else if (matType === 'holographic') {
                        return new THREE.MeshPhysicalNodeMaterial({
                            ...matProps,
                            roughness: 0.1,
                            metalness: 0.5,
                            iridescence: 1.0, // ?
                            iridescenceIOR: 1.5
                        });
                    } else if (matType === 'plush') {
                        return new THREE.MeshPhysicalNodeMaterial({
                            ...matProps,
                            roughness: 1.0,
                            metalness: 0.0,
                            sheen: 1.0, // ?
                            sheenRoughness: 0.5,
                            sheenColor: baseColor.clone().lerp(new THREE.Color(0xffffff), 0.5)
                        });
                    } else {
                        // 
                        return new THREE.MeshStandardNodeMaterial({
                            ...matProps,
                            roughness: 0.6,
                            metalness: 0.1
                        });
                    }
                };

                if (Array.isArray(child.material)) {
                    child.material = child.material.map(processMaterial);
                } else {
                    child.material = processMaterial(child.material);
                }
            }
        });

        // ?
        mesh.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true; 
                child.receiveShadow = true;
            }
        });

        wrapper.add(mesh);
        wrapper.scale.multiplyScalar(scale);
        wrapper.userData.radius = (loadedModels[type].userData.baseRadius || baseSize) * scale;
        //  ?
        wrapper.renderOrder = 999; 
        mesh.traverse(child => {
            if (child.isMesh) child.renderOrder = 999;
        });

        return wrapper;
    }

    // ======= 3. ?======
    console.warn(`: ${type}`);
    const fallbackMat = createSoftMaterial(colorHex, 'plastic');
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(baseSize * 1.1, 32, 32), fallbackMat);
    mesh.scale.setScalar(scale);
    mesh.userData.radius = baseSize * scale;
    return mesh;
}



// ?
const physicsExtraDefaults = {
    dragResistance: 0.35,
    plasticity: false, plRate: 0.05, plThreshold: 1.05, plRecovery: 0, plMax: 3.0,
    bend: 0.10, shear: 1.0, stiffX: 1.0, stiffY: 1.0, springDamp: 0.0,
    windSpatial: 4.0, windZ: 0.0,
    // 重力：预设表里不写这一项时统一回落到 0.1。
    // 之前漏了它 —— 换预设时其它滑块都跟着动，唯独重力停在用户上次拖到的位置，
    // 看上去就像"滑块没跟着预设走"。
    gravity: 0.1,
    gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.8,
    collFric: 0.6, dragStr: 0.4, airExp: 0.2, maxVel: 0.20, velRet: 1.0,
    // ?= 
    //  shape applyPresetToSliders  undefined   NaN
    shape: 0
};

// ==============================================================
//  REST_POSE?
    // ?
// 
// ==============================================================
const REST_POSE = {
    flag:         { x: 0,  y: 0,  z: 0 },
    //  z  0 Z ? ?
    //     18… /  12… /  10… / ?10… 
    //    "x?
    //    ?
    vinyl_banner: { x: -6, y: 0, z: 0 },
    awning:       { x: -6, y: 0, z: 0 },
    burlap:       { x: -3, y: 0, z: 0 },
    straw_mat:    { x: 0,  y: 0, z: 0 },
    canvas:       { x: -3, y: 0, z: 0 },
    denim:        { x: -3, y: 0, z: 0 },
    tulle:        { x: -4, y: 0, z: 0 },
    organza:      { x: -3, y: 0, z: 0 },
    lace:         { x: -3, y: 0, z: 0 },
    chiffon:      { x: -3, y: 0, z: 0 },
    silk:         { x: -2, y: 0, z: 0 },
    satin:        { x: -2, y: 0, z: 0 },
    taffeta:      { x: -2, y: 0, z: 0 },
    velvet:       { x: 0,  y: 0, z: 0 }
};

const physicsPresets = {
    // ==========================================================
    //  v2?
    //    ?  /  /  / ?
    //    ?
    //
    //    
    //      meshRes    ?2     spidersilk 40 / silk…chiffon…lace 36 / tulle…gauze 34?
    //      iterations ?0     jelly 15 / metalsheet…clingfilm…rubber 12?
    //      hz         ?10    metalsheet…jelly 120?
    //    ?4…   ?9… ?5 ?.3~1.9… ?
    //
    //    
    //      stiffness ?.90    bend ?.70    shear ?.60
    //      mass      ?20     damping ?.22  maxVel ?.45
    // ==========================================================
    // ==========================================================
    // 
    // ==========================================================
    cotton: {
        // 
        stiffness: 0.55, maxStretch: 1.18, damping: 0.06, mass: 30, meshRes: 48, maxDrag: 0.6, iterations: 8, hz: 100,
        plasticity: false, plRate: 0.05, plThreshold: 1.06, plRecovery: 0.002, plMax: 1.4,
        bend: 0.3, shear: 1.05, stiffX: 1, stiffY: 1, springDamp: 0.025,
        windSpatial: 4.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.80,
        collFric: 0.6, dragStr: 0.4, airExp: 0.2, maxVel: 0.3, velRet: 1.0
    },
    washed_cotton: {
        // ?
        //  maxStretch 1.42?1.03?2.2 ?
        // ???
        stiffness: 0.48, maxStretch: 1.18, damping: 0.07, mass: 35, meshRes: 48, maxDrag: 0.75, iterations: 8, hz: 100,
        plasticity: true, plRate: 0.05, plThreshold: 1.06, plRecovery: 0.003, plMax: 1.45,
        bend: 0.26, shear: 1.05, stiffX: 1, stiffY: 1, springDamp: 0.025,
        windSpatial: 4.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.80,
        collFric: 0.62, dragStr: 0.46, airExp: 0.2, maxVel: 0.32, velRet: 1.0
    },
    linen: {
        // 
        stiffness: 0.72, maxStretch: 1.14, damping: 0.06, mass: 25, meshRes: 48, maxDrag: 0.5, iterations: 8, hz: 100,
        plasticity: true, plRate: 0.05, plThreshold: 1.04, plRecovery: 0.002, plMax: 1.8,
        bend: 0.38, shear: 1.25, stiffX: 1.3, stiffY: 1.05, springDamp: 0.03,
        windSpatial: 4.5, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.85,
        collFric: 0.68, dragStr: 0.38, airExp: 0.22, maxVel: 0.25, velRet: 1.0
    },
    wool: {
        // ?
        stiffness: 0.62, maxStretch: 1.16, damping: 0.085, mass: 55, meshRes: 52, maxDrag: 0.5, iterations: 8, hz: 100,
        plasticity: false, plRate: 0.05, plThreshold: 1.05, plRecovery: 0.002, plMax: 2,
        bend: 0.42, shear: 1.3, stiffX: 1.2, stiffY: 1.1, springDamp: 0.04,
        windSpatial: 4.5, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.85,
        collFric: 0.7, dragStr: 0.33, airExp: 0.26, maxVel: 0.28, velRet: 1.0
    },
    velvet: {
        // ?
        stiffness: 0.55, maxStretch: 1.18, damping: 0.09, mass: 60, meshRes: 52, maxDrag: 0.6, iterations: 8, hz: 100,
        plasticity: true, plRate: 0.07, plThreshold: 1.06, plRecovery: 0.001, plMax: 2.2,
        bend: 0.22, shear: 0.95, stiffX: 1.1, stiffY: 1, springDamp: 0.05,
        windSpatial: 4.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.82,
        collFric: 0.72, dragStr: 0.36, airExp: 0.24, maxVel: 0.26, velRet: 1.0
    },
    worsted_wool: {
        // ?
        stiffness: 0.82, maxStretch: 1.08, damping: 0.1, mass: 85, meshRes: 52, maxDrag: 0.3, iterations: 8, hz: 110,
        plasticity: false, plRate: 0.04, plThreshold: 1.03, plRecovery: 0.001, plMax: 1.6,
        bend: 0.58, shear: 1.55, stiffX: 1.35, stiffY: 1.2, springDamp: 0.06,
        windSpatial: 4.5, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.86,
        collFric: 0.7, dragStr: 0.28, airExp: 0.28, maxVel: 0.24, velRet: 1.0
    },
    tr_blend: {
        // TR ??
        stiffness: 0.6, maxStretch: 1.22, damping: 0.07, mass: 40, meshRes: 48, maxDrag: 0.5, iterations: 8, hz: 100,
        plasticity: false, plRate: 0.04, plThreshold: 1.08, plRecovery: 0.003, plMax: 1.8,
        bend: 0.3, shear: 1.15, stiffX: 1.1, stiffY: 1, springDamp: 0.03,
        windSpatial: 4.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.80,
        collFric: 0.62, dragStr: 0.4, airExp: 0.22, maxVel: 0.28, velRet: 1.0
    },
    polyester: {
        // ?
        stiffness: 0.68, maxStretch: 1.28, damping: 0.055, mass: 25, meshRes: 52, maxDrag: 0.5, iterations: 8, hz: 100,
        plasticity: false, plRate: 0.02, plThreshold: 1.1, plRecovery: 0.006, plMax: 1.5,
        bend: 0.32, shear: 1.3, stiffX: 1.2, stiffY: 1.15, springDamp: 0.03,
        windSpatial: 5.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.78,
        collFric: 0.55, dragStr: 0.36, airExp: 0.22, maxVel: 0.3, velRet: 1.0
    },
    nylon: {
        // 
        stiffness: 0.64, maxStretch: 1.34, damping: 0.045, mass: 15, meshRes: 52, maxDrag: 0.7, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.03, plThreshold: 1.12, plRecovery: 0.005, plMax: 1.6,
        bend: 0.2, shear: 1.05, stiffX: 1.1, stiffY: 1.05, springDamp: 0.02,
        windSpatial: 5.2, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.55,
        collFric: 0.28, dragStr: 0.44, airExp: 0.14, maxVel: 0.32, velRet: 1.0
    },
    terry: {
        // 
        stiffness: 0.6, maxStretch: 1.3, damping: 0.13, mass: 75, meshRes: 52, maxDrag: 0.6, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.05, plThreshold: 1.06, plRecovery: 0.002, plMax: 1.8,
        bend: 0.3, shear: 1.1, stiffX: 1.1, stiffY: 1.05, springDamp: 0.07,
        windSpatial: 4.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.92,
        collFric: 0.88, dragStr: 0.32, airExp: 0.28, maxVel: 0.24, velRet: 1.0
    },
    felt: {
        // 
        stiffness: 0.7, maxStretch: 1.12, damping: 0.16, mass: 60, meshRes: 48, maxDrag: 0.45, iterations: 9, hz: 100,
        plasticity: true, plRate: 0.06, plThreshold: 1.04, plRecovery: 0.002, plMax: 1.6,
        bend: 0.62, shear: 1.4, stiffX: 1.15, stiffY: 1.1, springDamp: 0.15,
        windSpatial: 4.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.90,
        collFric: 0.82, dragStr: 0.28, airExp: 0.3, maxVel: 0.22, velRet: 1.0
    },
    corduroy: {
        // ?
        stiffness: 0.56, maxStretch: 1.22, damping: 0.12, mass: 85, meshRes: 52, maxDrag: 0.45, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.04, plThreshold: 1.06, plRecovery: 0.002, plMax: 1.8,
        bend: 0.4, shear: 1.1, stiffX: 1.1, stiffY: 1.05, springDamp: 0.05,
        windSpatial: 4.2, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.88,
        collFric: 0.78, dragStr: 0.34, airExp: 0.26, maxVel: 0.24, velRet: 1.0
    },
    sherpa: {
        // 
        stiffness: 0.4, maxStretch: 1.38, damping: 0.17, mass: 70, meshRes: 52, maxDrag: 0.7, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.06, plThreshold: 1.05, plRecovery: 0.003, plMax: 2,
        bend: 0.2, shear: 0.9, stiffX: 1, stiffY: 1, springDamp: 0.07,
        windSpatial: 4.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.90,
        collFric: 0.86, dragStr: 0.4, airExp: 0.3, maxVel: 0.24, velRet: 1.0
    },
    chenille: {
        // 
        stiffness: 0.52, maxStretch: 1.16, damping: 0.185, mass: 120, meshRes: 52, maxDrag: 0.4, iterations: 9, hz: 110,
        plasticity: true, plRate: 0.03, plThreshold: 1.1, plRecovery: 0.001, plMax: 1.6,
        bend: 0.3, shear: 1.2, stiffX: 1.15, stiffY: 1.1, springDamp: 0.09,
        windSpatial: 4.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.92,
        collFric: 0.84, dragStr: 0.26, airExp: 0.32, maxVel: 0.2, velRet: 1.0
    },
    mohair: {
        // 
        stiffness: 0.5, maxStretch: 1.28, damping: 0.1, mass: 50, meshRes: 52, maxDrag: 0.55, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.05, plThreshold: 1.05, plRecovery: 0.002, plMax: 1.8,
        bend: 0.4, shear: 1.15, stiffX: 1.1, stiffY: 1.05, springDamp: 0.06,
        windSpatial: 4.4, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.86,
        collFric: 0.8, dragStr: 0.34, airExp: 0.24, maxVel: 0.26, velRet: 1.0
    },
    satin: {
        // 
        stiffness: 0.42, maxStretch: 1.38, damping: 0.05, mass: 45, meshRes: 52, maxDrag: 0.7, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.03, plThreshold: 1.1, plRecovery: 0.004, plMax: 1.7,
        bend: 0.07, shear: 0.75, stiffX: 1, stiffY: 1, springDamp: 0.02,
        windSpatial: 4.6, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.55,
        collFric: 0.38, dragStr: 0.46, airExp: 0.18, maxVel: 0.3, velRet: 1.0
    },
    taffeta: {
        // ""?
        stiffness: 0.86, maxStretch: 1.06, damping: 0.06, mass: 30, meshRes: 52, maxDrag: 0.4, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.03, plThreshold: 1.05, plRecovery: 0.002, plMax: 1.5,
        bend: 0.7, shear: 1.6, stiffX: 1.2, stiffY: 1.15, springDamp: 0.04,
        windSpatial: 4.8, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.80,
        collFric: 0.55, dragStr: 0.34, airExp: 0.22, maxVel: 0.26, velRet: 1.0
    },
    organza: {
        // ?
        stiffness: 0.76, maxStretch: 1.1, damping: 0.05, mass: 7, meshRes: 52, maxDrag: 0.6, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.02, plThreshold: 1.1, plRecovery: 0.006, plMax: 1.4,
        bend: 0.5, shear: 1.45, stiffX: 1.15, stiffY: 1, springDamp: 0.03,
        windSpatial: 5.2, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.55,
        collFric: 0.35, dragStr: 0.46, airExp: 0.14, maxVel: 0.32, velRet: 1.0
    },
    tulle: {
        // ?
        // ?0.32 / 1.7 ??
        stiffness: 0.55, maxStretch: 1.35, damping: 0.045, mass: 3.2, meshRes: 52, maxDrag: 1.0, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.01, plThreshold: 1.35, plRecovery: 0.015, plMax: 1.3,
        bend: 0.05, shear: 0.55, stiffX: 1, stiffY: 1, springDamp: 0.01,
        windSpatial: 6.2, windZ: 0.05, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.40,
        collFric: 0.3, dragStr: 0.55, airExp: 0.08, maxVel: 0.4, velRet: 1.0
    },
    lace: {
        // 
        stiffness: 0.3, maxStretch: 1.55, damping: 0.04, mass: 4.5, meshRes: 52, maxDrag: 0.9, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.02, plThreshold: 1.3, plRecovery: 0.01, plMax: 1.4,
        bend: 0.02, shear: 0.5, stiffX: 1, stiffY: 1, springDamp: 0.01,
        windSpatial: 5.8, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.45,
        collFric: 0.35, dragStr: 0.52, airExp: 0.1, maxVel: 0.36, velRet: 1.0
    },
    silk: {
        // 
        stiffness: 0.3, maxStretch: 1.5, damping: 0.03, mass: 8, meshRes: 52, maxDrag: 0.8, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.02, plThreshold: 1.15, plRecovery: 0.005, plMax: 1.5,
        bend: 0.05, shear: 0.6, stiffX: 1, stiffY: 1, springDamp: 0.01,
        windSpatial: 5.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.50,
        collFric: 0.4, dragStr: 0.5, airExp: 0.15, maxVel: 0.35, velRet: 1.0
    },
    chiffon: {
        // 
        stiffness: 0.24, maxStretch: 1.4, damping: 0.02, mass: 4, meshRes: 52, maxDrag: 1.0, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.01, plThreshold: 1.2, plRecovery: 0.01, plMax: 1.3,
        bend: 0.02, shear: 0.5, stiffX: 1, stiffY: 1, springDamp: 0.02,
        windSpatial: 6.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.40,
        collFric: 0.35, dragStr: 0.55, airExp: 0.1, maxVel: 0.4, velRet: 1.0
    },
    gauze: {
        // 
        stiffness: 0.36, maxStretch: 1.7, damping: 0.035, mass: 5, meshRes: 52, maxDrag: 1.1, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.02, plThreshold: 1.25, plRecovery: 0.008, plMax: 1.4,
        bend: 0.03, shear: 0.6, stiffX: 1, stiffY: 1, springDamp: 0.02,
        windSpatial: 6.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.50,
        collFric: 0.4, dragStr: 0.5, airExp: 0.1, maxVel: 0.36, velRet: 1.0
    },
    spidersilk: {
        // "?"?
        // ?0.22 / 2.3 
        stiffness: 0.36, maxStretch: 2.0, damping: 0.02, mass: 1.5, meshRes: 52, maxDrag: 2.6, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.01, plThreshold: 1.3, plRecovery: 0.01, plMax: 1.5,
        bend: 0, shear: 0.3, stiffX: 1, stiffY: 1, springDamp: 0.01,
        windSpatial: 7.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.30,
        collFric: 0.3, dragStr: 0.6, airExp: 0.05, maxVel: 0.45, velRet: 1.0
    },
    flag: {
        // ?
        stiffness: 0.34, maxStretch: 1.45, damping: 0.03, mass: 9, meshRes: 52, maxDrag: 0.9, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.02, plThreshold: 1.2, plRecovery: 0.006, plMax: 1.5,
        bend: 0.09, shear: 0.7, stiffX: 1, stiffY: 1, springDamp: 0.02,
        windSpatial: 5.6, windZ: 0.10, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.50,
        collFric: 0.35, dragStr: 0.5, airExp: 0.12, maxVel: 0.4, velRet: 1.0
    },
    spandex: {
        // 
        // ?0.32 / 2.55 
        stiffness: 0.6, maxStretch: 2.2, damping: 0.045, mass: 16, meshRes: 52, maxDrag: 1.8, iterations: 9, hz: 100,
        plasticity: false, plRate: 0, plThreshold: 2, plRecovery: 0.03, plMax: 1.2,
        bend: 0.06, shear: 0.45, stiffX: 1, stiffY: 1, springDamp: 0.08,
        windSpatial: 4.4, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.60,
        collFric: 0.4, dragStr: 0.5, airExp: 0.14, maxVel: 0.34, velRet: 1.0
    },
    sportmesh: {
        // ?
        stiffness: 0.48, maxStretch: 1.55, damping: 0.05, mass: 12, meshRes: 52, maxDrag: 0.8, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.02, plThreshold: 1.18, plRecovery: 0.01, plMax: 1.4,
        bend: 0.18, shear: 0.85, stiffX: 1, stiffY: 1, springDamp: 0.03,
        windSpatial: 5.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.70,
        collFric: 0.45, dragStr: 0.45, airExp: 0.16, maxVel: 0.34, velRet: 1.0
    },

    // ==========================================================
    //  /  / 
    // ==========================================================
    denim: {
        // 
        stiffness: 0.8, maxStretch: 1.1, damping: 0.125, mass: 75, meshRes: 52, maxDrag: 0.4, iterations: 9, hz: 110,
        plasticity: false, plRate: 0.03, plThreshold: 1.05, plRecovery: 0.002, plMax: 1.8,
        bend: 0.55, shear: 1.3, stiffX: 1.2, stiffY: 1.1, springDamp: 0.06,
        windSpatial: 4.5, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.90,
        collFric: 0.7, dragStr: 0.3, airExp: 0.28, maxVel: 0.25, velRet: 1.0
    },
    canvas: {
        // 
        stiffness: 0.75, maxStretch: 1.05, damping: 0.12, mass: 100, meshRes: 52, maxDrag: 0.3, iterations: 9, hz: 110,
        plasticity: false, plRate: 0.06, plThreshold: 1.03, plRecovery: 0.001, plMax: 2,
        bend: 0.7, shear: 1.4, stiffX: 1.3, stiffY: 1.3, springDamp: 0.08,
        windSpatial: 4.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.95,
        collFric: 0.72, dragStr: 0.28, airExp: 0.3, maxVel: 0.22, velRet: 1.0
    },
    vinyl_banner: {
        //  PVC ??
        stiffness: 0.72, maxStretch: 1.12, damping: 0.135, mass: 90, meshRes: 52, maxDrag: 0.35, iterations: 9, hz: 110,
        plasticity: true, plRate: 0.05, plThreshold: 1.08, plRecovery: 0.001, plMax: 2.2,
        bend: 0.55, shear: 1.35, stiffX: 1.25, stiffY: 1.2, springDamp: 0.08,
        windSpatial: 4.2, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.90,
        collFric: 0.72, dragStr: 0.3, airExp: 0.26, maxVel: 0.22, velRet: 1.0
    },
    awning: {
        // 
        stiffness: 0.74, maxStretch: 1.14, damping: 0.14, mass: 80, meshRes: 48, maxDrag: 0.3, iterations: 9, hz: 110,
        plasticity: false, plRate: 0.04, plThreshold: 1.05, plRecovery: 0.002, plMax: 1.8,
        bend: 0.5, shear: 1.3, stiffX: 1.2, stiffY: 1.15, springDamp: 0.09,
        windSpatial: 4.2, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.90,
        collFric: 0.75, dragStr: 0.28, airExp: 0.28, maxVel: 0.22, velRet: 1.0
    },
    burlap: {
        // "?
        stiffness: 0.82, maxStretch: 1.1, damping: 0.17, mass: 110, meshRes: 48, maxDrag: 0.3, iterations: 9, hz: 110,
        plasticity: true, plRate: 0.08, plThreshold: 1.06, plRecovery: 0.001, plMax: 2,
        bend: 0.6, shear: 1.5, stiffX: 1.2, stiffY: 1.15, springDamp: 0.12,
        windSpatial: 3.8, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.95,
        collFric: 0.9, dragStr: 0.25, airExp: 0.32, maxVel: 0.2, velRet: 1.0
    },
    straw_mat: {
        // 
        stiffness: 0.86, maxStretch: 1.03, damping: 0.11, mass: 65, meshRes: 44, maxDrag: 0.2, iterations: 9, hz: 110,
        plasticity: true, plRate: 0.03, plThreshold: 1.02, plRecovery: 0, plMax: 1.5,
        bend: 0.7, shear: 1.6, stiffX: 1.25, stiffY: 1.25, springDamp: 0.1,
        windSpatial: 4.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.90,
        collFric: 0.8, dragStr: 0.2, airExp: 0.3, maxVel: 0.2, velRet: 1.0
    },
    leather: {
        // 
        stiffness: 0.85, maxStretch: 1.15, damping: 0.155, mass: 90, meshRes: 52, maxDrag: 0.4, iterations: 9, hz: 110,
        plasticity: true, plRate: 0.05, plThreshold: 1.1, plRecovery: 0.001, plMax: 2.5,
        bend: 0.6, shear: 1.4, stiffX: 1.3, stiffY: 1.3, springDamp: 0.1,
        windSpatial: 4.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.90,
        collFric: 0.75, dragStr: 0.28, airExp: 0.3, maxVel: 0.25, velRet: 1.0
    },
    suede: {
        // 
        stiffness: 0.78, maxStretch: 1.12, damping: 0.19, mass: 100, meshRes: 52, maxDrag: 0.35, iterations: 9, hz: 110,
        plasticity: true, plRate: 0.06, plThreshold: 1.09, plRecovery: 0.001, plMax: 2.4,
        bend: 0.5, shear: 1.3, stiffX: 1.2, stiffY: 1.2, springDamp: 0.12,
        windSpatial: 4.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.93,
        collFric: 0.8, dragStr: 0.26, airExp: 0.32, maxVel: 0.22, velRet: 1.0
    },
    metal: {
        // ""
        stiffness: 0.9, maxStretch: 1.1, damping: 0.2, mass: 120, meshRes: 52, maxDrag: 0.2, iterations: 9, hz: 110,
        plasticity: true, plRate: 0.05, plThreshold: 1.1, plRecovery: 0.001, plMax: 1.5,
        bend: 0.65, shear: 1.6, stiffX: 1.2, stiffY: 1.2, springDamp: 0.15,
        windSpatial: 4.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.95,
        collFric: 0.8, dragStr: 0.25, airExp: 0.35, maxVel: 0.2, velRet: 1.0
    },
    metalsheet: {
        // 
        stiffness: 0.9, maxStretch: 1.04, damping: 0.22, mass: 120, meshRes: 40, maxDrag: 0.2, iterations: 9, hz: 110,
        plasticity: true, plRate: 0.03, plThreshold: 1.06, plRecovery: 0, plMax: 2.5,
        bend: 0.7, shear: 1.6, stiffX: 1.35, stiffY: 1.35, springDamp: 0.2,
        windSpatial: 4.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.95,
        collFric: 0.8, dragStr: 0.22, airExp: 0.35, maxVel: 0.18, velRet: 1.0
    },

    // ==========================================================
    //  /  / 
    // ==========================================================
    rubber: {
        // 
        // ?0.2 / 2.8 
        stiffness: 0.7, maxStretch: 2.1, damping: 0.08, mass: 60, meshRes: 48, maxDrag: 2.0, iterations: 9, hz: 110,
        plasticity: false, plRate: 0, plThreshold: 2, plRecovery: 0.05, plMax: 1.1,
        bend: 0.1, shear: 0.4, stiffX: 1, stiffY: 1, springDamp: 0.1,
        windSpatial: 3.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.80,
        collFric: 0.5, dragStr: 0.5, airExp: 0.15, maxVel: 0.4, velRet: 1.0
    },
    silicone: {
        // ?
        stiffness: 0.9, maxStretch: 1.1, damping: 0.18, mass: 110, meshRes: 52, maxDrag: 1.2, iterations: 9, hz: 110,
        plasticity: false, plRate: 0, plThreshold: 2, plRecovery: 0.04, plMax: 1.2,
        bend: 0.25, shear: 0.6, stiffX: 1, stiffY: 1, springDamp: 0.2,
        windSpatial: 3.5, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.80,
        collFric: 0.55, dragStr: 0.45, airExp: 0.25, maxVel: 0.22, velRet: 1.0
    },
    neoprene: {
        // 
        stiffness: 0.45, maxStretch: 1.8, damping: 0.12, mass: 70, meshRes: 48, maxDrag: 1.0, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.02, plThreshold: 1.5, plRecovery: 0.02, plMax: 1.5,
        bend: 0.5, shear: 0.8, stiffX: 1, stiffY: 1, springDamp: 0.15,
        windSpatial: 3.5, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.80,
        collFric: 0.6, dragStr: 0.45, airExp: 0.22, maxVel: 0.28, velRet: 1.0
    },
    jelly: {
        // ?? duang duang ?
        // ?0.15 / 2.5 
        stiffness: 0.42, maxStretch: 1.75, damping: 0.09, mass: 100, meshRes: 48, maxDrag: 2.5, iterations: 9, hz: 110,
        plasticity: false, plRate: 0, plThreshold: 2, plRecovery: 0.05, plMax: 1.1,
        bend: 0.05, shear: 0.3, stiffX: 1, stiffY: 1, springDamp: 0.15,
        windSpatial: 3.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.50,
        collFric: 0.45, dragStr: 0.55, airExp: 0.1, maxVel: 0.35, velRet: 1.0
    },
    foam: {
        // EVA ?
        stiffness: 0.88, maxStretch: 1.04, damping: 0.09, mass: 10, meshRes: 48, maxDrag: 0.5, iterations: 9, hz: 100,
        plasticity: true, plRate: 0.16, plThreshold: 1.02, plRecovery: 0.002, plMax: 2,
        bend: 0.7, shear: 1.6, stiffX: 1.1, stiffY: 1.1, springDamp: 0.14,
        windSpatial: 4.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.70,
        collFric: 0.6, dragStr: 0.35, airExp: 0.18, maxVel: 0.24, velRet: 1.0
    },
    paper: {
        // 
        stiffness: 0.7, maxStretch: 1.03, damping: 0.11, mass: 6, meshRes: 40, maxDrag: 0.2, iterations: 6, hz: 80,
        plasticity: true, plRate: 0.25, plThreshold: 1.01, plRecovery: 0, plMax: 2,
        bend: 0.7, shear: 1.6, stiffX: 1.3, stiffY: 1, springDamp: 0.1,
        windSpatial: 5.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.70,
        collFric: 0.5, dragStr: 0.3, airExp: 0.15, maxVel: 0.25, velRet: 1.0
    },
    plastic: {
        // ?
        // ?0.4 / 1.6 
        stiffness: 0.68, maxStretch: 1.25, damping: 0.06, mass: 8, meshRes: 52, maxDrag: 1.2, iterations: 9, hz: 100,
        plasticity: true, plRate: 0.12, plThreshold: 1.1, plRecovery: 0.001, plMax: 2.5,
        bend: 0.22, shear: 0.5, stiffX: 1, stiffY: 1, springDamp: 0.04,
        windSpatial: 5.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.60,
        collFric: 0.4, dragStr: 0.5, airExp: 0.12, maxVel: 0.35, velRet: 1.0
    },
    bubble_wrap: {
        // ?
        stiffness: 0.52, maxStretch: 1.28, damping: 0.09, mass: 7, meshRes: 52, maxDrag: 0.8, iterations: 9, hz: 100,
        plasticity: true, plRate: 0.2, plThreshold: 1.04, plRecovery: 0, plMax: 2.5,
        bend: 0.3, shear: 1.1, stiffX: 1, stiffY: 1, springDamp: 0.03,
        windSpatial: 5.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.60,
        collFric: 0.45, dragStr: 0.4, airExp: 0.12, maxVel: 0.3, velRet: 1.0
    },
    clingfilm: {
        // ?
        stiffness: 0.62, maxStretch: 2.1, damping: 0.045, mass: 4, meshRes: 52, maxDrag: 1.8, iterations: 9, hz: 110,
        plasticity: false, plRate: 0.03, plThreshold: 1.8, plRecovery: 0.005, plMax: 2,
        bend: 0.1, shear: 0.5, stiffX: 1, stiffY: 1, springDamp: 0.03,
        windSpatial: 6.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.95,
        collFric: 0.95, dragStr: 0.5, airExp: 0.1, maxVel: 0.3, velRet: 1.0
    },
    // ==========================================================
    // PBR ?
    // ==========================================================
    oxford: {
        //  + PU ?
        stiffness: 0.68, maxStretch: 1.18, damping: 0.1, mass: 55, meshRes: 52, maxDrag: 0.4, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.04, plThreshold: 1.06, plRecovery: 0.002, plMax: 1.8,
        bend: 0.45, shear: 1.25, stiffX: 1.15, stiffY: 1.1, springDamp: 0.05,
        windSpatial: 4.2, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.88,
        collFric: 0.7, dragStr: 0.34, airExp: 0.26, maxVel: 0.24, velRet: 1.0
    },
    duck_canvas: {
        // 
        stiffness: 0.82, maxStretch: 1.06, damping: 0.15, mass: 120, meshRes: 48, maxDrag: 0.3, iterations: 9, hz: 110,
        plasticity: false, plRate: 0.03, plThreshold: 1.03, plRecovery: 0.001, plMax: 1.6,
        bend: 0.7, shear: 1.5, stiffX: 1.3, stiffY: 1.3, springDamp: 0.1,
        windSpatial: 4.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.95,
        collFric: 0.78, dragStr: 0.26, airExp: 0.32, maxVel: 0.2, velRet: 1.0
    },
    sateen: {
        // 
        stiffness: 0.45, maxStretch: 1.32, damping: 0.06, mass: 50, meshRes: 52, maxDrag: 0.7, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.03, plThreshold: 1.12, plRecovery: 0.005, plMax: 1.6,
        bend: 0.1, shear: 0.8, stiffX: 1, stiffY: 1, springDamp: 0.02,
        windSpatial: 4.6, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.60,
        collFric: 0.45, dragStr: 0.48, airExp: 0.18, maxVel: 0.3, velRet: 1.0
    },
    jersey: {
        // ?
        stiffness: 0.4, maxStretch: 1.45, damping: 0.07, mass: 35, meshRes: 52, maxDrag: 0.7, iterations: 9, hz: 100,
        plasticity: true, plRate: 0.07, plThreshold: 1.05, plRecovery: 0.004, plMax: 1.7,
        bend: 0.12, shear: 0.75, stiffX: 1, stiffY: 0.95, springDamp: 0.03,
        windSpatial: 4.8, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.70,
        collFric: 0.55, dragStr: 0.46, airExp: 0.2, maxVel: 0.32, velRet: 1.0
    },
    rib_knit: {
        // 
        stiffness: 0.5, maxStretch: 1.35, damping: 0.08, mass: 40, meshRes: 52, maxDrag: 0.6, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.05, plThreshold: 1.08, plRecovery: 0.004, plMax: 1.6,
        bend: 0.25, shear: 0.9, stiffX: 1.2, stiffY: 0.9, springDamp: 0.04,
        windSpatial: 4.4, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.75,
        collFric: 0.6, dragStr: 0.42, airExp: 0.22, maxVel: 0.28, velRet: 1.0
    },
    plisse: {
        // 
        stiffness: 0.75, maxStretch: 1.08, damping: 0.08, mass: 40, meshRes: 52, maxDrag: 0.4, iterations: 9, hz: 100,
        plasticity: true, plRate: 0.04, plThreshold: 1.04, plRecovery: 0, plMax: 1.8,
        bend: 0.7, shear: 1.6, stiffX: 1.15, stiffY: 1, springDamp: 0.06,
        windSpatial: 4.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.85,
        collFric: 0.68, dragStr: 0.3, airExp: 0.24, maxVel: 0.24, velRet: 1.0
    },
    tweed: {
        // 
        stiffness: 0.72, maxStretch: 1.12, damping: 0.17, mass: 95, meshRes: 52, maxDrag: 0.4, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.04, plThreshold: 1.05, plRecovery: 0.002, plMax: 1.7,
        bend: 0.55, shear: 1.35, stiffX: 1.1, stiffY: 1.1, springDamp: 0.09,
        windSpatial: 4.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.92,
        collFric: 0.8, dragStr: 0.28, airExp: 0.3, maxVel: 0.22, velRet: 1.0
    },
    bamboo_mat: {
        // 
        stiffness: 0.8, maxStretch: 1.03, damping: 0.12, mass: 70, meshRes: 48, maxDrag: 0.2, iterations: 9, hz: 110,
        plasticity: true, plRate: 0.03, plThreshold: 1.02, plRecovery: 0, plMax: 1.5,
        bend: 0.7, shear: 1.6, stiffX: 1.3, stiffY: 1.3, springDamp: 0.1,
        windSpatial: 4.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.90,
        collFric: 0.8, dragStr: 0.22, airExp: 0.3, maxVel: 0.2, velRet: 1.0
    },
    tinfoil: {
        // 
        stiffness: 0.6, maxStretch: 1.15, damping: 0.05, mass: 4, meshRes: 48, maxDrag: 0.5, iterations: 9, hz: 100,
        plasticity: true, plRate: 0.3, plThreshold: 1.01, plRecovery: 0, plMax: 2.4,
        bend: 0.35, shear: 0.9, stiffX: 1, stiffY: 1, springDamp: 0.03,
        windSpatial: 5.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.60,
        collFric: 0.4, dragStr: 0.5, airExp: 0.1, maxVel: 0.3, velRet: 1.0
    },
    cork: {
        // 
        stiffness: 0.85, maxStretch: 1.05, damping: 0.2, mass: 45, meshRes: 48, maxDrag: 0.3, iterations: 9, hz: 100,
        plasticity: true, plRate: 0.1, plThreshold: 1.02, plRecovery: 0.001, plMax: 1.6,
        bend: 0.7, shear: 1.6, stiffX: 1.2, stiffY: 1.2, springDamp: 0.12,
        windSpatial: 4.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.95,
        collFric: 0.85, dragStr: 0.24, airExp: 0.3, maxVel: 0.18, velRet: 1.0
    },
    devore: {
        // 
        stiffness: 0.35, maxStretch: 1.5, damping: 0.06, mass: 18, meshRes: 52, maxDrag: 0.9, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.03, plThreshold: 1.15, plRecovery: 0.006, plMax: 1.5,
        bend: 0.06, shear: 0.6, stiffX: 1, stiffY: 1, springDamp: 0.02,
        windSpatial: 5.2, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.55,
        collFric: 0.42, dragStr: 0.5, airExp: 0.15, maxVel: 0.32, velRet: 1.0
    },
    perforated: {
        // 
        stiffness: 0.8, maxStretch: 1.12, damping: 0.07, mass: 35, meshRes: 52, maxDrag: 0.5, iterations: 9, hz: 100,
        plasticity: true, plRate: 0.08, plThreshold: 1.06, plRecovery: 0.002, plMax: 1.8,
        bend: 0.6, shear: 1.5, stiffX: 1.2, stiffY: 1.2, springDamp: 0.05,
        windSpatial: 4.4, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.85,
        collFric: 0.65, dragStr: 0.32, airExp: 0.2, maxVel: 0.26, velRet: 1.0
    },
    mesh_banner: {
        // 
        stiffness: 0.65, maxStretch: 1.3, damping: 0.08, mass: 30, meshRes: 52, maxDrag: 0.6, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.03, plThreshold: 1.1, plRecovery: 0.004, plMax: 1.6,
        bend: 0.3, shear: 1.2, stiffX: 1.1, stiffY: 1.05, springDamp: 0.04,
        windSpatial: 4.6, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.80,
        collFric: 0.6, dragStr: 0.4, airExp: 0.18, maxVel: 0.28, velRet: 1.0
    },
    habotai: {
        // 
        stiffness: 0.3, maxStretch: 1.48, damping: 0.03, mass: 6, meshRes: 52, maxDrag: 1.0, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.02, plThreshold: 1.18, plRecovery: 0.008, plMax: 1.4,
        bend: 0.04, shear: 0.55, stiffX: 1, stiffY: 1, springDamp: 0.01,
        windSpatial: 5.4, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.45,
        collFric: 0.35, dragStr: 0.52, airExp: 0.12, maxVel: 0.36, velRet: 1.0
    },
    fishnet: {
        //  + 
        stiffness: 0.38, maxStretch: 1.9, damping: 0.035, mass: 6, meshRes: 52, maxDrag: 1.2, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.01, plThreshold: 1.4, plRecovery: 0.02, plMax: 1.4,
        bend: 0.1, shear: 0.5, stiffX: 1, stiffY: 1, springDamp: 0.03,
        windSpatial: 6.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.55,
        collFric: 0.35, dragStr: 0.55, airExp: 0.12, maxVel: 0.36, velRet: 1.0
    },
    glitter_seqn: {
        // 
        stiffness: 0.78, maxStretch: 1.1, damping: 0.15, mass: 85, meshRes: 48, maxDrag: 0.35, iterations: 9, hz: 110,
        plasticity: false, plRate: 0.03, plThreshold: 1.04, plRecovery: 0.001, plMax: 1.5,
        bend: 0.6, shear: 1.5, stiffX: 1.15, stiffY: 1.15, springDamp: 0.1,
        windSpatial: 4.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.90,
        collFric: 0.78, dragStr: 0.26, airExp: 0.28, maxVel: 0.2, velRet: 1.0
    },
    fleece: {
        // 
        stiffness: 0.4, maxStretch: 1.4, damping: 0.16, mass: 30, meshRes: 52, maxDrag: 0.6, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.05, plThreshold: 1.06, plRecovery: 0.003, plMax: 1.8,
        bend: 0.18, shear: 0.85, stiffX: 1, stiffY: 1, springDamp: 0.06,
        windSpatial: 4.2, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.88,
        collFric: 0.82, dragStr: 0.38, airExp: 0.3, maxVel: 0.24, velRet: 1.0
    },
    hook: {
        // 
        stiffness: 0.5, maxStretch: 1.55, damping: 0.06, mass: 20, meshRes: 52, maxDrag: 1.0, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.03, plThreshold: 1.2, plRecovery: 0.008, plMax: 1.5,
        bend: 0.12, shear: 0.7, stiffX: 1, stiffY: 1, springDamp: 0.03,
        windSpatial: 5.0, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.60,
        collFric: 0.42, dragStr: 0.5, airExp: 0.15, maxVel: 0.32, velRet: 1.0
    },
    cable_knit: {
        // 
        stiffness: 0.62, maxStretch: 1.25, damping: 0.13, mass: 60, meshRes: 52, maxDrag: 0.6, iterations: 9, hz: 100,
        plasticity: false, plRate: 0.04, plThreshold: 1.07, plRecovery: 0.003, plMax: 1.7,
        bend: 0.55, shear: 1.1, stiffX: 1.1, stiffY: 1.1, springDamp: 0.07,
        windSpatial: 4.2, windZ: 0.0, gravAngle: 0, ground: true, groundY: -1.5, groundFric: 0.88,
        collFric: 0.72, dragStr: 0.34, airExp: 0.25, maxVel: 0.24, velRet: 1.0
    }

};

// Every physics preset carries its grab resistance. Category overrides are independent
// of surface rendering and the existing drag-strength and air-damping controls.
for (const preset of Object.values(physicsPresets)) preset.dragResistance = 0.35;
const dragResistanceGroups = [
    [0.12, "silk habotai chiffon gauze organza tulle lace spidersilk fishnet"],
    [0.22, "satin sateen taffeta nylon polyester flag sportmesh hook"],
    [0.35, "cotton washed_cotton linen tr_blend jersey rib_knit plisse devore"],
    [0.48, "wool velvet worsted_wool terry felt corduroy sherpa chenille mohair fleece cable_knit"],
    [0.62, "denim canvas duck_canvas oxford vinyl_banner mesh_banner awning burlap straw_mat bamboo_mat leather suede cork perforated"],
    [0.42, "spandex rubber silicone neoprene jelly foam bubble_wrap clingfilm plastic"],
    [0.75, "metal metalsheet tinfoil glitter_seqn"],
    [0.3, "paper"]
];
for (const [value, keys] of dragResistanceGroups) {
    for (const key of keys.split(" ")) {
        if (physicsPresets[key]) physicsPresets[key].dragResistance = value;
    }
}

const materialPresets = (() => {
    const make = (props = {}) => ({
        rough: 0.82, metal: 0, flat: false, opacity: 1,
        light: 0.45, trans: 0, clear: 0, ior: 1.5, thick: 0, atten: 0, attenCol: "#ffffff",
        irid: 0, iridIor: 1.3, sheen: 0.08, sheenCol: "#ffffff", sheenRough: 0.9,
        aniso: 0, anisoRot: 0, disp: 0, specInt: 1, specCol: "#ffffff",
        iridMin: 100, iridMax: 400, retro: 0,
        ...props
    });
    const presets = { custom: make({ light: 0.45 }), default: make({ light: 0.45, sheen: 0.04 }) };
    const put = (keys, props) => keys.trim().split(/\s+/).forEach(key => { presets[key] = make({ light: 0.45, ...props }); });
    // Natural fibers: broad diffuse response and restrained textile sheen.
    put("cotton", { rough: 0.91, sheen: 0.13, sheenRough: 0.96, specInt: 0.72 });
    put("washed_cotton", { rough: 0.88, sheen: 0.1, sheenRough: 0.97, specInt: 0.65 });
    put("linen", { rough: 0.94, sheen: 0.09, sheenCol: "#f4eee3", sheenRough: 0.98, specInt: 0.62 });
    put("wool", { rough: 0.96, sheen: 0.28, sheenRough: 0.98, specInt: 0.62 });
    put("worsted_wool", { rough: 0.82, sheen: 0.16, sheenRough: 0.9, specInt: 0.72 });
    put("velvet", { rough: 0.88, sheen: 0.72, sheenCol: "#f4e7eb", sheenRough: 0.78, retro: 0.06, specInt: 0.72 });
    put("terry", { rough: 0.98, sheen: 0.22, sheenRough: 0.99, specInt: 0.58 });
    put("felt", { rough: 0.98, sheen: 0.06, sheenRough: 0.99, specInt: 0.5 });
    put("foam", { rough: 0.96, sheen: 0.05, sheenRough: 0.99, specInt: 0.52 });
    put("corduroy", { rough: 0.87, sheen: 0.24, sheenRough: 0.94, aniso: 0.12, specInt: 0.68 });
    put("sherpa chenille mohair", { rough: 0.94, sheen: 0.38, sheenRough: 0.96, specInt: 0.66 });
    put("fleece", { rough: 0.96, sheen: 0.2, sheenRough: 0.98, specInt: 0.58 });
    put("tweed", { rough: 0.96, sheen: 0.12, sheenCol: "#f3ede2", sheenRough: 0.98, specInt: 0.58 });
    put("burlap", { rough: 0.99, sheen: 0.04, sheenCol: "#eee2ce", sheenRough: 1, specInt: 0.42 });
    put("denim", { rough: 0.88, sheen: 0.08, sheenRough: 0.96, aniso: 0.08, specInt: 0.62 });
    put("canvas duck_canvas awning", { rough: 0.92, sheen: 0.07, sheenRough: 0.98, specInt: 0.56 });
    put("paper", { rough: 0.94, sheen: 0, specInt: 0.42 });
    put("cork", { rough: 0.98, sheen: 0.03, sheenCol: "#e9dcc3", sheenRough: 1, specInt: 0.44 });
    put("straw_mat bamboo_mat", { rough: 0.82, sheen: 0.08, sheenCol: "#eee4d0", sheenRough: 0.92, specInt: 0.6 });
    // Woven synthetics and knits: dielectric surfaces with modest fiber highlights.
    put("tr_blend oxford flag", { rough: 0.72, sheen: 0.14, sheenRough: 0.86, specInt: 0.78 });
    put("polyester", { rough: 0.56, sheen: 0.22, sheenRough: 0.72, aniso: 0.12, specInt: 0.88 });
    put("nylon", { rough: 0.48, sheen: 0.18, sheenRough: 0.68, aniso: 0.16, specInt: 0.9 });
    put("spandex", { rough: 0.58, sheen: 0.16, sheenRough: 0.78, specInt: 0.8 });
    put("sportmesh", { rough: 0.68, sheen: 0.12, sheenRough: 0.84, specInt: 0.8 });
    put("jersey", { rough: 0.86, sheen: 0.2, sheenRough: 0.94, specInt: 0.7 });
    put("rib_knit cable_knit hook", { rough: 0.9, sheen: 0.2, sheenRough: 0.95, specInt: 0.68 });
    put("plisse", { rough: 0.58, sheen: 0.2, sheenRough: 0.74, aniso: 0.22, specInt: 0.9 });
    put("tie_dye batik", { rough: 0.84, sheen: 0.08, sheenRough: 0.95, specInt: 0.68 });
    // Silk and satin: dielectric, smooth with directional fiber highlights.
    put("silk", { rough: 0.42, sheen: 0.38, sheenCol: "#fff8f5", sheenRough: 0.62, aniso: 0.48, specInt: 0.95 });
    put("spidersilk", { rough: 0.34, sheen: 0.42, sheenCol: "#fffaf4", sheenRough: 0.56, aniso: 0.5, specInt: 0.96 });
    put("satin sateen", { rough: 0.38, sheen: 0.32, sheenCol: "#fff8f5", sheenRough: 0.58, aniso: 0.52, specInt: 0.95 });
    put("taffeta", { rough: 0.48, sheen: 0.2, sheenRough: 0.64, aniso: 0.3, specInt: 0.9 });
    put("habotai", { rough: 0.48, sheen: 0.34, sheenCol: "#fff8f5", sheenRough: 0.66, aniso: 0.42, specInt: 0.92 });
    // Sheer cloth uses surface alpha. Bulk transmission is reserved for solid dielectrics.
    put("organza", { rough: 0.62, opacity: 0.82, sheen: 0.16, sheenRough: 0.78, aniso: 0.16, specInt: 0.84 });
    put("tulle", { rough: 0.76, opacity: 0.72, sheen: 0.1, sheenRough: 0.9, specInt: 0.72 });
    put("lace", { rough: 0.78, opacity: 0.78, sheen: 0.12, sheenRough: 0.9, specInt: 0.7 });
    put("chiffon", { rough: 0.68, opacity: 0.78, sheen: 0.18, sheenRough: 0.84, specInt: 0.78 });
    put("gauze", { rough: 0.9, opacity: 0.7, sheen: 0.07, sheenRough: 0.96, specInt: 0.62 });
    put("devore", { rough: 0.62, opacity: 0.86, sheen: 0.22, sheenRough: 0.78, specInt: 0.84 });
    put("mesh_banner", { rough: 0.62, opacity: 0.9, sheen: 0.1, sheenRough: 0.82, specInt: 0.82 });
    put("fishnet", { rough: 0.58, sheen: 0.1, sheenRough: 0.78, specInt: 0.84 });
    put("perforated", { rough: 0.62, opacity: 0.92, sheen: 0.08, sheenRough: 0.82, specInt: 0.84 });
    // Coated fabric and polymers: clearcoat only for a real smooth outer coating.
    put("vinyl_banner", { rough: 0.52, clear: 0.18, ior: 1.48, sheen: 0.04, specInt: 0.95 });
    put("leather", { rough: 0.76, sheen: 0.08, sheenCol: "#eee7df", sheenRough: 0.88, specInt: 0.78 });
    put("suede", { rough: 0.96, sheen: 0.28, sheenRough: 0.98, specInt: 0.58 });
    put("rubber", { rough: 0.82, sheen: 0.02, sheenRough: 0.94, specInt: 0.78 });
    put("neoprene", { rough: 0.84, sheen: 0.04, sheenRough: 0.96, specInt: 0.74 });
    put("plastic", { rough: 0.4, clear: 0.16, ior: 1.48, specInt: 0.96 });
    put("silicone", { rough: 0.54, opacity: 0.96, trans: 0.08, clear: 0.08, ior: 1.41, thick: 0.12, atten: 2.5, sheen: 0.04, specInt: 0.95 });
    put("bubble_wrap", { rough: 0.34, opacity: 0.9, trans: 0.08, clear: 0.12, ior: 1.48, thick: 0.08, atten: 3, irid: 0.06, iridIor: 1.34, iridMin: 250, iridMax: 500, specInt: 0.96 });
    put("clingfilm", { rough: 0.26, opacity: 0.72, trans: 0.12, clear: 0.12, ior: 1.48, thick: 0.04, atten: 4, irid: 0.08, iridIor: 1.35, iridMin: 220, iridMax: 480, specInt: 0.98 });
    put("wet_cloth", { rough: 0.48, sheen: 0.32, sheenRough: 0.62, clear: 0.08, specInt: 0.98 });
    // Only metallic objects use metallic response.
    put("metal", { rough: 0.34, metal: 1, specInt: 1 });
    put("metalsheet", { rough: 0.28, metal: 1, specInt: 1 });
    put("tinfoil", { rough: 0.42, metal: 1, irid: 0.04, iridIor: 1.4, iridMin: 250, iridMax: 520 });
    put("glitter_seqn", { rough: 0.48, metal: 0.72, irid: 0.18, iridIor: 1.45, iridMin: 250, iridMax: 620, specInt: 1 });
    put("holographic", { rough: 0.32, metal: 0.45, irid: 0.7, iridIor: 1.5, iridMin: 250, iridMax: 700, specInt: 1 });
    put("film", { rough: 0.34, opacity: 0.82, clear: 0.08, irid: 0.24, iridIor: 1.42, iridMin: 220, iridMax: 600, specInt: 0.98 });
    put("glass", { rough: 0.08, opacity: 1, trans: 0.9, ior: 1.5, thick: 0.3, atten: 2, disp: 0.04, sheen: 0, specInt: 1 });
    put("jelly", { rough: 0.38, opacity: 0.94, trans: 0.45, ior: 1.4, thick: 0.55, atten: 2.2, sheen: 0, specInt: 0.98 });
    return presets;
})();

const windPresets = {
    still:   { strength: 0.10, dir: 0,   noiseAmp: 0.25, random: 0.35, speed: 1.0 },
    breeze:  { strength: 0.30, dir: 0,   noiseAmp: 0.40, random: 0.50, speed: 1.6 },
    gentle:  { strength: 0.80, dir: 45,  noiseAmp: 0.60, random: 0.70, speed: 2.0 },
    strong:  { strength: 1.50, dir: 90,  noiseAmp: 0.80, random: 0.40, speed: 3.0 },
    gale:    { strength: 2.00, dir: 135, noiseAmp: 1.00, random: 0.90, speed: 4.0 },
    storm:   { strength: 2.60, dir: 160, noiseAmp: 1.00, random: 1.00, speed: 5.0 },
    updraft: { strength: 1.20, dir: 90,  noiseAmp: 0.55, random: 0.65, speed: 2.4 },
    downdraft: { strength: 0.90, dir: 270, noiseAmp: 0.45, random: 0.55, speed: 1.8 },
    fluttering: { strength: 0.70, dir: 0, noiseAmp: 0.95, random: 0.85, speed: 4.2 },
    calm_pulse: { strength: 0.55, dir: 30, noiseAmp: 0.30, random: 0.20, speed: 0.8 }
};

const collisionPresets = {
    perf:    { radius: 0.75, force: 0.45, iters: 1 },
    soft:    { radius: 0.85, force: 0.65, iters: 2 },
    balance: { radius: 0.95, force: 0.85, iters: 2 },
    quality: { radius: 1.10, force: 1.00, iters: 3 },
    hard:    { radius: 1.25, force: 1.35, iters: 4 }
};

const tearPresets = {
    tofu:   1.02,
    soft:   1.05,
    normal: 1.20,
    tough:  1.60,
    metal:  3.00
};

const zoomSlider = document.getElementById("zoom");
const camXSlider = document.getElementById("camX");
const camYSlider = document.getElementById("camY");
const pinRadiusSlider = document.getElementById("pinRadius");
const knifeRadiusSlider = document.getElementById("knifeRadius");
const windSlider = document.getElementById("wind");
const windDirSlider = document.getElementById("windDir");
const stiffnessSlider = document.getElementById("stiffness");
const maxStretchSlider = document.getElementById("maxStretch");
const dampingSlider = document.getElementById("damping");
const gravitySlider = document.getElementById("gravity");
const massSlider = document.getElementById("mass");
const lightIntensitySlider = document.getElementById("lightIntensity");
const lightStyleSelect = document.getElementById("lightStyle");
const toonStepsSlider = document.getElementById("toonSteps");
const simMultSlider = document.getElementById("simMult");
const meshResSlider = document.getElementById("meshRes");

const windNoiseAmpSlider = document.getElementById("windNoiseAmp");
const windRandomSlider = document.getElementById("windRandom");
const windSpeedSlider = document.getElementById("windSpeed");
const outlineThickSlider = document.getElementById("outlineThick");
const outlineColorInput = document.getElementById("outlineColor");
const clothColorInput = document.getElementById("clothColor");

const toggleWind = document.getElementById("toggleWind");
const windPresetSelect = document.getElementById("windPreset");
const collisionPresetSelect = document.getElementById("collisionPreset");
let windEnabled = false;

const pbrTextureSelect = document.getElementById("pbrTextureSelect");
const pbrTexSizeCtrl = document.getElementById("pbrTexSizeCtrl");
const pbrTextureSizeSlider = document.getElementById("pbrTextureSize");
const pbrNormalScaleCtrl = document.getElementById("pbrNormalScaleCtrl");
const pbrNormalScaleSlider = document.getElementById("pbrNormalScale");

const togglePbrNoise = document.getElementById("togglePbrNoise");
const pbrNoiseCtrl = document.getElementById("pbrNoiseCtrl");
const pbrNoiseStyleSelect = document.getElementById("pbrNoiseStyle");
const pbrNoiseIntensityCtrl = document.getElementById("pbrNoiseIntensityCtrl");
const pbrNoiseIntensitySlider = document.getElementById("pbrNoiseIntensity");
const pbrNoiseSizeCtrl = document.getElementById("pbrNoiseSizeCtrl");
const pbrNoiseSizeSlider = document.getElementById("pbrNoiseSize");

const customNormalInput = document.getElementById("customNormalInput");
const customNormalCtrl = document.getElementById("customNormalCtrl");
const clearCustomNormalBtn = document.getElementById("clearCustomNormalBtn");

const textureFilterSelect = document.getElementById("textureFilterSelect");
const toggleHolo = document.getElementById("toggleHolo");
let holoEnabled = false;
const filterStrengthSlider = document.getElementById("filterStrength");
const filterStrengthCtrl = document.getElementById("filterStrengthCtrl");
const filterStrengthValue = document.getElementById("filterStrengthValue");
let currentFilterType = "none";
let currentFilterStrength = 0.3;
const holoIntensitySlider = document.getElementById("holoIntensity");
const holoIntensityCtrl = document.getElementById("holoIntensityCtrl");
const holoIntensityValue = document.getElementById("holoIntensityValue");

const bgLayer = document.getElementById("bgLayer");
const bgImage = document.getElementById("bgImage");
const bgColorInput = document.getElementById("bgColor");
const bgImageInput = document.getElementById("bgImageInput");
const bgScaleSlider = document.getElementById("bgScale");
const bgXSlider = document.getElementById("bgX");
const bgYSlider = document.getElementById("bgY");
const toggleBgEnv = document.getElementById("toggleBgEnv");
const resetBgBtn = document.getElementById("resetBgBtn");

const lightColorInput = document.getElementById("lightColor");
const lightXSlider = document.getElementById("lightX");
const lightYSlider = document.getElementById("lightY");
const lightZSlider = document.getElementById("lightZ");
const resetLightPosBtn = document.getElementById("resetLightPosBtn");
const resetCamBtn = document.getElementById("resetCamBtn");

const roughnessSlider = document.getElementById("roughness");
const metalnessSlider = document.getElementById("metalness");
const opacitySlider = document.getElementById("opacity");
const toggleFlat = document.getElementById("toggleFlat");
const materialPresetSelect = document.getElementById("materialPreset");

const toggleThickness = document.getElementById("toggleThickness");
const thicknessCtrl = document.getElementById("thicknessCtrl");
const thicknessColorCtrl = document.getElementById("thicknessColorCtrl");
const thicknessTexCtrl = document.getElementById("thicknessTexCtrl");
const toggleThicknessTex = document.getElementById("toggleThicknessTex");
const thicknessSizeSlider = document.getElementById("thicknessSize");
const thicknessColorInput = document.getElementById("thicknessColor");

const toggleTex = document.getElementById("toggleTex");
const toggleLight = document.getElementById("toggleLight");
const toggleShadow = document.getElementById("toggleShadow");
const toggleCollision = document.getElementById("toggleCollision");
//   / ?
const collisionQualitySelect = document.getElementById("collisionQuality");
const toggleSleepGuard = document.getElementById("toggleSleepGuard");
const toggleAutoRescue = document.getElementById("toggleAutoRescue");
//  /?
//  script.js let TDZ
//     "Cannot access 'shakeAmpSlider' before initialization"?
let shakeAmpSlider = null, shakeFramesSlider = null, shapeScaleSlider = null;
const btnShake = document.getElementById("btnShake");
shakeAmpSlider = document.getElementById("shakeAmp");
shakeFramesSlider = document.getElementById("shakeFrames");
shapeScaleSlider = document.getElementById("shapeScale");
//  
const btnSelfCheck = document.getElementById("btnSelfCheck");
const toggleOutline = document.getElementById("toggleOutline");
const toggleGrid = document.getElementById("toggleGrid");

const toggleBlur = document.getElementById("toggleBlur");
const blurCtrl = document.getElementById("blurCtrl");
const blurStrengthSlider = document.getElementById("blurStrength");

//  
const sfxToggle = document.getElementById("toggleSfx");
const sfxAutoUnlockToggle = document.getElementById("toggleSfxAutoUnlock");
const sfxPresetSelect = document.getElementById("sfxPresetSelect");
const sfxVolumeSlider = document.getElementById("sfxVolume");
const sfxDragGainSlider = document.getElementById("sfxDragGain");
const sfxCutGainSlider = document.getElementById("sfxCutGain");
const sfxTearGainSlider = document.getElementById("sfxTearGain");
const sfxStateText = document.getElementById("sfxStateText");
//   / ?
const sfxCollisionToggle = document.getElementById("toggleSfxCollision");
const sfxWindToggle = document.getElementById("toggleSfxWind");

const flipHBtn = document.getElementById("flipHBtn");
const flipVBtn = document.getElementById("flipVBtn");

const btnPinStroke = document.getElementById("btnPinStroke");
const btnEraser = document.getElementById("btnEraser");
const pauseBtn = document.getElementById("pauseBtn");

const eraserModeCtrl = document.getElementById("eraserModeCtrl");
const eraserModeSelect = document.getElementById("eraserModeSelect");
const knifeRadiusCtrl = document.getElementById("knifeRadiusCtrl");

const tearSettingsGroup = document.getElementById("tearSettingsGroup");
const tearThresholdSlider = document.getElementById("tearThreshold");
const tearPresetSelect = document.getElementById("tearPresetSelect");

const dragModeRadios = document.querySelectorAll('input[name="dragModeRadio"]');
const dragRadiusCtrl = document.getElementById("dragRadiusCtrl");
const dragRadiusSlider = document.getElementById("dragRadius");
const maxDragDistanceCtrl = document.getElementById("maxDragDistanceCtrl");
const maxDragDistanceSlider = document.getElementById("maxDragDistance");
const physicsPresetSelect = document.getElementById("physicsPreset");
const collisionRadiusSlider = document.getElementById("collisionRadius");
const collisionForceSlider = document.getElementById("collisionForce");
const collisionItersSlider = document.getElementById("collisionIters");
let dragMode = "area";   // 

const dragDepthSelect = document.getElementById("dragDepthSelect");

const btnPourWater = document.getElementById("btnPourWater");
const evapSpeedSlider = document.getElementById("evapSpeed");
const wetnessValueEl = document.getElementById("wetnessValue");
const waterDropSizeSlider = document.getElementById("waterDropSize");
const waterDropSizeValueEl = document.getElementById("waterDropSizeValue");
const waterDropDensitySlider = document.getElementById("waterDropDensity");
const waterDropDensityValueEl = document.getElementById("waterDropDensityValue");
const waterNormalIntensitySlider = document.getElementById("waterNormalIntensity");
const waterNormalIntensityValueEl = document.getElementById("waterNormalIntensityValue");

const decorDefaultSettings = document.getElementById("decorDefaultSettings");
const decorSelectedSettings = document.getElementById("decorSelectedSettings");
const decorTypeSelect = document.getElementById("decorTypeSelect");
const decorMatSelect = document.getElementById("decorMatSelect");
const decorWeightSelect = document.getElementById("decorWeightSelect");
const decorSizeSlider = document.getElementById("decorSizeSlider");
const decorSizeValue = document.getElementById("decorSizeValue");

const selDecorType = document.getElementById("selDecorType");
const selDecorMat = document.getElementById("selDecorMat");
const selDecorWeight = document.getElementById("selDecorWeight");
const selDecorSize = document.getElementById("selDecorSize");
const selDecorSizeValue = document.getElementById("selDecorSizeValue");
const btnDeleteSelected = document.getElementById("btnDeleteSelected");

window.addEventListener('languageChanged', () => {
    if (isSimulating) {
        pauseBtn.innerHTML = `<i class="fa-solid fa-pause"></i> <span>${window.I18N[window.currentLang].btn_pause}</span>`;
    } else {
        pauseBtn.innerHTML = `<i class="fa-solid fa-play"></i> <span>${window.I18N[window.currentLang].btn_resume}</span>`;
    }
});

pauseBtn.onclick = () => {
    isSimulating = !isSimulating;
    //  ?
    if (isSimulating && cloth) cloth.wake();
    if (isSimulating) {
        pauseBtn.innerHTML = `<i class="fa-solid fa-pause"></i> <span>${window.I18N[window.currentLang].btn_pause}</span>`;
        pauseBtn.classList.remove("btn-warning");
        pauseBtn.classList.add("btn-normal");
    } else {
        pauseBtn.innerHTML = `<i class="fa-solid fa-play"></i> <span>${window.I18N[window.currentLang].btn_resume}</span>`;
        pauseBtn.classList.remove("btn-normal");
        pauseBtn.classList.add("btn-warning");
    }
};

//  Verlet oldX/Y/Z
    // ?
// --- ?--
let shakeFramesLeft = 0;
// ?= 
let shapeFactor = 0;

function shakeCloth() {
    if (!cloth || !cloth.particles || !cloth.particles.length) return;
    if (!isSimulating) pauseBtn.click();     // ?
    cloth.wake();
    shakeFramesLeft = readShakeFrames();
}

/** ?~120  */
function readShakeFrames() {
    const v = shakeFramesSlider ? parseInt(shakeFramesSlider.value) : 8;
    return Number.isFinite(v) ? Math.max(1, Math.min(120, v)) : 8;
}

/** ?~20  */
function readShakeAmp() {
    const v = shakeAmpSlider ? parseFloat(shakeAmpSlider.value) : 1.1;
    return Number.isFinite(v) ? Math.max(0, Math.min(20, v)) : 1.1;
}

function applyShakeImpulse() {
    if (!cloth || !cloth.particles || !cloth.particles.length) { shakeFramesLeft = 0; return; }
    const amp = (cloth.baseRestLength || 0.03) * readShakeAmp();
    if (amp <= 0) { shakeFramesLeft = 0; return; }
    const ps = cloth.particles;
    for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        if (p.pinned) continue;
        // z ""?
        const vx = (Math.random() - 0.5) * amp;
        const vy = (Math.random() - 0.5) * amp * 0.7;
        const vz = (Math.random() - 0.5) * amp * 1.6;
        p.oldX = p.x - vx;
        p.oldY = p.y - vy;
        p.oldZ = p.z - vz;
    }
    shakeFramesLeft--;
}

/**
 *   (1 + factor) ?* factor < 0"? Blender shrink_min?* factor > 0"  shrink_max?*  objects??* ?*/
function applyShapeScale() {
    if (!cloth) return;
    // ""simulate ?
    // ?-0.3"?
    cloth._wantShape = shapeFactor;
    if (!cloth._solver) return;
    cloth._solver.setShapeScale(shapeFactor);
}

function syncShapeSliderFromState() {
    if (!shapeScaleSlider) return;
    shapeScaleSlider.value = shapeFactor;
    const disp = document.getElementById("shapeScaleValue");
    if (disp) disp.textContent = (Number.isFinite(shapeFactor) ? shapeFactor : 0).toFixed(3);
}
syncShapeSliderFromState();

if (btnShake) btnShake.onclick = shakeCloth;
if (btnSelfCheck) btnSelfCheck.onclick = () => { if (typeof runSelfCheck === "function") runSelfCheck(); };

const undoBtn = document.getElementById("undoBtn");
const redoBtn = document.getElementById("redoBtn");
const restoreBtn = document.getElementById("restoreBtn");
let undoStack = [];
let redoStack = [];

function saveHistory() {
    const state = {
        pinStrokeList: JSON.parse(JSON.stringify(pinStrokeList)),
        decorPlacementList: JSON.parse(JSON.stringify(decorPlacementList))
    };
    if (cloth) {
        state.brokenSprings = cloth.springs.map((s, i) => s.broken ? i : -1).filter(i => i !== -1);
        state.brokenBendSprings = cloth.bendSprings.map((s, i) => s.broken ? i : -1).filter(i => i !== -1);
        state.cutFaces = Array.from(cloth.cutFaces);
    }
    undoStack.push(state);
    redoStack = [];
}

function applyHistoryState(state) {
    pinStrokeList = state.pinStrokeList;
    if (state.decorPlacementList) {
        decorPlacementList = state.decorPlacementList;
    }
    if (cloth) {
        cloth.springs.forEach((s, i) => s.broken = state.brokenSprings.includes(i));
        // "
        if (state.brokenBendSprings) {
            const bs = new Set(state.brokenBendSprings);
            cloth.bendSprings.forEach((s, i) => s.broken = bs.has(i));
        }

        if (state.cutFaces) {
            cloth.cutFaces = new Uint8Array(state.cutFaces);
            const idxArr = cloth.mesh.geometry.index.array;
            const tIdxArr = cloth.thicknessGeometry.index.array;
            for (let i = 0; i < cloth.cutFaces.length; i++) {
                if (cloth.cutFaces[i]) {
                    idxArr[i * 3] = 0;
                    idxArr[i * 3 + 1] = 0;
                    idxArr[i * 3 + 2] = 0;
                    tIdxArr[i * 3] = 0;
                    tIdxArr[i * 3 + 1] = 0;
                    tIdxArr[i * 3 + 2] = 0;
                } else {
                    idxArr[i * 3] = cloth.originalIndexList[i * 3];
                    idxArr[i * 3 + 1] = cloth.originalIndexList[i * 3 + 1];
                    idxArr[i * 3 + 2] = cloth.originalIndexList[i * 3 + 2];
                    tIdxArr[i * 3] = cloth.originalBottomIndex[i * 3];
                    tIdxArr[i * 3 + 1] = cloth.originalBottomIndex[i * 3 + 1];
                    tIdxArr[i * 3 + 2] = cloth.originalBottomIndex[i * 3 + 2];
                }
            }
            cloth.mesh.geometry.index.needsUpdate = true;
            cloth.thicknessGeometry.index.needsUpdate = true;
        }

        if (tearCtx) {
            //  cutFaces ?
            // ?
            tearCtx.fillStyle = '#ffffff';
            tearCtx.fillRect(0, 0, tearCanvas.width, tearCanvas.height);
            repaintCutFaces(cloth);
            if (tearTexture) tearTexture.needsUpdate = true;
        }
    }
    clearSelection();
    redrawPreview();
    //  /?
    if (cloth) cloth.wake();
}

undoBtn.onclick = () => {
    if (undoStack.length === 0) return;
    const currentState = {
        pinStrokeList: JSON.parse(JSON.stringify(pinStrokeList)),
        decorPlacementList: JSON.parse(JSON.stringify(decorPlacementList))
    };
    if (cloth) {
        currentState.brokenSprings = cloth.springs.map((s, i) => s.broken ? i : -1).filter(i => i !== -1);
        currentState.cutFaces = Array.from(cloth.cutFaces);
    }
    redoStack.push(currentState);

    const state = undoStack.pop();
    applyHistoryState(state);
};

redoBtn.onclick = () => {
    if (redoStack.length === 0) return;
    const currentState = {
        pinStrokeList: JSON.parse(JSON.stringify(pinStrokeList)),
        decorPlacementList: JSON.parse(JSON.stringify(decorPlacementList))
    };
    if (cloth) {
        currentState.brokenSprings = cloth.springs.map((s, i) => s.broken ? i : -1).filter(i => i !== -1);
        currentState.cutFaces = Array.from(cloth.cutFaces);
    }
    undoStack.push(currentState);

    const state = redoStack.pop();
    applyHistoryState(state);
};

restoreBtn.onclick = () => {
    if (!cloth) return;
    let changed = false;
    cloth.springs.forEach(s => {
        if (s.broken) {
            s.broken = false;
            changed = true;
        }
    });
    if (cloth.cutFaces.some(v => v === 1)) {
        cloth.cutFaces.fill(0);
        const idxArr = cloth.mesh.geometry.index.array;
        for (let i = 0; i < cloth.originalIndexList.length; i++) {
            idxArr[i] = cloth.originalIndexList[i];
        }
        cloth.mesh.geometry.index.needsUpdate = true;

        const tIdxArr = cloth.thicknessGeometry.index.array;
        for (let i = 0; i < cloth.originalBottomIndex.length; i++) {
            tIdxArr[i] = cloth.originalBottomIndex[i];
        }
        cloth.thicknessGeometry.index.needsUpdate = true;

        changed = true;
    }
    if (changed) {
        saveHistory();
        if (tearCtx) {
            tearCtx.fillStyle = '#ffffff';
            tearCtx.fillRect(0, 0, tearCanvas.width, tearCanvas.height);
            if (tearTexture) tearTexture.needsUpdate = true;
        }
    }
};

window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    const isModifier = e.ctrlKey || e.metaKey;
    if (isModifier) {
        const key = e.key.toLowerCase();
        if (key === 'z') {
            e.preventDefault();
            if (e.shiftKey) redoBtn.click(); else undoBtn.click();
        } else if (key === 'y') {
            e.preventDefault();
            redoBtn.click();
        }
    }
});

function setDrawMode(mode) {
    drawMode = mode;
    btnPinStroke.classList.remove("btn-active");
    btnEraser.classList.remove("btn-active");
    document.getElementById("btnDecor").classList.remove("btn-active");

    eraserModeCtrl.style.display = "none";
    document.getElementById("decorEditPanel").style.display = "none";

    if (mode === "pinstroke") { btnPinStroke.classList.add("btn-active"); }
    else if (mode === "eraser") { btnEraser.classList.add("btn-active"); eraserModeCtrl.style.display = "grid"; }
    else if (mode === "decor") {
        document.getElementById("btnDecor").classList.add("btn-active");
        document.getElementById("decorEditPanel").style.display = "block";
    }
    clearSelection();
}

btnPinStroke.onclick = () => setDrawMode("pinstroke");
btnEraser.onclick = () => setDrawMode("eraser");
eraserModeSelect.onchange = () => { eraserMode = eraserModeSelect.value; };

document.getElementById("btnDecor").onclick = () => setDrawMode("decor");
document.getElementById("btnClearDecor").onclick = () => {
    saveHistory();
    decorPlacementList = [];
    clearSelection();
    redrawPreview();
};

function clearSelection() {
    selectedDecorIndex = -1;
    draggingDecorIndex = -1;
    decorDefaultSettings.style.display = "block";
    decorSelectedSettings.style.display = "none";
}

// ?D 
function updateSelectedDecor3D() {
    // ?D ?
    if (editMode || selectedDecorIndex < 0 || selectedDecorIndex >= decorPlacementList.length) return;
    if (!decorations || !decorations[selectedDecorIndex]) return;

    const d2D = decorPlacementList[selectedDecorIndex];
    const d3D = decorations[selectedDecorIndex];

    // 1. 
    detachFromScene(d3D.mesh);
    d3D.mesh.traverse(child => {
        if (child.isMesh) {
            child.geometry.dispose();
            if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
            else child.material.dispose();
        }
    });

    // 2. ?
    const newMesh = create3DDecorMesh(d2D.type, d2D.color, d2D.mat, d2D.size);
    scene.add(newMesh);

    // 3. 
    d3D.mesh = newMesh;
    d3D.radius = newMesh.userData.radius;
    d3D.weight = d2D.weight;

    // 4. ?
    updateDecorations();
}

function syncSelectedDecorToUI() {
    if (selectedDecorIndex < 0 || selectedDecorIndex >= decorPlacementList.length) return;
    const d = decorPlacementList[selectedDecorIndex];
    selDecorType.value = d.type;
    selDecorMat.value = d.mat;
    selDecorWeight.value = d.weight;
    selDecorSize.value = d.size;
    selDecorSizeValue.textContent = parseFloat(d.size).toFixed(1);
    
    // 
    if (selDecorColor) {
        // 
        selDecorColor.value = d.color || "#FFB7C5";
    }
}

selDecorType.onchange = () => {
    if (selectedDecorIndex >= 0) { 
        decorPlacementList[selectedDecorIndex].type = selDecorType.value; 
        rebuildAllDecorations3D(); // 
        redrawPreview(); 
    }
};
selDecorMat.onchange = () => {
    if (selectedDecorIndex >= 0) { 
        decorPlacementList[selectedDecorIndex].mat = selDecorMat.value; 
        rebuildAllDecorations3D(); // 
        redrawPreview(); 
    }
};
selDecorWeight.onchange = () => {
    if (selectedDecorIndex >= 0) { 
        decorPlacementList[selectedDecorIndex].weight = selDecorWeight.value; 
        rebuildAllDecorations3D(); // 
        redrawPreview(); 
    }
};
selDecorSize.oninput = () => {
    selDecorSizeValue.textContent = parseFloat(selDecorSize.value).toFixed(1);
    if (selectedDecorIndex >= 0) { 
        decorPlacementList[selectedDecorIndex].size = parseFloat(selDecorSize.value); 
        rebuildAllDecorations3D(); // 
        redrawPreview(); 
    }
};
function rebuildAllDecorations3D() {
    if (editMode || !cloth) return;

    // 1. 
    decorations.forEach(d => {
        detachFromScene(d.mesh);
        d.mesh.traverse(child => {
            if (child.isMesh) {
                child.geometry.dispose();
                if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
                else child.material.dispose();
            }
        });
    });
    decorations = [];

    // 2. 
    let maxW = BOUND_SCALE * 2 * 0.95;
    let maxH = maxW;
    if (imgAspect >= 1) maxH = maxW / imgAspect; else maxW = maxH * imgAspect;
    const bounds = { minX: -maxW / 2, maxX: maxW / 2, minY: -maxH / 2, maxY: maxH / 2 };

    for (const d of decorPlacementList) {
        let u = (d.x - bounds.minX) / (bounds.maxX - bounds.minX);
        let v = (d.y - bounds.minY) / (bounds.maxY - bounds.minY);
        let ix = Math.max(0, Math.min(cloth.resX, Math.round(u * cloth.resX)));
        let iy = Math.max(0, Math.min(cloth.resY, Math.round(v * cloth.resY)));
        const pIndex = iy * (cloth.resX + 1) + ix;

        const mesh = create3DDecorMesh(d.type, d.color, d.mat, d.size);
        (sceneHolder || scene).add(mesh);
        decorations.push({
            mesh: mesh,
            particleIndex: pIndex,
            radius: mesh.userData.radius,
            weight: d.weight
        });
    }
    updateDecorations();
}

selDecorColor.oninput = () => {
    if (selectedDecorIndex >= 0) {
        // 1.  2D 
        decorPlacementList[selectedDecorIndex].color = selDecorColor.value;
        // 2.  2D 
        redrawPreview();
        
        // 3. ?D ?D 
        // decorations ?D mesh
        // decorPlacementListselectedDecorIndex  index ?
        if (decorations[selectedDecorIndex] && decorations[selectedDecorIndex].mesh) {
            const mesh = decorations[selectedDecorIndex].mesh;
            const newColor = new THREE.Color(selDecorColor.value);
            
            //  mesh  Group?
            mesh.traverse((child) => {
                if (child.isMesh) {
                    //  name 
                    // color ?
                    if (child.material && child.material.color) {
                        // ?
                        // userData.isSpecial = true ?
                        if (!child.userData.isSpecial) {
                            child.material.color.copy(newColor);
                            // emissive ?
                            if (child.material.emissive && child.material.metalness > 0.5) {
                                child.material.emissive.copy(newColor);
                            }
                        }
                    }
                }
            });
        }
    }
};

btnDeleteSelected.onclick = () => {
    if (selectedDecorIndex >= 0) {
        saveHistory();
        decorPlacementList.splice(selectedDecorIndex, 1);
        clearSelection();
        redrawPreview();
    }
};

decorSizeSlider.oninput = () => { decorSizeValue.textContent = parseFloat(decorSizeSlider.value).toFixed(1); };

// ==============================================================
//  ? i18n 
// HTML  <select>
//        PHYSICS_GROUPS / physicsPresets ?
// ==============================================================
const PHYSICS_GROUPS = [
    { titleKey: "preset_group_daily", items: ["cotton", "washed_cotton", "linen", "wool", "velvet", "worsted_wool", "tr_blend", "polyester", "nylon", "terry", "felt", "corduroy", "sherpa", "chenille", "mohair", "satin", "sateen", "taffeta", "organza", "tulle", "lace", "silk", "habotai", "chiffon", "gauze", "spidersilk", "flag", "spandex", "sportmesh", "jersey", "rib_knit", "plisse", "tweed", "devore", "fleece", "hook", "cable_knit"] },
    { titleKey: "preset_group_heavy", items: ["denim", "canvas", "duck_canvas", "oxford", "vinyl_banner", "mesh_banner", "awning", "burlap", "straw_mat", "bamboo_mat", "leather", "suede", "metal", "metalsheet", "glitter_seqn", "tinfoil", "cork", "perforated"] },
    { titleKey: "preset_group_special", items: ["rubber", "silicone", "neoprene", "jelly", "foam", "paper", "plastic", "bubble_wrap", "clingfilm", "fishnet"] }
];

//  i18n  i18n ?
const PRESET_TEXT_FALLBACK = {
    preset_group_daily: "",
    preset_group_heavy: " / ",
    preset_group_special: " /  / ",
    preset_custom: "自定义"
};

function presetLabel(key) {
    const dict = (window.I18N && window.I18N[window.currentLang || "zh"]) || {};
    return dict["preset_" + key] || PRESET_TEXT_FALLBACK["preset_" + key] || key;
}

function fillPhysicsPresetOptions() {
    if (!physicsPresetSelect) return;
    const prev = physicsPresetSelect.value;
    physicsPresetSelect.innerHTML = "";
    const opCustom = document.createElement("option");
    opCustom.value = "custom";
    opCustom.textContent = presetLabel("custom");
    physicsPresetSelect.appendChild(opCustom);
    for (const group of PHYSICS_GROUPS) {
        const og = document.createElement("optgroup");
        og.label = presetText(group.titleKey, PRESET_TEXT_FALLBACK[group.titleKey] || group.titleKey);
        for (const key of group.items) {
            if (!physicsPresets[key]) continue;
            const op = document.createElement("option");
            op.value = key;
            op.textContent = presetLabel(key);
            og.appendChild(op);
        }
        physicsPresetSelect.appendChild(og);
    }
    physicsPresetSelect.value = prev || "custom";
}

        // 2. UI ?
window.addEventListener("languageChanged", () => {
    // optgroup label 
    fillPhysicsPresetOptions();
    if (typeof fillMaterialPresetOptions === "function") fillMaterialPresetOptions();
    if (typeof fillWindPresetOptions === "function") fillWindPresetOptions();
    if (typeof fillCollisionPresetOptions === "function") fillCollisionPresetOptions();
    if (typeof fillTearPresetOptions === "function") fillTearPresetOptions();
    if (typeof fillTextureFilterOptions === "function") fillTextureFilterOptions();
    if (typeof fillPbrTextureOptions === "function") fillPbrTextureOptions();
    if (typeof fillPbrNoiseOptions === "function") fillPbrNoiseOptions();
fillPbrNoiseOptions();
});

// ==============================================================
//   /  / 
// ==============================================================
function presetText(key, fallback) {
    const dict = (window.I18N && window.I18N[window.currentLang || "zh"]) || {};
    return dict[key] || fallback;
}

// 
function T(key, fallback) {
    return presetText(key, fallback);
}

//  sfx_preset_<id>sfx.js 
function sfxPresName(id, fallback) {
    return presetText("sfx_preset_" + id, fallback);
}

function fillWindPresetOptions() {
    if (!windPresetSelect) return;
    const prev = windPresetSelect.value;
    windPresetSelect.innerHTML = "";
    const opCustom = document.createElement("option");
    opCustom.value = "custom";
    opCustom.textContent = presetText("wind_custom", "自定义");
    windPresetSelect.appendChild(opCustom);
    for (const key of Object.keys(windPresets)) {
        const op = document.createElement("option");
        op.value = key;
        op.textContent = presetText("wind_" + key, key);
        windPresetSelect.appendChild(op);
    }
    windPresetSelect.value = prev || "custom";
}

function fillCollisionPresetOptions() {
    if (!collisionPresetSelect) return;
    const prev = collisionPresetSelect.value;
    collisionPresetSelect.innerHTML = "";
    const opCustom = document.createElement("option");
    opCustom.value = "custom";
    opCustom.textContent = presetText("collision_custom", "自定义");
    collisionPresetSelect.appendChild(opCustom);
    for (const key of Object.keys(collisionPresets)) {
        const op = document.createElement("option");
        op.value = key;
        op.textContent = presetText("collision_" + key, key);
        collisionPresetSelect.appendChild(op);
    }
    collisionPresetSelect.value = prev || "custom";
}

function fillTearPresetOptions() {
    if (!tearPresetSelect) return;
    const prev = tearPresetSelect.value;
    tearPresetSelect.innerHTML = "";
    const opCustom = document.createElement("option");
    opCustom.value = "custom";
    opCustom.textContent = presetText("tear_preset_custom", "自定义");
    tearPresetSelect.appendChild(opCustom);
    for (const key of Object.keys(tearPresets)) {
        const op = document.createElement("option");
        op.value = key;
        op.textContent = presetText("tear_preset_" + key, key);
        tearPresetSelect.appendChild(op);
    }

    // 1.02 ?
    tearPresetSelect.value = prev || "custom";
}

// ============================================================
//   & PBR  + 
// ============================================================
const TEXTURE_FILTER_OPTIONS = [
    "none", "tie_dye", "batik", "silk", "vintage", "denim", "ink", "holographic",
    "sun_faded", "wet_stain", "knit_grain", "film_grain"
];

const PBR_TEXTURE_GROUPS = [
    { titleKey: "pbr_group_basic", items: ["none", "weave", "square_weave", "stripe", "twill", "herringbone", "basket", "knit", "corduroy", "flax", "cashmere", "noise", "stone"] },
    { titleKey: "pbr_group_fabric", items: ["washed_cotton", "polyester", "tr_blend", "worsted_wool", "batik", "tie_dye", "gauze", "felt", "fluff", "leather", "real_leather", "suede", "wrinkle", "diamond", "puffyQuilt", "vinyl_banner", "bubble_wrap", "plastic_wrap", "rice_paper", "carbon", "oxford", "sateen", "jersey", "rib_knit", "cable_knit", "hook", "plisse", "tweed", "devore", "glitter", "fleece", "habotai", "silk_habotai"] },
    { titleKey: "pbr_group_mesh", items: ["mesh", "mesh_solid", "hex", "hex_solid", "tulle", "mesh_fine", "fishnet"] },
    { titleKey: "pbr_group_special", items: ["duck_canvas", "banner_mesh", "aluminium", "bamboo", "cork", "perforated"] }
];

function fillTextureFilterOptions() {
    if (!textureFilterSelect) return;
    const prev = textureFilterSelect.value;
    textureFilterSelect.innerHTML = "";
    for (const key of TEXTURE_FILTER_OPTIONS) {
        const op = document.createElement("option");
        op.value = key;
        op.textContent = presetText("filter_" + key, key);
        textureFilterSelect.appendChild(op);
    }
    textureFilterSelect.value = prev || "none";
}

function fillPbrTextureOptions() {
    if (!pbrTextureSelect) return;
    const prev = pbrTextureSelect.value;
    pbrTextureSelect.innerHTML = "";
    for (const group of PBR_TEXTURE_GROUPS) {
        const og = document.createElement("optgroup");
        og.label = presetText(group.titleKey, group.titleKey);
        for (const key of group.items) {
            const op = document.createElement("option");
            op.value = key;
            op.textContent = presetText("pbr_" + key, key);
            og.appendChild(op);
        }
        pbrTextureSelect.appendChild(og);
    }
    if (prev) pbrTextureSelect.value = prev;
}
//  PBR  createNoiseNormalMap ?
const PBR_NOISE_STYLES = [
    { key: "sand", textKey: "pbr_noise_sand" },
    { key: "fiber", textKey: "pbr_noise_fiber" },
    { key: "cloud", textKey: "pbr_noise_cloud" },
    { key: "crack", textKey: "pbr_noise_crack" },
    { key: "ripple", textKey: "pbr_noise_ripple" },
    { key: "cellular", textKey: "pbr_noise_cellular" },
    { key: "wood", textKey: "pbr_noise_wood" },
    { key: "marble", textKey: "pbr_noise_marble" },
    { key: "rusty", textKey: "pbr_noise_rusty" },
    { key: "weaveNode", textKey: "pbr_noise_weave_node" },
    { key: "quilted", textKey: "pbr_noise_quilted" },
    { key: "velvet_pile", textKey: "pbr_noise_velvet_pile" },
    { key: "corduroy_soft", textKey: "pbr_noise_corduroy" },
    { key: "mesh_fine", textKey: "pbr_noise_mesh_fine" },
    { key: "hook", textKey: "pbr_noise_hook" },
    { key: "cable_knit", textKey: "pbr_noise_cable_knit" },
    { key: "snake", textKey: "pbr_noise_snake" },
    { key: "leaves", textKey: "pbr_noise_leaves" },
    { key: "camouflage", textKey: "pbr_noise_camouflage" },
    { key: "rain_streak", textKey: "pbr_noise_rain" },
    { key: "sandstone", textKey: "pbr_noise_sandstone" },
    { key: "crumple", textKey: "pbr_noise_crumple" },
    { key: "glitter", textKey: "pbr_noise_glitter" },
    { key: "honeycomb", textKey: "pbr_noise_honeycomb" },
    { key: "fleece", textKey: "pbr_noise_fleece" }
];

function fillPbrNoiseOptions() {
    if (!pbrNoiseStyleSelect) return;
    const prev = pbrNoiseStyleSelect.value;
    pbrNoiseStyleSelect.innerHTML = "";
    for (const s of PBR_NOISE_STYLES) {
        const op = document.createElement("option");
        op.value = s.key;
        op.textContent = presetText(s.textKey, s.key);
        pbrNoiseStyleSelect.appendChild(op);
    }
    pbrNoiseStyleSelect.value = prev || "sand";
}


// ?
function applyRestPose(presetKey) {
    if (!cloth || !cloth.particles) return;
    const pose = REST_POSE[presetKey];
    if (!pose) return;
    if (!rotXSlider || !rotYSlider || !rotZSlider) return;
    rotXSlider.value = pose.x; rotYSlider.value = pose.y; rotZSlider.value = pose.z;
    rotXValue.textContent = pose.x + "°";
    rotYValue.textContent = pose.y + "°";
    rotZValue.textContent = pose.z + "°";
    // prevRot 
    if (typeof handleRotationChange === "function") handleRotationChange();
    else applyClothRotation(pose.x, pose.y, pose.z);
}

function applyPresetToSliders(preset) {
    // =====  =====
    stiffnessSlider.value = preset.stiffness;
    maxStretchSlider.value = preset.maxStretch;
    dampingSlider.value = preset.damping;
    massSlider.value = preset.mass;
    if (preset.meshRes) meshResSlider.value = preset.meshRes;
    if (preset.iterations) document.getElementById("constraintIterations").value = preset.iterations;
    if (preset.hz) document.getElementById("physicsHz").value = preset.hz;
    maxDragDistanceSlider.value = preset.maxDrag;
    // 滑块换值后进度条要跟着走（--val 是 CSS 渐变填充的宽度，不重绘就停在旧位置）
    paintSliderFill(stiffnessSlider);
    paintSliderFill(maxStretchSlider);
    paintSliderFill(dampingSlider);
    paintSliderFill(massSlider);
    paintSliderFill(meshResSlider);
    paintSliderFill(maxDragDistanceSlider);
    paintSliderFill(document.getElementById("constraintIterations"));
    paintSliderFill(document.getElementById("physicsHz"));

    document.getElementById("stiffnessValue").textContent = parseFloat(preset.stiffness).toFixed(2);
    document.getElementById("maxStretchValue").textContent = parseFloat(preset.maxStretch).toFixed(1);
    document.getElementById("dampingValue").textContent = parseFloat(preset.damping).toFixed(2);
    document.getElementById("massValue").textContent = parseFloat(preset.mass).toFixed(1);
    if (preset.meshRes) document.getElementById("meshResValue").textContent = parseInt(preset.meshRes);
    if (preset.iterations) document.getElementById("constraintIterationsValue").textContent = parseInt(preset.iterations);
    if (preset.hz) document.getElementById("physicsHzValue").textContent = parseInt(preset.hz);
    document.getElementById("maxDragDistanceValue").textContent = parseFloat(preset.maxDrag).toFixed(2);

    // ===== value + display input =====
    const setV = (id, val, dispId, fmt) => {
        const el = document.getElementById(id);
        const dv = dispId ? document.getElementById(dispId) : null;
        // ?  undefined 
        //  el.value = undefined  NaN" NaN"
        let v = val;
        if (!Number.isFinite(typeof v === "number" ? v : parseFloat(v))) {
            v = el ? parseFloat(el.defaultValue) : 0;
            if (!Number.isFinite(v)) v = 0;
        }
        if (el) { el.value = v; paintSliderFill(el); }
        if (dv) dv.textContent = fmt ? fmt(v) : v;
    };
    const p = { ...physicsExtraDefaults, ...preset };

    // 重力滑块必须显式回写：它不在 physicsPresets 的字段里走 setV 那条路，
    // 漏掉这一行时切预设只有它会停在旧值。
    setV("gravity", p.gravity, "gravityValue", v => parseFloat(v).toFixed(2));

    document.getElementById("togglePlasticity").checked = !!p.plasticity;
    plasticityEnabled = !!p.plasticity;
    setV("plasticityRate",      p.plRate,     "plasticityRateValue",     v => parseFloat(v).toFixed(2));
    setV("plasticityThreshold", p.plThreshold,"plasticityThresholdValue",v => parseFloat(v).toFixed(2));
    setV("plasticityRecovery",  p.plRecovery, "plasticityRecoveryValue", v => parseFloat(v).toFixed(3));
    setV("plasticityMax",       p.plMax,      "plasticityMaxValue",      v => parseFloat(v).toFixed(1));
    setV("bendStiffness",       p.bend,       "bendStiffnessValue",      v => parseFloat(v).toFixed(2));
    setV("shearStiffness",      p.shear,      "shearStiffnessValue",     v => parseFloat(v).toFixed(2));
    setV("stiffX",              p.stiffX,     "stiffXValue",             v => parseFloat(v).toFixed(2));
    setV("stiffY",              p.stiffY,     "stiffYValue",             v => parseFloat(v).toFixed(2));
    setV("springDamping",       p.springDamp, "springDampingValue",      v => parseFloat(v).toFixed(2));
    setV("windSpatialFreq",     p.windSpatial,"windSpatialFreqValue",    v => parseFloat(v).toFixed(1));
    setV("windZ",               p.windZ,      "windZValue",              v => parseFloat(v).toFixed(2));
    setV("gravityAngle",        p.gravAngle,  "gravityAngleValue",       v => parseInt(v) + "°");
    document.getElementById("toggleGround").checked = !!p.ground;
    groundCollisionEnabled = !!p.ground;
    setV("groundY",             p.groundY,    "groundYValue",            v => parseFloat(v).toFixed(2));
    setV("groundFriction",      p.groundFric, "groundFrictionValue",     v => parseFloat(v).toFixed(2));
    setV("collisionFriction",   p.collFric,   "collisionFrictionValue",  v => parseFloat(v).toFixed(2));
    setV("dragStrength",        p.dragStr,    "dragStrengthValue",       v => parseFloat(v).toFixed(2));
    setV("dragResistance", p.dragResistance, "dragResistanceValue", v => parseFloat(v).toFixed(2));
    setV("airDampingExp",       p.airExp,     "airDampingExpValue",      v => parseFloat(v).toFixed(2));
    setV("maxVelocity",         p.maxVel,     "maxVelocityValue",        v => parseFloat(v).toFixed(2));
    setV("velocityRetention",   p.velRet,     "velocityRetentionValue",  v => parseFloat(v).toFixed(3));
    // shape?
    // ?? 0?
    const shapeVal = Number.isFinite(preset.shape) ? preset.shape
        : (Number.isFinite(shapeFactor) ? shapeFactor : 0);
    setV("shapeScale", shapeVal, "shapeScaleValue", v => parseFloat(v).toFixed(3));

    //  JS 
    plasticityRate     = p.plRate;
    plasticityThreshold= p.plThreshold;
    plasticityRecovery = p.plRecovery;
    plasticityMax      = p.plMax;
    bendStiffness      = p.bend;
    shearStiffness     = p.shear;
    stiffX             = p.stiffX;
    stiffY             = p.stiffY;
    springDamping      = p.springDamp;
    windSpatialFreq    = p.windSpatial;
    windZ              = p.windZ;
    gravityAngle       = p.gravAngle;
    groundY            = p.groundY;
    groundFriction     = p.groundFric;
    collisionFriction  = p.collFric;
    dragStrength       = p.dragStr;
    dragResistance     = p.dragResistance;
    airDampingExp      = p.airExp;
    maxVelocity        = p.maxVel;
    velocityRetention  = p.velRet;
    //  0?
    shapeFactor = Number.isFinite(shapeVal) ? shapeVal : 0;

    if (preset.hz) accumulator = 0;
    //  ?
    if (cloth) cloth.wake();
    // ?
    applyShapeScale();
}

physicsPresetSelect.onchange = () => {
    const preset = physicsPresets[physicsPresetSelect.value];
    if (!preset) return;
    applyPresetToSliders(preset);
    // ? 
    userTouchedMeshRes = false;
    if (cloth) cloth.wake();
};

// ==============================================================
//  ? i18n?
// ==============================================================
const MATERIAL_GROUPS = [
    { titleKey: "mat_group_fabric", items: ["custom", "default", "cotton", "washed_cotton", "linen", "wool", "velvet", "worsted_wool", "tr_blend", "polyester", "nylon", "terry", "felt", "corduroy", "sherpa", "chenille", "mohair", "satin", "sateen", "taffeta", "organza", "tulle", "lace", "silk", "habotai", "chiffon", "gauze", "flag", "spandex", "sportmesh", "jersey", "rib_knit", "plisse", "tweed", "devore", "fleece", "hook", "cable_knit", "denim", "canvas", "burlap", "tie_dye", "batik"] },
    { titleKey: "mat_group_coated", items: ["duck_canvas", "oxford", "vinyl_banner", "mesh_banner", "awning", "burlap", "straw_mat", "bamboo_mat", "leather", "suede", "metal", "metalsheet", "glitter_seqn", "tinfoil", "cork", "perforated", "rubber", "silicone", "neoprene", "foam", "paper", "plastic", "bubble_wrap", "clingfilm"] },
    { titleKey: "mat_group_optical", items: ["glass", "jelly", "film", "holographic", "wet_cloth", "fishnet"] }
];

const MATERIAL_TEXT_FALLBACK = {
    mat_group_fabric: "",
    mat_group_coated: "涂层 / 工业料",
    mat_group_optical: " / "
};

function materialLabel(key) {
    return presetText("mat_preset_" + key, key);
}

function fillMaterialPresetOptions() {
    if (!materialPresetSelect) return;
    const prev = materialPresetSelect.value;
    materialPresetSelect.innerHTML = "";
    for (const group of MATERIAL_GROUPS) {
        const og = document.createElement("optgroup");
        og.label = (window.I18N && window.I18N[window.currentLang || "zh"] && window.I18N[window.currentLang || "zh"][group.titleKey]) || MATERIAL_TEXT_FALLBACK[group.titleKey] || group.titleKey;
        for (const key of group.items) {
            if (!materialPresets[key]) continue;
            const op = document.createElement("option");
            op.value = key;
            op.textContent = materialLabel(key);
            og.appendChild(op);
        }
        materialPresetSelect.appendChild(og);
    }
    materialPresetSelect.value = prev || "custom";
}

//  ?
materialPresetSelect.onchange = () => {
    const preset = materialPresets[materialPresetSelect.value];
    if (!preset) return;

    roughnessSlider.value = preset.rough;
    metalnessSlider.value = preset.metal;
    toggleFlat.checked = !!preset.flat;
    flatShadingEnabled = !!preset.flat;
    clothOpacity = preset.opacity;
    opacitySlider.value = preset.opacity;

    clothTransmission = preset.trans;
    clothClearcoat = preset.clear;
    clothIor = preset.ior;
    clothThickness = preset.thick;
    clothAttenuation = preset.atten;
    clothAttenuationColor = preset.attenCol;
    clothIridescence = preset.irid;
    clothIridescenceIor = preset.iridIor;
    clothSheen = preset.sheen;
    clothSheenColor = preset.sheenCol;
    clothSheenRoughness = preset.sheenRough;

    // ? 
    clothAnisotropy = preset.aniso !== undefined ? preset.aniso : 0;
    clothAnisotropyRotation = preset.anisoRot !== undefined ? preset.anisoRot : 0;
    clothDispersion = preset.disp !== undefined ? preset.disp : 0;
    clothSpecularIntensity = preset.specInt !== undefined ? preset.specInt : 1.0;
    clothSpecularColor = preset.specCol !== undefined ? preset.specCol : "#ffffff";
    clothIridescenceThicknessMin = preset.iridMin !== undefined ? preset.iridMin : 100;
    clothIridescenceThicknessMax = preset.iridMax !== undefined ? preset.iridMax : 400;
    clothRetroreflectivity = preset.retro !== undefined ? preset.retro : 0;

    const setV = (id, val, dispId, fmt) => {
        const el = document.getElementById(id);
        const dv = document.getElementById(dispId);
        if (el) el.value = val;
        if (dv) dv.textContent = fmt ? fmt(val) : val;
    };
    setV("roughness", preset.rough, "roughnessValue", v => parseFloat(v).toFixed(2));
    setV("metalness", preset.metal, "metalnessValue", v => parseFloat(v).toFixed(2));
    setV("opacity", preset.opacity, "opacityValue", v => parseFloat(v).toFixed(2));
    setV("matTransmission", preset.trans, "matTransmissionValue");
    setV("matClearcoat", preset.clear, "matClearcoatValue");
    setV("matIor", preset.ior, "matIorValue");
    setV("matThickness", preset.thick, "matThicknessValue");
    setV("matAttenuation", preset.atten, "matAttenuationValue");
    setV("matIridescence", preset.irid, "matIridescenceValue");
    setV("matIridescenceIor", preset.iridIor, "matIridescenceIorValue");
    setV("matSheen", preset.sheen, "matSheenValue");
    setV("matSheenRoughness", preset.sheenRough, "matSheenRoughnessValue");

    //   setV 
    const nv = (v, d) => (v !== undefined ? v : d);
    setV("matAnisotropy", nv(preset.aniso, 0), "matAnisotropyValue", v => parseFloat(v).toFixed(2));
    setV("matAnisotropyRotation", nv(preset.anisoRot, 0), "matAnisotropyRotationValue", v => parseInt(v) + "°");
    setV("matDispersion", nv(preset.disp, 0), "matDispersionValue", v => parseFloat(v).toFixed(2));
    setV("matSpecularIntensity", nv(preset.specInt, 1.0), "matSpecularIntensityValue", v => parseFloat(v).toFixed(2));
    setV("matIridescenceThicknessMin", nv(preset.iridMin, 100), "matIridescenceThicknessMinValue", v => parseInt(v));
    setV("matIridescenceThicknessMax", nv(preset.iridMax, 400), "matIridescenceThicknessMaxValue", v => parseInt(v));
    setV("matRetroreflectivity", nv(preset.retro, 0), "matRetroreflectivityValue", v => parseFloat(v).toFixed(2));

    const specColorEl = document.getElementById("matSpecularColor");
    if (specColorEl) specColorEl.value = nv(preset.specCol, "#ffffff");

    const attenColorEl = document.getElementById("matAttenuationColor");
    if (attenColorEl) attenColorEl.value = preset.attenCol;
    const sheenColorEl = document.getElementById("matSheenColor");
    if (sheenColorEl) sheenColorEl.value = preset.sheenCol;

    if (clothMesh) switchClothMaterial();
    if (thicknessEnabled) updateThicknessMesh();

};

windPresetSelect.onchange = () => {
    const preset = windPresets[windPresetSelect.value];
    if (!preset) return;
    if (!windEnabled) { windEnabled = true; toggleWind.checked = true; }
    windSlider.value = preset.strength;
    windDirSlider.value = preset.dir;
    windNoiseAmpSlider.value = preset.noiseAmp;
    windRandomSlider.value = preset.random;
    windSpeedSlider.value = preset.speed;

    document.getElementById("windValue").textContent = parseFloat(preset.strength).toFixed(2);
    document.getElementById("windDirValue").textContent = parseInt(preset.dir) + "°";
    document.getElementById("windNoiseAmpValue").textContent = parseFloat(preset.noiseAmp).toFixed(2);
    document.getElementById("windRandomValue").textContent = parseFloat(preset.random).toFixed(2);
    document.getElementById("windSpeedValue").textContent = parseFloat(preset.speed).toFixed(2);
    if (cloth) cloth.wake();
};

collisionPresetSelect.onchange = () => {
    const preset = collisionPresets[collisionPresetSelect.value];
    if (!preset) return;
    // 
    if (!collisionEnabled) { collisionEnabled = true; toggleCollision.checked = true; }
    collisionRadiusSlider.value = preset.radius;
    collisionForceSlider.value = preset.force;
    collisionItersSlider.value = preset.iters;
    document.getElementById("collisionRadiusValue").textContent = parseFloat(preset.radius).toFixed(2);
    document.getElementById("collisionForceValue").textContent = parseFloat(preset.force).toFixed(1);
    document.getElementById("collisionItersValue").textContent = parseInt(preset.iters);
    if (cloth) cloth.wake();
};

dragModeRadios.forEach(radio => {
    radio.addEventListener('change', (e) => {
        if (e.target.checked) {
            dragMode = e.target.value;
            const showRadius = dragMode === "area" || dragMode === "multi" || dragMode === "tear";
            dragRadiusCtrl.style.display = showRadius ? "grid" : "none";
            knifeRadiusCtrl.style.display = (dragMode === "knife") ? "grid" : "none";
            if (maxDragDistanceCtrl) { maxDragDistanceCtrl.style.display = (dragMode === "tear") ? "none" : "grid"; }
            if (tearSettingsGroup) { tearSettingsGroup.style.display = (dragMode === "tear") ? "block" : "none"; }
            endDrag();
            multiTouchMap.forEach((data, id) => endMultiDrag(id));
        }
    });
});

if (dragDepthSelect) { dragDepthSelect.onchange = () => { dragDepthMode = dragDepthSelect.value; }; }
if (tearPresetSelect) {
    tearPresetSelect.onchange = () => {
        const val = tearPresetSelect.value;
        if (val !== "custom" && tearPresets[val] !== undefined) {
            tearThresholdSlider.value = tearPresets[val];
            document.getElementById("tearThresholdValue").textContent = parseFloat(tearPresets[val]).toFixed(2);
        }
    };
}
if (tearThresholdSlider) {
    tearThresholdSlider.oninput = () => {
        document.getElementById("tearThresholdValue").textContent = parseFloat(tearThresholdSlider.value).toFixed(2);
        tearPresetSelect.value = "custom";
    };
}

clothColorInput.oninput = () => {
    currentClothColor = clothColorInput.value;
    materialPresetSelect.value = "custom";
    if (clothMesh && !textureEnabled) {
        switchClothMaterial();
        if (clothMesh) clothMesh.material.wireframe = showGrid;
    }
};

function createEnvMap(baseColorHex = null) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 256;
    const c = canvas.getContext("2d");

    if (baseColorHex) {
        const baseColor = new THREE.Color(baseColorHex);
        const hsl = {};
        baseColor.getHSL(hsl);

        const topColor = new THREE.Color().setHSL(hsl.h, hsl.s, Math.min(1.0, hsl.l + 0.2));
        const midColor = baseColor.clone();
        const botColor = new THREE.Color().setHSL(hsl.h, hsl.s, Math.max(0.0, hsl.l - 0.3));

        const grad = c.createLinearGradient(0, 0, 0, canvas.height);
        grad.addColorStop(0, `#${topColor.getHexString()}`);
        grad.addColorStop(0.5, `#${midColor.getHexString()}`);
        grad.addColorStop(1, `#${botColor.getHexString()}`);
        c.fillStyle = grad;
        c.fillRect(0, 0, canvas.width, canvas.height);

        const sunGrad = c.createRadialGradient(256, 50, 0, 256, 50, 150);
        sunGrad.addColorStop(0, "rgba(255, 255, 255, 0.3)");
        sunGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
        c.fillStyle = sunGrad;
        c.fillRect(0, 0, canvas.width, canvas.height);
    } else {
        const grad = c.createLinearGradient(0, 0, 0, canvas.height);
        grad.addColorStop(0, "#f0f5ff");
        grad.addColorStop(0.5, "#d0d5e0");
        grad.addColorStop(1, "#606060");
        c.fillStyle = grad;
        c.fillRect(0, 0, canvas.width, canvas.height);

        const sunGrad = c.createRadialGradient(256, 50, 0, 256, 50, 150);
        sunGrad.addColorStop(0, "rgba(255, 255, 255, 0.7)");
        sunGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
        c.fillStyle = sunGrad;
        c.fillRect(0, 0, canvas.width, canvas.height);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    
    if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function updateEnvironment() {
    if (!scene) return;
    if (scene.environment) { scene.environment.dispose(); }
    if (bgEnvReflectEnabled) {
        scene.environment = createEnvMap(bgColorInput.value);
    } else {
        scene.environment = createEnvMap();
    }
}

toggleBgEnv.onchange = () => {
    bgEnvReflectEnabled = toggleBgEnv.checked;
    updateEnvironment();
};

function updateBgTransform() {
    const scale = parseFloat(bgScaleSlider.value) / 100;
    const x = parseFloat(bgXSlider.value);
    const y = parseFloat(bgYSlider.value);
    bgImage.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(${scale})`;
    document.getElementById("bgScaleValue").textContent = Math.round(scale * 100) + "%";
    document.getElementById("bgXValue").textContent = x + "px";
    document.getElementById("bgYValue").textContent = y + "px";
}

bgScaleSlider.oninput = updateBgTransform;
bgXSlider.oninput = updateBgTransform;
bgYSlider.oninput = updateBgTransform;

bgColorInput.oninput = () => {
    bgLayer.style.backgroundColor = bgColorInput.value;
    if (bgEnvReflectEnabled) updateEnvironment();
};

bgImageInput.onchange = (e) => {
    const file = e.target.files[0];
    if (!file || !file.type.startsWith('image/')) return;

    if (currentBgImageUrl) URL.revokeObjectURL(currentBgImageUrl);
    currentBgImageUrl = URL.createObjectURL(file);

    bgImage.src = currentBgImageUrl;
    bgImage.style.display = "block";
    bgLayer.style.backgroundColor = "transparent";

    if (bgEnvReflectEnabled) {
        toggleBgEnv.checked = false;
        bgEnvReflectEnabled = false;
        updateEnvironment();
    }
};

resetBgBtn.onclick = () => {
    bgColorInput.value = "#ffffff";
    bgLayer.style.backgroundColor = "#ffffff";
    bgImage.style.display = "none";
    bgImage.src = "";
    if (currentBgImageUrl) URL.revokeObjectURL(currentBgImageUrl);
    currentBgImageUrl = null;
    bgImageInput.value = "";
    bgScaleSlider.value = 100;
    bgXSlider.value = 0;
    bgYSlider.value = 0;
    toggleBgEnv.checked = false;
    bgEnvReflectEnabled = false;
    updateEnvironment();
    updateBgTransform();
};

flipHBtn.onclick = () => { flipH = !flipH; refreshImageTexture(); redrawPreview(); };
flipVBtn.onclick = () => { flipV = !flipV; refreshImageTexture(); redrawPreview(); };

function applyTextureFilter(canvas, type, strength = 1.0) {
    if (type === 'none' || !canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const w = canvas.width;
    const h = canvas.height;

    const srcData = ctx.getImageData(0, 0, w, h);
    const src = srcData.data;
    const outData = ctx.createImageData(w, h);
    const out = outData.data;

    if (type === 'tie_dye') {
        const numPoints = 3 + Math.floor(Math.random() * 3);
        const points = [];
        for(let i=0; i<numPoints; i++){
            points.push({
                cx: (0.2 + Math.random() * 0.6) * w,
                cy: (0.2 + Math.random() * 0.6) * h,
                freq: 0.01 + Math.random() * 0.02,
                phase: Math.random() * Math.PI * 2,
                tintR: 0.85 + Math.random() * 0.3,
                tintG: 0.85 + Math.random() * 0.3,
                tintB: 0.85 + Math.random() * 0.3
            });
        }

        const s = strength;
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const idx = (y * w + x) * 4;
                let totalDx = 0, totalDy = 0;
                let colorMixR = 0, colorMixG = 0, colorMixB = 0;
                let weightSum = 0;

                for(let i=0; i<numPoints; i++) {
                    const p = points[i];
                    const ddx = x - p.cx;
                    const ddy = y - p.cy;
                    const dist = Math.sqrt(ddx*ddx + ddy*ddy) || 0.1;

                    const wave = Math.sin(dist * p.freq * 10 + p.phase);
                    const t = (wave + 1) * 0.5;
                    const mask = t * t * (3 - 2 * t);

                    const force = wave * s * 1.5;
                    totalDx += (ddx / dist) * force;
                    totalDy += (ddy / dist) * force;

                    const weight = 1.0 / (1.0 + dist * 0.003);
                    const mixVal = mask * s * weight;
                    colorMixR += mixVal * (p.tintR - 1);
                    colorMixG += mixVal * (p.tintG - 1);
                    colorMixB += mixVal * (p.tintB - 1);
                    weightSum += weight;
                }

                let srcX = Math.floor(x + totalDx);
                let srcY = Math.floor(y + totalDy);
                srcX = srcX < 0 ? 0 : (srcX >= w ? w - 1 : srcX);
                srcY = srcY < 0 ? 0 : (srcY >= h ? h - 1 : srcY);

                const srcIdx = (srcY * w + srcX) * 4;
                let r = src[srcIdx], g = src[srcIdx+1], b = src[srcIdx+2];

                if (weightSum > 0) {
                    const maxOffset = 0.4;
                    const offR = Math.max(-maxOffset, Math.min(maxOffset, colorMixR / weightSum));
                    const offG = Math.max(-maxOffset, Math.min(maxOffset, colorMixG / weightSum));
                    const offB = Math.max(-maxOffset, Math.min(maxOffset, colorMixB / weightSum));
                    r = r * (1 + offR); g = g * (1 + offG); b = b * (1 + offB);
                }
                out[idx] = Math.max(0, Math.min(255, r));
                out[idx+1] = Math.max(0, Math.min(255, g));
                out[idx+2] = Math.max(0, Math.min(255, b));
                out[idx+3] = 255;
            }
        }
    } else if (type === 'batik') {
        if (strength <= 0.01) {
            outData.data.set(srcData.data);
            ctx.putImageData(outData, 0, 0);
            return;
        }

        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const idx = (y * w + x) * 4;
                const r = src[idx], g = src[idx+1], b = src[idx+2];

                const n1 = Math.sin(x * 0.008) * Math.cos(y * 0.008) + Math.sin((x+y) * 0.012);
                const n2 = Math.sin(x * 0.03) * Math.cos(y * 0.02);
                const edgeNoise = (Math.sin(x * 0.2) * Math.cos(y * 0.15)) * 0.1;

                const cellField = n1 + n2 * 0.3 + edgeNoise;

                const crack1 = Math.abs(Math.sin(x * 0.08 + y * 0.05) * Math.cos(y * 0.08 - x * 0.05));
                const crack2 = Math.abs(Math.sin(x * 0.2 + y * 0.1) * Math.cos(y * 0.2 - x * 0.1));
                const crackField = crack1 * 0.7 + crack2 * 0.3;

                const isInsideBlock = cellField > -0.1;
                const isCrack = isInsideBlock && (crackField < 0.04 + strength * 0.02);

                if (isCrack) {
                    out[idx] = 10;
                    out[idx+1] = 20;
                    out[idx+2] = 40;
                } else {
                    const mix = Math.min(1.0, strength * 1.2);
                    if (cellField > 0) {
                        out[idx] = r * (1 - mix) + 25 * mix;
                        out[idx+1] = g * (1 - mix) + 75 * mix;
                        out[idx+2] = b * (1 - mix) + 160 * mix;
                    } else {
                        out[idx] = r * (1 - mix * 0.5) + 220 * mix * 0.5;
                        out[idx+1] = g * (1 - mix * 0.5) + 230 * mix * 0.5;
                        out[idx+2] = b * (1 - mix * 0.5) + 250 * mix * 0.5;
                    }
                }
                out[idx+3] = 255;
            }
        }
    } else if (type === 'ink') {
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const idx = (y * w + x) * 4;
                const r = src[idx], g = src[idx+1], b = src[idx+2];

                const gray = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
                const noise = Math.sin(x * 0.02) * Math.cos(y * 0.02) + Math.sin((x+y) * 0.015) * 0.8;

                let inkEffect = Math.max(0, 1.0 - gray * 1.2 - noise * 0.5);
                const finalInk = Math.min(1, inkEffect * strength * 2.5);

                const inkR = 20, inkG = 20, inkB = 25;
                out[idx] = r * (1 - finalInk) + inkR * finalInk;
                out[idx+1] = g * (1 - finalInk) + inkG * finalInk;
                out[idx+2] = b * (1 - finalInk) + inkB * finalInk;
                out[idx+3] = 255;
            }
        }
    } else if (type === 'silk') {
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const idx = (y * w + x) * 4;
                const r = src[idx], g = src[idx+1], b = src[idx+2];

                const diag = (x - y) / (w + h);
                const wave = Math.sin(diag * Math.PI * 8);

                const highlight = Math.max(0, wave) * 220 * strength;
                const shadow = Math.max(0, -wave) * 90 * strength;

                out[idx] = Math.max(0, Math.min(255, r + highlight - shadow));
                out[idx+1] = Math.max(0, Math.min(255, g + highlight - shadow));
                out[idx+2] = Math.max(0, Math.min(255, b + highlight - shadow));
                out[idx+3] = 255;
            }
        }
    } else if (type === 'vintage') {
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const idx = (y * w + x) * 4;
                let nr = src[idx] * (1 + strength * 0.5);
                let ng = src[idx+1] * (1 - strength * 0.2);
                let nb = src[idx+2] * (1 - strength * 0.8);

                const dist = Math.hypot(x - w/2, y - h/2) / Math.max(w, h);
                const vignette = 1 - Math.max(0, dist - 0.1) * 3.0 * strength;

                nr *= Math.max(0, vignette);
                ng *= Math.max(0, vignette);
                nb *= Math.max(0, vignette);

                const grain = (Math.random() - 0.5) * 100 * strength;

                out[idx] = Math.max(0, Math.min(255, nr + grain));
                out[idx+1] = Math.max(0, Math.min(255, ng + grain));
                out[idx+2] = Math.max(0, Math.min(255, nb + grain));
                out[idx+3] = 255;
            }
        }
    } else if (type === 'denim') {
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const idx = (y * w + x) * 4;
                const stripe = Math.sin((x - y) * 0.1) * Math.cos(x * 0.05);
                const whiteWash = Math.max(0, stripe) * 200 * strength;
                out[idx] = Math.min(255, src[idx] + whiteWash);
                out[idx+1] = Math.min(255, src[idx+1] + whiteWash);
                out[idx+2] = Math.min(255, src[idx+2] + whiteWash);
                out[idx+3] = 255;
            }
        }
    } else if (type === 'holographic') {
    const t = Date.now() * 0.0002;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const r = src[idx], g = src[idx+1], b = src[idx+2];
            // ?
            const hue = ((x * 2.0 + y * 2.5 + t * 80) + Math.sin(x * 0.01 + t) * 360) % 360;
            const s = 1.0, l = 0.6;
            const c = (1 - Math.abs(2 * l - 1)) * s;
            const x2 = c * (1 - Math.abs((hue / 60) % 2 - 1));
            const m = l - c / 2;
            let hr = 0, hg = 0, hb = 0;
            if (hue >= 0 && hue < 60) { hr = c; hg = x2; hb = 0; }
            else if (hue >= 60 && hue < 120) { hr = x2; hg = c; hb = 0; }
            else if (hue >= 120 && hue < 180) { hr = 0; hg = c; hb = x2; }
            else if (hue >= 180 && hue < 240) { hr = 0; hg = x2; hb = c; }
            else if (hue >= 240 && hue < 300) { hr = x2; hg = 0; hb = c; }
            else { hr = c; hg = 0; hb = x2; }
            out[idx] = Math.min(255, r + (hr + m) * 255 * strength);
            out[idx+1] = Math.min(255, g + (hg + m) * 255 * strength);
            out[idx+2] = Math.min(255, b + (hb + m) * 255 * strength);
            out[idx+3] = 255;
        }
    }
    } else if (type === 'sun_faded') {
        // ?  + ?
        const s = strength;
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const idx = (y * w + x) * 4;
                const r = src[idx], g = src[idx+1], b = src[idx+2];
                const gray = r * 0.299 + g * 0.587 + b * 0.114;
                const desat = 1 - 0.55 * s;
                let nr = (r * desat + gray * (1 - desat)) * (1 + 0.10 * s) + 18 * s;
                let ng = (g * desat + gray * (1 - desat)) * (1 + 0.08 * s) + 10 * s;
                let nb = (b * desat + gray * (1 - desat)) * (1 - 0.06 * s) - 6 * s;
                const nx = x / w - 0.5, ny = y / h - 0.5;
                const vig = 1 - Math.max(0, Math.sqrt(nx*nx + ny*ny) - 0.28) * 1.1 * s;
                nr *= vig; ng *= vig; nb *= vig;
                out[idx] = Math.max(0, Math.min(255, nr));
                out[idx+1] = Math.max(0, Math.min(255, ng));
                out[idx+2] = Math.max(0, Math.min(255, nb));
                out[idx+3] = 255;
            }
        }
    } else if (type === 'wet_stain') {
        //   + ?
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const idx = (y * w + x) * 4;
                const n1 = Math.sin(x * 0.012 + Math.cos(y * 0.009) * 2.0);
                const n2 = Math.sin(y * 0.017 + Math.sin(x * 0.011) * 1.7);
                const field = (n1 + n2) * 0.5;
                const wet = Math.max(0, field) * 0.75 * strength;
                const edge = Math.abs(field) * strength;
                const dark = 1 - wet * 0.45;
                out[idx] = Math.max(0, Math.min(255, src[idx] * dark - edge * 12));
                out[idx+1] = Math.max(0, Math.min(255, src[idx+1] * dark - edge * 10));
                out[idx+2] = Math.max(0, Math.min(255, src[idx+2] * dark * 1.04));
                out[idx+3] = 255;
            }
        }
    } else if (type === 'knit_grain') {
        //   + ?
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const idx = (y * w + x) * 4;
                const row = Math.sin(y * 0.55) * 0.5 + 0.5;
                const col = Math.sin(x * 0.09 + row * 2.0) * 0.5 + 0.5;
                const shade = (row * 0.55 + col * 0.45 - 0.5) * 70 * strength;
                out[idx] = Math.max(0, Math.min(255, src[idx] + shade));
                out[idx+1] = Math.max(0, Math.min(255, src[idx+1] + shade));
                out[idx+2] = Math.max(0, Math.min(255, src[idx+2] + shade * 0.9));
                out[idx+3] = 255;
            }
        }
    } else if (type === 'film_grain') {
        //   + ?
        const s = strength;
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const idx = (y * w + x) * 4;
                const grain = (Math.random() - 0.5) * 90 * s;
                const contrast = 1 + 0.25 * s;
                const lift = -(0.10 * s) * 255;
                out[idx] = Math.max(0, Math.min(255, (src[idx] - 128) * contrast + 128 + lift + grain));
                out[idx+1] = Math.max(0, Math.min(255, (src[idx+1] - 128) * contrast + 128 + lift + grain));
                out[idx+2] = Math.max(0, Math.min(255, (src[idx+2] - 128) * contrast + 128 + lift + grain));
                out[idx+3] = 255;
            }
        }
    } else {
        outData.data.set(srcData.data);
    }

    ctx.putImageData(outData, 0, 0);
}

function refreshImageTexture() {
    if (!loadedImage) return;
    const tmpCanvas = document.createElement("canvas");

    tmpCanvas.width = loadedImage.width;
    tmpCanvas.height = loadedImage.height;

    const tctx = tmpCanvas.getContext("2d", { willReadFrequently: true });
    tctx.fillStyle = "#ffffff";
    tctx.fillRect(0, 0, tmpCanvas.width, tmpCanvas.height);

    tctx.save();
    if (flipH) { tctx.translate(tmpCanvas.width, 0); tctx.scale(-1, 1); }
    if (flipV) { tctx.translate(0, tmpCanvas.height); tctx.scale(1, -1); }
    tctx.drawImage(loadedImage, 0, 0);
    tctx.restore();

    applyTextureFilter(tmpCanvas, currentFilterType, currentFilterStrength);

    if (imageTexture) {
        imageTexture.dispose();
    }
    imageTexture = new THREE.Texture(tmpCanvas);
    imageTexture.wrapS = THREE.ClampToEdgeWrapping;
    imageTexture.wrapT = THREE.ClampToEdgeWrapping;
    if ('colorSpace' in imageTexture) imageTexture.colorSpace = THREE.SRGBColorSpace;
    //  ?D 
    // mipmap  / ?
    // ? 16…?
    if (renderer) {
        imageTexture.anisotropy = maxAniso();
    }
    imageTexture.needsUpdate = true;

    if (thicknessEnabled) updateThicknessMesh();
}

//  Blender ?
//    fov ?… ?3 ?
//    ?.7  3%?
const WEAK_FOV_DEG = 17;
const WEAK_FOV_RAD = WEAK_FOV_DEG * Math.PI / 180;

function updateCamera() {
    zoom = parseFloat(zoomSlider.value);
    camX = parseFloat(camXSlider.value);
    camY = parseFloat(camYSlider.value);

    if (!camera) return;

    const aspect = CANVAS_W / Math.max(1, CANVAS_H);
    //  0 
    const size = 1.3 * Math.max(zoom, 0.002);

    if (camera.isPerspectiveCamera) {
        // ""fov ?
        // ?
        const halfH = (aspect >= 1) ? size : size / aspect;
        camera.fov = WEAK_FOV_DEG;
        camera.aspect = aspect;
        camera.near = 0.05;
        camera.far = 400;
        camZ = halfH / Math.tan(WEAK_FOV_RAD / 2);
    } else {
        if (aspect >= 1) {
            camera.left = -size * aspect; camera.right = size * aspect;
            camera.top = size; camera.bottom = -size;
        } else {
            camera.left = -size; camera.right = size;
            camera.top = size / aspect; camera.bottom = -size / aspect;
        }
        camZ = 3;
    }
    camera.position.set(camX, camY, camZ);
    camera.updateProjectionMatrix();
}

resetCamBtn.onclick = () => {
    zoomSlider.value = 1;
    camXSlider.value = 0;
    camYSlider.value = 0;
    document.getElementById("zoomValue").textContent = "1.00";
    document.getElementById("camXValue").textContent = "0.00";
    document.getElementById("camYValue").textContent = "0.00";
    updateCamera();
};

function updateLightPosition() {
    const lx = parseFloat(lightXSlider.value);
    const ly = parseFloat(lightYSlider.value);
    const lz = parseFloat(lightZSlider.value);

    if (dirLight) dirLight.position.set(lx, ly, lz);
}

resetLightPosBtn.onclick = () => {
    lightXSlider.value = 2;
    lightYSlider.value = 4.5;
    lightZSlider.value = 5;
    updateLightPosition();
};

lightColorInput.oninput = () => {
    if (dirLight) dirLight.color.set(lightColorInput.value);
};

toggleShadow.onchange = () => {
    shadowEnabled = toggleShadow.checked;
    if (shadowEnabled && !lightEnabled) {
        toggleLight.checked = true;
        toggleLight.dispatchEvent(new Event('change'));
    }
    if (dirLight) dirLight.castShadow = shadowEnabled;
    if (clothMesh) clothMesh.castShadow = shadowEnabled;
    if (thicknessMesh) thicknessMesh.castShadow = shadowEnabled;
    if (outlineMesh) outlineMesh.castShadow = shadowEnabled;
    //  
    if (groundMesh) groundMesh.visible = shadowEnabled;
    if (groundShadowMesh) groundShadowMesh.visible = shadowEnabled;
    if (backWallMesh) backWallMesh.visible = shadowEnabled;
};

thicknessColorInput.oninput = () => {
    if (thicknessMat && !thicknessTexEnabled) thicknessMat.color.set(thicknessColorInput.value);
};

outlineColorInput.oninput = () => {
    if (outlineMat) outlineMat.color.set(outlineColorInput.value);
};

function createProceduralNormalMap(type) {
    const res = 512;
    const n = 4;
    const canvas = document.createElement('canvas');
    canvas.width = res; canvas.height = res;
    const ctx = canvas.getContext('2d');

    const hCanvas = document.createElement('canvas');
    hCanvas.width = res; hCanvas.height = res;
    const hCtx = hCanvas.getContext('2d');

    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, res, res);

    const step = res / n;

    if (type === 'batik') {
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        for(let i=0; i<res; i+=4) {
            hCtx.fillStyle = 'rgba(255,255,255,0.05)';
            hCtx.fillRect(0, i, res, 2);
            hCtx.fillRect(i, 0, 2, res);
        }
        hCtx.strokeStyle = '#303030'; 
        hCtx.lineCap = 'round';
        hCtx.lineJoin = 'round';
        for(let i=0; i<60; i++) {
            let x = Math.random() * res;
            let y = Math.random() * res;
            const segments = Math.floor(Math.random() * 4) + 2;
            hCtx.beginPath();
            hCtx.moveTo(x, y);
            let angle = Math.random() * Math.PI * 2;
            for(let j=0; j<segments; j++) {
                x += Math.cos(angle) * (Math.random() * 20 + 10);
                y += Math.sin(angle) * (Math.random() * 20 + 10);
                hCtx.lineTo(x, y);
                angle += (Math.random() - 0.5) * 1.5; 
            }
            hCtx.lineWidth = Math.random() * 1.5 + 0.5;
            hCtx.stroke();
            for(let k=0; k<2; k++) {
                let bx = x, by = y;
                let bAngle = angle + (Math.random() > 0.5 ? 1 : -1) * (Math.random() * 0.8 + 0.4);
                hCtx.beginPath();
                hCtx.moveTo(bx, by);
                for(let j=0; j<2; j++) {
                    bx += Math.cos(bAngle) * (Math.random() * 15 + 5);
                    by += Math.sin(bAngle) * (Math.random() * 15 + 5);
                    hCtx.lineTo(bx, by);
                    bAngle += (Math.random() - 0.5) * 1.0;
                }
                hCtx.lineWidth = Math.random() * 1.0 + 0.5;
                hCtx.stroke();
            }
        }
    } else if (type === 'washed_cotton') {
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        const grid = res / 32; 
        hCtx.strokeStyle = 'rgba(255,255,255,0.3)';
        hCtx.lineWidth = 2;
        for(let i=0; i<32; i++) {
            hCtx.beginPath(); hCtx.moveTo(i*grid, 0); hCtx.lineTo(i*grid, res); hCtx.stroke();
            hCtx.beginPath(); hCtx.moveTo(0, i*grid); hCtx.lineTo(res, i*grid); hCtx.stroke();
        }
        for(let i=0; i<200; i++) {
            const x = Math.random() * res;
            const y = Math.random() * res;
            const r = Math.random() * 15 + 5;
            hCtx.beginPath();
            hCtx.arc(x, y, r, Math.random()*Math.PI, Math.random()*Math.PI + Math.PI/2);
            hCtx.strokeStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.2)';
            hCtx.lineWidth = Math.random() * 3 + 1;
            hCtx.stroke();
        }
        for(let i=0; i<8000; i++) {
            const x = Math.random() * res;
            const y = Math.random() * res;
            const v = Math.random() > 0.5 ? 255 : 0;
            hCtx.fillStyle = `rgba(${v},${v},${v},0.15)`;
            hCtx.beginPath();
            hCtx.arc(x, y, Math.random() * 1.5 + 0.5, 0, Math.PI * 2);
            hCtx.fill();
        }
    } else if (type === 'polyester') {
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.strokeStyle = '#a0a0a0';
        hCtx.lineWidth = 2;
        for(let i=0; i<32; i++) {
            hCtx.beginPath(); hCtx.moveTo(i*step, 0); hCtx.lineTo(i*step, res); hCtx.stroke();
            hCtx.beginPath(); hCtx.moveTo(0, i*step); hCtx.lineTo(res, i*step); hCtx.stroke();
        }
        for(let i=0; i<2000; i++) {
            const x = Math.random() * res;
            const y = Math.random() * res;
            hCtx.fillStyle = `rgba(255,255,255,${Math.random()*0.3})`;
            hCtx.fillRect(x, y, Math.random()*3+1, 1);
        }
    } else if (type === 'tr_blend') {
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.lineCap = 'round';
        for(let i=-res; i<res*2; i+=6) {
            hCtx.beginPath();
            hCtx.strokeStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.2)';
            hCtx.lineWidth = 2;
            hCtx.moveTo(i, 0); hCtx.lineTo(i + res, res);
            hCtx.stroke();
        }
        for(let i=0; i<10000; i++) {
            const x = Math.random() * res;
            const y = Math.random() * res;
            hCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)';
            hCtx.fillRect(x, y, 1, 2);
        }
    } else if (type === 'worsted_wool') {
        hCtx.fillStyle = '#707070';
        hCtx.fillRect(0, 0, res, res);
        hCtx.lineCap = 'round';
        for(let i=-res; i<res*2; i+=4) {
            hCtx.beginPath();
            hCtx.strokeStyle = (i % 8 === 0) ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.2)';
            hCtx.lineWidth = 2.5;
            hCtx.moveTo(i, 0); hCtx.lineTo(i + res, res);
            hCtx.stroke();
        }
        for(let i=0; i<5000; i++) {
            const x = Math.random() * res;
            const y = Math.random() * res;
            hCtx.fillStyle = `rgba(255,255,255,${Math.random()*0.08})`;
            hCtx.beginPath();
            hCtx.arc(x, y, Math.random()*1.5, 0, Math.PI*2);
            hCtx.fill();
        }
    } else if (type === 'stripe') {
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.lineWidth = res / 16; 
        hCtx.lineCap = "round";
        for(let i=-2; i<res/(res/16)+2; i++) {
            hCtx.beginPath();
            hCtx.strokeStyle = (i%2===0) ? "#ffffff" : "#000000";
            hCtx.moveTo(0, i*res/16);
            hCtx.lineTo(res, i*res/16);
            hCtx.stroke();
        }
    } else if (type === 'weave') {
        // 
        const WC = 24;
        const wStep = res / WC;
        const wHalf = wStep * 0.30;
        hCtx.fillStyle = '#787878';
        hCtx.fillRect(0, 0, res, res);
        for (let row = 0; row < WC; row++) {
            const y = row * wStep + wStep / 2;
            for (let col = 0; col < WC; col++) {
                const onTop = ((row + col) % 2) === 0;
                const x = col * wStep;
                const grad = hCtx.createLinearGradient(0, y - wHalf, 0, y + wHalf);
                grad.addColorStop(0, onTop ? 'rgba(40,40,40,0.50)' : 'rgba(255,255,255,0.55)');
                grad.addColorStop(0.45, 'rgba(238,238,238,0.85)');
                grad.addColorStop(0.55, 'rgba(210,210,210,0.90)');
                grad.addColorStop(1, onTop ? 'rgba(255,255,255,0.55)' : 'rgba(40,40,40,0.50)');
                hCtx.fillStyle = grad;
                hCtx.fillRect(x - 1, y - wHalf, wStep + 2, wHalf * 2);
            }
        }
        for (let col = 0; col < WC; col++) {
            const x = col * wStep + wStep / 2;
            for (let row = 0; row < WC; row++) {
                const onTop = ((row + col) % 2) === 1;
                const y = row * wStep;
                const grad = hCtx.createLinearGradient(x - wHalf, 0, x + wHalf, 0);
                grad.addColorStop(0, onTop ? 'rgba(40,40,40,0.50)' : 'rgba(255,255,255,0.55)');
                grad.addColorStop(0.5, 'rgba(232,232,232,0.88)');
                grad.addColorStop(1, onTop ? 'rgba(255,255,255,0.55)' : 'rgba(40,40,40,0.50)');
                hCtx.fillStyle = grad;
                hCtx.fillRect(x - wHalf, y - 1, wHalf * 2, wStep + 2);
            }
        }
    } else if (type === 'herringbone') {
        // 
        const HC = 9;
        const hw = res / HC;           // ?
        const hh = hw * 1.9;           // 
        const rowGap = hh * 0.62;      // ?
        hCtx.fillStyle = '#7c7c7c';
        hCtx.fillRect(0, 0, res, res);
        hCtx.lineCap = 'round';
        hCtx.lineJoin = 'round';

        // V ?
        const drawChevronRow = (baseY, shiftX, w, color, lw) => {
            hCtx.strokeStyle = color;
            hCtx.lineWidth = lw;
            hCtx.beginPath();
            let x = -hw * 2 + shiftX;
            let up = false;
            hCtx.moveTo(x, baseY);
            while (x < res + hw * 2) {
                x += hw;
                up = !up;
                hCtx.lineTo(x, up ? baseY - hh : baseY);
            }
            hCtx.stroke();
        };

        const rows = Math.ceil(res / rowGap) + 4;
        for (let r = -3; r <= rows; r++) {
            const baseY = r * rowGap;
            const shiftX = (r % 2 === 0) ? 0 : hw * 0.5;
            // 
            drawChevronRow(baseY, shiftX, hw, 'rgba(32,32,32,0.72)', hw * 0.55);
            // 
            drawChevronRow(baseY, shiftX, hw, 'rgba(232,232,232,0.96)', hw * 0.34);
            // 
            drawChevronRow(baseY - hw * 0.10, shiftX, hw, 'rgba(255,255,255,0.55)', hw * 0.10);
        }
        // 
        for (let i = 0; i < 2600; i++) {
            hCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.09)';
            hCtx.fillRect(Math.random() * res, Math.random() * res, 1.4, 1.4);
        }
    } else if (type === 'basket') {
        // 2…2 /?
        const BM = 8;
        const bStep = res / BM;
        hCtx.fillStyle = '#7b7b7b';
        hCtx.fillRect(0, 0, res, res);
        hCtx.lineCap = 'round';
        for (let gx = 0; gx < BM; gx++) {
            for (let gy = 0; gy < BM; gy++) {
                const horiz = ((gx + gy) % 2) === 0;
                const x0 = gx * bStep;
                const y0 = gy * bStep;
                for (let k = 0; k < 3; k++) {
                    const t = (k + 0.5) / 3;
                    const cs = bStep * 0.32;
                    if (horiz) {
                        const y = y0 + bStep * t;
                        const grad = hCtx.createLinearGradient(0, y - bStep * 0.20, 0, y + bStep * 0.20);
                        grad.addColorStop(0, 'rgba(35,35,35,0.55)');
                        grad.addColorStop(0.42, 'rgba(248,248,248,0.92)');
                        grad.addColorStop(1, 'rgba(60,60,60,0.45)');
                        hCtx.fillStyle = grad;
                        hCtx.beginPath();
                        hCtx.roundRect ? hCtx.roundRect(x0, y - bStep * 0.20, bStep, bStep * 0.40, bStep * 0.18) : hCtx.rect(x0, y - bStep * 0.20, bStep, bStep * 0.40);
                        hCtx.fill();
                    } else {
                        const x = x0 + bStep * t;
                        const grad = hCtx.createLinearGradient(x - bStep * 0.20, 0, x + bStep * 0.20, 0);
                        grad.addColorStop(0, 'rgba(35,35,35,0.55)');
                        grad.addColorStop(0.5, 'rgba(248,248,248,0.92)');
                        grad.addColorStop(1, 'rgba(60,60,60,0.45)');
                        hCtx.fillStyle = grad;
                        hCtx.beginPath();
                        hCtx.roundRect ? hCtx.roundRect(x - bStep * 0.20, y0, bStep * 0.40, bStep, bStep * 0.18) : hCtx.rect(x - bStep * 0.20, y0, bStep * 0.40, bStep);
                        hCtx.fill();
                    }
                }
            }
        }
    } else if (type === 'puffyQuilt') {
        const W = res / 2;
        const H = res / 2;
        const cols = res / W;
        const rows = res / (H / 2);
        hCtx.fillStyle = '#151515';
        hCtx.fillRect(0, 0, res, res);
        const drawDiamond = (cx, cy, w, h, r) => {
            hCtx.beginPath();
            hCtx.moveTo(cx, cy - h/2 + r);
            hCtx.quadraticCurveTo(cx, cy - h/2, cx + r*0.7, cy - h/2 + r*0.7);
            hCtx.lineTo(cx + w/2 - r*0.7, cy - r*0.7);
            hCtx.quadraticCurveTo(cx + w/2, cy, cx + w/2 - r*0.7, cy + r*0.7);
            hCtx.lineTo(cx + r*0.7, cy + h/2 - r*0.7);
            hCtx.quadraticCurveTo(cx, cy + h/2, cx - r*0.7, cy + h/2 - r*0.7);
            hCtx.lineTo(cx - w/2 + r*0.7, cy + r*0.7);
            hCtx.quadraticCurveTo(cx - w/2, cy, cx - w/2 + r*0.7, cy - r*0.7);
            hCtx.lineTo(cx - r*0.7, cy - h/2 + r*0.7);
            hCtx.quadraticCurveTo(cx, cy - h/2, cx, cy - h/2 + r);
            hCtx.closePath();
        };
        for (let j = -2; j <= rows + 2; j++) {
            const offsetX = (j % 2 === 0) ? 0 : W / 2;
            for (let i = -2; i <= cols + 2; i++) {
                const cx = i * W + W/2 + offsetX;
                const cy = j * H/2 + H/2;
                const w = W * 0.95;
                const h = H * 0.95;
                const r = W * 0.15;
                const grad = hCtx.createRadialGradient(cx, cy, 0, cx, cy, h * 0.6);
                grad.addColorStop(0, '#ffffff');
                grad.addColorStop(0.2, '#f5f5f5');
                grad.addColorStop(0.5, '#e0e0e0'); 
                grad.addColorStop(1, '#202020');   
                hCtx.fillStyle = grad;
                drawDiamond(cx, cy, w, h, r);
                hCtx.fill();
                hCtx.strokeStyle = '#404040';
                hCtx.lineWidth = 4; 
                hCtx.stroke();
                const points = [ { x: cx - w/2, y: cy } ];
                for (const p of points) {
                    const btnR = W * 0.08;
                    const pitGrad = hCtx.createRadialGradient(p.x, p.y, 0, p.x, p.y, btnR * 1.8);
                    pitGrad.addColorStop(0, '#000000');
                    pitGrad.addColorStop(0.6, 'rgba(0,0,0,0.5)');
                    pitGrad.addColorStop(1, 'rgba(0,0,0,0)');
                    hCtx.fillStyle = pitGrad;
                    hCtx.beginPath(); hCtx.arc(p.x, p.y, btnR * 1.8, 0, Math.PI * 2); hCtx.fill();
                    const btnGrad = hCtx.createRadialGradient(p.x - btnR*0.2, p.y - btnR*0.2, 0, p.x, p.y, btnR);
                    btnGrad.addColorStop(0, '#a0a0a0');
                    btnGrad.addColorStop(1, '#404040');
                    hCtx.fillStyle = btnGrad;
                    hCtx.beginPath(); hCtx.arc(p.x, p.y, btnR, 0, Math.PI * 2); hCtx.fill();
                    hCtx.strokeStyle = '#ffffff'; 
                    hCtx.lineCap = 'round';
                    hCtx.lineJoin = 'round';
                    hCtx.lineWidth = btnR * 0.2;
                    hCtx.beginPath();
                    hCtx.arc(p.x, p.y, btnR * 0.75, 0, Math.PI * 2);
                    hCtx.stroke();
                    hCtx.fillStyle = '#ffffff';
                    const rx = btnR * 0.3; 
                    const maxR = btnR * 0.12; 
                    const drawTaperedLine = (ctx, x1, y1, x2, y2, maxW) => {
                        const steps = 15;
                        for (let i = 0; i <= steps; i++) {
                            const t = i / steps;
                            const x = x1 + (x2 - x1) * t;
                            const y = y1 + (y2 - y1) * t;
                            const rad = Math.sin(t * Math.PI) * maxW;
                            if (rad > 0) {
                                ctx.beginPath();
                                ctx.arc(x, y, rad, 0, Math.PI * 2);
                                ctx.fill();
                            }
                        }
                    };
                    drawTaperedLine(hCtx, p.x - rx, p.y - rx, p.x + rx, p.y + rx, maxR);
                    drawTaperedLine(hCtx, p.x + rx, p.y - rx, p.x - rx, p.y + rx, maxR);
                }
            }
        }
    } else if (type === 'vinyl_banner') {
        //   + 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.strokeStyle = 'rgba(255,255,255,0.20)';
        hCtx.lineWidth = 1;
        for (let i = 0; i < res; i += 6) {
            hCtx.beginPath(); hCtx.moveTo(i, 0); hCtx.lineTo(i, res); hCtx.stroke();
            hCtx.beginPath(); hCtx.moveTo(0, i); hCtx.lineTo(res, i); hCtx.stroke();
        }
        for (let i = 0; i < 2600; i++) {
            const x = Math.random() * res, y = Math.random() * res;
            hCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.32)' : 'rgba(0,0,0,0.28)';
            hCtx.beginPath(); hCtx.arc(x, y, Math.random() * 1.6 + 0.4, 0, Math.PI * 2); hCtx.fill();
        }
    } else if (type === 'bubble_wrap') {
        //  ?
        hCtx.fillStyle = '#6a6a6a';
        hCtx.fillRect(0, 0, res, res);
        const bStep = res / 8;
        for (let row = 0; row < 8; row++) {
            for (let col = 0; col < 8; col++) {
                const cx = (col + 0.5) * bStep + (row % 2 ? bStep * 0.5 : 0);
                const cy = (row + 0.5) * bStep;
                const grad = hCtx.createRadialGradient(cx, cy, 0, cx, cy, bStep * 0.42);
                grad.addColorStop(0, 'rgba(255,255,255,0.95)');
                grad.addColorStop(0.55, 'rgba(190,190,190,0.55)');
                grad.addColorStop(1, 'rgba(40,40,40,0.85)');
                hCtx.fillStyle = grad;
                hCtx.beginPath(); hCtx.arc(cx, cy, bStep * 0.42, 0, Math.PI * 2); hCtx.fill();
            }
        }
    } else if (type === 'tulle') {
        //  
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.lineWidth = 2;
        hCtx.strokeStyle = 'rgba(255,255,255,0.50)';
        for (let i = -res; i < res * 2; i += 16) {
            hCtx.beginPath(); hCtx.moveTo(i, 0); hCtx.lineTo(i + res, res); hCtx.stroke();
            hCtx.beginPath(); hCtx.moveTo(i, res); hCtx.lineTo(i + res, 0); hCtx.stroke();
        }
    } else if (type === 'vinyl') {
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.strokeStyle = '#a0a0a0';
        hCtx.lineWidth = 1;
        for (let i = 0; i < res; i += 4) {
            hCtx.beginPath(); hCtx.moveTo(i, 0); hCtx.lineTo(i, res); hCtx.stroke();
            hCtx.beginPath(); hCtx.moveTo(0, i); hCtx.lineTo(res, i); hCtx.stroke();
        }
        const imgData = hCtx.getImageData(0, 0, res, res);
        for (let i = 0; i < imgData.data.length; i += 4) {
            const v = Math.random() * 40 - 20;
            imgData.data[i] += v; imgData.data[i+1] += v; imgData.data[i+2] += v;
        }
        hCtx.putImageData(imgData, 0, 0);
    } else if (type === 'flax') {
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.lineCap = 'round';
        for(let i=0; i<res*1.5; i++) {
            const isX = Math.random() > 0.5;
            const pos = Math.random() * res;
            const len = Math.random() * 40 + 10;
            const start = Math.random() * res;
            const v = Math.floor(Math.random() * 80 + 80);
            hCtx.strokeStyle = `rgba(${v},${v},${v},0.6)`;
            hCtx.lineWidth = Math.random() * 3 + 1;
            hCtx.beginPath();
            if (isX) {
                hCtx.moveTo(start, pos); hCtx.lineTo(start + len, pos);
            } else {
                hCtx.moveTo(pos, start); hCtx.lineTo(pos, start + len);
            }
            hCtx.stroke();
        }
    } else if (type === 'real_leather') {
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        for(let i=0; i<3000; i++) {
            const x = Math.random() * res;
            const y = Math.random() * res;
            const r = Math.random() * 4 + 1;
            const v = Math.floor(Math.random() * 50 + 100);
            const grad = hCtx.createRadialGradient(x, y, 0, x, y, r);
            grad.addColorStop(0, `rgba(${v},${v},${v},0.8)`);
            grad.addColorStop(1, 'rgba(128,128,128,0)');
            hCtx.fillStyle = grad;
            hCtx.beginPath(); hCtx.arc(x, y, r, 0, Math.PI*2); hCtx.fill();
        }
        hCtx.strokeStyle = 'rgba(50,50,50,0.3)';
        for(let i=0; i<100; i++) {
            const x = Math.random() * res;
            const y = Math.random() * res;
            hCtx.lineWidth = Math.random() * 2 + 0.5;
            hCtx.beginPath(); hCtx.moveTo(x, y);
            hCtx.lineTo(x + (Math.random()-0.5)*100, y + (Math.random()-0.5)*100);
            hCtx.stroke();
        }
    } else if (type === 'fluff') {
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.lineCap = 'round';
        for(let i=0; i<20000; i++) {
            const x = Math.random() * res;
            const y = Math.random() * res;
            const len = Math.random() * 10 + 2;
            const ang = Math.random() * Math.PI * 2;
            const v = Math.floor(Math.random() * 100 + 80);
            hCtx.strokeStyle = `rgba(${v},${v},${v},0.7)`;
            hCtx.lineWidth = Math.random() * 1.5 + 0.5;
            hCtx.beginPath();
            hCtx.moveTo(x, y);
            hCtx.quadraticCurveTo(x + Math.cos(ang)*len*0.5 + (Math.random()-0.5)*10, y + Math.sin(ang)*len*0.5 + (Math.random()-0.5)*10, x + Math.cos(ang)*len, y + Math.sin(ang)*len);
            hCtx.stroke();
        }
    } else if (type === 'square_weave') {
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        const cols = 24;
        const size = res / cols;
        const imgData = hCtx.getImageData(0, 0, res, res);
        for (let y = 0; y < res; y++) {
            for (let x = 0; x < res; x++) {
                const cx = Math.floor(x / size);
                const cy = Math.floor(y / size);
                const isEven = ((cx + cy) % 2) === 0;
                const localX = (x % size) / size;
                const localY = (y % size) / size;
                let height = 0;
                if (isEven) {
                    height = Math.sin((localX + localY) * Math.PI); 
                } else {
                    height = Math.sin((localX + (1 - localY)) * Math.PI);
                }
                const v = Math.floor(height * 255);
                const idx = (y * res + x) * 4;
                imgData.data[idx] = v; imgData.data[idx+1] = v; imgData.data[idx+2] = v; imgData.data[idx+3] = 255;
            }
        }
        hCtx.putImageData(imgData, 0, 0);
        hCtx.lineCap = 'round';
        for (let i = 0; i < cols; i++) {
            for (let j = 0; j < cols; j++) {
                const isEven = ((i + j) % 2) === 0;
                const cx = i * size + size / 2;
                const cy = j * size + size / 2;
                for(let k=0; k<6; k++) {
                    const offset = (Math.random() - 0.5) * size * 0.8;
                    const v = Math.floor(Math.random() * 100 + 80);
                    hCtx.strokeStyle = `rgba(${v},${v},${v},0.5)`;
                    hCtx.lineWidth = size * 0.05;
                    hCtx.beginPath();
                    if (isEven) {
                        hCtx.moveTo(cx - size/2 + offset, cy - size/2);
                        hCtx.lineTo(cx - size/2 + offset + size, cy + size/2);
                    } else {
                        hCtx.moveTo(cx - size/2, cy - size/2 + offset);
                        hCtx.lineTo(cx + size/2, cy - size/2 + offset + size);
                    }
                    hCtx.stroke();
                }
            }
        }
    } else if (type === 'gauze') {
        hCtx.fillStyle = '#404040';
        hCtx.fillRect(0, 0, res, res);
        const grid = 8;
        const stepG = res / grid;
        hCtx.strokeStyle = '#ffffff';
        hCtx.lineWidth = stepG * 0.4;
        hCtx.lineCap = 'round';
        for(let i=0; i<=grid; i++) {
            hCtx.beginPath();
            for(let j=0; j<=res; j+=10) {
                const offset = (Math.random() - 0.5) * stepG * 0.2;
                if(j===0) hCtx.moveTo(i*stepG + offset, j);
                else hCtx.lineTo(i*stepG + offset, j);
            }
            hCtx.stroke();
            hCtx.beginPath();
            for(let j=0; j<=res; j+=10) {
                const offset = (Math.random() - 0.5) * stepG * 0.2;
                if(j===0) hCtx.moveTo(j, i*stepG + offset);
                else hCtx.lineTo(j, i*stepG + offset);
            }
            hCtx.stroke();
        }
    } else if (type === 'felt') {
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.lineCap = 'round';
        for(let i=0; i<40000; i++) {
            const x = Math.random() * res;
            const y = Math.random() * res;
            const len = Math.random() * 3 + 1;
            const ang = Math.random() * Math.PI * 2;
            const v = Math.floor(Math.random() * 150 + 50);
            hCtx.strokeStyle = `rgba(${v},${v},${v},0.3)`;
            hCtx.lineWidth = Math.random() * 2 + 0.5;
            hCtx.beginPath();
            hCtx.moveTo(x, y);
            hCtx.lineTo(x + Math.cos(ang)*len, y + Math.sin(ang)*len);
            hCtx.stroke();
        }
    } else if (type === 'plastic_wrap') {
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.lineCap = 'round';
        hCtx.lineJoin = 'round';
        for(let i=0; i<100; i++) {
            hCtx.lineWidth = Math.random() * 6 + 2;
            let x = Math.random() * res;
            let y = Math.random() * res;
            hCtx.beginPath();
            hCtx.moveTo(x, y);
            const segs = Math.floor(Math.random() * 5) + 2;
            for(let j=0; j<segs; j++) {
                x += (Math.random() - 0.5) * res * 0.4;
                y += (Math.random() - 0.5) * res * 0.4;
                hCtx.lineTo(x, y);
            }
            const isHigh = Math.random() > 0.5;
            hCtx.strokeStyle = isHigh ? 'rgba(255,255,255,0.8)' : 'rgba(0,0,0,0.8)';
            hCtx.stroke();
        }
    } else if (type === 'rice_paper') {
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.lineCap = 'round';
        for(let i=0; i<3000; i++) {
            const x = Math.random() * res;
            const y = Math.random() * res;
            const len = Math.random() * 80 + 20;
            const ang = Math.random() * Math.PI * 2;
            const v = Math.floor(Math.random() * 80 + 80);
            hCtx.strokeStyle = `rgba(${v},${v},${v},0.4)`;
            hCtx.lineWidth = Math.random() * 1.5 + 0.5;
            hCtx.beginPath();
            hCtx.moveTo(x, y);
            hCtx.quadraticCurveTo(
                x + Math.cos(ang)*len*0.5 + (Math.random()-0.5)*20, 
                y + Math.sin(ang)*len*0.5 + (Math.random()-0.5)*20, 
                x + Math.cos(ang)*len, 
                y + Math.sin(ang)*len
            );
            hCtx.stroke();
        }
    } else if (type === 'corduroy') {
        hCtx.fillStyle = '#404040';
        hCtx.fillRect(0, 0, res, res);
        const cols = 24;
        const w = res / cols;
        for(let i=0; i<cols; i++) {
            const cx = i * w;
            const grad = hCtx.createLinearGradient(cx, 0, cx + w, 0);
            grad.addColorStop(0, '#404040');
            grad.addColorStop(0.3, '#a0a0a0');
            grad.addColorStop(0.5, '#ffffff');
            grad.addColorStop(0.7, '#a0a0a0');
            grad.addColorStop(1, '#404040');
            hCtx.fillStyle = grad;
            hCtx.fillRect(cx, 0, w, res);
        }
        for(let i=0; i<5000; i++) {
            const x = Math.random()*res; const y = Math.random()*res;
            hCtx.fillStyle = `rgba(255,255,255,${Math.random()*0.2})`;
            hCtx.fillRect(x, y, 1, Math.random()*4);
        }
    } else if (type === 'cashmere') {
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        for(let i=0; i<60000; i++) {
            const x = Math.random() * res;
            const y = Math.random() * res;
            const r = Math.random() * 2 + 1;
            const v = Math.floor(Math.random() * 40 + 100);
            hCtx.fillStyle = `rgba(${v},${v},${v},0.3)`;
            hCtx.beginPath(); hCtx.arc(x, y, r, 0, Math.PI*2); hCtx.fill();
        }
    } else if (type === 'brushed') {
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        for(let i=0; i<res; i++) {
            const v = Math.random() * 255;
            hCtx.fillStyle = `rgba(${v},${v},${v},0.2)`;
            hCtx.fillRect(0, i, res, 1);
        }
    } else if (type === 'noise') {
        const imgData = hCtx.createImageData(res, res);
        for (let i = 0; i < imgData.data.length; i += 4) {
            const v = Math.random() * 80 + 88;
            imgData.data[i] = v; imgData.data[i+1] = v; imgData.data[i+2] = v; imgData.data[i+3] = 255;
        }
        hCtx.putImageData(imgData, 0, 0);
    } else if (type === 'twill') {
        hCtx.lineWidth = step * 0.5; 
        hCtx.lineCap = "round";
        for(let i=-n*2; i<n*3; i++) {
            hCtx.beginPath();
            hCtx.strokeStyle = (i%2===0) ? "#ffffff" : "#000000";
            hCtx.moveTo(i*step, 0);
            hCtx.lineTo(i*step + res, res);
            hCtx.stroke();
        }
    } else if (type === 'knit') {
        //  V ?
        const KC = 18;
        const kStep = res / KC;
        const rowGap = kStep * 0.62;
        hCtx.fillStyle = '#7e7e7e';
        hCtx.fillRect(0, 0, res, res);
        hCtx.lineCap = 'round';
        hCtx.lineJoin = 'round';

        const drawKnitRow = (baseY, shiftX, color, lw, dy) => {
            hCtx.strokeStyle = color;
            hCtx.lineWidth = lw;
            hCtx.beginPath();
            let x = -kStep * 2 + shiftX;
            let up = false;
            hCtx.moveTo(x, baseY + dy);
            while (x < res + kStep * 2) {
                x += kStep * 0.5;
                up = !up;
                hCtx.lineTo(x, baseY + dy + (up ? -kStep * 0.85 : 0));
            }
            hCtx.stroke();
        };

        const rows = Math.ceil(res / rowGap) + 4;
        for (let r = -3; r <= rows; r++) {
            const baseY = r * rowGap;
            const shiftX = (r % 2 === 0) ? 0 : kStep * 0.25;
            // 
            drawKnitRow(baseY, shiftX, 'rgba(38,38,38,0.60)', kStep * 0.48, kStep * 0.10);
            // 
            drawKnitRow(baseY, shiftX, 'rgba(236,236,236,0.96)', kStep * 0.30, 0);
            // 
            drawKnitRow(baseY, shiftX, 'rgba(255,255,255,0.45)', kStep * 0.10, -kStep * 0.10);
        }
        // 
        for (let i = 0; i < 6000; i++) {
            hCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)';
            hCtx.fillRect(Math.random() * res, Math.random() * res, 1.2, 1.6);
        }
    } else if (type === 'carbon') {
        // 2…2 ? 
        const CF = 16;
        const cStep = res / CF;
        hCtx.fillStyle = '#4a4a4a';
        hCtx.fillRect(0, 0, res, res);
        for (let i = 0; i < CF; i++) {
            for (let j = 0; j < CF; j++) {
                const dirUp = ((i + j) % 4) < 2;
                const x = i * cStep;
                const y = j * cStep;
                const grad = dirUp
                    ? hCtx.createLinearGradient(x, y, x + cStep, y + cStep)
                    : hCtx.createLinearGradient(x + cStep, y, x, y + cStep);
                grad.addColorStop(0, 'rgba(30,30,30,0.95)');
                grad.addColorStop(0.45, 'rgba(140,140,140,0.95)');
                grad.addColorStop(0.5, 'rgba(240,240,240,0.95)');
                grad.addColorStop(0.56, 'rgba(150,150,150,0.95)');
                grad.addColorStop(1, 'rgba(28,28,28,0.95)');
                hCtx.fillStyle = grad;
                hCtx.fillRect(x, y, cStep, cStep);
                // 
                hCtx.strokeStyle = 'rgba(255,255,255,0.10)';
                hCtx.lineWidth = 1;
                for (let k = 1; k < 4; k++) {
                    hCtx.beginPath();
                    if (dirUp) {
                        hCtx.moveTo(x, y + cStep * k / 4);
                        hCtx.lineTo(x + cStep, y + cStep * k / 4);
                    } else {
                        hCtx.moveTo(x + cStep * k / 4, y);
                        hCtx.lineTo(x + cStep * k / 4, y + cStep);
                    }
                    hCtx.stroke();
                }
            }
        }
    } else if (type === 'leather') {
        const gridCount = 4; 
        const dStep = res / gridCount;
        hCtx.fillStyle = '#b0b0b0';
        hCtx.fillRect(0, 0, res, res);
        hCtx.strokeStyle = '#333333';
        hCtx.lineWidth = 10; 
        hCtx.lineJoin = 'round';
        for(let i=-gridCount; i<gridCount*2; i++) {
            hCtx.beginPath(); hCtx.moveTo(i * dStep, 0); hCtx.lineTo(i * dStep + res, res); hCtx.stroke();
            hCtx.beginPath(); hCtx.moveTo(i * dStep, 0); hCtx.lineTo(i * dStep - res, res); hCtx.stroke();
        }
        hCtx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        for(let i=0; i<5000; i++) {
            const x = Math.random() * res;
            const y = Math.random() * res;
            const r = Math.random() * 2.5 + 0.5; 
            for (let ox = -1; ox <= 1; ox++) {
                for (let oy = -1; oy <= 1; oy++) {
                    const px = x + ox * res;
                    const py = y + oy * res;
                    if (px + r > 0 && px - r < res && py + r > 0 && py - r < res) {
                        hCtx.beginPath();
                        hCtx.arc(px, py, r, 0, Math.PI*2);
                        hCtx.fill();
                    }
                }
            }
        }
    } else if (type === 'stone') {
        const imgData = hCtx.createImageData(res, res);
        for (let i = 0; i < imgData.data.length; i += 4) {
            const v = Math.random() * 100 + 100;
            imgData.data[i] = v; imgData.data[i+1] = v; imgData.data[i+2] = v; imgData.data[i+3] = 255;
        }
        hCtx.putImageData(imgData, 0, 0);
        for(let i=0; i<100; i++) {
            const x = Math.random() * res;
            const y = Math.random() * res;
            const r = Math.random() * 30 + 10;
            for (let ox = -1; ox <= 1; ox++) {
                for (let oy = -1; oy <= 1; oy++) {
                    const px = x + ox * res;
                    const py = y + oy * res;
                    if (px + r > 0 && px - r < res && py + r > 0 && py - r < res) {
                        const grad = hCtx.createRadialGradient(px, py, 0, px, py, r);
                        grad.addColorStop(0, "rgba(0,0,0,0.4)");
                        grad.addColorStop(1, "rgba(0,0,0,0)");
                        hCtx.fillStyle = grad;
                        hCtx.beginPath(); hCtx.arc(px, py, r, 0, Math.PI*2); hCtx.fill();
                    }
                }
            }
        }
    } else if (type === 'wrinkle') {
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.lineWidth = 8;
        hCtx.lineCap = "round";
        for(let i=0; i<100; i++) {
            const x = Math.random() * res;
            const y = Math.random() * res;
            const cp1x = x + Math.random()*100-50;
            const cp1y = y + Math.random()*100-50;
            const cp2x = x + Math.random()*100-50;
            const cp2y = y + Math.random()*100-50;
            const ex = x + Math.random()*100-50;
            const ey = y + Math.random()*100-50;
            const col = Math.random() > 0.5 ? "rgba(255,255,255,0.4)" : "rgba(0,0,0,0.4)";
            for (let ox = -1; ox <= 1; ox++) {
                for (let oy = -1; oy <= 1; oy++) {
                    const px = x + ox * res;
                    const py = y + oy * res;
                    if (px > -100 && px < res + 100 && py > -100 && py < res + 100) {
                        hCtx.strokeStyle = col;
                        hCtx.beginPath();
                        hCtx.moveTo(px, py);
                        hCtx.bezierCurveTo(px + (cp1x-x), py + (cp1y-y), px + (cp2x-x), py + (cp2y-y), px + (ex-x), py + (ey-y));
                        hCtx.stroke();
                    }
                }
            }
        }
    } else if (type === 'diamond') {
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.strokeStyle = '#ffffff';
        hCtx.lineWidth = 6;
        hCtx.lineCap = "round";
        const dStep = res / 8;
        for(let i=-8; i<16; i++) {
            hCtx.beginPath(); hCtx.moveTo(i*dStep, 0); hCtx.lineTo(i*dStep + res, res); hCtx.stroke();
            hCtx.beginPath(); hCtx.moveTo(i*dStep, 0); hCtx.lineTo(i*dStep - res, res); hCtx.stroke();
        }
    } else if (type === 'oxford') {
        //  + 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.strokeStyle = 'rgba(255,255,255,0.16)';
        hCtx.lineWidth = 1;
        for (let i = 0; i < res; i += 4) {
            hCtx.beginPath(); hCtx.moveTo(i, 0); hCtx.lineTo(i, res); hCtx.stroke();
            hCtx.beginPath(); hCtx.moveTo(0, i); hCtx.lineTo(res, i); hCtx.stroke();
        }
        hCtx.fillStyle = 'rgba(0,0,0,0.10)';
        for (let i = 0; i < 420; i++) {
            hCtx.fillRect(Math.random() * res, Math.random() * res, 2, 2);
        }
    } else if (type === 'duck_canvas') {
        //  + 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.lineWidth = 3;
        hCtx.strokeStyle = 'rgba(255,255,255,0.22)';
        for (let i = -res; i < res * 2; i += 14) {
            hCtx.beginPath(); hCtx.moveTo(i, 0); hCtx.lineTo(i + res, res); hCtx.stroke();
            hCtx.beginPath(); hCtx.moveTo(i, res); hCtx.lineTo(i + res, 0); hCtx.stroke();
        }
        hCtx.strokeStyle = 'rgba(30,30,30,0.20)';
        hCtx.lineWidth = 1;
        for (let i = -res; i < res * 2; i += 14) {
            hCtx.beginPath(); hCtx.moveTo(i + 2, 0); hCtx.lineTo(i + res + 2, res); hCtx.stroke();
        }
    } else if (type === 'sateen') {
        // 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.strokeStyle = 'rgba(255,255,255,0.13)';
        hCtx.lineWidth = 2;
        for (let i = -res; i < res * 2; i += 5) {
            hCtx.beginPath(); hCtx.moveTo(i, 0); hCtx.lineTo(i + res, res); hCtx.stroke();
        }
        hCtx.fillStyle = 'rgba(0,0,0,0.06)';
        for (let i = 0; i < 500; i++) hCtx.fillRect(Math.random() * res, Math.random() * res, 1.5, 1.5);
    } else if (type === 'jersey') {
        //  V 
        const JC = 34;
        const jStep = res / JC;
        const rowGap = jStep * 0.70;
        hCtx.fillStyle = '#838383';
        hCtx.fillRect(0, 0, res, res);
        hCtx.lineCap = 'round';
        hCtx.lineJoin = 'round';

        const drawJerseyRow = (baseY, shiftX, color, lw, dy) => {
            hCtx.strokeStyle = color;
            hCtx.lineWidth = lw;
            hCtx.beginPath();
            let x = -jStep * 2 + shiftX;
            let up = false;
            hCtx.moveTo(x, baseY + dy);
            while (x < res + jStep * 2) {
                x += jStep * 0.5;
                up = !up;
                hCtx.lineTo(x, baseY + dy + (up ? -jStep * 0.80 : 0));
            }
            hCtx.stroke();
        };

        const rows = Math.ceil(res / rowGap) + 4;
        for (let r = -3; r <= rows; r++) {
            const baseY = r * rowGap;
            const shiftX = (r % 2 === 0) ? 0 : jStep * 0.25;
            drawJerseyRow(baseY, shiftX, 'rgba(58,58,58,0.42)', jStep * 0.34, jStep * 0.08);
            drawJerseyRow(baseY, shiftX, 'rgba(242,242,242,0.94)', jStep * 0.22, 0);
        }
        // ?
        for (let x = 0; x < res; x += jStep) {
            hCtx.fillStyle = 'rgba(255,255,255,0.05)';
            hCtx.fillRect(x, 0, 1, res);
            hCtx.fillStyle = 'rgba(0,0,0,0.05)';
            hCtx.fillRect(x + jStep * 0.5, 0, 1, res);
        }
        for (let i = 0; i < 4200; i++) {
            hCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
            hCtx.fillRect(Math.random() * res, Math.random() * res, 1, 1.4);
        }
    } else if (type === 'rib_knit') {
        // ?
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        const ribW = 14;
        for (let x = 0; x < res; x += ribW) {
            const grad = hCtx.createLinearGradient(x, 0, x + ribW, 0);
            grad.addColorStop(0, 'rgba(60,60,60,0.55)');
            grad.addColorStop(0.45, 'rgba(220,220,220,0.75)');
            grad.addColorStop(1, 'rgba(60,60,60,0.55)');
            hCtx.fillStyle = grad;
            hCtx.fillRect(x, 0, ribW, res);
        }
        hCtx.strokeStyle = 'rgba(0,0,0,0.08)';
        hCtx.lineWidth = 1;
        for (let y = 0; y < res; y += 6) {
            hCtx.beginPath(); hCtx.moveTo(0, y); hCtx.lineTo(res, y); hCtx.stroke();
        }
    } else if (type === 'plisse') {
        // 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        const pW = 16;
        for (let x = 0; x < res; x += pW * 2) {
            const g1 = hCtx.createLinearGradient(x, 0, x + pW, 0);
            g1.addColorStop(0, 'rgba(240,240,240,0.85)');
            g1.addColorStop(1, 'rgba(120,120,120,0.25)');
            hCtx.fillStyle = g1;
            hCtx.fillRect(x, 0, pW, res);
            const g2 = hCtx.createLinearGradient(x + pW, 0, x + pW * 2, 0);
            g2.addColorStop(0, 'rgba(110,110,110,0.25)');
            g2.addColorStop(1, 'rgba(240,240,240,0.85)');
            hCtx.fillStyle = g2;
            hCtx.fillRect(x + pW, 0, pW, res);
        }
    } else if (type === 'tweed') {
        //  + 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        for (let i = 0; i < 5000; i++) {
            const v = Math.random();
            hCtx.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.45)' : 'rgba(0,0,0,0.35)';
            const s = Math.random() * 3 + 1;
            hCtx.fillRect(Math.random() * res, Math.random() * res, s, s);
        }
        hCtx.lineWidth = 2;
        for (const dir of [1, -1]) {
            hCtx.strokeStyle = dir > 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
            for (let i = -res; i < res * 2; i += 22) {
                hCtx.beginPath();
                hCtx.moveTo(i, dir > 0 ? 0 : res);
                hCtx.lineTo(i + res, dir > 0 ? res : 0);
                hCtx.stroke();
            }
        }
    } else if (type === 'bamboo') {
        //  + 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        const bW = 18;
        for (let x = 0; x < res; x += bW) {
            const grad = hCtx.createLinearGradient(x, 0, x + bW, 0);
            grad.addColorStop(0, 'rgba(50,50,50,0.55)');
            grad.addColorStop(0.5, 'rgba(210,210,210,0.70)');
            grad.addColorStop(1, 'rgba(50,50,50,0.55)');
            hCtx.fillStyle = grad;
            hCtx.fillRect(x, 0, bW, res);
        }
        hCtx.fillStyle = 'rgba(0,0,0,0.35)';
        for (let y = 0; y < res; y += 64) hCtx.fillRect(0, y, res, 3);
        hCtx.strokeStyle = 'rgba(0,0,0,0.10)';
        hCtx.lineWidth = 1;
        for (let i = 0; i < 400; i++) {
            hCtx.beginPath();
            const x = Math.random() * res, y = Math.random() * res;
            hCtx.moveTo(x, y); hCtx.lineTo(x, y + Math.random() * 12 + 4);
            hCtx.stroke();
        }
    } else if (type === 'aluminium') {
        // ?
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.lineCap = 'round';
        for (let i = 0; i < 900; i++) {
            const x = Math.random() * res, y = Math.random() * res;
            const len = Math.random() * 26 + 6;
            const ang = Math.random() * Math.PI * 2;
            hCtx.lineWidth = Math.random() * 1.6 + 0.4;
            hCtx.strokeStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.35)';
            hCtx.beginPath();
            hCtx.moveTo(x, y);
            hCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
            hCtx.stroke();
        }
    } else if (type === 'cork') {
        // 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        for (let i = 0; i < 6000; i++) {
            const x = Math.random() * res, y = Math.random() * res;
            const r = Math.random() * 2.6 + 0.6;
            hCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.38)' : 'rgba(0,0,0,0.38)';
            hCtx.beginPath(); hCtx.arc(x, y, r, 0, Math.PI * 2); hCtx.fill();
        }
    } else if (type === 'devore') {
        // 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        for (let i = 0; i < 90; i++) {
            const x = Math.random() * res, y = Math.random() * res;
            const r = Math.random() * res * 0.16 + 12;
            const grad = hCtx.createRadialGradient(x, y, 0, x, y, r);
            grad.addColorStop(0, Math.random() > 0.5 ? 'rgba(255,255,255,0.65)' : 'rgba(0,0,0,0.55)');
            grad.addColorStop(1, 'rgba(128,128,128,0)');
            hCtx.fillStyle = grad;
            hCtx.beginPath(); hCtx.arc(x, y, r, 0, Math.PI * 2); hCtx.fill();
        }
        hCtx.strokeStyle = 'rgba(255,255,255,0.10)';
        hCtx.lineWidth = 1;
        for (let i = 0; i < res; i += 3) {
            hCtx.beginPath(); hCtx.moveTo(i, 0); hCtx.lineTo(i, res); hCtx.stroke();
        }
    } else if (type === 'perforated') {
        // 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        const pHoleStep = res / 12;
        for (let row = 0; row < 13; row++) {
            for (let col = 0; col < 13; col++) {
                const cx = col * pHoleStep + (row % 2 ? pHoleStep * 0.5 : 0);
                const cy = row * pHoleStep;
                const r = pHoleStep * 0.26;
                const grad = hCtx.createRadialGradient(cx, cy, 0, cx, cy, r * 1.6);
                grad.addColorStop(0, 'rgba(0,0,0,0.95)');
                grad.addColorStop(0.7, 'rgba(20,20,20,0.75)');
                grad.addColorStop(1, 'rgba(128,128,128,0)');
                hCtx.fillStyle = grad;
                hCtx.beginPath(); hCtx.arc(cx, cy, r * 1.6, 0, Math.PI * 2); hCtx.fill();
            }
        }
    } else if (type === 'banner_mesh') {
        // 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.lineWidth = 3;
        for (const [col, stepW] of [['rgba(255,255,255,0.28)', 10], ['rgba(0,0,0,0.18)', 10]]) {
            hCtx.strokeStyle = col;
            for (let i = 0; i < res; i += stepW) {
                hCtx.beginPath(); hCtx.moveTo(i, 0); hCtx.lineTo(i, res); hCtx.stroke();
                hCtx.beginPath(); hCtx.moveTo(0, i); hCtx.lineTo(res, i); hCtx.stroke();
            }
        }
        for (let i = 0; i < 3000; i++) {
            hCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.30)' : 'rgba(0,0,0,0.26)';
            hCtx.fillRect(Math.random() * res, Math.random() * res, 2, 2);
        }
    } else if (type === 'silk_habotai') {
        // ?
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.lineWidth = 1;
        hCtx.strokeStyle = 'rgba(255,255,255,0.09)';
        for (let i = 0; i < res; i += 3) {
            hCtx.beginPath(); hCtx.moveTo(i, 0); hCtx.lineTo(i, res); hCtx.stroke();
            hCtx.strokeStyle = 'rgba(0,0,0,0.06)';
            hCtx.beginPath(); hCtx.moveTo(0, i); hCtx.lineTo(res, i); hCtx.stroke();
            hCtx.strokeStyle = 'rgba(255,255,255,0.09)';
        }
        for (let i = 0; i < 800; i++) {
            hCtx.fillStyle = 'rgba(255,255,255,0.06)';
            hCtx.fillRect(Math.random() * res, Math.random() * res, 2, 2);
        }
    } else if (type === 'fishnet') {
        //  + 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.lineWidth = 5;
        hCtx.strokeStyle = 'rgba(255,255,255,0.55)';
        for (let i = -res; i < res * 2; i += 26) {
            hCtx.beginPath(); hCtx.moveTo(i, 0); hCtx.lineTo(i + res, res); hCtx.stroke();
            hCtx.beginPath(); hCtx.moveTo(i, res); hCtx.lineTo(i + res, 0); hCtx.stroke();
        }
        hCtx.strokeStyle = 'rgba(0,0,0,0.45)';
        hCtx.lineWidth = 2;
        for (let i = -res; i < res * 2; i += 26) {
            hCtx.beginPath(); hCtx.moveTo(i + 3, 0); hCtx.lineTo(i + res + 3, res); hCtx.stroke();
            hCtx.beginPath(); hCtx.moveTo(i - 3, res); hCtx.lineTo(i + res - 3, 0); hCtx.stroke();
        }
    } else if (type === 'tie_dye') {
        // 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        for (let i = 0; i < 26; i++) {
            const x = Math.random() * res, y = Math.random() * res;
            const r = Math.random() * res * 0.22 + 20;
            const grad = hCtx.createRadialGradient(x, y, 0, x, y, r);
            grad.addColorStop(0, Math.random() > 0.45 ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.45)');
            grad.addColorStop(1, 'rgba(128,128,128,0)');
            hCtx.fillStyle = grad;
            hCtx.beginPath(); hCtx.arc(x, y, r, 0, Math.PI * 2); hCtx.fill();
        }
    } else if (type === 'suede') {
        // ?
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        for (let i = 0; i < 18000; i++) {
            const x = Math.random() * res, y = Math.random() * res;
            const a = Math.random() * Math.PI * 2, len = Math.random() * 3 + 1;
            hCtx.strokeStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.18)';
            hCtx.lineWidth = 1;
            hCtx.beginPath(); hCtx.moveTo(x, y); hCtx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); hCtx.stroke();
        }
    } else if (type === 'mesh_fine') {
        // 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.strokeStyle = 'rgba(255,255,255,0.40)';
        hCtx.lineWidth = 1.6;
        for (let i = -res; i < res * 2; i += 9) {
            hCtx.beginPath(); hCtx.moveTo(i, 0); hCtx.lineTo(i + res, res); hCtx.stroke();
            hCtx.beginPath(); hCtx.moveTo(i, res); hCtx.lineTo(i + res, 0); hCtx.stroke();
        }
    } else if (type === 'cable_knit') {
        // 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        const cableW = res / 4;
        for (let c = 0; c < 4; c++) {
            const baseX = cableW * (c + 0.5);
            hCtx.strokeStyle = 'rgba(255,255,255,0.50)';
            hCtx.lineWidth = 11;
            for (let y = -40; y < res + 40; y += 9) {
                const sway = Math.sin((y / res) * Math.PI * 4) * 22;
                hCtx.beginPath();
                hCtx.moveTo(baseX + sway, y);
                hCtx.lineTo(baseX + Math.sin(((y + 9) / res) * Math.PI * 4) * 22, y + 9);
                hCtx.stroke();
            }
        }
    } else if (type === 'hook') {
        // 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.strokeStyle = 'rgba(255,255,255,0.42)';
        hCtx.lineWidth = 3;
        const hStep = 16;
        for (let row = 0; row < res / hStep + 1; row++) {
            for (let col = 0; col < res / hStep + 1; col++) {
                const cx = col * hStep, cy = row * hStep + (col % 2 ? hStep * 0.5 : 0);
                hCtx.beginPath(); hCtx.arc(cx, cy, hStep * 0.34, Math.PI * 0.9, Math.PI * 2.15); hCtx.stroke();
            }
        }
    } else if (type === 'glitter') {
        // ?
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        for (let i = 0; i < 12000; i++) {
            hCtx.fillStyle = Math.random() > 0.45 ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.50)';
            const s = Math.random() * 2.2 + 0.6;
            hCtx.beginPath(); hCtx.arc(Math.random() * res, Math.random() * res, s, 0, Math.PI * 2); hCtx.fill();
        }
    } else if (type === 'fleece') {
        // ?
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        for (let i = 0; i < 900; i++) {
            const x = Math.random() * res, y = Math.random() * res, r = Math.random() * 7 + 2;
            const grad = hCtx.createRadialGradient(x, y, 0, x, y, r);
            grad.addColorStop(0, Math.random() > 0.5 ? 'rgba(255,255,255,0.40)' : 'rgba(0,0,0,0.35)');
            grad.addColorStop(1, 'rgba(128,128,128,0)');
            hCtx.fillStyle = grad;
            hCtx.beginPath(); hCtx.arc(x, y, r, 0, Math.PI * 2); hCtx.fill();
        }
    } else if (type === 'habotai') {
        // 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.lineWidth = 1;
        for (let i = 0; i < res; i += 3) {
            hCtx.strokeStyle = 'rgba(255,255,255,0.09)';
            hCtx.beginPath(); hCtx.moveTo(i, 0); hCtx.lineTo(i, res); hCtx.stroke();
            hCtx.strokeStyle = 'rgba(0,0,0,0.06)';
            hCtx.beginPath(); hCtx.moveTo(0, i); hCtx.lineTo(res, i); hCtx.stroke();
        }
    } else if (type === 'brushed_metal') {
        // 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        for (let i = 0; i < 3000; i++) {
            const y = Math.random() * res, x = Math.random() * res;
            hCtx.strokeStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.30)' : 'rgba(0,0,0,0.26)';
            hCtx.lineWidth = 1;
            hCtx.beginPath(); hCtx.moveTo(x, y); hCtx.lineTo(x + 120, y + (Math.random() - 0.5) * 2); hCtx.stroke();
        }
    }

    const hData = hCtx.getImageData(0, 0, res, res).data;
    const nData = ctx.createImageData(res, res);
    const strength = 3.0;
    for(let y=0; y<res; y++) {
        for(let x=0; x<res; x++) {
            const idx = (y * res + x) * 4;
            const leftX = (x - 1 + res) % res;
            const rightX = (x + 1) % res;
            const upY = (y - 1 + res) % res;
            const downY = (y + 1) % res;
            const hL = hData[(y * res + leftX) * 4] / 255;
            const hR = hData[(y * res + rightX) * 4] / 255;
            const hU = hData[(upY * res + x) * 4] / 255;
            const hD = hData[(downY * res + x) * 4] / 255;
            const dx = (hR - hL) * strength;
            const dy = (hD - hU) * strength;
            const len = Math.sqrt(dx*dx + dy*dy + 1.0);
            const nx = dx / len;
            const ny = dy / len;
            const nz = 1.0 / len;
            nData.data[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
            nData.data[idx+1] = Math.floor((ny * 0.5 + 0.5) * 255);
            nData.data[idx+2] = Math.floor((nz * 0.5 + 0.5) * 255);
            nData.data[idx+3] = 255;
        }
    }
    ctx.putImageData(nData, 0, 0);

    const normalTex = new THREE.CanvasTexture(canvas);
    normalTex.wrapS = THREE.RepeatWrapping;
    normalTex.wrapT = THREE.RepeatWrapping;
    normalTex.anisotropy = maxAniso();
    if ('colorSpace' in normalTex) normalTex.colorSpace = THREE.LinearSRGBColorSpace;

    let alphaTex = null;
    if (type === 'mesh' || type === 'mesh_solid' || type === 'hex' || type === 'hex_solid') {
        const aCanvas = document.createElement('canvas');
        aCanvas.width = res; aCanvas.height = res;
        const aCtx = aCanvas.getContext('2d');
        aCtx.fillStyle = '#000000';
        aCtx.fillRect(0, 0, res, res);
        aCtx.strokeStyle = '#ffffff';
        aCtx.lineCap = 'round';
        aCtx.lineJoin = 'round';

        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.strokeStyle = '#ffffff';
        hCtx.lineCap = 'round';
        hCtx.lineJoin = 'round';

        if (type === 'mesh' || type === 'mesh_solid') {
            const gridCount = 6; 
            const cellSize = res / gridCount;
            const radius = cellSize * 0.25;
            const half = cellSize / 2;
            aCtx.lineWidth = step * 0.3; 
            hCtx.lineWidth = step * 0.3; 
            const drawRoundRect = (ctx, cx, cy, half, r) => {
                ctx.beginPath();
                ctx.moveTo(cx - half + r, cy - half);
                ctx.lineTo(cx + half - r, cy - half);
                ctx.quadraticCurveTo(cx + half, cy - half, cx + half, cy - half + r);
                ctx.lineTo(cx + half, cy + half - r);
                ctx.quadraticCurveTo(cx + half, cy + half, cx + half - r, cy + half);
                ctx.lineTo(cx - half + r, cy + half);
                ctx.quadraticCurveTo(cx - half, cy + half, cx - half, cy + half - r);
                ctx.lineTo(cx - half, cy - half + r);
                ctx.quadraticCurveTo(cx - half, cy - half, cx - half + r, cy - half);
                ctx.closePath();
                ctx.stroke();
            };
            for(let i=-1; i<=gridCount; i++) {
                for(let j=-1; j<=gridCount; j++) {
                    const cx = i * cellSize + cellSize / 2;
                    const cy = j * cellSize + cellSize / 2;
                    drawRoundRect(aCtx, cx, cy, half, radius);
                    drawRoundRect(hCtx, cx, cy, half, radius);
                }
            }
        } else if (type === 'hex' || type === 'hex_solid') {
            const cols = 14; 
            const w = res / cols;
            const r = w / Math.sqrt(3);
            const h = 1.5 * r;
            const stretchY = (res / 8) / (2 * h); 
            aCtx.save();
            hCtx.save();
            aCtx.scale(1, stretchY);
            hCtx.scale(1, stretchY);
            aCtx.lineWidth = w * 0.35 / stretchY;
            hCtx.lineWidth = w * 0.35 / stretchY;
            for (let row = -1; row <= 20; row++) {
                for (let col = -1; col <= cols; col++) {
                    const cx = col * w + (row % 2 === 0 ? 0 : w / 2);
                    const cy = row * h;
                    aCtx.beginPath();
                    hCtx.beginPath();
                    for (let k = 0; k < 6; k++) {
                        const angle = Math.PI / 180 * (60 * k - 30);
                        const px = cx + r * Math.cos(angle);
                        const py = cy + r * Math.sin(angle);
                        if (k === 0) {
                            aCtx.moveTo(px, py); hCtx.moveTo(px, py);
                        } else {
                            aCtx.lineTo(px, py); hCtx.lineTo(px, py);
                        }
                    }
                    aCtx.closePath(); aCtx.stroke();
                    hCtx.closePath(); hCtx.stroke();
                }
            }
            aCtx.restore();
            hCtx.restore();
        }

        const hData2 = hCtx.getImageData(0, 0, res, res).data;
        const nData2 = ctx.createImageData(res, res);
        for(let y=0; y<res; y++) {
            for(let x=0; x<res; x++) {
                const idx = (y * res + x) * 4;
                const leftX = (x - 1 + res) % res;
                const rightX = (x + 1) % res;
                const upY = (y - 1 + res) % res;
                const downY = (y + 1) % res;
                const hL = hData2[(y * res + leftX) * 4] / 255;
                const hR = hData2[(y * res + rightX) * 4] / 255;
                const hU = hData2[(upY * res + x) * 4] / 255;
                const hD = hData2[(downY * res + x) * 4] / 255;
                const dx = (hR - hL) * strength;
                const dy = (hD - hU) * strength;
                const len = Math.sqrt(dx*dx + dy*dy + 1.0);
                const nx = dx / len;
                const ny = dy / len;
                const nz = 1.0 / len;
                nData2.data[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
                nData2.data[idx+1] = Math.floor((ny * 0.5 + 0.5) * 255);
                nData2.data[idx+2] = Math.floor((nz * 0.5 + 0.5) * 255);
                nData2.data[idx+3] = 255;
            }
        }
        ctx.putImageData(nData2, 0, 0);
        normalTex.needsUpdate = true;

        if (type !== 'mesh_solid' && type !== 'hex_solid') {
            alphaTex = new THREE.CanvasTexture(aCanvas);
            alphaTex.wrapS = THREE.RepeatWrapping;
            alphaTex.wrapT = THREE.RepeatWrapping;
            alphaTex.anisotropy = maxAniso();
        }
    }

    return { normalTex, alphaTex };
}

function createNoiseNormalMap(style) {
    const res = 512;
    const canvas = document.createElement('canvas');
    canvas.width = res; canvas.height = res;
    const hCtx = canvas.getContext('2d');

    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, res, res);

    if (style === 'sand') {
        const imgData = hCtx.createImageData(res, res);
        for (let i = 0; i < imgData.data.length; i += 4) {
            const v = Math.random() * 255;
            imgData.data[i] = v; imgData.data[i+1] = v; imgData.data[i+2] = v; imgData.data[i+3] = 255;
        }
        hCtx.putImageData(imgData, 0, 0);
    } else if (style === 'fiber') {
        hCtx.lineWidth = 1;
        for(let i=0; i<res*4; i++) {
            const x = Math.random() * res;
            const y = Math.random() * res;
            const len = Math.random() * 20 + 5;
            const ang = (Math.random() - 0.5) * 0.2;
            const dx = Math.cos(ang)*len;
            const dy = Math.sin(ang)*len;
            const col = `rgba(255,255,255,${Math.random()*0.5})`;
            for(let ox=-1; ox<=1; ox++) {
                for(let oy=-1; oy<=1; oy++) {
                    const px = x + ox * res;
                    const py = y + oy * res;
                    if (px+dx > 0 && px < res && py+dy > 0 && py < res) {
                        hCtx.strokeStyle = col;
                        hCtx.beginPath();
                        hCtx.moveTo(px, py);
                        hCtx.lineTo(px + dx, py + dy);
                        hCtx.stroke();
                    }
                }
            }
        }
    } else if (style === 'cloud') {
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        for(let i=0; i<60; i++) {
            const x = Math.random() * res;
            const y = Math.random() * res;
            const r = Math.random() * (res/5) + (res/10);
            const isHigh = Math.random() > 0.5;
            for(let ox=-1; ox<=1; ox++) {
                for(let oy=-1; oy<=1; oy++) {
                    const px = x + ox * res;
                    const py = y + oy * res;
                    if (px + r > 0 && px - r < res && py + r > 0 && py - r < res) {
                        const grad = hCtx.createRadialGradient(px, py, 0, px, py, r);
                        if (isHigh) {
                            grad.addColorStop(0, "rgba(255,255,255,1.0)");
                            grad.addColorStop(0.5, "rgba(255,255,255,0.5)");
                        } else {
                            grad.addColorStop(0, "rgba(0,0,0,0.8)");
                            grad.addColorStop(0.5, "rgba(0,0,0,0.4)");
                        }
                        grad.addColorStop(1, "rgba(128,128,128,0)");
                        hCtx.fillStyle = grad;
                        hCtx.beginPath(); hCtx.arc(px, py, r, 0, Math.PI*2); hCtx.fill();
                    }
                }
            }
        }
    } else if (style === 'crack') {
        hCtx.fillStyle = '#ffffff';
        hCtx.fillRect(0, 0, res, res);
        hCtx.strokeStyle = '#000000';
        hCtx.lineCap = 'round';
        hCtx.lineJoin = 'round';
        for(let i=0; i<40; i++) {
            hCtx.lineWidth = Math.random() * 2 + 0.5;
            let x = Math.random() * res;
            let y = Math.random() * res;
            const segments = [];
            segments.push({x, y});
            const segCount = Math.floor(Math.random() * 5) + 3;
            for(let j=0; j<segCount; j++) {
                x += (Math.random() - 0.5) * res * 0.3;
                y += (Math.random() - 0.5) * res * 0.3;
                segments.push({x, y});
            }
            for(let ox=-1; ox<=1; ox++) {
                for(let oy=-1; oy<=1; oy++) {
                    hCtx.beginPath();
                    hCtx.moveTo(segments[0].x + ox*res, segments[0].y + oy*res);
                    for(let j=1; j<segments.length; j++) {
                        hCtx.lineTo(segments[j].x + ox*res, segments[j].y + oy*res);
                    }
                    hCtx.stroke();
                }
            }
        }
    } else if (style === 'ripple') {
        const imgData = hCtx.createImageData(res, res);
        for (let y = 0; y < res; y++) {
            for (let x = 0; x < res; x++) {
                const idx = (y * res + x) * 4;
                const dist = Math.sqrt((x - res/2)**2 + (y - res/2)**2);
                const v = (Math.sin(dist * 0.2) * 0.5 + 0.5) * 255;
                imgData.data[idx] = v; imgData.data[idx+1] = v; imgData.data[idx+2] = v; imgData.data[idx+3] = 255;
            }
        }
        hCtx.putImageData(imgData, 0, 0);
    } else if (style === 'cellular') {
        const numCells = 80;
        const points = [];
        for(let i=0; i<numCells; i++) {
            points.push({x: Math.random()*res, y: Math.random()*res});
        }
        const imgData = hCtx.createImageData(res, res);
        for (let y = 0; y < res; y++) {
            for (let x = 0; x < res; x++) {
                const idx = (y * res + x) * 4;
                let minDist = res;
                for(const p of points) {
                    for(let ox=-1; ox<=1; ox++) {
                        for(let oy=-1; oy<=1; oy++) {
                            const dx = x - (p.x + ox*res);
                            const dy = y - (p.y + oy*res);
                            const d = Math.hypot(dx, dy);
                            if (d < minDist) minDist = d;
                        }
                    }
                }
                const v = Math.max(0, 255 - minDist * 6); 
                imgData.data[idx] = v; imgData.data[idx+1] = v; imgData.data[idx+2] = v; imgData.data[idx+3] = 255;
            }
        }
        hCtx.putImageData(imgData, 0, 0);
    } else if (style === 'wood') {
        const imgData = hCtx.createImageData(res, res);
        for (let y = 0; y < res; y++) {
            for (let x = 0; x < res; x++) {
                const idx = (y * res + x) * 4;
                const noise = Math.sin(x * 0.1) * 2 + Math.sin(y * 0.1) * 2;
                const v = (Math.sin((x + noise) * 0.15) * 0.5 + 0.5) * 255;
                imgData.data[idx] = v; imgData.data[idx+1] = v; imgData.data[idx+2] = v; imgData.data[idx+3] = 255;
            }
        }
        hCtx.putImageData(imgData, 0, 0);
    } else if (style === 'marble') {
        const imgData = hCtx.createImageData(res, res);
        for (let y = 0; y < res; y++) {
            for (let x = 0; x < res; x++) {
                const idx = (y * res + x) * 4;
                const turbulence = Math.sin(x * 0.05) * 50 + Math.sin(y * 0.05) * 50;
                const v = (Math.sin((x + y + turbulence) * 0.1) * 0.5 + 0.5) * 255;
                imgData.data[idx] = v; imgData.data[idx+1] = v; imgData.data[idx+2] = v; imgData.data[idx+3] = 255;
            }
        }
        hCtx.putImageData(imgData, 0, 0);
    } else if (style === 'rusty') {
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        for(let i=0; i<200; i++) {
            const x = Math.random() * res;
            const y = Math.random() * res;
            const r = Math.random() * 20 + 5;
            const isDark = Math.random() > 0.5;
            for(let ox=-1; ox<=1; ox++) {
                for(let oy=-1; oy<=1; oy++) {
                    const px = x + ox * res;
                    const py = y + oy * res;
                    if (px + r > 0 && px - r < res && py + r > 0 && py - r < res) {
                        const grad = hCtx.createRadialGradient(px, py, 0, px, py, r);
                        grad.addColorStop(0, isDark ? "rgba(0,0,0,0.6)" : "rgba(255,255,255,0.6)");
                        grad.addColorStop(1, "rgba(128,128,128,0)");
                        hCtx.fillStyle = grad;
                        hCtx.beginPath(); hCtx.arc(px, py, r, 0, Math.PI*2); hCtx.fill();
                    }
                }
            }
        }
    } else if (style === 'weaveNode') {
        const imgData = hCtx.createImageData(res, res);
        for (let y = 0; y < res; y++) {
            for (let x = 0; x < res; x++) {
                const idx = (y * res + x) * 4;
                const v = (Math.sin(x * 0.2) * Math.sin(y * 0.2) * 0.5 + 0.5) * 255;
                imgData.data[idx] = v; imgData.data[idx+1] = v; imgData.data[idx+2] = v; imgData.data[idx+3] = 255;
            }
        }
        hCtx.putImageData(imgData, 0, 0);
    } else if (style === 'quilted') {
        hCtx.fillStyle = '#000000';
        hCtx.fillRect(0, 0, res, res);
        const gridCount = 4; 
        const cellSize = res / gridCount;
        for (let y = -1; y <= gridCount; y++) {
            for (let x = -1; x <= gridCount; x++) {
                const cx = x * cellSize + cellSize / 2;
                const cy = y * cellSize + cellSize / 2;
                hCtx.fillStyle = '#555555';
                const roundRect = (c, x, y, w, h, r) => {
                    c.beginPath();
                    c.moveTo(x + r, y);
                    c.lineTo(x + w - r, y);
                    c.quadraticCurveTo(x + w, y, x + w, y + r);
                    c.lineTo(x + w, y + h - r);
                    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
                    c.lineTo(x + r, y + h);
                    c.quadraticCurveTo(x, y + h, x, y + h - r);
                    c.lineTo(x, y + r);
                    c.quadraticCurveTo(x, y, x + r, y);
                    c.closePath();
                };
                roundRect(hCtx, x * cellSize + cellSize*0.05, y * cellSize + cellSize*0.05, cellSize*0.9, cellSize*0.9, cellSize*0.25);
                hCtx.fill();
                const grad = hCtx.createRadialGradient(cx, cy, 0, cx, cy, cellSize * 0.45);
                grad.addColorStop(0, "#ffffff");
                grad.addColorStop(1, "rgba(255,255,255,0)");
                hCtx.fillStyle = grad;
                hCtx.beginPath();
                hCtx.arc(cx, cy, cellSize * 0.45, 0, Math.PI * 2);
                hCtx.fill();
            }
        }
    } else if (style === 'velvet_pile') {
        // ?
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.lineCap = 'round';
        for (let i = 0; i < 24000; i++) {
            const x = Math.random() * res, y = Math.random() * res;
            const len = Math.random() * 4 + 1;
            const ang = Math.random() * Math.PI * 2;
            hCtx.strokeStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.22)';
            hCtx.lineWidth = 1;
            hCtx.beginPath();
            hCtx.moveTo(x, y);
            hCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
            hCtx.stroke();
        }
    } else if (style === 'corduroy' || style === 'corduroy_soft') {
        // ?
        const soft = style === 'corduroy_soft';
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        const cStep = soft ? 26 : 20;
        for (let x = 0; x < res; x += cStep) {
            const grad = hCtx.createLinearGradient(x, 0, x + cStep, 0);
            if (soft) {
                grad.addColorStop(0, 'rgba(150,150,150,0.9)');
                grad.addColorStop(0.5, 'rgba(205,205,205,1)');
                grad.addColorStop(1, 'rgba(150,150,150,0.9)');
            } else {
                grad.addColorStop(0, 'rgba(45,45,45,0.95)');
                grad.addColorStop(0.5, 'rgba(225,225,225,1)');
                grad.addColorStop(1, 'rgba(45,45,45,0.95)');
            }
            hCtx.fillStyle = grad;
            hCtx.fillRect(x, 0, cStep * 0.75, res);
        }
        hCtx.strokeStyle = 'rgba(0,0,0,0.10)';
        hCtx.lineWidth = 1;
        for (let y = 0; y < res; y += 9) {
            hCtx.beginPath(); hCtx.moveTo(0, y); hCtx.lineTo(res, y); hCtx.stroke();
        }
    } else if (style === 'mesh_fine') {
        // ?
        const MF = 26;
        const mfStep = res / MF;
        hCtx.fillStyle = '#8c8c8c';
        hCtx.fillRect(0, 0, res, res);
        for (let row = 0; row < MF; row++) {
            for (let col = 0; col < MF; col++) {
                const cx = (col + 0.5) * mfStep;
                const cy = (row + 0.5) * mfStep;
                // 
                const hole = hCtx.createRadialGradient(cx, cy, 0, cx, cy, mfStep * 0.42);
                hole.addColorStop(0, 'rgba(10,10,10,0.95)');
                hole.addColorStop(0.62, 'rgba(40,40,40,0.85)');
                hole.addColorStop(1, 'rgba(150,150,150,0.25)');
                hCtx.fillStyle = hole;
                hCtx.beginPath(); hCtx.arc(cx, cy, mfStep * 0.42, 0, Math.PI * 2); hCtx.fill();
            }
        }
        // ?
        hCtx.strokeStyle = 'rgba(255,255,255,0.55)';
        hCtx.lineWidth = mfStep * 0.30;
        hCtx.lineCap = 'round';
        for (let row = 0; row < MF; row++) {
            const y = row * mfStep;
            for (let col = 0; col < MF; col++) {
                const x = col * mfStep;
                if ((row + col) % 2 === 0) {
                    hCtx.beginPath(); hCtx.moveTo(x, y); hCtx.lineTo(x + mfStep * 0.5, y); hCtx.stroke();
                    hCtx.beginPath(); hCtx.moveTo(x + mfStep * 0.5, y); hCtx.lineTo(x + mfStep * 0.5, y + mfStep * 0.5); hCtx.stroke();
                } else {
                    hCtx.beginPath(); hCtx.moveTo(x, y + mfStep * 0.5); hCtx.lineTo(x + mfStep * 0.5, y + mfStep * 0.5); hCtx.stroke();
                    hCtx.beginPath(); hCtx.moveTo(x + mfStep * 0.5, y + mfStep * 0.5); hCtx.lineTo(x + mfStep, y + mfStep * 0.5); hCtx.stroke();
                }
            }
        }
    } else if (style === 'hook') {
        // ?
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        hCtx.strokeStyle = 'rgba(255,255,255,0.42)';
        hCtx.lineWidth = 3;
        const hStep = 16;
        for (let row = 0; row < res / hStep + 1; row++) {
            for (let col = 0; col < res / hStep + 1; col++) {
                const cx = col * hStep;
                const cy = row * hStep + (col % 2 ? hStep * 0.5 : 0);
                hCtx.beginPath();
                hCtx.arc(cx, cy, hStep * 0.34, Math.PI * 0.9, Math.PI * 2.15);
                hCtx.stroke();
            }
        }
    } else if (style === 'cable_knit') {
        // A/B ?
        const CK = 5;
        const ckW = res / CK;
        hCtx.fillStyle = '#7e7e7e';
        hCtx.fillRect(0, 0, res, res);
        hCtx.lineCap = 'round';
        hCtx.lineJoin = 'round';
        for (let c = 0; c < CK; c++) {
            const cx = ckW * (c + 0.5);
            const amp = ckW * 0.26;
            const period = res / 3.2;
            for (const [phase, lw, tone] of [[0, ckW * 0.30, 'rgba(200,200,200,0.95)'], [Math.PI, ckW * 0.30, 'rgba(255,255,255,0.95)']]) {
                hCtx.strokeStyle = tone;
                hCtx.lineWidth = lw;
                hCtx.beginPath();
                for (let y = -ckW; y <= res + ckW; y += 2) {
                    const x = cx + Math.sin((y / period) * Math.PI * 2 + phase) * amp;
                    if (y === -ckW) hCtx.moveTo(x, y); else hCtx.lineTo(x, y);
                }
                hCtx.stroke();
            }
            // 
            hCtx.strokeStyle = 'rgba(35,35,35,0.5)';
            hCtx.lineWidth = ckW * 0.14;
            hCtx.beginPath();
            for (let y = -ckW; y <= res + ckW; y += 2) {
                const x = cx + Math.sin((y / period) * Math.PI * 2 + Math.PI / 2) * amp * 0.5;
                if (y === -ckW) hCtx.moveTo(x, y); else hCtx.lineTo(x, y);
            }
            hCtx.stroke();
        }
    } else if (style === 'snake') {
        // ?
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        const sStep = res / 14;
        for (let row = -1; row < 15; row++) {
            for (let col = -1; col < 15; col++) {
                const cx = col * sStep + (row % 2 ? sStep * 0.5 : 0);
                const cy = row * sStep;
                const grad = hCtx.createRadialGradient(cx - sStep * 0.15, cy - sStep * 0.2, 0, cx, cy, sStep * 0.7);
                grad.addColorStop(0, 'rgba(255,255,255,0.75)');
                grad.addColorStop(0.6, 'rgba(160,160,160,0.35)');
                grad.addColorStop(1, 'rgba(20,20,20,0.60)');
                hCtx.fillStyle = grad;
                hCtx.beginPath();
                hCtx.ellipse(cx, cy, sStep * 0.62, sStep * 0.5, 0, 0, Math.PI * 2);
                hCtx.fill();
            }
        }
    } else if (style === 'leaves') {
        // 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        for (let i = 0; i < 70; i++) {
            const x = Math.random() * res, y = Math.random() * res;
            const len = Math.random() * 70 + 30;
            const ang = Math.random() * Math.PI;
            hCtx.save();
            hCtx.translate(x, y);
            hCtx.rotate(ang);
            const grad = hCtx.createLinearGradient(0, 0, len, 0);
            grad.addColorStop(0, 'rgba(255,255,255,0.60)');
            grad.addColorStop(1, 'rgba(60,60,60,0.30)');
            hCtx.fillStyle = grad;
            hCtx.beginPath();
            hCtx.ellipse(len / 2, 0, len / 2, len / 6, 0, 0, Math.PI * 2);
            hCtx.fill();
            hCtx.strokeStyle = 'rgba(0,0,0,0.25)';
            hCtx.lineWidth = 1.5;
            hCtx.beginPath(); hCtx.moveTo(0, 0); hCtx.lineTo(len, 0); hCtx.stroke();
            hCtx.restore();
        }
    } else if (style === 'camouflage') {
        // 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        const tones = ['rgba(120,120,120,0.85)', 'rgba(200,200,200,0.85)', 'rgba(60,60,60,0.85)', 'rgba(160,160,160,0.85)'];
        for (let i = 0; i < 60; i++) {
            hCtx.fillStyle = tones[i % tones.length];
            const x = Math.random() * res, y = Math.random() * res;
            hCtx.beginPath();
            const pts = 7;
            for (let k = 0; k < pts; k++) {
                const a = (k / pts) * Math.PI * 2;
                const r = Math.random() * 46 + 16;
                const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
                if (k === 0) hCtx.moveTo(px, py); else hCtx.lineTo(px, py);
            }
            hCtx.closePath();
            hCtx.fill();
        }
    } else if (style === 'rain_streak') {
        // ?
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        for (let i = 0; i < 1600; i++) {
            const x = Math.random() * res, y = Math.random() * res;
            const len = Math.random() * 40 + 8;
            hCtx.strokeStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.22)';
            hCtx.lineWidth = Math.random() * 1.4 + 0.4;
            hCtx.beginPath();
            hCtx.moveTo(x, y);
            hCtx.lineTo(x + len * 0.25, y + len);
            hCtx.stroke();
        }
    } else if (style === 'sandstone') {
        // ? 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        for (let y = 0; y < res; y += 3) {
            hCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)';
            hCtx.fillRect(0, y, res, 2);
        }
        for (let i = 0; i < 7000; i++) {
            hCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.24)';
            hCtx.fillRect(Math.random() * res, Math.random() * res, 2, 1);
        }
    } else if (style === 'crumple') {
        // ? 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        for (let i = 0; i < 46; i++) {
            let x = Math.random() * res, y = Math.random() * res;
            hCtx.lineWidth = Math.random() * 3 + 1;
            hCtx.strokeStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.45)';
            hCtx.beginPath();
            hCtx.moveTo(x, y);
            for (let s = 0; s < 6; s++) {
                x += (Math.random() - 0.5) * res * 0.35;
                y += (Math.random() - 0.5) * res * 0.35;
                hCtx.lineTo(x, y);
            }
            hCtx.stroke();
        }
    } else if (style === 'glitter') {
        // ?
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        for (let i = 0; i < 14000; i++) {
            const bright = Math.random() > 0.45;
            hCtx.fillStyle = bright ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.55)';
            const s = Math.random() * 2.2 + 0.6;
            hCtx.beginPath();
            hCtx.arc(Math.random() * res, Math.random() * res, s, 0, Math.PI * 2);
            hCtx.fill();
        }
    } else if (style === 'brushed_metal') {
        // ?
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        for (let i = 0; i < 3000; i++) {
            const y = Math.random() * res;
            const x = Math.random() * res;
            const len = Math.random() * 120 + 20;
            hCtx.strokeStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.30)' : 'rgba(0,0,0,0.26)';
            hCtx.lineWidth = 1;
            hCtx.beginPath(); hCtx.moveTo(x, y); hCtx.lineTo(x + len, y + (Math.random() - 0.5) * 2); hCtx.stroke();
        }
    } else if (style === 'honeycomb') {
        // ?
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        const hr = 18;
        hCtx.lineWidth = 3;
        hCtx.strokeStyle = 'rgba(255,255,255,0.55)';
        for (let row = 0; row < res / (hr * 1.5) + 2; row++) {
            for (let col = 0; col < res / (hr * 1.75) + 2; col++) {
                const cx = col * hr * 1.75 + (row % 2 ? hr * 0.875 : 0);
                const cy = row * hr * 1.5;
                hCtx.beginPath();
                for (let k = 0; k < 6; k++) {
                    const a = Math.PI / 3 * k;
                    const px = cx + hr * Math.cos(a), py = cy + hr * Math.sin(a);
                    if (k === 0) hCtx.moveTo(px, py); else hCtx.lineTo(px, py);
                }
                hCtx.closePath();
                hCtx.stroke();
            }
        }
    } else if (style === 'fleece') {
        // 
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, res, res);
        for (let i = 0; i < 900; i++) {
            const x = Math.random() * res, y = Math.random() * res;
            const r = Math.random() * 7 + 2;
            const grad = hCtx.createRadialGradient(x, y, 0, x, y, r);
            grad.addColorStop(0, Math.random() > 0.5 ? 'rgba(255,255,255,0.40)' : 'rgba(0,0,0,0.35)');
            grad.addColorStop(1, 'rgba(128,128,128,0)');
            hCtx.fillStyle = grad;
            hCtx.beginPath(); hCtx.arc(x, y, r, 0, Math.PI * 2); hCtx.fill();
        }
    }

    const hData = hCtx.getImageData(0, 0, res, res).data;
    const nData = hCtx.createImageData(res, res);
    const strength = 3.0;
    for(let y=0; y<res; y++) {
        for(let x=0; x<res; x++) {
            const idx = (y * res + x) * 4;
            const leftX = (x - 1 + res) % res;
            const rightX = (x + 1) % res;
            const upY = (y - 1 + res) % res;
            const downY = (y + 1) % res;
            const hL = hData[(y * res + leftX) * 4] / 255;
            const hR = hData[(y * res + rightX) * 4] / 255;
            const hU = hData[(upY * res + x) * 4] / 255;
            const hD = hData[(downY * res + x) * 4] / 255;
            const dx = (hR - hL) * strength;
            const dy = (hD - hU) * strength;
            const len = Math.sqrt(dx*dx + dy*dy + 1.0);
            const nx = dx / len;
            const ny = dy / len;
            const nz = 1.0 / len;
            nData.data[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
            nData.data[idx+1] = Math.floor((ny * 0.5 + 0.5) * 255);
            nData.data[idx+2] = Math.floor((nz * 0.5 + 0.5) * 255);
            nData.data[idx+3] = 255;
        }
    }
    hCtx.putImageData(nData, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (renderer) {
        tex.anisotropy = maxAniso();
    }
    if ('colorSpace' in tex) tex.colorSpace = THREE.LinearSRGBColorSpace;
    return tex;
}

function createWaterDropNormalMap(sizeMul = 1.0, densityMul = 1.0) {
    const res = 512;
    const canvas = document.createElement('canvas');
    canvas.width = res; canvas.height = res;
    const hCtx = canvas.getContext('2d');

    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, res, res);

    const baseCount = 150;
    const baseRMin = 10;
    const baseRMax = 26;

    const dropCount = Math.max(20, Math.min(800, Math.floor(baseCount * densityMul)));
    const rMin = Math.max(2, baseRMin * sizeMul);
    const rMax = Math.max(rMin + 1, baseRMax * sizeMul);

    for (let i = 0; i < dropCount; i++) {
        const x = Math.random() * res;
        const y = Math.random() * res;
        const r = Math.random() * (rMax - rMin) + rMin;
        for (let ox = -1; ox <= 1; ox++) {
            for (let oy = -1; oy <= 1; oy++) {
                const px = x + ox * res;
                const py = y + oy * res;
                if (px + r > 0 && px - r < res && py + r > 0 && py - r < res) {
                    const grad = hCtx.createRadialGradient(px - r * 0.25, py - r * 0.25, 0, px, py, r);
                    grad.addColorStop(0, '#ffffff');
                    grad.addColorStop(0.45, '#f0f0f0');
                    grad.addColorStop(0.8, '#b0b0b0');
                    grad.addColorStop(1, '#808080');
                    hCtx.fillStyle = grad;
                    hCtx.beginPath();
                    hCtx.arc(px, py, r, 0, Math.PI * 2);
                    hCtx.fill();
                }
            }
        }
    }

    const hData = hCtx.getImageData(0, 0, res, res).data;
    const nData = hCtx.createImageData(res, res);
    const strength = 3.5;
    for (let y = 0; y < res; y++) {
        for (let x = 0; x < res; x++) {
            const idx = (y * res + x) * 4;
            const leftX = (x - 1 + res) % res;
            const rightX = (x + 1) % res;
            const upY = (y - 1 + res) % res;
            const downY = (y + 1) % res;
            const hL = hData[(y * res + leftX) * 4] / 255;
            const hR = hData[(y * res + rightX) * 4] / 255;
            const hU = hData[(upY * res + x) * 4] / 255;
            const hD = hData[(downY * res + x) * 4] / 255;
            const dx = (hR - hL) * strength;
            const dy = (hD - hU) * strength;
            const len = Math.sqrt(dx * dx + dy * dy + 1.0);
            nData.data[idx]     = Math.floor((dx / len * 0.5 + 0.5) * 255);
            nData.data[idx + 1] = Math.floor((dy / len * 0.5 + 0.5) * 255);
            nData.data[idx + 2] = Math.floor((1.0 / len * 0.5 + 0.5) * 255);
            nData.data[idx + 3] = 255;
        }
    }
    hCtx.putImageData(nData, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (renderer) {
        tex.anisotropy = maxAniso();
    }
    if ('colorSpace' in tex) tex.colorSpace = THREE.LinearSRGBColorSpace;
    return tex;
}

function ensureDummyNormal() {
    if (dummyNormalTexture) return dummyNormalTexture;
    const c = document.createElement('canvas');
    c.width = 1; c.height = 1;
    const cx = c.getContext('2d');
    cx.fillStyle = '#808080';
    cx.fillRect(0, 0, 1, 1);
    dummyNormalTexture = new THREE.CanvasTexture(c);
    dummyNormalTexture.wrapS = THREE.RepeatWrapping;
    dummyNormalTexture.wrapT = THREE.RepeatWrapping;
    if ('colorSpace' in dummyNormalTexture) dummyNormalTexture.colorSpace = THREE.LinearSRGBColorSpace;
    return dummyNormalTexture;
}

function scheduleRegenerateWaterTexture() {
    if (waterTexRebuildTimer) clearTimeout(waterTexRebuildTimer);
    waterTexRebuildTimer = setTimeout(() => {
        waterTexRebuildTimer = null;
        if (!waterEnabled) return;
        if (waterDropNormalTexture) {
            waterDropNormalTexture.dispose();
        }
        waterDropNormalTexture = createWaterDropNormalMap(waterDropSize, waterDropDensity);
        if (clothMesh && lightEnabled) {
            switchClothMaterial();
        }
    }, 120);
}

function pourWater() {
    console.log("=== ?===");
    
    if (!cloth || !clothMesh) {
        console.error("");
        alert(window.I18N[window.currentLang].alert_no_cloth || "请先生成布料！");
        return;
    }
    
    if (!lightEnabled) {
        console.error("【泼水失败】未开启光影");
        alert(window.I18N[window.currentLang].alert_need_light || "");
        return;
    }

    console.log("【泼水成功】开始生成水珠纹理...");

    // ?.
    if (waterDropNormalTexture) {
        waterDropNormalTexture.dispose();
    }
    waterDropNormalTexture = createWaterDropNormalMap(waterDropSize, waterDropDensity);
    waterEnabled = true;

    const centers = [];
    const numCenters = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < numCenters; i++) {
        centers.push({
            x: (Math.random() - 0.5) * 1.5,
            y: (Math.random() - 0.5) * 1.5,
            r: Math.random() * 0.4 + 0.4
        });
    }

    let totalW = 0;
    for (let p of cloth.particles) {
        let maxWet = 0;
        for (let c of centers) {
            const d = Math.hypot(p.x - c.x, p.y - c.y);
            if (d < c.r) {
                const t = 1.0 - (d / c.r);
                const smoothT = t * t * (3 - 2 * t);
                maxWet = Math.max(maxWet, smoothT * waterMaxWetness);
            }
        }
        p.wetness = maxWet;
        totalW += p.wetness;
    }

    const arr = cloth.geometry.attributes.wetness.array;
    for (let i = 0; i < cloth.particles.length; i++) {
        arr[i] = cloth.particles[i].wetness / waterMaxWetness;
    }
    cloth.geometry.attributes.wetness.needsUpdate = true;

    clothWetness = totalW;
    const avgWet = (totalW / cloth.particles.length) / waterMaxWetness * 100;
    wetnessValueEl.textContent = avgWet.toFixed(1) + "%";
    lastWetnessPercent = avgWet;

    //  ??
    // ?
    if (window.ClothSFX && window.ClothSFX.splash) {
        window.ClothSFX.splash(Math.min(1, 0.35 + (avgWet / 100) * 1.4));
    }

    switchClothMaterial();
}

function updateWetness(dt) {
    if (!cloth || !clothMesh) return;
    let totalWet = 0;
    let anyWet = false;
    let totalSpeed = 0;
    for (let i = 0; i < cloth.particles.length; i++) {
        const p = cloth.particles[i];
        const vx = p.x - p.oldX;
        const vy = p.y - p.oldY;
        const vz = p.z - p.oldZ;
        totalSpeed += Math.sqrt(vx * vx + vy * vy + vz * vz);
    }
    const avgSpeed = totalSpeed / cloth.particles.length;
    const t = Math.max(0, Math.min(1, (avgSpeed - shakeSpeedThreshold) / shakeSpeedRange));
    const smoothT = t * t * (3 - 2 * t);

    const evapBase = evaporationSpeed * dt;
    const evapShake = smoothT * shakeDryingFactor * dt;
    const totalEvap = evapBase + evapShake;

    for (let p of cloth.particles) {
        if (p.wetness > 0) {
            p.wetness = Math.max(0, p.wetness - totalEvap);
            anyWet = true;
        }
        totalWet += p.wetness;
    }

    if (anyWet || clothWetness > 0) {
        clothWetness = totalWet;
        const arr = cloth.geometry.attributes.wetness.array;
        for (let i = 0; i < cloth.particles.length; i++) {
            arr[i] = cloth.particles[i].wetness / waterMaxWetness;
        }
        cloth.geometry.attributes.wetness.needsUpdate = true;

        const percent = Math.round((totalWet / cloth.particles.length) / waterMaxWetness * 1000) / 10;
        if (percent !== lastWetnessPercent) {
            wetnessValueEl.textContent = percent.toFixed(1) + "%";
            lastWetnessPercent = percent;
        }
    }
}

function updatePbrTextures() {
    if (pbrBaseNormalTexture && pbrBaseNormalTexture !== pbrCustomNormalTexture) {
        pbrBaseNormalTexture.dispose();
    }
    if (pbrNoiseNormalTexture) {
        pbrNoiseNormalTexture.dispose();
    }
    if (pbrAlphaTexture) {
        pbrAlphaTexture.dispose();
    }
    pbrBaseNormalTexture = null;
    pbrNoiseNormalTexture = null;
    pbrAlphaTexture = null;

    if (pbrCustomNormalTexture) {
        pbrBaseNormalTexture = pbrCustomNormalTexture;
    } else if (currentPbrType === "none" && !pbrNoiseEnabled) {
        // Both empty
    } else if (currentPbrType !== "none") {
        const result = createProceduralNormalMap(currentPbrType);
        pbrBaseNormalTexture = result.normalTex;
        pbrAlphaTexture = result.alphaTex;
    }

    if (pbrNoiseEnabled) {
        pbrNoiseNormalTexture = createNoiseNormalMap(pbrNoiseStyle);
    }

    if (!pbrBaseNormalTexture && pbrNoiseNormalTexture) {
        const dummyCanvas = document.createElement('canvas');
        dummyCanvas.width = 1; dummyCanvas.height = 1;
        const dCtx = dummyCanvas.getContext('2d');
        dCtx.fillStyle = '#808080';
        dCtx.fillRect(0, 0, 1, 1);
        pbrBaseNormalTexture = new THREE.CanvasTexture(dummyCanvas);
        pbrBaseNormalTexture.wrapS = THREE.RepeatWrapping;
        pbrBaseNormalTexture.wrapT = THREE.RepeatWrapping;
    }
    applyPbrRepeat();
}

function applyPbrRepeat() {
    const baseRepeat = Math.max(0.1, pbrTexSize);
    const noiseRepeat = Math.max(0.1, pbrNoiseSize);
    
    if (pbrBaseNormalTexture) {
        //  
        if (pbrBaseNormalTexture === pbrCustomNormalTexture) {
            pbrBaseNormalTexture.repeat.set(baseRepeat, baseRepeat);
        } else {
            //  imgAspect 
            let baseRepX = baseRepeat, baseRepY = baseRepeat;
            if (imgAspect >= 1) {
                baseRepX = baseRepeat * imgAspect;
            } else {
                baseRepY = baseRepeat / imgAspect;
            }
            pbrBaseNormalTexture.repeat.set(baseRepX, baseRepY);
        }
    }
    
    if (pbrNoiseNormalTexture) {
        let noiseRepX = noiseRepeat, noiseRepY = noiseRepeat;
        if (imgAspect >= 1) {
            noiseRepX = noiseRepeat * imgAspect;
        } else {
            noiseRepY = noiseRepeat / imgAspect;
        }
        pbrNoiseNormalTexture.repeat.set(noiseRepX, noiseRepY);
    }
    
    if (pbrAlphaTexture) {
        let alphaRepX = baseRepeat, alphaRepY = baseRepeat;
        if (imgAspect >= 1) {
            alphaRepX = baseRepeat * imgAspect;
        } else {
            alphaRepY = baseRepeat / imgAspect;
        }
        pbrAlphaTexture.repeat.set(alphaRepX, alphaRepY);
    }
    
    if (activeShaderRef) {
        if (pbrBaseNormalTexture && activeShaderRef.uniforms.uNormalRepeat) {
            activeShaderRef.uniforms.uNormalRepeat.value.copy(pbrBaseNormalTexture.repeat);
        }
        if (pbrNoiseNormalTexture && activeShaderRef.uniforms.uNoiseRepeat) {
            activeShaderRef.uniforms.uNoiseRepeat.value.copy(pbrNoiseNormalTexture.repeat);
        }
    }
    if (clothMesh) switchClothMaterial();
    if (thicknessEnabled) updateThicknessMesh();
}

pbrTextureSelect.onchange = () => {
    currentPbrType = pbrTextureSelect.value;
    if (pbrCustomNormalTexture) {
        pbrCustomNormalTexture.dispose();
        pbrCustomNormalTexture = null;
        customNormalCtrl.style.display = "none";
        customNormalInput.value = "";
    }
    const showSizeCtrl = (currentPbrType !== "none" || pbrNoiseEnabled || pbrCustomNormalTexture);
    pbrTexSizeCtrl.style.display = showSizeCtrl ? "grid" : "none";
    pbrNormalScaleCtrl.style.display = showSizeCtrl ? "grid" : "none";
    if (currentPbrType !== "none" && !lightEnabled) {
        toggleLight.checked = true;
        toggleLight.dispatchEvent(new Event('change'));
    }
    updatePbrTextures();
};

togglePbrNoise.onchange = () => {
    pbrNoiseEnabled = togglePbrNoise.checked;
    pbrNoiseCtrl.style.display = pbrNoiseEnabled ? "grid" : "none";
    pbrNoiseIntensityCtrl.style.display = pbrNoiseEnabled ? "grid" : "none";
    pbrNoiseSizeCtrl.style.display = pbrNoiseEnabled ? "grid" : "none";
    const showSizeCtrl = (currentPbrType !== "none" || pbrNoiseEnabled || pbrCustomNormalTexture);
    pbrTexSizeCtrl.style.display = showSizeCtrl ? "grid" : "none";
    pbrNormalScaleCtrl.style.display = showSizeCtrl ? "grid" : "none";
    if (pbrNoiseEnabled && !lightEnabled) {
        toggleLight.checked = true;
        toggleLight.dispatchEvent(new Event('change'));
    }
    updatePbrTextures();
};

pbrNoiseStyleSelect.onchange = () => {
    pbrNoiseStyle = pbrNoiseStyleSelect.value;
    if (pbrNoiseEnabled) updatePbrTextures();
};

let userCustomNormals = []; //  { id, name, texture }

const customNormalSelect = document.getElementById("customNormalSelect");
const btnDeleteCustomNormal = document.getElementById("btnDeleteCustomNormal");

customNormalInput.onchange = (e) => {
    const file = e.target.files[0];
    if (!file || !file.type.startsWith('image/')) return;
    const img = new Image();
    img.onload = () => {
        const tex = new THREE.Texture(img);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = maxAniso();
        if ('colorSpace' in tex) tex.colorSpace = THREE.LinearSRGBColorSpace;
        tex.needsUpdate = true;
        
        const id = 'normal_' + Date.now();
        userCustomNormals.push({ id, name: file.name.replace(/\.[^/.]+$/, ""), texture: tex });
        updateCustomNormalUI();
        
        // 
        if (customNormalSelect) customNormalSelect.value = id;
        applySelectedNormalTexture(id);
        
        URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(file);
};

function updateCustomNormalUI() {
    if (!customNormalSelect) return;
    if (userCustomNormals.length === 0) {
        customNormalSelect.innerHTML = `<option value="" disabled selected>?/option>`;
        return;
    }
    customNormalSelect.innerHTML = userCustomNormals.map(n => 
        `<option value="${n.id}">?${n.name}</option>`
    ).join('');
}

if (customNormalSelect) {
    customNormalSelect.onchange = () => {
        applySelectedNormalTexture(customNormalSelect.value);
    };
}

function applySelectedNormalTexture(id) {
    if (pbrCustomNormalTexture) {
        pbrCustomNormalTexture.dispose();
        pbrCustomNormalTexture = null;
    }
    
    if (id) {
        const target = userCustomNormals.find(n => n.id === id);
        if (target) {
            pbrCustomNormalTexture = target.texture;
            pbrCustomNormalTexture.needsUpdate = true;
            
            customNormalCtrl.style.display = "flex";
            pbrTextureSelect.value = "none";
            currentPbrType = "none";
            
            const showSizeCtrl = (pbrNoiseEnabled || pbrCustomNormalTexture);
            pbrTexSizeCtrl.style.display = showSizeCtrl ? "grid" : "none";
            pbrNormalScaleCtrl.style.display = showSizeCtrl ? "grid" : "none";
            
            if (!lightEnabled) {
                toggleLight.checked = true;
                toggleLight.dispatchEvent(new Event('change'));
            }
            updatePbrTextures();
        }
    } else {
        customNormalCtrl.style.display = "none";
        updatePbrTextures();
    }
}

if (btnDeleteCustomNormal) {
    btnDeleteCustomNormal.onclick = () => {
        const targetId = customNormalSelect.value;
        if (!targetId) return;
        if (!confirm("确定删除该法线贴图吗？")) return;
        
        const target = userCustomNormals.find(n => n.id === targetId);
        if (target && target.texture) target.texture.dispose();
        
        userCustomNormals = userCustomNormals.filter(n => n.id !== targetId);
        updateCustomNormalUI();
        
        // 
        if (pbrCustomNormalTexture === (target && target.texture)) {
            clearCustomNormalBtn.onclick(); // 
        }
    };
}

// clearCustomNormalBtn.onclick?
clearCustomNormalBtn.onclick = () => {
    if (pbrCustomNormalTexture) pbrCustomNormalTexture.dispose();
    pbrCustomNormalTexture = null;
    customNormalCtrl.style.display = "none";
    customNormalInput.value = "";
    if (customNormalSelect) customNormalSelect.value = "";
    
    const showSizeCtrl = (currentPbrType !== "none" || pbrNoiseEnabled);
    pbrTexSizeCtrl.style.display = showSizeCtrl ? "grid" : "none";
    pbrNormalScaleCtrl.style.display = showSizeCtrl ? "grid" : "none";
    updatePbrTextures();
};

function applyMaterialProps() {
    const applyPhysProps = (m) => {
        if ("transmission" in m) m.transmission = clothTransmission;
        if ("clearcoat" in m) m.clearcoat = clothClearcoat;
        if ("ior" in m) m.ior = clothIor;
        if ("thickness" in m) m.thickness = clothThickness;
        if ("attenuationDistance" in m) m.attenuationDistance = clothAttenuation === 0 ? Infinity : clothAttenuation;
        if ("attenuationColor" in m) m.attenuationColor.set(clothAttenuationColor);
        if ("iridescence" in m) m.iridescence = clothIridescence;
        if ("iridescenceIOR" in m) m.iridescenceIOR = clothIridescenceIor;
        if ("sheen" in m) m.sheen = clothSheen;
        if ("sheenColor" in m) m.sheenColor.set(clothSheenColor);
        if ("sheenRoughness" in m) m.sheenRoughness = clothSheenRoughness;

        //  WebGPU ?  /  /  / ?
        if ("anisotropy" in m) m.anisotropy = clothAnisotropy;
        if ("anisotropyRotation" in m) m.anisotropyRotation = clothAnisotropyRotation;
        if ("dispersion" in m) m.dispersion = clothDispersion;
        if ("specularIntensity" in m) m.specularIntensity = clothSpecularIntensity;
        if ("specularColor" in m) m.specularColor.set(clothSpecularColor);
        if ("iridescenceThicknessMinimum" in m) m.iridescenceThicknessMinimum = clothIridescenceThicknessMin;
        if ("iridescenceThicknessMaximum" in m) m.iridescenceThicknessMaximum = clothIridescenceThicknessMax;
        if ("retroreflectivity" in m) m.retroreflectivity = clothRetroreflectivity;
        
        // 
        if (clothTransmission > 0) {
            m.transparent = true;
            m.depthWrite = false;
        }
    };
    const rough = parseFloat(roughnessSlider.value);
    const metal = parseFloat(metalnessSlider.value);
    const applyToMat = (m) => {
        if ("roughness" in m) m.roughness = rough;
        if ("metalness" in m) m.metalness = metal;
        m.opacity = clothOpacity;
        if (pbrAlphaTexture) {
            m.transparent = true;
            m.alphaTest = 0.5;
            m.depthWrite = false;
            m.alphaMap = pbrAlphaTexture;
            m.opacity = Math.max(clothOpacity, 0.15);
        } else {
            m.transparent = clothOpacity < 1.0;
            m.alphaTest = 0;
            m.depthWrite = clothOpacity >= 1.0;
            m.alphaMap = null;
        }
        if (m.isMeshStandardMaterial || m.isMeshToonMaterial) {
            let baseNormal = pbrBaseNormalTexture;
            if (!baseNormal && waterEnabled) {
                baseNormal = ensureDummyNormal();
            }
            m.normalMap = baseNormal;
            if (baseNormal) m.normalScale.set(pbrNormalScale, pbrNormalScale);
        } else {
            m.normalMap = null;
        }
        m.needsUpdate = true;
    };
    if (clothMesh && clothMesh.material) applyToMat(clothMesh.material);
    if (thicknessMat) applyToMat(thicknessMat);
    if (outlineMat) {
        outlineMat.opacity = clothOpacity;
        outlineMat.transparent = clothOpacity < 1.0;
        outlineMat.depthWrite = clothOpacity >= 1.0;
        outlineMat.needsUpdate = true;
    }
}

toggleFlat.onchange = () => {
    flatShadingEnabled = toggleFlat.checked;
    materialPresetSelect.value = "custom";
    if (clothMesh) switchClothMaterial();
    if (thicknessMat) {
        thicknessMat.flatShading = flatShadingEnabled;
        thicknessMat.needsUpdate = true;
    }
};

function updateOutlineMesh() {
    if (!clothMesh || !cloth || !outlineEnabled) {
        if (outlineMesh) {
            detachFromScene(outlineMesh);
            outlineMesh.geometry.dispose();
            outlineMat.dispose();
            outlineMesh = null;
            outlineMat = null;
        }
        return;
    }
    const thick = parseFloat(outlineThickSlider.value);
    if (!outlineMesh) {
        outlineMat = new THREE.MeshBasicNodeMaterial({
            color: outlineColorInput.value,
            // 
            side: THREE.BackSide,
            transparent: clothOpacity < 1.0,
            opacity: clothOpacity,
            depthWrite: false,
            depthTest: true
        });
        outlineMesh = new THREE.Mesh(clothMesh.geometry, outlineMat);
        outlineMesh.frustumCulled = false;
        outlineMesh.renderOrder = 2;       // 
        outlineMesh.castShadow = shadowEnabled;
        (sceneHolder || scene).add(outlineMesh);
    }
    const srcPos = clothMesh.geometry.attributes.position;
    //   undefined
    if (!clothMesh.geometry.attributes.normal) clothMesh.geometry.computeVertexNormals();
    const nor = clothMesh.geometry.attributes.normal;
    let dst = outlineMesh.geometry.attributes.position;
    if (!dst || dst.count !== srcPos.count) {
        outlineMesh.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(srcPos.array.length), 3));
        dst = outlineMesh.geometry.attributes.position;
    }
    const sArr = srcPos.array, nArr = nor.array, dArr = dst.array;
    for (let i = 0; i < sArr.length; i++) {
        dArr[i] = sArr[i] + nArr[i] * thick;
    }
    dst.needsUpdate = true;
    outlineMat.color.set(outlineColorInput.value);
}

function updateThicknessMesh() {
    if (!clothMesh || !cloth || !thicknessEnabled) {
        if (thicknessMesh) {
            detachFromScene(thicknessMesh);
            if (thicknessMat) thicknessMat.dispose();
            thicknessMesh = null; thicknessMat = null;
        }
        return;
    }
    if (!thicknessMesh) {
        thicknessMesh = new THREE.Mesh(cloth.thicknessGeometry, null);
        thicknessMesh.frustumCulled = false;
        //  ?**?
        // renderOrder = -1?**
        //  ??
        // ?
        thicknessMesh.renderOrder = 1;
        thicknessMesh.castShadow = shadowEnabled;
        (sceneHolder || scene).add(thicknessMesh);
    }
    if (thicknessMat) thicknessMat.dispose();
    const useTex = thicknessTexEnabled && textureEnabled && imageTexture;
    const isTrans = clothOpacity < 1.0;
    const depthW = false;          // /?
    if (lightEnabled) {
        thicknessMat = new THREE.MeshStandardNodeMaterial({
            color: useTex ? 0xffffff : thicknessColorInput.value,
            map: useTex ? imageTexture : null,
            side: THREE.DoubleSide,          // ?
            roughness: parseFloat(roughnessSlider.value),
            metalness: parseFloat(metalnessSlider.value),
            flatShading: flatShadingEnabled,
            envMapIntensity: 0.3,
            transparent: isTrans,
            opacity: pbrAlphaTexture ? Math.max(clothOpacity, 0.15) : clothOpacity,
            depthWrite: depthW,
            depthTest: true,
            normalMap: pbrBaseNormalTexture,
            normalScale: new THREE.Vector2(pbrNormalScale, pbrNormalScale),
            alphaMap: pbrAlphaTexture,
            alphaTest: pbrAlphaTexture ? 0.5 : 0
        });
    } else {
        thicknessMat = new THREE.MeshBasicNodeMaterial({
            color: useTex ? 0xffffff : thicknessColorInput.value,
            map: useTex ? imageTexture : null,
            side: THREE.DoubleSide,          // ?
            wireframe: showGrid,
            transparent: isTrans,
            opacity: pbrAlphaTexture ? Math.max(clothOpacity, 0.15) : clothOpacity,
            depthWrite: depthW,
            alphaMap: pbrAlphaTexture,
            alphaTest: pbrAlphaTexture ? 0.5 : 0
        });
    }
    thicknessMesh.material = applyDoubleSide(thicknessMat);
}

lightStyleSelect.onchange = () => {
    if (clothMesh) { switchClothMaterial(); clothMesh.material.wireframe = showGrid; }
};

function makeToonGradient(steps) {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size; canvas.height = 1;
    const c = canvas.getContext("2d");
    const grad = c.createLinearGradient(0, 0, size, 0);
    for (let i = 0; i <= steps; i++) {
        const pos = i / steps, v = Math.floor(pos * 255);
        grad.addColorStop(pos, `rgb(${v},${v},${v})`);
    }
    c.fillStyle = grad; c.fillRect(0, 0, size, 1);
    const tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = THREE.NearestFilter; tex.magFilter = THREE.NearestFilter;
    return tex;
}

// PBR  alphaMap PBR ?
let fishnetAlphaCache = null;
function makeFishnetAlphaMap() {
    if (fishnetAlphaCache) return fishnetAlphaCache;
    const s = 512;
    const c = document.createElement("canvas");
    c.width = s; c.height = s;
    const g = c.getContext("2d");
    g.fillStyle = "#000000";
    g.fillRect(0, 0, s, s);
    g.strokeStyle = "#ffffff";
    g.lineCap = "round";
    g.lineWidth = s / 42;
    for (let i = -s; i < s * 2; i += s / 12) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i + s, s); g.stroke();
        g.beginPath(); g.moveTo(i, s); g.lineTo(i + s, 0); g.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    fishnetAlphaCache = tex;
    return tex;
}

/**
 *  ??* ? DoubleSideD 
 *  gl_FrontFacing ?* ?* onBeforeCompile ??*
 *   uniform `uBackShade > 0.001`**secondpass **?* uBackShade gl_FragColor uniform
 *  customProgramCacheKey ?*/
function installBackShade(mat) {
    if (!mat || mat.userData._backShade) return;
    mat.userData._backShade = true;

    // WebGPU  GLSL?
    // `output` ?
    const uBackShade = uniform(backShadeStrength);
    const uBackHide = uniform(backHidePrint);

    mat.outputNode = Fn(() => {
        const src = vec4(output.rgb, output.a).toVar();
        // ?
        const backLum = dot(src.rgb, vec3(0.299, 0.587, 0.114));
        const clothTone = vec3(backLum).mul(0.92).add(vec3(0.855, 0.845, 0.835).mul(0.08));
        const hidden = mix(src.rgb, clothTone, uBackHide);

        // ? ?
        const backGray = dot(hidden, vec3(0.299, 0.587, 0.114));
        const backDesat = mix(vec3(backGray), hidden, 0.82);
        const shaded = backDesat.mul(oneMinus(uBackShade));

        const finalRgb = select(frontFacing, src.rgb, shaded);
        return vec4(finalRgb, src.a);
    })();

    mat.userData.backShade = { uBackShade, uBackHide };
    // injectTooltips/UI  activeShaderRef uniform
    if (!mat.userData.tsl) mat.userData.tsl = {};
    mat.userData.tsl.uBackShade = uBackShade;
    mat.userData.tsl.uBackHide = uBackHide;
}

/**
 *  
 * ------------------------------------------------------------------
 *  side  FrontSide?*  ??* DoubleSide + ?*  / UV / ?*/
function applyDoubleSide(mat) {
    if (!mat) return mat;
    mat.side = THREE.DoubleSide;
    mat.depthTest = true;              // ""
    //  depthWrite?
    if (mat.shadowSide === undefined) mat.shadowSide = THREE.DoubleSide;
    else mat.shadowSide = THREE.DoubleSide;
    mat.needsUpdate = true;
    return mat;
}

function updateClothDepthPolicy(mat) {
    if (!mat || !cloth) return mat;
    const opacity = Number.isFinite(clothOpacity) ? clothOpacity : 1.0;
    const opaqueEnough = opacity >= 0.999;
    const hasAlphaMask = !!(mat.alphaMap && mat.alphaTest > 0) || !!mat.alphaTest;
    // " alphaTest "?
    // ? "?
    if (opaqueEnough || hasAlphaMask) {
        mat.transparent = false;
        mat.opacity = 1.0;
        mat.depthWrite = true;
        mat.side = THREE.DoubleSide;       // "?
    } else {
        //  alpha 
        //  depthWrite = true?
        mat.transparent = true;
        mat.opacity = opacity;
        mat.depthWrite = true;
    }
    mat.depthTest = true;
    mat.alphaToCoverage = false;
    mat.needsUpdate = true;
    return mat;
}

function switchClothMaterial() {
    if (!clothMesh) return;
    clothMesh.material.dispose();
    //  ?
    if (cloth) cloth._forceNormals = true;
    const rough = parseFloat(roughnessSlider.value);
    const metal = parseFloat(metalnessSlider.value);
    const isTrans = clothOpacity < 1.0;
    //  `pbrAlphaTexture === null && tearTexture === null`?
    // tearCanvas / tearTexture null?
    //  + " ?
    // " / " alphaTest ?
    const depthW = true;
    const hasPbr = pbrBaseNormalTexture !== null || pbrNoiseNormalTexture !== null;
    const hasWater = waterEnabled && lightEnabled;
    const needsShader = hasPbr || hasWater || pbrAlphaTexture !== null || holoEnabled;

    // ============================================================
    //  ?   normalMap  null 
    //     Three.js  USE_NORMALMAP_TANGENTSPACE 
    //    onBeforeCompile  / ?
    // ============================================================
    let baseNormalForShader = pbrBaseNormalTexture;
    if (!baseNormalForShader && (holoEnabled || hasWater)) {
        baseNormalForShader = ensureDummyNormal();
    }
    // ?x1 true repeat ??
    const useDummyNormal = baseNormalForShader &&
        baseNormalForShader === dummyNormalTexture &&
        !pbrBaseNormalTexture;

    const useLighting = lightEnabled || hasPbr;
    let mat;

    let finalAlphaMap = pbrAlphaTexture;
    if (!finalAlphaMap && tearTexture) finalAlphaMap = tearTexture;
    //  PBR  PBR ?
    const isFishnet = materialPresetSelect && materialPresetSelect.value === "fishnet";
    const isFishnetAlpha = isFishnet && finalAlphaMap === fishnetAlphaCache;
    if (!finalAlphaMap && isFishnet) {
        finalAlphaMap = makeFishnetAlphaMap();
        if (finalAlphaMap) finalAlphaMap.repeat.set(pbrTexSize, pbrTexSize);
    }

    if (useLighting) {
        if (lightEnabled && lightStyleSelect.value === "toonShadow") {
            // ---------- ?---------
            const toonGrad = makeToonGradient(parseInt(toonStepsSlider.value));
            const toonProps = {
                color: textureEnabled && imageTexture ? 0xffffff : new THREE.Color(currentClothColor),
                map: textureEnabled && imageTexture ? imageTexture : null,
                side: THREE.DoubleSide,
                transparent: isTrans,
                opacity: pbrAlphaTexture ? Math.max(clothOpacity, 0.15) : clothOpacity,
                depthWrite: depthW,
                gradientMap: toonGrad,
                wireframe: showGrid,
                alphaMap: finalAlphaMap,
                alphaTest: finalAlphaMap ? (isFishnetAlpha ? 0.45 : 0.05) : 0
            };
            if (needsShader) {
                toonProps.normalMap = baseNormalForShader;
                toonProps.normalScale = new THREE.Vector2(pbrNormalScale, pbrNormalScale);
            }
            mat = new THREE.MeshToonNodeMaterial(toonProps);
        } else {
            // ----------  ----------
            const stdProps = {
                color: textureEnabled && imageTexture ? 0xffffff : new THREE.Color(currentClothColor),
                map: textureEnabled && imageTexture ? imageTexture : null,
                side: THREE.DoubleSide,
                transparent: isTrans,
                opacity: pbrAlphaTexture ? Math.max(clothOpacity, 0.15) : clothOpacity,
                depthWrite: depthW,
                roughness: rough,
                metalness: metal,
                wireframe: showGrid,
                flatShading: flatShadingEnabled,
                envMapIntensity: 1.0,
                alphaMap: finalAlphaMap,
                alphaTest: finalAlphaMap ? (isFishnetAlpha ? 0.45 : 0.05) : 0
            };
            if (needsShader) {
                stdProps.normalMap = baseNormalForShader;
                stdProps.normalScale = new THREE.Vector2(pbrNormalScale, pbrNormalScale);
            }
                        stdProps.transmission = clothTransmission;
            stdProps.clearcoat = clothClearcoat;
            stdProps.ior = clothIor;
            stdProps.thickness = clothThickness;
            stdProps.attenuationDistance = clothAttenuation === 0 ? Infinity : clothAttenuation;
            stdProps.attenuationColor = new THREE.Color(clothAttenuationColor);
            stdProps.iridescence = clothIridescence;
            stdProps.iridescenceIOR = clothIridescenceIor;
            stdProps.sheen = clothSheen;
            stdProps.sheenColor = new THREE.Color(clothSheenColor);
            stdProps.sheenRoughness = clothSheenRoughness;
            //   8 
            stdProps.anisotropy = clothAnisotropy;
            stdProps.anisotropyRotation = clothAnisotropyRotation;
            stdProps.dispersion = clothDispersion;
            stdProps.specularIntensity = clothSpecularIntensity;
            stdProps.specularColor = new THREE.Color(clothSpecularColor);
            stdProps.iridescenceThicknessMinimum = clothIridescenceThicknessMin;
            stdProps.iridescenceThicknessMaximum = clothIridescenceThicknessMax;
            stdProps.retroreflectivity = clothRetroreflectivity;
            
            // transparent
            if (clothTransmission > 0) {
                stdProps.transparent = true;
                stdProps.depthWrite = false;
            }
            
            mat = new THREE.MeshPhysicalNodeMaterial(stdProps);
        }
    } else {
        // ---------- Basic?--------
        const basicProps = {
            color: textureEnabled && imageTexture ? 0xffffff : new THREE.Color(currentClothColor),
            map: textureEnabled && imageTexture ? imageTexture : null,
            side: THREE.DoubleSide,
            transparent: isTrans,
            opacity: pbrAlphaTexture ? Math.max(clothOpacity, 0.15) : clothOpacity,
            depthWrite: depthW,
            wireframe: showGrid,
            alphaMap: finalAlphaMap,
            alphaTest: finalAlphaMap ? (isFishnetAlpha ? 0.45 : 0.05) : 0
        };
        mat = new THREE.MeshBasicNodeMaterial(basicProps);
    }

    // ============================================================
    // Shader PBR  /  /  /  /  alpha?
    // WebGPU  TSL  GLSL ? onBeforeCompile
    // ============================================================

    // ----  alpha?  / PBR ?--
    // node "alpha ??
    //  alphaTest discard opacity?
    // ?g  RGBA ?
    const opacityBase = pbrAlphaTexture ? Math.max(clothOpacity, 0.15) : clothOpacity;
    const uAlphaRepeatNode = uniform(pbrAlphaTexture ? pbrAlphaTexture.repeat.clone() : new THREE.Vector2(1, 1));
    mat.alphaMap = null;
    if (finalAlphaMap) {
        let maskVal = texture(finalAlphaMap, uv().mul(uAlphaRepeatNode)).g;
        //  repeat GLSL tear  vNormalMapUvCustom  uv?
        if (tearTexture) maskVal = maskVal.mul(texture(tearTexture, uv()).g);
        mat.opacityNode = float(opacityBase).mul(maskVal);
    } else {
        mat.opacityNode = float(opacityBase);
    }

    if (needsShader) {
        // dummy ?x1 repeat?px 
        const repBase = (baseNormalForShader && baseNormalForShader.repeat && !useDummyNormal)
            ? baseNormalForShader.repeat.clone()
            : new THREE.Vector2(1, 1);

        // uniform UI  / ?
        const tsl = {
            uNormalRepeat: uniform(repBase),
            uAlphaRepeat: uAlphaRepeatNode,
            uNoiseRepeat: uniform(new THREE.Vector2(1, 1)),
            uNoiseIntensity: uniform(pbrNoiseIntensity),
            uWaterRepeat: uniform(new THREE.Vector2(waterRepeat, waterRepeat)),
            uWaterIntensity: uniform(waterNormalIntensity),
            uHoloIntensity: uniform(holoIntensitySlider ? (parseFloat(holoIntensitySlider.value) || 0) : 0)
        };

        // ----  ??TBN ----
        if (baseNormalForShader) {
            const uvCustom = uv();
            let mapN = texture(baseNormalForShader, uvCustom.mul(tsl.uNormalRepeat)).xyz.mul(2.0).sub(1.0);

            if (pbrNoiseEnabled && pbrNoiseNormalTexture) {
                tsl.uNoiseRepeat.value.copy(pbrNoiseNormalTexture.repeat);
                const noiseN = texture(pbrNoiseNormalTexture, uvCustom.mul(tsl.uNoiseRepeat)).xyz.mul(2.0).sub(1.0);
                mapN = normalize(mix(mapN, noiseN, tsl.uNoiseIntensity));
            }

            if (waterEnabled && waterDropNormalTexture) {
                const waterN = texture(waterDropNormalTexture, uvCustom.mul(tsl.uWaterRepeat)).xyz.mul(2.0).sub(1.0);
                // wetnessvarying
                const waterMix = clamp(attribute('wetness', 'float').mul(tsl.uWaterIntensity), 0.0, 1.0);
                mapN = normalize(mix(mapN, waterN, waterMix));
            }

            mapN = mapN.mul(vec3(pbrNormalScale, pbrNormalScale, 1.0));   // xy
            mat.normalNode = normalize(TBNViewMatrix.mul(mapN));
        }

        // ---- ?--
        if (holoEnabled) {
            const uHolo = tsl.uHoloIntensity;
            const prevSetupOutput = mat.setupOutput;
            mat.setupOutput = function (builder, outputNode) {
                const out = prevSetupOutput.call(this, builder, outputNode);
                const holoNormal = normalize(normalView);
                const viewDir = normalize(positionViewDirection);
                const fresnel = pow(oneMinus(abs(dot(viewDir, holoNormal))), 2.0);
                const hue = dot(holoNormal, vec3(1.0, 1.0, 1.0)).mul(1.5).add(fresnel.mul(2.5));
                const holoColor = vec3(0.5).add(vec3(0.5).mul(cos(vec3(0.0, 0.33, 0.67).add(hue).mul(6.28318))));
                const rgb = mix(out.rgb, out.rgb.add(holoColor.mul(fresnel)), uHolo);
                return vec4(rgb, out.a);
            };
        }

        mat.userData.tsl = tsl;
        //  UI? activeShaderRef.uniforms.xxx.value 
        activeShaderRef = { uniforms: tsl };
    }

    mat.needsUpdate = true;
    clothMesh.material = mat;
    installBackShade(mat);          //  ?
    applyDoubleSide(mat);           //  
    updateClothDepthPolicy(mat);    //   / 
    clothMesh.castShadow = shadowEnabled;
    clothMesh.receiveShadow = shadowEnabled;
    if (thicknessEnabled) updateThicknessMesh();
    if (outlineEnabled) updateOutlineMesh();
}

// ==============================================================
// WebGPU/TSL 
// --------------------------------------------------------------
    //  / 
//   1)  rtScene
//   2)  rtVelocityRG [-1,1]  [0,1]?
//   3)  quad ?2 ?
// pow(1/2.2)pass ?
// ==============================================================

let tvColor = null;      // TextureNode RenderTarget ?value
let tvVelocity = null;
let uRes = null;         // uniform(vec2) ?
let uStrength = null;    // uniform(float) 

function initBlur() {
    postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    postScene = new THREE.Scene();

    // Render targets use screen coordinates (Y down), unlike PlaneGeometry UVs.
    tvColor = texture(null, screenUV);
    tvVelocity = texture(null, screenUV);
    uRes = uniform(new THREE.Vector2(1, 1));
    uStrength = uniform(blurStrength);

    const SAMPLES = 12;

    postMat = new THREE.NodeMaterial({ depthTest: false, depthWrite: false, transparent: true });
    //  quad  2x2 ?
    postMat.vertexNode = vec4(positionGeometry.xy, 0.0, 1.0);

    postMat.fragmentNode = Fn(() => {
        const center = tvColor;
        let finalColor = center.rgb.toVar();
        let finalAlpha = center.a.toVar();

        // Velocity is encoded in NDC (Y up); convert it to screen-UV offsets.
        const vel = tvVelocity.rg.sub(0.5).mul(2.0).mul(vec2(1.0, -1.0));
        const speed = length(vel);

        If(speed.greaterThan(0.0001).and(uStrength.greaterThan(0.001)), () => {
            const pxVel = vel.mul(uRes);
            const pxSpeed = length(pxVel);
            const pxLenRaw = pxSpeed.mul(uStrength).mul(6.0);

            If(pxLenRaw.greaterThan(0.5), () => {
                const pxLen = min(pxLenRaw, 80.0);
                const dir = pxVel.div(max(pxSpeed, 1e-5));
                const jitter = fract(sin(dot(screenUV, vec2(12.9898, 78.233))).mul(43758.5453)).sub(0.5);

                const sumColor = vec4(0.0).toVar();
                const totalWeight = float(0.0).toVar();

                Loop({ start: 0, end: SAMPLES, type: 'int' }, ({ i }) => {
                    const t = float(i).div(SAMPLES - 1).sub(0.5).add(jitter.mul(1.0 / SAMPLES)).toVar();
                    const uvOffset = dir.mul(t.mul(pxLen)).div(uRes);
                    const sampleColor = tvColor.sample(screenUV.add(uvOffset));
                    const weight = oneMinus(abs(t.mul(2.0)));
                    sumColor.addAssign(sampleColor.mul(weight));
                    totalWeight.addAssign(weight);
                });

                If(totalWeight.greaterThan(0.0), () => {
                    const blurred = sumColor.div(totalWeight);
                    finalColor.assign(blurred.rgb);
                    finalAlpha.assign(blurred.a);
                });
            });
        });

        return vec4(max(finalColor, vec3(0.0)), finalAlpha);
    })();

    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
    quad.frustumCulled = false;
    postScene.add(quad);

    velocityScene = new THREE.Scene();
    velocityMat = createVelocityMaterial();
}

function createVelocityMaterial() {
    const vVelocity = varying(vec2(0.0), 'vVelocity');

    const mat = new THREE.NodeMaterial({ side: THREE.DoubleSide });
    mat.vertexNode = Fn(() => {
        const prevPos = attribute('prevPosition', 'vec3');
        const clipCur = cameraProjectionMatrix.mul(modelViewMatrix).mul(vec4(positionGeometry, 1.0));
        const clipPrev = cameraProjectionMatrix.mul(modelViewMatrix).mul(vec4(prevPos, 1.0));
        const ndcCur = clipCur.xy.div(clipCur.w);
        const ndcPrev = clipPrev.xy.div(clipPrev.w);
        vVelocity.assign(ndcCur.sub(ndcPrev).mul(0.5));
        return clipCur;
    })();

    mat.fragmentNode = vec4(vVelocity.mul(0.5).add(0.5), 0.0, 1.0);
    return mat;
}

function ensureBlurTargets(w, h) {
    if (!renderer) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.max(1, Math.floor(w * dpr));
    const ph = Math.max(1, Math.floor(h * dpr));
    if (rtScene && rtScene.width === pw && rtScene.height === ph) {
        if (uRes) uRes.value.set(pw, ph);
        return;
    }
    if (rtScene) rtScene.dispose();
    if (rtVelocity) rtVelocity.dispose();

    rtScene = new THREE.RenderTarget(pw, ph, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
        depthBuffer: true,
        stencilBuffer: false
    });
    rtScene.texture.colorSpace = THREE.LinearSRGBColorSpace;

    // [-1,1] NDC  0/1
    rtVelocity = new THREE.RenderTarget(pw, ph, {
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        format: THREE.RGBAFormat,
        type: THREE.HalfFloatType,
        depthBuffer: true,
        stencilBuffer: false
    });

    if (uRes) uRes.value.set(pw, ph);
    blurNeedsReset = true;
}

function renderBlurFrame(skipVelocity) {
    const savedColor = renderer.getClearColor(new THREE.Color());
    const savedAlpha = renderer.getClearAlpha();

    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(rtScene);
    renderer.clear();
    renderer.render(scene, camera);

    if (!skipVelocity && velocityMesh && velocityMesh.geometry && velocityMesh.geometry.attributes.prevPosition) {
        const clearCol = new THREE.Color().setRGB(0.5, 0.5, 0.5, THREE.LinearSRGBColorSpace);
        renderer.setClearColor(clearCol, 1);
        renderer.setRenderTarget(rtVelocity);
        renderer.clear();
        renderer.render(velocityScene, camera);
    }

    // RenderTarget  texture value
    tvColor.value = rtScene.texture;
    tvVelocity.value = rtVelocity.texture;
    //  velocity pass rtVelocity ?
    // 
    uStrength.value = skipVelocity ? 0 : blurStrength;

    renderer.setRenderTarget(null);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(postScene, postCamera);

    renderer.setClearColor(savedColor, savedAlpha);
}

// ==============================================================
//  3D holder?
//   PCShift+?
//   ?
// ==============================================================
let cam3DPitch = 0;      // ?
let cam3DYaw = 0;        // ?
let cam3DPanX = 0;
let cam3DPanY = 0;
let cam3DZoom = 1;       // 
// 
//  prevPosition ?
let cameraMovedUntil = 0;
let cam3DEnabled = false;
//  ?
let cam3DTouchLast = null;
// /
const CAM3D_PITCH_LIMIT = 40;

//  ?
let pinDotsMesh = null;
let pinDotsGeo = null;

//  
// ?3D 
let groundVisible = false;

/** ? ?  */
function updateGroundDisplay() {
    const y = Number.isFinite(groundY) ? groundY : -1.5;
    if (groundMesh) {
        groundMesh.visible = groundVisible;
        groundMesh.position.y = y;
    }
    if (groundShadowMesh) {
        groundShadowMesh.visible = groundVisible && !!shadowEnabled;
        groundShadowMesh.position.y = y + 0.01;
    }
}

function updatePinDots() {
    if (!scene) return;
    // 以界面上的开关为准：面板重建 / 语言切换后模块变量可能与界面不同步，
    // 用户看到开关是开的，圆片就该出来。
    const tgl = document.getElementById("togglePinDrag");
    if (tgl && typeof pinDragEnabled === "boolean" && tgl.checked !== pinDragEnabled) {
        pinDragEnabled = tgl.checked;
    }
    const show = pinDragEnabled && !editMode && cloth && cloth.particles && hasGeneratedOnce;
    if (!show) {
        if (pinDotsMesh) pinDotsMesh.visible = false;
        return;
    }
    const pins = [];
    for (const p of cloth.particles) {
        if (p.pinned) pins.push(p);
    }
    if (pins.length === 0) {
        if (pinDotsMesh) pinDotsMesh.visible = false;
        return;
    }

    // WebGPU 下 THREE.PointsMaterial 的 size 不生效（点几乎画不出来），所以改用
    // InstancedMesh 小圆片，尺寸按世界单位算，WebGL 兜底路径也一致。
    // ⚠️ 半径不能是固定世界值：布料的整体缩放随上传图片尺寸变化（BOUND_SCALE 恒定、
    // 网格密度随 meshRes 变），固定 0.0065 在某些尺寸下会小到看不见。这里改成
    // 「大约 3 个屏幕像素」，靠相机到布料的高度换算世界尺度。
    const camDist = Math.max(0.5, Math.abs((camera && camera.position ? camera.position.z : 8) - (cloth ? (cloth.baseZ || 0) : 0)));
    // 目标：屏幕上约 4~6 像素的实心圆。世界半径 ≈ 相机距离 * tan(半视角) * 目标像素 / 视口高度。
    const fovHalf = ((camera && camera.fov ? camera.fov : 45) * Math.PI / 180) / 2;
    const viewH = Math.max(200, (camera && camera.getEffectiveHeight ? camera.getEffectiveHeight() : (canvasHost ? canvasHost.clientHeight : 600)) || 600);
    let dotRadius = camDist * Math.tan(fovHalf) * (5 / viewH);
    // 下限：别小到网格点以下（否则看起来像屏幕噪点）
    const floorR = (cloth && cloth.baseRestLength ? cloth.baseRestLength : 0.02) * 0.5;
    if (!(dotRadius > 0)) dotRadius = floorR;
    dotRadius = Math.max(dotRadius, floorR);
    if (dotRadius > 0.12) dotRadius = 0.12; // 上限：别糊成一片
    if (!pinDotsMesh || pinDotsMesh.count < pins.length || pinDotsMesh.instanceMatrix.count < pins.length) {
        if (pinDotsMesh) {
            if (pinDotsMesh.parent) pinDotsMesh.parent.remove(pinDotsMesh);
            pinDotsMesh.geometry.dispose();
            pinDotsMesh.material.dispose();
        }
        // 用单位圆 + 每帧实例缩放：半径跟着相机距离和布料尺度实时变，
        // 免得布放大/缩小时圆片跟着变得看不见或糊成一团。
        const geo = new THREE.CircleGeometry(1, 20);
        const mat = new THREE.MeshBasicMaterial({
            color: 0xff5f95,
            transparent: true,
            opacity: 0.95,
            depthTest: false,
            depthWrite: false
        });
        pinDotsMesh = new THREE.InstancedMesh(geo, mat, pins.length);
        pinDotsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        pinDotsMesh.renderOrder = 999;
        pinDotsMesh.frustumCulled = false;
        pinDotsMesh.matrixAutoUpdate = false;
        (sceneHolder || scene).add(pinDotsMesh);
    }

    // 圆片始终面向相机：相机世界朝向反向转换到 holder 局部坐标
    const camQ = camera.getWorldQuaternion(new THREE.Quaternion());
    const holderQ = new THREE.Quaternion();
    if (pinDotsMesh.parent) pinDotsMesh.parent.getWorldQuaternion(holderQ);
    const faceQ = camQ.clone().multiply(holderQ.invert());
    const m4 = new THREE.Matrix4();
    const one = new THREE.Vector3(dotRadius, dotRadius, 1);
    const p3 = new THREE.Vector3();
    for (let i = 0; i < pins.length; i++) {
        p3.set(pins[i].x, pins[i].y, pins[i].z + 0.01);
        m4.compose(p3, faceQ, one);
        pinDotsMesh.setMatrixAt(i, m4);
    }
    pinDotsMesh.count = pins.length;
    pinDotsMesh.instanceMatrix.needsUpdate = true;
    pinDotsMesh.visible = true;

}

// ?  + ?
let pinDotTextureCache = null;
function makePinDotTexture() {
    if (pinDotTextureCache) return pinDotTextureCache;
    const s = 64;
    const c = document.createElement("canvas");
    c.width = s; c.height = s;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.32, "rgba(255,140,176,1)");
    grad.addColorStop(0.55, "rgba(255,110,158,0.85)");
    grad.addColorStop(0.78, "rgba(255,120,165,0.28)");
    grad.addColorStop(1, "rgba(255,120,165,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    const tex = new THREE.CanvasTexture(c);
    pinDotTextureCache = tex;
    return tex;
}

function applyCamera3D() {
    if (!sceneHolder) return;
    const pitchRad = cam3DPitch * Math.PI / 180;
    const yawRad = cam3DYaw * Math.PI / 180;
    sceneHolder.rotation.set(pitchRad, yawRad, 0, "XYZ");
    sceneHolder.position.set(cam3DPanX, cam3DPanY, 0);
    sceneHolder.scale.setScalar(cam3DZoom);
    if (cloth) cloth._forceNormals = true;
    //  "?
    // **? position / prevPosition 
    // "holder 
    //  ? "?
    // prev == position  ?
    cameraMovedUntil = performance.now() + 150;
    resetVelocityBuffer();
    updateCamera3DLabels();
    drawAxisGizmo();
}

// ==========================================================
//  ?
// ----------------------------------------------------------
//  sceneHolder ?
// /X ? Y ? Z Blender ?
// ?D canvas  passD ?
// ==========================================================
const AXIS_GIZMO_COLORS = {
    x: "#E5533D",      // ?   y: "#7CB342",      // ?   z: "#3B82F6",      //?
    xNeg: "#F2A79A",
    yNeg: "#B5D98A",
    zNeg: "#9FC5F8"
};

function drawAxisGizmo() {
    const wrap = document.getElementById("axisGizmoWrap");
    const cv = document.getElementById("axisGizmo");
    if (!wrap || !cv) return;
    const show = cam3DEnabled && !editMode;
    wrap.style.display = show ? "block" : "none";
    if (!show) return;

    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const W = cv.width, H = cv.height;
    const cx = W / 2, cy = H / 2;
    const R = Math.min(W, H) * 0.34;
    ctx.clearRect(0, 0, W, H);

    const pitch = cam3DPitch * Math.PI / 180;
    const yaw = cam3DYaw * Math.PI / 180;
    // sceneHolder.rotation.set(pitch, yaw, 0, "XYZ") 
    //  YX
    const project = (vx, vy, vz) => {
        const c1 = Math.cos(yaw), s1 = Math.sin(yaw);
        let x1 = c1 * vx + s1 * vz;
        let y1 = vy;
        let z1 = -s1 * vx + c1 * vz;
        const c2 = Math.cos(pitch), s2 = Math.sin(pitch);
        const y2 = c2 * y1 - s2 * z1;
        const z2 = s2 * y1 + c2 * z1;
        // ?Z  x =  xy =  yy canvas y ?
        return { sx: cx + x1 * R, sy: cy - y2 * R, depth: z2 };
    };

    const axes = [
        { key: "x", v: [1, 0, 0], label: "X" },
        { key: "y", v: [0, 1, 0], label: "Y" },
        { key: "z", v: [0, 0, 1], label: "Z" }
    ];
    const items = [];
    for (const a of axes) {
        const pos = project(a.v[0], a.v[1], a.v[2]);
        const neg = project(-a.v[0], -a.v[1], -a.v[2]);
        items.push({ ...a, pos, neg, kind: "pos" });
    }
    // 
    items.sort((p, q) => q.pos.depth - p.pos.depth);

    const drawAxis = (from, to, color, alpha, withLabel, label, dim) => {
        const dx = to.sx - from.sx, dy = to.sy - from.sy;
        const len = Math.hypot(dx, dy);
        if (len < 0.6) return;
        const ux = dx / len, uy = dy / len;
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = color;
        ctx.lineWidth = dim ? 1.6 : 2.4;
        ctx.beginPath();
        ctx.moveTo(from.sx, from.sy);
        ctx.lineTo(to.sx, to.sy);
        ctx.stroke();
        // 
        if (withLabel) {
            const ah = dim ? 5 : 7;
            ctx.beginPath();
            ctx.moveTo(to.sx, to.sy);
            ctx.lineTo(to.sx - ux * ah - uy * ah * 0.55, to.sy - uy * ah + ux * ah * 0.55);
            ctx.lineTo(to.sx - ux * ah + uy * ah * 0.55, to.sy - uy * ah - ux * ah * 0.55);
            ctx.closePath();
            ctx.fillStyle = color;
            ctx.fill();
            // 
            ctx.globalAlpha = 1;
            ctx.fillStyle = color;
            ctx.font = "bold 12px system-ui, -apple-system, sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(label, to.sx + ux * 9, to.sy + uy * 9);
        }
        ctx.globalAlpha = 1;
    };

    const origin = { sx: cx, sy: cy };
    for (const it of items) {
        // 
        drawAxis(origin, it.neg, AXIS_GIZMO_COLORS[it.key + "Neg"], 0.75, false, "", true);
    }
    for (const it of items) {
        drawAxis(origin, it.pos, AXIS_GIZMO_COLORS[it.key], 1, true, it.label, false);
    }
    // 
    ctx.fillStyle = "#8A8F98";
    ctx.beginPath();
    ctx.arc(cx, cy, 2.6, 0, Math.PI * 2);
    ctx.fill();
}

function resetVelocityBuffer() {
    if (!cloth || !cloth.geometry) return;
    const pos = cloth.geometry.attributes.position;
    const prev = cloth.geometry.attributes.prevPosition;
    if (!pos || !prev) return;
    prev.array.set(pos.array);
    prev.needsUpdate = true;
}

function updateCamera3DLabels() {
    const pEl = document.getElementById("cam3DPitchValue");
    const yEl = document.getElementById("cam3DYawValue");
    const zEl = document.getElementById("cam3DZoomValue");
    if (pEl) pEl.textContent = Math.round(cam3DPitch) + "°";
    if (yEl) yEl.textContent = Math.round(cam3DYaw) + "°";
    if (zEl) zEl.textContent = cam3DZoom.toFixed(2);
}

function resetCamera3D() {
    cam3DPitch = 0; cam3DYaw = 0; cam3DPanX = 0; cam3DPanY = 0; cam3DZoom = 1;
    applyCamera3D();}

function bindCamera3DControls() {
    const host = document.querySelector(".canvasWrap");
    if (!host) return;

    let dragging = false, lastX = 0, lastY = 0, wantPan = false;

    host.addEventListener("mousedown", (e) => {
        if (!cam3DEnabled || e.button !== 2) return;
        dragging = true; wantPan = e.shiftKey;
        lastX = e.clientX; lastY = e.clientY;
        e.preventDefault(); e.stopPropagation();
    }, true);

    window.addEventListener("mousemove", (e) => {
        if (!dragging) return;
        const dx = e.clientX - lastX, dy = e.clientY - lastY;
        lastX = e.clientX; lastY = e.clientY;
        if (wantPan) {
            // ""
            const k = 0.01 / Math.max(0.35, cam3DZoom);
            cam3DPanX = Math.max(-2.5, Math.min(2.5, cam3DPanX + dx * k));
            cam3DPanY = Math.max(-2.5, Math.min(2.5, cam3DPanY - dy * k));
        } else {
            cam3DYaw = Math.max(-180, Math.min(180, cam3DYaw - dx * 0.35));
            //   …40…/
            cam3DPitch = Math.max(-CAM3D_PITCH_LIMIT, Math.min(CAM3D_PITCH_LIMIT, cam3DPitch - dy * 0.28));
        }
        applyCamera3D();
        e.preventDefault();
    }, true);

    window.addEventListener("mouseup", (e) => {
        if (e.button === 2 && dragging) { dragging = false; e.preventDefault(); }
    }, true);

    // ---- ----
    const step = 8;
    const PITCH_LIMIT = CAM3D_PITCH_LIMIT;
    const actions = {
        cam3DLeft:  () => { cam3DYaw = Math.max(-180, cam3DYaw - step); },
        cam3DRight: () => { cam3DYaw = Math.min(180, cam3DYaw + step); },
        cam3DUp:    () => { cam3DPitch = Math.min(PITCH_LIMIT, cam3DPitch + step); },
        cam3DDown:  () => { cam3DPitch = Math.max(-PITCH_LIMIT, cam3DPitch - step); },
        cam3DIn:    () => { cam3DZoom = Math.min(2.5, cam3DZoom * 1.10); },
        cam3DOut:   () => { cam3DZoom = Math.max(0.35, cam3DZoom * 0.90); }
    };
    for (const [id, fn] of Object.entries(actions)) {
        const el = document.getElementById(id);
        if (!el) continue;
        let holdTimer = null;
        const fire = () => { fn(); applyCamera3D(); };
        el.addEventListener("click", (ev) => { ev.preventDefault(); if (!cam3DEnabled) return; fire(); });
        el.addEventListener("pointerdown", (ev) => {
            ev.preventDefault();
            if (!cam3DEnabled) return;
            holdTimer = setInterval(fire, 90);
        });
        const stop = () => { if (holdTimer) { clearInterval(holdTimer); holdTimer = null; } };
        el.addEventListener("pointerup", stop);
        el.addEventListener("pointerleave", stop);
        el.addEventListener("pointercancel", stop);
    }

    const toggle = document.getElementById("toggleCam3D");
    if (toggle) {
        toggle.onchange = () => {
            cam3DEnabled = toggle.checked;
            // 
            if (cam3DEnabled && typeof pinDragEnabled === "boolean" && pinDragEnabled) {
// 3D ?
                pinDragEnabled = false;
                const pinToggle = document.getElementById("togglePinDrag");
                if (pinToggle) pinToggle.checked = false;
                draggingPins = false;
                draggedParticles = [];
            }
            //  ?
            drawAxisGizmo();
        };
    }

    const resetBtn = document.getElementById("cam3DReset");
    if (resetBtn) resetBtn.onclick = () => resetCamera3D();
}

/**
 *  ?* WebGPU `await renderer.init()`  capabilities?*  1?*/
function maxAniso() {
    try {
        if (renderer && typeof renderer.getMaxAnisotropy === 'function') {
            return renderer.getMaxAnisotropy() || 1;
        }
    } catch (e) { /* 渲染器还没初始化 */ }
    return 1;
}

/**  DOM  */
function createRenderer(forceWebGL) {
    // WebGPURendererforceWebGL=true  WebGL2 ?
    //     WebGPU/WebGL2?
    const r = new THREE.WebGPURenderer({ antialias: true, alpha: true, forceWebGL: !!forceWebGL });
    r.setPixelRatio(Math.min(window.devicePixelRatio, lowSpecMode ? 1 : 2));
    r.toneMapping = THREE.NoToneMapping;
    r.setClearColor(0x000000, 0);
    r.shadowMap.enabled = true;
    // WebGPU PCFSoft PCF?
    r.shadowMap.type = THREE.PCFShadowMap;
    r.outputColorSpace = THREE.SRGBColorSpace;
    return r;
}

function initThree() {
    scene = new THREE.Scene();
    scene.background = null;
    updateEnvironment();

    //   fov + 
    //    updateCamera() ?
    camera = new THREE.PerspectiveCamera(WEAK_FOV_DEG, CANVAS_W / Math.max(1, CANVAS_H), 0.05, 400);
    camera.position.set(0, 0, 9);

    renderer = createRenderer(rendererPref === "webgl");

    document.getElementById("threeContainer").appendChild(renderer.domElement);

    //  3D ?/ holder ?
    sceneHolder = new THREE.Group();
    scene.add(sceneHolder);

    const groundGeo = new THREE.PlaneGeometry(20, 20);
    //  ShadowMaterial "" ?
    // ShadowMaterial?
    //  "?
    const groundBaseMat = new THREE.MeshBasicNodeMaterial({
        color: 0xF3F4F6,
        transparent: true,
        opacity: 0.96,
        depthWrite: true,
        side: THREE.DoubleSide
    });
    groundMesh = new THREE.Mesh(groundGeo, groundBaseMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.y = -1.5;
    groundMesh.receiveShadow = true;
    groundMesh.visible = false;
    sceneHolder.add(groundMesh);

    // 
    const groundShadowMat = new THREE.ShadowMaterial({ opacity: 0.28, transparent: true, depthWrite: false });
    groundShadowMesh = new THREE.Mesh(groundGeo, groundShadowMat);
    groundShadowMesh.rotation.x = -Math.PI / 2;
    groundShadowMesh.position.y = -1.49;
    groundShadowMesh.receiveShadow = true;
    groundShadowMesh.visible = false;
    groundShadowMesh.renderOrder = 2;
    sceneHolder.add(groundShadowMesh);

    const wallGeo = new THREE.PlaneGeometry(30, 30);
    const wallMat = new THREE.ShadowMaterial({
        color: 0x5A5A7A,
        opacity: 0.32,
        transparent: true,
        depthWrite: false
    });
    backWallMesh = new THREE.Mesh(wallGeo, wallMat);
    backWallMesh.position.set(0, 1.2, -2.6);
    backWallMesh.receiveShadow = true;
    backWallMesh.visible = false;
    sceneHolder.add(backWallMesh);

    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2();

    if (typeof bindCamera3DControls === "function") bindCamera3DControls();
}

function resizeCanvas() {
    const w = Math.max(1, canvasHost.clientWidth);
    const h = Math.max(1, canvasHost.clientHeight);
    //  ? ?/4
    const dpr = Math.min(window.devicePixelRatio || 1, lowSpecMode ? 1 : 2);

    CANVAS_W = w; CANVAS_H = h;

    previewCanvas.width = Math.floor(w * dpr);
    previewCanvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (renderer) {
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        ensureBlurTargets(w, h);
    }
    updateCamera();
    redrawPreview();
}

// ============================================================
// Tooltip  label ?
// ============================================================
function injectTooltips() {
    //  ID i18n  key
    const tooltipMap = {
        // ----  ----
        "pinRadius":            "pin_radius_desc",
        "decorSizeSlider":      "decor_size_desc",
        "selDecorSize":         "decor_size_desc",
        "selDecorColor":        "decor_color_desc",
        "decorTypeSelect":      "decor_type_desc",
        "decorMatSelect":       "decor_mat_desc",
        "decorWeightSelect":    "decor_weight_desc",
        "selDecorType":         "decor_type_desc",
        "selDecorMat":          "decor_mat_desc",
        "selDecorWeight":       "decor_weight_desc",

        // ----  ----
        "clothColor":           "base_color_desc",
        "materialPreset":       "mat_preset_desc",
        "pbrTextureSelect":     "pbr_tex_desc",
        "textureFilterSelect":  "tex_filter_desc",
        "filterStrength":       "tex_filter_strength_desc",
        "pbrTextureSize":       "pbr_tex_size_desc",
        "pbrNormalScale":       "pbr_normal_scale_desc",
        "pbrNoiseStyle":        "pbr_noise_style_desc",
        "pbrNoiseIntensity":    "pbr_noise_intensity_desc",
        "pbrNoiseSize":         "pbr_noise_size_desc",

        // ----  ----
        "physicsPreset":        "preset_title_desc",
        "stiffness":            "stiff_desc",
        "maxStretch":           "max_stretch_desc",
        "damping":              "damp_desc",
        "gravity":              "gravity_desc",
        "mass":                 "mass_desc",
        "simMult":              "sim_mult_desc",
        "meshRes":              "mesh_res_desc",
        "constraintIterations": "constraint_iterations_desc",
        "physicsHz":            "physics_hz_desc",
        "collisionRadius":      "collision_radius_desc",
        "collisionForce":       "collision_force_desc",
        "collisionIters":       "collision_iters_desc",
        "collisionQuality":     "collision_quality_desc",

        // ----  ----
        "wind":                 "wind_strength_desc",
        "windDir":              "wind_dir_desc",
        "windNoiseAmp":         "wind_noise_amp_desc",
        "windRandom":           "wind_random_desc",
        "windSpeed":            "wind_speed_desc",

        // ----  ----
        "plasticityRate":       "plasticity_rate_desc",
        "plasticityThreshold":  "plasticity_threshold_desc",
        "plasticityRecovery":   "plasticity_recovery_desc",
        "plasticityMax":        "plasticity_max_desc",

        // ----  ----
        "bendStiffness":        "bend_stiffness_desc",
        "shearStiffness":       "shear_stiffness_desc",
        "stiffX":               "stiff_x_desc",
        "stiffY":               "stiff_y_desc",
        "springDamping":        "spring_damping_desc",

        // ----  ----
        "windSpatialFreq":      "wind_spatial_freq_desc",
        "windZ":                "wind_z_desc",

        // ----  ----
        "gravityAngle":         "gravity_angle_desc",
        "groundY":              "ground_y_desc",
        "groundFriction":       "ground_friction_desc",

        // ----  ----
        "collisionFriction":    "collision_friction_desc",
        "dragStrength":         "drag_strength_desc",
        "dragResistance":       "drag_resistance_desc",
        "airDampingExp":        "air_damping_exp_desc",
        "maxVelocity":          "max_velocity_desc",
        "velocityRetention":    "velocity_retention_desc",

        // ----  ----
        "lightIntensity":       "light_intensity_desc",
        "lightColor":           "light_color_desc",
        "roughness":            "roughness_desc",
        "metalness":            "metalness_desc",
        "opacity":              "opacity_desc",
        "lightStyle":           "light_style_desc",
        "toonSteps":            "toon_steps_desc",
        "holoIntensity":        "fx_holo_intensity_desc",
        "lightX":               "light_x_desc",
        "lightY":               "light_y_desc",
        "lightZ":               "light_z_desc",

        // ----  ----
        "dragRadius":           "grab_radius_desc",
        "knifeRadius":          "knife_radius_desc",
        "maxDragDistance":      "max_drag_dist_desc",
        "tearThreshold":        "tear_threshold_desc",
        "dragDepthSelect":      "drag_depth_desc",
        "rotXSlider":           "cloth_rotate_x_desc",
        "rotYSlider":           "cloth_rotate_y_desc",
        "rotZSlider":           "cloth_rotate_z_desc",

        // ----  ----
        "blurStrength":         "blur_strength_desc",
        "thicknessSize":        "th_size_desc",
        "thicknessColor":       "th_color_desc",
        "outlineThick":         "out_thick_desc",
        "outlineColor":         "out_color_desc",

        // ----  ----
        "evapSpeed":            "evap_speed_desc",
        "waterDropSize":        "water_drop_size_desc",
        "waterDropDensity":     "water_drop_density_desc",
        "waterNormalIntensity": "water_normal_intensity_desc",

        // ----  ----
        "bgColor":              "bg_color_desc",
        "bgScale":              "bg_scale_desc",
        "bgX":                  "bg_x_desc",
        "bgY":                  "bg_y_desc",
        "zoom":                 "cam_zoom_desc",
        "camX":                 "cam_left_desc",
        "camY":                 "cam_up_desc",

                // ---- ?---
        "matTransmission":      "mat_transmission_desc",
        "matClearcoat":         "mat_clearcoat_desc",
        "matIor":               "mat_ior_desc",
        "matThickness":         "mat_thickness_desc",
        "matAttenuation":       "mat_attenuation_desc",
        "matAttenuationColor":  "mat_attenuation_color_desc",
        "matIridescence":       "mat_iridescence_desc",
        "matIridescenceIor":    "mat_iridescence_ior_desc",
        "matSheen":             "mat_sheen_desc",
        "matSheenColor":        "mat_sheen_color_desc",
        "matSheenRoughness":    "mat_sheen_roughness_desc",
        //  WebGPU ?       "matAnisotropy":        "mat_anisotropy_desc",
        "matAnisotropyRotation":"mat_anisotropy_rotation_desc",
        "matDispersion":        "mat_dispersion_desc",
        "matSpecularIntensity": "mat_specular_intensity_desc",
        "matSpecularColor":     "mat_specular_color_desc",
        "matIridescenceThicknessMin": "mat_irid_thickness_min_desc",
        "matIridescenceThicknessMax": "mat_irid_thickness_max_desc",
        "matRetroreflectivity": "mat_retroreflectivity_desc",
    };

    //  data-tip ?toggle-label tooltip?
    document.querySelectorAll('.toggle-label[data-tip]').forEach(label => {
        if (label.querySelector('.tooltip-wrap')) return;
        const descKey = label.getAttribute('data-tip');
        if (!descKey) return;
        if (label.hasAttribute('data-i18n')) {
            const key = label.getAttribute('data-i18n');
            label.removeAttribute('data-i18n');
            const span = document.createElement('span');
            span.setAttribute('data-i18n', key);
            span.innerHTML = label.innerHTML;
            label.innerHTML = '';
            label.appendChild(span);
        }
        const tip = document.createElement('span');
        tip.className = 'tooltip-wrap';
        tip.innerHTML = `<i class="fa-solid fa-circle-question"></i><span class="tooltip-text" data-i18n="${descKey}"></span>`;
        label.appendChild(tip);
    });

    document.querySelectorAll('.ctrl label').forEach(label => {
        //  tooltip 
        if (label.querySelector('.tooltip-wrap')) return;

        // IDfor ?ctrl input/select
        let controlId = label.getAttribute('for');
        if (!controlId) {
            const ctrl = label.closest('.ctrl');
            if (ctrl) {
                const el = ctrl.querySelector('input[id], select[id]');
                if (el) controlId = el.id;
            }
        }
        if (!controlId) return;

        const descKey = tooltipMap[controlId];
        if (!descKey) return;

        // label data-i18nspantooltip
        if (label.hasAttribute('data-i18n')) {
            const key = label.getAttribute('data-i18n');
            label.removeAttribute('data-i18n');
            const span = document.createElement('span');
            span.setAttribute('data-i18n', key);
            span.innerHTML = label.innerHTML;
            label.innerHTML = '';
            label.appendChild(span);
        }

        //  tooltip 
        const tip = document.createElement('span');
        tip.className = 'tooltip-wrap';
        tip.innerHTML = `<i class="fa-solid fa-circle-question"></i><span class="tooltip-text" data-i18n="${descKey}"></span>`;
        label.appendChild(tip);
    });

    //  tooltip 
    if (window.updateLanguage) {
        
        window.updateLanguage(window.currentLang || 'zh');
    }
}

function getPointerClient(e) {
    if (e.touches && e.touches.length) return { x: e.touches[0].clientX, y: e.touches[0].clientY };
    if (e.changedTouches && e.changedTouches.length) return { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
    return { x: e.clientX, y: e.clientY };
}

function getPreviewPointer(e) {
    if (!loadedImage) return { x: 0, y: 0 };
    const rect = canvasHost.getBoundingClientRect();
    const { x: cx, y: cy } = getPointerClient(e);

    const imgW = loadedImage.width, imgH = loadedImage.height;
    const scale = Math.min(rect.width / imgW, rect.height / imgH);
    const dw = imgW * scale, dh = imgH * scale;
    const dx = (rect.width - dw) / 2, dy = (rect.height - dh) / 2;

    let u = (cx - rect.left - dx) / dw;
    let v = (cy - rect.top - dy) / dh;

    u = Math.max(0, Math.min(1, u));
    v = Math.max(0, Math.min(1, v));

    let maxW = BOUND_SCALE * 2 * 0.95;
    let maxH = maxW;
    if (imgAspect >= 1) {
        maxH = maxW / imgAspect;
    } else {
        maxW = maxH * imgAspect;
    }

    let x = u * maxW - maxW / 2;
    let y = maxH / 2 - v * maxH;

    if (flipH) x = -x;
    if (flipV) y = -y;
    return { x, y };
}

function getNDCFromClient(cx, cy) {
    const rect = canvasHost.getBoundingClientRect();
    return new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
}

function getNDC(e) {
    const { x: cx, y: cy } = getPointerClient(e);
    return getNDCFromClient(cx, cy);
}

const dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
// Matrix4?
const _holderInv = new THREE.Matrix4();

//  1~8  /2???//
const QUICK_PIN_KEYS = {
    "1": "top", "2": "top2", "3": "top3", "4": "top5",
    "5": "corners", "6": "frame", "7": "sides", "8": "clear"
};

window.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target && e.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable)) return;
    const key = QUICK_PIN_KEYS[e.key];
    if (!key) return;
    const btn = document.querySelector('.quick-pin-btn[data-quickpin="' + key + '"]');
    if (btn) { btn.click(); e.preventDefault(); }
});

//  true
function tryStartPinDrag(e) {
    if (!pinDragEnabled || !clothMesh || !cloth) return false;

    raycaster.setFromCamera(getNDC(e), camera);
    const hits = raycaster.intersectObject(clothMesh, true);
    const hitPoint = new THREE.Vector3();
    if (hits.length > 0) {
        hitPoint.copy(hits[0].point);
    } else {
        const plane = new THREE.Plane(getDragPlaneNormal(new THREE.Vector3()), 0);
        if (!raycaster.ray.intersectPlane(plane, hitPoint)) return false;
    }
    //  holder ?
    if (sceneHolder) hitPoint.applyMatrix4(new THREE.Matrix4().copy(sceneHolder.matrixWorld).invert());

    const grabR = parseFloat(dragRadiusSlider.value) || 0.2;
    const grabR2 = (grabR * 1.4) * (grabR * 1.4);
    let nearestPin = -1, bestD = grabR2;
    for (let i = 0; i < cloth.particles.length; i++) {
        const p = cloth.particles[i];
        if (!p.pinned) continue;
        const d2 = (p.x - hitPoint.x) ** 2 + (p.y - hitPoint.y) ** 2 + (p.z - hitPoint.z) ** 2;
        if (d2 < bestD) { bestD = d2; nearestPin = i; }
    }
    if (nearestPin < 0) return false;

    //  
    const anchorP = cloth.particles[nearestPin];
    draggedParticles = [];

    //  ix/iy ? 
    // //
    const pinSet = new Set();
    const byGrid = new Map();   // "ix,iy" particle index
    for (let i = 0; i < cloth.particles.length; i++) {
        const p = cloth.particles[i];
        if (!p.pinned) continue;
        pinSet.add(i);
        byGrid.set(p.ix + "," + p.iy, i);
    }
    const cluster = new Set();
    const queue = [nearestPin];
    while (queue.length) {
        const idx = queue.pop();
        if (cluster.has(idx) || !pinSet.has(idx)) continue;
        cluster.add(idx);
        const p = cloth.particles[idx];
        // 8 ?
        for (let ddx = -1; ddx <= 1; ddx++) {
            for (let ddy = -1; ddy <= 1; ddy++) {
                if (ddx === 0 && ddy === 0) continue;
                const ni = byGrid.get((p.ix + ddx) + "," + (p.iy + ddy));
                if (ni !== undefined && !cluster.has(ni)) queue.push(ni);
            }
        }
    }

    for (const idx of cluster) {
        const p = cloth.particles[idx];
        draggedParticles.push({
            index: idx,
            ox: p.x - hitPoint.x,
            oy: p.y - hitPoint.y,
            oz: p.z - hitPoint.z
        });
    }
    if (!draggedParticles.length) return false;

    draggingPins = true;
    dragOrigin.copy(hitPoint);
    dragPlane.setFromNormalAndCoplanarPoint(getDragPlaneNormal(new THREE.Vector3()), hitPoint);
    markDragStart(e);
    return true;
}

// 3D ?
function getDragPlaneNormal(out) {
    out.set(0, 0, 1);
    if (sceneHolder) out.applyQuaternion(sceneHolder.quaternion);
    return out;
}

function tryStartDrag(e) {
    if (!isSimulating) return false;
    if (!clothMesh || !cloth) return false;

    raycaster.setFromCamera(getNDC(e), camera);
    const hits = raycaster.intersectObject(clothMesh, true);

    let hitPoint = new THREE.Vector3();

    if (hits.length > 0) {
        hitPoint.copy(hits[0].point);
    } else {
        const plane = new THREE.Plane(getDragPlaneNormal(new THREE.Vector3()), 0);
        const intersectRes = raycaster.ray.intersectPlane(plane, hitPoint);
        if (!intersectRes) return false;
    }
    //  holder ?
    // hits[0].point ?**cloth.particles holder ?
// 3D ?
    // "?
    if (sceneHolder) hitPoint.applyMatrix4(_holderInv.copy(sceneHolder.matrixWorld).invert());

    draggedParticles = [];
    draggingPins = false;
    dragOrigin.copy(hitPoint);


    if (dragMode === "single") {
        let nearest = -1, minD = Infinity;
        for (let i = 0; i < cloth.particles.length; i++) {
            const p = cloth.particles[i];
            if (p.pinned) continue;
            const d = (p.x - hitPoint.x) ** 2 + (p.y - hitPoint.y) ** 2 + (p.z - hitPoint.z) ** 2;
            if (d < minD) { minD = d; nearest = i; }
        }
        if (nearest >= 0) {
            const p = cloth.particles[nearest];
            draggedParticles.push({
                index: nearest,
                ox: p.x - hitPoint.x,
                oy: p.y - hitPoint.y,
                oz: p.z - hitPoint.z
            });
        }
    } else {
        const radius = parseFloat(dragRadiusSlider.value);
        const r2 = radius * radius;
        for (let i = 0; i < cloth.particles.length; i++) {
            const p = cloth.particles[i];
            if (p.pinned) continue;
            const d2 = (p.x - hitPoint.x) ** 2 + (p.y - hitPoint.y) ** 2 + (p.z - hitPoint.z) ** 2;
            if (d2 < r2) {
                draggedParticles.push({
                    index: i,
                    ox: p.x - hitPoint.x,
                    oy: p.y - hitPoint.y,
                    oz: p.z - hitPoint.z
                });
            }
        }
    }

    if (draggedParticles.length > 0) {
        // ?"?
        computeDragReach(draggedParticles[0].index);
        dragPlane.setFromNormalAndCoplanarPoint(getDragPlaneNormal(new THREE.Vector3()), hitPoint);
        markDragStart(e);
        //  ?
        dragSfxLastAt = performance.now();
        dragSfxLastPos.copy(hitPoint);
        //  
        if (window.ClothSFX) { window.ClothSFX.unlock(); window.ClothSFX.dragStart(); }
        return true;
    }
    return false;
}

// ==============================================================
//  
// ==============================================================
// drawTearSpot ? ?
// radius*canvas.width*1.8 ?.05  184 ?
//  85  ?2~3 
//  1 ""?
// ?
// ?
/**
 * 刀割/撕扯：把整个格子（两个三角）一起删掉，并在洞口补一圈半格宽的撕边。
 * 只删一个三角会留下"半个格子还连着布"的对角线 —— 屏幕上就是那根怎么也割不断的细丝。
 */
function paintCutCell(f, fray) {
    if (!tearCtx || !cloth) return;
    // 永远以整格为单位取顶点：格子的偶数三角是 a(左上) b(右上) c(左下)，
    // 奇数三角是 b d c（d 在右下）。用 (f>>1)*2 取偶数三角再拼出四边形，
    // 免得拿到奇数三角时把 b 当成 d，画成一条退化的两边形。
    const g = (f >> 1) * 2;
    const a = cloth.originalIndexList[g * 3];
    const b = cloth.originalIndexList[g * 3 + 1];
    const c = cloth.originalIndexList[g * 3 + 2];
    const d = cloth.originalIndexList[(g + 1) * 3 + 1];
    const A = cloth.particles[a], B = cloth.particles[b], C = cloth.particles[c], D = cloth.particles[d];
    if (!A || !B || !C || !D) return;

    const w = tearCanvas.width, h = tearCanvas.height;
    const rX = cloth.resX, rY = cloth.resY;
    const toPx = (p) => [(p.ix / rX) * w, (1 - p.iy / rY) * h];
    const [ax, ay] = toPx(A), [bx, by] = toPx(B), [cx, cy] = toPx(C), [dx, dy] = toPx(D);
    const cellPx = Math.min(w / Math.max(1, rX), h / Math.max(1, rY));

    tearCtx.save();
    // 整格填黑：四边形 a-b-d-c（两个三角拼起来的那个格子）
    tearCtx.beginPath();
    tearCtx.moveTo(ax, ay); tearCtx.lineTo(bx, by); tearCtx.lineTo(dx, dy); tearCtx.lineTo(cx, cy);
    tearCtx.closePath();
    tearCtx.fillStyle = '#000000';
    tearCtx.fill();

    if (fray) {
        // 半格宽的撕边：沿着四条边往外撒短促的纤维，长度不超过半格，
        // 让洞口看起来是被扯开的，而不是被橡皮擦擦出一个方块。
        tearCtx.strokeStyle = 'rgba(0,0,0,0.85)';
        tearCtx.lineCap = 'round';
        const quad = [[ax, ay, bx, by], [bx, by, dx, dy], [dx, dy, cx, cy], [cx, cy, ax, ay]];
        const half = cellPx * 0.5;
        for (const [x1, y1, x2, y2] of quad) {
            const len = Math.hypot(x2 - x1, y2 - y1);
            if (len < 1) continue;
            const nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
            const steps = Math.max(3, Math.floor(len / Math.max(2, cellPx * 0.28)));
            for (let s = 0; s < steps; s++) {
                const t = (s + 0.5) / steps;
                const px = x1 + (x2 - x1) * t, py = y1 + (y2 - y1) * t;
                const reach = half * (0.25 + Math.random() * 0.75);
                tearCtx.lineWidth = 1 + Math.random() * 0.8;
                tearCtx.beginPath();
                tearCtx.moveTo(px, py);
                tearCtx.lineTo(px + nx * reach + (Math.random() - 0.5) * 2,
                               py + ny * reach + (Math.random() - 0.5) * 2);
                tearCtx.stroke();
            }
        }
    }

    tearCtx.restore();
    if (tearTexture) tearTexture.needsUpdate = true;
}

/** 旧接口保留：按三角画（只有非成对调用时才会用到） */
function paintCutFace(ia, ib, ic, fray) {
    if (!tearCtx || !cloth) return;
    const A = cloth.particles[ia], B = cloth.particles[ib], C = cloth.particles[ic];
    if (!A || !B || !C) return;

    const w = tearCanvas.width, h = tearCanvas.height;
    const rX = cloth.resX, rY = cloth.resY;
    const ax = (A.ix / rX) * w, ay = (1 - A.iy / rY) * h;
    const bx = (B.ix / rX) * w, by = (1 - B.iy / rY) * h;
    const cx = (C.ix / rX) * w, cy = (1 - C.iy / rY) * h;

    tearCtx.save();
    tearCtx.beginPath();
    tearCtx.moveTo(ax, ay); tearCtx.lineTo(bx, by); tearCtx.lineTo(cx, cy);
    tearCtx.closePath();
    tearCtx.fillStyle = '#000000';
    tearCtx.fill();

    // ?
    // ?10 ?048  10px 5px?
    // ?
    //  1/8?2px?
    const cellPx = Math.min(w / Math.max(1, rX), h / Math.max(1, rY));
    tearCtx.strokeStyle = 'rgba(0,0,0,0.92)';
    tearCtx.lineWidth = Math.min(2.5, Math.max(1.5, cellPx * 0.10));
    tearCtx.stroke();

    if (fray) {
        // ?
        // ?
        const edges = [[ax, ay, bx, by], [bx, by, cx, cy], [cx, cy, ax, ay]];
        tearCtx.lineWidth = 3;
        for (const [x1, y1, x2, y2] of edges) {
            const len = Math.hypot(x2 - x1, y2 - y1);
            if (len < 2) continue;
            const nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
            const steps = Math.max(2, Math.floor(len / 22));
            for (let s = 0; s < steps; s++) {
                const t = (s + Math.random() * 0.7) / steps;
                const px = x1 + (x2 - x1) * t, py = y1 + (y2 - y1) * t;
                const reach = 3 + Math.random() * 9;
                tearCtx.beginPath();
                tearCtx.moveTo(px, py);
                tearCtx.lineTo(px + nx * reach, py + ny * reach);
                tearCtx.stroke();
            }
        }
    }

    tearCtx.restore();
    if (tearTexture) tearTexture.needsUpdate = true;
}

/** cloth.cutFaces  /  */
function repaintCutFaces(targetCloth) {
    if (!tearCtx || !targetCloth || !targetCloth.cutFaces) return;
    const list = targetCloth.originalIndexList;
    for (let f = 0; f < targetCloth.cutFaces.length; f++) {
        if (!targetCloth.cutFaces[f]) continue;
        paintCutFace(list[f * 3], list[f * 3 + 1], list[f * 3 + 2], false);
    }
}

/**
 * ?* Cloth cloth.facesOfEdge
 *  4000 ?~2 ?*/
/**
 * ?
 * ??
 * ?
 */
function severFaceAndEdges(f, fray) {
    if (!cloth) return 0;
    if (cloth.cutFaces[f]) return 0;

    const a = cloth.originalIndexList[f * 3];
    const b = cloth.originalIndexList[f * 3 + 1];
    const c = cloth.originalIndexList[f * 3 + 2];

    cloth.cutFaces[f] = 1;
    const idxArr = cloth.mesh.geometry.index.array;
    const tIdxArr = cloth.thicknessGeometry.index.array;
    idxArr[f * 3] = 0; idxArr[f * 3 + 1] = 0; idxArr[f * 3 + 2] = 0;
    tIdxArr[f * 3] = 0; tIdxArr[f * 3 + 1] = 0; tIdxArr[f * 3 + 2] = 0;

    // 贴图按整格画（半边三角单独被删时也画整格，保证洞口和几何一致）
    paintCutCell((f >> 1) * 2, fray);
    spawnClothDebris(a, b, c);

    // ?
    // 
    // ?
    const nv = cloth.particles.length;
    const tri = [a, b, c];
    for (let e = 0; e < 3; e++) {
        const i0 = tri[e], i1 = tri[(e + 1) % 3];
        const key = i0 < i1 ? i0 * nv + i1 : i1 * nv + i0;
        const anyMap = cloth.springOfEdgeAny;
        const sIdx = anyMap ? anyMap.get(key) : cloth.springOfEdge.get(key);
        if (sIdx === undefined) continue;
        const s = cloth.springs[sIdx];
        if (!s || s.broken) continue;
        s.broken = true;
        breakBendSpringsAcross(i0, i1);
    }
    return 1;
}

function removeFacesForEdge(i, j, fray) {
    if (!cloth || !cloth.facesOfEdge) return 0;
    const n = cloth.particles.length;
    const u = i < j ? i : j, v = i < j ? j : i;
    const faces = cloth.facesOfEdge.get(u * n + v);
    if (!faces) return 0;

    let removed = 0;
    // 一条边只属于 1~2 个三角，每个三角所在格子由 (f >> 1) 标识（索引是按
    // a-b-c / b-d-c 成对生成的，所以 f^1 就是同格子的另一半三角）。
    // 刀割不能只删这半边：否则整格留下是一条对角线，视觉上"已经割断却还连着"。
    // 先把两个三角都删掉，再统一画一遍整格（洞口宽度正好一格，边缘带半格撕边）。
    const cellPairs = [];
    for (let fIdx = 0; fIdx < faces.length; fIdx++) {
        const f = faces[fIdx];
        const cell = f >> 1;
        if (cellPairs.indexOf(cell) === -1) cellPairs.push(cell);
    }
    for (let p = 0; p < cellPairs.length; p++) {
        const cell = cellPairs[p];
        removed += severFaceAndEdges(cell * 2, fray);
        removed += severFaceAndEdges(cell * 2 + 1, fray);
    }
    // ---- 额外破边：只删三角还不够，挡不住"细丝" ----
    // 撕扯/刀割最常见的一根细丝是：三角删掉了，可它所在格子的另外三条边还挂着，
    // 编号里剩下的那条对角线（或邻格的一条边）被拉长后就在屏幕上拉出一道长条。
    // 因此把这两格（cell 与 cell^1 所在格）的全部 4 条边都断开：
    // 洞口从"一格宽"变成"一个小方格"，边缘干净，不会再留长条。
    // 代价是纹路纹理上洞口略微变大 —— 比拉丝好看，也是用户明确要的"精细"。
    const idxArr = cloth.mesh.geometry.index.array;
    const list = cloth.originalIndexList;
    const nv = cloth.particles.length;
    const addCellEdges = (cell) => {
        for (const f of [cell * 2, cell * 2 + 1]) {
            for (let e = 0; e < 3; e++) {
                const ia = list[f * 3 + e], ib = list[f * 3 + (e + 1) % 3];
                if (ia === undefined || ib === undefined) continue;
                const key = ia < ib ? ia * nv + ib : ib * nv + ia;
                const anyMap = cloth.springOfEdgeAny;
                const sIdx = anyMap ? anyMap.get(key) : cloth.springOfEdge.get(key);
                if (sIdx === undefined) continue;
                const s = cloth.springs[sIdx];
                if (!s || s.broken) continue;
                s.broken = true;
                breakBendSpringsAcross(ia, ib);
            }
        }
    };
    for (let p = 0; p < cellPairs.length; p++) {
        const cell = cellPairs[p];
        addCellEdges(cell);
        addCellEdges(cell ^ 1);
    }
    return removed;
}

/** 撕开一根结构弹簧：删掉两侧三角、同步断开跨缝的弯曲弹簧 */
function breakSpringAndOpen(sIdx, fray) {
    const s = cloth.springs[sIdx];
    if (s.broken) return false;
    s.broken = true;
    removeFacesForEdge(s.i, s.j, fray);
    //  
    // bendSprings ?i, i+2) 
    // ?
    // ""?
    breakBendSpringsAcross(s.i, s.j);
    return true;
}

/**
 * ?i,j)"?*  a bab ?*/
function breakBendSpringsAcross(i, j) {
    if (!cloth || !cloth.bendSprings) return 0;
    const pa = cloth.particles[i], pb = cloth.particles[j];
    if (!pa || !pb) return 0;

    // ""
    const mx = (pa.x + pb.x) * 0.5;
    const my = (pa.y + pb.y) * 0.5;
    const mz = (pa.z + pb.z) * 0.5;
    const reach = (cloth.baseRestLength || 0.03) * 0.75;

    let n = 0;
    for (let k = 0; k < cloth.bendSprings.length; k++) {
        const bs = cloth.bendSprings[k];
        if (bs.broken) continue;
        const q1 = cloth.particles[bs.i], q2 = cloth.particles[bs.j];
        if (!q1 || !q2) continue;
        const bx = (q1.x + q2.x) * 0.5;
        const by = (q1.y + q2.y) * 0.5;
        const bz = (q1.z + q2.z) * 0.5;
        if (Math.hypot(bx - mx, by - my, bz - mz) > reach) continue;

        // 
        const side1 = (pa.x - q1.x) * (pb.y - q1.y) - (pa.y - q1.y) * (pb.x - q1.x);
        const side2 = (pa.x - q2.x) * (pb.y - q2.y) - (pa.y - q2.y) * (pb.x - q2.x);
        if (side1 * side2 >= 0) continue;

        bs.broken = true;
        n++;
    }
    return n;
}

/** 沿一段线段断开横跨它的弯曲弹簧 */
function breakBendSpringsAlong(ax, ay, az, bx, by, bz, radius) {
    if (!cloth || !cloth.bendSprings) return 0;
    let n = 0;
    for (let k = 0; k < cloth.bendSprings.length; k++) {
        const bs = cloth.bendSprings[k];
        if (bs.broken) continue;
        const q1 = cloth.particles[bs.i], q2 = cloth.particles[bs.j];
        if (!q1 || !q2) continue;
        const mx = (q1.x + q2.x) * 0.5;
        const my = (q1.y + q2.y) * 0.5;
        const mz = (q1.z + q2.z) * 0.5;
        if (pointSegmentDistance3D(mx, my, mz, ax, ay, az, bx, by, bz) >= radius) continue;
        bs.broken = true;
        n++;
    }
    return n;
}

/**
 * ?
 *
 * ?
 * ??
 * ?
 *
 * 
 *  / ?
 */
function pruneLooseThreads() {
    if (!cloth || !cloth.particles || !cloth.springs) return 0;
    const n = cloth.particles.length;
    if (!cloth._ufPar || cloth._ufPar.length !== n) cloth._ufPar = new Int32Array(n);
    const par = cloth._ufPar;
    for (let i = 0; i < n; i++) par[i] = i;
    const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    const springs = cloth.springs;
    for (let k = 0; k < springs.length; k++) {
        const s = springs[k];
        if (s.broken || s.type !== "structural") continue;
        const ra = find(s.i), rb = find(s.j);
        if (ra !== rb) par[ra] = rb;
    }

    let cut = 0;
    // ?springs ?
    for (let k = 0; k < springs.length; k++) {
        const s = springs[k];
        if (s.broken || s.type === "structural") continue;
        if (find(s.i) !== find(s.j)) { s.broken = true; cut++; }
    }
    const bends = cloth.bendSprings;
    if (bends) {
        for (let k = 0; k < bends.length; k++) {
            const s = bends[k];
            if (s.broken) continue;
            if (find(s.i) !== find(s.j)) { s.broken = true; cut++; }
        }
    }
    if (cut > 0 && cloth.wake) cloth.wake();
    return cut;
}

/**
 * 删掉"跨块三角"：三个顶点分属不同的连通分量时，这个三角已经不是布料的一部分，
 * 而是一条被拉长的桥接面片（屏幕上就是一道长条 / 拉丝）。
 * 只动几何索引，不动弹簧（弹簧由 pruneLooseThreads 收尾）。
 */
function pruneBridgedFaces() {
    if (!cloth || !cloth.particles || !cloth.springs) return 0;
    const n = cloth.particles.length;
    if (!cloth._ufPar || cloth._ufPar.length !== n) cloth._ufPar = new Int32Array(n);
    const par = cloth._ufPar;
    for (let i = 0; i < n; i++) par[i] = i;
    const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    const springs = cloth.springs;
    for (let k = 0; k < springs.length; k++) {
        const s = springs[k];
        if (s.broken || s.type !== "structural") continue;
        const ra = find(s.i), rb = find(s.j);
        if (ra !== rb) par[ra] = rb;
    }

    const idxArr = cloth.mesh.geometry.index.array;
    const tIdxArr = cloth.thicknessGeometry ? cloth.thicknessGeometry.index.array : null;
    const list = cloth.originalIndexList;
    let cutFaces = 0;
    for (let f = 0; f < cloth.cutFaces.length; f++) {
        if (cloth.cutFaces[f]) continue;
        const ia = idxArr[f * 3], ib = idxArr[f * 3 + 1], ic = idxArr[f * 3 + 2];
        if (ia === 0 && ib === 0 && ic === 0) continue;
        const a = find(list[f * 3]), b = find(list[f * 3 + 1]), c = find(list[f * 3 + 2]);
        if (a === b && b === c) continue;
        cloth.cutFaces[f] = 1;
        idxArr[f * 3] = 0; idxArr[f * 3 + 1] = 0; idxArr[f * 3 + 2] = 0;
        if (tIdxArr) { tIdxArr[f * 3] = 0; tIdxArr[f * 3 + 1] = 0; tIdxArr[f * 3 + 2] = 0; }
        cutFaces++;
    }
    if (cutFaces > 0) {
        cloth.mesh.geometry.index.needsUpdate = true;
        if (cloth.thicknessGeometry) cloth.thicknessGeometry.index.needsUpdate = true;
        // 贴图：把被删的整格涂黑，免得白洞边缘漏出原图
        const cellHit = new Set();
        for (let f = 0; f < cloth.cutFaces.length; f++) {
            if (cloth.cutFaces[f]) continue;
            // 只处理刚删的那一批：靠"两个三角都删"判定（cell 的两半都为 1）
            const cell = f >> 1;
            if (cellHit.has(cell)) continue;
            if (cloth.cutFaces[cell * 2] && cloth.cutFaces[cell * 2 + 1]) {
                cellHit.add(cell);
                paintCutCell(cell * 2, false);
            }
        }
        cloth.wake();
    }
    return cutFaces;
}

function spawnClothDebris(idxA, idxB, idxC) {
    if (!cloth) return;
    if (debrisList.length >= MAX_DEBRIS) {
        const old = debrisList.shift();
        detachFromScene(old.mesh);
        old.mesh.geometry.dispose();
        if (old.mesh.material) old.mesh.material.dispose();
    }

    const pA = cloth.particles[idxA];
    const pB = cloth.particles[idxB];
    const pC = cloth.particles[idxC];

    const uA = new THREE.Vector2(pA.ix / cloth.resX, pA.iy / cloth.resY);
    const uB = new THREE.Vector2(pB.ix / cloth.resX, pB.iy / cloth.resY);
    const uC = new THREE.Vector2(pC.ix / cloth.resX, pC.iy / cloth.resY);

    const cx = (pA.x + pB.x + pC.x) / 3;
    const cy = (pA.y + pB.y + pC.y) / 3;
    const cz = (pA.z + pB.z + pC.z) / 3;

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute([
        pA.x - cx, pA.y - cy, pA.z - cz,
        pB.x - cx, pB.y - cy, pB.z - cz,
        pC.x - cx, pC.y - cy, pC.z - cz
    ], 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute([
        uA.x, uA.y,
        uB.x, uB.y,
        uC.x, uC.y
    ], 2));
    geom.computeVertexNormals();

    const useTex = textureEnabled && imageTexture;
    const mat = new THREE.MeshBasicNodeMaterial({
        color: useTex ? 0xffffff : new THREE.Color(currentClothColor),
        map: useTex ? imageTexture : null,
        side: THREE.DoubleSide,
        transparent: clothOpacity < 1.0,
        opacity: clothOpacity,
        depthWrite: true
    });

    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(cx, cy, cz);
    scene.add(mesh);

    debrisList.push({
        mesh: mesh,
        vx: (Math.random() - 0.5) * 0.03,
        vy: -0.01,
        vz: (Math.random() - 0.5) * 0.03,
        vrx: (Math.random() - 0.5) * 0.15,
        vry: (Math.random() - 0.5) * 0.15,
        vrz: (Math.random() - 0.5) * 0.15
    });
}

function updateDebris(dt) {
    for (let i = debrisList.length - 1; i >= 0; i--) {
        const d = debrisList[i];

        d.vy -= 2.5 * dt;
        d.vx *= 0.98; d.vy *= 0.98; d.vz *= 0.98;

        d.mesh.position.x += d.vx;
        d.mesh.position.y += d.vy;
        d.mesh.position.z += d.vz;

        d.mesh.rotation.x += d.vrx;
        d.mesh.rotation.y += d.vry;
        d.mesh.rotation.z += d.vrz;

        if (d.mesh.position.y < -2.5) {
            detachFromScene(d.mesh);
            d.mesh.geometry.dispose();
            if (d.mesh.material) d.mesh.material.dispose();
            debrisList.splice(i, 1);
        }
    }
}

//  ?new 
const _decorVX = new THREE.Vector3();
const _decorVY = new THREE.Vector3();
const _decorNormal = new THREE.Vector3();
const _decorForward = new THREE.Vector3();
const _decorUp = new THREE.Vector3();
const _decorRight = new THREE.Vector3();
const _decorTrueUp = new THREE.Vector3();
const _decorMat = new THREE.Matrix4();

function updateDecorations() {
    if (!cloth) return;
    //  ? 
    if (lowSpecMode) {
        updateDecorations._tick = (updateDecorations._tick || 0) + 1;
        if (updateDecorations._tick & 1) return;
    }
    for (let i = 0; i < decorations.length; i++) {
        //   d
        const d = decorations[i];
        if (d.particleIndex >= cloth.particles.length) continue;

        const p = cloth.particles[d.particleIndex];
        const ix = p.ix, iy = p.iy;
        const xR = Math.min(ix + 1, cloth.resX), yD = Math.min(iy + 1, cloth.resY);
        const pR = cloth.particles[iy * (cloth.resX + 1) + xR];
        const pD = cloth.particles[yD * (cloth.resX + 1) + ix];

        // 1. ?
        const vX = _decorVX.set(pR.x - p.x, pR.y - p.y, pR.z - p.z).normalize();
        const vY = _decorVY.set(pD.x - p.x, pD.y - p.y, pD.z - p.z).normalize();
        
        let normal = _decorNormal.crossVectors(vX, vY).normalize();
        if (normal.z < 0) {
            normal.negate();
            vX.negate(); 
        }

        // 2.  ()
        let zOffset = d.radius * 0.5; 
        if (d.weight === 'light') zOffset = d.radius * 0.8;
        else if (d.weight === 'heavy') zOffset = d.radius * 0.2;

        const matType = decorPlacementList[i] ? decorPlacementList[i].mat : 'plastic';
        if (matType === 'jelly') {
            zOffset += d.radius * 0.3; 
        }

        // 3. 
        d.mesh.position.set(
            p.x + normal.x * zOffset,
            p.y + normal.y * zOffset,
            p.z + normal.z * zOffset + 0.05 
        );

        // 4. 
        const forward = _decorForward.copy(normal);
        const up = _decorUp.copy(vY).negate(); 
        const right = _decorRight.crossVectors(up, forward).normalize();
        const trueUp = _decorTrueUp.crossVectors(forward, right).normalize();

        _decorMat.makeBasis(right, trueUp, forward);
        d.mesh.quaternion.setFromRotationMatrix(_decorMat);

        // 5. traverse?
        if (d._renderOrderMat !== matType) {
            d._renderOrderMat = matType;
            const ro = (matType === 'jelly') ? 1000 : 10;
            d.mesh.renderOrder = ro;
            d.mesh.traverse((child) => {
                if (child.isMesh) child.renderOrder = ro;
            });
        }
    }
}

//  ?
// 0.5 /?0~1?
const DRAG_SPEED_TO_NORM = 1.0 / 0.5;
let dragSfxLastAt = 0;
const dragSfxLastPos = new THREE.Vector3();

function updateDragTarget(e) {
    if (draggedParticles.length === 0) return;

    // 死区：按下之后先看指针在屏幕上真的挪了没有（见 DRAG_DEAD_ZONE_PX 的注释）。
    // 没挪够就一帧也不动布 —— 单击、按住不动都必须是零位移。
    const { x: cx, y: cy } = getPointerClient(e);
    const movedPx = Math.hypot(cx - dragDownClientX, cy - dragDownClientY);
    const deadPx = (e && e.touches) ? DRAG_DEAD_ZONE_TOUCH_PX : DRAG_DEAD_ZONE_PX;

    raycaster.setFromCamera(getNDC(e), camera);
    const newTarget = new THREE.Vector3();
    // 射线和拖拽平面平行时 intersectPlane 返回 null，newTarget 会保持 (0,0,0)。
    // 以前没检查返回值，直接拿去算目标点，布就被整体拽向原点（用户看到的就是
    // "点一下布自己往下塌一截"）。求不到交点就这一帧什么都不做。
    const hitPlane = raycaster.ray.intersectPlane(dragPlane, newTarget);
    if (!hitPlane) return;
    //  holder 3D ?
    if (sceneHolder) newTarget.applyMatrix4(_holderInv.copy(sceneHolder.matrixWorld).invert());

    if (!dragHasMoved) {
        if (movedPx < deadPx) return;           // 还没真的动手：不动布、也不记摩擦声
        dragHasMoved = true;
        rebaseDragOrigin(newTarget);            // 越过死区的那一帧只对齐原点，不产生位移
        return;
    }

    //  
    if (draggingPins && newTarget) {
        for (const item of draggedParticles) {
            const p = cloth.particles[item.index];
            p.x = newTarget.x + item.ox;
            p.y = newTarget.y + item.oy;
            p.z = newTarget.z + item.oz;
            // 
            p.oldX = p.x; p.oldY = p.y; p.oldZ = p.z;
        }
        if (cloth) cloth.wake();
        return;
    }

    if (newTarget) {
        let maxDist = parseFloat(maxDragDistanceSlider.value);
        if (dragMode === "tear") {
            maxDist = Infinity;
        }

        const response = sampleDragResponse(dragResistanceSample, newTarget, performance.now());
        const dist = newTarget.distanceTo(dragOrigin);
        //  ****?
        //  dist 0.12 ?
        //  RMS  0.076?
        // ""?
        if (window.ClothSFX && !draggingPins) {
            const nowMs = performance.now();
            const dtSec = Math.max(0.008, Math.min(0.12, (nowMs - dragSfxLastAt) / 1000));
            const stepDist = newTarget.distanceTo(dragSfxLastPos);
            // ?/25 ?0~1?5 /""
            const speedNorm = Math.min(1, (stepDist / dtSec) * DRAG_SPEED_TO_NORM);
            dragSfxLastAt = nowMs;
            dragSfxLastPos.copy(newTarget);
            // sfx ?
            window.ClothSFX.dragMove(speedNorm);
        }
        if (dist > maxDist) {
            const dir = newTarget.clone().sub(dragOrigin).normalize();
            newTarget.copy(dragOrigin).add(dir.multiplyScalar(maxDist));
        }

        if (dragDepthMode === 'outward') {
            newTarget.z += 1.0;
        } else if (dragDepthMode === 'inward') {
            newTarget.z -= 1.0;
        }

        // 以前这里还有一层「到最近固定点的球形钳制」：抓到点的布长 × 1.08 当半径。
        // 顶层被钉住、整块布垂下来时这点余量只剩几毫米，手一动目标点就被按在球面上
        // 定住不动（用户说的"拖拽严重不跟手"）；拖动固定点之后球心还会跑到别处，
        // 目标点被拽着横向滑。真正该管的是"别把布扯出固定框"和"别拉太远"，
        // 也就是下面的 dragBox 和 maxDist，物性交给求解器的拉伸上限。

        // 只有同一行/列的两侧确实都有固定点时才限制该方向，避免顶边钉住时锁死横向拖动。
        if (dragBox.has) {
            if (newTarget.x < dragBox.minX) newTarget.x = dragBox.minX;
            if (newTarget.x > dragBox.maxX) newTarget.x = dragBox.maxX;
            if (newTarget.y < dragBox.minY) newTarget.y = dragBox.minY;
            if (newTarget.y > dragBox.maxY) newTarget.y = dragBox.maxY;
            if (newTarget.z < dragBox.minZ) newTarget.z = dragBox.minZ;
            if (newTarget.z > dragBox.maxZ) newTarget.z = dragBox.maxZ;
        }

        for (const item of draggedParticles) {
            const p = cloth.particles[item.index];
            if (p.pinned) continue;

            const targetX = newTarget.x + item.ox;
            const targetY = newTarget.y + item.oy;
            const targetZ = newTarget.z + item.oz;

            moveDraggedParticle(p, targetX, targetY, targetZ, response, dragResistanceSample.dt);
        }

        if (dragMode === "tear" && !isTearingFrame) {
            isTearingFrame = true;
            requestAnimationFrame(() => {
                tearAtParticles();
                isTearingFrame = false;
            });
        }
    }
}

function endDrag() {
    const wasDragging = draggedParticles.length > 0;
    draggedParticles = [];
    draggingPins = false;
    dragHasMoved = false;
    //  
    if (wasDragging && window.ClothSFX) {
        window.ClothSFX.dragEnd();
        window.ClothSFX.release();
    }
}

/**
 *  pointercancel?* ?*
 * invMass = 0
 *  draggedParticles / multiTouchMap ?* ?*/
function forceReleaseAllDrags() {
    if (draggedParticles.length > 0) endDrag();
    if (multiTouchMap.size > 0) {
        for (const id of Array.from(multiTouchMap.keys())) endMultiDrag(id);
        multiTouchMap.clear();
    }
    draggedParticles = [];
    draggingPins = false;
    dragHasMoved = false;
    draggingDecorIndex = -1;
    isCutting = false;
    lastKnifePoint = null;
    isMovingCloth = false;
    isCanvasTouch = false;
    cam3DTouchLast = null;
    //  
    if (window.ClothSFX) { window.ClothSFX.dragEnd(); window.ClothSFX.cutEnd(); }
    if (cloth) cloth.wake();
}

function tearAtParticles() {
    if (!cloth || dragMode !== "tear") return;
    const maxS = parseFloat(tearThresholdSlider.value);
    let hasBroken = false;
    const brokenVerts = new Set();

    for (const item of draggedParticles) {
        const p = cloth.particles[item.index];
        if (p.pinned || !p.springs) continue;

        for (const sIdx of p.springs) {
            const s = cloth.springs[sIdx];
            if (s.broken) continue;

            const p1 = cloth.particles[s.i];
            const p2 = cloth.particles[s.j];
            const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y, p2.z - p1.z);

            if (dist > s.restLength * maxS) {
                hasBroken = true;
                brokenVerts.add(s.i);
                brokenVerts.add(s.j);
                // 沿撕裂点把布面撕开 1~2 格
                breakSpringAndOpen(sIdx, true);
            }
        }
    }

    // ---- 局部补扫：把"被手指附近"拉过阈值的弹簧都断开 ----
    // 以前只检查"被手指抓住的那几个点"的弹簧。别处被拉成细丝的地方没人管，
    // 布片之间就挂着一条长长的三角形细丝（用户看到"撕扯还有拉丝"）。
    // 但也不能整块布全扫：整块布下落、抖动时整体应变都会超过阈值，
    // 全扫等于把大半块布拆成碎片（实测撕一次就删掉 1300+ 个三角）。
    // 所以只在"抓着的手"周围 R 格内补扫，并把阈值抬高一点（悬垂本身不用断）。
    const R_CELLS = 5;
    const sweepTh = Math.max(maxS, 1.35);
    const rest0 = cloth.baseRestLength || 0.03;
    const R2 = (R_CELLS * rest0) * (R_CELLS * rest0);
    const centers = [];
    for (const item of draggedParticles) {
        const p = cloth.particles[item.index];
        if (p) centers.push(p);
    }
    if (centers.length) {
        for (let k = 0; k < cloth.springs.length; k++) {
            const s = cloth.springs[k];
            if (s.broken) continue;
            const p1 = cloth.particles[s.i];
            const p2 = cloth.particles[s.j];
            if (!p1 || !p2) continue;
            const ex = p2.x - p1.x, ey = p2.y - p1.y, ez = p2.z - p1.z;
            const d2 = ex * ex + ey * ey + ez * ez;
            const lim = s.restLength * sweepTh;
            if (d2 <= lim * lim) continue;
            // 只处理离抓取点足够近的
            let near = false;
            for (let q = 0; q < centers.length; q++) {
                const c = centers[q];
                const mdx = (p1.x + p2.x) * 0.5 - c.x;
                const mdy = (p1.y + p2.y) * 0.5 - c.y;
                const mdz = (p1.z + p2.z) * 0.5 - c.z;
                if (mdx * mdx + mdy * mdy + mdz * mdz <= R2) { near = true; break; }
            }
            if (!near) continue;
            hasBroken = true;
            brokenVerts.add(s.i);
            brokenVerts.add(s.j);
            breakSpringAndOpen(k, true);
        }
    }

    if (hasBroken) {
        // 撕扯也会留下跨块的"桥接三角"：三角还在索引里，但三个顶点分属两块布，
        // 渲染出来就是一根被拉成长条的面片（用户看到的"拉丝"）。
        // pruneLooseThreads 只砍弹簧不动索引，所以这里再补一刀：
        // 逐格检查三角的三个顶点是否还在同一连通分量里，不在就直接删掉这个三角。
        pruneBridgedFaces();

        //  
        if (window.ClothSFX) {
            const strength = Math.min(1, 0.25 + brokenVerts.size / 24);
            window.ClothSFX.tearBurst(strength);
        }
        cloth.mesh.geometry.index.needsUpdate = true;
        cloth.thicknessGeometry.index.needsUpdate = true;

        if (clothMesh.material.alphaMap !== tearTexture) {
            clothMesh.material.alphaMap = tearTexture;
            clothMesh.material.alphaTest = 0.05;
            clothMesh.material.transparent = true;
            clothMesh.material.depthWrite = true;
            clothMesh.material.needsUpdate = true;
        }
    }
}

function tryStartClothMove(e) {
    if (!cloth || !clothMesh) return false;
    
    // 
    if (typeof endDrag === 'function') endDrag();
    multiTouchMap.clear();

    raycaster.setFromCamera(getNDC(e), camera);
    const hits = raycaster.intersectObject(clothMesh, true);
    let hitPoint = new THREE.Vector3();
    
    if (hits.length > 0) {
        hitPoint.copy(hits[0].point);
    } else {
        // 
        if (!raycaster.ray.intersectPlane(clothMovePlane, hitPoint)) return false;
    }
    if (sceneHolder) hitPoint.applyMatrix4(new THREE.Matrix4().copy(sceneHolder.matrixWorld).invert());
    
    lastClothMovePoint = hitPoint.clone(); 
    clothMovePlane.setFromNormalAndCoplanarPoint(getDragPlaneNormal(new THREE.Vector3()), hitPoint);
    isMovingCloth = true;
    return true;
}

function updateClothMove(e) {
    if (!isMovingCloth || !lastClothMovePoint) return;
    raycaster.setFromCamera(getNDC(e), camera);
    const newPoint = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(clothMovePlane, newPoint)) return;
    if (sceneHolder) newPoint.applyMatrix4(new THREE.Matrix4().copy(sceneHolder.matrixWorld).invert());
    
    // 
    const dx = newPoint.x - lastClothMovePoint.x;
    const dy = newPoint.y - lastClothMovePoint.y;
    lastClothMovePoint.copy(newPoint);
    
    // 
    let hasPinned = false;
    for (let i = 0; i < cloth.particles.length; i++) {
        if (cloth.particles[i].pinned) {
            hasPinned = true;
            break;
        }
    }

    for (let i = 0; i < cloth.particles.length; i++) {
        const p = cloth.particles[i];
        
        if (hasPinned) {
            // 
            // 
            if (p.pinned) {
                p.x += dx;
                p.y += dy;
                p.oldX += dx;
                p.oldY += dy;
            }
        } else {
            // 
            //  oldX/oldY ?.9 
            p.x += dx;
            p.y += dy;
            p.oldX += dx * 0.9;
            p.oldY += dy * 0.9;
        }
    }
    // cloth.updateGeo()
    // animate() ?
}

function applyClothRotation(newRotX, newRotY, newRotZ) {
    if (!cloth || !cloth.particles) {
        prevRotX = newRotX;
        prevRotY = newRotY;
        prevRotZ = newRotZ;
        return;
    }

    // 
    const targetX = newRotX * Math.PI / 180;
    const targetY = newRotY * Math.PI / 180;
    const targetZ = newRotZ * Math.PI / 180;
    const prevX = prevRotX * Math.PI / 180;
    const prevY = prevRotY * Math.PI / 180;
    const prevZ = prevRotZ * Math.PI / 180;

    // 
    const deltaX = targetX - prevX;
    const deltaY = targetY - prevY;
    const deltaZ = targetZ - prevZ;

    if (Math.abs(deltaX) > 1e-5 || Math.abs(deltaY) > 1e-5 || Math.abs(deltaZ) > 1e-5) {
        // 1. ?
        let cx = 0, cy = 0, cz = 0;
        const n = cloth.particles.length;
        for (let p of cloth.particles) { cx += p.x; cy += p.y; cz += p.z; }
        cx /= n; cy /= n; cz /= n;

        const cosX = Math.cos(deltaX), sinX = Math.sin(deltaX);
        const cosY = Math.cos(deltaY), sinY = Math.sin(deltaY);
        const cosZ = Math.cos(deltaZ), sinZ = Math.sin(deltaZ);

        // 2. ?
        for (let p of cloth.particles) {
            // 
            let dx = p.x - cx;
            let dy = p.y - cy;
            let dz = p.z - cz;

            // X ?
            let ny = dy * cosX - dz * sinX;
            let nz = dy * sinX + dz * cosX;
            dy = ny; dz = nz;

            // Y ?
            let nx = dx * cosY + dz * sinY;
            nz = -dx * sinY + dz * cosY;
            dx = nx; dz = nz;

            // Z ?
            nx = dx * cosZ - dy * sinZ;
            ny = dx * sinZ + dy * cosZ;
            dx = nx; dy = ny;

            // 
            p.x = cx + dx;
            p.y = cy + dy;
            p.z = cz + dz;

            // ==============================================================
            //  oldX/Y/Z?
            // 
            // 
            // 
            // ==============================================================
            p.oldX += (p.x - p.oldX) * 0.1;
            p.oldY += (p.y - p.oldY) * 0.1;
            p.oldZ += (p.z - p.oldZ) * 0.1;
        }
    }

    prevRotX = newRotX;
    prevRotY = newRotY;
    prevRotZ = newRotZ;
}

function endClothMove() {
    isMovingCloth = false;
    lastClothMovePoint = null;
}

function tryStartMultiDrag(touch) {
    if (!isSimulating || !clothMesh || !cloth) return;
    const ndc = getNDCFromClient(touch.clientX, touch.clientY);
    raycaster.setFromCamera(ndc, camera);

    let hitPoint = new THREE.Vector3();
    const plane = new THREE.Plane(getDragPlaneNormal(new THREE.Vector3()), 0);
    if (!raycaster.ray.intersectPlane(plane, hitPoint)) return;
    if (sceneHolder) hitPoint.applyMatrix4(new THREE.Matrix4().copy(sceneHolder.matrixWorld).invert());

    const radius = parseFloat(dragRadiusSlider.value);
    const r2 = radius * radius;
    const grabbed = [];
    let grabbedPins = false;

    //  
    if (pinDragEnabled) {
        const pinR2 = (radius * 1.4) * (radius * 1.4);
        let nearestPin = -1, bestD = pinR2;
        for (let i = 0; i < cloth.particles.length; i++) {
            const p = cloth.particles[i];
            if (!p.pinned) continue;
            const d2 = (p.x - hitPoint.x) ** 2 + (p.y - hitPoint.y) ** 2 + (p.z - hitPoint.z) ** 2;
            if (d2 < bestD) { bestD = d2; nearestPin = i; }
        }
        if (nearestPin >= 0) {
            const anchorP = cloth.particles[nearestPin];
            //  8 
            const pinSet = new Set();
            const byGrid = new Map();
            for (let i = 0; i < cloth.particles.length; i++) {
                const p = cloth.particles[i];
                if (!p.pinned) continue;
                pinSet.add(i);
                byGrid.set(p.ix + "," + p.iy, i);
            }
            const cluster = new Set();
            const queue = [nearestPin];
            while (queue.length) {
                const idx = queue.pop();
                if (cluster.has(idx) || !pinSet.has(idx)) continue;
                cluster.add(idx);
                const p = cloth.particles[idx];
                for (let ddx = -1; ddx <= 1; ddx++) {
                    for (let ddy = -1; ddy <= 1; ddy++) {
                        if (ddx === 0 && ddy === 0) continue;
                        const ni = byGrid.get((p.ix + ddx) + "," + (p.iy + ddy));
                        if (ni !== undefined && !cluster.has(ni)) queue.push(ni);
                    }
                }
            }
            for (const idx of cluster) {
                const p = cloth.particles[idx];
                grabbed.push({ index: idx, ox: p.x - hitPoint.x, oy: p.y - hitPoint.y, oz: p.z - hitPoint.z });
            }
            grabbedPins = grabbed.length > 0;
        }
    }

    for (let i = 0; !grabbedPins && i < cloth.particles.length; i++) {
        const p = cloth.particles[i];
        if (p.pinned) continue;
        const d2 = (p.x - hitPoint.x) ** 2 + (p.y - hitPoint.y) ** 2 + (p.z - hitPoint.z) ** 2;
        if (d2 < r2) {
            grabbed.push({
                index: i,
                ox: p.x - hitPoint.x,
                oy: p.y - hitPoint.y,
                oz: p.z - hitPoint.z
            });
        }
    }

    if (grabbed.length > 0) {
        const dragPlane = new THREE.Plane(getDragPlaneNormal(new THREE.Vector3()), 0);
        dragPlane.setFromNormalAndCoplanarPoint(getDragPlaneNormal(new THREE.Vector3()), hitPoint);
        multiTouchMap.set(touch.identifier, {
            plane: dragPlane,
            origin: hitPoint.clone(),
            dragged: grabbed,
            pinDrag: grabbedPins,
            // 和单指拖拽同一套死区：手指按下去的瞬间会带几像素抖动，
            // 不设死区的话"点一下"也会把布按出个坑（用户报的往下拉）。
            downX: touch.clientX,
            downY: touch.clientY,
            moved: false
        });
    }
}

function updateMultiDrag(touch) {
    const data = multiTouchMap.get(touch.identifier);
    if (!data) return;

    // 死区：手指没真正挪开之前，一点布都不动。
    if (!data.moved) {
        const movedPx = Math.hypot(touch.clientX - data.downX, touch.clientY - data.downY);
        if (movedPx < DRAG_DEAD_ZONE_TOUCH_PX) return;
    }

    const ndc = getNDCFromClient(touch.clientX, touch.clientY);
    raycaster.setFromCamera(ndc, camera);
    const newTarget = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(data.plane, newTarget)) return;
    if (sceneHolder) newTarget.applyMatrix4(new THREE.Matrix4().copy(sceneHolder.matrixWorld).invert());

    if (newTarget && !data.moved) {
        // 越过死区的这一帧只做重对齐：原点挪到当前交点，布原地不动、不会瞬移。
        data.moved = true;
        if (data.pinDrag) {
            const ax = newTarget.x - data.origin.x;
            const ay = newTarget.y - data.origin.y;
            const az = newTarget.z - data.origin.z;
            for (const item of data.dragged) {
                item.ox += ax; item.oy += ay; item.oz += az;
            }
        } else {
            for (const item of data.dragged) {
                const p = cloth.particles[item.index];
                if (!p) continue;
                item.ox = p.x - newTarget.x;
                item.oy = p.y - newTarget.y;
                item.oz = p.z - newTarget.z;
            }
        }
        data.origin.copy(newTarget);
        data.resistanceSample = {};
        sampleDragResponse(data.resistanceSample, newTarget, performance.now());
        return;
    }

    if (newTarget) {
        const maxDist = parseFloat(maxDragDistanceSlider.value);
        const response = sampleDragResponse(data.resistanceSample ||= {}, newTarget, performance.now());
        const dist = newTarget.distanceTo(data.origin);
        if (dist > maxDist) {
            const dir = newTarget.clone().sub(data.origin).normalize();
            newTarget.copy(data.origin).add(dir.multiplyScalar(maxDist));
        }

        if (dragDepthMode === 'outward') {
            newTarget.z += 1.0;
        } else if (dragDepthMode === 'inward') {
            newTarget.z -= 1.0;
        }

        if (data.pinDrag) {
            //  ?
            for (const item of data.dragged) {
                const p = cloth.particles[item.index];
                p.x = newTarget.x + item.ox;
                p.y = newTarget.y + item.oy;
                p.z = newTarget.z + item.oz;
                p.oldX = p.x; p.oldY = p.y; p.oldZ = p.z;
            }
            if (cloth) cloth.wake();
            return;
        }

        for (const item of data.dragged) {
            const p = cloth.particles[item.index];
            if (p.pinned) continue;

            const targetX = newTarget.x + item.ox;
            const targetY = newTarget.y + item.oy;
            const targetZ = newTarget.z + item.oz;

            moveDraggedParticle(p, targetX, targetY, targetZ, response, data.resistanceSample.dt);
        }
    }
}

function endMultiDrag(touchId) {
    const data = multiTouchMap.get(touchId);
    if (!data) return;
    multiTouchMap.delete(touchId);
}

function cleanupMultiTouch(activeTouches) {
    if (dragMode !== 'multi') return;
    const activeIds = Array.from(activeTouches).map(t => t.identifier);
    for (const id of Array.from(multiTouchMap.keys())) {
        if (!activeIds.includes(id)) {
            endMultiDrag(id);
        }
    }
}

function erasePinStroke(pt) {
    const eraseRadius = parseFloat(pinRadiusSlider.value);
    let changed = false;
    let newPinStrokeList = [];

    if (eraserMode === "whole") {
        for (let i = pinStrokeList.length - 1; i >= 0; i--) {
            const stroke = pinStrokeList[i].points;
            const w = pinStrokeList[i].w;
            let hit = false;
            for (let s = 0; s < stroke.length - 1; s++) {
                const dist = pointSegmentDistance(pt.x, pt.y, stroke[s].x, stroke[s].y, stroke[s + 1].x, stroke[s + 1].y);
                if (dist < eraseRadius + w) {
                    hit = true;
                    break;
                }
            }
            if (hit) {
                changed = true;
            } else {
                newPinStrokeList.unshift(pinStrokeList[i]);
            }
        }
        if (changed) pinStrokeList = newPinStrokeList;
    } else {
        for (const strokeObj of pinStrokeList) {
            const stroke = strokeObj.points;
            const w = strokeObj.w;
            let strokeChanged = false;
            let currentSubStroke = [stroke[0]];
            let subStrokes = [];

            for (let i = 0; i < stroke.length - 1; i++) {
                const p1 = stroke[i];
                const p2 = stroke[i+1];
                const dist = pointSegmentDistance(pt.x, pt.y, p1.x, p1.y, p2.x, p2.y);

                if (dist < eraseRadius + w) {
                    strokeChanged = true;
                    if (currentSubStroke.length > 1) {
                        subStrokes.push({ points: currentSubStroke, w: w });
                    }
                    currentSubStroke = [];
                } else {
                    if (currentSubStroke.length === 0) currentSubStroke.push(p1);
                    currentSubStroke.push(p2);
                }
            }
            if (currentSubStroke.length > 1) {
                subStrokes.push({ points: currentSubStroke, w: w });
            }
            if (strokeChanged) {
                changed = true;
                newPinStrokeList.push(...subStrokes);
            } else {
                newPinStrokeList.push(strokeObj);
            }
        }
        if (changed) pinStrokeList = newPinStrokeList;
    }
    if (changed) redrawPreview();
}

//   3D ?
const _knifeSegP = new THREE.Vector3();
function pointSegmentDistance3D(px, py, pz, ax, ay, az, bx, by, bz) {
    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const apx = px - ax, apy = py - ay, apz = pz - az;
    const abLen2 = abx * abx + aby * aby + abz * abz;
    let t = 0;
    if (abLen2 > 1e-12) t = (apx * abx + apy * aby + apz * abz) / abLen2;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    const dx = apx - abx * t, dy = apy - aby * t, dz = apz - abz * t;
    return Math.hypot(dx, dy, dz);
}

/** x/yz ?/
function pointSegmentDistance2D(px, py, ax, ay, bx, by) {
    const abx = bx - ax, aby = by - ay;
    const apx = px - ax, apy = py - ay;
    const abLen2 = abx * abx + aby * aby;
    let t = 0;
    if (abLen2 > 1e-12) t = (apx * abx + apy * aby) / abLen2;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    const dx = apx - abx * t, dy = apy - aby * t;
    return Math.hypot(dx, dy);
}

/**
 * ?
 *
 * 
 * ?
 * ?
 * ?
 */
function closeKnifeGap(ax, ay, az, bx, by, bz, radius) {
    const out = { springs: 0, faces: 0 };
    if (!cloth || !cloth.particles) return out;
    const springs = cloth.springs;
    for (let k = 0; k < springs.length; k++) {
        const s = springs[k];
        if (s.broken || s.type !== 'structural') continue;
        const p1 = cloth.particles[s.i], p2 = cloth.particles[s.j];
        if (!p1 || !p2) continue;
        const d1 = pointSegmentDistance3D(p1.x, p1.y, p1.z, ax, ay, az, bx, by, bz);
        const d2 = pointSegmentDistance3D(p2.x, p2.y, p2.z, ax, ay, az, bx, by, bz);
        if (d1 >= radius && d2 >= radius) continue;
        out.faces += removeFacesForEdge(s.i, s.j, false);
        s.broken = true;
        out.springs++;
    }
    return out;
}

function cutCloth(e) {
    if (!clothMesh || !cloth) return;
    raycaster.setFromCamera(getNDC(e), camera);
    // ?= 1.2 
    // ?
    // ?
    const _kCell = cloth.baseRestLength || 0.03;
    const knifeRadius = Math.min(parseFloat(knifeRadiusSlider.value), _kCell * 1.2);
    const line = raycaster.ray;

    // ----------------------------------------------------------
    //  ?"
    // ----------------------------------------------------------
    // ?pointermove ?
    // knifeRadius 
    //  ??
    // ?1.8 
    // ?
    // ?
    const hits = raycaster.intersectObject(clothMesh, false);
    let hitLocal = null;
    if (hits.length > 0) {
        hitLocal = hits[0].point.clone();
        if (sceneHolder) {
            hitLocal.applyMatrix4(new THREE.Matrix4().copy(sceneHolder.matrixWorld).invert());
        }
    } else {
        //  
        // ???
        // "?
        // ?
        const plane = new THREE.Plane(getDragPlaneNormal(new THREE.Vector3()), 0);
        const p = raycaster.ray.intersectPlane(plane, new THREE.Vector3());
        if (p) {
            if (sceneHolder) p.applyMatrix4(new THREE.Matrix4().copy(sceneHolder.matrixWorld).invert());
            hitLocal = p;
        }
    }

    const segA = lastKnifePoint && hitLocal ? lastKnifePoint : null;
    const segB = hitLocal || null;

    let changed = false;
    let brokenCount = 0;
    let faceCount = 0;
    let brokenBend = 0;
    const hitParticles = new Set();

    for (let k = 0; k < cloth.springs.length; k++) {
        const s = cloth.springs[k];
        if (s.broken) continue;
        if (s.type !== 'structural') continue;
        const p1 = cloth.particles[s.i];
        const p2 = cloth.particles[s.j];
        const mx = (p1.x + p2.x) * 0.5;
        const my = (p1.y + p2.y) * 0.5;
        const mz = (p1.z + p2.z) * 0.5;

        let hit = false;
        if (segA && segB) {
            // 
            hit = pointSegmentDistance3D(mx, my, mz,
                segA.x, segA.y, segA.z, segB.x, segB.y, segB.z) < knifeRadius;
        } else if (segB) {
            // 
            hit = Math.hypot(mx - segB.x, my - segB.y, mz - segB.z) < knifeRadius;
        } else {
            // 
            _knifeSegP.set(mx, my, mz);
            hit = line.distanceToPoint(_knifeSegP) < knifeRadius * 0.5;
        }
        if (!hit) continue;

        if (s.broken) continue;
        const removed = removeFacesForEdge(s.i, s.j, false);
        s.broken = true;
        changed = true;
        brokenCount++;
        faceCount += removed;
        hitParticles.add(s.i);
        hitParticles.add(s.j);
    }

    // ----------------------------------------------------------
    // 补缝：只补"一格宽"的桥，不放大整个切口。
    // 布料被拉得起伏时，相邻两行弹簧的中点离刀线距离不同，偶尔会漏断
    // 一根，于是切口里留下一格宽的连接 —— 屏幕上就是一根细丝，看着像割不断。
    // 这里按网格行/列做一次"闭运算"：同一行里 x 和 x+2 都断了、x+1 还连着，
    // 就把 x+1 也断开。切口严格保持一格宽，只在漏断处补上。
    // ----------------------------------------------------------
    if (changed) {
        const nv = cloth.particles.length;
        const rows = new Map();   // iy -> Set of 断开的水平边起点 ix
        const cols = new Map();   // ix -> Set of 断开的垂直边起点 iy
        for (let k = 0; k < cloth.springs.length; k++) {
            const s = cloth.springs[k];
            if (!s.broken || s.type !== 'structural') continue;
            const a = cloth.particles[s.i], b = cloth.particles[s.j];
            if (a.iy === b.iy && Math.abs(a.ix - b.ix) === 1) {
                const x = Math.min(a.ix, b.ix);
                let set = rows.get(a.iy); if (!set) { set = new Set(); rows.set(a.iy, set); }
                set.add(x);
            } else if (a.ix === b.ix && Math.abs(a.iy - b.iy) === 1) {
                const y = Math.min(a.iy, b.iy);
                let set = cols.get(a.ix); if (!set) { set = new Set(); cols.set(a.ix, set); }
                set.add(y);
            }
        }
        const springByEnds = new Map();   // 端点 key -> 弹簧索引
        for (let k = 0; k < cloth.springs.length; k++) {
            const s = cloth.springs[k];
            if (s.broken || s.type !== 'structural') continue;
            const u = s.i < s.j ? s.i : s.j, v = s.i < s.j ? s.j : s.i;
            springByEnds.set(u * nv + v, k);
        }
        const idxOf = (ix, iy) => iy * (cloth.resX + 1) + ix;

        const fillBridge = (aIdx, bIdx, extra) => {
            const u = aIdx < bIdx ? aIdx : bIdx, v = aIdx < bIdx ? bIdx : aIdx;
            const k = springByEnds.get(u * nv + v);
            if (k === undefined) return;
            const s = cloth.springs[k];
            if (s.broken) return;
            const removed = removeFacesForEdge(s.i, s.j, false);
            s.broken = true;
            brokenCount++;
            faceCount += removed;
            faceCount += extra || 0;
        };

        for (const [iy, xs] of rows) {
            for (const x of xs) {
                if (xs.has(x + 1)) continue;
                if (!xs.has(x + 2)) continue;
                if (x + 2 > cloth.resX - 1) continue;
                fillBridge(idxOf(x, iy), idxOf(x + 1, iy));
            }
        }
        for (const [ix, ys] of cols) {
            for (const y of ys) {
                if (ys.has(y + 1)) continue;
                if (!ys.has(y + 2)) continue;
                if (y + 2 > cloth.resY - 1) continue;
                fillBridge(idxOf(ix, y), idxOf(ix, y + 1));
            }
        }
    }


    if (segB) lastKnifePoint = segB;

    if (!changed) return;

    //  ?
    // ???
    if (segA && segB) {
        brokenBend = breakBendSpringsAlong(segA.x, segA.y, segA.z, segB.x, segB.y, segB.z, knifeRadius);
    } else if (segB) {
        brokenBend = breakBendSpringsAlong(segB.x, segB.y, segB.z, segB.x, segB.y, segB.z, knifeRadius);
    }

    //  
    //  ?
    // ?
    if (segA && segB) {
        const gap = closeKnifeGap(segA.x, segA.y, segA.z, segB.x, segB.y, segB.z, knifeRadius);
        brokenCount += gap.springs;
        faceCount += gap.faces;
    } else if (segB) {
        const gap = closeKnifeGap(segB.x, segB.y, segB.z, segB.x, segB.y, segB.z, knifeRadius);
        brokenCount += gap.springs;
        faceCount += gap.faces;
    }

    //  /
    // ?"?
    pruneLooseThreads();
    // 刀割同样会留下跨块三角：只砍弹簧不动索引时，那半格三角会被拉成长条，
    // 屏幕上就是"看着已经割断、实际还连着"的那根丝。这里把跨块三角一并删掉。
    pruneBridgedFaces();

    // ?
    // N  N ?
    // ?
    lastCutStats.broken = brokenCount;
    lastCutStats.faces = faceCount;
    lastCutStats.bend = brokenBend;

    //  cutStart ?
    if (window.ClothSFX) window.ClothSFX.cutMove();

    cloth.mesh.geometry.index.needsUpdate = true;
    cloth.thicknessGeometry.index.needsUpdate = true;

    // /?
    cloth.wake();

    if (clothMesh.material.alphaMap !== tearTexture) {
        clothMesh.material.alphaMap = tearTexture;
        clothMesh.material.alphaTest = 0.05;
        clothMesh.material.transparent = true;
        clothMesh.material.depthWrite = true;
        clothMesh.material.needsUpdate = true;
    }
}

function onPointerDown(e) {
    if (!editMode) {
        //  
        if (pinDragEnabled && tryStartPinDrag(e)) { e.preventDefault(); return; }
        //  
        if (clothMoveEnabled) {
            if (tryStartClothMove(e)) {
                e.preventDefault();
                return; // 
            }
        }
        
        if (dragMode === "knife") {
            //  ?
            if (window.ClothSFX) { window.ClothSFX.unlock(); window.ClothSFX.cutStart(); }
            isCutting = true;
            lastKnifePoint = null;   // 
            cutCloth(e); return;
        }
        if (clothMesh && tryStartDrag(e)) e.preventDefault();
        return;
    }
    if (!loadedImage) return;

    if (drawMode === "eraser") { isErasing = true; saveHistory(); erasePinStroke(getPreviewPointer(e)); return; }

    if (drawMode === "decor") {
        const pt = getPreviewPointer(e);
        let maxW = BOUND_SCALE * 2 * 0.95;
        let maxH = maxW;
        if (imgAspect >= 1) maxH = maxW / imgAspect; else maxW = maxH * imgAspect;

        if (pt.x >= -maxW/2 && pt.x <= maxW/2 && pt.y >= -maxH/2 && pt.y <= maxH/2) {

            //  8 
            let hitIndex = -1;
            for (let i = decorPlacementList.length - 1; i >= 0; i--) {
                const d = decorPlacementList[i];
                const clickRadius = 0.06 * (d.size || 1.0); 
                if (Math.hypot(pt.x - d.x, pt.y - d.y) <= clickRadius) {
                    hitIndex = i;
                    break;
                }
            }

            if (hitIndex >= 0) {
                // ?
                selectedDecorIndex = hitIndex;
                draggingDecorIndex = hitIndex;
                decorDefaultSettings.style.display = "none";
                decorSelectedSettings.style.display = "block";
                syncSelectedDecorToUI();
                redrawPreview();
            } else {
                // ?
                saveHistory();
                clearSelection();
                const type = decorTypeSelect.value;
                const mat = decorMatSelect.value;
                const weight = decorWeightSelect.value;
                const size = parseFloat(decorSizeSlider.value);
                const color = decorColors[Math.floor(Math.random() * decorColors.length)];
                decorPlacementList.push({ x: pt.x, y: pt.y, type: type, color: color, mat: mat, weight: weight, size: size });
                redrawPreview();
            }
        }
        return;
    }

    isDrawing = true;
    const pt = getPreviewPointer(e);
    currentPinStroke = [pt];
    currentPinStrokeWidth = parseFloat(pinRadiusSlider.value);
}

function onPointerMove(e) {
    //  mouseup  buttons === 0 
    if (!editMode && draggedParticles.length > 0 && e && e.buttons === 0) {
        forceReleaseAllDrags();
        return;
    }    if (!editMode) {
        //  
        if (isMovingCloth) { 
            e.preventDefault(); 
            updateClothMove(e); 
            return; 
        }

        if (isCutting) { cutCloth(e); return; }
        if (draggedParticles.length > 0) { e.preventDefault(); updateDragTarget(e); }
        return;
    }
    if (drawMode === "eraser") { if (isErasing) erasePinStroke(getPreviewPointer(e)); return; }

    if (drawMode === "decor" && draggingDecorIndex >= 0) {
        const pt = getPreviewPointer(e);
        let maxW = BOUND_SCALE * 2 * 0.95;
        let maxH = maxW;
        if (imgAspect >= 1) maxH = maxW / imgAspect; else maxW = maxH * imgAspect;

        pt.x = Math.max(-maxW/2, Math.min(maxW/2, pt.x));
        pt.y = Math.max(-maxH/2, Math.min(maxH/2, pt.y));

        decorPlacementList[draggingDecorIndex].x = pt.x;
        decorPlacementList[draggingDecorIndex].y = pt.y;
        redrawPreview();
        return;
    }

    if (!isDrawing) return;
    const pt = getPreviewPointer(e);
    currentPinStroke.push(pt);
    redrawPreview();
}

function onPointerUp() {
    if (!editMode) {
        //  
        if (isMovingCloth) { 
            endClothMove(); 
            if (draggedParticles.length > 0) endDrag();
            return; 
        }

        if (isCutting) {
            isCutting = false;
            lastKnifePoint = null;
            //  ?
            if (window.ClothSFX) window.ClothSFX.cutEnd();
            saveHistory();
            if (draggedParticles.length > 0) endDrag();   // ?
            return;
        }
        if (draggedParticles.length > 0) endDrag();
        return;
    }
    if (drawMode === "eraser") { isErasing = false; return; }

    if (drawMode === "decor" && draggingDecorIndex >= 0) {
        draggingDecorIndex = -1;
        return;
    }

    if (!isDrawing) return;
    isDrawing = false;
    saveStroke();
}

//  canvasWrap ? ?
// ?584 ?
// ?.00 ?.88?
function eventFromStageBar(e) {
    const bar = document.getElementById("stageBar");
    return !!(bar && e.target && bar.contains(e.target));
}

canvasHost.addEventListener("mousedown", e => {
    if (e.target.closest('.float-back-btn')) return;
    if (eventFromStageBar(e)) return;
    onPointerDown(e);
});
window.addEventListener("mousemove", e => { if (e.target.closest('.float-back-btn')) return; onPointerMove(e); });
window.addEventListener("mouseup", e => { if (e.target.closest('.float-back-btn')) return; onPointerUp(); });

//  
window.addEventListener("pointercancel", forceReleaseAllDrags);
window.addEventListener("blur", forceReleaseAllDrags);
document.addEventListener("visibilitychange", () => { if (document.hidden) forceReleaseAllDrags(); });
canvasHost.addEventListener("contextmenu", e => e.preventDefault());

canvasHost.addEventListener("wheel", e => {
    // 
    if (eventFromStageBar(e)) return;
    e.preventDefault();
    //  3D  2D ?
    if (cam3DEnabled && !editMode) {
        const dir = e.deltaY > 0 ? -1 : 1;
        cam3DZoom = Math.max(0.35, Math.min(2.5, cam3DZoom * (1 + dir * 0.08)));
        applyCamera3D();
        return;
    }
    // ? 0 ?
    const dir = e.deltaY > 0 ? 1 : -1;
    const stepSize = Math.max(0.01, zoom * 0.12);
    zoom = Math.max(0, Math.min(3, zoom + dir * stepSize));
    zoomSlider.value = zoom;
    document.getElementById("zoomValue").textContent = zoom.toFixed(2);
    updateCamera();
}, { passive: false });

canvasHost.addEventListener("touchstart", e => {
    if (e.target.closest('.float-back-btn')) return;
    if (eventFromStageBar(e)) return;
    //  3D 
    if (cam3DEnabled && !editMode && e.touches.length === 1) {
        cam3DTouchLast = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        isCanvasTouch = false;
        e.preventDefault();
        return;
    }
    isCanvasTouch = true;
    if (editMode) { if (e.touches.length === 1) onPointerDown(e); return; }
    if (dragMode === "knife") {
        if (e.touches.length === 1) {
            e.preventDefault();
            onPointerDown(e);
        } else if (e.touches.length === 2) {
            e.preventDefault();
            endDrag();
            isDrawing = false;
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            touchDistStart = Math.hypot(dx, dy);
        }
        return;
    }
    if (dragMode === 'multi') {
        e.preventDefault();
        cleanupMultiTouch(e.touches);
        for (let i = 0; i < e.touches.length; i++) {
            tryStartMultiDrag(e.touches[i]);
        }
    } else {
        if (e.touches.length === 1) {
            e.preventDefault();
            onPointerDown(e);
        } else if (e.touches.length === 2) {
            e.preventDefault();
            endDrag();
            isDrawing = false;
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            touchDistStart = Math.hypot(dx, dy);
        }
    }
}, { passive: false });

window.addEventListener("touchmove", e => {
    if (!isCanvasTouch) {
        //  3D ?
        if (cam3DTouchLast && cam3DEnabled && !editMode && e.touches.length === 1) {
            const t = e.touches[0];
            const dx = t.clientX - cam3DTouchLast.x;
            const dy = t.clientY - cam3DTouchLast.y;
            cam3DTouchLast = { x: t.clientX, y: t.clientY };
             cam3DYaw = Math.max(-180, Math.min(180, cam3DYaw - dx * 0.35));
             cam3DPitch = Math.max(-80, Math.min(80, cam3DPitch - dy * 0.28));
            applyCamera3D();
            e.preventDefault();
        }
        return;
    }
    if (e.target.closest('.float-back-btn')) return;
    if (editMode) { if (e.touches.length === 1) onPointerMove(e); return; }
    if (dragMode === "knife") {
        if (e.touches.length === 1) {
            e.preventDefault();
            onPointerMove(e);
        } else if (e.touches.length === 2) {
            e.preventDefault();
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            const dist = Math.hypot(dx, dy);
            if (touchDistStart > 0) {
                const delta = (touchDistStart - dist) / 300;
                zoom = Math.max(0, Math.min(3, zoom + delta));
                zoomSlider.value = zoom;
                document.getElementById("zoomValue").textContent = zoom.toFixed(2);
                updateCamera();
            }
            touchDistStart = dist;
        }
        return;
    }
    if (dragMode === 'multi') {
        e.preventDefault();
        cleanupMultiTouch(e.touches);
        for (let i = 0; i < e.touches.length; i++) {
            updateMultiDrag(e.touches[i]);
        }
    } else {
        if (e.touches.length === 1) {
            e.preventDefault();
            onPointerMove(e);
        } else if (e.touches.length === 2) {
            e.preventDefault();
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            const dist = Math.hypot(dx, dy);
            if (touchDistStart > 0) {
                const delta = (touchDistStart - dist) / 300;
                zoom = Math.max(0, Math.min(3, zoom + delta));
                zoomSlider.value = zoom;
                document.getElementById("zoomValue").textContent = zoom.toFixed(2);
                updateCamera();
            }
            touchDistStart = dist;
        }
    }
}, { passive: false });

function handleTouchEnd(e) {
    //  
    if (cam3DTouchLast && (!e.touches || e.touches.length === 0)) {
        cam3DTouchLast = null;
        return;
    }
    if (!isCanvasTouch) return;
    if (e.target.closest('.float-back-btn')) {
        isCanvasTouch = false;
        return;
    }
    if (editMode) {
        onPointerUp();
        if (e.touches.length === 0) isCanvasTouch = false;
        return;
    }
    if (dragMode === "knife") {
        if (e.touches.length === 0) {
            onPointerUp();
            touchDistStart = 0;
            isCanvasTouch = false;
        } else if (e.touches.length === 1) {
            touchDistStart = 0;
        }
        return;
    }
    if (dragMode === 'multi') {
        cleanupMultiTouch(e.touches);
        if (e.touches.length === 0) {
            for (const id of Array.from(multiTouchMap.keys())) {
                endMultiDrag(id);
            }
            isCanvasTouch = false;
        }
    } else {
        if (e.touches.length === 0) {
            onPointerUp();
            touchDistStart = 0;
            isCanvasTouch = false;
        }
    }
}

window.addEventListener("touchend", handleTouchEnd);
window.addEventListener("touchcancel", handleTouchEnd);

function saveStroke() {
    if (currentPinStroke.length > 3) {
        saveHistory();
        pinStrokeList.push({ points: [...currentPinStroke], w: currentPinStrokeWidth });
    }
    currentPinStroke = [];
    redrawPreview();
    updateEmptyGuide();   // 
}

function redrawPreview() {
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    if (!loadedImage) return;
    const imgW = loadedImage.width, imgH = loadedImage.height;
    const scale = Math.min(CANVAS_W / imgW, CANVAS_H / imgH);
    const dw = imgW * scale, dh = imgH * scale;
    const dx = (CANVAS_W - dw) / 2, dy = (CANVAS_H - dh) / 2;

    ctx.save();
    ctx.beginPath(); ctx.rect(dx, dy, dw, dh); ctx.clip();
    ctx.translate(dx + dw / 2, dy + dh / 2);
    if (flipH) ctx.scale(-1, 1);
    if (flipV) ctx.scale(1, -1);
    ctx.drawImage(loadedImage, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();

    if (showGrid) {
        ctx.save(); ctx.strokeStyle = "#cccccc"; ctx.lineWidth = 1;
        const stepX = dw / 10, stepY = dh / 10;
        ctx.beginPath();
        for (let i = 0; i <= 10; i++) {
            ctx.moveTo(dx + i * stepX, dy); ctx.lineTo(dx + i * stepX, dy + dh);
            ctx.moveTo(dx, dy + i * stepY); ctx.lineTo(dx + dw, dy + i * stepY);
        }
        ctx.stroke(); ctx.restore();
    }

    ctx.strokeStyle = "#f3a3a3";
    for (const s of pinStrokeList) drawStroke(s.points, s.w);
    if (currentPinStroke.length > 0) drawStroke(currentPinStroke, currentPinStrokeWidth);

    for (let i = 0; i < decorPlacementList.length; i++) {
        const d = decorPlacementList[i];
        let maxW = BOUND_SCALE * 2 * 0.95;
        let maxH = maxW;
        if (imgAspect >= 1) maxH = maxW / imgAspect; else maxW = maxH * imgAspect;
        let u = (d.x + maxW / 2) / maxW;
        let v = (maxH / 2 - d.y) / maxH;
        const sx = dx + u * dw;
        const sy = dy + v * dh;

        ctx.beginPath();
        const drawRadius = 6 * (d.size || 1.0);

        ctx.arc(sx, sy, drawRadius, 0, Math.PI * 2);
        ctx.fillStyle = d.color;
        if (d.mat === 'jelly') ctx.globalAlpha = 0.6; else ctx.globalAlpha = 1.0;
        ctx.fill();
        ctx.globalAlpha = 1.0;

        ctx.strokeStyle = d.mat === 'metal' ? "#555" : "#ffffff";
        ctx.lineWidth = 2;
        ctx.stroke();

        if (i === selectedDecorIndex) {
            ctx.beginPath();
            ctx.arc(sx, sy, drawRadius + 4, 0, Math.PI * 2);
            ctx.strokeStyle = "#FF6B81";
            ctx.lineWidth = 2;
            ctx.setLineDash([4, 4]);
            ctx.stroke();
            ctx.setLineDash([]);
        }
    }
}

function drawStroke(points, w) {
    if (points.length < 2 || !loadedImage) return;
    const imgW = loadedImage.width, imgH = loadedImage.height;
    const scale = Math.min(CANVAS_W / imgW, CANVAS_H / imgH);
    const dw = imgW * scale, dh = imgH * scale;
    const dx = (CANVAS_W - dw) / 2, dy = (CANVAS_H - dh) / 2;

    let maxW = BOUND_SCALE * 2 * 0.95;
    let maxH = maxW;
    if (imgAspect >= 1) {
        maxH = maxW / imgAspect;
    } else {
        maxW = maxH * imgAspect;
    }

    ctx.beginPath();
    for (let i = 0; i < points.length; i++) {
        const p = points[i];
        let u = (p.x + maxW / 2) / maxW;
        let v = (maxH / 2 - p.y) / maxH;

        const sx = dx + u * dw;
        const sy = dy + v * dh;
        if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    }
    ctx.lineWidth = w * Math.max(dw, dh) * 0.673;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();
}

function pointSegmentDistance(px, py, x0, y0, x1, y1) {
    const A = px - x0, B = py - y0, C = x1 - x0, D = y1 - y0;
    const dot = A * C + B * D, lenSq = C * C + D * D;
    if (lenSq === 0) return Math.hypot(A, B);
    let t = dot / lenSq;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x0 + t * C), py - (y0 + t * D));
}

function loadImageFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const img = new Image();
    img.onload = () => {
        loadedImage = img; flipH = false; flipV = false;
        imgAspect = img.width / img.height;
        destroyCloth();
        pinStrokeList = []; currentPinStroke = []; decorPlacementList = [];
    if (typeof resetCamera3D === "function") resetCamera3D();
    const camToggle = document.getElementById("toggleCam3D");
    if (camToggle) { camToggle.checked = false; cam3DEnabled = false; }
        clearSelection();
        refreshImageTexture();
        setEditMode(true);
        redrawPreview();
    };
    img.src = URL.createObjectURL(file);
}

document.getElementById("fileInput").addEventListener("change", e => loadImageFile(e.target.files[0]));

let dragCounter = 0;
window.addEventListener("dragenter", e => {
    e.preventDefault(); dragCounter++;
    if (e.dataTransfer && e.dataTransfer.types.includes('Files')) dropZone.classList.add('active');
});
window.addEventListener("dragover", e => {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
});
window.addEventListener("dragleave", e => {
    e.preventDefault(); dragCounter--;
    if (dragCounter === 0) dropZone.classList.remove('active');
});
window.addEventListener("drop", e => {
    e.preventDefault(); dragCounter = 0; dropZone.classList.remove('active');
    if (e.dataTransfer && e.dataTransfer.files.length > 0) loadImageFile(e.dataTransfer.files[0]);
});

// D ?sceneHolder  scene?
function detachFromScene(obj) {
    if (!obj) return;
    if (obj.parent) obj.parent.remove(obj);
    else if (scene) scene.remove(obj);
}

function disposeObject3D(obj) {
    if (!obj) return;
    obj.traverse(node => {
        if (node.geometry) node.geometry.dispose();
        if (node.material) {
            if (Array.isArray(node.material)) node.material.forEach(m => m && m.dispose());
            else node.material.dispose();
        }
    });
}

function destroyCloth() {
    if (clothMesh) { detachFromScene(clothMesh); disposeObject3D(clothMesh); clothMesh = null; cloth = null; }
    if (outlineMesh) { detachFromScene(outlineMesh); disposeObject3D(outlineMesh); outlineMesh = null; outlineMat = null; }
    if (thicknessMesh) { detachFromScene(thicknessMesh); disposeObject3D(thicknessMesh); thicknessMesh = null; thicknessMat = null; }
    if (velocityMesh && velocityScene) { velocityScene.remove(velocityMesh); velocityMesh = null; }
    //  
    if (pinDotsMesh) { detachFromScene(pinDotsMesh); disposeObject3D(pinDotsMesh); pinDotsMesh = null; pinDotsGeo = null; }
    multiTouchMap.clear();
    draggedParticles = [];
    clothWetness = 0; waterEnabled = false; lastWetnessPercent = -1;
    if (wetnessValueEl) wetnessValueEl.textContent = "0.0%";
    activeShaderRef = null;
    if (waterDropNormalTexture) { waterDropNormalTexture.dispose(); waterDropNormalTexture = null; }
    if (waterTexRebuildTimer) { clearTimeout(waterTexRebuildTimer); waterTexRebuildTimer = null; }
    for (const d of debrisList) { detachFromScene(d.mesh); disposeObject3D(d.mesh); }
    debrisList = [];
    if (tearCtx) { tearCtx.fillStyle = '#ffffff'; tearCtx.fillRect(0, 0, tearCanvas.width, tearCanvas.height); if (tearTexture) tearTexture.needsUpdate = true; }
    decorations.forEach(d => { detachFromScene(d.mesh); disposeObject3D(d.mesh); });
    decorations = [];
    clothMoveEnabled = false;
    endClothMove();
    const moveToggle = document.getElementById("toggleClothMove");
    if (moveToggle) moveToggle.checked = false;
    // mesh 
    cloth = null;
    draggingPins = false;
}

// ==============================================================
//  Low-Spec Mode
// --------------------------------------------------------------
// 
//   …  physics-lowspec.js  + ?
//   … ?  / 
//   … ?
// Cloth.simulate?
// ==============================================================
const LOW_SPEC_KEY = "rin_cloth_low_spec";

let lowSpecMode = false;

const toggleLowSpecEl = document.getElementById("toggleLowSpec");
const lowSpecBadgeEl = document.getElementById("lowSpecBadge");
const lowSpecFpsEl = document.getElementById("lowSpecFps");
const perfSolverEl = document.getElementById("perfSolver");
const perfModeLabelEl = document.getElementById("perfModeLabel");
const perfEngineEl = document.getElementById("perfEngine");
const renderEngineSelectEl = document.getElementById("renderEngineSelect");
const toggleXPBDEl = document.getElementById("toggleXPBD");
if (toggleXPBDEl) {
    toggleXPBDEl.onchange = () => {
        if (cloth && cloth._solver) {
            cloth._solver.sLambda.fill(0);
            cloth._solver.sLimitLambda.fill(0);
            cloth._solver.bLambda.fill(0);
            cloth._solver._previousXPBD = false;
            cloth._solver.wake();
        }
        updateSolverBadge();
    };
}
const physicsHzEl = document.getElementById("physicsHz");
const constraintIterationsEl = document.getElementById("constraintIterations");

const lowSpecLockBuf = [];

//  
//  lowSpecHost
const clothSolverHost = {
    // UI/ DOM
    getParams(out) {
        out.xpbd = !!(toggleXPBDEl && toggleXPBDEl.checked);
        out.simMult = parseFloat(simMultSlider.value) || 1;
        out.wind = windEnabled ? (parseFloat(windSlider.value) || 0) : 0;
        out.windDir = parseFloat(windDirSlider.value) || 0;
        out.stiffness = parseFloat(stiffnessSlider.value) || 0.45;
        out.stretchLimit = Math.max(1.001, parseFloat(maxStretchSlider.value) || 1.5);
        out.damping = parseFloat(dampingSlider.value) || 0;
        out.mass = Math.max(0.1, parseFloat(massSlider.value) || 25);
        out.noiseAmp = parseFloat(windNoiseAmpSlider.value);
        out.noiseRandom = parseFloat(windRandomSlider.value);
        out.noiseSpeed = parseFloat(windSpeedSlider.value);
        out.gravity = parseFloat(gravitySlider.value) || 0;
        out.gravityAngle = gravityAngle;
        out.windSpatialFreq = windSpatialFreq;
        out.windZ = windZ;
        out.airDampingExp = airDampingExp;
        out.velocityRetention = velocityRetention;
        out.maxVelocity = maxVelocity;
        out.shear = shearStiffness;
        out.stiffX = stiffX;
        out.stiffY = stiffY;
        out.bend = bendStiffness;
        out.springDamp = springDamping;
        out.iterations = parseInt(constraintIterationsEl.value) || 6;
        out.plasticity = plasticityEnabled;
        out.plasticityRate = plasticityRate;
        out.plasticityThreshold = plasticityThreshold;
        out.plasticityRecovery = plasticityRecovery;
        out.plasticityMax = plasticityMax;
        out.groundEnabled = groundCollisionEnabled;
        out.groundY = groundY;
        out.groundFriction = groundFriction;
        out.collision = collisionEnabled;
        out.collisionIters = parseInt(collisionItersSlider.value) || 2;
        out.collisionLight = !!(collisionQualitySelect && collisionQualitySelect.value === "light");
        out.sleepGuard = !!(toggleSleepGuard && toggleSleepGuard.checked);
        out.autoRescue = !!(toggleAutoRescue && toggleAutoRescue.checked);
        return out;
    },
    // 
    getLocks() {
        lowSpecLockBuf.length = 0;
        // 还没真的动手（手指按下但没挪过死区）：不要把抓到的点锁成固定点。
        // 锁住的点在这段时间里不参与积分，周围弹簧的权重也跟着变，
        // 一次单纯的单击不该让布料有任何力学变化。
        if (draggedParticles.length > 0 && !dragHasMoved) return lowSpecLockBuf;
        for (let i = 0; i < draggedParticles.length; i++) lowSpecLockBuf.push(draggedParticles[i].index);
        if (multiTouchMap.size) {
            for (const data of multiTouchMap.values()) {
                // 多指同理：手指按下但没挪过死区，就不锁点、不改力学。
                if (!data.moved) continue;
                const list = data.dragged;
                for (let i = 0; i < list.length; i++) lowSpecLockBuf.push(list[i].index);
            }
        }
        return lowSpecLockBuf;
    },
    hasLocks() {
        if (dragHasMoved && draggedParticles.length > 0) return true;
        for (const data of multiTouchMap.values()) if (data.moved) return true;
        return false;
    },
    decorVersion() { return decorations.length; },
    getDecorations() { return decorations; },
    // ?
    // ?
    //  /  profile ?
    // ? ?.6? 
    // rescue = true??.35? ?
    solveCollision(c, lockSet, passes, rescueRadius, pushMul) {
        const light = collisionQualitySelect && collisionQualitySelect.value === "light";
        const rescue = typeof rescueRadius === "number" && rescueRadius > 0;
        const mul = rescue ? rescueRadius : (light ? 0.6 : 1);
        c.buildCollisionGrid(mul);
        const n = rescue ? Math.max(1, passes | 0) : ((light ? 1 : Math.max(1, passes | 0)));
        const push = rescue ? (pushMul || 1) : 1;
        // "velocity-neutral?
        // ??
        //
        // "?
        //  ?
        let pushed = 0;
        for (let i = 0; i < n; i++) pushed += c.solveCollision(lockSet, push, rescue);
        return pushed;
    },
    afterSolve(c) {
        c.updateGeo();
        if (outlineEnabled && outlineMesh) updateOutlineMesh();
    },
    //  ? 2 ?
    //    ? ?
    countSelfIntersections() {
        return countClothSelfIntersections();
    }
};

// localStorage?
function detectWeakDevice() {
    const cores = navigator.hardwareConcurrency || 4;
    const mem = navigator.deviceMemory || 0; // Chromium  GB
    return cores <= 2 || (mem > 0 && mem <= 2);
}

function loadLowSpecSetting() {
    try {
        const saved = localStorage.getItem(LOW_SPEC_KEY);
        if (saved === "1") return true;
        if (saved === "0") return false;
    } catch (e) { /* 读取失败则自动检测 */ }
    return detectWeakDevice();
}

// ? 
function applyLowSpecRenderQuality() {
    if (!renderer) return;
    if (renderer.shadowMap) {
        renderer.shadowMap.type = THREE.PCFShadowMap;
        renderer.shadowMap.needsUpdate = true;
    }
    if (dirLight && dirLight.shadow) {
        const size = lowSpecMode ? LOW_SPEC.SHADOW_SIZE : 2048;
        if (dirLight.shadow.mapSize.width !== size) {
            dirLight.shadow.mapSize.set(size, size);
            if (dirLight.shadow.map) {
                dirLight.shadow.map.dispose();
                dirLight.shadow.map = null;
            }
        }
    }
    // shader
    if (scene) {
        scene.traverse((obj) => {
            if (!obj.isMesh || !obj.material) return;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (let i = 0; i < mats.length; i++) {
                if (mats[i]) mats[i].needsUpdate = true;
            }
        });
    }
}

//  + ? ?
// computeVertexNormals()
function clothNeedsNormals() {
    if (outlineEnabled || thicknessEnabled) return true;
    if (!clothMesh || !clothMesh.material) return true;
    if (!clothMesh.material.isMeshBasicMaterial) return true;   // ?
    if (pbrBaseNormalTexture || pbrNoiseNormalTexture) return true;
    if (holoEnabled || (waterEnabled && lightEnabled)) return true;
    return false;
}

// FPS 
function updatePerfBadge() {
    if (!lowSpecBadgeEl) return;
    lowSpecBadgeEl.style.display = "inline-flex";
    lowSpecBadgeEl.classList.toggle("classic", !lowSpecMode);
    if (perfModeLabelEl) perfModeLabelEl.style.display = lowSpecMode ? "inline-flex" : "none";
    // WebGPU / WebGL2
    if (perfEngineEl) {
        const name = (typeof rendererBackendName === "string" && rendererBackendName !== "unknown")
            ? rendererBackendName : "";
        perfEngineEl.textContent = name;
    }
}

function setLowSpecMode(on, opts = {}) {
    on = !!on;
    lowSpecMode = on;

    if (toggleLowSpecEl) toggleLowSpecEl.checked = on;
    updatePerfBadge();
    if (lowSpecFpsEl) lowSpecFpsEl.textContent = "-- FPS";
    lowSpecFpsCount = 0;
    lowSpecFpsTime = 0;

    // ?
    if (cloth) cloth.wake();

    applyLowSpecRenderQuality();
    resizeCanvas();               // 
    if (clothMesh) {
        switchClothMaterial();    // ?
        if (thicknessEnabled) updateThicknessMesh();
    }

    if (!opts.silent) {
        try { localStorage.setItem(LOW_SPEC_KEY, on ? "1" : "0"); } catch (e) { }
    }
}

if (toggleLowSpecEl) {
    toggleLowSpecEl.onchange = () => setLowSpecMode(toggleLowSpecEl.checked);
}

// 
// ?  / ?
document.addEventListener('pointerdown', () => { if (cloth) cloth.wake(); }, true);
document.addEventListener('keydown', () => { if (cloth) cloth.wake(); }, true);
(function bindLowSpecWakeOnUI() {
    const uiEl = document.getElementById("ui");
    if (!uiEl) return;
    const wake = () => { if (cloth) cloth.wake(); };
    uiEl.addEventListener('input', wake, true);
    uiEl.addEventListener('change', wake, true);
})();

// FPS 
let lowSpecFpsCount = 0;
let lowSpecFpsTime = 0;

// ==============================================================
//  ?Substeps) 
// ==============================================================
class Cloth {
    constructor(bounds, pinStrokes, res) {
        const bWidth = Math.max(0.01, bounds.maxX - bounds.minX);
        const bHeight = Math.max(0.01, bounds.maxY - bounds.minY);
        const targetAspect = imgAspect > 0 ? imgAspect : 1;
        let resX = res;
        let resY = Math.round(res / targetAspect);
        //  160 ?
        // ?
        const MAX_RES = 160;
        if (resY > MAX_RES) { resY = MAX_RES; resX = Math.round(resY * targetAspect); }
        else if (resX > MAX_RES) { resX = MAX_RES; resY = Math.round(resX / targetAspect); }
        resX = Math.max(4, resX); resY = Math.max(4, resY);

        this.resX = resX;
        this.resY = resY;

        this.particles = [];
        this.normals = null;
        const grid = [];
        const currentMass = Math.max(0.1, parseFloat(massSlider.value));
        const invMass = 1.0 / currentMass;
        this.baseRestLength = Math.min(bWidth / resX, bHeight / resY);
        let hasUserPins = pinStrokes.length > 0;

        for (let j = 0; j <= resY; j++) {
            grid[j] = [];
            for (let i = 0; i <= resX; i++) {
                const u = i / resX, v = j / resY;
                let px = bounds.minX + bWidth * u;
                let py = bounds.minY + bHeight * v;
                const idx = this.particles.length;
                const shouldPin = hasUserPins ? false : (j === resY);

                // ==========================================================
                //  ?
                // ----------------------------------------------------------
                // sin(j)cos(i)?
                //   initialVx += sin(j*0.6)*0.03   ?
                //   initialVy += cos(i*0.6)*0.02   ?
                // 
                //  1  24…?.4…?
                // ?/ ?
                //  0 …0.006 z ?
                const initialVx = 0;
                const initialVy = 0;
                const initialVz = 0;

                const startZ = (Math.random() - 0.5) * 0.012;

                this.particles.push({
                    x: px, y: py, z: startZ,
                    oldX: px - initialVx,
                    oldY: py - initialVy,
                    oldZ: startZ - initialVz,
                    mass: currentMass, invMass: invMass, ix: i, iy: j, pinned: shouldPin, wetness: 0, springs: []
                });
                grid[j][i] = idx;
            }
        }

        this.springs = [];
this.bendSprings = []; // ?
for (let j = 0; j <= resY; j++) {
    for (let i = 0; i <= resX; i++) {
        const idx = grid[j][i];
        if (i + 1 <= resX) this.addSpring(idx, grid[j][i + 1], 'structural', 'h');
        if (j + 1 <= resY) this.addSpring(idx, grid[j + 1][i], 'structural', 'v');
    }
}
for (let j = 0; j < resY; j++) {
    for (let i = 0; i < resX; i++) {
        const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i], d = grid[j + 1][i + 1];
        this.addSpring(a, d, 'shear', 'd');
        this.addSpring(b, c, 'shear', 'd');
    }
}
    //  / 
for (let j = 0; j <= resY; j++) {
    for (let i = 0; i <= resX; i++) {
        const idx = grid[j][i];
        if (i + 2 <= resX) this.addBendSpring(idx, grid[j][i + 2]);
        if (j + 2 <= resY) this.addBendSpring(idx, grid[j + 2][i]);
    }
}
        if (hasUserPins) {
            for (const p of this.particles) {
                for (const strokeObj of pinStrokes) {
                    const stroke = strokeObj.points, lockR = strokeObj.w;
                    for (let s = 0; s < stroke.length - 1; s++) {
                        if (pointSegmentDistance(p.x, p.y, stroke[s].x, stroke[s].y, stroke[s + 1].x, stroke[s + 1].y) < lockR) {
                            p.pinned = true; break;
                        }
                    }
                    if (p.pinned) break;
                }
            }
        }

        const posFlat = [], uvFlat = [], indexList = [];
        for (let j = 0; j <= resY; j++) {
            for (let i = 0; i <= resX; i++) {
                const p = this.particles[grid[j][i]];
                posFlat.push(p.x, p.y, p.z);
                uvFlat.push(i / resX, j / resY);
            }
        }
        for (let j = 0; j < resY; j++) {
            for (let i = 0; i < resX; i++) {
                const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i], d = grid[j + 1][i + 1];
                indexList.push(a, b, c); indexList.push(b, d, c);
            }
        }
        this.originalIndexList = [...indexList];
        this.cutFaces = new Uint8Array(indexList.length / 3);

        //   1~2 ?
        //  ( * ? )?
        // ?
        // ?
        this.facesOfEdge = new Map();
        {
            const nv = this.particles.length;
            for (let f = 0; f < indexList.length / 3; f++) {
                const tri = [indexList[f * 3], indexList[f * 3 + 1], indexList[f * 3 + 2]];
                for (let e = 0; e < 3; e++) {
                    const i0 = tri[e], i1 = tri[(e + 1) % 3];
                    const key = i0 < i1 ? i0 * nv + i1 : i1 * nv + i0;
                    let arr = this.facesOfEdge.get(key);
                    if (!arr) { arr = []; this.facesOfEdge.set(key, arr); }
                    arr.push(f);
                }
            }
        }

        //  ?? ?
        //  ?
        // ?
        this.springOfEdge = new Map();
        {
            const nv = this.particles.length;
            for (let k = 0; k < this.springs.length; k++) {
                const s = this.springs[k];
                if (s.type !== 'structural') continue;
                const u = s.i < s.j ? s.i : s.j, v = s.i < s.j ? s.j : s.i;
                this.springOfEdge.set(u * nv + v, k);
            }
        }

        // ?
        // ???"?
        this.springOfEdgeAny = new Map();
        {
            const nv = this.particles.length;
            for (let k = 0; k < this.springs.length; k++) {
                const s = this.springs[k];
                const u = s.i < s.j ? s.i : s.j, v = s.i < s.j ? s.j : s.i;
                this.springOfEdgeAny.set(u * nv + v, k);
            }
        }

        this.geometry = new THREE.BufferGeometry();
        this.geometry.setAttribute("position", new THREE.Float32BufferAttribute(posFlat, 3));
        this.geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvFlat, 2));
        this.geometry.setAttribute("wetness", new THREE.Float32BufferAttribute(new Float32Array(this.particles.length), 1));
        this.geometry.setIndex(new THREE.Uint32BufferAttribute(indexList, 1));
        this.geometry.setAttribute("prevPosition", new THREE.Float32BufferAttribute(posFlat.slice(), 3));

        const nParticles = this.particles.length;
        const thicknessPos = new Float32Array(nParticles * 6);
        this.thicknessGeometry = new THREE.BufferGeometry();
        this.thicknessGeometry.setAttribute("position", new THREE.BufferAttribute(thicknessPos, 3));
        const thicknessUV = new Float32Array(nParticles * 4);
        for (let i = 0; i < nParticles; i++) {
            const u = uvFlat[i * 2], v = uvFlat[i * 2 + 1];
            thicknessUV[i * 2] = u; thicknessUV[i * 2 + 1] = v;
            thicknessUV[(i + nParticles) * 2] = u; thicknessUV[(i + nParticles) * 2 + 1] = v;
        }
        this.thicknessGeometry.setAttribute("uv", new THREE.BufferAttribute(thicknessUV, 2));

        this.originalBottomIndex = [];
        for (let i = 0; i < indexList.length; i += 3) {
            const a = indexList[i] + nParticles, b = indexList[i+1] + nParticles, c = indexList[i+2] + nParticles;
            this.originalBottomIndex.push(a, c, b);
        }
        const boundary = [];
        for (let i = 0; i <= resX; i++) boundary.push(i);
        for (let j = 1; j <= resY; j++) boundary.push(resX + j*(resX+1));
        for (let i = resX - 1; i >= 0; i--) boundary.push(resY*(resX+1) + i);
        for (let j = resY - 1; j > 0; j--) boundary.push(j*(resX+1));

        const edgeIndex = [];
        for (let i = 0; i < boundary.length; i++) {
            const a = boundary[i], b = boundary[(i + 1) % boundary.length];
            edgeIndex.push(a, b, b + nParticles); edgeIndex.push(a, b + nParticles, a + nParticles);
        }
        this.thicknessGeometry.setIndex(new THREE.Uint32BufferAttribute([...this.originalBottomIndex, ...edgeIndex], 1));

        const mat = new THREE.MeshBasicNodeMaterial({
            color: new THREE.Color(currentClothColor), side: THREE.DoubleSide, wireframe: showGrid,
            transparent: false,                 //  updateClothDepthPolicy 
            opacity: 1.0,
            depthWrite: true,                   // ?
            alphaMap: tearTexture !== null ? tearTexture : pbrAlphaTexture,
            alphaTest: (tearTexture !== null || pbrAlphaTexture !== null) ? 0.05 : 0
        });
        this.mesh = new THREE.Mesh(this.geometry, applyDoubleSide(mat));
        updateClothDepthPolicy(mat);
        //  3D ?
        // ??
        this.mesh.frustumCulled = false;
        this.mesh.castShadow = shadowEnabled;
        this.mesh.receiveShadow = shadowEnabled;

        this.collisionGrid = new Map();
        // Int8Set.has?
        this._lockedBuf = new Int8Array(0);
        this._decorIdx = new Int32Array(0);
        this._decorKey = -1;
                //  GC
        this.cellPool = [];
        this.cellPoolIndex = 0;
        this.collisionFrameCount = 0;

     //  GC
        this.cellPool = [];
        this.cellPoolIndex = 0;
    }

addSpring(i, j, type = 'structural', axis = 'd') {
    const p1 = this.particles[i], p2 = this.particles[j];
    const sIdx = this.springs.length;
    const restLength = Math.hypot(p1.x - p2.x, p1.y - p2.y, p1.z - p2.z);
    this.springs.push({
        i, j,
        restLength,
        originalRestLength: restLength,   // ?
        type, axis,                       // structural / shear? h / v?
        broken: false
    });

    if (!p1.springs) p1.springs = [];
    if (!p2.springs) p2.springs = [];
    p1.springs.push(sIdx);
    p2.springs.push(sIdx);
}

addBendSpring(i, j) {
    const p1 = this.particles[i], p2 = this.particles[j];
    this.bendSprings.push({
        i, j,
        restLength: Math.hypot(p1.x - p2.x, p1.y - p2.y, p1.z - p2.z),
        broken: false
    });
}

    updateGeo() {
        const arr = this.geometry.attributes.position.array;
        const prev = this.geometry.attributes.prevPosition.array;
        prev.set(arr);
        for (let i = 0; i < this.particles.length; i++) {
            const p = this.particles[i];
            arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z;
        }
        this.geometry.attributes.position.needsUpdate = true;
        this.geometry.attributes.prevPosition.needsUpdate = true;

        //  ?
        const needNormals = !lowSpecMode || this._forceNormals || clothNeedsNormals();
        if (needNormals) {
            this._normalTick = (this._normalTick || 0) + 1;
            const interval = lowSpecMode ? 2 : 1;
            if (this._forceNormals || interval === 1 || this._normalTick >= interval) {
                this._normalTick = 0;
                this._forceNormals = false;
                this.geometry.computeVertexNormals();
                const nArr = this.geometry.attributes.normal.array;
                if (!this.normals) this.normals = new Float32Array(this.particles.length * 3);
                this.normals.set(nArr);
            }
        }

        if (thicknessEnabled && this.thicknessGeometry) {
            // ?
            if (!this.normals) {
                this.geometry.computeVertexNormals();
                this.normals = new Float32Array(this.geometry.attributes.normal.array);
            }
            const normals = this.normals;
            const thick = parseFloat(thicknessSizeSlider.value);
            const tArr = this.thicknessGeometry.attributes.position.array;
            const nParticles = this.particles.length;
            for (let i = 0; i < nParticles; i++) {
                const p = this.particles[i];
                const nx = normals[i*3], ny = normals[i*3+1], nz = normals[i*3+2];
                tArr[i*3] = p.x; tArr[i*3+1] = p.y; tArr[i*3+2] = p.z;
                tArr[(i+nParticles)*3] = p.x - nx * thick;
                tArr[(i+nParticles)*3+1] = p.y - ny * thick;
                tArr[(i+nParticles)*3+2] = p.z - nz * thick;
            }
            this.thicknessGeometry.attributes.position.needsUpdate = true;
            this.thicknessGeometry.computeVertexNormals();
        }
    }

        //  ?
    buildCollisionGrid(radiusMul = 1) {
        const pLen = this.particles.length;
        if (pLen === 0) return;

        // ?.6 ??
        // ?  2 ?
        //   ???
        //   ?
        const sliderMul = parseFloat(collisionRadiusSlider.value) || 1;
        const wantedMul = sliderMul * (radiusMul > 0 ? radiusMul : 1);
        const baseRadius = this.baseRestLength * Math.min(wantedMul, MAX_COLLISION_RADIUS_MUL);
        // ?.5  1 ?
        const cellSize = baseRadius * 2.5;
        this._currentBaseRadius = baseRadius;
        this._currentInvCellSize = 1.0 / cellSize;

        // Map GC? 
        const BUCKETS = this._collisionBuckets ||
            (this._collisionBuckets = 1 << Math.max(10, Math.min(16, Math.ceil(Math.log2(Math.max(1024, pLen * 4))))));
        const MASK = BUCKETS - 1;

        // ? single pass?
        if (!this._bucketCount || this._bucketCount.length !== BUCKETS) {
            this._bucketCount = new Int32Array(BUCKETS);
            this._bucketHead = new Int32Array(BUCKETS);
            this._next = new Int32Array(pLen);
        }
        const count = this._bucketCount;
        const head = this._bucketHead;
        const next = this._next;
        count.fill(0);
        head.fill(-1);

        const inv = this._currentInvCellSize;
        const cells = this._cellKey || (this._cellKey = new Int32Array(pLen));

        // ? 
        for (let i = 0; i < pLen; i++) {
            const p = this.particles[i];
            const cx = Math.floor(p.x * inv);
            const cy = Math.floor(p.y * inv);
            const cz = Math.floor(p.z * inv);
            let h = (cx * 73856093) ^ (cy * 19349663) ^ (cz * 83492791);
            h &= MASK;
            cells[i] = h;
            next[i] = head[h];
            head[h] = i;
            count[h]++;
        }

        this._currentBucketMask = MASK;
        this._currentBucketHead = head;
        this._currentNext = next;
        this._currentCellKey = cells;
    }

    //  
    solveCollision(lockedIndices, pushExtra, velNeutral) {
        const pLen = this.particles.length;
        if (pLen === 0) return;
        const head = this._currentBucketHead;
        if (!head) return;
        const next = this._currentNext;
        const MASK = this._currentBucketMask;
        const inv = this._currentInvCellSize;
        const radiusBase = this._currentBaseRadius;
        const particles = this.particles;
        const pushMul = parseFloat(collisionForceSlider.value) * (pushExtra > 0 ? pushExtra : 1);
        // velNeutral
        const damping = velNeutral ? 1 : collisionFriction;
        // ?**
        // ??
        const pushBudget = this.baseRestLength * (velNeutral ? 0.5 : 0.3);
        const used = this._pushUsed && this._pushUsed.length === pLen ? this._pushUsed : (this._pushUsed = new Float32Array(pLen));
        used.fill(0);

        // 
        const decorKey = decorations.length;
        if (this._decorKey !== decorKey || this._decorIdx.length < pLen) {
            this._decorKey = decorKey;
            this._decorIdx = new Int32Array(pLen);
            for (let d = 0; d < decorations.length; d++) {
                const idx = decorations[d].particleIndex;
                if (idx >= 0 && idx < pLen) this._decorIdx[idx] = decorations[d].weight === 'heavy' ? 2 : 1;
            }
        }
        const decorIdx = this._decorIdx;

        // 
        if (this._lockedBuf.length < pLen) this._lockedBuf = new Int8Array(pLen);
        const locked = this._lockedBuf;
        locked.fill(0, 0, pLen);
        for (const idx of lockedIndices) if (idx >= 0 && idx < pLen) locked[idx] = 1;

        const rMul1 = 1.2, rMul2 = 1.5;
        // ??
        let totalPush = 0;

        for (let i = 0; i < pLen; i++) {
            const p1 = particles[i];
            if (p1.pinned || locked[i]) continue;

            const cx = Math.floor(p1.x * inv);
            const cy = Math.floor(p1.y * inv);
            const cz = Math.floor(p1.z * inv);

            const di = decorIdx[i];

            // ? 6 ?.5 7 
            for (let n = 0; n < 7; n++) {
                let hx = cx, hy = cy, hz = cz;
                if (n === 1) hx++;
                else if (n === 2) hx--;
                else if (n === 3) hy++;
                else if (n === 4) hy--;
                else if (n === 5) hz++;
                else if (n === 6) hz--;

                const hash = ((hx * 73856093) ^ (hy * 19349663) ^ (hz * 83492791)) & MASK;
                let j = head[hash];
                while (j !== -1) {
                    if (j > i) {
                        const p2 = particles[j];
                        if (!p2.pinned && !locked[j]) {
                            // ?
                            const ax = p1.ix - p2.ix, ay = p1.iy - p2.iy;
                            if (!((ax <= 1 && ax >= -1) && (ay <= 1 && ay >= -1))) {
                                const dx = p2.x - p1.x, dy = p2.y - p1.y, dz = p2.z - p1.z;
                                const d2 = dx * dx + dy * dy + dz * dz;
                                const dj = decorIdx[j];
                                const rad = (di || dj)
                                    ? radiusBase * (di > dj ? (di === 2 ? rMul2 : rMul1) : (dj === 2 ? rMul2 : rMul1))
                                    : radiusBase;
                                if (d2 < rad * rad) {
                                    const d = Math.sqrt(d2) || 0.001;
                                    const ndx = dx / d, ndy = dy / d, ndz = dz / d;
                                    const overlap = rad - d;
                                    const push = (overlap < rad * 0.5 ? overlap : rad * 0.5) * pushMul;
                                    const w1 = p1.invMass, w2 = p2.invMass;
                                    const wSum = w1 + w2;
                                    if (wSum > 0) {
                                        let m1 = push * (w1 / wSum), m2 = push * (w2 / wSum);
                                        // ?
                                        // "?
                                        const room1 = pushBudget - used[i];
                                        const room2 = pushBudget - used[j];
                                        if (m1 > room1) m1 = room1 > 0 ? room1 : 0;
                                        if (m2 > room2) m2 = room2 > 0 ? room2 : 0;
                                        if (m1 > 0 || m2 > 0) {
                                            used[i] += m1; used[j] += m2;
                                            totalPush += m1 + m2;
                                            p1.x -= ndx * m1; p1.y -= ndy * m1; p1.z -= ndz * m1;
                                            p2.x += ndx * m2; p2.y += ndy * m2; p2.z += ndz * m2;
                                            p1.oldX -= ndx * m1 * damping; p1.oldY -= ndy * m1 * damping; p1.oldZ -= ndz * m1 * damping;
                                            p2.oldX += ndx * m2 * damping; p2.oldY += ndy * m2 * damping; p2.oldZ += ndz * m2 * damping;
                                        }
                                    }
                                }
                            }
                        }
                    }
                    j = next[j];
                }
            }
        }
        this.collisionFrameCount++;
        return totalPush;
    }

    //   / ? 
    wake() {
        if (this._solver) this._solver.wake();
    }

    solverStats() {
        return this._solver ? this._solver.stats : null;
    }

    // ==========================================================
    //   physics-lowspec.js 
    // ----------------------------------------------------------
    // ?
    // 
    //   … Math.pow(massRatio, airExp) ?
    //   … Math.hypot + lockedIndices.has()
    //     ?sqrt + 
    //   …  6 sin + 6 cos ?024 ?
    //   …  Float32Array ?
    //   …  Blender ?
    // ?
    //    =  20 / ?  6.0ms
    //    =  10 / ?  3.5ms
    // ==========================================================
    simulate(dt) {
        if (!this._solver) {
            this._solver = new ClothSolver({ cloth: this, host: clothSolverHost });
            // 
            const want = Number.isFinite(this._wantShape) ? this._wantShape : shapeFactor;
            if (Number.isFinite(want) && want !== 0) this._solver.setShapeScale(want);
        }
        this._solver.setProfile(lowSpecMode ? SOLVER_PROFILES.lowSpec : SOLVER_PROFILES.normal);
        this._solver.simulate(dt);
    }
}

document.getElementById("genBtn").onclick = () => {
    if (!loadedImage) { alert(window.I18N[window.currentLang].alert_no_img); return; }
    //  
    const presetKey = physicsPresetSelect.value;
    const presetForMesh = physicsPresets[presetKey];
    if (!userTouchedMeshRes && presetKey !== "custom" && presetForMesh && presetForMesh.meshRes) {
        meshResSlider.value = presetForMesh.meshRes;
        document.getElementById("meshResValue").textContent = presetForMesh.meshRes;
    }
    destroyCloth();
    //  
    const rawRes = parseInt(meshResSlider.value);
    const meshRes = lowSpecMode ? Math.min(rawRes, LOW_SPEC.MAX_RES) : rawRes;
    let maxW = BOUND_SCALE * 2 * 0.95;
    let maxH = maxW;
    if (imgAspect >= 1) maxH = maxW / imgAspect; else maxW = maxH * imgAspect;
    const bounds = { minX: -maxW / 2, maxX: maxW / 2, minY: -maxH / 2, maxY: maxH / 2 };

    cloth = new Cloth(bounds, pinStrokeList, meshRes);
    // ?
    cloth._wantShape = shapeFactor;
    clothMesh = cloth.mesh;
    (sceneHolder || scene).add(clothMesh);

    // ?
    for (const d of decorPlacementList) {
        let u = (d.x - bounds.minX) / (bounds.maxX - bounds.minX);
        let v = (d.y - bounds.minY) / (bounds.maxY - bounds.minY); // Yj?
        let ix = Math.max(0, Math.min(cloth.resX, Math.round(u * cloth.resX)));
        let iy = Math.max(0, Math.min(cloth.resY, Math.round(v * cloth.resY)));
        const pIndex = iy * (cloth.resX + 1) + ix;

        const mesh = create3DDecorMesh(d.type, d.color, d.mat, d.size);
        scene.add(mesh);
        decorations.push({
            mesh: mesh,
            particleIndex: pIndex,
            radius: mesh.userData.radius,
            weight: d.weight
        });
    }

    undoStack = []; redoStack = [];
    if (!velocityMat) velocityMat = createVelocityMaterial();
    velocityMesh = new THREE.Mesh(cloth.geometry, velocityMat);
    velocityMesh.frustumCulled = false;
    velocityScene.add(velocityMesh);
    switchClothMaterial();
    if (outlineEnabled) updateOutlineMesh();
    if (thicknessEnabled) updateThicknessMesh();

    toggleTex.checked = textureEnabled; toggleLight.checked = lightEnabled; toggleShadow.checked = shadowEnabled;
    toggleCollision.checked = collisionEnabled; toggleOutline.checked = outlineEnabled; toggleGrid.checked = showGrid;
    toggleThickness.checked = thicknessEnabled; toggleThicknessTex.checked = thicknessTexEnabled;
    thicknessCtrl.style.display = thicknessEnabled ? "block" : "none";
    thicknessTexCtrl.style.display = thicknessEnabled ? "grid" : "none";
    thicknessColorCtrl.style.display = (thicknessEnabled && !thicknessTexEnabled) ? "block" : "none";

    setEditMode(false);
    hasGeneratedOnce = true;   // ?
    if (!isSimulating) pauseBtn.click();
    //  
    prevRotX = 0; prevRotY = 0; prevRotZ = 0;
    if (rotXSlider) { rotXSlider.value = 0; rotXValue.textContent = "0°"; }
    if (rotYSlider) { rotYSlider.value = 0; rotYValue.textContent = "0°"; }
    if (rotZSlider) { rotZSlider.value = 0; rotZValue.textContent = "0°"; }
    applyRestPose(physicsPresetSelect.value);
};

// ==============================================================
//  Quick Pinning?
// ?  2~5 ?  /  /  / 
    // ----  ----
// ==============================================================
let pinDragEnabled = false;      // 
let draggingPins = false;        // 

//  UV ?getPreviewPointer 
function pinUvToWorld(u, v) {
    let maxW = BOUND_SCALE * 2 * 0.95;
    let maxH = maxW;
    if (imgAspect >= 1) maxH = maxW / imgAspect;
    else maxW = maxH * imgAspect;
    return { x: u * maxW - maxW / 2, y: maxH / 2 - v * maxH, u, v };
}

// uv v=0 
function pinEdgeStroke(u1, v1, u2, v2, w) {
    const a = pinUvToWorld(u1, v1);
    const b = pinUvToWorld(u2, v2);
    return { points: [{ x: a.x, y: a.y }, { x: b.x, y: b.y }], w: w };
}

// ? 
function pinDotStroke(u, v, w) {
    const r = Math.max(w, 0.06);
    return pinEdgeStroke(u, v, u + 0.0015, v, r);
}

const QUICK_PIN_PATTERNS = {
    top:    (w) => [pinEdgeStroke(0, 0, 1, 0, w)],
    // 2/3/5 N ? N 
    top2:   (w) => [pinDotStroke(0, 0, w), pinDotStroke(1, 0, w)],
    top3:   (w) => [pinDotStroke(0, 0, w), pinDotStroke(0.5, 0, w), pinDotStroke(1, 0, w)],
    top5:   (w) => [0, 0.25, 0.5, 0.75, 1].map(u => pinDotStroke(u, 0, w)),
    corners:(w) => [pinDotStroke(0, 0, w), pinDotStroke(1, 0, w), pinDotStroke(0, 1, w), pinDotStroke(1, 1, w)],
    frame:  (w) => [
        pinEdgeStroke(0, 0, 1, 0, w),
        pinEdgeStroke(0, 1, 1, 1, w),
        pinEdgeStroke(0, 0, 0, 1, w),
        pinEdgeStroke(1, 0, 1, 1, w)
    ],
    sides:  (w) => [pinDotStroke(0, 0.5, w), pinDotStroke(1, 0.5, w)],
    clear:  () => []
};

function applyQuickPin(key) {
    if (!loadedImage) {
        alert(window.I18N[window.currentLang].alert_no_img);
        return;
    }
    const build = QUICK_PIN_PATTERNS[key];
    if (!build) return;

    saveHistory();
    const w = Math.max(0.02, parseFloat(pinRadiusSlider.value) || 0.04);
    pinStrokeList = build(w);
    currentPinStroke = [];
    redrawPreview();

    // ""?
    if (cloth) {
        const genBtnEl = document.getElementById("genBtn");
        if (genBtnEl) genBtnEl.click();
    } else {
        updateEmptyGuide();
    }
}

(function bindQuickPinUI() {
    const btns = document.querySelectorAll(".quick-pin-btn");
    for (const btn of btns) {
        btn.onclick = () => {
            for (const b of btns) b.classList.remove("active");
            btn.classList.add("active");
            applyQuickPin(btn.dataset.quickpin);
        };
    }
    const toggle = document.getElementById("togglePinDrag");
    if (toggle) {
        toggle.onchange = () => {
            pinDragEnabled = toggle.checked;
            if (!pinDragEnabled) { draggingPins = false; draggedParticles = []; }
            if (typeof updatePinDots === "function") updatePinDots();
            if (pinDragEnabled && typeof cam3DEnabled !== "undefined" && cam3DEnabled) {
                cam3DEnabled = false;
                const camToggle = document.getElementById("toggleCam3D");
                if (camToggle) camToggle.checked = false;
            }
            // 开了「解算时可拖动固定点」却还在编辑（涂抹）阶段时，固定点圆片按设计不显示，
            // 用户会以为开关没生效。这里顺手把布料切到解算状态，圆片立刻可见。
            if (pinDragEnabled && editMode && typeof hasGeneratedOnce !== "undefined" && hasGeneratedOnce) {
                setEditMode(false);
                if (typeof updateEmptyGuide === "function") updateEmptyGuide();
                if (typeof updatePinDots === "function") updatePinDots();
            }
        };
    }
})();


function setEditMode(on) {
    editMode = on;
    previewCanvas.style.display = on ? "block" : "none";
    document.getElementById("backToEditBtn").style.display = on ? "none" : "block";
    if (!on) {
        isDrawing = false; isCutting = false;
        if (typeof endDrag === "function") endDrag();
        multiTouchMap.clear();
    }
    updateEmptyGuide();
    // "?
    if (typeof resetStageBarShy === "function") resetStageBarShy();
    if (typeof refreshStageBar === "function") refreshStageBar();
}

// ==============================================================
//  ?
// ==============================================================
function updateEmptyGuide() {
    const guide = document.getElementById("emptyGuide");
    if (!guide) return;
    const stepUpload = document.getElementById("guideStepUpload");
    const stepPin = document.getElementById("guideStepPin");

    // /
    const show = editMode && !cloth;
    guide.style.display = show ? "block" : "none";
    if (!show) return;

    const noImage = !loadedImage;
    // ""?
    // ?
    const showPin = !noImage && !hasGeneratedOnce && pinStrokeList.length === 0;
    if (stepUpload) stepUpload.style.display = noImage ? "block" : "none";
    if (stepPin) stepPin.style.display = showPin ? "flex" : "none";
}

(function bindEmptyGuide() {
    const uploadBtn = document.getElementById("guideUploadBtn");
    if (uploadBtn) uploadBtn.onclick = () => document.getElementById("fileInput").click();
    const genBtn = document.getElementById("guideGenBtn");
    if (genBtn) genBtn.onclick = () => document.getElementById("genBtn").click();
})();

document.getElementById("backToEditBtn").onclick = () => { destroyCloth(); setEditMode(true); };
document.getElementById("clearStrokeBtn").onclick = () => { saveHistory(); pinStrokeList = []; currentPinStroke = []; redrawPreview(); };

document.getElementById("resetBtn").onclick = () => {
    if (!confirm(window.I18N[window.currentLang].reset_confirm)) return;
    destroyCloth();
    pinStrokeList = []; currentPinStroke = []; decorPlacementList = [];
    clearSelection();
    textureFilterSelect.value = "none";
    currentFilterType = "none";
    loadedImage = null; imageTexture = null; textureEnabled = false; lightEnabled = false;
    shadowEnabled = false; collisionEnabled = false; outlineEnabled = false; thicknessEnabled = false; showGrid = false;
    flipH = false; flipV = false;
    currentClothColor = "#9BCDEC"; clothColorInput.value = "#9BCDEC";
    if (ambientLight) ambientLight.visible = false;
    if (dirLight) dirLight.visible = false;
    if (groundMesh) groundMesh.visible = false;
    if (groundShadowMesh) groundShadowMesh.visible = false;
    if (backWallMesh) backWallMesh.visible = false;
    toggleTex.checked = false; toggleLight.checked = false; toggleShadow.checked = false;
    toggleCollision.checked = false; toggleOutline.checked = false; toggleGrid.checked = false; toggleThickness.checked = false;
    roughnessSlider.value = 0.75; metalnessSlider.value = 0.5; opacitySlider.value = 1.0;
    clothOpacity = 1.0; flatShadingEnabled = false; toggleFlat.checked = false;
    document.getElementById("roughnessValue").textContent = "0.75";
    document.getElementById("metalnessValue").textContent = "0.50";
    document.getElementById("opacityValue").textContent = "1.00";
    toggleBlur.checked = false; blurEnabled = false; blurCtrl.style.display = "none";
    thicknessCtrl.style.display = "none"; thicknessTexCtrl.style.display = "none"; thicknessColorCtrl.style.display = "none";
    toggleThicknessTex.checked = false; thicknessTexEnabled = false;
    windNoiseAmpSlider.value = 0.40; windRandomSlider.value = 0.50; windSpeedSlider.value = 1.60;
    outlineThickSlider.value = 0.008; outlineColorInput.value = "#000000";
    massSlider.value = 25.0; windSlider.value = 0.3; windDirSlider.value = 0;

    windPresetSelect.value = "custom"; toggleWind.checked = false; windEnabled = false;

    zoomSlider.value = 1;
    document.getElementById("zoomValue").textContent = "1.00";
    camXSlider.value = 0;
    document.getElementById("camXValue").textContent = "0.00";
    camYSlider.value = 0;
    document.getElementById("camYValue").textContent = "0.00";
    maxStretchSlider.value = 1.5;
    document.getElementById("maxStretchValue").textContent = "1.5";
    dampingSlider.value = 0.07;
    document.getElementById("dampingValue").textContent = "0.07";
    document.getElementById("constraintIterations").value = 6;
    document.getElementById("constraintIterationsValue").textContent = "6";
    document.getElementById("physicsHz").value = 100;
    document.getElementById("physicsHzValue").textContent = "100";
    maxDragDistanceSlider.value = 0.6;
    document.getElementById("maxDragDistanceValue").textContent = "0.60";

    document.querySelector('input[name="dragModeRadio"][value="area"]').checked = true;
    dragMode = "area"; dragRadiusCtrl.style.display = "grid";
    if (maxDragDistanceCtrl) maxDragDistanceCtrl.style.display = "grid";
    dragRadiusSlider.value = 0.05;
    document.getElementById("dragRadiusValue").textContent = "0.05";

    tearThresholdSlider.value = 1.2;
    document.getElementById("tearThresholdValue").textContent = "1.20";
    tearPresetSelect.value = "normal";
    if (tearSettingsGroup) tearSettingsGroup.style.display = "none";

    if (tearCtx) {
        tearCtx.fillStyle = '#ffffff';
        tearCtx.fillRect(0, 0, tearCanvas.width, tearCanvas.height);
        if (tearTexture) tearTexture.needsUpdate = true;
    }

    eraserModeSelect.value = "whole"; eraserMode = "whole"; eraserModeCtrl.style.display = "none";
    knifeRadiusSlider.value = 0.012;
    document.getElementById("knifeRadiusValue").textContent = "0.012";
    knifeRadiusCtrl.style.display = "none";
    setDrawMode("pinstroke");
    physicsPresetSelect.value = "cotton"; materialPresetSelect.value = "default";
    meshResSlider.value = 48;
    document.getElementById("meshResValue").textContent = "48";
    document.getElementById("windDirValue").textContent = "0°";
    pbrTextureSelect.value = "none"; currentPbrType = "none";
    if (pbrCustomNormalTexture) pbrCustomNormalTexture.dispose();
    pbrCustomNormalTexture = null;
    customNormalCtrl.style.display = "none"; customNormalInput.value = "";
    togglePbrNoise.checked = false; pbrNoiseEnabled = false;
    pbrNoiseCtrl.style.display = "none"; pbrNoiseIntensityCtrl.style.display = "none"; pbrNoiseSizeCtrl.style.display = "none";
    pbrNoiseStyleSelect.value = "sand"; pbrNoiseIntensitySlider.value = 0.5; pbrNoiseIntensity = 0.5;
    pbrNoiseSizeSlider.value = 4; pbrNoiseSize = 4.0;
    document.getElementById("pbrNoiseSizeValue").textContent = "4";
    pbrTexSizeCtrl.style.display = "none"; pbrNormalScaleCtrl.style.display = "none";
    pbrNormalScaleSlider.value = 1.0; pbrNormalScale = 1.0;
    document.getElementById("pbrNormalScaleValue").textContent = "1.0";
    updatePbrTextures();
    lightXSlider.value = 2; lightYSlider.value = 4.5; lightZSlider.value = 5;
    lightColorInput.value = "#ffffff";
    updateLightPosition();
    waterEnabled = false; clothWetness = 0; lastWetnessPercent = -1;
    if (wetnessValueEl) wetnessValueEl.textContent = "0.0%";
    evapSpeedSlider.value = 0.002; evaporationSpeed = 0.002;
    document.getElementById("evapSpeedValue").textContent = "0.0020";
    waterDropSizeSlider.value = 1.0; waterDropSize = 1.0;
    waterDropSizeValueEl.textContent = "1.0";
    waterDropDensitySlider.value = 1.0; waterDropDensity = 1.0;
    waterDropDensityValueEl.textContent = "1.0";
    waterNormalIntensitySlider.value = 1.0; waterNormalIntensity = 1.0;
    waterNormalIntensityValueEl.textContent = "1.0";
    collisionRadiusSlider.value = 0.9;
    collisionForceSlider.value = 0.8;
    collisionItersSlider.value = 2;
    document.getElementById("collisionRadiusValue").textContent = "0.90";
    document.getElementById("collisionForceValue").textContent = "0.8";
    document.getElementById("collisionItersValue").textContent = "2";
    collisionPresetSelect.value = "balance";
    resetBgBtn.click();
    document.getElementById("fileInput").value = "";
    textureFilterSelect.value = "none";
    currentFilterType = "none";
    filterStrengthSlider.value = 1.0;
    currentFilterStrength = 1.0;
    filterStrengthValue.textContent = "0.30";
    filterStrengthCtrl.style.display = "none";
    toggleHolo.checked = false;
    holoEnabled = false;
    holoIntensitySlider.value = 0.8;
    holoIntensityValue.textContent = "0.80";
    holoIntensityCtrl.style.display = "none";
    toggleHolo.checked = false;
    holoEnabled = false;
    filterStrengthSlider.value = 0.3;
    currentFilterStrength = 0.3;
    filterStrengthValue.textContent = "0.30";
    togglePlasticity.checked = false; plasticityEnabled = false;
document.getElementById("plasticityRate").value = 0.05; plasticityRate = 0.05;
document.getElementById("plasticityThreshold").value = 1.05; plasticityThreshold = 1.05;
document.getElementById("plasticityRecovery").value = 0; plasticityRecovery = 0;
document.getElementById("plasticityMax").value = 3.0; plasticityMax = 3.0;
document.getElementById("bendStiffness").value = 0.1; bendStiffness = 0.1;
document.getElementById("shearStiffness").value = 1.0; shearStiffness = 1.0;
document.getElementById("stiffX").value = 1.0; stiffX = 1.0;
document.getElementById("stiffY").value = 1.0; stiffY = 1.0;
document.getElementById("springDamping").value = 0; springDamping = 0;
document.getElementById("windSpatialFreq").value = 4; windSpatialFreq = 4;
document.getElementById("windZ").value = 0; windZ = 0;
document.getElementById("gravityAngle").value = 0; gravityAngle = 0;
document.getElementById("toggleGround").checked = true; groundCollisionEnabled = true;
    // 
    groundVisible = false;
    const groundShowToggle = document.getElementById("toggleGroundShow");
    if (groundShowToggle) groundShowToggle.checked = false;
    updateGroundDisplay();
document.getElementById("groundY").value = -1.5; groundY = -1.5;
document.getElementById("groundFriction").value = 0.8; groundFriction = 0.8;
document.getElementById("collisionFriction").value = 0.6; collisionFriction = 0.6;
document.getElementById("dragStrength").value = 0.4; dragStrength = 0.4;
document.getElementById("dragResistance").value = 0.35; dragResistance = 0.35;
document.getElementById("dragResistanceValue").textContent = "0.35";
document.getElementById("airDampingExp").value = 0.2; airDampingExp = 0.2;
document.getElementById("maxVelocity").value = 0.2; maxVelocity = 0.2;
document.getElementById("velocityRetention").value = 1.0; velocityRetention = 1.0;
    //  0
    // ?
    shapeFactor = 0;
    if (typeof syncShapeSliderFromState === "function") syncShapeSliderFromState();
    if (rotXSlider) { rotXSlider.value = 0; rotXValue.textContent = "0°"; prevRotX = 0; }
    if (rotZSlider) { rotZSlider.value = 0; rotZValue.textContent = "0°"; prevRotZ = 0; }
    if (resetRotBtn) resetRotBtn.click();

    if (dragDepthSelect) {
        dragDepthSelect.value = "auto";
        dragDepthMode = "auto";
    }

    setEditMode(true);
    redrawPreview();
    updateCamera();
    // ?
applyPresetToSliders(physicsPresets.cotton);
physicsPresetSelect.value = "cotton";
};

//  CSS ?--val ?
// ?
function paintSliderFill(slider) {
    if (!slider) return;
    const min = parseFloat(slider.min) || 0;
    const max = parseFloat(slider.max) || 100;
    const v = parseFloat(slider.value) || 0;
    const pct = max > min ? ((v - min) / (max - min)) * 100 : 0;
    slider.style.setProperty('--val', pct.toFixed(2) + '%');
}

function bindSlider(id, valueId, callback, format = (v) => parseFloat(v).toFixed(2)) {
    const slider = document.getElementById(id);
    const display = document.getElementById(valueId);
    if (!slider || !display) return;
    paintSliderFill(slider);
    slider.oninput = () => {
        display.textContent = format(slider.value);
        paintSliderFill(slider);
        if (callback) callback(parseFloat(slider.value));
    };
}

function bindToggle(id, callback) {
    const el = document.getElementById(id);
    if (el) el.onchange = () => callback(el.checked);
}

bindSlider("zoom", "zoomValue", updateCamera);
bindSlider("camX", "camXValue", updateCamera);
bindSlider("camY", "camYValue", updateCamera);
bindSlider("pinRadius", "pinRadiusValue", redrawPreview, (v) => parseFloat(v).toFixed(3));
bindSlider("simMult", "simMultValue", null, (v) => parseFloat(v).toFixed(2));
bindSlider("meshRes", "meshResValue", null, (v) => parseInt(v));

// ?bindSlider ?
// ?oninput ?
(function paintAllSliders() {
    const list = document.querySelectorAll('input[type="range"]');
    for (let i = 0; i < list.length; i++) {
        const s = list[i];
        if (s._fillBound) continue;
        s._fillBound = true;
        paintSliderFill(s);
        s.addEventListener('input', () => paintSliderFill(s));
        s.addEventListener('change', () => paintSliderFill(s));
    }
})();

// 轨道上那段粉色是 CSS 渐变（--val），只有 input/change 事件会重画。
// 但代码里很多地方是直接写 `slider.value = ...`（重置、套用预设、滚轮缩放），
// 滑块会跳到新位置、粉色填充却停在上一个值 —— 用户看到的就是"滑块不跟着实际的条走"。
// 每帧比一次值，变了就重画（十几个元素，开销可以忽略）。
const sliderFillList = [];
const sliderFillLast = new Map();
let sliderFillTick = 0;
function syncSliderFills() {
    // 面板里的滑块基本都在首屏 DOM 里；装饰品、预设这类后插入的每 30 帧补一次。
    if (sliderFillTick++ % 30 === 0) {
        const live = document.querySelectorAll('input[type="range"]');
        if (live.length !== sliderFillList.length) {
            sliderFillList.length = 0;
            for (let i = 0; i < live.length; i++) sliderFillList.push(live[i]);
        }
    }
    for (let i = 0; i < sliderFillList.length; i++) {
        const s = sliderFillList[i];
        if (!s.isConnected) continue;
        if (sliderFillLast.get(s) === s.value) continue;
        sliderFillLast.set(s, s.value);
        paintSliderFill(s);
    }
}

//   / 
bindSlider("shakeAmp", "shakeAmpValue", (v) => { if (SHAKE) SHAKE.amp = v; }, (v) => parseFloat(v).toFixed(1));
bindSlider("shakeFrames", "shakeFramesValue", (v) => { if (SHAKE) SHAKE.frames = v; }, (v) => parseInt(v));

//   / 
bindSlider("shapeScale", "shapeScaleValue", (v) => {
    shapeFactor = Number.isFinite(v) ? v : 0;
    applyShapeScale();
}, (v) => parseFloat(v).toFixed(3));
// 
if (meshResSlider) meshResSlider.addEventListener("input", () => { userTouchedMeshRes = true; });
if (meshResSlider) meshResSlider.addEventListener("change", () => { userTouchedMeshRes = true; });
bindSlider("knifeRadius", "knifeRadiusValue", null, (v) => parseFloat(v).toFixed(3));
bindSlider("dragRadius", "dragRadiusValue", null, (v) => parseFloat(v).toFixed(2));
bindSlider("maxDragDistance", "maxDragDistanceValue", null, (v) => parseFloat(v).toFixed(2));

bindSlider("stiffness", "stiffnessValue", null);
bindSlider("maxStretch", "maxStretchValue", null, (v) => parseFloat(v).toFixed(1));
bindSlider("damping", "dampingValue", null);
bindSlider("gravity", "gravityValue", null);
bindSlider("mass", "massValue", null, (v) => parseFloat(v).toFixed(1));
bindSlider("constraintIterations", "constraintIterationsValue", null, (v) => parseInt(v));
bindSlider("physicsHz", "physicsHzValue", () => { accumulator = 0; }, (v) => parseInt(v));

bindSlider("wind", "windValue", null);
bindSlider("windDir", "windDirValue", null, (v) => parseInt(v) + "°");
bindSlider("windNoiseAmp", "windNoiseAmpValue", null);
bindSlider("windRandom", "windRandomValue", null);
bindSlider("windSpeed", "windSpeedValue", null);

bindSlider("lightIntensity", "lightIntensityValue", (v) => {
    if (dirLight && lightEnabled) dirLight.intensity = v;
});
bindSlider("roughness", "roughnessValue", applyMaterialProps, (v) => parseFloat(v).toFixed(2));
bindSlider("metalness", "metalnessValue", applyMaterialProps, (v) => parseFloat(v).toFixed(2));
bindSlider("opacity", "opacityValue", (v) => { clothOpacity = v; applyMaterialProps(); }, (v) => parseFloat(v).toFixed(2));
bindSlider("lightX", "lightXValue", updateLightPosition, (v) => parseFloat(v).toFixed(1));
bindSlider("lightY", "lightYValue", updateLightPosition, (v) => parseFloat(v).toFixed(1));
bindSlider("lightZ", "lightZValue", updateLightPosition, (v) => parseFloat(v).toFixed(1));

bindSlider("blurStrength", "blurStrengthValue", null);

// ==============================================================
//  sfx.js  window.ClothSFX?
// ==============================================================
function initSfxControls() {
    const SFX = window.ClothSFX;
    if (!SFX || !sfxPresetSelect) return;

    //  sfx.js 
    const fillSfxPresetOptions = () => {
        const keep = sfxPresetSelect.value || (SFX.state && SFX.state.preset) || "cotton";
        sfxPresetSelect.innerHTML = "";
        for (const p of SFX.listPresets()) {
            const op = document.createElement("option");
            op.value = p.id;
            op.textContent = sfxPresName(p.id, p.name);
            sfxPresetSelect.appendChild(op);
        }
        sfxPresetSelect.value = keep;
        if (!sfxPresetSelect.value && sfxPresetSelect.options.length) {
            sfxPresetSelect.selectedIndex = 0;
        }
    };
    fillSfxPresetOptions();

    const refreshState = () => {
        const st = SFX.state;
        if (sfxToggle) sfxToggle.checked = st.enabled;
        if (sfxCollisionToggle) sfxCollisionToggle.checked = st.collisionSound;
        if (sfxWindToggle) sfxWindToggle.checked = st.windSound;
        if (sfxStateText) {
            sfxStateText.textContent = st.enabled
                ? (st.ready ? T("sfx_state_on", "运行中") : T("sfx_state_armed", ""))
                : T("sfx_state_off", "未启用");
        }
    };
    SFX.onStateChange(refreshState);
    refreshState();
    // ?
    window.addEventListener("languageChanged", () => {
        fillSfxPresetOptions();
        refreshState();
    });

    if (sfxToggle) {
        sfxToggle.onchange = () => {
            SFX.setEnabled(sfxToggle.checked);
            if (sfxToggle.checked) SFX.unlock();
            refreshState();
        };
    }

    // ?
    const autoUnlock = () => {
        const auto = sfxAutoUnlockToggle ? sfxAutoUnlockToggle.checked : true;
        if (!auto) return;
        // "" enable 
        if (!SFX.state.enabled) SFX.setEnabled(true);
        SFX.unlock();
        refreshState();
    };
    canvasHost.addEventListener("pointerdown", autoUnlock, { passive: true });

    sfxPresetSelect.onchange = () => {
        SFX.setPreset(sfxPresetSelect.value);
        refreshState();
    };

    if (sfxVolumeSlider) {
        sfxVolumeSlider.oninput = () => {
            const v = parseFloat(sfxVolumeSlider.value) || 0;
            SFX.setVolume(v);
            const dv = document.getElementById("sfxVolumeValue");
            if (dv) dv.textContent = v.toFixed(2);
        };
    }
    const gainBinder = (slider, dvId, kind) => {
        if (!slider) return;
        slider.oninput = () => {
            const v = parseFloat(slider.value) || 0;
            SFX.setGain(kind, v);
            const dv = document.getElementById(dvId);
            if (dv) dv.textContent = v.toFixed(2);
        };
    };
    gainBinder(sfxDragGainSlider, "sfxDragGainValue", "drag");
    gainBinder(sfxCutGainSlider, "sfxCutGainValue", "cut");
    gainBinder(sfxTearGainSlider, "sfxTearGainValue", "tear");

    //  ? 
    if (sfxCollisionToggle) {
        sfxCollisionToggle.checked = SFX.state.collisionSound;
        sfxCollisionToggle.onchange = () => {
            SFX.setCollisionSound(sfxCollisionToggle.checked);
            // 
            if (sfxCollisionToggle.checked) SFX.unlock();
            refreshState();
        };
    }
    if (sfxWindToggle) {
        sfxWindToggle.checked = SFX.state.windSound;
        sfxWindToggle.onchange = () => {
            SFX.setWindSound(sfxWindToggle.checked);
            if (sfxWindToggle.checked) SFX.unlock();
            refreshState();
        };
    }

    // ?
    SFX.setVolume(sfxVolumeSlider ? (parseFloat(sfxVolumeSlider.value) || 0.6) : 0.6);
}
bindSlider("thicknessSize", "thicknessSizeValue", null, (v) => parseFloat(v).toFixed(3));
bindSlider("outlineThick", "outlineThickValue", updateOutlineMesh, (v) => parseFloat(v).toFixed(3));
bindSlider("evapSpeed", "evapSpeedValue", (v) => { evaporationSpeed = v; }, (v) => parseFloat(v).toFixed(4));

bindSlider("pbrTextureSize", "pbrTexSizeValue", (v) => { pbrTexSize = v; applyPbrRepeat(); }, (v) => parseInt(v));
bindSlider("pbrNormalScale", "pbrNormalScaleValue", (v) => { pbrNormalScale = v; applyMaterialProps(); if (thicknessEnabled) updateThicknessMesh(); }, (v) => parseFloat(v).toFixed(1));
bindSlider("pbrNoiseIntensity", "pbrNoiseIntensityValue", (v) => { pbrNoiseIntensity = v; if (activeShaderRef && activeShaderRef.uniforms.uNoiseIntensity) activeShaderRef.uniforms.uNoiseIntensity.value = v; }, (v) => parseFloat(v).toFixed(2));
bindSlider("pbrNoiseSize", "pbrNoiseSizeValue", (v) => { pbrNoiseSize = v; applyPbrRepeat(); }, (v) => parseInt(v));
bindSlider("toonSteps", "toonStepsValue", () => { if (clothMesh) switchClothMaterial(); }, (v) => parseInt(v));
bindSlider("holoIntensity", "holoIntensityValue", (v) => { if (clothMesh && holoEnabled && activeShaderRef && activeShaderRef.uniforms.uHoloIntensity) activeShaderRef.uniforms.uHoloIntensity.value = v; }, (v) => parseFloat(v).toFixed(2));
bindSlider("waterDropSize", "waterDropSizeValue", (v) => { waterDropSize = v; scheduleRegenerateWaterTexture(); }, (v) => parseFloat(v).toFixed(1));
bindSlider("waterDropDensity", "waterDropDensityValue", (v) => { waterDropDensity = v; scheduleRegenerateWaterTexture(); }, (v) => parseFloat(v).toFixed(1));
bindSlider("waterNormalIntensity", "waterNormalIntensityValue", (v) => { waterNormalIntensity = v; if (activeShaderRef && activeShaderRef.uniforms.uWaterIntensity) activeShaderRef.uniforms.uWaterIntensity.value = v; }, (v) => parseFloat(v).toFixed(1));

bindSlider("collisionRadius", "collisionRadiusValue", () => { collisionPresetSelect.value = "custom"; }, (v) => parseFloat(v).toFixed(2));
bindSlider("collisionForce", "collisionForceValue", () => { collisionPresetSelect.value = "custom"; }, (v) => parseFloat(v).toFixed(1));
bindSlider("collisionIters", "collisionItersValue", () => { collisionPresetSelect.value = "custom"; }, (v) => parseInt(v));
// 
bindSlider("matTransmission", "matTransmissionValue", (v) => { clothTransmission = v; applyMaterialProps(); if (clothMesh) switchClothMaterial(); });
bindSlider("matClearcoat", "matClearcoatValue", (v) => { clothClearcoat = v; applyMaterialProps(); if (clothMesh) switchClothMaterial(); });
bindSlider("matIor", "matIorValue", (v) => { clothIor = v; applyMaterialProps(); if (clothMesh) switchClothMaterial(); });
bindSlider("matThickness", "matThicknessValue", (v) => { clothThickness = v; applyMaterialProps(); if (clothMesh) switchClothMaterial(); });
bindSlider("matAttenuation", "matAttenuationValue", (v) => { clothAttenuation = v; applyMaterialProps(); if (clothMesh) switchClothMaterial(); });
bindSlider("matIridescence", "matIridescenceValue", (v) => { clothIridescence = v; applyMaterialProps(); if (clothMesh) switchClothMaterial(); });
bindSlider("matIridescenceIor", "matIridescenceIorValue", (v) => { clothIridescenceIor = v; applyMaterialProps(); if (clothMesh) switchClothMaterial(); });
bindSlider("matSheen", "matSheenValue", (v) => { clothSheen = v; applyMaterialProps(); if (clothMesh) switchClothMaterial(); });
bindSlider("matSheenRoughness", "matSheenRoughnessValue", (v) => { clothSheenRoughness = v; applyMaterialProps(); if (clothMesh) switchClothMaterial(); });
//  WebGPU ?
bindSlider("matAnisotropy", "matAnisotropyValue", (v) => { clothAnisotropy = v; applyMaterialProps(); if (clothMesh) switchClothMaterial(); }, (v) => parseFloat(v).toFixed(2));
bindSlider("matAnisotropyRotation", "matAnisotropyRotationValue", (v) => { clothAnisotropyRotation = v * Math.PI / 180; applyMaterialProps(); if (clothMesh) switchClothMaterial(); }, (v) => parseInt(v) + "°");
bindSlider("matDispersion", "matDispersionValue", (v) => { clothDispersion = v; applyMaterialProps(); if (clothMesh) switchClothMaterial(); }, (v) => parseFloat(v).toFixed(2));
bindSlider("matSpecularIntensity", "matSpecularIntensityValue", (v) => { clothSpecularIntensity = v; applyMaterialProps(); if (clothMesh) switchClothMaterial(); }, (v) => parseFloat(v).toFixed(2));
bindSlider("matIridescenceThicknessMin", "matIridescenceThicknessMinValue", (v) => { clothIridescenceThicknessMin = v; applyMaterialProps(); if (clothMesh) switchClothMaterial(); }, (v) => parseInt(v));
bindSlider("matIridescenceThicknessMax", "matIridescenceThicknessMaxValue", (v) => { clothIridescenceThicknessMax = v; applyMaterialProps(); if (clothMesh) switchClothMaterial(); }, (v) => parseInt(v));
bindSlider("matRetroreflectivity", "matRetroreflectivityValue", (v) => { clothRetroreflectivity = v; applyMaterialProps(); if (clothMesh) switchClothMaterial(); }, (v) => parseFloat(v).toFixed(2));

document.getElementById("matAttenuationColor").oninput = (e) => { clothAttenuationColor = e.target.value; applyMaterialProps(); if (clothMesh) switchClothMaterial(); };
document.getElementById("matSheenColor").oninput = (e) => { clothSheenColor = e.target.value; applyMaterialProps(); if (clothMesh) switchClothMaterial(); };
const matSpecColorEl = document.getElementById("matSpecularColor");
if (matSpecColorEl) matSpecColorEl.oninput = (e) => { clothSpecularColor = e.target.value; applyMaterialProps(); if (clothMesh) switchClothMaterial(); };
function bindPhysSlider(id, valId, setter, fmt) {
    bindSlider(id, valId, (v) => {
        setter(v);
        if (physicsPresetSelect) physicsPresetSelect.value = "custom";
    }, fmt);
}

bindPhysSlider("plasticityRate",      "plasticityRateValue",      v => plasticityRate = v);
bindPhysSlider("plasticityThreshold", "plasticityThresholdValue", v => plasticityThreshold = v);
bindPhysSlider("plasticityRecovery",  "plasticityRecoveryValue",  v => plasticityRecovery = v, v => parseFloat(v).toFixed(3));
bindPhysSlider("plasticityMax",       "plasticityMaxValue",       v => plasticityMax = v, v => parseFloat(v).toFixed(1));
bindPhysSlider("bendStiffness",       "bendStiffnessValue",       v => bendStiffness = v);
bindPhysSlider("shearStiffness",      "shearStiffnessValue",      v => shearStiffness = v);
bindPhysSlider("stiffX",              "stiffXValue",              v => stiffX = v);
bindPhysSlider("stiffY",              "stiffYValue",              v => stiffY = v);
bindPhysSlider("springDamping",       "springDampingValue",       v => springDamping = v);
bindPhysSlider("windSpatialFreq",     "windSpatialFreqValue",     v => windSpatialFreq = v, v => parseFloat(v).toFixed(1));
bindPhysSlider("windZ",               "windZValue",               v => windZ = v);
bindPhysSlider("gravityAngle",        "gravityAngleValue",        v => gravityAngle = v, v => parseInt(v) + "°");
bindPhysSlider("groundY",             "groundYValue",             v => { groundY = v; updateGroundDisplay(); });
bindPhysSlider("groundFriction",      "groundFrictionValue",      v => groundFriction = v);
bindPhysSlider("collisionFriction",   "collisionFrictionValue",   v => collisionFriction = v);
bindPhysSlider("dragStrength",        "dragStrengthValue",        v => dragStrength = v);
bindPhysSlider("dragResistance", "dragResistanceValue", v => dragResistance = v);
bindPhysSlider("airDampingExp",       "airDampingExpValue",       v => airDampingExp = v);
bindPhysSlider("maxVelocity",         "maxVelocityValue",         v => maxVelocity = v);
bindPhysSlider("velocityRetention",   "velocityRetentionValue",   v => velocityRetention = v, v => parseFloat(v).toFixed(3));

// 
bindToggle("togglePlasticity", (c) => { plasticityEnabled = c; physicsPresetSelect.value = "custom"; });
bindToggle("toggleGround",     (c) => { groundCollisionEnabled = c; physicsPresetSelect.value = "custom"; });

bindToggle("togglePlasticity", (checked) => plasticityEnabled = checked);
bindToggle("toggleGround", (checked) => groundCollisionEnabled = checked);
let filterDebounceTimer = null;
if (filterStrengthSlider) {
    filterStrengthSlider.oninput = () => {
        currentFilterStrength = parseFloat(filterStrengthSlider.value);
        filterStrengthValue.textContent = currentFilterStrength.toFixed(2);
        if (filterDebounceTimer) clearTimeout(filterDebounceTimer);
        filterDebounceTimer = setTimeout(() => {
            if (loadedImage && currentFilterType !== "none") {
                refreshImageTexture();
                if (clothMesh) switchClothMaterial();
                if (thicknessEnabled) updateThicknessMesh();
            }
        }, 150);
    };
}

textureFilterSelect.onchange = () => {
    currentFilterType = textureFilterSelect.value;
    filterStrengthCtrl.style.display = currentFilterType === "none" ? "none" : "grid";
    if (loadedImage) {
        refreshImageTexture();
        if (clothMesh) switchClothMaterial();
        if (thicknessEnabled) updateThicknessMesh();
    }
};

toggleHolo.onchange = () => {
    holoEnabled = toggleHolo.checked;
    if (holoIntensityCtrl) holoIntensityCtrl.style.display = holoEnabled ? "grid" : "none";
    if (!lightEnabled && holoEnabled) {
        toggleLight.checked = true;
        toggleLight.dispatchEvent(new Event('change'));
    }
    if (clothMesh) switchClothMaterial();
};

bindToggle("toggleClothMove", (checked) => {
    clothMoveEnabled = checked;
    if (!checked) endClothMove();
});

bindToggle("toggleWind", (checked) => windEnabled = checked);
bindToggle("toggleCollision", (checked) => collisionEnabled = checked);

bindToggle("toggleTex", (checked) => {
    if (!clothMesh || !cloth) { document.getElementById("toggleTex").checked = false; return; }
    textureEnabled = checked;
    switchClothMaterial();
    if (clothMesh) clothMesh.material.wireframe = showGrid;
    if (thicknessEnabled) updateThicknessMesh();
});

bindToggle("toggleThickness", (checked) => {
    thicknessEnabled = checked;
    document.getElementById("thicknessCtrl").style.display = checked ? "block" : "none";
    document.getElementById("thicknessTexCtrl").style.display = checked ? "grid" : "none";
    document.getElementById("thicknessColorCtrl").style.display = (checked && !thicknessTexEnabled) ? "block" : "none";
    updateThicknessMesh();
});

bindToggle("toggleThicknessTex", (checked) => {
    thicknessTexEnabled = checked;
    document.getElementById("thicknessColorCtrl").style.display = (thicknessEnabled && !checked) ? "block" : "none";
    updateThicknessMesh();
});

bindToggle("toggleGroundShow", (checked) => {
    groundVisible = checked;
    updateGroundDisplay();
});

bindToggle("toggleOutline", (checked) => { outlineEnabled = checked; updateOutlineMesh(); });
bindToggle("toggleGrid", (checked) => {
    showGrid = checked;
    redrawPreview();
    applyGridRendering();
});

/**
 *  three wireframe  1px?* ?D "" polygonOffset?* ?*/
function applyGridRendering() {
    if (!clothMesh || !clothMesh.material) return;
    const m = clothMesh.material;
    m.wireframe = showGrid;
    m.polygonOffset = !!showGrid;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -2;
    m.needsUpdate = true;
}

//  three ? D ?
// ?z ?  z-fighting ?
bindToggle("toggleThicknessMesh", (checked) => { thicknessEnabled = checked; updateThicknessMesh(); });
bindToggle("toggleBlur", (checked) => {
    blurEnabled = checked;
    document.getElementById("blurCtrl").style.display = checked ? "grid" : "none";
    if (checked) blurNeedsReset = true;
    if (!checked && renderer) renderer.setRenderTarget(null);
});

toggleLight.onchange = () => {
    lightEnabled = toggleLight.checked;
    if (lightEnabled) {
        if (!ambientLight || !dirLight) {
            //  
            ambientLight = new THREE.HemisphereLight(0xffffff, 0x444466, 0.8); 
            
            // ?UI ?
            dirLight = new THREE.DirectionalLight(lightColorInput.value, parseFloat(lightIntensitySlider.value) || 1.0);
            dirLight.position.set(parseFloat(lightXSlider.value), parseFloat(lightYSlider.value), parseFloat(lightZSlider.value));
            
            dirLight.castShadow = true; 
            //  
            const shadowSize = lowSpecMode ? LOW_SPEC.SHADOW_SIZE : 2048;
            dirLight.shadow.mapSize.width = shadowSize; 
            dirLight.shadow.mapSize.height = shadowSize;
            dirLight.shadow.camera.near = 0.1; 
            dirLight.shadow.camera.far = 20;
            dirLight.shadow.camera.left = -5; 
            dirLight.shadow.camera.right = 5;
            dirLight.shadow.camera.top = 5; 
            dirLight.shadow.camera.bottom = -5;
            
            dirLight.shadow.bias = -0.0005;
            dirLight.shadow.normalBias = 0.02; 
            
            scene.add(ambientLight); 
            scene.add(dirLight);
        } else {
            ambientLight.visible = true; 
            dirLight.visible = true;
        }
        // ...  ...
        
        //  
        if (!shadowEnabled) {
            toggleShadow.checked = true;
            toggleShadow.dispatchEvent(new Event('change'));
        }
    } else {
        if (ambientLight) ambientLight.visible = false;
        if (dirLight) dirLight.visible = false;
    }
    if (clothMesh) switchClothMaterial();
    if (thicknessEnabled) updateThicknessMesh();
};

let lastTime = performance.now();
let accumulator = 0;
const MAX_STEPS = 4;

// ?
let selfCheckText = "";
let selfCheckUntil = 0;

//  ?
// x ? AABB -
// ?28 ?
function countClothSelfIntersections() {
    if (!cloth || !cloth.particles || !cloth.geometry) return -1;
    const idx = cloth.geometry.index.array;
    const P = cloth.particles;
    const T = Math.floor(idx.length / 3);
    if (T === 0) return -1;
    const box = new Float32Array(T * 6);
    for (let t = 0; t < T; t++) {
        let minx = Infinity, miny = Infinity, minz = Infinity, maxx = -Infinity, maxy = -Infinity, maxz = -Infinity;
        for (let k = 0; k < 3; k++) {
            const p = P[idx[t * 3 + k]];
            if (p.x < minx) minx = p.x; if (p.x > maxx) maxx = p.x;
            if (p.y < miny) miny = p.y; if (p.y > maxy) maxy = p.y;
            if (p.z < minz) minz = p.z; if (p.z > maxz) maxz = p.z;
        }
        const b = t * 6;
        box[b] = minx; box[b + 1] = miny; box[b + 2] = minz;
        box[b + 3] = maxx; box[b + 4] = maxy; box[b + 5] = maxz;
    }
    const order = new Int32Array(T);
    for (let i = 0; i < T; i++) order[i] = i;
    order.sort((a, b) => box[a * 6] - box[b * 6]);

    const EPS = 1e-9;
    const tri = (t) => [P[idx[t * 3]], P[idx[t * 3 + 1]], P[idx[t * 3 + 2]]];
    const sharesVertex = (a, b) => {
        for (let p = 0; p < 3; p++) {
            const ia = idx[a * 3 + p];
            for (let q = 0; q < 3; q++) if (ia === idx[b * 3 + q]) return true;
        }
        return false;
    };
    const edgeHits = (p0, p1, a, b, c) => {
        const e1x = b.x - a.x, e1y = b.y - a.y, e1z = b.z - a.z;
        const e2x = c.x - a.x, e2y = c.y - a.y, e2z = c.z - a.z;
        const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
        const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x;
        const det = e1x * hx + e1y * hy + e1z * hz;
        if (det > -EPS && det < EPS) return false;
        const inv = 1 / det;
        const sx = p0.x - a.x, sy = p0.y - a.y, sz = p0.z - a.z;
        const u = (sx * hx + sy * hy + sz * hz) * inv;
        if (u < 0 || u > 1) return false;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
        const v = (dx * qx + dy * qy + dz * qz) * inv;
        if (v < 0 || u + v > 1) return false;
        const tt = (e2x * qx + e2y * qy + e2z * qz) * inv;
        return tt > EPS && tt < 1 - EPS;
    };
    const triTri = (t1, t2) => {
        const A = tri(t1), B = tri(t2);
        return edgeHits(A[0], A[1], B[0], B[1], B[2]) || edgeHits(A[1], A[2], B[0], B[1], B[2]) ||
               edgeHits(A[2], A[0], B[0], B[1], B[2]) || edgeHits(B[0], B[1], A[0], A[1], A[2]) ||
               edgeHits(B[1], B[2], A[0], A[1], A[2]) || edgeHits(B[2], B[0], A[0], A[1], A[2]);
    };

    let count = 0;
    const active = [];
    for (let oi = 0; oi < T; oi++) {
        const a = order[oi];
        const aminx = box[a * 6];
        //  x 
        for (let k = active.length - 1; k >= 0; k--) {
            if (box[active[k] * 6 + 3] < aminx) { active[k] = active[active.length - 1]; active.pop(); }
        }
        const amin = [box[a * 6], box[a * 6 + 1], box[a * 6 + 2]];
        const amax = [box[a * 6 + 3], box[a * 6 + 4], box[a * 6 + 5]];
        for (let k = 0; k < active.length; k++) {
            const b = active[k];
            if (box[b * 6] > amax[0] || box[b * 6 + 3] < amin[0] ||
                box[b * 6 + 1] > amax[1] || box[b * 6 + 4] < amin[1] ||
                box[b * 6 + 2] > amax[2] || box[b * 6 + 5] < amin[2]) continue;
            if (sharesVertex(a, b)) continue;
            if (triTri(a, b)) count++;
        }
        active.push(a);
    }
    return count;
}

function runSelfCheck() {
    const n = countClothSelfIntersections();
    if (n < 0) { selfCheckText = "?"; }
    else if (n === 0) { selfCheckText = '<i class="fa-solid fa-circle-check"></i>'; }
    else { selfCheckText = '<i class="fa-solid fa-triangle-exclamation"></i>' + n; }
    selfCheckUntil = performance.now() + 6000;
    updateSolverBadge();
}

//   =  = 
// ""?
function updateSolverBadge() {
    const algorithmEl = document.getElementById("perfAlgorithm");
    if (algorithmEl) algorithmEl.textContent = toggleXPBDEl && toggleXPBDEl.checked ? "XPBD" : "PBD";
    if (!perfSolverEl) return;
    const dict = window.I18N && window.I18N[window.currentLang];
    if (performance.now() < selfCheckUntil) {
        perfSolverEl.innerHTML = selfCheckText;
        perfSolverEl.title = (dict && dict.selfcheck_hint) || "";
        return;
    }
    const st = (cloth && cloth.solverStats) ? cloth.solverStats() : null;
    if (!st) { perfSolverEl.innerHTML = ""; return; }
    if (st.rescueLeft > 0 || st.rescueHot > 0) {
        perfSolverEl.innerHTML = '<i class="fa-solid fa-wrench"></i>';        // /
        if (dict && dict.perf_solver_hint_rescue) perfSolverEl.title = dict.perf_solver_hint_rescue;
        return;
    }
    if (st.asleep) {
        perfSolverEl.innerHTML = '<i class="fa-solid fa-moon"></i>';
    } else {
        perfSolverEl.innerHTML = '<i class="fa-solid fa-arrows-rotate"></i>' + (st.passes | 0);
    }
    if (dict && dict.perf_solver_hint) perfSolverEl.title = dict.perf_solver_hint;
}

// ==============================================================
//   / 
// --------------------------------------------------------------
// statsmaxMove?
// groundHits/groundImpactcollisionHits/collisionEnergy
// "?
//
// steps
// ?
// ==============================================================
// impact strike 0~1 ?
// windMotion /windTension ?
let physAudioFrame = { impact: 0, strike: 0, hits: 0, push: 0, windMove: 0, move: 0, windMotion: 0, windTension: 0 };
// ?
let lastCollisionSoundAt = 0;
const COLLISION_MIN_GAP_MS = 110;
// 
// ""?
const COLLISION_MOVE_FLOOR = 0.006;

function physicsRestLength() {
    return (cloth && cloth.baseRestLength > 0) ? cloth.baseRestLength : 0.039;
}

function collectPhysicsAudio() {
    if (!cloth || !cloth.solverStats) return;
    const st = cloth.solverStats();
    if (!st) return;
    // ?
    if (st.maxMove > physAudioFrame.move) physAudioFrame.move = st.maxMove;
    //  
    // ?
    if (st.windMotion > physAudioFrame.windMotion) physAudioFrame.windMotion = st.windMotion;
    if (st.windTension > physAudioFrame.windTension) physAudioFrame.windTension = st.windTension;
    if (st.groundHits > 0) {
        physAudioFrame.hits += st.groundHits;
        physAudioFrame.impact += st.groundImpact;
    }
    // ?~1 ?
    if (st.impact > 0 && st.impact > physAudioFrame.strike) physAudioFrame.strike = st.impact;
    if (st.collisionEnergy > 0) physAudioFrame.push += st.collisionEnergy;
}

function flushPhysicsAudio() {
    const SFX = window.ClothSFX;
    if (!SFX) { physAudioFrame = { impact: 0, strike: 0, hits: 0, push: 0, windMove: 0, move: 0, windMotion: 0, windTension: 0 }; return; }
    const nowMs = performance.now();

    // ---- ? ? ?~1 ?---
    // ""baseRestLength
    const rest = physicsRestLength();
    // "? ?
    //  ? 20~83
    const impactStrength = Math.min(1, physAudioFrame.impact / 25);
    //  0~1?.93???
    const strikeStrength = physAudioFrame.strike;
    // ?
    //  0.65~0.73?
    // "?
    // 
    //  110ms ?
    const movedEnough = physAudioFrame.move > COLLISION_MOVE_FLOOR;
    const collisionStrength = movedEnough
        ? Math.max(impactStrength, strikeStrength)
        : 0;
    if (collisionStrength > 0.06 && nowMs - lastCollisionSoundAt > COLLISION_MIN_GAP_MS) {
        // ?06 ?0 
        lastCollisionSoundAt = nowMs;
        SFX.collisionBurst(collisionStrength);
    }

    // ---- ****?---
    // ??
    // 
    // ?
    // ?
    // sfx 
    // ?
    if (windEnabled) {
        // ""?
        const rest = physicsRestLength();
        const gust = Math.min(1, physAudioFrame.move / (rest * 0.35));
        SFX.windFlow(physAudioFrame.windMotion, physAudioFrame.windTension, gust);
    } else if (physAudioFrame.windMotion > 0) {
        SFX.windStop();          // ?
    }

    physAudioFrame = { impact: 0, strike: 0, hits: 0, push: 0, windMove: 0, move: 0, windMotion: 0, windTension: 0 };
}

function animate() {
    requestAnimationFrame(animate);
    syncSliderFills();
    const now = performance.now();
    const rawFrameTime = (now - lastTime) / 1000;   // FPS 
    lastTime = now;
    let frameTime = rawFrameTime;
    //  
    const frameCap = lowSpecMode ? 0.05 : 0.1;
    if (frameTime > frameCap) frameTime = frameCap;
    accumulator += frameTime;

    let physicsHz = parseInt(physicsHzEl ? physicsHzEl.value : "100") || 100;
    //  ?0Hz
    if (lowSpecMode && physicsHz > LOW_SPEC.MAX_HZ) physicsHz = LOW_SPEC.MAX_HZ;
    const FIXED_DT = 1.0 / physicsHz;
    //   3  60fps 
    //    ?
    const maxSteps = lowSpecMode ? 3 : MAX_STEPS;

    let steps = 0;
    //  /?
    physAudioFrame = { impact: 0, strike: 0, hits: 0, push: 0, windMove: 0, move: 0, windMotion: 0, windTension: 0 };
    while (accumulator >= FIXED_DT && steps < maxSteps) {
        if (isSimulating) {
            if (shakeFramesLeft > 0) applyShakeImpulse();
            if (cloth) cloth.simulate(FIXED_DT);
            if (clothWetness > 0) updateWetness(FIXED_DT);
            updateDebris(FIXED_DT);
            updateDecorations();
            collectPhysicsAudio();
        }
        accumulator -= FIXED_DT;
        steps++;
    }
    if (steps > 0 && isSimulating) {
        flushPhysicsAudio();
    } else if (!isSimulating) {
        //  / ??
        // ?
        const SFX = window.ClothSFX;
        if (SFX && SFX.windStop) SFX.windStop();
    }
    // 
    // 
    if (steps >= maxSteps && accumulator > FIXED_DT * 0.5) accumulator = FIXED_DT * 0.5;

    //  FPS ?
    if (lowSpecFpsEl) {
        lowSpecFpsCount++;
        lowSpecFpsTime += rawFrameTime;
        if (lowSpecFpsTime >= 0.5) {
            lowSpecFpsEl.textContent = Math.round(lowSpecFpsCount / lowSpecFpsTime) + " FPS";
            lowSpecFpsCount = 0;
            lowSpecFpsTime = 0;
            updateSolverBadge();
        }
    }

    updatePinDots();

    if (renderer && !rendererSwitching) {
        //   prevPosition "?
        //  
        const cameraJustMoved = performance.now() < cameraMovedUntil;
        if (blurEnabled && !lowSpecMode && rtScene && postMat) {
            if (cameraJustMoved) {
                resetVelocityBuffer();
                renderBlurFrame(true);       // true =  0velocity pass?
            } else {
                renderBlurFrame();
            }
        }
        else { renderer.setRenderTarget(null); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, camera); }
    }
}

function initTearCanvas() {
    tearCanvas = document.createElement('canvas');
    tearCanvas.width = 2048;
    tearCanvas.height = 2048;
    tearCtx = tearCanvas.getContext('2d');

    tearCtx.fillStyle = '#ffffff';
    tearCtx.fillRect(0, 0, tearCanvas.width, tearCanvas.height);

    tearTexture = new THREE.CanvasTexture(tearCanvas);
    tearTexture.wrapS = THREE.ClampToEdgeWrapping;
    tearTexture.wrapT = THREE.ClampToEdgeWrapping;
    if ('colorSpace' in tearTexture) tearTexture.colorSpace = THREE.LinearSRGBColorSpace;
}

// ============================================================
// WebGPU ?
// WebGPURenderer WebGPUWebGL2?
// `await renderer.init()`  render()/clear()/getMaxAnisotropy() ?
// ? init ?
// ============================================================
let rendererBackendName = "unknown";
let bootStarted = false;
//  auto" WebGPU ?webgl"WebGL2
const RENDERER_PREF_KEY = "cloth_renderer_pref";
function loadRendererPref() {
    try {
        const v = localStorage.getItem(RENDERER_PREF_KEY);
        return (v === "webgl") ? "webgl" : "auto";
    } catch (e) { return "auto"; }
}
let rendererPref = loadRendererPref();
let rendererSwitching = false;

initTearCanvas();
initThree();
initBlur();

async function bootRenderer() {
    if (bootStarted) return;
    bootStarted = true;
    if (renderer && typeof renderer.init === 'function' && !renderer._initialized) {
        await renderer.init();
        rendererBackendName = (renderer.backend && renderer.backend.isWebGPUBackend) ? "WebGPU" : "WebGL2";
        window.rendererBackendName = rendererBackendName;
        window.__rendererInited = true;
        console.log("[render] backend =", rendererBackendName);
        // ?
        if (imageTexture) { imageTexture.anisotropy = maxAniso(); imageTexture.needsUpdate = true; }
        if (pbrBaseNormalTexture) pbrBaseNormalTexture.anisotropy = maxAniso();
        if (pbrNoiseNormalTexture) pbrNoiseNormalTexture.anisotropy = maxAniso();
        if (waterDropNormalTexture) waterDropNormalTexture.anisotropy = maxAniso();
        if (tearTexture) tearTexture.anisotropy = maxAniso();
    }
    updatePerfBadge();
    resizeCanvas();
    animate();
}

/**
 *  auto" / "webgl"?*  nodeBuilder  renderer  bindGroup?*  renderer  renderer RT ?*/
async function switchRenderer(pref) {
    pref = (pref === "webgl") ? "webgl" : "auto";
    if (rendererSwitching) return;
    if (pref === rendererPref && rendererBackendName !== "unknown") return;
    rendererSwitching = true;
    rendererPref = pref;
    try { localStorage.setItem(RENDERER_PREF_KEY, pref); } catch (e) { }

    const old = renderer;
    renderer = null;                      // animate() 
    if (lowSpecFpsEl) lowSpecFpsEl.textContent = "-- FPS";

    try {
        if (old) {
            const oldEl = old.domElement;
            try { await old.dispose(); } catch (e) { console.warn("[render] ", e); }
            if (oldEl && oldEl.parentNode) oldEl.parentNode.removeChild(oldEl);
        }

        //  RT 
        if (rtScene) { rtScene = null; }
        if (rtVelocity) { rtVelocity = null; }
        blurNeedsReset = true;

        renderer = createRenderer(rendererPref === "webgl");
        document.getElementById("threeContainer").appendChild(renderer.domElement);
        await renderer.init();

        rendererBackendName = (renderer.backend && renderer.backend.isWebGPUBackend) ? "WebGPU" : "WebGL2";
        window.rendererBackendName = rendererBackendName;
        console.log("[render] switched to", rendererBackendName);

        // 
        if (imageTexture) { imageTexture.anisotropy = maxAniso(); imageTexture.needsUpdate = true; }
        if (pbrBaseNormalTexture) pbrBaseNormalTexture.anisotropy = maxAniso();
        if (pbrNoiseNormalTexture) pbrNoiseNormalTexture.anisotropy = maxAniso();
        if (waterDropNormalTexture) waterDropNormalTexture.anisotropy = maxAniso();
        if (tearTexture) tearTexture.anisotropy = maxAniso();

        // 
        if (clothMesh) switchClothMaterial();
    } catch (err) {
        console.error("[render] ", err);
        if (lowSpecFpsEl) lowSpecFpsEl.textContent = "";
        rendererSwitching = false;
        return;
    }

    rendererSwitching = false;
    lowSpecFpsCount = 0;
    lowSpecFpsTime = 0;
    if (lowSpecFpsEl) lowSpecFpsEl.textContent = "-- FPS";
    updatePerfBadge();
    resizeCanvas();
}

//  
window.__clothRef = () => cloth;
//  ??
window.__cameraRef = () => camera;
window.__sceneHolderRef = () => sceneHolder;
window.__tearCanvasRef = () => tearCanvas;
window.__dbg = () => ({
    backend: rendererBackendName,
    cloth: !!clothMesh,
    clothMat: clothMesh ? clothMesh.material.type : null,
    verts: cloth ? cloth.particles.length : 0,
    hasNormalNode: !!(clothMesh && clothMesh.material.normalNode),
    hasOutputNode: !!(clothMesh && clothMesh.material.outputNode),
    tslKeys: clothMesh && clothMesh.material.userData.tsl ? Object.keys(clothMesh.material.userData.tsl) : [],
    // 
    mat: clothMesh ? (() => {
        const m = clothMesh.material;
        return {
            aniso: m.anisotropy,
            anisoRot: m.anisotropyRotation,
            disp: m.dispersion,
            specInt: m.specularIntensity,
            specColor: m.specularColor ? m.specularColor.getHexString() : null,
            iridMin: m.iridescenceThicknessMinimum,
            iridMax: m.iridescenceThicknessMaximum,
            retro: m.retroreflectivity,
            irid: m.iridescence
        };
    })() : null,
    light: lightEnabled,
    holo: holoEnabled,
    water: waterEnabled,
    // ?
    solver: (cloth && cloth.solverStats) ? (() => {
        const s = cloth.solverStats();
        return s ? {
            maxMove: s.maxMove, groundHits: s.groundHits, groundImpact: s.groundImpact,
            collisionHits: s.collisionHits, collisionEnergy: s.collisionEnergy, impact: s.impact,
            impactVel: s.impactVel, asleep: s.asleep,
            windMotion: s.windMotion, windTension: s.windTension
        } : null;
    })() : null,
    // ""
    bounds: (cloth && cloth.particles && cloth.particles.length) ? (() => {
        let minY = Infinity, maxY = -Infinity;
        const P = cloth.particles;
        for (let i = 0; i < P.length; i++) {
            const y = P[i].y;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
        }
        return { minY: +minY.toFixed(3), maxY: +maxY.toFixed(3), ground: groundCollisionEnabled ? groundY : null };
    })() : null,
    wind: windEnabled ? (parseFloat(windSlider.value) || 0) : 0,
    rest: cloth && cloth.baseRestLength ? cloth.baseRestLength : 0,
    //  broken = faces = ?
    // ??
    cut: (() => {
        if (!cloth || !cloth.cutFaces) return null;
        let total = 0;
        for (let i = 0; i < cloth.cutFaces.length; i++) if (cloth.cutFaces[i]) total++;
        let brokenSprings = 0;
        for (let i = 0; i < cloth.springs.length; i++) if (cloth.springs[i].broken) brokenSprings++;
        // ?
        let maskBlack = 0, maskWidth = 0, maskHeight = 0;
        if (tearCanvas && tearCtx) {
            const w = tearCanvas.width, h = tearCanvas.height;
            try {
                const px = tearCtx.getImageData(0, 0, w, h).data;
                for (let k = 0; k < px.length; k += 4) {
                    if (px[k] < 40 && px[k + 3] > 200) maskBlack++;
                }
                maskWidth = w; maskHeight = h;
            } catch (e) { /*  */ }
        }
        return { lastBroken: lastCutStats.broken, lastFaces: lastCutStats.faces, lastBend: lastCutStats.bend,
                 totalFaces: total, totalBroken: brokenSprings,
                 maskBlack, maskWidth, maskHeight, gridRes: cloth.resX ? [cloth.resX, cloth.resY] : null,
                 faceCount: cloth.cutFaces.length, debrisCount: debrisList.length,
                 thicknessOn: thicknessEnabled, decorationCount: decorations.length };
    })(),
    fps: (() => { const el = document.getElementById('fpsValue'); return el ? el.textContent : null; })()
});

//  ?  /  /  / ?
fillPhysicsPresetOptions();
fillMaterialPresetOptions();
fillWindPresetOptions();
fillCollisionPresetOptions();
fillTearPresetOptions();
fillTextureFilterOptions();
fillPbrTextureOptions();
// ?
applyPresetToSliders(physicsPresets.cotton);
physicsPresetSelect.value = "cotton";

//  
setLowSpecMode(loadLowSpecSetting(), { silent: true });
redrawPreview();
//   ?
updateEmptyGuide();

updateBgTransform();
window.addEventListener("resize", () => { resizeCanvas(); });
if (window.visualViewport) window.visualViewport.addEventListener("resize", resizeCanvas);

// GPU 
bootRenderer().catch((err) => {
    console.error("[render] WebGPU ", err);
    if (lowSpecFpsEl) lowSpecFpsEl.textContent = "GPU 初始化失败";
});

//  DOM 
try { initSfxControls(); } catch (err) { console.warn("[sfx] ", err); }

//  WebGPU WebGL2?
if (renderEngineSelectEl) {
    renderEngineSelectEl.value = rendererPref;
    renderEngineSelectEl.onchange = () => {
        const v = renderEngineSelectEl.value === "webgl" ? "webgl" : "auto";
        if (v === rendererPref) return;
        switchRenderer(v);
    };
}

setDrawMode("pinstroke");
toggleTex.checked = textureEnabled;
toggleLight.checked = lightEnabled;
toggleShadow.checked = shadowEnabled;
toggleCollision.checked = collisionEnabled;
toggleOutline.checked = outlineEnabled;
toggleGrid.checked = showGrid;
toggleBlur.checked = blurEnabled;

document.getElementById("windDirValue").textContent = "0°";
document.getElementById("knifeRadiusValue").textContent = parseFloat(knifeRadiusSlider.value).toFixed(3);
document.getElementById("outlineThickValue").textContent = parseFloat(outlineThickSlider.value).toFixed(3);
document.getElementById("thicknessSizeValue").textContent = parseFloat(thicknessSizeSlider.value).toFixed(3);
document.getElementById("massValue").textContent = parseFloat(massSlider.value).toFixed(1);
document.getElementById("dragRadiusValue").textContent = parseFloat(dragRadiusSlider.value).toFixed(2);
document.getElementById("blurStrengthValue").textContent = blurStrength.toFixed(2);
document.getElementById("roughnessValue").textContent = parseFloat(roughnessSlider.value).toFixed(2);
document.getElementById("metalnessValue").textContent = parseFloat(metalnessSlider.value).toFixed(2);
document.getElementById("opacityValue").textContent = parseFloat(opacitySlider.value).toFixed(2);
document.getElementById("maxStretchValue").textContent = parseFloat(maxStretchSlider.value).toFixed(1);
document.getElementById("dampingValue").textContent = parseFloat(dampingSlider.value).toFixed(2);
document.getElementById("constraintIterationsValue").textContent = document.getElementById("constraintIterations").value;
document.getElementById("physicsHzValue").textContent = document.getElementById("physicsHz").value;
document.getElementById("maxDragDistanceValue").textContent = parseFloat(maxDragDistanceSlider.value).toFixed(2);
document.getElementById("meshResValue").textContent = parseInt(meshResSlider.value);
document.getElementById("collisionRadiusValue").textContent = parseFloat(collisionRadiusSlider.value).toFixed(2);
document.getElementById("collisionForceValue").textContent = parseFloat(collisionForceSlider.value).toFixed(1);
document.getElementById("collisionItersValue").textContent = parseInt(collisionItersSlider.value);
document.getElementById("windNoiseAmpValue").textContent = parseFloat(windNoiseAmpSlider.value).toFixed(2);
document.getElementById("windRandomValue").textContent = parseFloat(windRandomSlider.value).toFixed(2);
document.getElementById("windSpeedValue").textContent = parseFloat(windSpeedSlider.value).toFixed(2);
// 
document.getElementById("plasticityRateValue").textContent = "0.05";
document.getElementById("plasticityThresholdValue").textContent = "1.05";
document.getElementById("plasticityRecoveryValue").textContent = "0.000";
document.getElementById("plasticityMaxValue").textContent = "3.0";
document.getElementById("bendStiffnessValue").textContent = "0.10";
document.getElementById("shearStiffnessValue").textContent = "1.00";
document.getElementById("stiffXValue").textContent = "1.00";
document.getElementById("stiffYValue").textContent = "1.00";
document.getElementById("springDampingValue").textContent = "0.00";
document.getElementById("windSpatialFreqValue").textContent = "4.0";
document.getElementById("windZValue").textContent = "0.00";
document.getElementById("gravityAngleValue").textContent = "0°";
document.getElementById("groundYValue").textContent = "-1.50";
document.getElementById("groundFrictionValue").textContent = "0.80";
document.getElementById("collisionFrictionValue").textContent = "0.60";
document.getElementById("dragStrengthValue").textContent = "0.40";
document.getElementById("dragResistanceValue").textContent = dragResistance.toFixed(2);
document.getElementById("airDampingExpValue").textContent = "0.20";
document.getElementById("maxVelocityValue").textContent = "0.20";
document.getElementById("velocityRetentionValue").textContent = "1.000";

windPresetSelect.value = "breeze";
toggleWind.checked = windEnabled;
if (dragDepthSelect) dragDepthMode = dragDepthSelect.value;
if (tearThresholdSlider) document.getElementById("tearThresholdValue").textContent = parseFloat(tearThresholdSlider.value).toFixed(2);

updateLightPosition();

document.getElementById("evapSpeedValue").textContent = parseFloat(evapSpeedSlider.value).toFixed(4);
document.getElementById("wetnessValue").textContent = "0.0%";
if (waterDropSizeValueEl) waterDropSizeValueEl.textContent = parseFloat(waterDropSizeSlider.value).toFixed(1);
if (waterDropDensityValueEl) waterDropDensityValueEl.textContent = parseFloat(waterDropDensitySlider.value).toFixed(1);
if (waterNormalIntensityValueEl) waterNormalIntensityValueEl.textContent = parseFloat(waterNormalIntensitySlider.value).toFixed(1);

(function initGlobalTooltip() {
    const globalTip = document.createElement('div');
    globalTip.id = 'global-tooltip';
    document.body.appendChild(globalTip);

    let _currentWrap = null;

    // translations  zh fallback
    function getTooltipText(wrap) {
        const textEl = wrap.querySelector('.tooltip-text');
        if (!textEl) return null;

        const key = textEl.getAttribute('data-i18n');
        if (key && window.I18N) {
            const lang = window.currentLang || 'zh';
            // ?
            const chain = lang === 'zh-TW' ? ['zh-TW', 'zh']
                        : lang === 'zh' ? ['zh']
                        : [lang, 'en', 'zh'];
            for (const lc of chain) {
                if (window.I18N[lc] && window.I18N[lc][key]) {
                    return window.I18N[lc][key];
                }
            }
        }
        // key innerHTML
        return textEl.innerHTML;
    }

    function positionTooltip(target) {
        const rect = target.getBoundingClientRect();
        globalTip.style.left = rect.left + rect.width / 2 + 'px';
        globalTip.style.top = rect.top - 10 + 'px';
    }

    function showTooltip(target) {
        const wrap = target.closest('.tooltip-wrap');
        if (!wrap) return;
        const text = getTooltipText(wrap);
        if (text == null) return;
        globalTip.innerHTML = text;
        positionTooltip(target);
        globalTip.classList.add('show');
        _currentWrap = wrap;
    }

    function hideTooltip() {
        globalTip.classList.remove('show');
        _currentWrap = null;
    }

    //  tooltip ?
    window.addEventListener('languageChanged', () => {
        if (!_currentWrap) return;
        const text = getTooltipText(_currentWrap);
        if (text != null) globalTip.innerHTML = text;
    });

    document.body.addEventListener('mouseover', e => {
        if (e.target.closest('.tooltip-wrap')) showTooltip(e.target);
    });
    document.body.addEventListener('mouseout', e => {
        if (e.target.closest('.tooltip-wrap')) hideTooltip();
    });
    document.body.addEventListener('touchstart', e => {
        if (e.target.closest('.tooltip-wrap')) {
            e.preventDefault();
            showTooltip(e.target);
            clearTimeout(window._tooltipTimer);
            window._tooltipTimer = setTimeout(hideTooltip, 2000);
        } else {
            hideTooltip();
        }
    }, { passive: false });

    const uiEl = document.getElementById('ui');
    if (uiEl) uiEl.addEventListener('scroll', hideTooltip);
    window.addEventListener('resize', hideTooltip);
})();

const mobileUiToggle = document.getElementById("mobileUiToggle");
const mobileUiClose = document.getElementById("mobileUiClose");
const mobileBackdrop = document.getElementById("mobileBackdrop");
const uiPanel = document.getElementById("ui");
const uiGroups = document.querySelectorAll(".ui-group");

function openMobileMenu() {
    if (uiPanel) uiPanel.classList.add("mobile-open");
    if (mobileBackdrop) mobileBackdrop.classList.add("mobile-open");
    if (window.innerWidth <= 1024) {
        uiGroups.forEach((group, index) => {
            if (index === 0) group.setAttribute("open", "");
            else group.removeAttribute("open");
        });
    }
}
function closeMobileMenu() {
    if (uiPanel) uiPanel.classList.remove("mobile-open");
    if (mobileBackdrop) mobileBackdrop.classList.remove("mobile-open");
}

if (mobileUiToggle) mobileUiToggle.addEventListener("click", openMobileMenu);
if (mobileUiClose) mobileUiClose.addEventListener("click", closeMobileMenu);
if (mobileBackdrop) mobileBackdrop.addEventListener("click", closeMobileMenu);

document.getElementById("genBtn")?.addEventListener("click", () => {
    if (window.innerWidth <= 1024) closeMobileMenu();
});
document.getElementById("backToEditBtn")?.addEventListener("click", () => {
    if (window.innerWidth <= 1024) closeMobileMenu();
});

if (uiPanel) {
    uiPanel.addEventListener('touchstart', e => e.stopPropagation(), { passive: false });
    uiPanel.addEventListener('touchmove', e => e.stopPropagation(), { passive: false });
    uiPanel.addEventListener('touchend', e => e.stopPropagation(), { passive: false });
}

(function initAccordionAnimation() {
    const DUR = 320;
    const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
    document.querySelectorAll('details.ui-group').forEach(details => {
        const content = details.querySelector('.ui-group-content');
        const summary = details.querySelector('summary');
        if (!content || !summary) return;
        const cs = getComputedStyle(content);
        const padT = parseFloat(cs.paddingTop) || 0;
        const padB = parseFloat(cs.paddingBottom) || 0;
        content.style.transition = `height ${DUR}ms ${EASE}, padding-top ${DUR}ms ${EASE}, padding-bottom ${DUR}ms ${EASE}, opacity ${Math.round(DUR * 0.8)}ms ease`;
        const setClosed = () => {
            content.style.height = '0px'; content.style.paddingTop = '0px'; content.style.paddingBottom = '0px'; content.style.opacity = '0';
        };
        const setOpen = () => {
            content.style.height = 'auto'; content.style.paddingTop = ''; content.style.paddingBottom = ''; content.style.opacity = '1';
        };
        if (details.open) setOpen(); else setClosed();
        let animating = false;
        summary.addEventListener('click', (e) => {
            e.preventDefault();
            if (animating) return;
            animating = true;
            if (details.hasAttribute('open')) {
                content.style.height = content.scrollHeight + 'px';
                content.style.paddingTop = padT + 'px'; content.style.paddingBottom = padB + 'px'; content.style.opacity = '1';
                void content.offsetHeight;
                requestAnimationFrame(() => {
                    content.style.height = '0px'; content.style.paddingTop = '0px'; content.style.paddingBottom = '0px'; content.style.opacity = '0';
                });
                let done = false;
                const finish = () => {
                    if (done) return; done = true; animating = false;
                    details.removeAttribute('open');
                    content.style.height = ''; content.style.paddingTop = ''; content.style.paddingBottom = '';
                };
                const onEnd = (ev) => { if (ev.target !== content || ev.propertyName !== 'height') return; content.removeEventListener('transitionend', onEnd); finish(); };
                content.addEventListener('transitionend', onEnd); setTimeout(finish, DUR + 120);
            } else {
                details.setAttribute('open', '');
                content.style.height = '0px'; content.style.paddingTop = '0px'; content.style.paddingBottom = '0px'; content.style.opacity = '0';
                void content.offsetHeight;
                const targetH = content.scrollHeight + padT + padB;
                requestAnimationFrame(() => {
                    content.style.height = targetH + 'px'; content.style.paddingTop = padT + 'px'; content.style.paddingBottom = padB + 'px'; content.style.opacity = '1';
                });
                let done = false;
                const finish = () => {
                    if (done) return; done = true; animating = false; content.style.height = 'auto';
                };
                const onEnd = (ev) => { if (ev.target !== content || ev.propertyName !== 'height') return; content.removeEventListener('transitionend', onEnd); finish(); };
                content.addEventListener('transitionend', onEnd); setTimeout(finish, DUR + 120);
            }
        });
        details.addEventListener('toggle', () => {
            if (animating) return;
            if (details.open) setOpen(); else setClosed();
        });
    });
})();
// ===== ?====
let userCustomModels = []; //  { id, name }

const customDecorSelect = document.getElementById("customDecorSelect");
const btnDeleteCustomDecor = document.getElementById("btnDeleteCustomDecor");
const decorModelInput = document.getElementById("decorModelInput");

if (decorModelInput) {
    decorModelInput.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (!file) return;
        
        const url = URL.createObjectURL(file);
        gltfLoader.load(url, (gltf) => {
            const model = gltf.scene;
            const box = new THREE.Box3().setFromObject(model);
            const size = box.getSize(new THREE.Vector3());
            const center = box.getCenter(new THREE.Vector3());
            const targetSize = 0.06 * 2.2; 
            const maxDim = Math.max(size.x, size.y, size.z);
            const autoScale = targetSize / maxDim;
            model.scale.setScalar(autoScale);
            model.position.sub(center.multiplyScalar(autoScale));
            model.userData.baseRadius = targetSize * 0.5;
            
            model.traverse((child) => {
                if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; }
            });
            
            const modelId = 'custom_' + Date.now();
            loadedModels[modelId] = model;
            
            // UI
            userCustomModels.push({ id: modelId, name: file.name.replace('.glb','') });
            updateCustomDecorUI();
            
            // 
            if (customDecorSelect) customDecorSelect.value = modelId;
            if (decorTypeSelect) decorTypeSelect.value = 'custom_upload';
            if (selDecorType) selDecorType.value = 'custom_upload';
            
            URL.revokeObjectURL(url);
        }, undefined, (err) => {
            alert(" .glb ");
            URL.revokeObjectURL(url);
        });
    });
}

function updateCustomDecorUI() {
    if (!customDecorSelect) return;
    if (userCustomModels.length === 0) {
        customDecorSelect.innerHTML = `<option value="" disabled selected>?/option>`;
        return;
    }
    customDecorSelect.innerHTML = userCustomModels.map(m => 
        `<option value="${m.id}"> ${m.name}</option>`
    ).join('');
}

if (btnDeleteCustomDecor) {
    btnDeleteCustomDecor.onclick = () => {
        const targetId = customDecorSelect.value;
        if (!targetId) return;
        if (!confirm("")) return;
        
        // 
        userCustomModels = userCustomModels.filter(m => m.id !== targetId);
        delete loadedModels[targetId];
        updateCustomDecorUI();
        
        // 
        if (decorTypeSelect && decorTypeSelect.value === 'custom_upload') {
            decorTypeSelect.value = 'star';
        }
    };
}

//  create3DDecorMesh 
//  if (loadedModels[type]) ?
//  type ?custom_upload'customDecorSelect ID
// loadedModels[type]
if (btnPourWater) btnPourWater.onclick = pourWater;
// 
if (btnPourWater) {
    btnPourWater.onclick = () => {
        console.log("");
        pourWater();
    };
}
const rotXSlider = document.getElementById("rotXSlider");
const rotYSlider = document.getElementById("rotYSlider");
const rotZSlider = document.getElementById("rotZSlider");
const rotXValue = document.getElementById("rotXValue");
const rotYValue = document.getElementById("rotYValue");
const rotZValue = document.getElementById("rotZValue");
const resetRotBtn = document.getElementById("resetRotBtn");

function handleRotationChange() {
    if (rotXSlider) rotXValue.textContent = rotXSlider.value + "°";
    if (rotYSlider) rotYValue.textContent = rotYSlider.value + "°";
    if (rotZSlider) rotZValue.textContent = rotZSlider.value + "°";
    
    applyClothRotation(
        parseFloat(rotXSlider ? rotXSlider.value : 0), 
        parseFloat(rotYSlider ? rotYSlider.value : 0), 
        parseFloat(rotZSlider ? rotZSlider.value : 0)
    );
}
if (rotXSlider) rotXSlider.addEventListener("input", handleRotationChange);
if (rotYSlider) rotYSlider.addEventListener("input", handleRotationChange);
if (rotZSlider) rotZSlider.addEventListener("input", handleRotationChange);

if (resetRotBtn) {
    resetRotBtn.addEventListener("click", () => {
        if (rotXSlider) rotXSlider.value = 0;
        if (rotYSlider) rotYSlider.value = 0;
        if (rotZSlider) rotZSlider.value = 0;
        handleRotationChange();
    });
}
injectTooltips();
if (window.bindLangSelect) window.bindLangSelect();

// ==============================================================
// stageBar?
// --------------------------------------------------------------
// ?
// ""?  + 
// ?
// ==============================================================
let stageBarShy = false;

const stageBar        = document.getElementById("stageBar");
const stageBarRowEdit = document.getElementById("stageBarEdit");
const stageBarRowPlay = document.getElementById("stageBarPlay");
const stageBarHintEl  = document.getElementById("stageBarHint");

/** 浮条是否可见：编辑/玩耍阶段、且用户没在绘制 */
function stageBarAllowed() {
    if (!loadedImage) return false;
    return editMode || !!cloth;
}

/**  /  */
function setStageBarCollapsed(on) {
    if (!stageBar) return;
    stageBar.classList.toggle("collapsed", !!on);
    const icon = stageBar.querySelector("#stageBarToggle i");
    if (icon) icon.className = on ? "fa-solid fa-chevron-up" : "fa-solid fa-chevron-down";
}

/**  /  */
function setStageBarShy(on) {
    if (!stageBar) return;
    if (on === stageBarShy) return;
    stageBarShy = on;
    stageBar.classList.toggle("shy", !!on);
}

/** 刷新浮动工具条的显示状态 */
function refreshStageBar() {
    if (!stageBar) return;
    const show = stageBarAllowed();
    stageBar.style.display = show ? "flex" : "none";
    // ""?
    // ?00 ?4px?
    document.body.classList.toggle("stage-bar-on", show);
    if (!show) return;

    // ?  /  /  /  /  / ?
    // ? ?  / 
    const editing = editMode;
    if (stageBarRowEdit) stageBarRowEdit.style.display = editing ? "flex" : "none";
    if (stageBarRowPlay) stageBarRowPlay.style.display = editing ? "none" : "flex";
    if (stageBarHintEl) stageBarHintEl.style.display = editing ? "block" : "none";

    //  /  drawMode
    const sbBrush = document.getElementById("sbBrush");
    const sbEraser = document.getElementById("sbEraser");
    if (sbBrush) sbBrush.classList.toggle("stage-btn-on", drawMode === "pinstroke");
    if (sbEraser) sbEraser.classList.toggle("stage-btn-on", drawMode === "eraser");

    // ?
    const sbSize = document.getElementById("sbSize");
    if (sbSize && pinRadiusSlider) sbSize.value = pinRadiusSlider.value;

    // ?
    const sbPause = document.getElementById("sbPause");
    if (sbPause) {
        const L = window.I18N[window.currentLang] || {};
        sbPause.innerHTML = isSimulating
            ? '<i class="fa-solid fa-pause"></i><span>' + (L.sb_pause || "") + "</span>"
            : '<i class="fa-solid fa-play"></i><span>' + (L.sb_play || "") + "</span>";
    }
}

/** 阶段切换时清掉 shy 状态 */
function resetStageBarShy() {
    stageBarShy = false;
    if (stageBar) stageBar.classList.remove("shy");
}

(function bindStageBar() {
    if (!stageBar) return;

    const sbBrush = document.getElementById("sbBrush");
    const sbEraser = document.getElementById("sbEraser");
    const sbUndo = document.getElementById("sbUndo");
    const sbClear = document.getElementById("sbClear");
    const sbFrame = document.getElementById("sbFrame");
    const sbGen = document.getElementById("sbGen");
    const sbPause = document.getElementById("sbPause");
    const sbShake = document.getElementById("sbShake");
    const sbRestore = document.getElementById("sbRestore");
    const sbBack = document.getElementById("sbBack");
    const sbSize = document.getElementById("sbSize");
    const toggle = document.getElementById("stageBarToggle");

    if (sbBrush) sbBrush.onclick = () => { setDrawMode("pinstroke"); refreshStageBar(); };
    if (sbEraser) sbEraser.onclick = () => { setDrawMode("eraser"); refreshStageBar(); };

    //  /  
    if (sbUndo) sbUndo.onclick = () => { if (undoBtn) undoBtn.click(); };
    if (sbClear) sbClear.onclick = () => {
        const el = document.getElementById("clearStrokeBtn");
        if (el) el.click();
    };

    // ??
    if (sbFrame) sbFrame.onclick = () => {
        saveHistory();
        const w = Math.max(0.02, parseFloat(pinRadiusSlider.value) || 0.04);
        pinStrokeList = QUICK_PIN_PATTERNS.frame(w);
        currentPinStroke = [];
        redrawPreview();
        updateEmptyGuide();
    };

    // ? ""
    if (sbGen) sbGen.onclick = () => {
        const el = document.getElementById("genBtn");
        if (el) el.click();
    };

    if (sbPause) sbPause.onclick = () => { if (pauseBtn) pauseBtn.click(); refreshStageBar(); };
    if (sbShake) sbShake.onclick = () => { if (typeof shakeCloth === "function") shakeCloth(); };
    if (sbRestore) sbRestore.onclick = () => { if (restoreBtn) restoreBtn.click(); };
    if (sbBack) sbBack.onclick = () => {
        const el = document.getElementById("backToEditBtn");
        if (el) el.click();
    };

    // ?
    if (sbSize && pinRadiusSlider) {
        const sbSizeVal = document.getElementById("sbSizeValue");
        const syncSizeLabel = () => {
            if (sbSizeVal) sbSizeVal.textContent = parseFloat(sbSize.value).toFixed(3);
        };
        sbSize.oninput = () => {
            pinRadiusSlider.value = sbSize.value;
            paintSliderFill(pinRadiusSlider);
            const disp = document.getElementById("pinRadiusValue");
            if (disp) disp.textContent = parseFloat(sbSize.value).toFixed(3);
            syncSizeLabel();
        };
        // ?
        pinRadiusSlider.addEventListener("input", () => {
            sbSize.value = pinRadiusSlider.value;
            paintSliderFill(sbSize);
            syncSizeLabel();
        });
        // ?
        paintSliderFill(sbSize);
        paintSliderFill(pinRadiusSlider);
        syncSizeLabel();
    }

    if (toggle) toggle.onclick = () => {
        setStageBarCollapsed(!stageBar.classList.contains("collapsed"));
    };

    //   / ?
    // pointerdown  previewCanvas 
    // ?
    if (canvasHost) {
        canvasHost.addEventListener("pointerdown", (e) => {
            if (stageBar.contains(e.target)) return;
            if (stageBarAllowed()) setStageBarShy(true);
        }, true);
    }
    window.addEventListener("pointerup", () => setStageBarShy(false), true);
    window.addEventListener("pointercancel", () => setStageBarShy(false), true);
    //  buttons ?
    window.addEventListener("pointermove", (e) => {
        if (stageBarShy && e.buttons === 0) setStageBarShy(false);
    }, true);

    resetStageBarShy();
    refreshStageBar();

    // innerHTML ?
    window.addEventListener("languageChanged", () => { if (typeof refreshStageBar === "function") refreshStageBar(); });
})();

