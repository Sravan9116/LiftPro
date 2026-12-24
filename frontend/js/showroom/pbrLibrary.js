/**
 * LAVISH — WebGL2 PBR Material & KTX2 Texture Library + Custom GLSL Shaders
 */
import * as THREE from "three";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";

export const MATERIAL_CATALOG = {
    // 20 Cabin Wall Materials + Architectural Metals
    "Mirror stainless steel": { pbr: "brushed_stainless", color: "#B8C2CC", metalness: 0.98, roughness: 0.06, clearcoat: 0.55, swatch: "#B8C2CC" },
    "Hairline stainless steel": { pbr: "brushed_stainless", color: "#9AA5B1", metalness: 0.90, roughness: 0.30, swatch: "#9AA5B1" },
    "Brushed stainless steel": { pbr: "brushed_stainless", color: "#929DA8", metalness: 0.90, roughness: 0.28, swatch: "#929DA8" },
    "Satin finish": { pbr: "brushed_stainless", color: "#A7B1BC", metalness: 0.85, roughness: 0.36, swatch: "#A7B1BC" },
    "Dark brushed gunmetal": { pbr: "gunmetal_steel", color: "#343D46", metalness: 0.85, roughness: 0.32, swatch: "#343D46" },
    "Champagne gold": { pbr: "champagne_gold", color: "#C8A670", metalness: 0.92, roughness: 0.22, swatch: "#C8A670" },
    "Rose gold": { pbr: "rose_gold", color: "#C78E82", metalness: 0.92, roughness: 0.22, swatch: "#C78E82" },
    "Titanium black": { pbr: "titanium_black", color: "#1C222A", metalness: 0.86, roughness: 0.28, swatch: "#1C222A" },
    "Copper bronze": { pbr: "copper_bronze", color: "#B87345", metalness: 0.90, roughness: 0.24, swatch: "#B87345" },
    "Natural walnut": { pbr: "walnut_wood", color: "#FFFFFF", metalness: 0.0, roughness: 0.38, swatch: "#6E4427" },
    "Oak wood": { pbr: "oak_wood", color: "#FFFFFF", metalness: 0.0, roughness: 0.44, swatch: "#B38B62" },
    "Teak wood": { pbr: "teak_wood", color: "#FFFFFF", metalness: 0.0, roughness: 0.36, swatch: "#8F5A2B" },
    "Dark ebony": { pbr: "dark_ebony", color: "#FFFFFF", metalness: 0.04, roughness: 0.32, swatch: "#241D1A" },
    "White marble": { pbr: "carrara_marble", color: "#F3F4F6", metalness: 0.0, roughness: 0.16, clearcoat: 0.35, swatch: "#EAECEF" },
    "Grey marble": { pbr: "grey_marble", color: "#FFFFFF", metalness: 0.04, roughness: 0.14, clearcoat: 0.45, swatch: "#68707A" },
    "Black marble": { pbr: "black_marquina", color: "#FFFFFF", metalness: 0.04, roughness: 0.14, clearcoat: 0.45, swatch: "#15171B" },
    "Travertine": { pbr: "travertine_stone", color: "#FFFFFF", metalness: 0.0, roughness: 0.42, swatch: "#C8B8A2" },
    "Textured architectural panels": { pbr: "textured_architectural", color: "#C8CDD2", metalness: 0.48, roughness: 0.36, swatch: "#596773" },
    "Clear glass": { color: "#A8D0E8", metalness: 0.16, roughness: 0.06, opacity: 0.24, transparent: true, swatch: "#B8DDF0" },
    "Frosted glass": { color: "#DCE4EC", metalness: 0.06, roughness: 0.34, opacity: 0.56, transparent: true, swatch: "#DCE4EC" },
    "Smoked glass": { color: "#4E5B68", metalness: 0.18, roughness: 0.09, opacity: 0.46, transparent: true, swatch: "#4E5B68" },
    "Laminated decorative glass": { pbr: "decorative_pattern", color: "#929DA8", metalness: 0.35, roughness: 0.16, opacity: 0.65, transparent: true, swatch: "#929DA8" },
    "White architectural panels": { color: "#F3F4F6", metalness: 0.02, roughness: 0.62, swatch: "#F3F4F6" },
    "Concrete grey panels": { color: "#C8CDD2", metalness: 0.04, roughness: 0.56, swatch: "#C8CDD2" },
    "Polished chrome": { pbr: "brushed_stainless", color: "#C5CED6", metalness: 0.96, roughness: 0.14, swatch: "#C5CED6" },

    // Flooring Specific Presets
    "Italian marble": { pbr: "carrara_marble", color: "#EBEDEF", metalness: 0.0, roughness: 0.14, clearcoat: 0.4, swatch: "#EBEDEF" },
    "White Carrara marble": { pbr: "carrara_marble", color: "#F3F4F6", metalness: 0.0, roughness: 0.14, clearcoat: 0.4, swatch: "#F3F4F6" },
    "Black granite": { pbr: "italian_granite", color: "#2A2E35", metalness: 0.08, roughness: 0.20, clearcoat: 0.35, swatch: "#252930" },
    "Grey granite": { pbr: "grey_granite", color: "#FFFFFF", metalness: 0.05, roughness: 0.28, swatch: "#70747B" },
    "Natural stone": { pbr: "travertine_stone", color: "#FFFFFF", metalness: 0.0, roughness: 0.44, swatch: "#BAAB94" },
    "Wooden flooring": { pbr: "oak_wood", color: "#FFFFFF", metalness: 0.0, roughness: 0.46, swatch: "#9A724C" },
    "Anti-skid flooring": { pbr: "grey_granite", color: "#4D535E", metalness: 0.02, roughness: 0.84, swatch: "#4B515B" },
    "Vinyl flooring": { color: "#343D46", metalness: 0.0, roughness: 0.58, swatch: "#343D46" },
    "Industrial checker plate": { pbr: "checker_plate", color: "#FFFFFF", metalness: 0.86, roughness: 0.42, swatch: "#585E68" },
    "Custom decorative patterns": { pbr: "decorative_pattern", color: "#FFFFFF", metalness: 0.55, roughness: 0.26, swatch: "#4E412D" },

    // Door / Trim / Frame Specific Aliases
    "Stainless steel": { pbr: "brushed_stainless", color: "#929DA8", metalness: 0.90, roughness: 0.28, swatch: "#929DA8" },
    "Matte black": { color: "#121820", metalness: 0.35, roughness: 0.62, swatch: "#121820" },
    "Mirror finish": { color: "#BCC5CE", metalness: 0.98, roughness: 0.05, clearcoat: 0.6, swatch: "#BCC5CE" },
    "Wood finish": { pbr: "walnut_wood", color: "#FFFFFF", metalness: 0.0, roughness: 0.38, swatch: "#6E4427" },
    "Transparent glass": { color: "#A8D0E8", metalness: 0.16, roughness: 0.06, opacity: 0.24, transparent: true, swatch: "#B8DDF0" },
};

