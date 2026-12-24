/**
 * LAVISH Enterprise ERP Shell Utilities (erp-shell.js)
 * Shared by Admin, Employee & Customer dashboards:
 * - IST Clock (Asia/Kolkata)
 * - Light / Dark Dashboard Theme Switcher
 * - Global Section & Row Search
 * - Profile Dropdown & Breadcrumb Sync
 * - Chart.js Theme-Aware Wrapper
 * - Branded 18-Report PDF / Excel Exporter
 */
(function (global) {
    const THEME_KEY = "lavish_dash_theme";

    function initTheme() {
        const body = document.body;
        if (!body || !body.classList.contains("dash-body")) return;
        const saved = localStorage.getItem(THEME_KEY) || "light";
        body.setAttribute("data-theme", saved);

        const toggleBtn = document.getElementById("themeToggleBtn");
        if (toggleBtn) {
            const syncIcon = () => {
                const dark = body.getAttribute("data-theme") === "dark";
                toggleBtn.innerHTML = dark
                    ? '<i class="fa-solid fa-sun"></i>'
                    : '<i class="fa-solid fa-moon"></i>';
                toggleBtn.title = dark ? "Switch to Light Mode" : "Switch to Dark Mode";
            };
            syncIcon();
            toggleBtn.addEventListener("click", () => {
                const next = body.getAttribute("data-theme") === "dark" ? "light" : "dark";
                body.setAttribute("data-theme", next);
                localStorage.setItem(THEME_KEY, next);
                syncIcon();
                document.dispatchEvent(new CustomEvent("lavish:themechange", { detail: { theme: next } }));
            });
        }
    }

    function initIstClock() {
        const el = document.getElementById("istClockPill");
        if (!el) return;
        const update = () => {
            const now = new Date();
            const datePart = new Intl.DateTimeFormat("en-IN", {
                timeZone: "Asia/Kolkata",
                day: "2-digit",
                month: "short",
                year: "numeric"
            }).format(now);
            const timePart = new Intl.DateTimeFormat("en-IN", {
                timeZone: "Asia/Kolkata",
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
                hour12: true
            }).format(now);
            el.textContent = `${datePart} · ${timePart} IST`;
        };
        update();
        setInterval(update, 1000);
    }

    function initProfileMenu() {
        const chip = document.getElementById("userProfileChip");
        const menu = document.getElementById("profileDropdownMenu");
        if (!chip || !menu) return;
        chip.addEventListener("click", (e) => {
            e.stopPropagation();
            menu.classList.toggle("open");
        });
        document.addEventListener("click", () => menu.classList.remove("open"));
    }

    function setBreadcrumb(label) {
        const bc = document.getElementById("dashBreadcrumbCurrent");
        if (bc) bc.textContent = label;
    }

    function initGlobalSearch(onSwitchSection) {
        const input = document.getElementById("globalDashSearch");
        if (!input) return;
        input.addEventListener("input", () => {
            const q = input.value.trim().toLowerCase();
            if (!q) return;
            // Search table search inputs inside active section first
            const activeSec = document.querySelector(".dash-section.active");
            if (activeSec) {
                activeSec.querySelectorAll("tbody tr").forEach((tr) => {
                    if (tr.querySelector("td[colspan]")) return;
                    tr.style.display = tr.textContent.toLowerCase().includes(q) ? "" : "none";
                });
            }
        });
        input.addEventListener("keydown", (e) => {
            if (e.key === "Enter" && input.value.trim()) {
                const q = input.value.trim().toLowerCase();
                const btn = Array.from(document.querySelectorAll(".dash-nav button[data-section]")).find((b) =>
                    b.textContent.toLowerCase().includes(q)
                );
                if (btn && typeof onSwitchSection === "function") {
                    onSwitchSection(btn.getAttribute("data-section"));
                }
            }
        });
    }

    const chartInstances = new Map();
    function renderChart(canvasId, type, labels, datasets, options = {}) {
        const canvas = document.getElementById(canvasId);
        if (!canvas) return null;

        if (typeof global.Chart !== "function") {
            // Safe fallback if Chart.js CDN unavailable offline
            if (global.LavishUI) {
                const firstData = (datasets[0] && datasets[0].data) || [];
                const items = labels.map((l, i) => ({ label: String(l), value: Number(firstData[i] || 0) }));
                if (type === "doughnut" || type === "pie") global.LavishUI.drawDonutChart(canvasId, items);
                else global.LavishUI.drawBarChart(canvasId, items);
            }
            return null;
        }

        if (chartInstances.has(canvasId)) {
            chartInstances.get(canvasId).destroy();
        }

        const isDark = document.body.getAttribute("data-theme") === "dark";
        const gridColor = isDark ? "rgba(148,163,184,0.14)" : "rgba(16,42,67,0.08)";
        const tickColor = isDark ? "#CBD5E1" : "#475569";

        const inst = new global.Chart(canvas.getContext("2d"), {
            type,
            data: { labels, datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: options.showLegend !== false,
                        labels: { color: tickColor, boxWidth: 12, font: { family: "Inter, sans-serif", size: 11 } }
                    }
                },
                scales: (type === "doughnut" || type === "pie") ? undefined : {
                    x: { ticks: { color: tickColor, font: { size: 11 } }, grid: { display: false } },
                    y: { beginAtZero: true, ticks: { color: tickColor, font: { size: 11 } }, grid: { color: gridColor } }
                },
                ...options
            }
        });
        chartInstances.set(canvasId, inst);
        return inst;
    }

    function formatInr(amount) {
        if (amount === null || amount === undefined || amount === "") return "₹0.00";
        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: "INR",
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(Number(amount || 0));
    }

    function exportBrandedReportPDF({ title, dateRangeText, filterText, headers, rows, totalsText }) {
        const win = window.open("", "_blank", "width=1024,height=760");
        if (!win) {
            if (global.LavishUI) global.LavishUI.toast("Please allow pop-ups to generate PDF reports.", "error");
            return;
        }
        const esc = global.LavishUI ? global.LavishUI.escapeHtml : (s) => String(s ?? "");
        const rowsHtml = rows.length
            ? rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")
            : `<tr><td colspan="${headers.length}" style="text-align:center;color:#64748B;">No records match the selected filters.</td></tr>`;

        win.document.write(`<!DOCTYPE html><html><head><title>LAVISH Report — ${esc(title)}</title>
        <style>
            @page { size: A4 landscape; margin: 14mm; @bottom-right { content: "Page " counter(page) " of " counter(pages); font-size: 10px; color: #475569; } }
            body { font-family: 'Inter', -apple-system, sans-serif; color: #121820; margin: 0; padding: 24px; }
            .rep-head { display:flex; justify-content:space-between; align-items:center; border-bottom:3px solid #B87345; padding-bottom:14px; margin-bottom:16px; }
            .rep-brand { display:flex; align-items:center; gap:12px; }
            .rep-brand img { width:44px; height:44px; border-radius:8px; border:1px solid #DDE3E9; }
            h1 { margin:0; font-size:20px; color:#102A43; }
            .meta { font-size:12px; color:#475569; margin-top:4px; }
            table { width:100%; border-collapse:collapse; margin-top:14px; font-size:12px; }
            th, td { border:1px solid #DDE3E9; padding:8px 10px; text-align:left; }
            th { background:#102A43; color:#FFFFFF; font-size:11px; text-transform:uppercase; }
            tr:nth-child(even) td { background:#F9FAFB; }
            .totals { margin-top:14px; padding:12px 14px; background:#F3F4F6; border-left:4px solid #102A43; font-weight:600; font-size:13px; }
        </style></head><body>
        <div class="rep-head">
            <div class="rep-brand">
                <img src="${window.location.origin}/images/MainLogo.png" alt="LAVISH">
                <div>
                    <h1>LAVISH Elevator Systems — ${esc(title)}</h1>
                    <div class="meta">Date Range: ${esc(dateRangeText || "All Dates")} &middot; Filters: ${esc(filterText || "None")}</div>
                </div>
            </div>
            <div class="meta" style="text-align:right;">Generated IST:<br><strong>${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</strong></div>
        </div>
        <table>
            <thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
            <tbody>${rowsHtml}</tbody>
        </table>
        ${totalsText ? `<div class="totals">${esc(totalsText)}</div>` : ""}
        <script>window.onload = () => { setTimeout(() => window.print(), 250); };</script>
        </body></html>`);
        win.document.close();
    }

    function openModal(id) {
        const el = document.getElementById(id);
        if (el) el.classList.add("open");
    }

    function closeModal(id) {
        const el = document.getElementById(id);
        if (el) el.classList.remove("open");
    }

    document.addEventListener("DOMContentLoaded", () => {
        initTheme();
        initIstClock();
        initProfileMenu();
    });

    global.LavishERP = {
        setBreadcrumb,
        initGlobalSearch,
        renderChart,
        formatInr,
        exportBrandedReportPDF,
        openModal,
        closeModal
    };
})(window);
