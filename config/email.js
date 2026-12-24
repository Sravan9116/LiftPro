const nodemailer = require("nodemailer");

let transporter = null;

if (process.env.EMAIL && process.env.EMAIL_PASSWORD) {
    transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
            user: process.env.EMAIL,
            pass: process.env.EMAIL_PASSWORD
        }
    });
}

async function sendEmail({ to, subject, html, text }) {
    if (!transporter || !to) {
        return { sent: false, reason: "SMTP credentials not configured" };
    }
    const info = await transporter.sendMail({
        from: process.env.EMAIL_FROM || process.env.EMAIL,
        to,
        subject,
        text,
        html
    });
    return { sent: true, messageId: info.messageId };
}

module.exports = {
    transporter,
    sendEmail
};