export const RAL_SWATCHES = [
    { code: "RAL 9005", name: "Jet Black", hex: "#0E0F12" },
    { code: "RAL 7016", name: "Anthracite Grey", hex: "#383E42" },
    { code: "RAL 9010", name: "Pure White", hex: "#F1EFEA" },
    { code: "RAL 1036", name: "Pearl Gold", hex: "#967B48" },
    { code: "RAL 8019", name: "Grey Brown", hex: "#403A36" },
    { code: "RAL 7035", name: "Light Grey", hex: "#C5C7C4" },
    { code: "RAL 5008", name: "Grey Blue", hex: "#2B3A46" },
    { code: "RAL 3005", name: "Wine Red", hex: "#5E2129" },
];

const METALLIC_PBR_SETS = new Set([
    "brushed_stainless",
    "champagne_gold",
    "checker_plate",
    "copper_bronze",
    "decorative_pattern",
    "gunmetal_steel",
    "rose_gold",
    "textured_architectural",
    "titanium_black",
]);

export class PBRLibrary {
    constructor(renderer, loadingManager) {
        this.renderer = renderer;
        this.ktx2 = new KTX2Loader(loadingManager);
        this.ktx2.setTranscoderPath("/frontend/vendor/three/jsm/libs/basis/");
        this.ktx2.detectSupport(renderer);
        this.textureCache = new Map();
        this.pendingLoads = new Map();
    }

