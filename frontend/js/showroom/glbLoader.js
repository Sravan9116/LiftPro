/**
 * LAVISH — Optimized GLTF/GLB Asset Loader (Draco + KTX2 + Meshopt)
 * Tracks authentic byte/item loading progress for the cinematic intro.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

export function disposeObject3D(root) {
    if (!root) return;
    root.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((m) => {
                if (!m) return;
                ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap"].forEach((k) => {
                    if (m[k] && m[k].dispose) m[k].dispose();
                });
                m.dispose();
            });
        }
    });
}

export class LavishGLBLoader {
    constructor(renderer, ktx2Loader, loadingManager) {
        this.cache = new Map();
        this.draco = new DRACOLoader(loadingManager);
        this.draco.setDecoderPath("/frontend/vendor/three/jsm/libs/draco/");
        this.draco.preload();

        this.gltf = new GLTFLoader(loadingManager);
        this.gltf.setDRACOLoader(this.draco);
        if (ktx2Loader) this.gltf.setKTX2Loader(ktx2Loader);
        this.gltf.setMeshoptDecoder(MeshoptDecoder);
        this.renderer = renderer;
    }

    async loadModel(url, { cache = false, onProgress = null, enableShadows = false } = {}) {
        if (cache && this.cache.has(url)) {
            return this.cache.get(url).clone(true);
        }
        return new Promise((resolve, reject) => {
            this.gltf.load(
                url,
                (gltf) => {
                    const scene = gltf.scene;
                    scene.traverse((child) => {
                        if (child.isMesh) {
                            child.castShadow = Boolean(enableShadows);
                            child.receiveShadow = Boolean(enableShadows);
                            if (child.material && "envMapIntensity" in child.material) {
                                child.material.envMapIntensity = 1.45;
                            }
                        }
                    });
                    if (cache) this.cache.set(url, scene);
                    resolve(cache ? scene.clone(true) : scene);
                },
                onProgress,
                reject
            );
        });
    }

    dispose() {
        for (const scene of this.cache.values()) {
            disposeObject3D(scene);
        }
        this.cache.clear();
        this.draco.dispose();
    }
}
