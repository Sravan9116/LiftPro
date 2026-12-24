/**
 * LAVISH — Floor 03 Full 3D Customization Studio Controller
 * Drives all 13 customization sections (A..M), engineering validation,
 * undo/redo history, before/after comparison, snapshot export, PDF spec sheet,
 * shareable configuration URLs, and Supabase Customer Portal persistence.
 */
import {
    MODEL_SPECS,
    DEFAULT_CONFIG,
    validateConfiguration,
} from "./elevatorBuilder.js";
import { MATERIAL_CATALOG, RAL_SWATCHES } from "./pbrLibrary.js";

const LOCAL_SAVES_KEY = "lavish_studio_saved_designs_v2";

export const WALL_MATERIALS = [
    "Mirror stainless steel", "Hairline stainless steel", "Brushed stainless steel", "Satin finish",
    "Champagne gold", "Rose gold", "Titanium black", "Copper bronze",
    "Natural walnut", "Oak wood", "Teak wood", "Dark ebony",
    "White marble", "Black marble", "Travertine", "Textured architectural panels",
    "Clear glass", "Frosted glass", "Smoked glass", "Laminated decorative glass",
];

export const FLOOR_MATERIALS = [
    "Italian marble", "White Carrara marble", "Black granite", "Grey granite",
    "Natural stone", "Wooden flooring", "Anti-skid flooring", "Vinyl flooring",
    "Industrial checker plate", "Custom decorative patterns",
];

export const CEILING_STYLES = [
    "Minimal flat LED ceiling", "Square recessed LED", "Circular halo lighting",
    "Geometric LED panels", "Star-light ceiling", "Perimeter ambient lighting",
    "Honeycomb ceiling", "Mirror ceiling", "Wooden slat ceiling", "Luxury decorative ceiling",
];

export const DOOR_MECHANISMS = [
    "Automatic centre opening", "Automatic side opening", "Telescopic opening",
    "Four-panel centre opening", "Manual swing door", "Glass sliding door", "Framed panoramic door",
];

export const DOOR_FINISHES = [
    "Stainless steel", "Champagne gold", "Rose gold", "Matte black",
    "Mirror finish", "Wood finish", "Transparent glass", "Frosted glass",
];

export const HANDRAIL_TYPES = [
    "Round stainless steel", "Flat rectangular handrail", "Brushed gold",
    "Wooden handrail", "Illuminated handrail", "No handrail",
];

export const MIRROR_TYPES = [
    "Full-height mirror", "Half-height mirror", "Rear-wall mirror",
    "Side-wall mirror", "Bronze mirror", "Smoked mirror", "Decorative mirror", "None",
];

export class StudioController {
    constructor({ elevator3D, audio, onSelectModel, onSimulateFloor, getCanvasSnapshot }) {
        this.elevator3D = elevator3D;
        this.audio = audio;
        this.onSelectModel = onSelectModel;
        this.onSimulateFloor = onSimulateFloor;
        this.getCanvasSnapshot = getCanvasSnapshot;

        this.config = { ...DEFAULT_CONFIG };
        this.baselineSnapshot = { ...DEFAULT_CONFIG };
        this.showingBefore = false;
        this.undoStack = [];
        this.redoStack = [];
        this.initialized = false;
        this.applyTimer = null;
    }

    init() {
        if (this.initialized) return;
        this.initialized = true;
        this.populateOptionGrids();
        this.bindEvents();
        this.restoreFromUrlIfPresent();
        this.syncUI();
    }

    pushHistory() {
        this.undoStack.push(JSON.stringify(this.config));
        if (this.undoStack.length > 40) this.undoStack.shift();
        this.redoStack = [];
        this.updateHistoryButtons();
    }

    updateHistoryButtons() {
        const uBtn = document.getElementById("btnStudioUndo");
        const rBtn = document.getElementById("btnStudioRedo");
        if (uBtn) uBtn.disabled = this.undoStack.length === 0;
        if (rBtn) rBtn.disabled = this.redoStack.length === 0;
    }

    undo() {
        if (!this.undoStack.length) return;
        this.redoStack.push(JSON.stringify(this.config));
        this.config = JSON.parse(this.undoStack.pop());
        this.syncUI();
        this.scheduleApply(false);
        this.updateHistoryButtons();
    }

    redo() {
        if (!this.redoStack.length) return;
        this.undoStack.push(JSON.stringify(this.config));
        this.config = JSON.parse(this.redoStack.pop());
        this.syncUI();
        this.scheduleApply(false);
        this.updateHistoryButtons();
    }