    async loadKtx2Set(prefix) {
        if (!prefix) return null;
        if (this.textureCache.has(prefix)) return this.textureCache.get(prefix);
        if (this.pendingLoads.has(prefix)) return this.pendingLoads.get(prefix);

        const loadOne = (suffix, isSrgb) =>
            new Promise((resolve) => {
                this.ktx2.load(
                    `/frontend/textures/pbr/${prefix}_${suffix}.ktx2`,
                    (tex) => {
                        tex.wrapS = THREE.RepeatWrapping;
                        tex.wrapT = THREE.RepeatWrapping;
                        tex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
                        tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
                        resolve(tex);
                    },
                    undefined,
                    () => resolve(null)
                );
            });

        const promise = Promise.all([
            loadOne("albedo", true),
            loadOne("normal", false),
            loadOne("roughness", false),
            loadOne("ao", false),
            METALLIC_PBR_SETS.has(prefix) ? loadOne("metallic", false) : Promise.resolve(null),
        ]).then(([map, normalMap, roughnessMap, aoMap, metalnessMap]) => {
            const set = { map, normalMap, roughnessMap, aoMap, metalnessMap };
            this.textureCache.set(prefix, set);
            return set;
        });

        this.pendingLoads.set(prefix, promise);
        return promise;
    }

    async applyPresetToMaterial(mat, presetName, custom = null) {
        const spec = MATERIAL_CATALOG[presetName] || MATERIAL_CATALOG["Brushed stainless steel"];
        mat.color.set(custom && custom.hex ? custom.hex : (spec.color || "#FFFFFF"));
        mat.metalness = custom && custom.metalness !== undefined ? custom.metalness : (spec.metalness ?? 0.5);
        mat.roughness = custom && custom.roughness !== undefined ? custom.roughness : (spec.roughness ?? 0.35);

        if ("clearcoat" in mat) {
            mat.clearcoat = custom && custom.gloss !== undefined ? custom.gloss : (spec.clearcoat ?? 0);
            mat.clearcoatRoughness = 0.08;
        }
        if ("transmission" in mat) {
            mat.transmission = spec.transmission ?? 0;
            mat.ior = spec.ior ?? 1.5;
        }
        mat.transparent = Boolean(spec.transparent);
        mat.opacity = spec.opacity ?? 1.0;

        if (spec.pbr) {
            const texSet = await this.loadKtx2Set(spec.pbr);
            if (texSet) {
                const scale = custom && custom.textureScale ? Number(custom.textureScale) : 1.0;
                const attach = (t) => {
                    if (!t) return null;
                    t.repeat.set(scale, scale);
                    return t;
                };
                mat.map = attach(texSet.map);
                mat.normalMap = attach(texSet.normalMap);
                mat.roughnessMap = attach(texSet.roughnessMap);
                mat.aoMap = attach(texSet.aoMap);
                mat.metalnessMap = attach(texSet.metalnessMap);
            }
        } else {
            mat.map = null;
            mat.normalMap = null;
            mat.roughnessMap = null;
            mat.aoMap = null;
            mat.metalnessMap = null;
        }
        mat.needsUpdate = true;
    }

    dispose() {
        for (const set of this.textureCache.values()) {
            Object.values(set).forEach((t) => t && t.dispose());
        }
        this.textureCache.clear();
        this.ktx2.dispose();
    }
}

/**
 * Custom GLSL Bright Daylight Skyscraper Horizon Dome Shader (Floor 06)
 */
export function createRooftopSkyMaterial() {
    return new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
            uTime: { value: 0 },
            uTopColor: { value: new THREE.Color("#5E84AD") },
            uHorizonColor: { value: new THREE.Color("#C8D4DF") },
            uBottomColor: { value: new THREE.Color("#242D36") },
            uGlowColor: { value: new THREE.Color("#B87345") },
        },
        vertexShader: `
            varying vec3 vWorldPos;
            void main() {
                vec4 wp = modelMatrix * vec4(position, 1.0);
                vWorldPos = wp.xyz;
                gl_Position = projectionMatrix * viewMatrix * wp;
            }
        `,
        fragmentShader: `
            uniform float uTime;
            uniform vec3 uTopColor;
            uniform vec3 uHorizonColor;
            uniform vec3 uBottomColor;
            uniform vec3 uGlowColor;
            varying vec3 vWorldPos;
            void main() {
                vec3 dir = normalize(vWorldPos);
                float h = dir.y;
                vec3 col = mix(uBottomColor, uHorizonColor, smoothstep(-0.22, 0.08, h));
                col = mix(col, uTopColor, smoothstep(0.08, 0.68, h));
                float horizonGlow = exp(-abs(h - 0.015) * 30.0) * (0.10 + 0.02 * sin(uTime * 0.3 + dir.x * 4.0));
                col += uGlowColor * horizonGlow;
                gl_FragColor = vec4(col, 1.0);
            }
        `,
    });
}
