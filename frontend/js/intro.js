/**
 * LAVISH Cinematic Tri-Car 3D Elevator Shaft & Floor 0-6 Scroll Journey (intro.js)
 * - Real scene initialization progress (no fake timer)
 * - 3 independent elevator cars moving inside an 8-floor architectural shaft
 * - Coherent GSAP ScrollTrigger camera ascent synchronized with Floor 0..6
 * - Keyboard (0-6, ArrowUp/ArrowDown) & Floor Rail navigation
 * - Optional Web Audio ambient hum & arrival chime (disabled by default)
 */
(function () {
    const preloader = document.getElementById("lavishPreloader");
    const preloaderBar = document.getElementById("preloaderBar");
    const preloaderText = document.getElementById("preloaderText");
    const canvas = document.getElementById("hero3dCanvas");
    const fallbackEl = document.getElementById("webglFallback");

    function setProgress(pct, label) {
        if (preloaderBar) preloaderBar.style.width = `${pct}%`;
        if (preloaderText && label) preloaderText.textContent = label;
    }

    function finishLoading() {
        setProgress(100, "Shaft Ready");
        if (preloader) preloader.classList.add("ready");
    }

    setProgress(15, "Checking WebGL Graphics Context...");

    if (!canvas || typeof THREE === "undefined") {
        if (fallbackEl) fallbackEl.style.display = "flex";
        finishLoading();
        return;
    }

    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
        if (fallbackEl) fallbackEl.style.display = "flex";
        finishLoading();
        return;
    }

    setProgress(35, "Constructing 8-Floor Architectural Hoistway...");

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x090d14, 0.02);

    const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 140);
    camera.position.set(8.5, 4.0, 16.5);
    const cameraTarget = new THREE.Vector3(0.4, 3.0, 0);
    camera.lookAt(cameraTarget);

    // Lighting
    scene.add(new THREE.HemisphereLight(0xcbd5e1, 0x0b0e14, 0.65));
    const keyLight = new THREE.DirectionalLight(0xffe7b3, 1.5);
    keyLight.position.set(12, 26, 14);
    keyLight.castShadow = true;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.85);
    rimLight.position.set(-14, 10, -10);
    scene.add(rimLight);

    // Materials
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.28 });
    const brushedSilverMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.25 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.92, roughness: 0.2 });
    const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0x93c5fd, transparent: true, opacity: 0.18, roughness: 0.08, metalness: 0.1, side: THREE.DoubleSide
    });
    const darkFrameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.4 });

    // Shaft Architecture
    const shaftGroup = new THREE.Group();
    shaftGroup.position.x = 2.6;
    scene.add(shaftGroup);

    const TOTAL_FLOORS = 8;
    const FLOOR_HEIGHT = 3.2;
    const SHAFT_HEIGHT = TOTAL_FLOORS * FLOOR_HEIGHT;
    const BAY_X = [-3.1, 0, 3.1];

    const floorBase = new THREE.Mesh(new THREE.BoxGeometry(16, 0.4, 10), darkFrameMat);
    floorBase.position.set(0, -0.2, 0);
    floorBase.receiveShadow = true;
    shaftGroup.add(floorBase);

    const crown = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.8, 3.6), steelMat);
    crown.position.set(0, SHAFT_HEIGHT + 0.4, 0);
    shaftGroup.add(crown);

    BAY_X.forEach((bx) => {
        const sheave = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 24), goldMat);
        sheave.rotation.z = Math.PI / 2;
        sheave.position.set(bx, SHAFT_HEIGHT + 1.05, 0);
        shaftGroup.add(sheave);
    });

    [-4.9, -1.55, 1.55, 4.9].forEach((cx) => {
        [-1.55, 1.55].forEach((cz) => {
            const col = new THREE.Mesh(new THREE.BoxGeometry(0.18, SHAFT_HEIGHT, 0.18), steelMat);
            col.position.set(cx, SHAFT_HEIGHT / 2, cz);
            shaftGroup.add(col);
        });
    });

    const backGlass = new THREE.Mesh(new THREE.PlaneGeometry(9.8, SHAFT_HEIGHT), glassMat);
    backGlass.position.set(0, SHAFT_HEIGHT / 2, -1.55);
    shaftGroup.add(backGlass);

    const landingButtons = [];
    for (let f = 0; f < TOTAL_FLOORS; f++) {
        const y = f * FLOOR_HEIGHT;
        const beam = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.12, 3.25), darkFrameMat);
        beam.position.set(0, y, 0);
        shaftGroup.add(beam);

        const trim = new THREE.Mesh(new THREE.BoxGeometry(10.22, 0.04, 0.06), goldMat);
        trim.position.set(0, y + 0.06, 1.63);
        shaftGroup.add(trim);

        [-1.55, 1.55].forEach((px) => {
            const btnMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, emissive: 0xd4af37, emissiveIntensity: 0.7 });
            const btn = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.08), btnMat);
            btn.position.set(px, y + 1.25, 1.66);
            shaftGroup.add(btn);
            landingButtons.push(btnMat);
        });
    }

    setProgress(68, "Building Tri-Car Elevator Cabins...");

    function createFloorIndicator() {
        const c = document.createElement("canvas");
        c.width = 128;
        c.height = 64;
        const ctx = c.getContext("2d");
        const tex = new THREE.CanvasTexture(c);
        const mat = new THREE.MeshBasicMaterial({ map: tex });
        function draw(floorNum, dirSymbol) {
            ctx.fillStyle = "#080b10";
            ctx.fillRect(0, 0, 128, 64);
            ctx.strokeStyle = "#d4af37";
            ctx.lineWidth = 3;
            ctx.strokeRect(2, 2, 124, 60);
            ctx.fillStyle = "#ebd17c";
            ctx.font = "bold 30px Arial";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(`${dirSymbol} ${String(floorNum).padStart(2, "0")}`, 64, 34);
            tex.needsUpdate = true;
        }
        draw(1, "•");
        return { mat, draw };
    }

    function createElevatorCar(xPos, accentHex) {
        const carRoot = new THREE.Group();
        carRoot.position.set(xPos, 0, 0);
        const carW = 2.25, carH = 2.55, carD = 2.15;

        const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(carW, 0.12, carD), brushedSilverMat);
        floorMesh.position.y = 0.06;
        carRoot.add(floorMesh);

        const roofMesh = new THREE.Mesh(new THREE.BoxGeometry(carW, 0.14, carD), steelMat);
        roofMesh.position.y = carH;
        carRoot.add(roofMesh);

        const cabinLight = new THREE.PointLight(accentHex, 1.45, 5.5);
        cabinLight.position.set(0, carH - 0.35, 0);
        carRoot.add(cabinLight);

        const backPanel = new THREE.Mesh(new THREE.BoxGeometry(carW - 0.1, carH - 0.2, 0.08), glassMat);
        backPanel.position.set(0, carH / 2, -carD / 2 + 0.05);
        carRoot.add(backPanel);

        const leftPanel = new THREE.Mesh(new THREE.BoxGeometry(0.08, carH - 0.2, carD - 0.1), glassMat);
        leftPanel.position.set(-carW / 2 + 0.05, carH / 2, 0);
        carRoot.add(leftPanel);

        const rightPanel = new THREE.Mesh(new THREE.BoxGeometry(0.08, carH - 0.2, carD - 0.1), glassMat);
        rightPanel.position.set(carW / 2 - 0.05, carH / 2, 0);
        carRoot.add(rightPanel);

        const doorGeo = new THREE.BoxGeometry(carW * 0.46, carH - 0.24, 0.06);
        const doorMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.88, roughness: 0.22 });
        const leftDoor = new THREE.Mesh(doorGeo, doorMat);
        leftDoor.position.set(-carW * 0.23, carH / 2, carD / 2 - 0.04);
        const rightDoor = new THREE.Mesh(doorGeo, doorMat);
        rightDoor.position.set(carW * 0.23, carH / 2, carD / 2 - 0.04);
        carRoot.add(leftDoor, rightDoor);

        const indicator = createFloorIndicator();
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.34), indicator.mat);
        screen.position.set(0, carH + 0.02, carD / 2 + 0.05);
        carRoot.add(screen);

        const cableGeo = new THREE.CylinderGeometry(0.015, 0.015, SHAFT_HEIGHT, 6);
        const cableL = new THREE.Mesh(cableGeo, brushedSilverMat);
        cableL.position.set(-0.25, SHAFT_HEIGHT / 2 + carH, 0);
        const cableR = new THREE.Mesh(cableGeo, brushedSilverMat);
        cableR.position.set(0.25, SHAFT_HEIGHT / 2 + carH, 0);
        carRoot.add(cableL, cableR);

        shaftGroup.add(carRoot);
        return { root: carRoot, leftDoor, rightDoor, closedOffset: carW * 0.23, openOffset: carW * 0.46, indicator };
    }

    const cars = [
        { mesh: createElevatorCar(BAY_X[0], 0xfbbf24), y: 0, minY: 0, maxY: (TOTAL_FLOORS - 1) * FLOOR_HEIGHT, dir: 1, speed: 2.3, doorOpen: 0, doorPhase: "closed", doorTimer: 0, startDelay: 0, stopCooldown: 3.5, hudFloorId: "hudCar1Floor", hudDirId: "hudCar1Dir", hudStateId: "hudCar1State" },
        { mesh: createElevatorCar(BAY_X[1], 0x38bdf8), y: (TOTAL_FLOORS - 1) * FLOOR_HEIGHT, minY: 0, maxY: (TOTAL_FLOORS - 1) * FLOOR_HEIGHT, dir: -1, speed: 2.0, doorOpen: 0, doorPhase: "closed", doorTimer: 0, startDelay: 0, stopCooldown: 4.5, hudFloorId: "hudCar2Floor", hudDirId: "hudCar2Dir", hudStateId: "hudCar2State" },
        { mesh: createElevatorCar(BAY_X[2], 0xd4af37), y: 0, minY: 0, maxY: (TOTAL_FLOORS - 1) * FLOOR_HEIGHT, dir: 1, speed: 3.0, doorOpen: 0.9, doorPhase: "closing", doorTimer: 0, startDelay: 3.2, stopCooldown: 6.0, hudFloorId: "hudCar3Floor", hudDirId: "hudCar3Dir", hudStateId: "hudCar3State" }
    ];

    // ================= OPTIONAL AMBIENT SOUND (DISABLED BY DEFAULT) =================
    let soundEnabled = false;
    let audioCtx = null;

    function playFloorChime() {
        if (!soundEnabled) return;
        try {
            if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(587.33, audioCtx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.14);
            gain.gain.setValueAtTime(0.035, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.45);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.46);
        } catch {}
    }

    const soundBtn = document.getElementById("toggleSoundBtn");
    if (soundBtn) {
        soundBtn.addEventListener("click", () => {
            soundEnabled = !soundEnabled;
            soundBtn.classList.toggle("active", soundEnabled);
            soundBtn.innerHTML = soundEnabled
                ? '<i class="fa-solid fa-volume-high"></i> Sound On'
                : '<i class="fa-solid fa-volume-xmark"></i> Sound Off';
            if (soundEnabled) playFloorChime();
        });
    }

    document.getElementById("toggleDoorsBtn")?.addEventListener("click", () => {
        cars.forEach((c) => { if (c.doorPhase === "closed") c.doorPhase = "opening"; });
    });

    document.getElementById("focusShaftBtn")?.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
    });

    // ================= FLOOR 0..6 NAVIGATION & GSAP SCROLL =================
    const floorSections = Array.from(document.querySelectorAll(".floor-section"));
    const floorDots = Array.from(document.querySelectorAll(".floor-dot"));
    let activeFloor = 0;

    function goToFloor(idx) {
        const clamped = Math.max(0, Math.min(floorSections.length - 1, idx));
        const target = floorSections[clamped];
        if (target) target.scrollIntoView({ behavior: "smooth" });
    }

    floorDots.forEach((dot) => {
        dot.addEventListener("click", () => goToFloor(Number(dot.getAttribute("data-floor"))));
    });

    window.addEventListener("keydown", (e) => {
        if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) return;
        if (e.key >= "0" && e.key <= "6") goToFloor(Number(e.key));
        else if (e.key === "ArrowDown" && e.altKey) { e.preventDefault(); goToFloor(activeFloor + 1); }
        else if (e.key === "ArrowUp" && e.altKey) { e.preventDefault(); goToFloor(activeFloor - 1); }
    });

    const scrollCam = { x: 8.5, y: 3.8, z: 16.5, targetY: 3.0 };
    if (typeof gsap !== "undefined" && typeof ScrollTrigger !== "undefined") {
        gsap.registerPlugin(ScrollTrigger);
        const tl = gsap.timeline({
            scrollTrigger: {
                trigger: ".floor-journey",
                start: "top top",
                end: "bottom bottom",
                scrub: 1.1,
                onUpdate: (self) => {
                    const bar = document.getElementById("scrollProgressBar");
                    if (bar) bar.style.width = `${Math.round(self.progress * 100)}%`;
                }
            }
        });
        tl.to(scrollCam, { x: 6.2, y: 7.4, z: 14.5, targetY: 7.0, duration: 1 })
          .to(scrollCam, { x: 4.0, y: 11.4, z: 13.0, targetY: 11.0, duration: 1 })
          .to(scrollCam, { x: -4.2, y: 15.2, z: 12.6, targetY: 14.8, duration: 1 })
          .to(scrollCam, { x: 3.5, y: 19.2, z: 12.2, targetY: 18.8, duration: 1 })
          .to(scrollCam, { x: 7.2, y: 23.0, z: 13.5, targetY: 22.0, duration: 1 });
    }

    const obs = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                const idx = Number(entry.target.getAttribute("data-floor-index"));
                if (idx !== activeFloor) {
                    activeFloor = idx;
                    playFloorChime();
                    const lbl = document.getElementById("activeFloorLabel");
                    if (lbl) lbl.textContent = String(idx).padStart(2, "0");
                    floorDots.forEach((d) => d.classList.toggle("active", Number(d.getAttribute("data-floor")) === idx));
                }
            }
        });
    }, { threshold: 0.45 });
    floorSections.forEach((sec) => obs.observe(sec));

    // Inline Floor 6 Contact Form
    const quickForm = document.getElementById("lobbyQuickContact");
    if (quickForm) {
        quickForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            try {
                const res = await LavishAPI.post("/api/public/contact", {
                    name: document.getElementById("lcName").value.trim(),
                    email: document.getElementById("lcEmail").value.trim(),
                    phone: document.getElementById("lcPhone").value.trim(),
                    subject: document.getElementById("lcSubject").value.trim(),
                    message: document.getElementById("lcMessage").value.trim()
                }, { auth: false });
                LavishUI.toast(res.message || "Consultation request sent!", "success");
                quickForm.reset();
            } catch (err) {
                LavishUI.toast(err.message || "Unable to submit request.", "error");
            }
        });
    }

    // ================= ANIMATION LOOP =================
    let lastTime = performance.now();
    let elapsed = 0;
    let firstFrameRendered = false;

    function updateCar(car, dt) {
        if (car.startDelay > 0) {
            car.startDelay -= dt;
            if (car.startDelay < 1.2) car.doorOpen = Math.max(0, car.doorOpen - dt * 1.1);
        } else if (car.doorPhase !== "closed") {
            if (car.doorPhase === "opening") {
                car.doorOpen += dt * 1.5;
                if (car.doorOpen >= 1) { car.doorOpen = 1; car.doorPhase = "open"; car.doorTimer = 1.25; }
            } else if (car.doorPhase === "open") {
                car.doorTimer -= dt;
                if (car.doorTimer <= 0) car.doorPhase = "closing";
            } else if (car.doorPhase === "closing") {
                car.doorOpen -= dt * 1.5;
                if (car.doorOpen <= 0) { car.doorOpen = 0; car.doorPhase = "closed"; }
            }
        } else {
            car.y += car.dir * car.speed * dt;
            car.stopCooldown -= dt;
            if (car.y >= car.maxY) { car.y = car.maxY; car.dir = -1; car.doorPhase = "opening"; car.stopCooldown = 4.0; }
            else if (car.y <= car.minY) { car.y = car.minY; car.dir = 1; car.doorPhase = "opening"; car.stopCooldown = 4.0; }
            else if (car.stopCooldown <= 0) {
                const nearestY = Math.round(car.y / FLOOR_HEIGHT) * FLOOR_HEIGHT;
                if (Math.abs(car.y - nearestY) < 0.09) {
                    car.y = nearestY; car.doorPhase = "opening"; car.stopCooldown = 4.5 + Math.random() * 2;
                }
            }
        }

        car.mesh.root.position.y = car.y;
        const slide = car.mesh.closedOffset + car.doorOpen * (car.mesh.openOffset - car.mesh.closedOffset);
        car.mesh.leftDoor.position.x = -slide;
        car.mesh.rightDoor.position.x = slide;

        const floorNum = Math.min(TOTAL_FLOORS, Math.max(1, Math.round(car.y / FLOOR_HEIGHT) + 1));
        const dirSym = car.startDelay > 0 || car.doorPhase !== "closed" ? "•" : (car.dir > 0 ? "▲" : "▼");
        car.mesh.indicator.draw(floorNum, dirSym);

        const fEl = document.getElementById(car.hudFloorId);
        const dEl = document.getElementById(car.hudDirId);
        const sEl = document.getElementById(car.hudStateId);
        if (fEl) fEl.textContent = String(floorNum).padStart(2, "0");
        if (dEl) dEl.textContent = dirSym;
        if (sEl) sEl.textContent = car.startDelay > 0 ? "Standby" : (car.doorPhase !== "closed" ? `Doors ${car.doorPhase}` : (car.dir > 0 ? "Ascending" : "Descending"));
    }

    function animate(now) {
        requestAnimationFrame(animate);
        const dt = Math.min((now - lastTime) / 1000, 0.05);
        lastTime = now;
        elapsed += dt;

        cars.forEach((c) => updateCar(c, dt));
        const pulse = 0.55 + Math.sin(elapsed * 2.4) * 0.25;
        landingButtons.forEach((m) => { m.emissiveIntensity = pulse; });

        camera.position.x = scrollCam.x + Math.sin(elapsed * 0.35) * 0.42;
        camera.position.y = scrollCam.y + Math.cos(elapsed * 0.28) * 0.2;
        camera.position.z = scrollCam.z;
        cameraTarget.y = scrollCam.targetY;
        camera.lookAt(cameraTarget);

        renderer.render(scene, camera);
        if (!firstFrameRendered) {
            firstFrameRendered = true;
            finishLoading();
        }
    }

    requestAnimationFrame(animate);

    window.addEventListener("resize", () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });
})();
