/**
 * Email notifications for the BITS content studio access flow.
 *
 *  1. Someone requests editor access  -> every current editor gets an email with a review link.
 *  2. An editor approves/declines it  -> the requester gets an email with the result.
 *
 * Deploy:  cd functions && npm install && firebase deploy --only functions
 * Needs the Firebase Blaze (pay-as-you-go) plan; typical usage here stays far inside the free quota.
 * The in-app Team page works without this; this only adds the emails.
 */
const { onDocumentCreated, onDocumentUpdated } = require("firebase-functions/v2/firestore");
const { defineString, defineSecret } = require("firebase-functions/params");
const logger = require("firebase-functions/logger");
const admin = require("firebase-admin");
const nodemailer = require("nodemailer");

admin.initializeApp();

const SITE_URL = defineString("SITE_URL", { description: "Public site URL, e.g. https://bits.example.com" });
const SMTP_HOST = defineString("SMTP_HOST", { default: "smtp.gmail.com" });
const SMTP_PORT = defineString("SMTP_PORT", { default: "465" });
const SMTP_USER = defineString("SMTP_USER", { description: "SMTP login, also used as the From address" });
const SMTP_PASS = defineSecret("SMTP_PASS");

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function transport() {
  const port = Number(SMTP_PORT.value());
  return nodemailer.createTransport({
    host: SMTP_HOST.value(),
    port,
    secure: port === 465,
    auth: { user: SMTP_USER.value(), pass: SMTP_PASS.value() },
  });
}

const shell = (title, body, cta) => `
<div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#0c1630">
  <h2 style="margin:0 0 12px">${esc(title)}</h2>
  ${body}
  ${cta ? `<p style="margin:24px 0"><a href="${esc(cta.href)}" style="background:#326cba;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">${esc(cta.label)}</a></p>` : ""}
  <p style="color:#6b7790;font-size:12px">Bedan Information Technology Society — content studio</p>
</div>`;

exports.notifyAccessRequest = onDocumentCreated(
  { document: "accessRequests/{uid}", secrets: [SMTP_PASS] },
  async (event) => {
    const req = event.data && event.data.data();
    if (!req || req.status !== "pending") return;
    const editors = await admin.firestore().collection("admins").get();
    const to = editors.docs.map((d) => d.get("email")).filter(Boolean);
    if (!to.length) return logger.warn("No editors to notify");
    const link = `${SITE_URL.value().replace(/\/$/, "")}/admin/team?request=${encodeURIComponent(event.params.uid)}`;
    await transport().sendMail({
      from: `"BITS Content Studio" <${SMTP_USER.value()}>`,
      to,
      subject: `Access request: ${req.name || req.email}`,
      html: shell(
        "Someone wants to join the content studio",
        `<p><strong>${esc(req.name)}</strong> (${esc(req.email)}) asked for editor access. Their email address is verified.</p>
         <p>Open the review page to approve or decline. You will be asked to sign in first.</p>`,
        { href: link, label: "Review request" }
      ),
    });
    logger.info("Access request email sent", { count: to.length });
  }
);

exports.notifyAccessDecision = onDocumentUpdated(
  { document: "accessRequests/{uid}", secrets: [SMTP_PASS] },
  async (event) => {
    const before = event.data.before.data();
    const after = event.data.after.data();
    if (!before || !after || before.status === after.status || before.status !== "pending") return;
    const approved = after.status === "approved";
    const link = `${SITE_URL.value().replace(/\/$/, "")}/admin`;
    await transport().sendMail({
      from: `"BITS Content Studio" <${SMTP_USER.value()}>`,
      to: after.email,
      subject: approved ? "You now have access to the BITS content studio" : "Your BITS content studio request",
      html: approved
        ? shell("You're in", `<p>Hi ${esc(after.name)}, your access was approved. Sign in with this email address to start writing.</p>`, { href: link, label: "Open the content studio" })
        : shell("Request not approved", `<p>Hi ${esc(after.name)}, your request for editor access was not approved. If you think this is a mistake, contact the BITS officers.</p>`),
    });
  }
);
