/**
 * LAVISH — Real-Time 3D Elevator GLB Controller, Configurator & Engineering Cutaway
 * Connects loaded Blender .glb elevator assemblies to every Customization Studio
 * control, dimension callout, door mechanism, ceiling fixture, COP button, and
 * exploded engineering state.
 */
import * as THREE from "three";
import { disposeObject3D } from "./glbLoader.js";

export const MODEL_SPECS = [
    {
        slug: "luxury-residential",
        name: "Luxury Residential Elevator",
        category: "Residential",
        glb: "/frontend/models/luxury-residential.glb",
        description: "Architectural home lift crafted with warm walnut veneers, champagne trim, whisper-quiet PMSM drive, and precision leveling.",
        capacity: "4 – 6 Passengers (320 – 480 kg)",
        speed: "0.4 – 1.0 m/s",
        floorsSupported: "G+1 to G+6",
        doorConfig: "Automatic Centre Opening / Swing",
        defaults: { widthMm: 1240, depthMm: 1380, heightMm: 2380, doorWidthMm: 900, doorHeightMm: 2120, floors: 4, capacity: 6, ratedLoadKg: 480 },
        specs: { Drive: "Gearless PMSM / Home Traction", Pit: "250 – 450 mm", Headroom: "2800 mm", Power: "Single / Three Phase", Acoustic: "< 48 dBA" },
    },
    {
        slug: "commercial-passenger",
        name: "Commercial Passenger Elevator",
        category: "Commercial",
        glb: "/frontend/models/commercial-passenger.glb",
        description: "High-efficiency corporate tower elevator engineered for continuous lobby traffic, brushed stainless endurance, and VVVF dispatch.",
        capacity: "8 – 16 Passengers (630 – 1200 kg)",
        speed: "1.0 – 2.5 m/s",
        floorsSupported: "G+4 to G+35",
        doorConfig: "Automatic Centre Opening",
        defaults: { widthMm: 1620, depthMm: 1500, heightMm: 2480, doorWidthMm: 1100, doorHeightMm: 2180, floors: 12, capacity: 12, ratedLoadKg: 900 },
        specs: { Drive: "Gearless VVVF Traction", Pit: "1400 mm", Headroom: "4200 mm", Dispatch: "Duplex / Triplex Group", Safety: "ARD & Dual Load Cell" },
    },
    {
        slug: "glass-panoramic",
        name: "Glass Panoramic Elevator",
        category: "Architectural",
        glb: "/frontend/models/glass-panoramic.glb",
        description: "Laminated structural glass observation cabin delivering unobstructed atrium perspectives with precision stainless framing.",
        capacity: "6 – 13 Passengers (480 – 1000 kg)",
        speed: "1.0 – 1.75 m/s",
        floorsSupported: "G+2 to G+20",
        doorConfig: "Framed Panoramic / Glass Sliding",
        defaults: { widthMm: 1480, depthMm: 1560, heightMm: 2450, doorWidthMm: 1000, doorHeightMm: 2150, floors: 8, capacity: 10, ratedLoadKg: 800 },
        specs: { Glazing: "10+10 mm Laminated Safety", Drive: "Gearless Traction", Illumination: "Perimeter Ambient LED", Hoistway: "Exposed Structural Steel" },
    },
    {
        slug: "hospital-elevator",
        name: "Hospital & Stretcher Elevator",
        category: "Healthcare",
        glb: "/frontend/models/hospital-elevator.glb",
        description: "Deep stretcher-ready healthcare cabin featuring antibacterial hairline steel walls, wide telescopic doors, and jerk-free leveling.",
        capacity: "13 – 26 Passengers / Bed (1000 – 2000 kg)",
        speed: "1.0 – 1.75 m/s",
        floorsSupported: "G+2 to G+24",
        doorConfig: "Telescopic Two-Speed Wide Opening",
        defaults: { widthMm: 1520, depthMm: 2380, heightMm: 2420, doorWidthMm: 1220, doorHeightMm: 2180, floors: 8, capacity: 16, ratedLoadKg: 1275 },
        specs: { CabinDepth: "2380 – 2600 mm Stretcher", Leveling: "+/- 2 mm", Priority: "Code Blue Bypass & ARD", Floor: "Seamless Anti-Skid" },
    },
    {
        slug: "industrial-freight",
        name: "Industrial Freight Elevator",
        category: "Industrial",
        glb: "/frontend/models/industrial-freight.glb",
        description: "Heavy-duty goods and pallet elevator constructed with reinforced checker-plate flooring, impact bumpers, and high-torque traction.",
        capacity: "1500 – 5000 kg",
        speed: "0.5 – 1.0 m/s",
        floorsSupported: "G+1 to G+12",
        doorConfig: "Heavy Bi-Parting / Side Opening",
        defaults: { widthMm: 2080, depthMm: 2420, heightMm: 2520, doorWidthMm: 1550, doorHeightMm: 2250, floors: 4, capacity: 20, ratedLoadKg: 2500 },
        specs: { Flooring: "Steel Diamond Checker Plate", Protection: "Dual-Tier Crash Bumpers", LoadControl: "Overload Load-Cell", Doors: "Reinforced Multi-Panel" },
    },
    {
        slug: "capsule-elevator",
        name: "Capsule Elevator",
        category: "Architectural",
        glb: "/frontend/models/capsule-elevator.glb",
        description: "Sculpted curved architectural capsule with chamfered champagne shrouds, radial glazing ribs, and illuminated lower crown.",
        capacity: "8 – 13 Passengers (630 – 1000 kg)",
        speed: "1.0 – 2.0 m/s",
        floorsSupported: "G+2 to G+25",
        doorConfig: "Glass Sliding / Centre Opening",
        defaults: { widthMm: 1540, depthMm: 1660, heightMm: 2500, doorWidthMm: 1000, doorHeightMm: 2160, floors: 10, capacity: 10, ratedLoadKg: 800 },
        specs: { Profile: "Curved Panoramic Capsule", Accent: "Bottom Shroud Glow Ring", Drive: "Gearless PMSM", Application: "Atrium & Facade" },
    },
    {
        slug: "hydraulic-elevator",
        name: "Hydraulic Elevator",
        category: "Low-Rise",
        glb: "/frontend/models/hydraulic-elevator.glb",
        description: "Low-headroom hydraulic system with direct telescopic cylinder drive and remote power pack for villas and heritage buildings.",
        capacity: "4 – 10 Passengers (320 – 800 kg)",
        speed: "0.3 – 0.63 m/s",
        floorsSupported: "G+1 to G+5",
        doorConfig: "Automatic Side / Swing Door",
        defaults: { widthMm: 1200, depthMm: 1320, heightMm: 2320, doorWidthMm: 880, doorHeightMm: 2080, floors: 4, capacity: 5, ratedLoadKg: 400 },
        specs: { Drive: "Submersible Hydraulic Valve", Headroom: "Low-Headroom Compact", Safety: "Rupture Valve & Manual Lower", MaxRise: "Up to 15 m / 5 Stops" },
    },
    {
        slug: "machine-room-less",
        name: "Machine Room Less (MRL) Elevator",
        category: "MRL",
        glb: "/frontend/models/machine-room-less.glb",
        description: "Space-saving hoistway-mounted flat PMSM gearless drive eliminating overhead machine rooms while maximizing roof usability.",
        capacity: "6 – 16 Passengers (480 – 1200 kg)",
        speed: "1.0 – 2.0 m/s",
        floorsSupported: "G+2 to G+28",
        doorConfig: "Automatic Centre Opening",
        defaults: { widthMm: 1560, depthMm: 1460, heightMm: 2440, doorWidthMm: 1040, doorHeightMm: 2160, floors: 14, capacity: 10, ratedLoadKg: 800 },
        specs: { Machine: "Hoistway-Mounted PMSM", Regen: "Regenerative VVVF Drive", MachineRoom: "None Required (MRL)", Compliance: "EN 81-20 / IS 14665 Concept" },
    },
];

