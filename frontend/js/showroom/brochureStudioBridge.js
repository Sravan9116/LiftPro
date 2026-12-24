/**
 * LAVISH — 3-Panel Studio Three.js Bridge (Blender GLB + KTX2 + HDRI + Demand Render Loop)
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { PBRLibrary } from "./pbrLibrary.js";
import { LavishGLBLoader } from "./glbLoader.js";
import { Elevator3DInstance, DEFAULT_CONFIG } from "./elevatorBuilder.js";

const WALL_ALIAS = {
    "Wood Finish": "Natural walnut",
    "Stainless Steel": "Stainless steel",
    "Brushed Stainless Steel": "Brushed stainless steel",
    "Mirror Finish": "Mirror stainless steel",
    "Gold Finish": "Champagne gold",
    "Rose-Gold Finish": "Rose gold",
    "Hairline Finish": "Hairline stainless steel",
    "Decorative Laminate": "Oak wood",
    "Glass Panels": "Clear glass",
    "Custom Decorative Patterns": "Laminated decorative glass",
};

const FLOOR_ALIAS = {
    "Marble": "Italian marble",
    "Granite": "Black granite",
    "Vinyl": "Vinyl flooring",
    "Wooden Finish": "Wooden flooring",
    "Anti-Slip Flooring": "Anti-skid flooring",
    "Custom Flooring": "Custom decorative patterns",
};

const CEIL_ALIAS = {
    "Modern LED Ceiling": "Minimal flat LED ceiling",
    "Premium Geometric Ceiling": "Geometric LED panels",
    "Circular Lighting": "Circular halo lighting",
    "Square Lighting": "Square recessed LED",
    "Indirect Lighting": "Perimeter ambient lighting",
};

function createStudioViewer(canvasId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;

    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance", preserveDrawingBuffer: true });
    } catch {
        return null;
    }

    const box = canvas.parentElement;
    const width = box ? (box.clientWidth || 720) : 720;
    const height = box ? (box.clientHeight || 560) : 560;
    const isMobile = window.innerWidth < 860;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.35 : 1.75));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    renderer.shadowMap.enabled = !isMobile;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    camera.position.set(2.9, 1.85, 4.1);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.target.set(0, 1.25, 0);
    controls.minDistance = 0.9;
    controls.maxDistance = 8.5;
    controls.maxPolarAngle = Math.PI * 0.56;

    scene.background = new THREE.Color("#C8D4DF");
    scene.environmentIntensity = 0.85;
    scene.add(new THREE.HemisphereLight("#E8F1FA", "#242D36", 0.56));
    const key = new THREE.DirectionalLight("#FFFDF9", 2.2);
    key.position.set(-4.5, 9, 6);
    key.castShadow = !isMobile;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);

    const rimFill = new THREE.DirectionalLight("#CBE3F5", 0.72);
    rimFill.position.set(5.0, 4.0, -4.0);
    scene.add(rimFill);

    const pmrem = new THREE.PMREMGenerator(renderer);
    new RGBELoader().load("/frontend/textures/hdri/daylight_arch.hdr", (hdr) => {
        scene.environment = pmrem.fromEquirectangular(hdr).texture;
        hdr.dispose();
        pmrem.dispose();
        wake(45);
    }, undefined, () => pmrem.dispose());

    const plinth = new THREE.Mesh(
        new THREE.CylinderGeometry(2.35, 2.55, 0.14, 48),
        new THREE.MeshStandardMaterial({ color: "#343D46", metalness: 0.85, roughness: 0.32 })
    );
    plinth.position.y = -0.07;
    plinth.receiveShadow = true;
    const plinthRing = new THREE.Mesh(
        new THREE.TorusGeometry(2.38, 0.015, 10, 48),
        new THREE.MeshStandardMaterial({ color: "#00B8D9", emissive: "#00B8D9", emissiveIntensity: 0.85 })
    );
    plinthRing.rotation.x = Math.PI / 2;
    plinthRing.position.y = 0.08;
    plinth.add(plinthRing);
    scene.add(plinth);

    const lm = new THREE.LoadingManager();
    const pbr = new PBRLibrary(renderer, lm);
    const glbLoader = new LavishGLBLoader(renderer, pbr.ktx2, lm);
    const elev = new Elevator3DInstance(glbLoader, pbr);
    scene.add(elev.root);

    let pendingConfig = { ...DEFAULT_CONFIG };
    let currentSlug = "luxury-residential";
    let loadingChain = elev.loadModel(currentSlug).then(() => elev.applyConfig(pendingConfig)).then(() => wake(60));
    let rafId = null;
    let dirtyFrames = 90;
    let tabHidden = false;
    let prev = performance.now();

    function wake(frames = 60) {
        dirtyFrames = Math.max(dirtyFrames, frames);
        if (!rafId && !tabHidden) {
            prev = performance.now();
            rafId = requestAnimationFrame(tick);
        }
    }

    controls.addEventListener("change", () => wake(35));
    controls.addEventListener("start", () => wake(50));

    function mapBrochureCfg(cfg) {
        const w = cfg.glassPanel && cfg.glassPanel !== "None"
            ? cfg.glassPanel
            : (WALL_ALIAS[cfg.wall] || cfg.wall || "Natural walnut");
        const fl = FLOOR_ALIAS[cfg.flooring] || cfg.flooring || "Italian marble";
        const ce = CEIL_ALIAS[cfg.ceiling] || cfg.ceiling || "Circular halo lighting";
        const df = cfg.doorFinish === "Glass Doors" ? "Transparent glass" : (WALL_ALIAS[cfg.doorFinish] || cfg.doorFinish || "Stainless steel");
        const dm = cfg.doorType === "Side Opening" ? "Automatic side opening" : (cfg.doorType === "Automatic Sliding" ? "Telescopic opening" : "Automatic centre opening");
        const ext = WALL_ALIAS[cfg.exterior] || cfg.exterior || "Stainless steel";
        const lt = (cfg.lighting || "").includes("Cool") ? 5000 : ((cfg.lighting || "").includes("Neutral") ? 4000 : 3000);
        const capNum = parseInt(String(cfg.capacity || "6"), 10) || 6;

        return {
            ...DEFAULT_CONFIG,
            modelSlug: currentSlug,
            designName: cfg.designName || "Bespoke Design",
            widthMm: Number(cfg.widthMm) || 1240,
            depthMm: Number(cfg.depthMm) || 1380,
            heightMm: Number(cfg.heightMm) || 2380,
            wallLeft: w,
            wallRight: w,
            wallRear: cfg.glassPanel === "Rear Observation Glass" ? "Clear glass" : w,
            frontFraming: ext,
            cornerProfiles: ext,
            flooring: fl,
            ceilingStyle: ce,
            doorMechanism: dm,
            doorFinish: df,
            lightKelvin: lt,
            handrailType: cfg.handrail === "Brushed Stainless" ? "Round stainless steel" : (cfg.handrail === "Matte Black" ? "Flat rectangular handrail" : "Brushed gold"),
            mirrorType: cfg.mirror || "Half-height mirror",
            copType: cfg.controlPanel === "Touchscreen Panel" ? "Digital touchscreen" : "Physical push buttons",
            copDisplayTech: cfg.displayPanel || "OLED Glass",
            customTarget: cfg.cabinColor && cfg.cabinColor !== "#FFFFFF" ? "All customized surfaces" : "None",
            customHex: cfg.cabinColor || "#343D46",
            capacity: capNum,
            floors: Number(cfg.floors) || 5,
            doorsOpen: elev.doorsOpen,
        };
    }

    function applyConfig(cfg) {
        pendingConfig = mapBrochureCfg(cfg || {});
        loadingChain = loadingChain.then(() => elev.applyConfig(pendingConfig)).then(() => wake(45));
    }

    function setModel(modelObj) {
        const slug = (modelObj && modelObj.model_slug) || "luxury-residential";
        if (slug === currentSlug) return;
        currentSlug = slug;
        loadingChain = loadingChain
            .then(() => elev.loadModel(slug))
            .then(() => elev.applyConfig({ ...pendingConfig, modelSlug: slug }))
            .then(() => wake(60));
    }

    function toggleDoors() {
        elev.doorsOpen = !elev.doorsOpen;
        wake(60);
    }

    function resetCamera() {
        camera.position.set(2.9, 1.85, 4.1);
        controls.target.set(0, 1.25, 0);
        controls.update();
        wake(45);
    }

    function focusInterior() {
        elev.doorsOpen = true;
        camera.position.set(0, 1.48, 1.75);
        controls.target.set(0, 1.32, -0.5);
        controls.update();
        wake(60);
    }

    function focusExterior() {
        elev.doorsOpen = false;
        camera.position.set(3.0, 1.85, 4.2);
        controls.target.set(0, 1.25, 0);
        controls.update();
        wake(60);
    }

    function focusFirstPerson() {
        elev.doorsOpen = true;
        camera.position.set(0, 1.62, 0.05);
        controls.target.set(0, 1.55, 2.2);
        controls.update();
        wake(60);
    }

    function zoomIn() {
        const dir = new THREE.Vector3().subVectors(camera.position, controls.target).multiplyScalar(0.82);
        if (dir.length() > 1.0) { camera.position.copy(controls.target).add(dir); controls.update(); wake(30); }
    }

    function zoomOut() {
        const dir = new THREE.Vector3().subVectors(camera.position, controls.target).multiplyScalar(1.22);
        if (dir.length() < 8.4) { camera.position.copy(controls.target).add(dir); controls.update(); wake(30); }
    }

    function getSnapshot() {
        renderer.render(scene, camera);
        return canvas.toDataURL("image/png");
    }

    function resize() {
        if (!box) return;
        const w = box.clientWidth || 600;
        const h = box.clientHeight || 500;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        wake(20);
    }

    if (typeof ResizeObserver === "function" && box) {
        new ResizeObserver(resize).observe(box);
    } else {
        window.addEventListener("resize", resize);
    }

    document.addEventListener("visibilitychange", () => {
        tabHidden = document.hidden;
        if (tabHidden && rafId) { cancelAnimationFrame(rafId); rafId = null; }
        else if (!tabHidden) wake(40);
    });

    function tick(now) {
        if (tabHidden) { rafId = null; return; }
        const dt = Math.min((now - prev) / 1000, 0.05);
        prev = now;
        elev.update(dt);
        controls.update();
        renderer.render(scene, camera);

        dirtyFrames--;
        if (dirtyFrames > 0) rafId = requestAnimationFrame(tick);
        else rafId = null;
    }
    wake(90);

    return { applyConfig, setModel, toggleDoors, resetCamera, focusInterior, focusExterior, focusFirstPerson, zoomIn, zoomOut, getSnapshot, resize };
}

window.Lavish3DViewer = { createStudioViewer };
