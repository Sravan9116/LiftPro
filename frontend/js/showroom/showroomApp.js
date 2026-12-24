/**
 * LAVISH — High-FPS Unobstructed 3D Glass Skyscraper Elevator Journey (showroomApp.js)
 * Single Scroll Source of Truth (Native Scroll + GSAP ScrollTrigger)
 * Single Coordinated Render Loop (Demand-driven + Tab visibility pause + Adaptive GPU Tier)
 * Palette: Pure White #FFFFFF · Pearl White #F3F4F6 · Concrete #C8CDD2 · Titanium #929DA8 · Gunmetal #343D46 · Carbon #121820 · Copper #B87345 · Navy #102A43 · Cyan #00B8D9
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";

import { LavishAudioEngine } from "./audioEngine.js";
import { PBRLibrary, createRooftopSkyMaterial } from "./pbrLibrary.js";
import { LavishGLBLoader } from "./glbLoader.js";
import { MODEL_SPECS, DEFAULT_CONFIG, ENGINEERING_COMPONENTS, Elevator3DInstance } from "./elevatorBuilder.js";

const FLOOR_HEIGHT = 3.6;
const FLOOR_LABELS = ["G", "01", "02", "03", "04", "05", "06"];
const FLOOR_NAMES = ["Arrival Lobby", "About LAVISH", "Elevator Models", "Cabin Studio", "Engineering", "Services & Projects", "Rooftop & Contact"];

const HOMEPAGE_MODELS = [
    { short: "Residential", slug: "luxury-residential" },
    { short: "Passenger", slug: "commercial-passenger" },
    { short: "Panoramic", slug: "glass-panoramic" },
    { short: "Hospital", slug: "hospital-elevator" },
    { short: "Freight", slug: "industrial-freight" },
    { short: "Capsule", slug: "capsule-elevator" },
    { short: "Hydraulic", slug: "hydraulic-elevator" },
    { short: "MRL", slug: "machine-room-less" },
];

const STUDIO_MINI_OPTIONS = {
    wall: [
        { label: "Clear Glass", swatch: "#B8DDF0", apply: { wallLeft: "Clear glass", wallRight: "Clear glass", wallRear: "Natural walnut" } },
        { label: "Brushed Steel", swatch: "#929DA8", apply: { wallLeft: "Brushed stainless steel", wallRight: "Brushed stainless steel", wallRear: "Brushed stainless steel" } },
        { label: "Dark Gunmetal", swatch: "#343D46", apply: { wallLeft: "Dark brushed gunmetal", wallRight: "Dark brushed gunmetal", wallRear: "Natural walnut" } },
        { label: "Copper Bronze", swatch: "#B87345", apply: { wallLeft: "Copper bronze", wallRight: "Copper bronze", wallRear: "Natural walnut" } },
    ],
    flooring: [
        { label: "Grey Marble", swatch: "#68707A", apply: { flooring: "Grey marble" } },
        { label: "Grey Granite", swatch: "#929DA8", apply: { flooring: "Grey granite" } },
        { label: "Carrara Marble", swatch: "#F3F4F6", apply: { flooring: "White Carrara marble" } },
        { label: "Black Granite", swatch: "#252930", apply: { flooring: "Black granite" } },
    ],
    ceiling: [
        { label: "Perimeter Cove", swatch: "#FFF0D5", apply: { ceilingStyle: "Perimeter ambient lighting" } },
        { label: "Circular Halo", swatch: "#F3F4F6", apply: { ceilingStyle: "Circular halo lighting" } },
        { label: "Geometric LED", swatch: "#00B8D9", apply: { ceilingStyle: "Geometric LED panels" } },
        { label: "Wooden Slats", swatch: "#6E4427", apply: { ceilingStyle: "Wooden slat ceiling" } },
    ],
    mirror: [
        { label: "Half Height", swatch: "#C5CED6", apply: { mirrorType: "Half-height mirror" } },
        { label: "Bronze Mirror", swatch: "#B87345", apply: { mirrorType: "Bronze mirror" } },
        { label: "Smoked Mirror", swatch: "#4E5B68", apply: { mirrorType: "Smoked mirror" } },
        { label: "None", swatch: "#343D46", apply: { mirrorType: "None" } },
    ],
    handrail: [
        { label: "Copper Bronze", swatch: "#B87345", apply: { handrailType: "Copper bronze" } },
        { label: "Brushed Steel", swatch: "#929DA8", apply: { handrailType: "Round stainless steel" } },
        { label: "Warm Wood", swatch: "#6E4427", apply: { handrailType: "Wooden handrail" } },
        { label: "Illuminated", swatch: "#00B8D9", apply: { handrailType: "Illuminated handrail" } },
    ],
    lighting: [
        { label: "Warm 3200K", swatch: "#FFF0D5", apply: { lightKelvin: 3200, rgbEnabled: false } },
        { label: "Neutral 4000K", swatch: "#F7FAFF", apply: { lightKelvin: 4000, rgbEnabled: false } },
        { label: "Daylight 5200K", swatch: "#E4F1FF", apply: { lightKelvin: 5200, rgbEnabled: false } },
        { label: "Arctic Cyan", swatch: "#00B8D9", apply: { rgbEnabled: true, rgbColor: "#00B8D9" } },
    ],
    door: [
        { label: "Brushed Steel", swatch: "#929DA8", apply: { doorFinish: "Stainless steel" } },
        { label: "Dark Gunmetal", swatch: "#343D46", apply: { doorFinish: "Dark brushed gunmetal" } },
        { label: "Glass Sliding", swatch: "#B8DDF0", apply: { doorFinish: "Transparent glass" } },
        { label: "Copper Bronze", swatch: "#B87345", apply: { doorFinish: "Copper bronze" } },
    ],
    cop: [
        { label: "Cyan Touchscreen", swatch: "#00B8D9", apply: { copType: "Digital touchscreen", copBacklightColor: "#00B8D9", copButtonColor: "#343D46" } },
        { label: "Gunmetal Tactile", swatch: "#343D46", apply: { copType: "Physical push buttons", copBacklightColor: "#FFF0D5", copButtonColor: "#929DA8" } },
    ],
};

const FLOOR5_ITEMS = {
    services: [
        { label: "Installation", desc: "Laser-guided shaft survey, guide rail alignment, cabin assembly, and safety testing." },
        { label: "Maintenance", desc: "Preventive multi-point calibration, cable inspection, and lubrication scheduling." },
        { label: "Modernization", desc: "Upgrade legacy drives to silent VVVF controllers, LED fixtures, and new cabins." },
        { label: "Emergency Care", desc: "Rapid fault response and technician dispatch logged via the LAVISH Portal." },
        { label: "AMC Contracts", desc: "Annual maintenance plans with digital visit records and priority spare support." },
    ],
    projects: [
        { label: "Villa Core", desc: "Low-pit private residence traction lift crafted in natural walnut & brushed steel." },
        { label: "Sky Tower", desc: "Multi-stop corporate passenger elevator with high-speed VVVF leveling." },
        { label: "Atrium Glass", desc: "Structural glass panoramic elevator gliding through a multi-storey architectural core." },
        { label: "Medical Wing", desc: "Deep stretcher healthcare cabin with telescoping two-speed doors and +/- 2 mm stop." },
    ],
};

class LavishShowroomExperience {
    constructor() {
        this.canvas = document.getElementById("elevator-experience");
        this.opening = document.getElementById("lavishOpening");
        this.progressFill = document.getElementById("openingProgressFill");
        this.pctEl = document.getElementById("openingPct");
        this.stageEl = document.getElementById("openingStage");
        this.engLayer = document.getElementById("engLabelsLayer");

        this.activeFloor = 0;
        this.targetProgress = 0;
        this.smoothProgress = 0;
        this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        this.audio = new LavishAudioEngine();

        this.qualityTier = this.detectQualityTier();
        if (this.qualityTier === "LOW") {
            document.body.classList.add("perf-no-blur");
        }
        this.displayedFloor = 0;
        this.cardTl = null;
        this.rafId = null;
        this.isTabHidden = false;
        this.dirty = true;
        this.idleFrames = 0;
        this.lastTime = performance.now();
        this.slowFrameStreak = 0;

        this.camPos = new THREE.Vector3(1.1, 1.55, 6.2);
        this.camTarget = new THREE.Vector3(-0.35, 1.35, -0.8);
        this.orbitActive = false;
        this.manualDoorOverride = null;
        this.explodeManualOverride = null;
        this.activeModelSlug = "glass-panoramic";
        this.activeEngId = "TractionMotor";
        this.activeStudioCat = "wall";
        this.activeMaterialConfig = { ...DEFAULT_CONFIG };

        this.landingDoors = [];
        this.shaftRopes = [];
        this.shaftSheaves = [];
        this.hotTags = [];
        this.tmpVec3 = new THREE.Vector3();
    }

    detectQualityTier() {
        const w = window.innerWidth;
        const cores = navigator.hardwareConcurrency || 4;
        const mem = navigator.deviceMemory || 4;
        if (w < 768 || cores <= 2 || mem <= 2) return "LOW";
        if (w < 1200 || cores <= 4) return "MEDIUM";
        return "HIGH";
    }

    wake() {
        this.dirty = true;
        this.idleFrames = 0;
        if (!this.rafId && !this.isTabHidden && this.renderer) {
            this.lastTime = performance.now();
            this.rafId = requestAnimationFrame((t) => this.renderLoop(t));
        }
    }

    updateOpeningProgress(pct, label) {
        if (this.progressFill) this.progressFill.style.width = `${pct}%`;
        if (this.pctEl) this.pctEl.textContent = `${Math.round(pct)}%`;
        if (this.stageEl && label) this.stageEl.textContent = label;
        const stops = document.querySelectorAll(".shaft-stop");
        const stopIdx = Math.min(stops.length - 1, Math.floor((pct / 100) * stops.length));
        stops.forEach((el, idx) => el.classList.toggle("active", idx <= stopIdx));
    }

    dismissOpening(immediate = false) {
        if (!this.opening || this.opening.classList.contains("is-hidden")) return;
        this.updateOpeningProgress(100, "Lobby Ready");
        sessionStorage.setItem("lavish_intro_seen", "1");

        if (immediate || this.reducedMotion) {
            this.opening.classList.add("is-hidden");
            this.wake();
            return;
        }
        this.opening.classList.add("doors-open");
        this.wake();
        setTimeout(() => this.opening.classList.add("is-hidden"), 920);
    }

    async init() {
        const skipFast = sessionStorage.getItem("lavish_intro_seen") === "1";
        if (skipFast && this.opening) this.opening.classList.add("is-hidden");
        document.getElementById("btnSkipOpening")?.addEventListener("click", () => this.dismissOpening(false));

        this.renderUIControls();
        this.bindUIEvents();
        this.checkPortalSession();

        if (!this.canvas || !this.initRenderer()) {
            const fb = document.getElementById("webglFallbackBanner");
            if (fb) fb.style.display = "flex";
            this.dismissOpening(true);
            return;
        }

        this.setupSceneAndLights();
        this.setupOrbitControls();

        this.loadingManager = new THREE.LoadingManager();
        this.pbr = new PBRLibrary(this.renderer, this.loadingManager);
        this.glbLoader = new LavishGLBLoader(this.renderer, this.pbr.ktx2, this.loadingManager);

        try {
            this.updateOpeningProgress(25, "Loading Skyscraper Shaft");
            this.buildingRoot = await this.glbLoader.loadModel("/frontend/models/showroom_lobby_shaft.glb", { enableShadows: false });
            this.indexBuildingParts();

            this.updateOpeningProgress(58, "Loading Elevator Cabin");
            this.heroElevator = new Elevator3DInstance(this.glbLoader, this.pbr);
            // Position ONE continuous hero elevator straight inside the shaft track
            this.heroElevator.root.position.set(0, 0, -1.28);
            this.heroElevator.root.scale.set(0.95, 1, 0.95);
            this.scene.add(this.heroElevator.root);

            await this.heroElevator.loadModel("glass-panoramic");
            await this.heroElevator.applyConfig(this.activeMaterialConfig);

            this.updateOpeningProgress(86, "Calibrating Daylight Architecture");
            await this.loadHDRI("/frontend/textures/hdri/daylight_arch.hdr");
            this.renderer.compile(this.scene, this.camera);
        } catch (err) {
            console.warn("3D scene load issue:", err);
        }

        this.setupSingleScrollController();
        this.setupLifecycleObservers();
        this.evaluate3DAt(0);
        this.dismissOpening(skipFast);
        this.wake();
    }

    initRenderer() {
        try {
            this.renderer = new THREE.WebGLRenderer({
                canvas: this.canvas,
                antialias: this.qualityTier !== "LOW",
                powerPreference: "high-performance",
                stencil: false,
            });
        } catch {
            return false;
        }
        const dprCap = this.qualityTier === "HIGH" ? 1.5 : (this.qualityTier === "MEDIUM" ? 1.25 : 1.0);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 0.9;
        this.renderer.shadowMap.enabled = this.qualityTier !== "LOW";
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        return true;
    }

    setupSceneAndLights() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color("#C8D4DF");
        this.scene.fog = null; // Zero white fog wash — preserve crisp contrast and shadows
        this.scene.environmentIntensity = 0.85;

        const aspect = window.innerWidth / Math.max(1, window.innerHeight);
        this.camera = new THREE.PerspectiveCamera(aspect < 1 ? 50 : 42, aspect, 0.1, 160);
        this.camera.position.copy(this.camPos);
        this.camera.lookAt(this.camTarget);

        // 5300K Neutral Exterior Daylight + Cool Sky Fill + Dark Architectural Ground Bounce + Warm Cabin Spill
        this.scene.add(new THREE.HemisphereLight("#E8F1FA", "#242D36", 0.52));

        this.keyLight = new THREE.DirectionalLight("#FFFDF9", 2.3);
        this.keyLight.position.set(-7.5, 22, 12.5);
        if (this.qualityTier !== "LOW") {
            this.keyLight.castShadow = true;
            this.keyLight.shadow.mapSize.set(this.qualityTier === "HIGH" ? 2048 : 1024, this.qualityTier === "HIGH" ? 2048 : 1024);
            this.keyLight.shadow.camera.near = 2;
            this.keyLight.shadow.camera.far = 48;
            this.keyLight.shadow.camera.left = -9;
            this.keyLight.shadow.camera.right = 9;
            this.keyLight.shadow.camera.top = 9;
            this.keyLight.shadow.camera.bottom = -9;
            this.keyLight.shadow.bias = -0.0005;
        }
        this.scene.add(this.keyLight);
        this.scene.add(this.keyLight.target);

        const skyFill = new THREE.DirectionalLight("#CBE3F5", 0.68);
        skyFill.position.set(10, 10, -8);
        this.scene.add(skyFill);

        // Subtle 3200K warm cabin rim illumination following the elevator cabin
        this.cabinExternalLight = new THREE.PointLight("#FFE3B3", 2.8, 7.5, 1.4);
        this.cabinExternalLight.position.set(0.6, 2.2, 0.8);
        this.scene.add(this.cabinExternalLight);

        this.skyDomeMat = createRooftopSkyMaterial();
        const skyDome = new THREE.Mesh(new THREE.SphereGeometry(120, 24, 14), this.skyDomeMat);
        skyDome.position.set(0, 14, 0);
        this.scene.add(skyDome);
    }

    setupOrbitControls() {
        this.controls = new OrbitControls(this.camera, this.canvas);
        this.controls.enableDamping = false;
        this.controls.enableZoom = false;
        this.controls.enablePan = false;
        this.controls.enabled = false;
        this.controls.addEventListener("start", () => {
            this.orbitActive = true;
            this.wake();
        });
        this.controls.addEventListener("change", () => this.wake());
    }

    indexBuildingParts() {
        this.scene.add(this.buildingRoot);
        const doorPairs = Array.from({ length: 7 }, () => ({ left: null, right: null, origL: -0.32, origR: 0.32 }));

        this.buildingRoot.traverse((obj) => {
            if (!obj.name) return;
            if (obj.isMesh && !obj.name.includes("ShaftGlass") && !obj.name.includes("ParapetGlass") && !obj.name.includes("LED") && !obj.name.includes("Cove") && !obj.name.includes("Beacon") && !obj.name.includes("Light")) {
                obj.castShadow = !obj.name.includes("MarbleFloor") && !obj.name.includes("Wall_");
                obj.receiveShadow = true;
            }
            if (obj.name.startsWith("LandingLeftDoor_")) {
                const i = Number(obj.name.split("_")[1]);
                if (doorPairs[i]) { doorPairs[i].left = obj; doorPairs[i].origL = obj.position.x; }
            } else if (obj.name.startsWith("LandingRightDoor_")) {
                const i = Number(obj.name.split("_")[1]);
                if (doorPairs[i]) { doorPairs[i].right = obj; doorPairs[i].origR = obj.position.x; }
            } else if (obj.name === "LOP_CallButton_Up") {
                this.lopButtonMesh = obj;
                this.lopOrigZ = obj.position.z;
            } else if (obj.name === "LOP_CallRing_Up") {
                this.lopRingMesh = obj;
            } else if (obj.name === "LobbyTransomScreen") {
                this.lobbyTransomMesh = obj;
            } else if (obj.name === "TopDriveSheave" || obj.name === "TopDiverterPulley") {
                this.shaftSheaves.push(obj);
            }
        });
        this.landingDoors = doorPairs;

        // Moving Counterweight (#242D36 + #596773) & Dark Steel Hoist Cables (#171B21) inside Shaft
        const cwMat = new THREE.MeshStandardMaterial({ color: "#242D36", metalness: 0.80, roughness: 0.36 });
        this.shaftCounterweight = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.45, 0.14), cwMat);
        this.shaftCounterweight.position.set(0, 18, -2.28);
        this.shaftCounterweight.castShadow = true;
        this.scene.add(this.shaftCounterweight);

        const ropeMat = new THREE.MeshStandardMaterial({ color: "#171B21", metalness: 0.82, roughness: 0.38 });
        [-0.12, -0.04, 0.04, 0.12].forEach((rx) => {
            const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 1, 6), ropeMat);
            rope.position.set(rx, 14, -1.28);
            this.shaftRopes.push(rope);
            this.scene.add(rope);
        });
    }

    async loadHDRI(url) {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        pmrem.compileEquirectangularShader();
        await new Promise((resolve) => {
            new RGBELoader().load(
                url,
                (hdr) => {
                    this.scene.environment = pmrem.fromEquirectangular(hdr).texture;
                    hdr.dispose();
                    pmrem.dispose();
                    resolve();
                },
                undefined,
                () => { pmrem.dispose(); resolve(); }
            );
        });
    }

    setupSingleScrollController() {
        const track = document.getElementById("floorJourneyTrack");
        if (!track) return;

        // Strictly ONE scroll controller: Native scroll + GSAP ScrollTrigger
        if (window.gsap && window.ScrollTrigger) {
            window.gsap.registerPlugin(window.ScrollTrigger);
            window.ScrollTrigger.create({
                trigger: track,
                start: "top top",
                end: "bottom bottom",
                scrub: false,
                onUpdate: (self) => this.onScrollUpdate(self.progress),
            });
        } else {
            window.addEventListener("scroll", () => {
                const max = document.documentElement.scrollHeight - window.innerHeight;
                this.onScrollUpdate(max > 0 ? window.scrollY / max : 0);
            }, { passive: true });
        }
    }

    onScrollUpdate(p) {
        const clamped = Math.max(0, Math.min(1, p));
        if (Math.abs(clamped - this.targetProgress) < 0.0001) return;
        const dir = clamped > this.targetProgress ? 1 : -1;
        this.targetProgress = clamped;
        this.updateDirArrows(dir);
        this.audio.setMotorSpeed(Math.min(1, Math.abs(clamped - this.smoothProgress) * 40));
        this.wake();
    }

    evaluate3DAt(p) {
        // Vertical travel mapped continuously across 7 stops: G (0m) -> 06 Rooftop (21.6m)
        const maxCarY = 6 * FLOOR_HEIGHT;
        // Ground Lobby arrival occupies p = 0..0.14; elevator smoothly rises p = 0.14..0.92; Floor 06 rooftop settle p = 0.92..1.0
        const travelT = p <= 0.14 ? 0 : Math.min(1, (p - 0.14) / 0.78);
        const carY = travelT * maxCarY;

        if (this.heroElevator) {
            this.heroElevator.root.position.y = carY;
            this.heroElevator.root.position.z = -1.28;
        }
        if (this.cabinExternalLight) {
            this.cabinExternalLight.position.set(0.3, carY + 2.05, -0.95);
        }
        if (this.keyLight) {
            this.keyLight.position.set(-7.5, carY + 22, 12.5);
            this.keyLight.target.position.set(0, carY + 1.4, -0.8);
            this.keyLight.target.updateMatrixWorld();
        }
        if (this.shaftCounterweight) {
            this.shaftCounterweight.position.y = maxCarY - carY + 1.0;
        }
        this.shaftSheaves.forEach((s) => { s.rotation.z = -carY * 1.45; });

        const topY = 26.2;
        const botY = carY + 2.55;
        const ropeLen = Math.max(0.4, topY - botY);
        this.shaftRopes.forEach((r) => {
            r.scale.y = ropeLen;
            r.position.y = botY + ropeLen / 2;
        });

        // Lobby LOP call button illumination & press before doors open
        const callActive = p >= 0.02 && p <= 0.13;
        if (this.lopButtonMesh) this.lopButtonMesh.position.z = this.lopOrigZ - (callActive ? 0.007 : 0);
        if (this.lopRingMesh?.material) {
            this.lopRingMesh.material.emissiveIntensity = callActive ? 4.5 : 1.5;
        }

        // Coordinated Door Sequence:
        // - Ground G (p = 0): Closed brushed stainless doors (#929DA8) with dark seam (#121820) inside gunmetal frame (#343D46)
        // - Scroll p = 0.03..0.14: Doors smoothly open as camera enters warm luxury cabin
        // - Floor 03 Customization (p = 0.44..0.58): Doors open to reveal customized interior
        // - Floor 06 Rooftop (p >= 0.90): Landing & cabin doors glide open to rooftop terrace!
        let autoDoorsOpen = 0;
        if (p >= 0.03 && p <= 0.145) {
            autoDoorsOpen = p < 0.075 ? (p - 0.03) / 0.045 : (p > 0.12 ? 1 - (p - 0.12) / 0.025 : 1);
        } else if (p >= 0.44 && p <= 0.585) {
            autoDoorsOpen = 1;
        } else if (p >= 0.90) {
            autoDoorsOpen = Math.min(1, (p - 0.90) / 0.06);
        }
        const doorFactor = this.manualDoorOverride !== null ? (this.manualDoorOverride ? 1 : 0) : autoDoorsOpen;

        if (this.heroElevator) {
            this.heroElevator.doorsOpen = doorFactor > 0.5;
        }
        // Synchronize Ground Lobby Landing Doors (idx 0) and Rooftop Doors (idx 6)
        this.landingDoors.forEach((pair, idx) => {
            let amt = 0;
            if (idx === 0 && (p < 0.20 || this.manualDoorOverride !== null)) amt = doorFactor;
            if (idx === 6 && p >= 0.88) amt = doorFactor;
            if (pair.left) pair.left.position.x = pair.origL - amt * 0.58;
            if (pair.right) pair.right.position.x = pair.origR + amt * 0.58;
        });

        // Floor 04 Exploded Engineering View (p = 0.59..0.73)
        let explodeVal = 0;
        if (this.explodeManualOverride !== null) {
            explodeVal = this.explodeManualOverride ? 1 : 0;
        } else if (p >= 0.59 && p <= 0.74) {
            explodeVal = p < 0.64 ? (p - 0.59) / 0.05 : (p > 0.70 ? 1 - (p - 0.70) / 0.04 : 1);
        }
        if (this.heroElevator) {
            this.heroElevator.setExploded(explodeVal);
        }

        // COP Progress Indicator + Floor Active Detection
        const bar = document.getElementById("copProgressBar");
        if (bar) bar.style.width = `${p * 100}%`;

        const detectedFloor = Math.min(6, Math.max(0, Math.round(p * 6)));
        if (detectedFloor !== this.activeFloor) {
            this.setActiveFloor(detectedFloor);
        }

        // Asymmetric 28% Left Copy / 65% Center-Right Elevator / 7% Right COP Framing
        if (!this.orbitActive) {
            const portrait = window.innerWidth < window.innerHeight;
            const zPull = portrait ? 1.28 : 1.0;
            const xBias = portrait ? 0.0 : -0.78; // shifts elevator portal cleanly into center-right 65% stage!
            const yPort = portrait ? -0.35 : 0.0;

            const keys = [
                // 0.00 G Arrival Lobby (Asymmetric shot: Pearl wall left, prominent Gunmetal portal & Stainless doors center-right)
                [-0.35, 1.48, 5.2 * zPull, xBias, 1.38 + yPort, -0.35],
                // 0.14 Entering Cabin
                [0.10, 1.48, 0.95, 0.0, 1.42 + yPort, -1.6],
                // 0.28 Floor 01 Exterior Glass Shaft Cutaway showing Cabin rising up shaft!
                [4.3 * zPull, carY + 2.0, 4.4 * zPull, xBias, carY + 1.35 + yPort, -1.28],
                // 0.43 Floor 02 Orbiting Showcase Models inside Shaft
                [-4.0 * zPull, carY + 1.9, 4.6 * zPull, xBias, carY + 1.35 + yPort, -1.28],
                // 0.56 Floor 03 Inside Cabin Customization Inspection
                [0.55, carY + 1.52, 1.45 * zPull, -0.25, carY + 1.35 + yPort, -1.45],
                // 0.71 Floor 04 Exterior Isometric Exploded Mechanical Architecture
                [4.8 * zPull, carY + 2.2, 4.6 * zPull, xBias, carY + 1.45 + yPort, -1.28],
                // 0.85 Floor 05 Ascending Past Skyscraper Atrium Toward Penthouse
                [-3.4 * zPull, carY + 1.8, 5.2 * zPull, xBias, carY + 1.40 + yPort, -1.28],
                // 1.00 Floor 06 Rooftop Lobby Doors Open Looking Over Terrace Into Horizon!
                [0.45, 6 * FLOOR_HEIGHT + 1.58, -1.75, -0.35, 6 * FLOOR_HEIGHT + 1.35 + yPort, 7.5],
            ];
            const anchors = [0.0, 0.13, 0.26, 0.40, 0.53, 0.68, 0.84, 1.0];
            let seg = 0;
            while (seg < anchors.length - 2 && p > anchors[seg + 1]) seg++;
            const tRaw = (p - anchors[seg]) / Math.max(0.001, anchors[seg + 1] - anchors[seg]);
            const u = tRaw * tRaw * (3 - 2 * tRaw);
            const A = keys[seg];
            const B = keys[seg + 1];
            this.camPos.set(THREE.MathUtils.lerp(A[0], B[0], u), THREE.MathUtils.lerp(A[1], B[1], u), THREE.MathUtils.lerp(A[2], B[2], u));
            this.camTarget.set(THREE.MathUtils.lerp(A[3], B[3], u), THREE.MathUtils.lerp(A[4], B[4], u), THREE.MathUtils.lerp(A[5], B[5], u));
        }

        // Toggle Floor 04 mechanical hotspots layer cleanly
        if (this.engLayer) {
            this.engLayer.classList.toggle("visible", this.activeFloor === 4 && explodeVal > 0.25);
        }
    }

    setActiveFloor(fl) {
        const prevFl = this.displayedFloor ?? this.activeFloor;
        const dir = fl >= prevFl ? 1 : -1;
        this.activeFloor = fl;
        this.orbitActive = false;

        if (this.controls) this.controls.enabled = fl === 2 || fl === 3;
        if (this.heroElevator) this.heroElevator.setActiveFloorButton(fl);

        const lbl = FLOOR_LABELS[fl] || "G";
        const copNum = document.getElementById("copFloorNum");
        const mobSum = document.getElementById("mobileHudSummary");
        if (copNum) copNum.textContent = lbl;
        if (mobSum) mobSum.textContent = `${lbl} · ${FLOOR_NAMES[fl] || ""}`;

        document.querySelectorAll(".cop-floor-btn").forEach((b) => {
            b.classList.toggle("active", Number(b.getAttribute("data-floor")) === fl);
        });
        document.querySelectorAll(".nav-floor-btn").forEach((b) => {
            b.classList.toggle("active", Number(b.getAttribute("data-floor")) === fl);
        });

        this.transitionFloorCard(prevFl, fl, dir);
        this.audio.playArrivalChime(dir);
    }

    transitionFloorCard(prevFl, nextFl, dir) {
        const cards = Array.from(document.querySelectorAll(".floor-copy"));
        if (!cards.length) return;

        const nextCard = cards.find((c) => Number(c.getAttribute("data-copy-floor")) === nextFl);
        const prevCard = prevFl !== nextFl ? cards.find((c) => Number(c.getAttribute("data-copy-floor")) === prevFl) : null;
        this.displayedFloor = nextFl;

        if (this.cardTl) {
            this.cardTl.kill();
            this.cardTl = null;
        }
        cards.forEach((c) => {
            if (window.gsap) window.gsap.killTweensOf(c);
            c.classList.remove("is-transitioning");
            if (c !== prevCard && c !== nextCard) {
                c.classList.remove("active");
                c.setAttribute("aria-hidden", "true");
                if (window.gsap) window.gsap.set(c, { clearProps: "opacity,transform" });
            }
        });

        if (this.reducedMotion || !window.gsap || !prevCard || prevCard === nextCard) {
            cards.forEach((c) => {
                const match = c === nextCard;
                c.classList.toggle("active", match);
                c.setAttribute("aria-hidden", match ? "false" : "true");
                if (window.gsap && match) window.gsap.set(c, { opacity: 1, y: 0 });
            });
            return;
        }

        // Non-overlapping directional card choreography (400-600ms, power3.out, reversible)
        const exitY = dir >= 0 ? -15 : 15;
        const enterY = dir >= 0 ? 20 : -20;

        prevCard.classList.add("is-transitioning");
        prevCard.setAttribute("aria-hidden", "true");

        const tl = window.gsap.timeline();
        this.cardTl = tl;
        tl.to(prevCard, {
            opacity: 0,
            y: exitY,
            duration: 0.16,
            ease: "power3.out",
            onComplete: () => {
                prevCard.classList.remove("active", "is-transitioning");
                window.gsap.set(prevCard, { clearProps: "opacity,transform" });
                if (nextCard) {
                    nextCard.classList.add("active");
                    nextCard.setAttribute("aria-hidden", "false");
                }
            },
        });
        if (nextCard) {
            tl.fromTo(
                nextCard,
                { opacity: 0, y: enterY },
                { opacity: 1, y: 0, duration: 0.44, ease: "power3.out", clearProps: "transform" }
            );
        }
    }

    updateDirArrows(dir) {
        document.getElementById("copDirUp")?.classList.toggle("lit", dir > 0);
        document.getElementById("copDirDown")?.classList.toggle("lit", dir < 0);
    }

    navigateToFloor(targetFl) {
        const fl = Math.max(0, Math.min(6, Number(targetFl)));
        this.audio.playButtonClick();
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const targetY = (fl / 6) * maxScroll;

        if (this.scrollTweenId) {
            cancelAnimationFrame(this.scrollTweenId);
            this.scrollTweenId = null;
        }
        if (this.reducedMotion) {
            window.scrollTo(0, targetY);
            return;
        }

        const startY = window.scrollY;
        const delta = targetY - startY;
        if (Math.abs(delta) < 2) return;
        const distFloors = Math.abs(fl - this.activeFloor);
        const dur = Math.min(1800, Math.max(650, distFloors * 360));
        const t0 = performance.now();

        const stepScroll = (now) => {
            const elapsed = Math.min(1, (now - t0) / dur);
            // Smooth S-curve acceleration and deceleration between floors
            const ease = elapsed < 0.5
                ? 4 * elapsed * elapsed * elapsed
                : 1 - Math.pow(-2 * elapsed + 2, 3) / 2;
            window.scrollTo(0, startY + delta * ease);
            if (elapsed < 1) {
                this.scrollTweenId = requestAnimationFrame(stepScroll);
            } else {
                this.scrollTweenId = null;
            }
        };
        this.scrollTweenId = requestAnimationFrame(stepScroll);
        this.audio.announceFloor(`${lblFloorText(fl)}`);
    }

    renderUIControls() {
        // Floor 02: Compact 8-Model Selector (default Panoramic active)
        const mWrap = document.getElementById("compactModelSelector");
        if (mWrap) {
            mWrap.innerHTML = HOMEPAGE_MODELS.map((m) =>
                `<button type="button" class="compact-pill ${m.slug === "glass-panoramic" ? "active" : ""}" data-slug="${m.slug}">${m.short}</button>`
            ).join("");
        }

        // Floor 03: Mini Studio Category Options
        this.renderStudioCategory(this.activeStudioCat);

        // Floor 04: Mechanical Components & Screen Hotspots
        const eWrap = document.getElementById("engComponentPills");
        const featured = ENGINEERING_COMPONENTS.slice(0, 6);
        if (eWrap) {
            eWrap.innerHTML = featured.map((c, i) =>
                `<button type="button" class="compact-pill ${i === 0 ? "active" : ""}" data-eng-id="${c.id}">${c.name.split(" / ")[0].split(" ")[0]}</button>`
            ).join("");
        }
        if (this.engLayer) {
            this.engLayer.innerHTML = featured.map((c, i) =>
                `<span class="eng-hot-tag ${i === 0 ? "active" : ""}" data-hot-id="${c.id}">${c.name.split(" / ")[0]}</span>`
            ).join("");
            this.hotTags = Array.from(this.engLayer.querySelectorAll(".eng-hot-tag"));
        }

        // Floor 05: Compact Services / Projects Pills
        this.renderFloor5List("services");
    }

    renderStudioCategory(cat) {
        this.activeStudioCat = cat;
        const wrap = document.getElementById("miniStudioOptions");
        if (!wrap) return;
        const opts = STUDIO_MINI_OPTIONS[cat] || STUDIO_MINI_OPTIONS.wall;
        wrap.innerHTML = opts.map((o, i) =>
            `<button type="button" class="swatch-chip-btn ${i === 0 ? "active" : ""}" data-opt-idx="${i}">
                <span class="swatch-dot" style="background:${o.swatch}"></span>
                <span>${o.label}</span>
            </button>`
        ).join("");
    }

    renderFloor5List(kind) {
        const list = FLOOR5_ITEMS[kind] || FLOOR5_ITEMS.services;
        const wrap = document.getElementById("srvProjSelector");
        const detail = document.getElementById("srvProjDetail");
        if (wrap) {
            wrap.innerHTML = list.map((item, i) =>
                `<button type="button" class="compact-pill ${i === 0 ? "active" : ""}" data-idx="${i}">${item.label}</button>`
            ).join("");
        }
        if (detail && list[0]) detail.textContent = list[0].desc;
    }

    bindUIEvents() {
        document.querySelectorAll(".cop-floor-btn, .nav-floor-btn").forEach((b) => {
            b.addEventListener("click", () => {
                const sub = b.getAttribute("data-sub");
                if (sub === "projects") {
                    document.querySelector('#srvProjTabs [data-sp="projects"]')?.click();
                }
                this.navigateToFloor(Number(b.getAttribute("data-floor")));
            });
        });

        document.getElementById("btnHeroStart")?.addEventListener("click", () => this.navigateToFloor(1));
        document.getElementById("btnInspectFloor3")?.addEventListener("click", () => this.navigateToFloor(3));
        document.getElementById("btnOpenAboutDrawer")?.addEventListener("click", () => {
            document.getElementById("aboutDrawerModal")?.classList.add("open");
        });

        const openQuote = () => {
            const modal = document.getElementById("quoteDrawerModal");
            const sel = document.getElementById("qLiftType");
            const spec = MODEL_SPECS.find((m) => m.slug === this.activeModelSlug);
            if (sel && spec) sel.value = spec.name;
            modal?.classList.add("open");
        };
        document.getElementById("btnOpenQuoteDrawer")?.addEventListener("click", openQuote);
        document.getElementById("btnFinalQuote")?.addEventListener("click", openQuote);
        document.getElementById("btnFallbackQuote")?.addEventListener("click", openQuote);

        // Mobile HUD Expand / Collapse
        document.getElementById("btnMobileHudToggle")?.addEventListener("click", (e) => {
            const hud = document.getElementById("editorialHud");
            const collapsed = hud?.classList.toggle("mobile-collapsed");
            e.currentTarget.setAttribute("aria-expanded", String(!collapsed));
            const icon = e.currentTarget.querySelector("i");
            if (icon) icon.className = collapsed ? "fa-solid fa-chevron-up" : "fa-solid fa-chevron-down";
        });

        // COP Door & Audio Controls
        const toggleDoors = () => {
            this.audio.playButtonClick();
            this.manualDoorOverride = this.manualDoorOverride === null ? true : !this.manualDoorOverride;
            this.audio.playDoorGlide(this.manualDoorOverride);
            this.wake();
        };
        document.getElementById("copDoorToggle")?.addEventListener("click", toggleDoors);
        document.getElementById("btnStudioToggleDoors")?.addEventListener("click", toggleDoors);

        const sBtn = document.getElementById("copSoundBtn");
        sBtn?.addEventListener("click", () => {
            const on = this.audio.setEnabled(!this.audio.enabled);
            sBtn.classList.toggle("active", on);
            sBtn.textContent = on ? "ON" : "SFX";
            if (on) this.audio.playArrivalChime(1);
        });

        // Floor 02: Switch 3D Elevator Model live inside shaft
        document.getElementById("compactModelSelector")?.addEventListener("click", async (e) => {
            const pill = e.target.closest(".compact-pill");
            if (!pill) return;
            const slug = pill.getAttribute("data-slug");
            document.querySelectorAll("#compactModelSelector .compact-pill").forEach((b) => b.classList.toggle("active", b === pill));
            const spec = MODEL_SPECS.find((m) => m.slug === slug) || MODEL_SPECS[0];
            this.activeModelSlug = slug;
            document.getElementById("mSelName").textContent = spec.name;
            document.getElementById("mSelMeta").textContent = `Capacity: ${spec.capacity} · Speed: ${spec.speed}`;
            if (this.heroElevator) {
                await this.heroElevator.loadModel(slug);
                await this.heroElevator.applyConfig({ ...this.activeMaterialConfig, modelSlug: slug });
                this.wake();
            }
        });
        document.getElementById("btnExploreSelectedModel")?.addEventListener("click", () => {
            window.location.href = `/pages/brochure.html?lift=${encodeURIComponent(this.activeModelSlug)}#customizationStudio`;
        });

        // Floor 03: Live Material Swatches
        document.getElementById("miniStudioCats")?.addEventListener("click", (e) => {
            const tab = e.target.closest(".mini-tab");
            if (!tab) return;
            document.querySelectorAll("#miniStudioCats .mini-tab").forEach((b) => b.classList.toggle("active", b === tab));
            this.renderStudioCategory(tab.getAttribute("data-cat"));
        });
        document.getElementById("miniStudioOptions")?.addEventListener("click", async (e) => {
            const btn = e.target.closest(".swatch-chip-btn");
            if (!btn) return;
            document.querySelectorAll("#miniStudioOptions .swatch-chip-btn").forEach((b) => b.classList.toggle("active", b === btn));
            const opt = (STUDIO_MINI_OPTIONS[this.activeStudioCat] || [])[Number(btn.getAttribute("data-opt-idx"))];
            if (!opt) return;
            Object.assign(this.activeMaterialConfig, opt.apply);
            if (this.heroElevator) {
                await this.heroElevator.applyConfig(this.activeMaterialConfig);
                this.wake();
            }
        });

        // Floor 04: Exploded Mechanics Controls
        document.getElementById("engComponentPills")?.addEventListener("click", (e) => {
            const pill = e.target.closest(".compact-pill");
            if (!pill) return;
            const id = pill.getAttribute("data-eng-id");
            this.activeEngId = id;
            document.querySelectorAll("#engComponentPills .compact-pill").forEach((b) => b.classList.toggle("active", b === pill));
            this.hotTags.forEach((t) => t.classList.toggle("active", t.getAttribute("data-hot-id") === id));
            const info = ENGINEERING_COMPONENTS.find((c) => c.id === id);
            if (info) document.getElementById("engActiveDesc").textContent = `${info.name}: ${info.role}`;
            this.explodeManualOverride = true;
            this.wake();
        });
        document.getElementById("btnToggleExplode")?.addEventListener("click", () => {
            this.explodeManualOverride = this.explodeManualOverride === null ? true : !this.explodeManualOverride;
            this.wake();
        });
        document.getElementById("btnResetExplode")?.addEventListener("click", () => {
            this.explodeManualOverride = false;
            this.wake();
        });

        // Floor 05: Services / Projects Switcher
        document.getElementById("srvProjTabs")?.addEventListener("click", (e) => {
            const tab = e.target.closest(".mini-tab");
            if (!tab) return;
            document.querySelectorAll("#srvProjTabs .mini-tab").forEach((b) => b.classList.toggle("active", b === tab));
            this.renderFloor5List(tab.getAttribute("data-sp"));
        });
        document.getElementById("srvProjSelector")?.addEventListener("click", (e) => {
            const pill = e.target.closest(".compact-pill");
            if (!pill) return;
            const kind = document.querySelector("#srvProjTabs .mini-tab.active")?.getAttribute("data-sp") || "services";
            document.querySelectorAll("#srvProjSelector .compact-pill").forEach((b) => b.classList.toggle("active", b === pill));
            const item = (FLOOR5_ITEMS[kind] || [])[Number(pill.getAttribute("data-idx"))];
            if (item) document.getElementById("srvProjDetail").textContent = item.desc;
        });
        document.getElementById("btnBookFloor5Service")?.addEventListener("click", () => {
            const srvTitle = document.querySelector("#srvProjSelector .compact-pill.active")?.textContent || "Elevator Service";
            document.getElementById("hsServiceType").value = srvTitle;
            document.getElementById("hsModalTitle").textContent = `Request: ${srvTitle}`;
            document.getElementById("homeServiceModal")?.classList.add("open");
        });

        // Keyboard Accessibility (0..6, PageUp/Down)
        window.addEventListener("keydown", (e) => {
            if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
            if (e.key >= "0" && e.key <= "6") this.navigateToFloor(Number(e.key));
            else if (e.key === "PageDown") { e.preventDefault(); this.navigateToFloor(this.activeFloor + 1); }
            else if (e.key === "PageUp") { e.preventDefault(); this.navigateToFloor(this.activeFloor - 1); }
        });

        // Backend API Forms (Preserved intact!)
        document.getElementById("homeServiceForm")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const payload = {
                service_type: document.getElementById("hsServiceType").value,
                requester_name: document.getElementById("hsName").value.trim(),
                requester_email: document.getElementById("hsEmail").value.trim(),
                requester_phone: document.getElementById("hsPhone").value.trim(),
                scheduled_date: document.getElementById("hsDate").value || null,
                service_notes: document.getElementById("hsNotes").value.trim(),
            };
            try {
                const user = window.LavishAPI?.getStoredUser?.();
                if (user && user.role === "Customer") {
                    await window.LavishAPI.post("/api/customer/services", payload);
                } else {
                    await window.LavishAPI.post("/api/public/service-request", payload, { auth: false });
                }
                document.getElementById("homeServiceModal")?.classList.remove("open");
                e.target.reset();
                window.LavishUI?.toast("Service request submitted.", "success");
            } catch (err) {
                window.LavishUI?.toast(err.message || "Unable to submit service request.", "error");
            }
        });

        document.getElementById("homeQuotationForm")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const btn = document.getElementById("qSubmitBtn");
            const statusBox = document.getElementById("qFormStatus");
            btn.disabled = true;
            btn.textContent = "Submitting...";
            if (statusBox) statusBox.style.display = "none";

            const payload = {
                requester_name: document.getElementById("qFullName").value.trim(),
                requester_email: document.getElementById("qEmail").value.trim(),
                requester_phone: document.getElementById("qMobile").value.trim(),
                configuration: { ...this.activeMaterialConfig, modelSlug: this.activeModelSlug },
                requirements: {
                    company_name: document.getElementById("qCompany").value.trim(),
                    location: document.getElementById("qLocation").value.trim(),
                    floors: Number(document.getElementById("qFloors").value) || 5,
                    elevator_type: document.getElementById("qLiftType").value,
                    capacity: document.getElementById("qCapacity").value,
                    notes: document.getElementById("qNotes").value.trim(),
                },
            };
            try {
                const user = window.LavishAPI?.getStoredUser?.();
                const res = await window.LavishAPI.post("/api/public/quotations", payload, { auth: false });
                if (user && user.role === "Customer") {
                    await window.LavishAPI.post("/api/customer/quotations", { requirements: payload.requirements }).catch(() => {});
                }
                e.target.reset();
                if (statusBox) {
                    statusBox.style.display = "block";
                    statusBox.style.color = "#102A43";
                    statusBox.textContent = res.message || "Quotation request submitted!";
                }
                window.LavishUI?.toast(res.message || "Quotation submitted.", "success");
            } catch (err) {
                if (statusBox) {
                    statusBox.style.display = "block";
                    statusBox.style.color = "#C81E1E";
                    statusBox.textContent = err.message || "Submission failed.";
                }
                window.LavishUI?.toast(err.message || "Submission failed.", "error");
            } finally {
                btn.disabled = false;
                btn.textContent = "Submit Quotation";
            }
        });

        document.querySelectorAll("[data-close-modal]").forEach((b) => {
            b.addEventListener("click", () => {
                document.getElementById(b.getAttribute("data-close-modal"))?.classList.remove("open");
            });
        });
    }

    setupLifecycleObservers() {
        document.addEventListener("visibilitychange", () => {
            this.isTabHidden = document.hidden;
            if (this.isTabHidden && this.rafId) {
                cancelAnimationFrame(this.rafId);
                this.rafId = null;
            } else if (!this.isTabHidden) {
                this.wake();
            }
        });

        if (typeof ResizeObserver === "function") {
            new ResizeObserver(() => this.onResize()).observe(document.documentElement);
        } else {
            window.addEventListener("resize", () => this.onResize());
        }
    }

    checkPortalSession() {
        const user = window.LavishAPI?.getStoredUser?.();
        const navLogin = document.getElementById("navLoginBtn");
        const rolePaths = {
            Administrator: "/pages/admin/admin-dashboard.html",
            Employee: "/pages/employee/employee-dashboard.html",
            Customer: "/pages/user/user-dashboard.html",
        };
        if (user && rolePaths[user.role] && navLogin) {
            navLogin.textContent = "Dashboard";
            navLogin.href = rolePaths[user.role];
        }
    }

    onResize() {
        if (!this.renderer || !this.camera) return;
        const w = window.innerWidth;
        const h = Math.max(1, window.innerHeight);
        const aspect = w / h;
        this.camera.aspect = aspect;
        this.camera.fov = aspect < 1 ? 50 : 42;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h);
        this.evaluate3DAt(this.smoothProgress);
        this.wake();
    }

    updateProjectedHotspots() {
        if (!this.heroElevator || this.activeFloor !== 4 || !this.hotTags.length) return;
        const anchors = this.heroElevator.getEngineeringAnchors();
        const w = window.innerWidth;
        const h = window.innerHeight;
        for (const tag of this.hotTags) {
            const id = tag.getAttribute("data-hot-id");
            const anc = anchors.find((a) => a.id === id);
            if (!anc) continue;
            this.tmpVec3.copy(anc.worldPos).project(this.camera);
            if (this.tmpVec3.z > 1) {
                tag.style.opacity = "0";
                continue;
            }
            const sx = (this.tmpVec3.x * 0.5 + 0.5) * w;
            const sy = (-this.tmpVec3.y * 0.5 + 0.5) * h;
            tag.style.opacity = "1";
            tag.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
        }
    }

    getPerformanceStats() {
        return {
            qualityTier: this.qualityTier,
            pixelRatio: this.renderer?.getPixelRatio?.(),
            drawCalls: this.renderer?.info?.render?.calls,
            triangles: this.renderer?.info?.render?.triangles,
            geometries: this.renderer?.info?.memory?.geometries,
            textures: this.renderer?.info?.memory?.textures,
            activeFloor: this.activeFloor,
        };
    }

    renderLoop(now) {
        if (this.isTabHidden) {
            this.rafId = null;
            return;
        }
        const dt = Math.min((now - this.lastTime) / 1000, 0.05);
        this.lastTime = now;

        // Adaptive performance guard: downshift pixel ratio and disable backdrop blur if frames exceed 26ms repeatedly
        if (dt > 0.026 && this.qualityTier !== "LOW") {
            this.slowFrameStreak++;
            if (this.slowFrameStreak > 18) {
                this.qualityTier = this.qualityTier === "HIGH" ? "MEDIUM" : "LOW";
                this.renderer.setPixelRatio(this.qualityTier === "MEDIUM" ? 1.15 : 1.0);
                if (this.qualityTier === "LOW") {
                    document.body.classList.add("perf-no-blur");
                }
                this.slowFrameStreak = 0;
            }
        } else {
            this.slowFrameStreak = 0;
        }

        // Fast, zero-lag frame-rate-independent scroll damping
        const diff = this.targetProgress - this.smoothProgress;
        if (Math.abs(diff) > 0.00012) {
            this.smoothProgress += diff * (1 - Math.exp(-14 * dt));
            this.evaluate3DAt(this.smoothProgress);
            this.idleFrames = 0;
        } else if (Math.abs(diff) > 0) {
            this.smoothProgress = this.targetProgress;
            this.evaluate3DAt(this.smoothProgress);
        }

        if (this.skyDomeMat) this.skyDomeMat.uniforms.uTime.value = now * 0.001;
        let movingSubparts = false;
        if (this.heroElevator) {
            const beforeDoor = this.heroElevator.doorAnim;
            const beforeExp = this.heroElevator.explodedFactor;
            this.heroElevator.update(dt);
            if (Math.abs(this.heroElevator.doorAnim - beforeDoor) > 0.0005 || Math.abs(this.heroElevator.explodedFactor - beforeExp) > 0.0005) {
                movingSubparts = true;
            }
        }

        if (!this.orbitActive) {
            const k = 1 - Math.exp(-11 * dt);
            this.camera.position.lerp(this.camPos, k);
            this.controls.target.lerp(this.camTarget, k);
            this.camera.lookAt(this.controls.target);
            if (this.camera.position.distanceToSquared(this.camPos) > 0.0002) {
                movingSubparts = true;
            }
        } else if (this.controls) {
            this.controls.update();
        }

        this.updateProjectedHotspots();
        this.renderer.render(this.scene, this.camera);

        if (movingSubparts || Math.abs(diff) > 0.00012 || this.orbitActive) {
            this.idleFrames = 0;
            this.rafId = requestAnimationFrame((t) => this.renderLoop(t));
        } else {
            this.idleFrames++;
            if (this.idleFrames < 14) {
                this.rafId = requestAnimationFrame((t) => this.renderLoop(t));
            } else {
                // Sleep cleanly when 3D scene reaches steady state (0% background GPU usage!)
                this.rafId = null;
            }
        }
    }
}

function lblFloorText(fl) {
    return fl === 0 ? "Ground Floor Arrival Lobby" : `Floor 0${fl} — ${FLOOR_NAMES[fl] || ""}`;
}

document.addEventListener("DOMContentLoaded", () => {
    const exp = new LavishShowroomExperience();
    exp.init();
    window.LavishShowroom = exp;
});
