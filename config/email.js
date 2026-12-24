const fs = require("fs");
const path = require("path");
const nodemailer = require("nodemailer");

function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function createTransporter() {
    const user = process.env.SMTP_USER || process.env.EMAIL;
    const pass = process.env.SMTP_PASS || process.env.EMAIL_PASSWORD;
    if (!user || !pass) return null;

    if (process.env.SMTP_HOST) {
        const port = Number(process.env.SMTP_PORT || 465);
        const secure = process.env.SMTP_SECURE !== undefined
            ? String(process.env.SMTP_SECURE).toLowerCase() === "true"
            : port === 465;

        return nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port,
            secure,
            auth: { user, pass }
        });
    }

    return nodemailer.createTransport({
        service: "gmail",
        auth: { user, pass }
    });
}

function renderEmailTemplate(templateName, vars = {}) {
    const templatePath = path.join(__dirname, "../emails", `${templateName}.html`);
    let html = fs.readFileSync(templatePath, "utf8");
    const mergedVars = {
        YEAR: String(new Date().getFullYear()),
        ...vars
    };

    for (const [key, value] of Object.entries(mergedVars)) {
        const token = new RegExp(`{{\\s*${key}\\s*}}`, "g");
        const safeValue = key.endsWith("_URL")
            ? String(value || "").replace(/"/g, "%22")
            : escapeHtml(value || "");
        html = html.replace(token, safeValue);
    }
    return html;
}

async function sendEmail({ to, subject, html, text }) {
    const transporter = createTransporter();
    if (!transporter || !to) {
        return { sent: false, reason: "SMTP credentials not configured" };
    }

    const senderEmail = process.env.SMTP_USER || process.env.EMAIL;
    const fromHeader = process.env.EMAIL_FROM || `"LAVISH Elevator Systems" <${senderEmail}>`;

    const info = await transporter.sendMail({
        from: fromHeader,
        to,
        subject,
        text,
        html
    });
    return { sent: true, messageId: info.messageId };
}

async function sendTemplatedEmail({ to, subject, template, vars = {}, text }) {
    const html = renderEmailTemplate(template, vars);
    return sendEmail({ to, subject, html, text });
}

module.exports = {
    createTransporter,
    renderEmailTemplate,
    sendEmail,
    sendTemplatedEmail
};
