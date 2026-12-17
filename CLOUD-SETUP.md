# Account sync and instructor sharing

## v34 sign-in and upload timestamps

Both hosts must have the same hashed allowlist and an exact origin-specific Google callback. For every listed email, check the Firebase Auth user, account status, active access document, role and instructor assignment where applicable. A user who has never signed in may have a provisioned account with an unverified email. Firebase verifies the Google credential before app admission. Do not mark user emails verified manually.

The dashboard uses cadets/{uid}.lastSyncAt for the last completed saved-flight upload. Each successful flight transaction is acknowledged locally. The device records its intent before upload and retries an interrupted completion. The adapter compares the newest flight receipt with the last completion in Firestore and skips redundant stamps. Downloads, private edits and sign-ins do not advance the roster date. The account panel tracks completed transfers on the current device separately. A private conflict can hold back personal completion while all saved flights have uploaded.

For unassigned testers, use the private roster's testers array and the explicit --testers-only flag on tools/provision-cloud.cjs. Preview before applying. The tester has the normal cadet feature set with tester=true, instructorId=null and no access to other accounts. A null course in the client mapping opens the two-course picker. Never include the same address in the assigned cadet array. Confirm the tester is absent from dashboard counts.

## v33 instructor personal log

v32 returned early for the instructor role, so an original instructor installation must run v33 online before its entries can be restored elsewhere. The server must verify active enrollment, Google identity, ownership and the pinned instructor UID. The instructor's personal records use instructorAccounts/{uid}/flights and instructorAccounts/{uid}/items with immutable revisions. Neither collection is queried by the roster, and the instructor never writes a cadet completion timestamp. The device uses a separate sortie:instructor-journal per UID. PIN and notification settings remain local.

The emulator suite includes tests/instructor-sync-browser.cjs. It uses the v32 client in commit 4beda87, two real Chrome profiles and a synthetic instructor account. It tests an empty destination opened first, upgrading the source with saved work, personal data equality, reverse edits, roster separation and reload. Run node tests/notebook-upgrade.cjs --v32 for offline service worker preservation.

## v32

Both production origins connect to the same project. The verified cadet UID is the account key. The old app must actually run the update while online for previously local-only data to reach another installation. Data already synced by older builds is available on the first server snapshot. Keep the old site available. The account status and two-version review are under הגדרות → סנכרון החשבון. The instructor-only dashboard remains separate.

### Earlier releases

Previous v26 / sortie-v26, app commit 057eeb9, deployed 2026-09-28. The missing frontend demo is restored separately from silent sharing releases; instructor-only navigation is unchanged. All 35 live shell hashes and the worker matched at 13:55:06Z. Previous v25 app commit ccaf4e0 introduced instructor-only sharing navigation. Pages completed at 19:30:41Z on 2026-09-27; all 35 live file hashes and worker matched, and the signed-in owner retained both Settings entries after the normal update. All 21 local suites and the extra v24 preservation upgrade passed. The prior v24 release e9aa220 introduced sharing, upgrading v23 commit 81f3dfa. Yish explicitly authorized deployment on 2026-09-27. He subsequently required automatic connection at ordinary Google sign-in with no announcement, message, separate link button or confirmation. Sharing consent and saved-record scope are already settled. This supersedes earlier pilot/approval and manual-link instructions.

## v26 demo correction

The frontend redesign announcement uses its own content version instead of the deployment build. Existing users who missed it get the tour offer once at Home after auth/PIN, including already-signed-in local sessions. Acknowledged demos do not repeat with maintenance releases. This does not announce instructor sharing or require a new connection; instructor-only navigation and automatic saved-record sync are unchanged.

## v25 visibility follow-up

The Settings sharing section and top-bar shortcut are restricted to the verified instructor role. Cadet and unresolved sessions do not see these navigation controls. They update when membership resolves without rerendering forms. Automatic saved-record syncing is unchanged. Direct own-account status and the existing privacy explanation remain available; hiding navigation does not replace Firebase access rules. v25 also suppresses the release announcement.

## Behavior and preservation

Saved briefs/debriefs, their answers, course/catalogue identity and relevant historical/custom question definitions are shared. A verified Google identity and active server enrollment are required. Cadets connect automatically to their assigned instructor. Signing up in the app means using an already-enrolled Google account; clients cannot self-enroll.