export const ENGINEERING_COMPONENTS = [
    { id: "TractionMotor", name: "Traction Motor / Hydraulic Drive", role: "Permanent-magnet gearless motor or hydraulic cylinder providing smooth variable-frequency propulsion." },
    { id: "SuspensionRopes", name: "Suspension Ropes", role: "Multi-strand high-tensile steel traction cables rated with safety factor reserves." },
    { id: "GuideRails", name: "Guide Rails", role: "Precision-machined T-section steel rails maintaining cabin and counterweight vertical alignment." },
    { id: "Counterweight", name: "Counterweight Assembly", role: "Balanced steel frame with filler blocks offsetting cabin dead weight plus ~45% rated load." },
    { id: "CabinFrame", name: "Cabin Sling & Frame", role: "Structural steel cradle isolating passenger enclosure vibrations from hoistway mechanics." },
    { id: "DoorOperator", name: "Door Operator & Track", role: "Closed-loop DC/VVVF drive controlling synchronized cabin and landing door opening." },
    { id: "ControllerCabinet", name: "Microprocessor Controller", role: "Closed-loop VVVF inverter and safety logic supervising speed profile and floor leveling." },
    { id: "SafetyGear", name: "Progressive Safety Gear", role: "Mechanical wedge clamping system beneath the sling engaged by overspeed governor linkage." },
    { id: "OverspeedGovernor", name: "Overspeed Governor", role: "Centrifugal speed-monitoring pulley triggering safety clamping if downward speed exceeds threshold." },
    { id: "Buffers", name: "Pit Buffers", role: "Hydraulic or polyurethane energy-absorbing stops located at shaft pit base." },
    { id: "ShaftSensors", name: "Leveling & Door Sensors", role: "Magnetic zone vanes and multi-beam infrared curtain sensors preventing door closure on obstruction." },
    { id: "ARD_Unit", name: "Automatic Rescue System (ARD)", role: "Battery-backed inverter lowering/raising the cabin to the nearest floor and opening doors during mains outage." },
];

export const DEFAULT_CONFIG = {
    designName: "Gunmetal Bronze Atelier",
    modelSlug: "glass-panoramic",
    // Dimensions
    widthMm: 1480,
    depthMm: 1560,
    heightMm: 2450,
    doorWidthMm: 1000,
    doorHeightMm: 2150,
    floors: 7,
    capacity: 10,
    ratedLoadKg: 800,
    travelMeters: 21.6,
    doorDirection: "Centre",
    entranceConfig: "Single entrance",
    showDimensions: false,
    // Materials (Gunmetal Frame · Brushed Stainless Doors · Copper Bronze + Walnut + Grey Marble Interior)
    wallTarget: "All walls",
    wallLeft: "Clear glass",
    wallRight: "Clear glass",
    wallRear: "Natural walnut",
    frontFraming: "Dark brushed gunmetal",
    cornerProfiles: "Copper bronze",
    skirting: "Dark brushed gunmetal",
    decorativeStrips: "Copper bronze",
    // Flooring
    flooring: "Grey marble",
    floorBorder: "Copper bronze",
    floorTint: "",
    // Ceiling
    ceilingStyle: "Perimeter ambient lighting",
    // Lighting (Warm 3000K-3500K interior contrasting cool 5200K architectural daylight)
    lightKelvin: 3200,
    lightBrightness: 90,
    rgbEnabled: false,
    rgbColor: "#00B8D9",
    lightFloor: true,
    lightWall: true,
    lightCeiling: true,
    emergencyLight: false,
    // Doors
    doorMechanism: "Automatic centre opening",
    doorFinish: "Stainless steel",
    doorCustomColor: "",
    doorsOpen: false,
    // Handrail & Mirror
    handrailType: "Copper bronze",
    handrailPlacement: "Rear only",
    handrailHeightMm: 900,
    mirrorType: "Half-height mirror",
    // COP / LOP
    copType: "Digital touchscreen",
    copButtonShape: "Round",
    copButtonColor: "#343D46",
    copBacklightColor: "#00B8D9",
    copPanelMaterial: "Dark brushed gunmetal",
    copDisplayTech: "Arctic Cyan OLED",
    copPosition: "Front right",
    copLayout: "Standard vertical",
    // Accessories
    accInfoScreen: true,
    accVentGrille: true,
    accCabinFan: true,
    accCardReader: false,
    accArtwork: false,
    accBranding: true,
    accMusic: false,
    accAccessibilitySeat: false,
    customLogoDataUrl: "",
    // Custom Color / Material Fine Tuning
    customTarget: "None",
    customHex: "#343D46",
    customMetalness: 0.85,
    customRoughness: 0.32,
    customGloss: 0.25,
    customTexScale: 1.0,
};

export function validateConfiguration(cfg) {
    const warnings = [];
    let isConceptual = false;
    const slug = cfg.modelSlug || "luxury-residential";

    if (slug === "hydraulic-elevator" && Number(cfg.floors) > 5) {
        warnings.push("Hydraulic drive is capped at 5 stops (G+4).");
        isConceptual = true;
    }
    if (slug === "industrial-freight" && [cfg.wallLeft, cfg.wallRight, cfg.wallRear].some((w) => w.toLowerCase().includes("glass"))) {
        warnings.push("Industrial Freight series disallows glass wall panels; switched to structural finish.");
    }
    if (slug === "hospital-elevator" && Number(cfg.depthMm) < 2200) {
        warnings.push("Stretcher compliance typically requires >= 2200 mm cabin depth (Conceptual Preview).");
        isConceptual = true;
    }
    if (Number(cfg.doorWidthMm) >= Number(cfg.widthMm) - 120) {
        warnings.push("Entrance width exceeds standard jamb clearance (Conceptual Preview requiring engineering approval).");
        isConceptual = true;
    }
    if (Number(cfg.widthMm) > 2200 || Number(cfg.depthMm) > 2600 || Number(cfg.heightMm) > 2750) {
        warnings.push("Non-standard oversized dimensions marked as Conceptual Preview requiring engineering approval.");
        isConceptual = true;
    }
    return { warnings, isConceptual };
}

