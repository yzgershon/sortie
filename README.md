# Sortie / תחקיר

Hebrew, right-to-left flight briefing and debriefing PWA for two training courses: ראשוני and מתקדם. Plain HTML, CSS and JavaScript, with on-device storage. Works in Android Chrome and iOS Safari; it can be installed to the home screen.

## v36 Camera and profile

In צילום תדריך, tap the page to refocus when supported. The shutter prefers a high-resolution still. Use מצלמת המכשיר for the phone's own camera controls. The reader keeps its existing 2400 px long-edge limit. Open your profile to choose, crop or remove a photo. The small JPEG is part of your personal settings and backups. Select שחור under Appearance for a black background.

## v35 Weekly summary

Open **סיכום שבוע** from Home or the flight log. The arrows step through Sunday–Saturday weeks. Tap the dates to choose a course, a custom period or individual debriefs. Tap a day with a flight to open its entries. For a week in progress, the comparison uses the same weekdays of the prior week. Manually chosen flights and custom periods keep their own scope.

Flight time uses hours and minutes. The advanced-course average uses valid saved self-scores. Goals without an assessment stay outside the success rate. **להמשך** groups goals set for later and repeated misses, with links to the original flights. Later achievements are shown separately within the selected course and category context.

**תקציר להעתקה** creates an editable message on the device. Edits are temporary. **דוח למדריך** opens the short and full report options, preview, rich copy, Word download and PDF printing. Check free text before sharing. Adding a profile name and callsign is optional. Reports use saved debriefs only and require no model call.

## v35 Home, camera, Settings and app icon

**צילום תדריך** in the bottom bar opens a live viewfinder with a preference for the rear camera. Use the shutter, choose a picture from **גלריה**, or paste text with **הדבקה**. If the browser cannot use live video, the device camera and gallery remain available. Leaving the tab or backgrounding Sortie stops capture.

Review the picture before choosing **קריאת התמונה**. Only that action sends the photo to the configured reader. Compare the result with the page, correct the lines and confirm the fields. The regular brief editor opens with the approved text in the current draft. Saving the flight remains a separate step. The photo stays out of drafts and backups.

Home combines flights, goals and the course metric into a single row. Course progress is available under **מגמות**. Home and existing reminder links show the next saved flight and its instructor beside a countdown. The timeline highlights the next of three local times, with a separate countdown to the upcoming preparation step. Select the goal count or bell to expand those details. The brief and its editor remain accessible directly.

Account sync and flight reminders are at the top of **הגדרות**. Open **תזכורות לטיסה** to enable alerts or change the Lock Screen details. **טיסות והכשרה** groups the course, hours, question editor and syllabus. **מראה** previews the four themes and includes Home customization. Backup, recovery and PIN options are under **נתונים ופרטיות**.

The install icons use the Home emblem in `assets/badge.png`. Run `icons/make-icons.ps1` to rebuild them before regenerating the release manifest. The Android status-bar glyph is separate.

## v34 Google sign-in and sync dates

Select **כניסה עם Google** and choose the approved Google account. An assigned course opens automatically. The two-course tester can choose ראשוני or מתקדם and switch later in Settings. Test data stays out of the assigned roster.

The instructor dashboard shows the last complete upload of saved briefs and debriefs. Opening Sortie on another device, restoring history and changing private notes leave that date unchanged. The account screen shows the last time this device finished transferring account changes.

## v33 account sync

Both cadets and the verified instructor sign in with the same enrolled Google account on either host. In v32 the instructor could use the dashboard but their own log stayed local. Open the original installation online with v33 and check **הגדרות → סנכרון היומן האישי**. The personal record count and sync status appear in the English account panel. Confirm the same count and entries on the new site. Instructor records and private items sync separately from the assigned roster and never create a cadet profile.

For cadets, existing saved training in Firebase restores automatically. On the original device, open the updated app online using the original browser or Home Screen installation. Wait for **הגדרות → סנכרון החשבון** to show **כל הרשומות השמורות סונכרנו**. The new site also receives previously local work once the original instance sends it. Verify the results before retiring the old installation. Keep a JSON backup for independent recovery.

Only saved training and its retained revisions are available in the assigned instructor's dashboard. Personal notes, goals, drafts, profile and preferences use separate owner-only Firestore paths. The PIN, notification enrollment, sign-in state, onboarding and backup dates stay device-local. See [CLOUD-SETUP.md](CLOUD-SETUP.md) for access, conflict handling and verification.

## v30 reminders