    setModelAndDefaults(slug, preserveFinishes = false) {
        const spec = MODEL_SPECS.find((m) => m.slug === slug) || MODEL_SPECS[0];
        this.pushHistory();
        this.config.modelSlug = spec.slug;
        Object.assign(this.config, spec.defaults);
        if (!preserveFinishes) {
            if (spec.slug === "industrial-freight") {
                this.config.wallLeft = this.config.wallRight = this.config.wallRear = "Textured architectural panels";
                this.config.flooring = "Industrial checker plate";
                this.config.doorFinish = "Matte black";
                this.config.handrailType = "No handrail";
            } else if (spec.slug === "hospital-elevator") {
                this.config.wallLeft = this.config.wallRight = this.config.wallRear = "Hairline stainless steel";
                this.config.flooring = "Anti-skid flooring";
                this.config.doorMechanism = "Telescopic opening";
                this.config.handrailPlacement = "3-Wall wrap";
            } else if (spec.slug === "glass-panoramic" || spec.slug === "capsule-elevator") {
                this.config.wallRear = "Clear glass";
                this.config.doorFinish = "Transparent glass";
            }
        }
        this.baselineSnapshot = { ...this.config };
        this.syncUI();
        this.scheduleApply(true);
    }

    updateField(key, val, recordHistory = true) {
        if (recordHistory) this.pushHistory();
        this.config[key] = val;
        this.showingBefore = false;
        this.syncValidation();
        this.scheduleApply(false);
    }

    scheduleApply(reloadModel = false) {
        clearTimeout(this.applyTimer);
        this.applyTimer = setTimeout(async () => {
            if (reloadModel && this.onSelectModel) {
                await this.onSelectModel(this.config.modelSlug);
            }
            if (this.elevator3D) {
                const targetCfg = this.showingBefore ? this.baselineSnapshot : this.config;
                await this.elevator3D.applyConfig(targetCfg);
            }
            this.updateSummaryUI();
        }, 40);
    }

    populateOptionGrids() {
        // Wall Swatches
        const wallGrid = document.getElementById("studioWallGrid");
        if (wallGrid) {
            wallGrid.innerHTML = WALL_MATERIALS.map((name) => {
                const sw = (MATERIAL_CATALOG[name] && MATERIAL_CATALOG[name].swatch) || "#C9CDD2";
                return `<button type="button" class="mat-pill" data-wall="${name}"><span class="swatch-chip" style="background:${sw}"></span><span>${name}</span></button>`;
            }).join("");
        }

        // Floor Swatches
        const floorGrid = document.getElementById("studioFloorGrid");
        if (floorGrid) {
            floorGrid.innerHTML = FLOOR_MATERIALS.map((name) => {
                const sw = (MATERIAL_CATALOG[name] && MATERIAL_CATALOG[name].swatch) || "#EAE7E0";
                return `<button type="button" class="mat-pill" data-floor-mat="${name}"><span class="swatch-chip" style="background:${sw}"></span><span>${name}</span></button>`;
            }).join("");
        }

        // Ceiling Grid
        const ceilGrid = document.getElementById("studioCeilingGrid");
        if (ceilGrid) {
            ceilGrid.innerHTML = CEILING_STYLES.map((name) =>
                `<button type="button" class="mat-pill" data-ceiling="${name}"><span>${name}</span></button>`
            ).join("");
        }

        // RAL Swatches
        const ralGrid = document.getElementById("studioRalGrid");
        if (ralGrid) {
            ralGrid.innerHTML = RAL_SWATCHES.map((r) =>
                `<button type="button" class="mat-pill" data-ral="${r.hex}" title="${r.name}"><span class="swatch-chip" style="background:${r.hex}"></span><span>${r.code}</span></button>`
            ).join("");
        }

        // Elevator Types Select
        const typeSel = document.getElementById("stModelSlug");
        if (typeSel) {
            typeSel.innerHTML = MODEL_SPECS.map((m) => `<option value="${m.slug}">${m.name}</option>`).join("");
        }

        const doorMechSel = document.getElementById("stDoorMech");
        if (doorMechSel) {
            doorMechSel.innerHTML = DOOR_MECHANISMS.map((d) => `<option value="${d}">${d}</option>`).join("");
        }

        const doorFinSel = document.getElementById("stDoorFinish");
        if (doorFinSel) {
            doorFinSel.innerHTML = DOOR_FINISHES.map((d) => `<option value="${d}">${d}</option>`).join("");
        }

        const railSel = document.getElementById("stHandrailType");
        if (railSel) {
            railSel.innerHTML = HANDRAIL_TYPES.map((h) => `<option value="${h}">${h}</option>`).join("");
        }

        const mirSel = document.getElementById("stMirrorType");
        if (mirSel) {
            mirSel.innerHTML = MIRROR_TYPES.map((m) => `<option value="${m}">${m}</option>`).join("");
        }
    }

