# BITS Website

Official website and content studio of the **Bedan Information Technology Society (BITS)**, San Beda College Alabang.
React 19 + TypeScript + Vite, Firebase (Firestore, Storage, Auth), GSAP, Three.js.

```
npm install
npm run dev        # local development
npm run build      # type-check + production build (+ sitemap if SITE_URL is set)
npm run lint
```

## Routes

| Public | Admin (editors only) |
| --- | --- |
| `/` `/about` `/activities` `/events` `/news` `/news/:id` `/join` `/contact` | `/admin/login` · `/admin` (articles) · `/admin/editor[/:id]` · `/admin/events` · `/admin/recruitment` |

Old shared links `/?article=<id>` redirect to `/news/<id>`. The host must serve `index.html` for unknown paths
(configs included: `firebase.json`, `vercel.json`, `public/_redirects`).

## One-time Firebase setup (required)

1. **Deploy the rules** — without this the site is NOT secured: `firebase deploy --only firestore:rules,storage`
   (uses `firestore.rules` and `storage.rules`).
2. **Enable sign-in** in Firebase console → Authentication → Sign-in method: *Email/Password* and/or *Google*.
   Add your site's domain under Authentication → Settings → Authorized domains.
3. **Create the first editor**: sign in once at `/admin/login`, copy the user ID shown on the "Not an authorized editor"
   screen, then in Firestore create a document `admins/<that uid>` (any field, e.g. `role: "editor"`).
   Add further editors the same way. Clients can never write to `admins`.

Public visitors can read **published** articles, events and recruitment settings only. Drafts, writes and uploads
require an editor, enforced by the rules (not just hidden in the UI).

## Managing content

- **News**: write and publish in the article editor; it appears under `/news` automatically. Deleting it removes it.
- **Events**: `/admin/events`. Nothing is generated; with no events the site says so honestly.
- **Recruitment**: `/admin/recruitment`. Status defaults to *closed*. The Apply button only appears when status is *open*
  and an `https://` form link is set.
- **Static facts** (mission, vision, activities, contact links): `src/data/org.ts`, `src/data/activities.ts`.

## Interaction systems

- **Smooth scroll (Lenis)** — `site/components/SmoothScroll.tsx`. One Lenis instance driven by GSAP's ticker, so
  ScrollTrigger, the 3D stage, the marquee and the fluid all read the same smoothed scroll. Off for reduced motion.
- **Scroll-driven 3D stage (GSAP + Three.js)** — `Stage.tsx` (ScrollTrigger timeline for the text panels) and
  `stage-scene.ts`. The logo follows one continuous spline (monotone cubic) and stays face-on; there is no easing to a
  stop between sections. Fully reversible. Falls back to a static, readable layout for reduced motion, no WebGL,
  low-end/data-saver devices, or a lost GL context. Three.js loads lazily.
- **Liquid cursor reveal** — `liquid-fluid.ts` + `LiquidReveal.tsx`. A small GPU fluid simulation (Navier–Stokes with
  vorticity and pressure projection). Your cursor stirs it and the liquid peels the page back to reveal a photograph; the
  photo changes with each hero section, scrolling stirs it too (so touch devices get it), and every inner-page header
  has the same effect. Decorative only (aria-hidden); reduced motion / no WebGL get a faint static photo.
  Tuning constants (density, vorticity, refraction, rim colour) are at the top of `liquid-fluid.ts`.
- **Section choreography (GSAP)** — `hooks/useSectionMotion.ts`: SplitText line-mask headings and ScrollTrigger batches.
- **React Bits** — `Magnet` (`site/vendor/Magnet.tsx`, MIT + Commons Clause, unmodified) on the hero buttons; the
  marquee (`Marquee.tsx`) follows React Bits' ScrollVelocity idea, rebuilt on GSAP + Lenis.

## Known limits

- Per-article social previews (Open Graph) are set client-side. Crawlers that do not run JavaScript (e.g. Facebook's)
  will show the default site card; fixing that needs prerendering or an edge function on the host.
- Legacy articles saved before this update have no `publishedAt`; their last-updated date is shown instead.
- Set `VITE_SITE_URL` at build time for canonical URLs and `sitemap.xml`.
