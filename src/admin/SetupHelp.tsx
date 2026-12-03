import { useState } from "react";
import { Link } from "react-router-dom";
import { FIREBASE_BUCKET, FIREBASE_PROJECT_ID } from "../firebase";
import { emailNotificationsConfigured } from "../lib/notify";
import { useAuth } from "../lib/auth-context";
import firestoreRules from "../../firestore.rules?raw";
import storageRules from "../../storage.rules?raw";
import "./admin.css";

function CodeBlock({ code, label }: { code: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy the text below:", code);
    }
  };
  return (
    <div className="sh-code">
      <div className="sh-code-bar">
        <span>{label}</span>
        <button type="button" className="admin-btn admin-btn--secondary admin-btn--sm" onClick={() => void copy()}>{copied ? "Copied" : "Copy"}</button>
      </div>
      <pre tabIndex={0}>{code}</pre>
    </div>
  );
}

/** Plain-language checklist for the one-time Firebase setup, with the exact rules to paste. */
export default function SetupHelp() {
  const { user } = useAuth();
  const host = window.location.hostname;
  const console = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}`;

  return (
    <div className="admin-root admin-page">
      <div className="admin-body sh">
        <p><Link className="admin-link" to="/admin">← Back to the content studio</Link></p>
        <h1 className="admin-h1">Setup help</h1>
        <p className="admin-hint">
          The content studio talks to Firebase project <code>{FIREBASE_PROJECT_ID}</code>. If saving, image uploads or access requests say
          “permission” or “not allowed”, one of these steps is usually missing. They are one-time steps.
        </p>

        <section className="admin-card sh-step">
          <h2>1. Publish the Firestore rules</h2>
          <p>Without these, access requests, the Team page and the new article features are blocked.</p>
          <p>
            Open <a href={`${console}/firestore/databases/-default-/rules`} target="_blank" rel="noopener noreferrer">Firestore → Rules</a>,
            delete everything in the box, paste the rules below, and press <strong>Publish</strong>.
          </p>
          <CodeBlock label="firestore.rules" code={firestoreRules} />
        </section>

        <section className="admin-card sh-step">
          <h2>2. Publish the Storage rules (for image uploads)</h2>
          <p>
            Open <a href={`${console}/storage/${FIREBASE_BUCKET}/rules`} target="_blank" rel="noopener noreferrer">Storage → Rules</a>, paste these, and press <strong>Publish</strong>.
            If Storage shows “Get started”, press it first (Google may ask you to switch to the Blaze plan).
            Until Storage works, the editor embeds small versions of your images instead, so you are never blocked.
          </p>
          <CodeBlock label="storage.rules" code={storageRules} />
        </section>

        <section className="admin-card sh-step">
          <h2>3. Sign-in methods and allowed domains</h2>
          <p>
            In <a href={`${console}/authentication/providers`} target="_blank" rel="noopener noreferrer">Authentication → Sign-in method</a> turn on
            <strong> Email/Password</strong> and <strong>Google</strong>. Then in
            <a href={`${console}/authentication/settings`} target="_blank" rel="noopener noreferrer"> Authentication → Settings → Authorized domains</a> make sure
            this address is listed: <code>{host}</code>.
          </p>
        </section>

        <section className="admin-card sh-step">
          <h2>4. The very first editor</h2>
          <p>
            Only the first editor is created by hand. In Firestore create a collection <code>admins</code> with a document whose ID is the
            person’s user ID{user ? <> (yours is <code>{user.uid}</code>)</> : " (sign in to see yours here)"}, plus text fields <code>email</code> and <code>name</code>.
            After that, new editors request access in the app and you approve them on the Team page.
          </p>
        </section>

        <section className="admin-card sh-step">
          <h2>5. Emails when someone requests access</h2>
          <p>
            Automatic email: <strong>{emailNotificationsConfigured ? "on" : "not set up"}</strong>.
            {emailNotificationsConfigured
              ? " Editors on the notification list (Team page) are emailed when a request arrives."
              : " Without it, requests still appear on the Team page, and the person is shown a ready-made email to send. See the README (“Email notifications”) for the 5-minute free setup."}
          </p>
        </section>
      </div>
    </div>
  );
}