function kelvinToHex(k) {
    if (k <= 2750) return "#FFD6A1";
    if (k <= 3100) return "#FFE2B6";
    if (k <= 4200) return "#FFF1DF";
    if (k <= 5200) return "#F7FAFF";
    return "#E4F1FF";
}

export class Elevator3DInstance {
    constructor(glbLoader, pbrLib) {
        this.glbLoader = glbLoader;
        this.pbr = pbrLib;
        this.root = new THREE.Group();
        this.modelRoot = null;
        this.currentSlug = null;

        this.doorsOpen = true;
        this.doorAnim = 1.0;
        this.doorMechanism = "Automatic centre opening";
        this.doorWidthM = 0.9;
        this.explodedFactor = 0.0;
        this.targetExploded = 0.0;
        this.cutaway = false;

        this.materials = {};
        this.nodes = {};
        this.origPositions = new Map();
        this.explodeVectors = new Map();

        // Dynamic augmented groups
        this.dynamicCeiling = new THREE.Group();
        this.dynamicHandrails = new THREE.Group();
        this.dynamicMirror = new THREE.Group();
        this.dynamicAccessories = new THREE.Group();
        this.dynamicDimensionLines = new THREE.Group();
        this.dynamicOpposingPortal = new THREE.Group();
        this.dynamicDoorsGroup = new THREE.Group();

        // Lighting inside cabin (Warm 3000K-3500K focal cabin illumination)
        this.cabinMainLight = new THREE.PointLight(0xffe3b3, 2.1, 6.2, 1.4);
        this.cabinFloorLight = new THREE.PointLight(0xfff0d5, 0.75, 3.6, 1.6);
        this.cabinWallLight = new THREE.PointLight(0xffe5bd, 0.85, 4.2, 1.5);
        this.emergencySpot = new THREE.PointLight(0xffaa44, 0, 5.0, 1.5);

        this.copButtons = new Map();
        this.logoTexture = null;
    }

    createPbrMat(key, defaults = {}) {
        const isMetal = (defaults.metalness ?? 0.5) >= 0.7;
        const m = new THREE.MeshPhysicalMaterial({
            color: defaults.color || "#929DA8",
            metalness: defaults.metalness ?? 0.5,
            roughness: defaults.roughness ?? 0.3,
            clearcoat: defaults.clearcoat ?? 0,
            envMapIntensity: isMetal ? 0.95 : 0.75,
        });
        this.materials[key] = m;
        return m;
    }

