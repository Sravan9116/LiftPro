/**
 * LAVISH Shared UI Utilities, Navigation, Toast, & Exports (main.js)
 */
(function (global) {
    function ensureToastContainer() {
        let el = document.getElementById("lavish-toast-container");
        if (!el) {
            el = document.createElement("div");
            el.id = "lavish-toast-container";
            el.style.cssText = "position:fixed;bottom:24px;right:24px;z-index:99999;display:flex;flex-direction:column;gap:10px;max-width:360px;";
            document.body.appendChild(el);
        }
        return el;
    }

    function toast(message, type = "info") {
        const container = ensureToastContainer();
        const item = document.createElement("div");
        const styles = {
            success: "border-left:4px solid #15803D;background:#FFFFFF;",
            error: "border-left:4px solid #C81E1E;background:#FFFFFF;",
            info: "border-left:4px solid #102A43;background:#FFFFFF;"
        };
        item.style.cssText = `${styles[type] || styles.info}color:#121820;padding:13px 16px;border-radius:10px;box-shadow:0 12px 32px rgba(18,24,32,0.14);border:1px solid #C8CDD2;font-size:13.5px;line-height:1.4;transition:opacity .3s ease,transform .3s ease;`;
        item.textContent = message;
        container.appendChild(item);
        setTimeout(() => {
            item.style.opacity = "0";
            item.style.transform = "translateY(8px)";
            setTimeout(() => item.remove(), 320);
        }, 4200);
    }

    function confirmAction(message) {
        return window.confirm(message);
    }

    function escapeHtml(str) {
        if (str === null || str === undefined) return "";
        return String(str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function formatCurrency(val) {
        if (val === null || val === undefined || val === "") return "Price Upon Configuration";
        return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(val));
    }

    function formatDate(val) {
        if (!val) return "—";
        const d = new Date(val);
        return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    }

    function exportCSV(filename, headers, rows) {
        const csvLines = [headers.join(",")];
        for (const r of rows) {
            csvLines.push(r.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","));
        }
        const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    function printSectionPDF(title, htmlBody) {
        const win = window.open("", "_blank", "width=900,height=700");
        if (!win) {
            toast("Please allow pop-ups to export PDF.", "error");
            return;
        }
        win.document.write(`<!DOCTYPE html><html><head><title>${escapeHtml(title)}</title>
        <style>
            body{font-family:'Inter',sans-serif;padding:32px;color:#121820;}
            h1{font-family:'Manrope',sans-serif;font-size:22px;margin-bottom:4px;color:#102A43;}
            .meta{color:#343D46;font-size:13px;margin-bottom:24px;}
            table{width:100%;border-collapse:collapse;margin-top:16px;}
            th,td{border:1px solid #C8CDD2;padding:10px;text-align:left;font-size:13px;}
            th{background:#F3F4F6;color:#121820;}
        </style></head><body>
        <h1>LAVISH — ${escapeHtml(title)}</h1>
        <div class="meta">Generated on ${new Date().toLocaleString("en-IN")}</div>
        ${htmlBody}
        <script>window.onload=()=>{window.print();}</script>
        </body></html>`);
        win.document.close();
    }

    function initMobileNav() {
        const toggle = document.querySelector(".lavish-nav-toggle");
        const navLinks = document.querySelector(".lavish-nav-links");
        if (toggle && navLinks) {
            toggle.addEventListener("click", () => {
                const open = navLinks.classList.toggle("open");
                toggle.setAttribute("aria-expanded", String(open));
            });
            navLinks.querySelectorAll("a, button").forEach((el) => {
                el.addEventListener("click", () => {
                    navLinks.classList.remove("open");
                    toggle.setAttribute("aria-expanded", "false");
                });
            });
        }
        const sidebarToggle = document.querySelector(".mobile-sidebar-toggle");
        const sidebar = document.querySelector(".sidebar");
        if (sidebarToggle && sidebar) {
            sidebarToggle.addEventListener("click", () => sidebar.classList.toggle("open"));
        }
        const collapseBtn = document.querySelector(".sidebar-collapse-btn");
        if (collapseBtn) {
            collapseBtn.addEventListener("click", () => document.body.classList.toggle("sidebar-collapsed"));
        }
    }

    function enhanceTable(opts) {
        const table = document.getElementById(opts.tableId);
        if (!table) return;
        const tbody = table.tBodies[0];
        if (!tbody) return;
        const pageSize = opts.pageSize || 8;
        const searchEl = opts.searchInputId ? document.getElementById(opts.searchInputId) : null;
        const filterEl = opts.filterSelectId ? document.getElementById(opts.filterSelectId) : null;
        const pagerEl = opts.paginationId ? document.getElementById(opts.paginationId) : null;

        if (!table._lavishCtrl) {
            table._lavishCtrl = { page: 1, sortCol: -1, sortAsc: true };
            table.querySelectorAll("thead th").forEach((th, colIdx) => {
                th.addEventListener("click", () => {
                    const c = table._lavishCtrl;
                    c.sortAsc = c.sortCol === colIdx ? !c.sortAsc : true;
                    c.sortCol = colIdx;
                    const rows = Array.from(tbody.querySelectorAll("tr")).filter((r) => !r.classList.contains("empty-filter-row") && !r.querySelector("td[colspan]"));
                    rows.sort((a, b) => {
                        const va = (a.cells[colIdx]?.textContent || "").trim();
                        const vb = (b.cells[colIdx]?.textContent || "").trim();
                        const na = Number(va.replace(/[^0-9.-]/g, ""));
                        const nb = Number(vb.replace(/[^0-9.-]/g, ""));
                        if (va !== "" && vb !== "" && !Number.isNaN(na) && !Number.isNaN(nb) && /^\D*[\d,.]+\D*$/.test(va)) {
                            return c.sortAsc ? na - nb : nb - na;
                        }
                        return c.sortAsc ? va.localeCompare(vb) : vb.localeCompare(va);
                    });
                    rows.forEach((r) => tbody.appendChild(r));
                    renderPage();
                });
            });
            if (searchEl) searchEl.addEventListener("input", () => { table._lavishCtrl.page = 1; renderPage(); });
            if (filterEl) filterEl.addEventListener("change", () => { table._lavishCtrl.page = 1; renderPage(); });
        }

        function renderPage() {
            const ctrl = table._lavishCtrl;
            const prevEmpty = tbody.querySelector("tr.empty-filter-row");
            if (prevEmpty) prevEmpty.remove();

            const allRows = Array.from(tbody.querySelectorAll("tr"));
            const dataRows = allRows.filter((r) => !r.querySelector("td[colspan]"));
            const query = (searchEl?.value || "").trim().toLowerCase();
            const fVal = (filterEl?.value || "").trim().toLowerCase();

            if (!dataRows.length) {
                if (pagerEl) pagerEl.innerHTML = "";
                return;
            }

            const matched = dataRows.filter((r) => {
                const txt = r.textContent.toLowerCase();
                if (query && !txt.includes(query)) return false;
                if (fVal) {
                    const colText = typeof opts.filterColIndex === "number"
                        ? (r.cells[opts.filterColIndex]?.textContent || r.cells[opts.filterColIndex]?.querySelector("select")?.value || "").toLowerCase()
                        : txt;
                    const selVal = r.querySelector("select")?.value?.toLowerCase() || "";
                    if (!colText.includes(fVal) && !selVal.includes(fVal) && !txt.includes(fVal)) return false;
                }
                return true;
            });

            const totalPages = Math.max(1, Math.ceil(matched.length / pageSize));
            if (ctrl.page > totalPages) ctrl.page = totalPages;
            const start = (ctrl.page - 1) * pageSize;
            const end = start + pageSize;
            const visibleSet = new Set(matched.slice(start, end));

            dataRows.forEach((r) => {
                r.style.display = visibleSet.has(r) ? "" : "none";
            });

            if (!matched.length) {
                const cols = table.querySelectorAll("thead th").length || 6;
                const tr = document.createElement("tr");
                tr.className = "empty-filter-row";
                tr.innerHTML = `<td colspan="${cols}" class="empty-state">No records match the current search or filter.</td>`;
                tbody.appendChild(tr);
            }

            if (pagerEl) {
                const showingFrom = matched.length ? start + 1 : 0;
                const showingTo = Math.min(end, matched.length);
                pagerEl.innerHTML = `
                    <span>Showing ${showingFrom}–${showingTo} of ${matched.length}</span>
                    <div class="pagination-btns">
                        <button type="button" class="btn-lavish btn-outline btn-sm" data-dir="-1" ${ctrl.page <= 1 ? "disabled" : ""}>Prev</button>
                        <button type="button" class="btn-lavish btn-outline btn-sm" data-dir="1" ${ctrl.page >= totalPages ? "disabled" : ""}>Next</button>
                    </div>`;
                pagerEl.querySelectorAll("button[data-dir]").forEach((b) => {
                    b.addEventListener("click", () => {
                        ctrl.page += Number(b.getAttribute("data-dir"));
                        renderPage();
                    });
                });
            }
        }

        table._lavishCtrl.renderPage = renderPage;
        renderPage();
    }

    function drawBarChart(canvasId, items) {
        const canvas = document.getElementById(canvasId);
        if (!canvas || !canvas.getContext) return;
        const rect = canvas.parentElement.getBoundingClientRect();
        const w = Math.max(260, Math.floor(rect.width || 420));
        const h = Math.max(190, Math.floor(rect.height || 220));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        const ctx = canvas.getContext("2d");
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, w, h);

        const padL = 36;
        const padR = 16;
        const padT = 20;
        const padB = 34;
        const plotW = w - padL - padR;
        const plotH = h - padT - padB;
        const maxVal = Math.max(1, ...items.map((x) => Number(x.value) || 0));

        ctx.strokeStyle = "rgba(120, 134, 147, 0.22)";
        ctx.lineWidth = 1;
        for (let i = 0; i <= 4; i++) {
            const y = padT + (plotH * i) / 4;
            ctx.beginPath();
            ctx.moveTo(padL, y);
            ctx.lineTo(w - padR, y);
            ctx.stroke();
        }

        const n = Math.max(1, items.length);
        const slot = plotW / n;
        const barW = Math.min(46, Math.max(16, slot * 0.56));
        items.forEach((item, idx) => {
            const val = Number(item.value) || 0;
            const bh = (val / maxVal) * (plotH - 6);
            const x = padL + idx * slot + (slot - barW) / 2;
            const y = padT + plotH - bh;
            ctx.fillStyle = item.color || (idx % 2 === 0 ? "#102A43" : "#B87345");
            ctx.beginPath();
            if (ctx.roundRect) {
                ctx.roundRect(x, y, barW, Math.max(bh, 2), [6, 6, 0, 0]);
            } else {
                ctx.rect(x, y, barW, Math.max(bh, 2));
            }
            ctx.fill();

            ctx.fillStyle = "#121820";
            ctx.font = "600 11px IBM Plex Mono, monospace";
            ctx.textAlign = "center";
            ctx.fillText(String(val), x + barW / 2, y - 6);

            ctx.fillStyle = "#343D46";
            ctx.font = "500 11px Inter, sans-serif";
            ctx.fillText(item.label, x + barW / 2, h - 12);
        });
    }

    function drawDonutChart(canvasId, segments) {
        const canvas = document.getElementById(canvasId);
        if (!canvas || !canvas.getContext) return;
        const rect = canvas.parentElement.getBoundingClientRect();
        const w = Math.max(260, Math.floor(rect.width || 420));
        const h = Math.max(190, Math.floor(rect.height || 220));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        const ctx = canvas.getContext("2d");
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, w, h);

        const total = segments.reduce((s, seg) => s + (Number(seg.value) || 0), 0);
        const cx = Math.min(108, w * 0.28);
        const cy = h / 2;
        const r = Math.min(72, h * 0.36);

        ctx.lineWidth = 18;
        if (total === 0) {
            ctx.strokeStyle = "#C8CDD2";
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.stroke();
        } else {
            let start = -Math.PI / 2;
            segments.forEach((seg) => {
                const v = Number(seg.value) || 0;
                if (v <= 0) return;
                const slice = (v / total) * Math.PI * 2;
                ctx.strokeStyle = seg.color || "#102A43";
                ctx.beginPath();
                ctx.arc(cx, cy, r, start, start + slice);
                ctx.stroke();
                start += slice;
            });
        }

        ctx.fillStyle = "#121820";
        ctx.font = "700 18px Manrope, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(total), cx, cy - 6);
        ctx.fillStyle = "#343D46";
        ctx.font = "500 10px IBM Plex Mono, monospace";
        ctx.fillText("TOTAL", cx, cy + 12);

        const lx = cx + r + 30;
        let ly = Math.max(28, cy - ((segments.length - 1) * 26) / 2);
        segments.forEach((seg) => {
            ctx.fillStyle = seg.color || "#102A43";
            ctx.fillRect(lx, ly - 5, 10, 10);
            ctx.fillStyle = "#343D46";
            ctx.font = "500 12px Inter, sans-serif";
            ctx.textAlign = "left";
            ctx.fillText(`${seg.label}: ${Number(seg.value) || 0}`, lx + 18, ly);
            ly += 26;
        });
    }

    document.addEventListener("DOMContentLoaded", initMobileNav);

    global.LavishUI = {
        toast,
        confirmAction,
        escapeHtml,
        formatCurrency,
        formatDate,
        exportCSV,
        printSectionPDF,
        enhanceTable,
        drawBarChart,
        drawDonutChart
    };
})(window);