Sortie stays browser-only on Android and iPhone. A timed Web Push wakes the installed web app at 90 and 60 minutes before a scheduled departure. The continuously ticking clock stays inside Sortie. Open the app online once to get the current notification format. Settings previews the next eligible reminder and lets you hide the flight subject and instructor on the Lock Screen. Goals remain on the in-app flight card. Saving a future brief with just the date and time is enough.

## v29

Open photo import from Home or **צילום תדריך**. Existing links to הטיסה הבאה still work. A single יעדים heading groups a list in a brief. Check the transcription and correct or skip any unreadable spans before applying. Photos are sent only after a deliberate read. See [the v29 review](V29-REVIEW.md) for test evidence and release prerequisites.

Both courses support an optional local departure time (שעת המראה). Saving a future brief places a countdown on Home and הטיסה הבאה. Opt-in Web Push reminders are scheduled 90 and 60 minutes before departure. In מתקדם, optional self-assessment (ציון עצמי) replaces the solo question and weekly tile. Switch courses under הגדרות when progressing to the next course. Previous answers stay with the recorded course.

## Daily use

- Prepare a brief, find a flight in the active course's syllabus, set goals and write exercise focus points.
- Debrief the same flight: enter minutes, assess goals, write exercise notes and set next-flight goals.
- Goals carry forward within their course/category context. Editing an older debrief preserves newer work.
- Search/filter flights; review trends and goal history. Prepare an instructor report for this week, last week, a date/course range or manually selected flights. Preview the exact short/full report, optionally include your name/callsign, export a document, copy rich text or use Print/Save as PDF.
- Open the notebook from either flight form, organize pages into folders, set priorities, pin important pages and search.
- See recorded syllabus coverage by course/section, add personal milestones, and preview an image before sharing it.
- Customize questions while retaining definitions needed to read historical answers.
- Personalize the journal with an optional name, callsign and current focus. Home puts unfinished work before statistics and course coverage.
- Choose cockpit dark, quiet charcoal/sage dark, light or automatic appearance. Browse the syllabus through collapsible sections.
- Recover deleted flights/pages, revisit retained drafts, and export/restore a full JSON backup.

Syllabus coverage counts distinct, identified catalogue entries from completed debriefs in the active course. It is not official course completion or an instructor's qualification decision. Unassigned historical flights do not receive guessed course credit. Dates and additional course events must come from the cadet; none are invented.

## Data and privacy

Google sign-in verifies enrollment. An enrolled cadet can keep working offline on a previously verified device. Reconnect to sync changes. Public app files and the syllabus remain readable. The optional PIN is a local screen lock. The account data is not end-to-end encrypted.

Flights use IndexedDB (`sortie`, `sorties`) and a localStorage mirror, merged by ID and timestamp at startup. Settings, drafts and the notebook use localStorage. Coordinated local writes retain a transaction intent so an interrupted operation can be recovered at launch. A failed durable save keeps the form available and offers recovery export.

Full JSON backup includes flights, question definitions/order/archive state, waiting goals, drafts and pending input buffers, course/theme/profile preferences, notebook folders/pages, milestones, unsent feedback and recently deleted items. Standard backups exclude Google sessions and the PIN. CSV and summary exports do not count as recovery backups. A raw recovery download is also available for inspection of damaged storage; it is not an ordinary import file and can contain local PIN hash metadata. Keep it private.

Local recovery copies share the device's storage risks. Export a JSON backup to a separate location regularly and before reinstalling. Reinstalling an iOS home-screen app can remove its data. Ordinary updates do not require reinstalling.

Feedback is separate from flight storage. The form sends only the written message, category, optional contact address and explicitly selected diagnostics. `js/feedback-config.js` contains the public endpoint for the owner's verified Formspree form. Delivery was tested from the local preview on 2026-09-26: the submission appeared in Formspree and the owner confirmed email receipt. Sending from the manual preview uses that real service; automated browser feedback checks use local mocks and block real Formspree submission URLs. No provider credentials belong in this repository. Formshield filtering is enabled; the account currently allows 50 submissions per month. Recheck its quota before release.

## Local preview

Requires Node.js. From this directory:

```powershell
node tools/preview.cjs
```

Open `http://127.0.0.1:8980/`. The server binds to loopback, overrides authentication only in its HTTP response, and disables the service worker for predictable preview refreshes. It does not edit production auth configuration. Its browser storage is separate from the deployed site. To test a production-style worker, use the isolated automated update suite below.

## Checking a change

```powershell
node tools/build-release.cjs
node tools/test.cjs
```