    async loadModel(slug, onProgress) {
        const spec = MODEL_SPECS.find((m) => m.slug === slug) || MODEL_SPECS[0];
        this.currentSlug = spec.slug;

        if (this.modelRoot) {
            this.root.remove(this.modelRoot);
            disposeObject3D(this.modelRoot);
            this.modelRoot = null;
        }
        this.nodes = {};
        this.origPositions.clear();
        this.explodeVectors.clear();
        this.copButtons.clear();

        const loaded = await this.glbLoader.loadModel(spec.glb, { cache: true, onProgress });
        this.modelRoot = loaded;
        this.root.add(this.modelRoot);

        // Initialize realistic high-contrast Gunmetal / Stainless / Copper Bronze / Walnut / Grey Marble defaults
        this.materials = {
            wallLeft: this.createPbrMat("wallLeft", { color: "#A8D0E8", metalness: 0.16, roughness: 0.06 }),
            wallRight: this.createPbrMat("wallRight", { color: "#A8D0E8", metalness: 0.16, roughness: 0.06 }),
            wallRear: this.createPbrMat("wallRear", { color: "#6E4427", metalness: 0.0, roughness: 0.38 }),
            frontFraming: this.createPbrMat("frontFraming", { color: "#343D46", metalness: 0.85, roughness: 0.32 }),
            cornerProfiles: this.createPbrMat("cornerProfiles", { color: "#B87345", metalness: 0.90, roughness: 0.24 }),
            skirting: this.createPbrMat("skirting", { color: "#343D46", metalness: 0.85, roughness: 0.32 }),
            decorativeStrips: this.createPbrMat("decorativeStrips", { color: "#B87345", metalness: 0.90, roughness: 0.24 }),
            flooring: this.createPbrMat("flooring", { color: "#68707A", metalness: 0.04, roughness: 0.14, clearcoat: 0.45 }),
            floorBorder: this.createPbrMat("floorBorder", { color: "#B87345", metalness: 0.90, roughness: 0.24 }),
            door: this.createPbrMat("door", { color: "#929DA8", metalness: 0.90, roughness: 0.28 }),
            handrail: this.createPbrMat("handrail", { color: "#B87345", metalness: 0.90, roughness: 0.24 }),
            mirror: new THREE.MeshPhysicalMaterial({ color: "#C5CED6", metalness: 1.0, roughness: 0.04, envMapIntensity: 1.1 }),
            copPlate: this.createPbrMat("copPlate", { color: "#242D36", metalness: 0.85, roughness: 0.30 }),
            ledEmissive: new THREE.MeshStandardMaterial({ color: "#FFF0D5", emissive: "#FFE2B6", emissiveIntensity: 2.2, roughness: 0.18 }),
            copBacklight: new THREE.MeshStandardMaterial({ color: "#00B8D9", emissive: "#00B8D9", emissiveIntensity: 1.6, roughness: 0.2 }),
            copButtonCap: new THREE.MeshStandardMaterial({ color: "#343D46", metalness: 0.85, roughness: 0.28 }),
        };

        // Index named nodes from Blender GLB hierarchy
        this.modelRoot.traverse((obj) => {
            if (!obj.name) return;
            this.nodes[obj.name] = obj;
            this.origPositions.set(obj, obj.position.clone());
        });

        // Route meshes to dynamic customizable materials while preserving dark door edges and mechanical materials
        const assignGroupMat = (namePrefix, mat) => {
            const target = this.nodes[namePrefix];
            if (!target) return;
            target.traverse((c) => {
                if (c.isMesh && !c.name.startsWith("DoorEdge_")) c.material = mat;
            });
        };

        assignGroupMat("LeftWall", this.materials.wallLeft);
        assignGroupMat("RightWall", this.materials.wallRight);
        assignGroupMat("RearWall", this.materials.wallRear);
        assignGroupMat("FrontFraming", this.materials.frontFraming);
        assignGroupMat("Flooring", this.materials.flooring);
        assignGroupMat("FloorBorder", this.materials.floorBorder);
        assignGroupMat("COP_Plate", this.materials.copPlate);

        const doorEdgeMat = new THREE.MeshStandardMaterial({ color: "#121820", metalness: 0.80, roughness: 0.35 });
        this.modelRoot.traverse((c) => {
            if (!c.isMesh) return;
            c.castShadow = !c.name.includes("Glass") && !c.name.includes("Panel_0") && !c.name.includes("Diffuser");
            c.receiveShadow = !c.name.includes("Diffuser");
            if (c.name.startsWith("DoorEdge_")) {
                c.material = doorEdgeMat;
            } else if (c.name.startsWith("CornerProfile")) c.material = this.materials.cornerProfiles;
            else if (c.name.startsWith("Skirting")) c.material = this.materials.skirting;
            else if (c.name.startsWith("DecorativeStrip") || c.name.startsWith("CapsuleRib")) c.material = this.materials.decorativeStrips;
            else if (c.name === "LeftDoor" || c.name === "RightDoor") c.material = this.materials.door;
            else if (c.name.startsWith("CeilingDiffuser")) c.material = this.materials.ledEmissive;
            else if (c.name.startsWith("Button_")) {
                c.material = this.materials.copBacklight.clone();
                this.copButtons.set(c.name, { mesh: c, baseX: c.position.x, press: 0 });
            }
        });

        // Hide static Blender ceiling/handrail/mirror placeholders and mount dynamic swappable assemblies
        ["Ceiling", "Lighting", "Handrails", "Mirror"].forEach((k) => {
            if (this.nodes[k]) this.nodes[k].visible = false;
        });

        this.modelRoot.add(
            this.dynamicCeiling,
            this.dynamicHandrails,
            this.dynamicMirror,
            this.dynamicAccessories,
            this.dynamicDimensionLines,
            this.dynamicOpposingPortal,
            this.dynamicDoorsGroup,
            this.cabinMainLight,
            this.cabinFloorLight,
            this.cabinWallLight,
            this.emergencySpot
        );

        // Register exploded offsets for mechanical + structural nodes
        const explodeMap = {
            CabinFrame: new THREE.Vector3(0, 0.35, 0),
            CrossheadBeam: new THREE.Vector3(0, 0.85, 0),
            RoofDeck: new THREE.Vector3(0, 0.65, 0),
            DoorAssembly: new THREE.Vector3(0, 0, 1.35),
            DoorOperator: new THREE.Vector3(0, 0.68, 1.38),
            DoorOperatorMotor: new THREE.Vector3(-0.35, 0.72, 1.48),
            ControlPanel: new THREE.Vector3(0.72, 0, 0.35),
            LeftWall: new THREE.Vector3(-0.62, 0, 0),
            RightWall: new THREE.Vector3(0.62, 0, 0),
            RearWall: new THREE.Vector3(0, 0, -0.78),
            TractionMotor: new THREE.Vector3(-0.65, 1.05, 0),
            DriveSheave: new THREE.Vector3(0.35, 1.15, 0),
            Counterweight: new THREE.Vector3(0, 0.35, -1.25),
            GuideRail_Left: new THREE.Vector3(-0.95, 0, 0),
            GuideRail_Right: new THREE.Vector3(0.95, 0, 0),
            SafetyGear_L: new THREE.Vector3(-0.75, -0.58, 0),
            SafetyGear_R: new THREE.Vector3(0.75, -0.58, 0),
            OverspeedGovernor: new THREE.Vector3(-0.92, 0.92, 0.28),
            ControllerCabinet: new THREE.Vector3(1.05, 0.45, 0.32),
            ARD_Unit: new THREE.Vector3(1.05, 0.22, -0.42),
            ShaftSensorBar: new THREE.Vector3(-0.72, 0.35, 0.45),
            "PitBuffer_-0.42": new THREE.Vector3(-0.45, -0.75, 0),
            "PitBuffer_0.42": new THREE.Vector3(0.45, -0.75, 0),
            HydraulicCylinderOuter: new THREE.Vector3(-0.92, 0.2, 0),
            HydraulicPistonRam: new THREE.Vector3(-0.92, 0.95, 0),
            HydraulicPowerPack: new THREE.Vector3(-1.15, -0.15, -0.45),
        };
        Object.entries(explodeMap).forEach(([name, vec]) => {
            if (this.nodes[name]) this.explodeVectors.set(this.nodes[name], vec);
        });
        // Suspension ropes spread
        this.modelRoot.traverse((o) => {
            if (o.name && o.name.startsWith("SuspensionRope")) {
                this.explodeVectors.set(o, new THREE.Vector3(0, 0.9, 0));
            }
        });

        return spec;
    }