With v27, legacy local-only sessions require one ordinary Google sign-in. Existing Firebase sessions restore automatically after identity/enrollment verification. Previously verified devices retain offline access; an explicit server denial invalidates that access. Saved work is preserved throughout. v24 deliberately skips the What's New announcement, without consuming a future release acknowledgment. Settings retains accurate privacy and connection status text.

The storage formats stay at SCHEMA=4 and MIG=5. Account sync reads the previous per-UID journal, verifies the binding and waits for server snapshots of both collections before reconciling. A transaction journal covers localStorage changes together with acknowledgments. IndexedDB is refreshed for affected flights. Saved edits work offline. A private field removal uses a tombstone and a missing cloud document never erases a local record. A pending instructor timestamp is retried after interruption. Private-only changes do not advance the instructor completion timestamp.

Personal notebook pages, folders, milestones, unfinished forms including Add-field buffers, pilot profile, waiting goals, question settings, course, display preferences, hours adjustment, deleted-item recovery and unsent feedback use the account-private collection. No upload includes the device PIN, Google session, verification receipts, push credentials or local recovery snapshots. Keep independent JSON backups. Security rules restrict app users including the instructor. Administrators with privileged project access bypass client rules. Data is not end-to-end encrypted.

The first verified cadet connection creates sortie:cloud-binding {uid,email}. It cannot silently switch owners. Before sign-out or a Google callback replaces a legacy local session, sortie:cloud-local-owner retains its email when saved flights, drafts, goals or notebook pages exist. A different account cannot automatically claim that history. Corrupt metadata/storage errors stop sharing without resetting local records. Instructor accounts never upload their own local records.

## Architecture and access

- js/auth.js retains the existing Google OpenID full-page redirect, nonce and pinned callback. It passes the returned Google token to Firebase without storing the token. New admission fails closed if verification cannot finish within the bounded request window. Previously verified devices can fall back during a transient outage.
- js/cloud.js verifies account ownership, enrollment and role. js/cloud-core.js defines the saved training projection. js/account-sync.js handles listeners, checksums, per-item reconciliation, conflicts and upload retries. js/store.js limits inbound data to known application fields.
- tools/firebase-adapter.mjs uses the real Firebase SDK; npm run build:cloud produces the self-hosted js/firebase-adapter.js. The normal app remains static globals on GitHub Pages.
- js/instructor.js provides read-only roster/record/history/filter/progress/report views. The instructor interface and exports are English/LTR; source answers, names and custom question labels retain their original language. Cadet screens/reports remain Hebrew/RTL.

Firestore paths:

    security/instructor                 {uid} (trusted owner pin)
    access/{uid}                         {active,role,authNotBefore?}
    cadets/{uid}                         {instructorId,course,name,email,lastSyncAt}
    cadets/{uid}/flights/{sha256(id)}     {payload,digest,receivedAt}
    privateCadets/{uid}/items/{sha256([kind,id])}  {payload,digest,receivedAt}
    instructorAccounts/{uid}/flights/{sha256(id)}  {payload,digest,receivedAt}
    instructorAccounts/{uid}/items/{sha256([kind,id])}  {payload,digest,receivedAt}
    .../revisions/{sha256(payload)}      {payload,digest,receivedAt} under either item type

Only trusted Admin provisioning can enroll, assign or grant roles. Rules require verified Google identity and active membership. The pinned instructor can read assigned training only. No instructor or other cadet can read or write a cadet's private items or their versions. Revocation uses access/{uid}.active=false. Removing an allowlist hash alone is insufficient.

Each upload transaction retains a revision before advancing the current document. When both versions have changed since the last acknowledgment the device keeps its local version and retains it in revision history. The cadet can compare both versions and select one. A decision applies only to that digest pair. If a form is open, inbound changes wait until the editor closes.

Run node tools/test-cloud-emulators.cjs for client-role denials and two isolated browsers against demo-sortie. Run node tests/account-sync.cjs for failure and retry coverage, then node tests/notebook-upgrade.cjs --v31 for installed shell preservation. Release the additive Firestore rules before either web host. Deploy both origins from the same checked revision as described in README.md.

## Configured backend

