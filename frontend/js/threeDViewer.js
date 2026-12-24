/**
 * LAVISH Architectural 3D Elevator Cabin, Procedural PBR Textures & GLTF Viewer
 * Renders a 12-component elevator assembly with real-time material, ceiling,
 * door-mechanism, COP, lighting, handrail, and capacity updates.
 */
(function (global) {
    function makeProceduralTexture(kind, opts = {}) {
        const c = document.createElement("canvas");
        c.width = 256;
        c.height = 256;
        const ctx = c.getContext("2d");

        if (kind === "brushed") {
            ctx.fillStyle = opts.base || "#cbd5e1";
            ctx.fillRect(0, 0, 256, 256);
            for (let y = 0; y < 256; y++) {
                const v = (Math.random() - 0.5) * 28;
                ctx.fillStyle = v > 0 ? `rgba(255,255,255,${v / 255})` : `rgba(0,0,0,${-v / 255})`;
                ctx.fillRect(0, y, 256, 1);
            }
        } else if (kind === "wood") {
            ctx.fillStyle = "#5c3a21";
            ctx.fillRect(0, 0, 256, 256);
            for (let x = 0; x < 256; x += 3) {
                const shade = Math.sin(x * 0.14) * 14 + (Math.random() - 0.5) * 10;
                ctx.fillStyle = shade > 0 ? "rgba(255,215,175,0.08)" : "rgba(20,10,5,0.16)";
                ctx.fillRect(x, 0, 2, 256);
            }
        } else if (kind === "marble") {
            ctx.fillStyle = opts.base || "#ece8df";
            ctx.fillRect(0, 0, 256, 256);
            ctx.strokeStyle = opts.vein || "rgba(120,113,108,0.28)";
            for (let i = 0; i < 16; i++) {
                ctx.lineWidth = 0.8 + Math.random() * 1.8;
                ctx.beginPath();
                let x = Math.random() * 256;
                let y = 0;
                ctx.moveTo(x, y);
                while (y < 256) {
                    y += 18;
                    x += (Math.random() - 0.45) * 22;
                    ctx.lineTo(x, y);
                }
                ctx.stroke();
            }
        } else if (kind === "granite") {
            ctx.fillStyle = opts.base || "#2b3340";
            ctx.fillRect(0, 0, 256, 256);
            for (let i = 0; i < 1600; i++) {
                const x = Math.random() * 256;
                const y = Math.random() * 256;
                const s = 1 + Math.random() * 2;
                ctx.fillStyle = Math.random() > 0.5 ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.28)";
                ctx.fillRect(x, y, s, s);
            }
        } else if (kind === "pattern") {
            ctx.fillStyle = "#1d2433";
            ctx.fillRect(0, 0, 256, 256);
            ctx.strokeStyle = "rgba(212,175,55,0.45)";
            ctx.lineWidth = 1.5;
            for (let i = -256; i < 512; i += 32) {
                ctx.beginPath();
                ctx.moveTo(i, 0);
                ctx.lineTo(i + 256, 256);
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(i + 256, 0);
                ctx.lineTo(i, 256);
                ctx.stroke();
            }
        }

        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        return tex;
    }

    function createStudioViewer(canvasId, options = {}) {
        const canvas = document.getElementById(canvasId);
        if (!canvas || typeof THREE === "undefined") return null;

        let renderer;
        try {
            renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
        } catch {
            return null;
        }

        const box = canvas.parentElement;
        const width = box ? (box.clientWidth || 640) : 640;
        const height = box ? (box.clientHeight || 480) : 480;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.18;

        const scene = new THREE.Scene();

        // Procedural studio reflection environment for metallic/mirror finishes
        if (typeof THREE.PMREMGenerator === "function") {
            const pmrem = new THREE.PMREMGenerator(renderer);
            const envScene = new THREE.Scene();
            envScene.background = new THREE.Color(0x322b26);
            const panelA = new THREE.Mesh(
                new THREE.PlaneGeometry(14, 14),
                new THREE.MeshBasicMaterial({ color: 0xfff3d6, side: THREE.DoubleSide })
            );
            panelA.position.set(0, 7, 0);
            panelA.rotation.x = Math.PI / 2;
            envScene.add(panelA);
            const panelB = new THREE.Mesh(
                new THREE.PlaneGeometry(10, 8),
                new THREE.MeshBasicMaterial({ color: 0xffebd7, side: THREE.DoubleSide })
            );
            panelB.position.set(-7, 2, 0);
            panelB.rotation.y = Math.PI / 2;
            envScene.add(panelB);
            scene.environment = pmrem.fromScene(envScene, 0.04).texture;
            pmrem.dispose();
        }

        const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
        camera.position.set(options.camX || 3.85, options.camY || 2.15, options.camZ || 4.85);

        let controls = null;
        if (typeof THREE.OrbitControls === "function") {
            controls = new THREE.OrbitControls(camera, canvas);
            controls.enableDamping = true;
            controls.dampingFactor = 0.06;
            controls.target.set(0, 1.35, 0);
            controls.minDistance = 1.8;
            controls.maxDistance = 10.5;
            controls.maxPolarAngle = Math.PI * 0.54;
        }

        // Lighting
        const hemi = new THREE.HemisphereLight(0xf1f5f9, 0x0b0e14, 0.65);
        scene.add(hemi);

        const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.4);
        keyLight.position.set(5, 8, 6);
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(1024, 1024);
        scene.add(keyLight);

        const fillLight = new THREE.DirectionalLight(0xffebd7, 0.45);
        fillLight.position.set(-6, 4, -4);
        scene.add(fillLight);

        const cabinLight = new THREE.PointLight(0xffdca8, 2.0, 7.5);
        cabinLight.position.set(0, 2.42, 0);
        cabinLight.castShadow = true;
        scene.add(cabinLight);

        // Textures Cache
        const texBrushed = makeProceduralTexture("brushed", { base: "#cbd5e1" });
        const texGold = makeProceduralTexture("brushed", { base: "#d4af37" });
        const texRoseGold = makeProceduralTexture("brushed", { base: "#d89a8c" });
        const texWood = makeProceduralTexture("wood");
        const texMarble = makeProceduralTexture("marble", { base: "#efece4", vein: "rgba(100,95,88,0.3)" });
        const texGranite = makeProceduralTexture("granite", { base: "#2c3340" });
        const texPattern = makeProceduralTexture("pattern");

        // Studio Floor Plinth
        const plinth = new THREE.Mesh(
            new THREE.CylinderGeometry(2.9, 3.1, 0.14, 56),
            new THREE.MeshStandardMaterial({ color: 0x0d121d, metalness: 0.78, roughness: 0.32 })
        );
        plinth.position.y = -0.07;
        plinth.receiveShadow = true;
        scene.add(plinth);

        const plinthRing = new THREE.Mesh(
            new THREE.TorusGeometry(2.92, 0.02, 12, 64),
            new THREE.MeshStandardMaterial({ color: 0xdcb280, metalness: 0.9, roughness: 0.2 })
        );
        plinthRing.rotation.x = Math.PI / 2;
        plinthRing.position.y = 0.01;
        scene.add(plinthRing);

        // Dynamic Materials
        const matExterior = new THREE.MeshStandardMaterial({ map: texBrushed, color: 0xffffff, metalness: 0.88, roughness: 0.26 });
        const matInterior = new THREE.MeshStandardMaterial({ map: texWood, color: 0xffffff, metalness: 0.15, roughness: 0.45 });
        const matFloor = new THREE.MeshStandardMaterial({ map: texMarble, color: 0xffffff, metalness: 0.12, roughness: 0.22 });
        const matCeilingEmissive = new THREE.MeshStandardMaterial({ color: 0xfff5dc, emissive: 0xffdca8, emissiveIntensity: 0.8 });
        const matRail = new THREE.MeshStandardMaterial({ color: 0xdcb280, metalness: 0.92, roughness: 0.18 });
        const matDoor = new THREE.MeshStandardMaterial({ map: texBrushed, color: 0xffffff, metalness: 0.9, roughness: 0.22 });
        const matFrame = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.82, roughness: 0.3 });
        const matTrim = new THREE.MeshStandardMaterial({ color: 0xdcb280, metalness: 0.92, roughness: 0.2 });

        const cabinGroup = new THREE.Group();
        scene.add(cabinGroup);
        let gltfModelGroup = null;

        // 1. Structural Chassis & Sling Frame
        const baseFrame = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.12, 2.34), matFrame);
        baseFrame.position.y = 0.06;
        baseFrame.castShadow = true;
        cabinGroup.add(baseFrame);

        const crosshead = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.16, 0.28), matFrame);
        crosshead.position.set(0, 2.86, 0);
        cabinGroup.add(crosshead);

        [-1.24, 1.24].forEach((sx) => {
            const upright = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.85, 0.16), matFrame);
            upright.position.set(sx, 1.45, 0);
            cabinGroup.add(upright);
        });

        // 2. Floor Tile + Metallic Perimeter Border
        const floorTile = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.04, 2.04), matFloor);
        floorTile.position.y = 0.13;
        floorTile.receiveShadow = true;
        cabinGroup.add(floorTile);

        const floorBorder = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.03, 2.16), matTrim);
        floorBorder.position.y = 0.12;
        cabinGroup.add(floorBorder);

        // 3. Multi-Panel Interior Walls + Reveal Strips
        const rearPanelW = 0.68;
        [-0.72, 0, 0.72].forEach((px) => {
            const p = new THREE.Mesh(new THREE.BoxGeometry(rearPanelW, 2.46, 0.07), matInterior);
            p.position.set(px, 1.38, -1.04);
            p.castShadow = true;
            p.receiveShadow = true;
            cabinGroup.add(p);
        });
        [-0.36, 0.36].forEach((rx) => {
            const strip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 2.46, 0.085), matTrim);
            strip.position.set(rx, 1.38, -1.04);
            cabinGroup.add(strip);
        });

        const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.46, 2.08), matInterior);
        leftWall.position.set(-1.09, 1.38, 0);
        leftWall.receiveShadow = true;
        cabinGroup.add(leftWall);

        const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.46, 2.08), matInterior);
        rightWall.position.set(1.09, 1.38, 0);
        rightWall.receiveShadow = true;
        cabinGroup.add(rightWall);

        // 4. Exterior Cladding & Corner Pillars
        [[-1.16, 1.06], [1.16, 1.06], [-1.16, -1.09], [1.16, -1.09]].forEach(([px, pz]) => {
            const col = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.66, 0.14), matExterior);
            col.position.set(px, 1.38, pz);
            col.castShadow = true;
            cabinGroup.add(col);
        });

        const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.14, 2.3), matExterior);
        roofSlab.position.y = 2.68;
        cabinGroup.add(roofSlab);

        // 5. Swappable 3D Ceiling Fixtures
        const ceilingGroup = new THREE.Group();
        ceilingGroup.position.y = 2.58;
        cabinGroup.add(ceilingGroup);

        function buildCeiling(style) {
            while (ceilingGroup.children.length) ceilingGroup.remove(ceilingGroup.children[0]);
            if (style === "Circular Lighting") {
                const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.045, 16, 48), matCeilingEmissive);
                ring.rotation.x = Math.PI / 2;
                ceilingGroup.add(ring);
                const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 32), matCeilingEmissive);
                ceilingGroup.add(inner);
            } else if (style === "Square Lighting") {
                const outer = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.04, 1.55), matFrame);
                ceilingGroup.add(outer);
                const glow = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.05, 1.35), matCeilingEmissive);
                ceilingGroup.add(glow);
            } else if (style === "Premium Geometric Ceiling") {
                for (let x = -0.55; x <= 0.55; x += 0.55) {
                    for (let z = -0.55; z <= 0.55; z += 0.55) {
                        const cell = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.42), matCeilingEmissive);
                        cell.position.set(x, 0, z);
                        ceilingGroup.add(cell);
                    }
                }
            } else if (style === "Indirect Lighting") {
                const island = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.05, 1.35), matExterior);
                island.position.y = -0.02;
                ceilingGroup.add(island);
                const glow = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.03, 1.78), matCeilingEmissive);
                glow.position.y = 0.01;
                ceilingGroup.add(glow);
            } else {
                // Modern LED Ceiling
                const bar1 = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.035, 0.14), matCeilingEmissive);
                bar1.position.z = -0.55;
                const bar2 = bar1.clone();
                bar2.position.z = 0.55;
                const center = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.03, 0.65), matCeilingEmissive);
                ceilingGroup.add(bar1, bar2, center);
            }
        }
        buildCeiling("Modern LED Ceiling");

        // 6. Handrails with Stand-Off Brackets
        const rearRail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.82, 16), matRail);
        rearRail.rotation.z = Math.PI / 2;
        rearRail.position.set(0, 0.96, -0.92);
        cabinGroup.add(rearRail);
        [-0.7, 0.7].forEach((bx) => {
            const br = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 10), matRail);
            br.rotation.x = Math.PI / 2;
            br.position.set(bx, 0.96, -0.97);
            cabinGroup.add(br);
        });

        const leftRail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.56, 16), matRail);
        leftRail.rotation.x = Math.PI / 2;
        leftRail.position.set(-0.97, 0.96, -0.05);
        cabinGroup.add(leftRail);

        // 7. Car Operating Panel (COP) + Digital Floor Indicator
        const copMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.2 });
        const copPlate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.28, 0.24), copMat);
        copPlate.position.set(1.03, 1.28, 0.58);
        cabinGroup.add(copPlate);

        const copScreenMat = new THREE.MeshStandardMaterial({ color: 0x0b0e14, emissive: 0xe96b13, emissiveIntensity: 0.65 });
        const copScreen = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.32, 0.16), copScreenMat);
        copScreen.position.set(1.025, 1.66, 0.58);
        cabinGroup.add(copScreen);

        // Illuminated tactile button grid on COP
        for (let row = 0; row < 4; row++) {
            for (let col = 0; col < 2; col++) {
                const btn = new THREE.Mesh(
                    new THREE.BoxGeometry(0.038, 0.04, 0.04),
                    new THREE.MeshStandardMaterial({ color: 0xdcb280, emissive: 0xdcb280, emissiveIntensity: 0.75 })
                );
                btn.position.set(1.025, 1.05 + row * 0.1, 0.53 + col * 0.1);
                cabinGroup.add(btn);
            }
        }

        // 8. Transom & Door Frame + Digital Floor Indicator
        const transom = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.24, 0.18), matExterior);
        transom.position.set(0, 2.54, 1.06);
        cabinGroup.add(transom);

        const indCanvas = document.createElement("canvas");
        indCanvas.width = 160;
        indCanvas.height = 64;
        const indCtx = indCanvas.getContext("2d");
        const indTex = new THREE.CanvasTexture(indCanvas);
        function drawFloorBadge(fl = "05", dir = "▲") {
            indCtx.fillStyle = "#080b10";
            indCtx.fillRect(0, 0, 160, 64);
            indCtx.strokeStyle = "#d4af37";
            indCtx.lineWidth = 3;
            indCtx.strokeRect(2, 2, 156, 60);
            indCtx.fillStyle = "#ebd17c";
            indCtx.font = "bold 30px Arial";
            indCtx.textAlign = "center";
            indCtx.textBaseline = "middle";
            indCtx.fillText(`${dir}  ${fl}`, 80, 34);
            indTex.needsUpdate = true;
        }
        drawFloorBadge("05", "▲");

        const transomDisplay = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.18), new THREE.MeshBasicMaterial({ map: indTex }));
        transomDisplay.position.set(0, 2.54, 1.155);
        cabinGroup.add(transomDisplay);

        // 9. Bi-parting / Side-Opening Doors
        const doorLeft = new THREE.Mesh(new THREE.BoxGeometry(1.03, 2.38, 0.055), matDoor);
        doorLeft.position.set(-0.515, 1.33, 1.03);
        doorLeft.castShadow = true;
        cabinGroup.add(doorLeft);

        const doorRight = new THREE.Mesh(new THREE.BoxGeometry(1.03, 2.38, 0.055), matDoor);
        doorRight.position.set(0.515, 1.33, 1.03);
        doorRight.castShadow = true;
        cabinGroup.add(doorRight);

        let doorsOpen = true;
        let doorFactor = 0.8;
        let doorMode = "Centre Opening";

        function applyConfig(cfg) {
            if (!cfg) return;

            // Wall finish
            const wall = cfg.wall || cfg.interior || "Wood Finish";
            matInterior.map = null;
            matInterior.transparent = false;
            matInterior.opacity = 1;
            if (wall === "Stainless Steel" || wall === "Brushed Stainless Steel" || wall === "Hairline Finish") {
                matInterior.map = texBrushed;
                matInterior.color.setHex(wall === "Hairline Finish" ? 0xdbe2ea : 0xffffff);
                matInterior.metalness = 0.88;
                matInterior.roughness = wall === "Hairline Finish" ? 0.34 : 0.24;
            } else if (wall === "Mirror Finish") {
                matInterior.color.setHex(0xe2e8f0);
                matInterior.metalness = 0.99;
                matInterior.roughness = 0.04;
            } else if (wall === "Gold Finish") {
                matInterior.map = texGold;
                matInterior.color.setHex(0xffffff);
                matInterior.metalness = 0.92;
                matInterior.roughness = 0.2;
            } else if (wall === "Rose-Gold Finish") {
                matInterior.map = texRoseGold;
                matInterior.color.setHex(0xffffff);
                matInterior.metalness = 0.9;
                matInterior.roughness = 0.22;
            } else if (wall === "Glass Panels" || wall === "Glass Finish") {
                matInterior.color.setHex(0xffebd7);
                matInterior.metalness = 0.12;
                matInterior.roughness = 0.06;
                matInterior.transparent = true;
                matInterior.opacity = 0.28;
            } else if (wall === "Custom Decorative Patterns") {
                matInterior.map = texPattern;
                matInterior.color.setHex(0xffffff);
                matInterior.metalness = 0.6;
                matInterior.roughness = 0.32;
            } else {
                // Wood Finish / Decorative Laminate / Premium Stone
                matInterior.map = wall.includes("Stone") ? texMarble : texWood;
                matInterior.color.setHex(wall.includes("Laminate") ? 0xd6bfa9 : 0xffffff);
                matInterior.metalness = 0.12;
                matInterior.roughness = 0.48;
            }
            matInterior.needsUpdate = true;

            // Exterior cladding
            const ext = cfg.exterior || "Stainless Steel";
            matExterior.map = texBrushed;
            if (ext === "Matte Black") {
                matExterior.map = null;
                matExterior.color.setHex(0x181b22);
                matExterior.metalness = 0.45;
                matExterior.roughness = 0.64;
            } else if (ext === "Champagne Gold") {
                matExterior.map = texGold;
                matExterior.color.setHex(0xffffff);
                matExterior.metalness = 0.92;
                matExterior.roughness = 0.2;
            } else if (ext === "Brushed Silver") {
                matExterior.color.setHex(0x94a3b8);
                matExterior.metalness = 0.86;
                matExterior.roughness = 0.32;
            } else if (ext === "Custom Bronze") {
                matExterior.color.setHex(0xa8764a);
                matExterior.metalness = 0.82;
                matExterior.roughness = 0.3;
            } else {
                matExterior.color.setHex(0xffffff);
                matExterior.metalness = 0.88;
                matExterior.roughness = 0.24;
            }
            matExterior.needsUpdate = true;

            // Flooring
            const fl = cfg.flooring || "Marble";
            matFloor.map = null;
            if (fl === "Granite" || fl === "Anti-Slip Flooring") {
                matFloor.map = texGranite;
                matFloor.color.setHex(fl === "Anti-Slip Flooring" ? 0x475569 : 0xffffff);
                matFloor.roughness = fl === "Anti-Slip Flooring" ? 0.82 : 0.35;
            } else if (fl === "Wooden Finish") {
                matFloor.map = texWood;
                matFloor.color.setHex(0xffffff);
                matFloor.roughness = 0.5;
            } else if (fl === "Vinyl") {
                matFloor.color.setHex(0x3f4756);
                matFloor.roughness = 0.65;
            } else {
                matFloor.map = texMarble;
                matFloor.color.setHex(fl === "Custom Flooring" ? 0xdad3c5 : 0xffffff);
                matFloor.roughness = 0.18;
            }
            matFloor.needsUpdate = true;

            // Ceiling
            if (cfg.ceiling) buildCeiling(cfg.ceiling);

            // Lighting
            const lt = cfg.lighting || "Warm White";
            if (lt.includes("Cool")) {
                cabinLight.color.setHex(0xe0f2fe);
                cabinLight.intensity = 2.15;
                matCeilingEmissive.emissive.setHex(0xbae6fd);
            } else if (lt.includes("Neutral")) {
                cabinLight.color.setHex(0xf8fafc);
                cabinLight.intensity = 2.05;
                matCeilingEmissive.emissive.setHex(0xf1f5f9);
            } else if (lt.includes("Indirect")) {
                cabinLight.color.setHex(0xfde68a);
                cabinLight.intensity = 1.55;
                matCeilingEmissive.emissive.setHex(0xdcb280);
            } else {
                cabinLight.color.setHex(0xffdca8);
                cabinLight.intensity = 2.0;
                matCeilingEmissive.emissive.setHex(0xffdca8);
            }

            // Doors (mechanism + finish)
            if (cfg.doorType) doorMode = cfg.doorType;
            const df = cfg.doorFinish || ext;
            matDoor.transparent = false;
            matDoor.opacity = 1;
            if (df === "Glass Doors") {
                matDoor.map = null;
                matDoor.color.setHex(0xffebd7);
                matDoor.metalness = 0.12;
                matDoor.roughness = 0.06;
                matDoor.transparent = true;
                matDoor.opacity = 0.35;
            } else if (df === "Champagne Gold") {
                matDoor.map = texGold;
                matDoor.color.setHex(0xffffff);
                matDoor.metalness = 0.92;
                matDoor.roughness = 0.2;
            } else if (df === "Matte Black") {
                matDoor.map = null;
                matDoor.color.setHex(0x181b22);
                matDoor.metalness = 0.45;
                matDoor.roughness = 0.62;
            } else {
                matDoor.map = texBrushed;
                matDoor.color.setHex(0xffffff);
                matDoor.metalness = 0.9;
                matDoor.roughness = 0.22;
            }
            matDoor.needsUpdate = true;

            // Control Panel (COP)
            if (cfg.controlPanel === "Touchscreen Panel") {
                copScreenMat.emissive.setHex(0x38bdf8);
                copScreen.scale.y = 2.0;
            } else if (cfg.controlPanel === "Digital Floor Indicators") {
                copScreenMat.emissive.setHex(0xdcb280);
                copScreen.scale.y = 1.3;
            } else {
                copScreenMat.emissive.setHex(0xe96b13);
                copScreen.scale.y = 1.0;
            }

            // Handrail
            const railMap = { "Champagne Brass": 0xdcb280, "Brushed Stainless": 0xcbd5e1, "Matte Black": 0x181b22 };
            matRail.color.setHex(railMap[cfg.handrail] || 0xdcb280);

            // Capacity width/depth scaling
            const cap = String(cfg.capacity || "");
            const capScale = cap.includes("13") || cap.includes("16") || cap.includes("26") ? 1.24
                : (cap.includes("10") ? 1.15 : (cap.includes("8") ? 1.08 : 1.0));
            cabinGroup.scale.set(capScale, 1, capScale);
        }

        function setModel(modelObj) {
            if (gltfModelGroup) {
                scene.remove(gltfModelGroup);
                gltfModelGroup = null;
            }
            if (modelObj && modelObj.model_3d_url && typeof THREE.GLTFLoader === "function") {
                const loader = new THREE.GLTFLoader();
                loader.load(
                    modelObj.model_3d_url,
                    (gltf) => {
                        cabinGroup.visible = false;
                        gltfModelGroup = gltf.scene;
                        scene.add(gltfModelGroup);
                    },
                    undefined,
                    () => { cabinGroup.visible = true; }
                );
            } else {
                cabinGroup.visible = true;
            }
        }

        function toggleDoors() {
            doorsOpen = !doorsOpen;
            drawFloorBadge(doorsOpen ? "05" : "08", doorsOpen ? "•" : "▲");
        }

        function resetCamera() {
            camera.position.set(3.85, 2.15, 4.85);
            if (controls) controls.target.set(0, 1.35, 0);
        }

        function focusInterior() {
            doorsOpen = true;
            camera.position.set(0, 1.52, 2.65);
            if (controls) controls.target.set(0, 1.35, -0.5);
        }

        function focusExterior() {
            doorsOpen = false;
            camera.position.set(3.6, 2.0, 4.9);
            if (controls) controls.target.set(0, 1.35, 0);
        }

        function resize() {
            if (!box) return;
            const w = box.clientWidth || 600;
            const h = box.clientHeight || 480;
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setSize(w, h);
        }

        window.addEventListener("resize", resize);

        function animate() {
            requestAnimationFrame(animate);
            const targetDoor = doorsOpen ? 0.88 : 0;
            doorFactor += (targetDoor - doorFactor) * 0.08;

            if (doorMode === "Side Opening") {
                // Both panels telescope smoothly to the left
                doorLeft.position.x = -0.515 - doorFactor * 0.56;
                doorRight.position.x = 0.515 - doorFactor * 1.42;
                doorRight.position.z = 1.03 - doorFactor * 0.045;
            } else {
                doorRight.position.z = 1.03;
                doorLeft.position.x = -(0.515 + doorFactor * 0.56);
                doorRight.position.x = 0.515 + doorFactor * 0.56;
            }

            if (options.autoRotate && !controls) {
                cabinGroup.rotation.y += 0.004;
            }
            if (controls) controls.update();
            renderer.render(scene, camera);
        }
        requestAnimationFrame(animate);

        return {
            applyConfig,
            setModel,
            toggleDoors,
            resetCamera,
            focusInterior,
            focusExterior,
            resize
        };
    }

    global.Lavish3DViewer = { createStudioViewer };
})(window);