    async applyConfig(cfg) {
        if (!this.modelRoot) return;
        const spec = MODEL_SPECS.find((m) => m.slug === this.currentSlug) || MODEL_SPECS[0];

        // 1. Scale Cabin Dimensions proportionally to real metric spec
        const baseD = spec.defaults;
        const sx = (cfg.widthMm || baseD.widthMm) / baseD.widthMm;
        const sy = (cfg.heightMm || baseD.heightMm) / baseD.heightMm;
        const sz = (cfg.depthMm || baseD.depthMm) / baseD.depthMm;
        this.modelRoot.scale.set(sx, sy, sz);

        const wM = (cfg.widthMm || baseD.widthMm) / 1000;
        const dM = (cfg.depthMm || baseD.depthMm) / 1000;
        const hM = (cfg.heightMm || baseD.heightMm) / 1000;
        this.doorWidthM = (cfg.doorWidthMm || baseD.doorWidthMm) / 1000;
        this.doorsOpen = Boolean(cfg.doorsOpen);
        this.doorMechanism = cfg.doorMechanism || "Automatic centre opening";

        // 2. Enforce Industrial Freight safety rule (no glass walls)
        const sanitizeWall = (name) =>
            this.currentSlug === "industrial-freight" && name.toLowerCase().includes("glass")
                ? "Brushed stainless steel"
                : name;

        const pbrTasks = [
            this.pbr.applyPresetToMaterial(this.materials.wallLeft, sanitizeWall(cfg.wallLeft), this.getCustomFor(cfg, "Left wall")),
            this.pbr.applyPresetToMaterial(this.materials.wallRight, sanitizeWall(cfg.wallRight), this.getCustomFor(cfg, "Right wall")),
            this.pbr.applyPresetToMaterial(this.materials.wallRear, sanitizeWall(cfg.wallRear), this.getCustomFor(cfg, "Rear wall")),
            this.pbr.applyPresetToMaterial(this.materials.frontFraming, cfg.frontFraming, this.getCustomFor(cfg, "Front framing")),
            this.pbr.applyPresetToMaterial(this.materials.cornerProfiles, cfg.cornerProfiles),
            this.pbr.applyPresetToMaterial(this.materials.skirting, cfg.skirting),
            this.pbr.applyPresetToMaterial(this.materials.decorativeStrips, cfg.decorativeStrips),
            this.pbr.applyPresetToMaterial(this.materials.flooring, cfg.flooring, cfg.floorTint ? { hex: cfg.floorTint, textureScale: cfg.customTexScale } : null),
            this.pbr.applyPresetToMaterial(this.materials.floorBorder, cfg.floorBorder),
            this.pbr.applyPresetToMaterial(this.materials.door, cfg.doorFinish, cfg.doorCustomColor ? { hex: cfg.doorCustomColor } : null),
            this.pbr.applyPresetToMaterial(this.materials.copPlate, cfg.copPanelMaterial),
        ];
        await Promise.all(pbrTasks);

        // 3. Lighting & Emergency Mode
        const ltHex = cfg.emergencyLight
            ? "#FF9E42"
            : (cfg.rgbEnabled ? (cfg.rgbColor || "#60D9FF") : kelvinToHex(Number(cfg.lightKelvin || 3000)));
        const bright = cfg.emergencyLight ? 0.35 : (Number(cfg.lightBrightness ?? 85) / 100);

        this.materials.ledEmissive.color.set(ltHex);
        this.materials.ledEmissive.emissive.set(ltHex);
        this.materials.ledEmissive.emissiveIntensity = cfg.lightCeiling ? (0.4 + bright * 2.2) : 0.05;

        this.cabinMainLight.position.set(0, baseD.heightMm / 1000 - 0.18, 0);
        this.cabinMainLight.color.set(ltHex);
        this.cabinMainLight.intensity = cfg.lightCeiling ? (2.8 * bright) : 0.15;

        this.cabinFloorLight.position.set(0, 0.22, 0);
        this.cabinFloorLight.color.set(ltHex);
        this.cabinFloorLight.intensity = cfg.lightFloor ? (1.1 * bright) : 0;

        this.cabinWallLight.position.set(0, 1.35, baseD.depthMm / 2000 - 0.25);
        this.cabinWallLight.color.set(ltHex);
        this.cabinWallLight.intensity = cfg.lightWall ? (1.25 * bright) : 0;

        this.emergencySpot.position.set(0, baseD.heightMm / 1000 - 0.22, 0);
        this.emergencySpot.intensity = cfg.emergencyLight ? 1.8 : 0;

        // 4. Rebuild Dynamic Ceiling, Doors, Handrails, Mirror, COP styling, Accessories, Dimensions
        this.rebuildCeiling(cfg.ceilingStyle, baseD.widthMm / 1000, baseD.depthMm / 1000, baseD.heightMm / 1000);
        this.rebuildDoorMechanism(cfg, baseD);
        this.rebuildEntrancePortals(cfg, baseD);
        this.rebuildHandrails(cfg, baseD);
        this.rebuildMirror(cfg, baseD);
        this.rebuildCOPStyling(cfg, baseD);
        this.rebuildAccessories(cfg, baseD);
        this.rebuildDimensionAnnotations(cfg, wM, dM, hM, baseD);
    }

    getCustomFor(cfg, surfaceName) {
        if (cfg.customTarget === surfaceName || cfg.customTarget === "All customized surfaces") {
            return {
                hex: cfg.customHex,
                metalness: Number(cfg.customMetalness),
                roughness: Number(cfg.customRoughness),
                gloss: Number(cfg.customGloss),
                textureScale: Number(cfg.customTexScale || 1.0),
            };
        }
        return null;
    }

    clearGroup(grp) {
        while (grp.children.length) {
            const ch = grp.children[0];
            grp.remove(ch);
            disposeObject3D(ch);
        }
    }