    bindEvents() {
        // Studio Dock Tabs
        document.querySelectorAll(".studio-tab").forEach((tab) => {
            tab.addEventListener("click", () => {
                const pane = tab.getAttribute("data-pane");
                document.querySelectorAll(".studio-tab").forEach((t) => t.classList.toggle("active", t === tab));
                document.querySelectorAll(".studio-pane").forEach((p) => p.classList.toggle("active", p.id === `pane-${pane}`));
            });
        });

        // Mobile Drawer Toggle
        const drawerBtn = document.getElementById("btnStudioMobileDrawer");
        const dock = document.getElementById("studioDock");
        if (drawerBtn && dock) {
            drawerBtn.addEventListener("click", () => {
                dock.classList.toggle("mobile-collapsed");
                drawerBtn.textContent = dock.classList.contains("mobile-collapsed") ? "Open Studio Controls" : "Collapse Controls";
            });
        }

        // Model Type Change
        document.getElementById("stModelSlug")?.addEventListener("change", (e) => {
            this.setModelAndDefaults(e.target.value, false);
        });

        // Surface Wall Selection
        document.getElementById("studioWallGrid")?.addEventListener("click", (e) => {
            const btn = e.target.closest("[data-wall]");
            if (!btn || btn.disabled) return;
            const mat = btn.getAttribute("data-wall");
            const target = this.config.wallTarget;
            this.pushHistory();
            if (target === "All walls") {
                this.config.wallLeft = this.config.wallRight = this.config.wallRear = mat;
            } else if (target === "Left wall") this.config.wallLeft = mat;
            else if (target === "Right wall") this.config.wallRight = mat;
            else if (target === "Rear wall") this.config.wallRear = mat;
            else if (target === "Front framing") this.config.frontFraming = mat;
            else if (target === "Corner profiles") this.config.cornerProfiles = mat;
            else if (target === "Skirting") this.config.skirting = mat;
            else if (target === "Decorative strips") this.config.decorativeStrips = mat;
            this.syncUI();
            this.scheduleApply(false);
        });

        document.getElementById("stWallTarget")?.addEventListener("change", (e) => {
            this.config.wallTarget = e.target.value;
            this.syncUI();
        });

        document.getElementById("studioFloorGrid")?.addEventListener("click", (e) => {
            const btn = e.target.closest("[data-floor-mat]");
            if (!btn) return;
            this.updateField("flooring", btn.getAttribute("data-floor-mat"));
            this.syncUI();
        });

        document.getElementById("studioCeilingGrid")?.addEventListener("click", (e) => {
            const btn = e.target.closest("[data-ceiling]");
            if (!btn) return;
            this.updateField("ceilingStyle", btn.getAttribute("data-ceiling"));
            this.syncUI();
        });

        document.getElementById("studioRalGrid")?.addEventListener("click", (e) => {
            const btn = e.target.closest("[data-ral]");
            if (!btn) return;
            const hex = btn.getAttribute("data-ral");
            if (this.config.customTarget === "None") this.config.customTarget = "All customized surfaces";
            this.updateField("customHex", hex);
            this.syncUI();
        });

        // Direct Form Bindings
        const bind = (id, key, type = "str") => {
            const el = document.getElementById(id);
            if (!el) return;
            const evt = el.type === "range" || el.type === "text" || el.type === "number" || el.type === "color" ? "input" : "change";
            el.addEventListener(evt, () => {
                let val = el.type === "checkbox" ? el.checked : el.value;
                if (type === "num") val = Number(val);
                this.updateField(key, val, evt === "change");
                this.syncDimensionLabel();
            });
        };

        bind("stDesignName", "designName");
        bind("stWidthMm", "widthMm", "num");
        bind("stDepthMm", "depthMm", "num");
        bind("stHeightMm", "heightMm", "num");
        bind("stDoorWidthMm", "doorWidthMm", "num");
        bind("stDoorHeightMm", "doorHeightMm", "num");
        bind("stFloors", "floors", "num");
        bind("stCapacity", "capacity", "num");
        bind("stRatedLoad", "ratedLoadKg", "num");
        bind("stTravelM", "travelMeters", "num");
        bind("stDoorDir", "doorDirection");
        bind("stEntranceCfg", "entranceConfig");
        bind("stShowDims", "showDimensions");
        bind("stFloorBorder", "floorBorder");
        bind("stFloorTint", "floorTint");
        bind("stKelvin", "lightKelvin", "num");
        bind("stBrightness", "lightBrightness", "num");
        bind("stRgbEnabled", "rgbEnabled");
        bind("stRgbColor", "rgbColor");
        bind("stLightFloor", "lightFloor");
        bind("stLightWall", "lightWall");
        bind("stLightCeiling", "lightCeiling");
        bind("stEmergencyLight", "emergencyLight");
        bind("stDoorMech", "doorMechanism");
        bind("stDoorFinish", "doorFinish");
        bind("stDoorCustomColor", "doorCustomColor");
        bind("stHandrailType", "handrailType");
        bind("stHandrailPlace", "handrailPlacement");
        bind("stHandrailHeight", "handrailHeightMm", "num");
        bind("stMirrorType", "mirrorType");
        bind("stCopType", "copType");
        bind("stCopBtnShape", "copButtonShape");
        bind("stCopBtnColor", "copButtonColor");
        bind("stCopBacklight", "copBacklightColor");
        bind("stCopMaterial", "copPanelMaterial");
        bind("stCopDisplay", "copDisplayTech");
        bind("stCopPos", "copPosition");
        bind("stCopLayout", "copLayout");
        bind("stAccInfo", "accInfoScreen");
        bind("stAccVent", "accVentGrille");
        bind("stAccFan", "accCabinFan");
        bind("stAccCard", "accCardReader");
        bind("stAccArt", "accArtwork");
        bind("stAccBrand", "accBranding");
        bind("stAccSeat", "accAccessibilitySeat");
        bind("stAccMusic", "accMusic");
        bind("stCustomTarget", "customTarget");
        bind("stCustomHex", "customHex");
        bind("stCustomHexText", "customHex");
        bind("stCustomMetal", "customMetalness", "num");
        bind("stCustomRough", "customRoughness", "num");
        bind("stCustomGloss", "customGloss", "num");
        bind("stCustomScale", "customTexScale", "num");

        document.getElementById("stAccMusic")?.addEventListener("change", (e) => {
            if (this.audio) this.audio.setAmbientMusic(e.target.checked);
        });

        // RGB sliders sync to customHex
        ["stCustomR", "stCustomG", "stCustomB"].forEach((id) => {
            document.getElementById(id)?.addEventListener("input", () => {
                const r = Number(document.getElementById("stCustomR").value || 0).toString(16).padStart(2, "0");
                const g = Number(document.getElementById("stCustomG").value || 0).toString(16).padStart(2, "0");
                const b = Number(document.getElementById("stCustomB").value || 0).toString(16).padStart(2, "0");
                this.updateField("customHex", `#${r}${g}${b}`.toUpperCase(), false);
                this.syncUI();
            });
        });

        // Custom Brand Logo Upload
        document.getElementById("stLogoUpload")?.addEventListener("change", (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
                this.config.customLogoDataUrl = reader.result;
                this.elevator3D?.setCustomLogo(reader.result);
                window.LavishUI?.toast("Custom branding logo applied to cabin plaque.", "success");
            };
            reader.readAsDataURL(file);
        });