- Firebase Sortie project sortie-7900c, number 959375176248; Spark plan. No Analytics link, paid upgrade or hosting move.
- Web app 1:959375176248:web:958e6f90af25de0e1eeccd. Public Firebase config lives in js/cloud-config.js, enabled for v24. Web API keys are not administrator credentials.
- Firestore default database: Standard/Native, me-west1 (Tel Aviv), deletion protection enabled.
- Google provider enabled; existing Sortie client 790989398891-df36sea2it2rbupm466ae8tknsg28h31.apps.googleusercontent.com (AIOS project) is on the Firebase external-client safelist. CLOUD_CONFIG.googleClientId remains empty. Existing AIOS configuration is unchanged.
- Use https://tachkir.com/index.html and https://yzgershon.github.io/sortie/index.html as the exact production OAuth callbacks.
- Production Firebase authorized domains include tachkir.com and yzgershon.github.io.
- Owner-only local preview uses the new project's client 959375176248-j0qnr5gvd21uv0il5tc9un0u16tqvl4r.apps.googleusercontent.com with http://localhost:8985/index.html. Its real owner sign-in and all 34 assigned roster reads were verified before release.

Read-only live access audit on release day confirmed exactly one active instructor matching the private roster owner, who is also the only human IAM principal. No public/group or inherited organization/folder access was found. Firebase/Firestore service accounts remain. Live rules match firestore.rules byte-for-byte and an unauthenticated read was denied. All 34 cadets (24 Primary, 10 Advanced) are assigned to the owner; two labeled test accounts are excluded. There were zero flight documents before deployment. Ignored evidence: dev/cloud-access-audit.json and dev/cloud-setup-verification.json.

The dashboard is a browser client, not local-only data storage. The local preview binds loopback and restricts its app gate to the owner. The deployed route is also protected by Firebase identity/rules; hiding its URL or public source is not the protection. Google infrastructure and privileged administrator credentials remain part of the trust boundary. This is not end-to-end encryption.

## Operator workflow and verification

    node tools/build-release.cjs
    node tools/test.cjs
    npm run test:rules
    node tools/preview-cloud.cjs --connect

Owner preview: http://localhost:8985/index.html#/instructor. Synthetic preview: tools/preview-instructor.cjs on 8984. Ordinary preview and non-worker browser tests disable real Firebase. Worker tests retain exact manifest bytes but block production Firebase/feedback network calls. Never run seed/clearAll harnesses against the live origin.

Enrollment: tools/provision-cloud.cjs --project sortie-7900c --roster dev/cloud-roster.json defaults to read-only planning; --apply is a trusted mutation. CLI OAuth state is in ignored dev/firebase-cli. dev/with-cli-adc.cjs creates a temporary authorized-user ADC file, runs the requested Node command, then removes it; no service-account key is created. Never track private rosters/credentials or dev contents.

Regression evidence: C:/Dev/artifacts/sortie-v23/v24-release-tests.log; permission/SDK evidence: v24-access-tests.log. The v23-to-v24 real-browser upgrade test verifies exact local-history/workspace preservation, no announcement/forced logout, automatic verified-account binding, exclusion of private fields, offline save/retry, and account-switch denial. Other retained suites cover v22/pre-course data, worker interruption, conflicts and mobile instructor reports. Emulators use demo-sortie only, ports 8188/9198.

Real Android/installed iPhone upload behavior remains unmeasured; browser/emulator results do not substitute for it. The deployed owner flow successfully exchanged a token from the original Google client for Firebase, loaded all 34 assigned cadets and restored the session on reopening. Do not claim cadet devices uploaded until actual records arrive. Deployment evidence is recorded in HANDOFF.md.

## Live release verification

GitHub Pages reported a successful build for e9aa2206f332147c6b9ed0571fbf648dab81784b at 2026-09-27T18:55:21Z. An independent HTTP check matched all 35 shell hashes and the exact worker, and confirmed cloud sharing enabled. Evidence: ignored dev/v24-live-verification.json.

The sidebar’s existing v23 session updated to v24 through its normal worker flow. A Google account selection using the original 790989398891 client and pinned /sortie/index.html callback completed without a new app-level confirmation. The actual production SDK signed the owner into sortie-7900c and read 34 assigned cadets; a fresh opening restored the session. The browser tool briefly returned a stale-element error during Google’s callback, but the next snapshot confirmed successful sign-in. Google’s page also logged a Windows WebGPU powerPreference warning; neither was an app sign-in failure.

Dashboard: https://yzgershon.github.io/sortie/index.html#/instructor. It requires the enrolled instructor account; the local preview remains available separately. Live access/assignment verification after sign-in still found one instructor, 34 cadets, zero saved flight documents and anonymous access denied. No cadet records were seeded, read from phones, or modified by the release procedure.