The full suite uses Node's built-in WebSocket and headless Chrome at `C:\Program Files\Google\Chrome\Application\chrome.exe`. Use a recent Node version with built-in WebSocket support. Tests create disposable Chrome profiles and loopback origins. They do not use cadet accounts or send feedback externally. `node tools/test.cjs --unit` runs the non-browser suites. Upgrade tests need git history including commit `005e762`.

The release manifest hashes the deployable shell. `node tools/build-release.cjs --check` fails when it is stale, versions disagree, a script is invalid, a referenced Hebrew string is missing, or access mappings are inconsistent. Regenerate it after any shell edit. There is still no framework/bundler build step.

The tracked tests are Node programs, not browser-accessible seed pages. Never publish the private `dev/` directory or its destructive seed/preview HTML. It contains private roster data and legacy test/parser tools.

## Files

| File | Purpose |
|---|---|
| `js/strings.js` | Hebrew UI copy |
| `js/auth-config.js`, `js/auth.js` | Google redirect gate and hashed allowlist |
| `js/courses.js` | Single course registry and category aliases |
| `js/syllabus*.js` | Matching and two syllabus catalogues |
| `js/store.js` | Flights, settings, goal reconciliation, backup and recovery |
| `js/workspace.js` | Local notebook, folders, milestones and feedback draft |
| `js/features.js` | Profile, notebook, progress/share, feedback, release notes and recovery screens |
| `js/summary.js` | Read-only instructor report model and standalone document output |
| `js/visuals.js` | Read-only procedural SVG: mission charts, the data-driven course route, the sign-in scope, the app mark and aircraft silhouettes |
| `js/motion.js` | Read-only interface motion: ambient light, arrival animation gate, tap ripples, greeting decode, card tilt, save fly-by |
| `js/tour.js` | Read-only guided tour: spotlights each new part of Home with a caption; keyboard, focus and reduced-motion aware |
| `js/app.js` | Router, original screens, forms and update coordination |
| `css/app.css`, `css/features.css` | Design system and three themes; frame, forms and core screens in `app.css`; notebook, course journey, report and secondary screens in `features.css` |
| `assets/sortie-*.jpg`, `assets/ARTWORK.md` | Three original aviation images, prompts and provenance; local and available offline |
| `js/departure.js`, `js/reminders.js` | Local countdown and opt-in device reminders |
| `worker/reminders.mjs` | Verified per-user scheduling and Web Push delivery |
| `sw.js`, `release-manifest.json` | Verified offline shell and local notification display |
| `tools/`, `tests/` | Local maintenance and reproducible checks |

## Access maintenance

The optional local helper previews a change before writing it:

```powershell
node tools/access.cjs --add EMAIL --name FIRST_NAME --course rishoni
node tools/access.cjs --remove EMAIL
```

Add `--apply` after reviewing its result. It requires the private `dev/roster.json`, stores a private recovery copy, writes hashes/first names to the public config, and never commits or pushes. An access-only change does not bump the app version. After an authorized deployment, verify the live config on both hosts. Also verify active Firebase enrollment, course choice and instructor assignment as described in CLOUD-SETUP.md. A public allowlist entry alone cannot authorize a sign-in.

## Release

Firebase Hosting serves [tachkir.com](https://tachkir.com/) from project `sortie-7900c`. The `www` hostname redirects to the apex. GitHub Pages continues to serve [the original app](https://yzgershon.github.io/sortie/) from `main` so existing installs retain access to their local storage.

**Both hosts are production.** For an authorized release, including access changes, deploy the same checked revision to both hosts. Push `main` for Pages and run `firebase deploy --only hosting --project sortie-7900c` from the repository root for Firebase. The Firebase predeploy hook checks the manifest and stages only the public app in `dev/hosting-public`. Verify both live manifests, asset hashes, service workers, access settings and Google callbacks. The two callback URLs in `js/auth-config.js` must stay registered. The notebook and reminders Worker is a separate deployment.

Browsers keep local storage and push permissions per origin. If the old device cannot connect, export a full JSON backup there under הגדרות → ייצוא גיבוי. Sign in on the new site and use הגדרות → שחזור מגיבוי to review and restore. Enable reminders on the new installation and turn off duplicate reminders in the old one.

Before a behavior-changing release, set matching stable `BUILD` and worker `VERSION`, regenerate the manifest, run the full checks, and complete [RELEASE-CHECKLIST.md](RELEASE-CHECKLIST.md). A stable release shows its Hebrew announcement once after authentication/PIN at Home. Preview acknowledgments do not consume the real release notice.

The worker validates a complete release before installation, retains the previous shell, serves verified cached files first and fetches a matching replacement if needed. Activation waits during editing. Access configuration remains a deliberate network-first exception so access-only changes can arrive without a version bump.