        // Interactive Studio COP Simulator Buttons (G .. 07, Open, Close, Demo Alarm/Comm)
        document.querySelectorAll(".cop-sim-btn[data-sim-floor]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const fl = Number(btn.getAttribute("data-sim-floor"));
                document.querySelectorAll(".cop-sim-btn[data-sim-floor]").forEach((b) => b.classList.toggle("lit", b === btn));
                this.audio?.playButtonClick();
                this.elevator3D?.setActiveFloorButton(fl);
                if (this.onSimulateFloor) this.onSimulateFloor(fl);
                const lbl = fl === 0 ? "Ground Floor" : `Floor 0${fl}`;
                this.audio?.announceFloor(`Simulated cabin call: ${lbl}`);
            });
        });

        document.getElementById("stSimDoorOpen")?.addEventListener("click", () => {
            this.audio?.playButtonClick();
            this.config.doorsOpen = true;
            if (this.elevator3D) this.elevator3D.doorsOpen = true;
            this.audio?.playDoorGlide(true);
        });

        document.getElementById("stSimDoorClose")?.addEventListener("click", () => {
            this.audio?.playButtonClick();
            this.config.doorsOpen = false;
            if (this.elevator3D) this.elevator3D.doorsOpen = false;
            this.audio?.playDoorGlide(false);
        });

        document.getElementById("stSimVoice")?.addEventListener("click", () => {
            if (!this.audio?.enabled) {
                window.LavishUI?.toast("Enable Audio on the right elevator panel first to preview voice announcements.", "info");
                return;
            }
            this.audio.announceFloor("LAVISH Cabin Audio Check. Doors opening. Going up.");
        });

        document.getElementById("stSimAlarmDemo")?.addEventListener("click", () => {
            this.audio?.playButtonClick();
            window.LavishUI?.toast("DEMO ONLY: Cabin Alarm simulation active. No real emergency service is contacted.", "info");
        });

        document.getElementById("stSimCommDemo")?.addEventListener("click", () => {
            this.audio?.playButtonClick();
            window.LavishUI?.toast("DEMO ONLY: Intercom indicator illuminated. Demonstration mode only.", "info");
        });

        // Topbar & Management Actions (Section M)
        document.getElementById("btnStudioDoors")?.addEventListener("click", () => {
            this.config.doorsOpen = !this.config.doorsOpen;
            if (this.elevator3D) this.elevator3D.doorsOpen = this.config.doorsOpen;
            this.audio?.playDoorGlide(this.config.doorsOpen);
        });

        document.getElementById("btnStudioUndo")?.addEventListener("click", () => this.undo());
        document.getElementById("btnStudioRedo")?.addEventListener("click", () => this.redo());

        document.getElementById("btnStudioReset")?.addEventListener("click", () => {
            this.pushHistory();
            this.config = { ...DEFAULT_CONFIG };
            this.baselineSnapshot = { ...DEFAULT_CONFIG };
            this.showingBefore = false;
            this.syncUI();
            this.scheduleApply(true);
            window.LavishUI?.toast("Configuration reset to architectural baseline.", "info");
        });

        document.getElementById("btnStudioBeforeAfter")?.addEventListener("click", (e) => {
            this.showingBefore = !this.showingBefore;
            e.currentTarget.classList.toggle("active", this.showingBefore);
            e.currentTarget.textContent = this.showingBefore ? "Viewing: Before (Click for After)" : "Before / After";
            this.scheduleApply(false);
        });

        document.getElementById("btnStudioSave")?.addEventListener("click", () => this.saveCurrentDesign(false));
        document.getElementById("btnStudioDuplicate")?.addEventListener("click", () => {
            this.pushHistory();
            this.config.designName = `${this.config.designName || "Design"} (Copy)`;
            this.syncUI();
            this.saveCurrentDesign(true);
        });
        document.getElementById("btnStudioLoadSaved")?.addEventListener("click", () => this.openLoadSavedModal());
        document.getElementById("btnStudioCompare")?.addEventListener("click", () => this.openCompareModal());
        document.getElementById("btnStudioSnapshot")?.addEventListener("click", () => this.downloadRender());
        document.getElementById("btnStudioPdf")?.addEventListener("click", () => this.generatePdfSpec());
        document.getElementById("btnStudioShare")?.addEventListener("click", () => this.shareConfig());
        document.getElementById("btnStudioQuote")?.addEventListener("click", () => this.openQuoteModal());
        document.getElementById("btnStudioFullscreen")?.addEventListener("click", () => {
            const el = document.documentElement;
            if (!document.fullscreenElement) el.requestFullscreen?.().catch(() => {});
            else document.exitFullscreen?.().catch(() => {});
        });
    }

    syncUI() {
        const setVal = (id, v) => {
            const el = document.getElementById(id);
            if (!el) return;
            if (el.type === "checkbox") el.checked = Boolean(v);
            else el.value = v ?? "";
        };
        const c = this.config;
        setVal("stDesignName", c.designName);
        setVal("stModelSlug", c.modelSlug);
        setVal("stWidthMm", c.widthMm);
        setVal("stDepthMm", c.depthMm);
        setVal("stHeightMm", c.heightMm);
        setVal("stDoorWidthMm", c.doorWidthMm);
        setVal("stDoorHeightMm", c.doorHeightMm);
        setVal("stFloors", c.floors);
        setVal("stCapacity", c.capacity);
        setVal("stRatedLoad", c.ratedLoadKg);
        setVal("stTravelM", c.travelMeters);
        setVal("stDoorDir", c.doorDirection);
        setVal("stEntranceCfg", c.entranceConfig);
        setVal("stShowDims", c.showDimensions);
        setVal("stWallTarget", c.wallTarget);
        setVal("stFloorBorder", c.floorBorder);
        setVal("stKelvin", c.lightKelvin);
        setVal("stBrightness", c.lightBrightness);
        setVal("stRgbEnabled", c.rgbEnabled);
        setVal("stRgbColor", c.rgbColor);
        setVal("stLightFloor", c.lightFloor);
        setVal("stLightWall", c.lightWall);
        setVal("stLightCeiling", c.lightCeiling);
        setVal("stEmergencyLight", c.emergencyLight);
        setVal("stDoorMech", c.doorMechanism);
        setVal("stDoorFinish", c.doorFinish);
        setVal("stHandrailType", c.handrailType);
        setVal("stHandrailPlace", c.handrailPlacement);
        setVal("stHandrailHeight", c.handrailHeightMm);
        setVal("stMirrorType", c.mirrorType);
        setVal("stCopType", c.copType);
        setVal("stCopBtnShape", c.copButtonShape);
        setVal("stCopBtnColor", c.copButtonColor);
        setVal("stCopBacklight", c.copBacklightColor);
        setVal("stCopMaterial", c.copPanelMaterial);
        setVal("stCopDisplay", c.copDisplayTech);
        setVal("stCopPos", c.copPosition);
        setVal("stCopLayout", c.copLayout);
        setVal("stAccInfo", c.accInfoScreen);
        setVal("stAccVent", c.accVentGrille);
        setVal("stAccFan", c.accCabinFan);
        setVal("stAccCard", c.accCardReader);
        setVal("stAccArt", c.accArtwork);
        setVal("stAccBrand", c.accBranding);
        setVal("stAccSeat", c.accAccessibilitySeat);
        setVal("stAccMusic", c.accMusic);
        setVal("stCustomTarget", c.customTarget);
        setVal("stCustomHex", c.customHex);
        setVal("stCustomHexText", c.customHex);
        setVal("stCustomMetal", c.customMetalness);
        setVal("stCustomRough", c.customRoughness);
        setVal("stCustomGloss", c.customGloss);
        setVal("stCustomScale", c.customTexScale);

        // Sync RGB sliders from hex
        if (/^#[0-9A-Fa-f]{6}$/.test(c.customHex || "")) {
            setVal("stCustomR", parseInt(c.customHex.slice(1, 3), 16));
            setVal("stCustomG", parseInt(c.customHex.slice(3, 5), 16));
            setVal("stCustomB", parseInt(c.customHex.slice(5, 7), 16));
        }

        // Highlight active wall/floor/ceiling pills
        let activeWall = c.wallRear;
        if (c.wallTarget === "Left wall") activeWall = c.wallLeft;
        else if (c.wallTarget === "Right wall") activeWall = c.wallRight;
        else if (c.wallTarget === "Front framing") activeWall = c.frontFraming;
        else if (c.wallTarget === "Corner profiles") activeWall = c.cornerProfiles;
        else if (c.wallTarget === "Skirting") activeWall = c.skirting;
        else if (c.wallTarget === "Decorative strips") activeWall = c.decorativeStrips;

        const isFreight = c.modelSlug === "industrial-freight";
        document.querySelectorAll("#studioWallGrid [data-wall]").forEach((b) => {
            const w = b.getAttribute("data-wall");
            b.classList.toggle("active", w === activeWall);
            b.disabled = isFreight && w.toLowerCase().includes("glass");
        });
        document.querySelectorAll("#studioFloorGrid [data-floor-mat]").forEach((b) => {
            b.classList.toggle("active", b.getAttribute("data-floor-mat") === c.flooring);
        });
        document.querySelectorAll("#studioCeilingGrid [data-ceiling]").forEach((b) => {
            b.classList.toggle("active", b.getAttribute("data-ceiling") === c.ceilingStyle);
        });

        this.syncDimensionLabel();
        this.syncValidation();
        this.updateSummaryUI();
    }

    syncDimensionLabel() {
        const lbl = document.getElementById("studioDimReadout");
        if (lbl) {
            lbl.textContent = `${this.config.widthMm} × ${this.config.depthMm} × ${this.config.heightMm} mm · Door ${this.config.doorWidthMm}×${this.config.doorHeightMm} mm · ${this.config.capacity}P / ${this.config.ratedLoadKg} kg`;
        }
    }

    syncValidation() {
        const { warnings, isConceptual } = validateConfiguration(this.config);
        const box = document.getElementById("studioValidationNote");
        if (!box) return;
        if (!warnings.length) {
            box.style.display = "none";
        } else {
            box.style.display = "block";
            box.textContent = `${isConceptual ? "[CONCEPTUAL PREVIEW] " : ""}${warnings.join(" ")}`;
        }
    }

    updateSummaryUI() {
        const spec = MODEL_SPECS.find((m) => m.slug === this.config.modelSlug) || MODEL_SPECS[0];
        const sumEl = document.getElementById("studioSummaryLine");
        if (sumEl) {
            sumEl.textContent = `${spec.name} · ${this.config.wallRear} · ${this.config.flooring} · ${this.config.ceilingStyle}`;
        }
    }

    getLocalDesigns() {
        try { return JSON.parse(localStorage.getItem(LOCAL_SAVES_KEY) || "[]"); } catch { return []; }
    }

    async fetchAllSavedDesigns() {
        const local = this.getLocalDesigns();
        let remote = [];
        const user = window.LavishAPI?.getStoredUser?.();
        if (user && user.role === "Customer") {
            try {
                const dash = await window.LavishAPI.get("/api/customer/dashboard");
                remote = (dash.customizations || []).map((c) => ({
                    ...(c.configuration || {}),
                    customization_id: c.customization_id,
                    model_id: c.model_id,
                    source: "Account",
                    savedAt: c.created_at,
                }));
            } catch {}
        }
        return [...remote, ...local];
    }

    async saveCurrentDesign(isDuplicate = false) {
        const spec = MODEL_SPECS.find((m) => m.slug === this.config.modelSlug) || MODEL_SPECS[0];
        const entry = {
            ...this.config,
            modelName: spec.name,
            savedAt: new Date().toISOString(),
            source: "Local",
        };
        const list = this.getLocalDesigns();
        list.unshift(entry);
        localStorage.setItem(LOCAL_SAVES_KEY, JSON.stringify(list.slice(0, 16)));

        const user = window.LavishAPI?.getStoredUser?.();
        if (user && user.role === "Customer") {
            try {
                const modelsRes = await window.LavishAPI.get("/api/public/models", { auth: false }).catch(() => null);
                const dbModel = modelsRes?.models?.find((m) => m.model_slug === this.config.modelSlug);
                if (dbModel) {
                    await window.LavishAPI.post("/api/customer/customizations", {
                        model_id: dbModel.model_id,
                        configuration: entry,
                    });
                    window.LavishUI?.toast(isDuplicate ? "Duplicated & synced to Customer Account!" : "Design saved to your LAVISH Customer Account!", "success");
                    return;
                }
            } catch {}
        }
        window.LavishUI?.toast(isDuplicate ? "Duplicated & saved locally. Sign in as Customer to sync to your account." : "Design saved locally! Sign in as Customer to sync across devices.", "info");
    }

    async openLoadSavedModal() {
        const modal = document.getElementById("studioGenericModal");
        const title = document.getElementById("studioModalTitle");
        const body = document.getElementById("studioModalBody");
        if (!modal || !body) return;
        title.textContent = "Load Saved Elevator Configuration";
        const items = await this.fetchAllSavedDesigns();
        if (!items.length) {
            body.innerHTML = `<p style="color:var(--text-muted)">No saved configurations found yet. Save your current studio build first.</p>`;
        } else {
            body.innerHTML = `<div style="display:flex;flex-direction:column;gap:8px;">
                ${items.map((item, idx) => `
                    <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;border:1px solid var(--border-hairline);gap:12px;">
                        <div>
                            <strong style="display:block;">${window.LavishUI.escapeHtml(item.designName || "Custom Build")}</strong>
                            <small style="color:var(--text-muted);">${window.LavishUI.escapeHtml(item.modelName || item.modelSlug)} · ${window.LavishUI.escapeHtml(item.wallRear || "")} / ${window.LavishUI.escapeHtml(item.flooring || "")} (${item.source || "Local"})</small>
                        </div>
                        <button type="button" class="btn-arch btn-arch-gold btn-load-item" data-idx="${idx}" style="padding:8px 14px;">Restore</button>
                    </div>
                `).join("")}
            </div>`;
            body.querySelectorAll(".btn-load-item").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const picked = items[Number(btn.getAttribute("data-idx"))];
                    if (picked) {
                        this.pushHistory();
                        this.config = { ...DEFAULT_CONFIG, ...picked };
                        this.syncUI();
                        this.scheduleApply(true);
                        modal.classList.remove("open");
                        window.LavishUI?.toast(`Restored "${this.config.designName}"`, "success");
                    }
                });
            });
        }
        modal.classList.add("open");
    }

    async openCompareModal() {
        const modal = document.getElementById("studioGenericModal");
        const title = document.getElementById("studioModalTitle");
        const body = document.getElementById("studioModalBody");
        if (!modal || !body) return;
        title.textContent = "Compare Two Configurations";
        const items = await this.fetchAllSavedDesigns();
        const a = this.config;
        const b = items.find((x) => x.designName !== a.designName) || items[0];
        if (!b) {
            body.innerHTML = `<p style="color:var(--text-muted)">Save at least one design to compare side-by-side against your active workspace.</p>`;
        } else {
            const rows = [
                ["Design Name", a.designName, b.designName],
                ["Elevator Type", a.modelSlug, b.modelSlug],
                ["Dimensions (mm)", `${a.widthMm}×${a.depthMm}×${a.heightMm}`, `${b.widthMm}×${b.depthMm}×${b.heightMm}`],
                ["Rear Wall", a.wallRear, b.wallRear],
                ["Flooring", a.flooring, b.flooring],
                ["Ceiling", a.ceilingStyle, b.ceilingStyle],
                ["Door Type", a.doorMechanism, b.doorMechanism],
                ["Door Finish", a.doorFinish, b.doorFinish],
                ["Handrail", a.handrailType, b.handrailType],
                ["Mirror", a.mirrorType, b.mirrorType],
                ["COP System", a.copType, b.copType],
            ];
            body.innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:0.84rem;">
                <thead><tr style="border-bottom:1px solid var(--border-accent);color:var(--accent);text-align:left;"><th style="padding:8px;">Attribute</th><th style="padding:8px;">Active Studio</th><th style="padding:8px;">Saved Comparison</th></tr></thead>
                <tbody>${rows.map(([k, v1, v2]) => `<tr style="border-bottom:1px solid var(--border-hairline);"><td style="padding:8px;color:var(--text-muted);">${k}</td><td style="padding:8px;">${window.LavishUI.escapeHtml(v1)}</td><td style="padding:8px;">${window.LavishUI.escapeHtml(v2)}</td></tr>`).join("")}</tbody>
            </table>`;
        }
        modal.classList.add("open");
    }

    downloadRender() {
        const dataUrl = this.getCanvasSnapshot?.();
        if (!dataUrl) {
            window.LavishUI?.toast("3D snapshot unavailable right now.", "error");
            return;
        }
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = `LAVISH-${(this.config.designName || "lift").replace(/[^a-z0-9_-]/gi, "_")}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.LavishUI?.toast("High-resolution 3D PNG exported.", "success");
    }

    generatePdfSpec() {
        const spec = MODEL_SPECS.find((m) => m.slug === this.config.modelSlug) || MODEL_SPECS[0];
        const snap = this.getCanvasSnapshot?.();
        const { warnings, isConceptual } = validateConfiguration(this.config);
        const c = this.config;
        const win = window.open("", "_blank", "width=960,height=800");
        if (!win) {
            window.LavishUI?.toast("Allow pop-ups to generate PDF specification sheet.", "error");
            return;
        }
        win.document.write(`<!DOCTYPE html><html><head><title>LAVISH Specification — ${window.LavishUI.escapeHtml(c.designName)}</title>
        <style>
            body{font-family:Inter,Arial,sans-serif;padding:36px;color:#111;line-height:1.5;}
            h1{font-size:24px;letter-spacing:0.16em;margin:0;}
            .sub{color:#876541;font-size:12px;text-transform:uppercase;letter-spacing:0.14em;margin-bottom:20px;}
            .grid{display:grid;grid-template-columns:1fr 1fr;gap:24px;align-items:start;}
            img{width:100%;border:1px solid #ccc;background:#08090b;}
            table{width:100%;border-collapse:collapse;font-size:13px;margin-top:14px;}
            th,td{border:1px solid #ddd;padding:8px 10px;text-align:left;}
            th{background:#f7f6f2;width:42%;}
            .note{margin-top:18px;padding:10px 14px;background:#f7f6f2;border-left:3px solid #876541;font-size:12px;}
        </style></head><body>
        <h1>LAVISH</h1>
        <div class="sub">Customized Elevator Architectural Specification Sheet</div>
        <div class="grid">
            <div>${snap ? `<img src="${snap}" alt="3D Render">` : ""}</div>
            <div>
                <table>
                    <tr><th>Design Title</th><td>${window.LavishUI.escapeHtml(c.designName)}</td></tr>
                    <tr><th>Elevator Series</th><td>${window.LavishUI.escapeHtml(spec.name)} (${window.LavishUI.escapeHtml(spec.category)})</td></tr>
                    <tr><th>Cabin Dimensions</th><td>${c.widthMm} × ${c.depthMm} × ${c.heightMm} mm</td></tr>
                    <tr><th>Entrance</th><td>${c.doorWidthMm} × ${c.doorHeightMm} mm · ${window.LavishUI.escapeHtml(c.entranceConfig)}</td></tr>
                    <tr><th>Stops / Load</th><td>${c.floors} Stops · ${c.capacity} Passengers (${c.ratedLoadKg} kg)</td></tr>
                    <tr><th>Cabin Walls</th><td>L: ${c.wallLeft} / R: ${c.wallRight} / Back: ${c.wallRear}</td></tr>
                    <tr><th>Flooring &amp; Border</th><td>${c.flooring} (${c.floorBorder})</td></tr>
                    <tr><th>Ceiling &amp; Lighting</th><td>${c.ceilingStyle} · ${c.lightKelvin}K (${c.lightBrightness}%)</td></tr>
                    <tr><th>Doors</th><td>${c.doorMechanism} — ${c.doorFinish}</td></tr>
                    <tr><th>Handrail &amp; Mirror</th><td>${c.handrailType} (${c.handrailPlacement}) · ${c.mirrorType}</td></tr>
                    <tr><th>Control Panel</th><td>${c.copType} (${c.copPanelMaterial}) · ${c.copDisplayTech}</td></tr>
                    <tr><th>Pricing</th><td>Prepared upon official engineering quotation review</td></tr>
                </table>
            </div>
        </div>
        <div class="note">
            ${isConceptual ? "<strong>Conceptual Configuration Preview:</strong> Selected dimensional combinations require final engineering validation.<br>" : ""}
            ${warnings.length ? `<strong>Engineering Notes:</strong> ${window.LavishUI.escapeHtml(warnings.join(" "))}<br>` : ""}
            Generated on ${new Date().toLocaleString("en-IN")} · LAVISH Customized Elevator Solutions
        </div>
        <script>window.onload = () => window.print();</script>
        </body></html>`);
        win.document.close();
    }

    shareConfig() {
        const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(this.config))));
        const url = `${window.location.origin}/?cfg=${encodeURIComponent(encoded)}#floor-3`;
        navigator.clipboard?.writeText(url).then(
            () => window.LavishUI?.toast("Shareable 3D configuration link copied to clipboard!", "success"),
            () => window.LavishUI?.toast("Share link generated in address bar.", "info")
        );
        window.history.replaceState({}, "", `?cfg=${encodeURIComponent(encoded)}#floor-3`);
    }

    async restoreFromUrlIfPresent() {
        const params = new URLSearchParams(window.location.search);
        const custId = params.get("customizationId");
        if (custId && window.LavishAPI?.getToken?.()) {
            try {
                const res = await window.LavishAPI.get(`/api/customer/customizations/${encodeURIComponent(custId)}`);
                if (res?.customization?.configuration) {
                    this.config = { ...DEFAULT_CONFIG, ...res.customization.configuration };
                    this.syncUI();
                    this.scheduleApply(true);
                    return;
                }
            } catch {}
        }
        const cfgStr = params.get("cfg");
        if (cfgStr) {
            try {
                const decoded = JSON.parse(decodeURIComponent(escape(atob(cfgStr))));
                this.config = { ...DEFAULT_CONFIG, ...decoded };
                return;
            } catch {}
        }
        const liftSlug = params.get("lift");
        if (liftSlug && MODEL_SPECS.some((m) => m.slug === liftSlug)) {
            this.setModelAndDefaults(liftSlug, false);
        }
    }

    openQuoteModal() {
        const modal = document.getElementById("showroomQuoteModal");
        if (!modal) return;
        const user = window.LavishAPI?.getStoredUser?.();
        if (user) {
            const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ""; };
            set("sqName", user.full_name);
            set("sqEmail", user.email);
            set("sqPhone", user.phone);
        }
        const summary = document.getElementById("sqConfigSummary");
        const spec = MODEL_SPECS.find((m) => m.slug === this.config.modelSlug) || MODEL_SPECS[0];
        if (summary) {
            summary.textContent = `${spec.name} · ${this.config.widthMm}×${this.config.depthMm}×${this.config.heightMm} mm · ${this.config.floors} Stops · ${this.config.wallRear} / ${this.config.flooring} / ${this.config.ceilingStyle}`;
        }
        modal.classList.add("open");
    }
}
