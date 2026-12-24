/**
 * LAVISH Interactive 3D Showroom, Infinite Carousel & Full Configurator Studio
 */
(function () {
    const FALLBACK_MODELS = [
        { model_id: "seed-1", model_slug: "luxury-residential", model_name: "Luxury Residential Elevator", category: "Residential", description: "Whisper-quiet architectural home elevator crafted with bespoke cabin veneers and warm recessed LED lighting.", capacity: "4 – 6 Passengers", speed: "0.4 – 1.0 m/s", floors_supported: "G+1 to G+6", door_configuration: "Automatic Centre Opening / Swing", available_finishes: ["Champagne Gold", "Stainless Steel", "Wood Finish", "Rose-Gold"], base_price: null, model_3d_url: "/frontend/models/luxury-residential.glb" },
        { model_id: "seed-2", model_slug: "commercial-passenger", model_name: "Commercial Passenger Elevator", category: "Commercial", description: "High-efficiency passenger elevator engineered for corporate towers and commercial lobbies.", capacity: "8 – 16 Passengers", speed: "1.0 – 2.5 m/s", floors_supported: "G+4 to G+35", door_configuration: "Automatic Centre Opening", available_finishes: ["Brushed Steel", "Stainless Steel", "Matte Black", "Mirror Finish"], base_price: null, model_3d_url: "/frontend/models/commercial-passenger.glb" },
        { model_id: "seed-3", model_slug: "glass-panoramic", model_name: "Glass Panoramic Elevator", category: "Architectural", description: "Laminated structural glass observation cabin delivering unobstructed atrium views.", capacity: "6 – 13 Passengers", speed: "1.0 – 1.75 m/s", floors_supported: "G+2 to G+20", door_configuration: "Automatic Glass Centre Opening", available_finishes: ["Glass Panels", "Champagne Gold", "Brushed Steel"], base_price: null, model_3d_url: "/frontend/models/glass-panoramic.glb" },
        { model_id: "seed-4", model_slug: "hospital-elevator", model_name: "Hospital Elevator", category: "Healthcare", description: "Deep-cabin stretcher elevator featuring jerk-free acceleration and antibacterial stainless walls.", capacity: "13 – 26 Passengers / Stretcher", speed: "1.0 – 1.75 m/s", floors_supported: "G+2 to G+24", door_configuration: "Wide Two-Speed Side / Centre Opening", available_finishes: ["Stainless Steel", "Hairline Finish"], base_price: null, model_3d_url: "/frontend/models/hospital-elevator.glb" },
        { model_id: "seed-5", model_slug: "industrial-freight", model_name: "Industrial Freight Elevator", category: "Industrial", description: "Heavy-duty goods lift built with reinforced anti-slip flooring and high-torque traction.", capacity: "1500 – 5000 kg", speed: "0.5 – 1.0 m/s", floors_supported: "G+1 to G+12", door_configuration: "Heavy-Duty Bi-Parting / Side Opening", available_finishes: ["Stainless Steel", "Matte Black"], base_price: null, model_3d_url: "/frontend/models/industrial-freight.glb" },
        { model_id: "seed-6", model_slug: "capsule-elevator", model_name: "Capsule Elevator", category: "Architectural", description: "Curved architectural capsule elevator designed for luxury hotels and iconic facades.", capacity: "8 – 13 Passengers", speed: "1.0 – 2.0 m/s", floors_supported: "G+2 to G+25", door_configuration: "Automatic Curved / Centre Opening", available_finishes: ["Champagne Gold", "Glass Panels", "Mirror Finish"], base_price: null, model_3d_url: "/frontend/models/capsule-elevator.glb" },
        { model_id: "seed-7", model_slug: "hydraulic-elevator", model_name: "Hydraulic Elevator", category: "Low-Rise", description: "Dependable hydraulic lift engineered for low-rise villas requiring minimal headroom.", capacity: "4 – 10 Passengers", speed: "0.3 – 0.63 m/s", floors_supported: "G+1 to G+5", door_configuration: "Automatic Side / Centre Opening", available_finishes: ["Wood Finish", "Stainless Steel", "Gold Finish"], base_price: null, model_3d_url: "/frontend/models/hydraulic-elevator.glb" },
        { model_id: "seed-8", model_slug: "machine-room-less", model_name: "Machine Room Less Elevator", category: "MRL", description: "Space-saving MRL traction system integrating gearless PMSM drive inside the hoistway.", capacity: "6 – 16 Passengers", speed: "1.0 – 2.0 m/s", floors_supported: "G+2 to G+28", door_configuration: "Automatic Centre Opening", available_finishes: ["Brushed Steel", "Matte Black", "Stainless Steel"], base_price: null, model_3d_url: "/frontend/models/machine-room-less.glb" }
    ];

    const DEFAULT_CONFIG = {
        designName: "Bespoke Design 01",
        widthMm: 1240,
        depthMm: 1380,
        heightMm: 2380,
        wall: "Wood Finish",
        flooring: "Marble",
        ceiling: "Modern LED Ceiling",
        doorType: "Centre Opening",
        doorFinish: "Stainless Steel",
        lighting: "Warm White",
        controlPanel: "Tactile Buttons",
        displayPanel: "OLED Glass",
        exterior: "Stainless Steel",
        handrail: "Brushed Stainless",
        mirror: "Half-height mirror",
        cabinColor: "#FFFFFF",
        glassPanel: "None",
        capacity: "6 Passengers",
        floors: 5,
        buildingType: "Residential"
    };

    let models = [];
    let selectedModel = null;
    let viewer = null;
    let configState = { ...DEFAULT_CONFIG };
    const DRAFT_KEY = "lavish_saved_designs_draft";

    const track = document.getElementById("carouselTrack");
    const viewport = document.getElementById("carouselViewport");
    let scrollX = 0, singleLoopWidth = 0, paused = false, hovered = false, dragging = false, dragStartX = 0, dragStartScroll = 0;

    function buildCardHtml(m) {
        const finishes = Array.isArray(m.available_finishes) ? m.available_finishes.slice(0, 4) : [];
        const priceLabel = m.base_price !== null && m.base_price !== undefined
            ? `From ${LavishUI.formatCurrency(m.base_price)}`
            : "Contact for Quotation";
        const visualHtml = m.model_image
            ? `<img src="${LavishUI.escapeHtml(m.model_image)}" alt="${LavishUI.escapeHtml(m.model_name)}">`
            : `<svg viewBox="0 0 260 150" width="220" height="130" aria-hidden="true">
                <rect x="65" y="12" width="130" height="126" rx="10" fill="#343D46" stroke="#121820" stroke-width="2"/>
                <rect x="78" y="28" width="50" height="104" rx="3" fill="#929DA8" stroke="#121820" stroke-width="1.5"/>
                <rect x="132" y="28" width="50" height="104" rx="3" fill="#929DA8" stroke="#121820" stroke-width="1.5"/>
                <rect x="108" y="16" width="44" height="7" rx="3" fill="#00B8D9"/>
                <circle cx="195" cy="78" r="4" fill="#B87345"/>
               </svg>`;

        return `
            <article class="elevator-card" data-model-id="${LavishUI.escapeHtml(m.model_id)}">
                <div class="card-visual"><span class="card-category-pill">${LavishUI.escapeHtml(m.category)}</span>${visualHtml}</div>
                <div class="card-body">
                    <h3>${LavishUI.escapeHtml(m.model_name)}</h3>
                    <p class="card-desc">${LavishUI.escapeHtml(m.description)}</p>
                    <div class="card-specs">
                        <div><span>Capacity</span><strong>${LavishUI.escapeHtml(m.capacity)}</strong></div>
                        <div><span>Speed</span><strong>${LavishUI.escapeHtml(m.speed)}</strong></div>
                        <div><span>Floors</span><strong>${LavishUI.escapeHtml(m.floors_supported)}</strong></div>
                        <div><span>Doors</span><strong>${LavishUI.escapeHtml(m.door_configuration)}</strong></div>
                    </div>
                    <div class="finishes-row">${finishes.map(f => `<span class="finish-chip">${LavishUI.escapeHtml(f)}</span>`).join("")}</div>
                    <div class="card-price-row"><span>Quotation</span><span>${priceLabel}</span></div>
                    <div class="card-actions">
                        <button type="button" class="btn-lavish btn-silver btn-sm btn-details">View Details</button>
                        <button type="button" class="btn-lavish btn-outline btn-sm btn-customize">Customize 3D</button>
                        <button type="button" class="btn-lavish btn-gold btn-sm btn-full btn-quote">Request Quotation</button>
                    </div>
                </div>
            </article>
        `;
    }

    function renderCarousel() {
        const doubled = [...models, ...models];
        track.innerHTML = doubled.map(buildCardHtml).join("");
        requestAnimationFrame(() => {
            const cards = track.querySelectorAll(".elevator-card");
            if (cards.length > models.length) {
                singleLoopWidth = cards[models.length].offsetLeft - cards[0].offsetLeft;
            }
        });
        track.querySelectorAll(".elevator-card").forEach((cardEl) => {
            const id = cardEl.getAttribute("data-model-id");
            const model = models.find(m => String(m.model_id) === String(id));
            if (!model) return;
            cardEl.querySelector(".btn-details").addEventListener("click", () => openDetails(model));
            cardEl.querySelector(".btn-customize").addEventListener("click", () => {
                selectModel(model);
                document.getElementById("customizationStudio").scrollIntoView({ behavior: "smooth" });
            });
            cardEl.querySelector(".btn-quote").addEventListener("click", () => {
                selectModel(model);
                openQuoteModal();
            });
        });
    }

    function normalizeScroll() {
        if (singleLoopWidth <= 0) return;
        while (scrollX >= singleLoopWidth) scrollX -= singleLoopWidth;
        while (scrollX < 0) scrollX += singleLoopWidth;
    }

    function tickCarousel() {
        if (!paused && !hovered && !dragging && singleLoopWidth > 0) {
            scrollX += 0.65;
            normalizeScroll();
            track.style.transform = `translate3d(-${scrollX}px, 0, 0)`;
        }
        requestAnimationFrame(tickCarousel);
    }

    viewport.addEventListener("mouseenter", () => { hovered = true; });
    viewport.addEventListener("mouseleave", () => { hovered = false; dragging = false; viewport.classList.remove("dragging"); });
    viewport.addEventListener("pointerdown", (e) => {
        if (e.target.closest("button")) return;
        dragging = true; dragStartX = e.clientX; dragStartScroll = scrollX;
        viewport.classList.add("dragging");
    });
    window.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        scrollX = dragStartScroll + (dragStartX - e.clientX);
        normalizeScroll();
        track.style.transform = `translate3d(-${scrollX}px, 0, 0)`;
    });
    window.addEventListener("pointerup", () => { dragging = false; viewport.classList.remove("dragging"); });

    document.getElementById("carouselPrev").addEventListener("click", () => { scrollX -= 394; normalizeScroll(); track.style.transform = `translate3d(-${scrollX}px, 0, 0)`; });
    document.getElementById("carouselNext").addEventListener("click", () => { scrollX += 394; normalizeScroll(); track.style.transform = `translate3d(-${scrollX}px, 0, 0)`; });
    const pauseBtn = document.getElementById("carouselPause");
    pauseBtn.addEventListener("click", () => {
        paused = !paused;
        pauseBtn.innerHTML = paused ? '<i class="fa-solid fa-play"></i>' : '<i class="fa-solid fa-pause"></i>';
    });

    // ================= COMPATIBILITY RULES & STUDIO =================
    function enforceCompatibility() {
        if (!selectedModel) return;
        const slug = selectedModel.model_slug || "";
        const notice = document.getElementById("compatNotice");
        let note = "";

        // Industrial Freight disallows fragile glass panels/doors
        const glassWallBtn = document.querySelector('[data-category="wall"] [data-value="Glass Panels"]');
        const doorFinishSelect = document.getElementById("doorFinishSelect");
        const glassDoorOpt = doorFinishSelect.querySelector('option[value="Glass Doors"]');
        if (slug.includes("freight")) {
            if (glassWallBtn) glassWallBtn.disabled = true;
            if (glassDoorOpt) glassDoorOpt.disabled = true;
            if (configState.wall === "Glass Panels") configState.wall = "Stainless Steel";
            if (configState.doorFinish === "Glass Doors") configState.doorFinish = "Stainless Steel";
            note = "Industrial Freight enforces reinforced non-glass cabin walls & heavy-duty doors.";
        } else {
            if (glassWallBtn) glassWallBtn.disabled = false;
            if (glassDoorOpt) glassDoorOpt.disabled = false;
        }

        // Hydraulic capped at 5 floors
        const floorsEl = document.getElementById("floorsInput");
        if (slug.includes("hydraulic")) {
            floorsEl.max = 5;
            if (configState.floors > 5) {
                configState.floors = 5;
                floorsEl.value = 5;
            }
            note = "Hydraulic series supports up to 5 stops (G+4).";
        } else {
            floorsEl.max = 45;
        }

        notice.textContent = note;
    }

    function syncControlsToState() {
        document.getElementById("designNameInput").value = configState.designName;
        if (document.getElementById("widthMmInput")) document.getElementById("widthMmInput").value = configState.widthMm;
        if (document.getElementById("depthMmInput")) document.getElementById("depthMmInput").value = configState.depthMm;
        if (document.getElementById("heightMmInput")) document.getElementById("heightMmInput").value = configState.heightMm;
        document.querySelectorAll(".option-grid").forEach((grid) => {
            const cat = grid.getAttribute("data-category");
            grid.querySelectorAll(".option-pill").forEach((b) => {
                b.classList.toggle("active", b.getAttribute("data-value") === configState[cat]);
            });
        });
        document.getElementById("doorTypeSelect").value = configState.doorType;
        document.getElementById("doorFinishSelect").value = configState.doorFinish;
        document.getElementById("lightingSelect").value = configState.lighting;
        document.getElementById("copSelect").value = configState.controlPanel;
        if (document.getElementById("displayPanelSelect")) document.getElementById("displayPanelSelect").value = configState.displayPanel;
        document.getElementById("exteriorSelect").value = configState.exterior;
        document.getElementById("handrailSelect").value = configState.handrail;
        if (document.getElementById("mirrorSelect")) document.getElementById("mirrorSelect").value = configState.mirror;
        if (document.getElementById("cabinColorInput")) document.getElementById("cabinColorInput").value = configState.cabinColor || "#FFFFFF";
        if (document.getElementById("glassPanelSelect")) document.getElementById("glassPanelSelect").value = configState.glassPanel || "None";
        document.getElementById("capacitySelect").value = configState.capacity;
        document.getElementById("floorsInput").value = configState.floors;
        document.getElementById("buildingTypeSelect").value = configState.buildingType;
    }

    function selectModel(model) {
        selectedModel = model;
        document.getElementById("studioModelTitle").textContent = model.model_name;
        document.getElementById("studioModelSubtitle").textContent = model.description;
        document.getElementById("viewerModelBadge").textContent = `${model.category} — ${model.model_name}`;
        document.getElementById("modelSelect").value = model.model_id;
        enforceCompatibility();
        syncControlsToState();
        if (viewer) viewer.setModel(model);
        updateSummary();
    }

    function updateSummary() {
        if (!selectedModel) return;
        enforceCompatibility();
        document.getElementById("sumDesignName").textContent = configState.designName || "Custom Design";
        document.getElementById("sumModel").textContent = selectedModel.model_name;
        if (document.getElementById("sumDims")) document.getElementById("sumDims").textContent = `${configState.widthMm}×${configState.depthMm}×${configState.heightMm} mm`;
        document.getElementById("sumFinishes").textContent = `${configState.wall} / ${configState.flooring}`;
        document.getElementById("sumFloorLight").textContent = `${configState.ceiling} / ${configState.lighting}`;
        document.getElementById("sumCapDoors").textContent = `${configState.doorType} (${configState.doorFinish}) • ${configState.controlPanel}`;
        if (document.getElementById("sumRailMirror")) document.getElementById("sumRailMirror").textContent = `${configState.handrail} / ${configState.mirror}`;

        const priceEl = document.getElementById("sumPrice");
        if (selectedModel.base_price !== null && selectedModel.base_price !== undefined) {
            priceEl.textContent = `${LavishUI.formatCurrency(selectedModel.base_price)} (Admin Configured Base)`;
        } else {
            priceEl.textContent = "Contact our team for a customized quotation.";
        }

        if (viewer) viewer.applyConfig(configState);
    }

    function openDetails(model) {
        document.getElementById("modalModelName").textContent = model.model_name;
        document.getElementById("modalModelDesc").textContent = model.description;
        const specs = model.specifications || {};
        const entries = [
            ["Category", model.category],
            ["Capacity", model.capacity],
            ["Speed", model.speed],
            ["Floors Supported", model.floors_supported],
            ["Door Configuration", model.door_configuration],
            ...Object.entries(specs).map(([k, v]) => [k.replace(/_/g, " ").toUpperCase(), v])
        ];
        document.getElementById("modalSpecsList").innerHTML = entries
            .map(([k, v]) => `<div class="summary-line"><span>${LavishUI.escapeHtml(k)}</span><strong>${LavishUI.escapeHtml(v)}</strong></div>`)
            .join("");
        document.getElementById("modalCustomizeBtn").onclick = () => {
            document.getElementById("detailsModal").classList.remove("open");
            selectModel(model);
            document.getElementById("customizationStudio").scrollIntoView({ behavior: "smooth" });
        };
        document.getElementById("detailsModal").classList.add("open");
    }

    function openQuoteModal() {
        const user = LavishAPI.getStoredUser();
        if (user) {
            document.getElementById("quoteName").value = user.full_name || "";
            document.getElementById("quoteEmail").value = user.email || "";
            document.getElementById("quotePhone").value = user.phone || "";
        }
        document.getElementById("quoteModal").classList.add("open");
    }

    // Bind Option Pills & Inputs
    document.querySelectorAll(".option-grid").forEach((grid) => {
        const cat = grid.getAttribute("data-category");
        grid.querySelectorAll(".option-pill").forEach((btn) => {
            btn.addEventListener("click", () => {
                if (btn.disabled) return;
                grid.querySelectorAll(".option-pill").forEach(b => b.classList.remove("active"));
                btn.classList.add("active");
                configState[cat] = btn.getAttribute("data-value");
                updateSummary();
            });
        });
    });

    const bindVal = (id, key, isNum = false) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener(isNum || el.type === "color" ? "input" : "change", (e) => {
            configState[key] = isNum ? (Number(e.target.value) || 2) : e.target.value;
            updateSummary();
        });
    };
    bindVal("designNameInput", "designName");
    bindVal("widthMmInput", "widthMm", true);
    bindVal("depthMmInput", "depthMm", true);
    bindVal("heightMmInput", "heightMm", true);
    bindVal("doorTypeSelect", "doorType");
    bindVal("doorFinishSelect", "doorFinish");
    bindVal("lightingSelect", "lighting");
    bindVal("copSelect", "controlPanel");
    bindVal("displayPanelSelect", "displayPanel");
    bindVal("exteriorSelect", "exterior");
    bindVal("handrailSelect", "handrail");
    bindVal("mirrorSelect", "mirror");
    bindVal("cabinColorInput", "cabinColor");
    bindVal("glassPanelSelect", "glassPanel");
    bindVal("capacitySelect", "capacity");
    bindVal("floorsInput", "floors", true);
    bindVal("buildingTypeSelect", "buildingType");

    document.getElementById("modelSelect").addEventListener("change", (e) => {
        const found = models.find(m => String(m.model_id) === e.target.value);
        if (found) selectModel(found);
    });

    function getLocalDrafts() {
        try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || "[]"); } catch { return []; }
    }
    function saveLocalDraft(entry) {
        const list = getLocalDrafts();
        list.unshift(entry);
        localStorage.setItem(DRAFT_KEY, JSON.stringify(list.slice(0, 12)));
    }

    document.getElementById("btnSaveConfig").addEventListener("click", async () => {
        const designObj = {
            ...configState,
            model_id: selectedModel.model_id,
            model_name: selectedModel.model_name,
            notes: document.getElementById("extraReqInput").value.trim(),
            saved_at: new Date().toISOString()
        };
        saveLocalDraft(designObj);

        const user = LavishAPI.getStoredUser();
        if (!user || user.role !== "Customer") {
            LavishUI.toast("Design saved locally for comparison! Sign in as Customer to sync to Supabase.", "info");
            return;
        }
        try {
            await LavishAPI.post("/api/customer/customizations", {
                model_id: selectedModel.model_id,
                configuration: designObj
            });
            LavishUI.toast("Design saved to your LAVISH Customer Portal!", "success");
        } catch (err) {
            LavishUI.toast(err.message || "Saved locally; server sync failed.", "error");
        }
    });

    document.getElementById("btnDuplicateConfig").addEventListener("click", () => {
        configState.designName = `${configState.designName || "Design"} (Copy)`;
        syncControlsToState();
        updateSummary();
        LavishUI.toast("Duplicated current design in studio.", "info");
    });

    document.getElementById("btnResetConfig").addEventListener("click", () => {
        configState = { ...DEFAULT_CONFIG };
        syncControlsToState();
        updateSummary();
        if (viewer) viewer.resetCamera();
        LavishUI.toast("Design reset to defaults.", "info");
    });

    document.getElementById("btnCompareDesigns").addEventListener("click", async () => {
        let items = getLocalDrafts();
        const user = LavishAPI.getStoredUser();
        if (user && user.role === "Customer") {
            try {
                const dash = await LavishAPI.get("/api/customer/dashboard");
                const remote = (dash.customizations || []).map(c => ({
                    ...(c.configuration || {}),
                    model_name: c.lift_models ? c.lift_models.model_name : (c.configuration && c.configuration.model_name) || "Custom"
                }));
                if (remote.length) items = [...remote, ...items];
            } catch {}
        }

        const body = document.getElementById("compareBody");
        if (items.length < 2) {
            body.innerHTML = `<p style="color:var(--lavish-silver-muted);">Save at least two designs (using Save Design or Duplicate + Save) to compare them side-by-side.</p>`;
        } else {
            const [a, b] = items;
            const fields = [
                ["Design Name", "designName"], ["Model", "model_name"], ["Cabin Walls", "wall"],
                ["Flooring", "flooring"], ["Ceiling", "ceiling"], ["Lighting", "lighting"],
                ["Door Mechanism", "doorType"], ["Door Finish", "doorFinish"], ["Control Panel", "controlPanel"],
                ["Capacity", "capacity"], ["Floors", "floors"]
            ];
            body.innerHTML = `
                <table class="lavish-table" style="width:100%;">
                    <thead><tr><th>Attribute</th><th>${LavishUI.escapeHtml(a.designName || "Design 1")}</th><th>${LavishUI.escapeHtml(b.designName || "Design 2")}</th></tr></thead>
                    <tbody>
                        ${fields.map(([lbl, key]) => `<tr><td>${lbl}</td><td>${LavishUI.escapeHtml(a[key] || "—")}</td><td>${LavishUI.escapeHtml(b[key] || "—")}</td></tr>`).join("")}
                    </tbody>
                </table>
            `;
        }
        document.getElementById("compareModal").classList.add("open");
    });

    document.getElementById("btnOpenQuoteModal").addEventListener("click", openQuoteModal);

    document.getElementById("quoteForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const user = LavishAPI.getStoredUser();
        const payload = {
            model_id: selectedModel && !String(selectedModel.model_id).startsWith("seed-") ? selectedModel.model_id : null,
            requester_name: document.getElementById("quoteName").value.trim(),
            requester_email: document.getElementById("quoteEmail").value.trim(),
            requester_phone: document.getElementById("quotePhone").value.trim(),
            configuration: { ...configState, model_name: selectedModel ? selectedModel.model_name : "" },
            requirements: {
                notes: document.getElementById("quoteNotes").value.trim(),
                extra: document.getElementById("extraReqInput").value.trim(),
                floors: configState.floors,
                capacity: configState.capacity,
                doorType: configState.doorType
            }
        };

        try {
            if (user && user.role === "Customer" && payload.model_id) {
                const custRes = await LavishAPI.post("/api/customer/customizations", {
                    model_id: payload.model_id,
                    configuration: payload.configuration
                });
                await LavishAPI.post("/api/customer/quotations", {
                    model_id: payload.model_id,
                    customization_id: custRes.customization ? custRes.customization.customization_id : null,
                    requirements: { ...payload.requirements, configuration: payload.configuration }
                });
            } else {
                await LavishAPI.post("/api/public/quotations", payload, { auth: false });
            }
            document.getElementById("quoteModal").classList.remove("open");
            LavishUI.toast("Quotation request submitted! Administrators have been notified.", "success");
        } catch (err) {
            LavishUI.toast(err.message || "Unable to submit quotation request.", "error");
        }
    });

    document.querySelectorAll(".modal-close").forEach((btn) => {
        btn.addEventListener("click", () => {
            document.getElementById(btn.getAttribute("data-close")).classList.remove("open");
        });
    });

    async function init() {
        viewer = Lavish3DViewer.createStudioViewer("studio3dCanvas");
        if (viewer) {
            document.getElementById("btnToggleDoor").addEventListener("click", () => viewer.toggleDoors());
            document.getElementById("btnResetCam").addEventListener("click", () => viewer.resetCamera());
            document.getElementById("btnViewInterior").addEventListener("click", () => viewer.focusInterior());
            document.getElementById("btnViewExterior").addEventListener("click", () => viewer.focusExterior());
            document.getElementById("btnViewFpv")?.addEventListener("click", () => viewer.focusFirstPerson?.());
            document.getElementById("btnZoomIn")?.addEventListener("click", () => viewer.zoomIn?.());
            document.getElementById("btnZoomOut")?.addEventListener("click", () => viewer.zoomOut?.());
            document.getElementById("btnFullscreen").addEventListener("click", () => {
                const stage = document.getElementById("viewerStage");
                if (!document.fullscreenElement) stage.requestFullscreen().catch(() => {});
                else document.exitFullscreen().catch(() => {});
                setTimeout(() => viewer.resize(), 250);
            });
        }

        document.getElementById("btnDownloadSummary")?.addEventListener("click", () => {
            const snap = viewer?.getSnapshot?.();
            const imgHtml = snap ? `<img src="${snap}" style="max-width:340px;border:1px solid #ccc;margin-bottom:16px;">` : "";
            LavishUI.printSectionPDF(`Configuration Summary — ${configState.designName}`, `
                ${imgHtml}
                <table>
                    <tr><th>Model</th><td>${LavishUI.escapeHtml(selectedModel?.model_name || "")}</td></tr>
                    <tr><th>Dimensions</th><td>${configState.widthMm} × ${configState.depthMm} × ${configState.heightMm} mm</td></tr>
                    <tr><th>Capacity / Stops</th><td>${LavishUI.escapeHtml(configState.capacity)} · ${configState.floors} Floors</td></tr>
                    <tr><th>Walls &amp; Glass</th><td>${LavishUI.escapeHtml(configState.wall)} (${LavishUI.escapeHtml(configState.glassPanel)})</td></tr>
                    <tr><th>Flooring &amp; Ceiling</th><td>${LavishUI.escapeHtml(configState.flooring)} · ${LavishUI.escapeHtml(configState.ceiling)}</td></tr>
                    <tr><th>Doors &amp; COP</th><td>${LavishUI.escapeHtml(configState.doorType)} (${LavishUI.escapeHtml(configState.doorFinish)}) · ${LavishUI.escapeHtml(configState.controlPanel)}</td></tr>
                </table>
            `);
        });

        document.getElementById("btnShareConfig")?.addEventListener("click", () => {
            const enc = btoa(unescape(encodeURIComponent(JSON.stringify({ ...configState, model_slug: selectedModel?.model_slug }))));
            const url = `${location.origin}${location.pathname}?cfg=${encodeURIComponent(enc)}#customizationStudio`;
            navigator.clipboard?.writeText(url).then(
                () => LavishUI.toast("Shareable 3D configuration URL copied!", "success"),
                () => LavishUI.toast("Share link updated in address bar.", "info")
            );
            history.replaceState({}, "", `?cfg=${encodeURIComponent(enc)}#customizationStudio`);
        });

        try {
            const res = await LavishAPI.get("/api/public/models", { auth: false });
            models = (res.models && res.models.length) ? res.models : FALLBACK_MODELS;
        } catch {
            models = FALLBACK_MODELS;
        }

        document.getElementById("modelSelect").innerHTML = models
            .map(m => `<option value="${LavishUI.escapeHtml(m.model_id)}">${LavishUI.escapeHtml(m.model_name)} (${LavishUI.escapeHtml(m.category)})</option>`)
            .join("");

        renderCarousel();
        const requestedSlug = new URLSearchParams(location.search).get("lift");
        selectModel(models.find(m => m.model_slug === requestedSlug) || models[0]);
        requestAnimationFrame(tickCarousel);

        // Reload saved design when opened from Customer Portal (?customizationId=...)
        const params = new URLSearchParams(window.location.search);
        const custId = params.get("customizationId");
        const user = LavishAPI.getStoredUser();
        if (user) {
            const link = document.getElementById("navPortalLink");
            link.textContent = "My Dashboard";
            link.href = LavishAuth.ROLE_PATHS[user.role] || "login.html";

            if (custId && user.role === "Customer") {
                try {
                    const dash = await LavishAPI.get("/api/customer/dashboard");
                    const found = (dash.customizations || []).find(c => c.customization_id === custId);
                    if (found && found.configuration) {
                        const targetModel = models.find(m => m.model_id === found.model_id) || models[0];
                        configState = { ...DEFAULT_CONFIG, ...found.configuration };
                        selectModel(targetModel);
                        document.getElementById("customizationStudio").scrollIntoView({ behavior: "smooth" });
                        LavishUI.toast("Loaded your saved 3D design for editing.", "success");
                    }
                } catch {}
            }
        }
    }

    document.addEventListener("DOMContentLoaded", init);
})();