    rebuildCeiling(style, w, d, h) {
        this.clearGroup(this.dynamicCeiling);
        const y = h - 0.05;
        const darkMat = new THREE.MeshStandardMaterial({ color: "#14171D", metalness: 0.75, roughness: 0.35 });
        const led = this.materials.ledEmissive;

        if (style === "Minimal flat LED ceiling") {
            const panel = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.024, d * 0.86), led);
            panel.position.set(0, y, 0);
            this.dynamicCeiling.add(panel);
        } else if (style === "Square recessed LED") {
            const frame = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.04, d * 0.88), darkMat);
            frame.position.set(0, y + 0.015, 0);
            const inner = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, 0.02, d * 0.68), led);
            inner.position.set(0, y - 0.008, 0);
            this.dynamicCeiling.add(frame, inner);
        } else if (style === "Circular halo lighting") {
            const r = Math.min(w, d) * 0.33;
            const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.024, 16, 48), led);
            ring.rotation.x = Math.PI / 2;
            ring.position.set(0, y, 0);
            const disc = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.68, r * 0.68, 0.02, 32), this.materials.decorativeStrips);
            disc.position.set(0, y + 0.01, 0);
            this.dynamicCeiling.add(ring, disc);
        } else if (style === "Geometric LED panels") {
            for (let ix = -1; ix <= 1; ix++) {
                for (let iz = -1; iz <= 1; iz++) {
                    const cell = new THREE.Mesh(new THREE.BoxGeometry(w * 0.24, 0.022, d * 0.24), led);
                    cell.position.set(ix * w * 0.29, y, iz * d * 0.29);
                    this.dynamicCeiling.add(cell);
                }
            }
        } else if (style === "Star-light ceiling") {
            const night = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.03, d * 0.92), darkMat);
            night.position.set(0, y + 0.01, 0);
            this.dynamicCeiling.add(night);
            for (let i = 0; i < 36; i++) {
                const px = (((i * 73) % 100) / 100 - 0.5) * w * 0.82;
                const pz = (((i * 37) % 100) / 100 - 0.5) * d * 0.82;
                const star = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), led);
                star.position.set(px, y - 0.01, pz);
                this.dynamicCeiling.add(star);
            }
        } else if (style === "Perimeter ambient lighting") {
            const center = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.04, d * 0.72), this.materials.wallRear);
            center.position.set(0, y - 0.01, 0);
            const cove = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.016, d * 0.94), led);
            cove.position.set(0, y + 0.015, 0);
            this.dynamicCeiling.add(cove, center);
        } else if (style === "Honeycomb ceiling") {
            for (let ix = -1; ix <= 1; ix++) {
                for (let iz = -1; iz <= 1; iz++) {
                    const hex = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(w, d) * 0.14, Math.min(w, d) * 0.14, 0.035, 6), led);
                    hex.position.set(ix * w * 0.27 + (iz % 2 ? 0.06 : 0), y, iz * d * 0.27);
                    this.dynamicCeiling.add(hex);
                }
            }
        } else if (style === "Mirror ceiling") {
            const mPlate = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.02, d * 0.86), this.materials.mirror);
            mPlate.position.set(0, y, 0);
            const strip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.014, 0.04), led);
            strip.position.set(0, y - 0.01, -d * 0.41);
            const strip2 = strip.clone();
            strip2.position.z = d * 0.41;
            this.dynamicCeiling.add(mPlate, strip, strip2);
        } else if (style === "Wooden slat ceiling") {
            const backing = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.016, d * 0.92), led);
            backing.position.set(0, y + 0.018, 0);
            this.dynamicCeiling.add(backing);
            for (let i = -4; i <= 4; i++) {
                const slat = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.04, d * 0.88), this.materials.wallRear);
                slat.position.set(i * (w * 0.095), y - 0.01, 0);
                this.dynamicCeiling.add(slat);
            }
        } else {
            // Luxury decorative ceiling
            const coffer = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.035, d * 0.9), this.materials.decorativeStrips);
            coffer.position.set(0, y + 0.012, 0);
            const halo = new THREE.Mesh(new THREE.TorusGeometry(Math.min(w, d) * 0.28, 0.022, 16, 42), led);
            halo.rotation.x = Math.PI / 2;
            halo.position.set(0, y - 0.014, 0);
            const diag1 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.018, 0.028), led);
            diag1.position.set(0, y - 0.01, 0);
            diag1.rotation.y = Math.PI / 4;
            const diag2 = diag1.clone();
            diag2.rotation.y = -Math.PI / 4;
            this.dynamicCeiling.add(coffer, halo, diag1, diag2);
        }
    }

    rebuildDoorMechanism(cfg, baseD) {
        this.clearGroup(this.dynamicDoorsGroup);
        const ld = this.nodes["LeftDoor"];
        const rd = this.nodes["RightDoor"];
        const useCustomLeaves = ["Four-panel centre opening", "Manual swing door", "Framed panoramic door"].includes(cfg.doorMechanism);

        if (ld) ld.visible = !useCustomLeaves;
        if (rd) rd.visible = !useCustomLeaves;

        const dw = (cfg.doorWidthMm || baseD.doorWidthMm) / 1000 / (cfg.widthMm / baseD.widthMm);
        const dh = (cfg.doorHeightMm || baseD.doorHeightMm) / 1000 / (cfg.heightMm / baseD.heightMm);
        const zFront = baseD.depthMm / 2000 + 0.032;

        if (cfg.doorMechanism === "Four-panel centre opening") {
            const panelW = dw * 0.25;
            [-1.5, -0.5, 0.5, 1.5].forEach((m, idx) => {
                const leaf = new THREE.Mesh(new THREE.BoxGeometry(panelW - 0.005, dh - 0.02, 0.032), this.materials.door);
                leaf.position.set(m * panelW, dh / 2, zFront + (idx === 0 || idx === 3 ? -0.02 : 0.015));
                leaf.userData.quadIndex = idx;
                this.dynamicDoorsGroup.add(leaf);
            });
        } else if (cfg.doorMechanism === "Manual swing door") {
            const pivot = new THREE.Group();
            pivot.position.set(-dw / 2, 0, zFront + 0.02);
            const leaf = new THREE.Mesh(new THREE.BoxGeometry(dw - 0.01, dh - 0.02, 0.042), this.materials.door);
            leaf.position.set(dw / 2, dh / 2, 0);
            const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.06), this.materials.handrail);
            handle.position.set(dw - 0.08, 1.05, 0.035);
            pivot.add(leaf, handle);
            pivot.userData.isSwing = true;
            this.dynamicDoorsGroup.add(pivot);
        } else if (cfg.doorMechanism === "Framed panoramic door") {
            const glassMat = new THREE.MeshPhysicalMaterial({ color: "#F2FAFF", roughness: 0.05, metalness: 0.08, transparent: true, opacity: 0.28, envMapIntensity: 1.6 });
            [-1, 1].forEach((side) => {
                const leafGroup = new THREE.Group();
                leafGroup.position.set(side * dw * 0.25, dh / 2, zFront);
                const pane = new THREE.Mesh(new THREE.BoxGeometry(dw * 0.44, dh - 0.14, 0.022), glassMat);
                const topRail = new THREE.Mesh(new THREE.BoxGeometry(dw * 0.49, 0.08, 0.04), this.materials.door);
                topRail.position.y = dh / 2 - 0.05;
                const botRail = topRail.clone();
                botRail.position.y = -dh / 2 + 0.05;
                leafGroup.add(pane, topRail, botRail);
                leafGroup.userData.panoramicSide = side;
                this.dynamicDoorsGroup.add(leafGroup);
            });
        }
    }

    rebuildEntrancePortals(cfg, baseD) {
        this.clearGroup(this.dynamicOpposingPortal);
        const w = baseD.widthMm / 1000;
        const d = baseD.depthMm / 1000;
        const dh = baseD.doorHeightMm / 1000;
        const dw = baseD.doorWidthMm / 1000;

        // If Opposite or Adjacent entrance selected, carve visibility / add secondary portal frame
        if (cfg.entranceConfig === "Opposite entrance") {
            const frame = new THREE.Mesh(new THREE.BoxGeometry(dw + 0.08, dh + 0.04, 0.06), this.materials.frontFraming);
            frame.position.set(0, dh / 2, -d / 2 - 0.03);
            const leaf = new THREE.Mesh(new THREE.BoxGeometry(dw - 0.02, dh - 0.02, 0.03), this.materials.door);
            leaf.position.set(0, dh / 2, -d / 2 - 0.02);
            this.dynamicOpposingPortal.add(frame, leaf);
            if (this.nodes["RearWall"]) this.nodes["RearWall"].visible = false;
        } else {
            if (this.nodes["RearWall"]) this.nodes["RearWall"].visible = true;
        }

        if (cfg.entranceConfig === "Adjacent entrance") {
            const frame = new THREE.Mesh(new THREE.BoxGeometry(0.06, dh + 0.04, dw + 0.08), this.materials.frontFraming);
            frame.position.set(-w / 2 - 0.03, dh / 2, 0);
            const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.03, dh - 0.02, dw - 0.02), this.materials.door);
            leaf.position.set(-w / 2 - 0.02, dh / 2, 0);
            this.dynamicOpposingPortal.add(frame, leaf);
            if (this.nodes["LeftWall"]) this.nodes["LeftWall"].visible = false;
        } else {
            if (this.nodes["LeftWall"] && this.currentSlug !== "capsule-elevator") {
                this.nodes["LeftWall"].visible = true;
            }
        }
    }

    rebuildHandrails(cfg, baseD) {
        this.clearGroup(this.dynamicHandrails);
        if (cfg.handrailType === "No handrail") return;

        const w = baseD.widthMm / 1000;
        const d = baseD.depthMm / 1000;
        const ry = (Number(cfg.handrailHeightMm || 900) / 1000) * (baseD.heightMm / (cfg.heightMm || baseD.heightMm));

        const railMat = this.materials.handrail;
        if (cfg.handrailType === "Round stainless steel") {
            railMat.color.set("#929DA8");
            railMat.metalness = 0.90;
            railMat.roughness = 0.28;
        } else if (cfg.handrailType === "Copper bronze" || cfg.handrailType === "Brushed gold") {
            railMat.color.set("#B87345");
            railMat.metalness = 0.90;
            railMat.roughness = 0.24;
        } else if (cfg.handrailType === "Wooden handrail") {
            railMat.color.set("#6E4427");
            railMat.metalness = 0.05;
            railMat.roughness = 0.38;
        } else if (cfg.handrailType === "Illuminated handrail") {
            railMat.color.set("#B87345");
            railMat.metalness = 0.85;
            railMat.roughness = 0.24;
        }

        const isFlat = cfg.handrailType === "Flat rectangular handrail";
        const makeBar = (len) =>
            isFlat
                ? new THREE.Mesh(new THREE.BoxGeometry(len, 0.022, 0.05), railMat)
                : new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, len, 16), railMat);

        if (cfg.handrailPlacement !== "Left & Right") {
            const rearBar = makeBar(w * 0.74);
            if (!isFlat) rearBar.rotation.z = Math.PI / 2;
            rearBar.position.set(0, ry, -d / 2 + 0.075);
            this.dynamicHandrails.add(rearBar);
            if (cfg.handrailType === "Illuminated handrail") {
                const strip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 0.008, 0.012), this.materials.ledEmissive);
                strip.position.set(0, ry - 0.02, -d / 2 + 0.075);
                this.dynamicHandrails.add(strip);
            }
        }
        if (cfg.handrailPlacement === "Left & Right" || cfg.handrailPlacement === "3-Wall wrap") {
            [-1, 1].forEach((side) => {
                const sBar = makeBar(d * 0.68);
                if (isFlat) sBar.rotation.y = Math.PI / 2;
                else sBar.rotation.x = Math.PI / 2;
                sBar.position.set(side * (w / 2 - 0.075), ry, -0.02);
                this.dynamicHandrails.add(sBar);
            });
        }
    }

    rebuildMirror(cfg, baseD) {
        this.clearGroup(this.dynamicMirror);
        if (!cfg.mirrorType || cfg.mirrorType === "None" || this.currentSlug === "capsule-elevator") {
            return;
        }
        const w = baseD.widthMm / 1000;
        const d = baseD.depthMm / 1000;
        const h = baseD.heightMm / 1000;
        const mat = this.materials.mirror;
        if (cfg.mirrorType === "Bronze mirror") mat.color.set("#B87345");
        else if (cfg.mirrorType === "Smoked mirror") mat.color.set("#4E5B68");
        else mat.color.set("#C5CED6");

        const isFull = cfg.mirrorType === "Full-height mirror";
        const mh = isFull ? h - 0.24 : h * 0.50;
        const my = isFull ? h * 0.50 : h * 0.64;

        if (cfg.mirrorType === "Side-wall mirror") {
            const pane = new THREE.Mesh(new THREE.BoxGeometry(0.012, mh, d * 0.68), mat);
            pane.position.set(-w / 2 + 0.028, my, 0);
            this.dynamicMirror.add(pane);
        } else {
            const mw = this.currentSlug === "glass-panoramic" ? w * 0.34 : (cfg.mirrorType === "Decorative mirror" ? w * 0.54 : w * 0.72);
            const pane = new THREE.Mesh(new THREE.BoxGeometry(mw, mh, 0.012), mat);
            pane.position.set(0, my, -d / 2 + 0.028);
            const frame = new THREE.Mesh(new THREE.BoxGeometry(mw + 0.032, mh + 0.032, 0.008), this.materials.decorativeStrips);
            frame.position.set(0, my, -d / 2 + 0.023);
            this.dynamicMirror.add(frame, pane);
        }
    }

    rebuildCOPStyling(cfg, baseD) {
        const cop = this.nodes["ControlPanel"];
        if (!cop) return;
        const w = baseD.widthMm / 1000;
        const d = baseD.depthMm / 1000;

        if (cfg.copPosition === "Front left") {
            cop.position.set(-w / 2 + 0.032, 1.25, d * 0.21);
            cop.rotation.y = Math.PI;
        } else if (cfg.copPosition === "Side wall") {
            cop.position.set(w / 2 - 0.032, 1.25, 0.0);
            cop.rotation.y = 0;
        } else {
            cop.position.set(w / 2 - 0.032, 1.25, d * 0.21);
            cop.rotation.y = 0;
        }

        if (cfg.copLayout && cfg.copLayout.includes("Horizontal")) {
            cop.rotation.z = Math.PI / 2;
            cop.position.y = 0.98;
        } else {
            cop.rotation.z = 0;
        }

        const backHex = cfg.copBacklightColor || "#00B8D9";
        const btnHex = cfg.copButtonColor || "#343D46";
        this.materials.copBacklight.color.set(btnHex);
        this.materials.copBacklight.emissive.set(backHex);

        this.copButtons.forEach(({ mesh }) => {
            mesh.material.color.set(btnHex);
            mesh.material.emissive.set(backHex);
            if (cfg.copButtonShape === "Square") mesh.scale.set(1.15, 1, 1.15);
            else if (cfg.copButtonShape === "Beveled oval") mesh.scale.set(1.3, 1, 0.85);
            else mesh.scale.set(1, 1, 1);
        });

        const screen = this.nodes["DigitalDisplay"];
        if (screen && screen.material) {
            screen.material.emissive.set(cfg.copType === "Digital touchscreen" ? "#00B8D9" : backHex);
            screen.scale.y = cfg.copType === "Digital touchscreen" ? 1.8 : 1.0;
        }
    }

    rebuildAccessories(cfg, baseD) {
        this.clearGroup(this.dynamicAccessories);
        const w = baseD.widthMm / 1000;
        const d = baseD.depthMm / 1000;
        const h = baseD.heightMm / 1000;

        if (cfg.accInfoScreen) {
            const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.022), new THREE.MeshStandardMaterial({ color: "#101216", metalness: 0.7, roughness: 0.2 }));
            bezel.position.set(-w * 0.24, h * 0.78, -d / 2 + 0.032);
            const lcd = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.18), new THREE.MeshBasicMaterial({ color: "#60D9FF" }));
            lcd.position.set(-w * 0.24, h * 0.78, -d / 2 + 0.045);
            this.dynamicAccessories.add(bezel, lcd);
        }

        if (cfg.accCabinFan) {
            const fanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.02, 24), new THREE.MeshStandardMaterial({ color: "#1A1D22", metalness: 0.8, roughness: 0.3 }));
            fanHub.position.set(0, h - 0.03, 0);
            this.dynamicAccessories.add(fanHub);
        }

        if (cfg.accCardReader) {
            const reader = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.11, 0.075), new THREE.MeshStandardMaterial({ color: "#0B0D10", emissive: "#60D9FF", emissiveIntensity: 0.5 }));
            reader.position.set(w / 2 - 0.022, 1.02, d * 0.35);
            this.dynamicAccessories.add(reader);
        }

        if (cfg.accArtwork) {
            const art = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.78, 0.54), new THREE.MeshStandardMaterial({ color: "#2D251C", metalness: 0.3, roughness: 0.4 }));
            art.position.set(-w / 2 + 0.025, h * 0.56, 0);
            const inlay = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.62, 0.38), new THREE.MeshStandardMaterial({ color: "#D6B47C", metalness: 0.85, roughness: 0.28 }));
            inlay.position.copy(art.position);
            this.dynamicAccessories.add(art, inlay);
        }

        if (cfg.accBranding) {
            const plaqueMat = this.logoTexture
                ? new THREE.MeshBasicMaterial({ map: this.logoTexture })
                : new THREE.MeshStandardMaterial({ color: "#D6B47C", metalness: 0.9, roughness: 0.2 });
            const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.075, 0.012), plaqueMat);
            plaque.position.set(0, h * 0.88, -d / 2 + 0.032);
            this.dynamicAccessories.add(plaque);
        }

        if (cfg.accAccessibilitySeat) {
            const seat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.035, 0.32), new THREE.MeshStandardMaterial({ color: "#241D1A", roughness: 0.45 }));
            seat.position.set(-w / 2 + 0.22, 0.48, -d * 0.22);
            this.dynamicAccessories.add(seat);
        }

        if (this.nodes["VentGrille"]) {
            this.nodes["VentGrille"].visible = Boolean(cfg.accVentGrille);
        }
    }

    rebuildDimensionAnnotations(cfg, wM, dM, hM, baseD) {
        this.clearGroup(this.dynamicDimensionLines);
        if (!cfg.showDimensions) return;

        // Draw crisp technical cyan callout lines in unscaled cabin local coords
        const w = baseD.widthMm / 1000;
        const d = baseD.depthMm / 1000;
        const h = baseD.heightMm / 1000;
        const lineMat = new THREE.LineBasicMaterial({ color: 0x60d9ff, transparent: true, opacity: 0.8 });

        const makeMeasure = (p1, p2) => {
            const geo = new THREE.BufferGeometry().setFromPoints([p1, p2]);
            return new THREE.Line(geo, lineMat);
        };

        this.dynamicDimensionLines.add(
            makeMeasure(new THREE.Vector3(-w / 2, 0.04, d / 2 + 0.28), new THREE.Vector3(w / 2, 0.04, d / 2 + 0.28)),
            makeMeasure(new THREE.Vector3(w / 2 + 0.28, 0.04, -d / 2), new THREE.Vector3(w / 2 + 0.28, 0.04, d / 2)),
            makeMeasure(new THREE.Vector3(-w / 2 - 0.26, 0, d / 2 + 0.22), new THREE.Vector3(-w / 2 - 0.26, h, d / 2 + 0.22))
        );
    }

    setCustomLogo(dataUrl) {
        if (!dataUrl) return;
        const img = new Image();
        img.onload = () => {
            if (this.logoTexture) this.logoTexture.dispose();
            this.logoTexture = new THREE.Texture(img);
            this.logoTexture.colorSpace = THREE.SRGBColorSpace;
            this.logoTexture.needsUpdate = true;
            const plaque = this.dynamicAccessories.children.find((c) => c.geometry && c.geometry.parameters?.width === 0.24);
            if (plaque) {
                plaque.material = new THREE.MeshBasicMaterial({ map: this.logoTexture });
            }
        };
        img.src = dataUrl;
    }

    setActiveFloorButton(floorIdx) {
        const mapNames = ["Button_G", "Button_01", "Button_02", "Button_03", "Button_04", "Button_05", "Button_06", "Button_07"];
        const targetName = mapNames[floorIdx] || "Button_G";
        this.copButtons.forEach((info, name) => {
            const active = name === targetName;
            info.mesh.material.emissiveIntensity = active ? 3.2 : 0.7;
            info.press = active ? 1 : 0;
        });
    }

    setCutaway(flag) {
        this.cutaway = Boolean(flag);
        if (!this.modelRoot) return;
        ["LeftWall", "RightWall", "RearWall", "FrontFraming"].forEach((k) => {
            const node = this.nodes[k];
            if (!node) return;
            node.traverse((c) => {
                if (c.isMesh && c.material) {
                    c.material.transparent = this.cutaway;
                    c.material.opacity = this.cutaway ? 0.22 : 1.0;
                    c.material.needsUpdate = true;
                }
            });
        });
    }

    setExploded(factor) {
        this.targetExploded = Math.max(0, Math.min(1, factor));
    }

    getEngineeringAnchors() {
        const anchors = [];
        if (!this.modelRoot) return anchors;
        this.modelRoot.updateMatrixWorld(true);
        for (const comp of ENGINEERING_COMPONENTS) {
            const node = this.nodes[comp.id] || this.nodes[`${comp.id}_L`] || this.nodes["PitBuffer_-0.42"];
            if (!node) continue;
            const pos = new THREE.Vector3();
            node.getWorldPosition(pos);
            anchors.push({ ...comp, worldPos: pos });
        }
        return anchors;
    }

    update(dt) {
        if (!this.modelRoot) return;

        // Smooth Door Kinematics
        const targetDoor = this.doorsOpen ? 1.0 : 0.0;
        this.doorAnim += (targetDoor - this.doorAnim) * Math.min(1, dt * 6.5);

        const dw = this.doorWidthM;
        const ld = this.nodes["LeftDoor"];
        const rd = this.nodes["RightDoor"];

        if (ld && rd && ld.visible) {
            const origL = this.origPositions.get(ld);
            const origR = this.origPositions.get(rd);
            if (this.doorMechanism === "Automatic side opening" || this.doorMechanism === "Telescopic opening") {
                ld.position.x = origL.x - this.doorAnim * dw * 0.42;
                rd.position.x = origR.x - this.doorAnim * dw * 0.92;
            } else {
                const travel = dw * 0.48 * this.doorAnim;
                ld.position.x = origL.x - travel;
                rd.position.x = origR.x + travel;
            }
        }

        // Dynamic Special Door Types
        this.dynamicDoorsGroup.children.forEach((ch) => {
            if (ch.userData.isSwing) {
                ch.rotation.y = -this.doorAnim * (Math.PI * 0.46);
            } else if (ch.userData.quadIndex !== undefined) {
                const idx = ch.userData.quadIndex;
                const base = (idx - 1.5) * (dw * 0.25);
                const dir = idx < 2 ? -1 : 1;
                const mult = idx === 1 || idx === 2 ? 0.55 : 0.32;
                ch.position.x = base + dir * dw * mult * this.doorAnim;
            } else if (ch.userData.panoramicSide) {
                ch.position.x = ch.userData.panoramicSide * (dw * 0.25 + dw * 0.46 * this.doorAnim);
            }
        });

        // Smooth Exploded Transition
        this.explodedFactor += (this.targetExploded - this.explodedFactor) * Math.min(1, dt * 5.2);
        this.explodeVectors.forEach((offset, node) => {
            const orig = this.origPositions.get(node);
            if (orig) {
                node.position.copy(orig).addScaledVector(offset, this.explodedFactor);
            }
        });

        // Subtle Physical Button Depression
        this.copButtons.forEach((info) => {
            const targetX = info.baseX + info.press * 0.005;
            info.mesh.position.x += (targetX - info.mesh.position.x) * Math.min(1, dt * 14);
        });
    }
}
