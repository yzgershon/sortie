# Sortie security boundaries

The app and syllabus files intentionally remain public. Server permissions protect saved training records. Verified devices keep offline access to their own local work. This is not a zero-risk guarantee or encryption of the device's local data.

## Admission and offline use

New sign-ins use a 256-bit nonce, a ten-minute callback window, exact Google issuer/audience/expiry checks, and verified email. Firebase must accept the Google credential and active server enrollment before the app writes a local admitted session. Unverified local JSON alone cannot open the normal app.

Restored SDK identity is checked against the expected account and server enrollment on each online launch. Devices that previously passed enrollment may use the private, UID-bound offline receipt during an outage. Explicit server denial removes that receipt; it never falls back to offline access. Signing out removes it too. Offline access has no automatic time cutoff. Revocation cannot reach a disconnected device until it reconnects. A user controlling local storage or browser code can bypass local UI checks; cloud reads still require server authorization.

Legacy local-only sessions need one normal Google sign-in. Existing Firebase sessions restore without a forced sign-out. Flights, notebooks, drafts, customized questions and preferences are not reset, migrated or deleted. The original account must reopen existing local history; signing into a different enrolled account does not transfer it. Account bindings and credentials are excluded from portable backups.

The cloud client checks membership on reconnect, after returning to the foreground (when the previous check is over a minute old), and every five minutes while visible and online. The server checks every protected request independently. A denied or ended session flushes the current draft and hides the app without destroying the editor DOM. Server failures never delete local records. Recovery exports require the same admission check.

## Device reminders in v30

A cadet opts into notifications on each device. When enabled, the default shows the flight subject and instructor on the Lock Screen, even if the app PIN is locked. A separate checkbox hides those details. Anyone who can see the notification may read it. OS notification settings, previews and history also apply.

The authenticated scheduler receives a push subscription URL and UTC reminder times. Treat the URL as private. Times can reveal a schedule. Each authenticated account has a separate Durable Object. The scheduler sends an empty Web Push. The service worker matches it against a device-only cache of notification text for saved briefs. No photo, flight subject, instructor name, goals, draft or flight ID is sent to the scheduler. The v30 service worker discards old cached goal text when formatting alerts. Until the new app refreshes that cache, it can show the milestone and departure time alone. Devices that still run v29 need to open the app online to receive the update. Saved briefs still follow the existing instructor sharing rules. Disabling unsubscribes the device and clears local notifications data. A stale wake-up displays a generic message. A disconnected phone cannot receive a cancellation until it reconnects. Previously delivered notifications can remain in OS history.

A readiness check returns only availability before requesting permission. Register and update operations use the same enrollment validation as the photo reader. A scheduled wake-up does not carry the user's token. Server revocation cannot retroactively recall an already scheduled wake-up. Local sign-out or an observed access denial clears the device reminder preference and cached details. Review the target organization's policies for personal devices, Lock Screen previews and cloud processing before using real material.

## Server authorization

- Verified Google identity, active enrollment and an optional sign-in revocation cutoff are required for records.
- Cadets can read and write their own saved training records. Their private notebooks, drafts and other synced personal items are stored under `privateCadets`. Only the owning cadet can read those items or their revisions through the app. The pinned instructor's own account uses a separate `instructorAccounts` path.
- Dashboard access additionally requires the exact UID in `security/instructor`, as well as instructor role and assigned cadet. A second instructor role does not grant dashboard access.
- Clients cannot write enrollment, change the owner pin, reassign a cadet, self-promote, permanently delete records or rewrite retained revisions.
- The dashboard uses server reads with no persistent Firestore record cache. Reports downloaded by the instructor are ordinary local files; signing out cannot erase an exported file.

The Firebase owner, privileged service accounts, the Google account, the host/browser and an unlocked device remain trust boundaries. Rules do not restrict Firebase Admin SDK/IAM access. This is not end-to-end encryption.

## Optional Friends and game access

A friend card contains a chosen display name, flight hours in tenths, brief count and the best submitted challenge score. The decorative patch is derived from the hours. A link never grants journal, photo, self-assessment or instructor access. Invitations use a random fragment, expire after 24 hours and can only be consumed once. Anyone eligible who receives an unconsumed invitation could accept it. Share privately and revoke unused links.

Both friendship edges must change atomically. Removing the pair ends subsequent card reads and new game admissions. Previously seen information cannot be recalled. A signed-in app closes its game connection on observed removal. Existing server connections have a fixed lifetime. The server does not poll Firestore during play. The app stores only live invitation state on the friendship, plus the independent, client-reported 24-hour challenge record.

The separate multiplayer Worker verifies the Firebase ID token, then reads the two required fields of the requesting player's friend link subject to Firestore rules. Short-lived, single-use WebSocket passes are bound to an approved origin. The game service stores opaque rate counters, pass information and a temporary room marker. Flight controls and live results are ephemeral. See [Shahak](multiplayer/README.md) for limits and verification.

## Trusted operator actions

Keep operator credentials and the full roster only in ignored `dev/`. Never put them in public files or paste tokens into logs.

Before deploying rules to a new project, install the owner pin from the private roster:

    node tools/secure-cloud.cjs --project PROJECT --roster dev/cloud-roster.json
    node tools/secure-cloud.cjs --project PROJECT --roster dev/cloud-roster.json --apply

The first command only checks the live configuration. The second creates the pin only if exactly one active instructor matches the verified private roster owner. It refuses to replace a different pin. Neither command reads or changes training records. Normal enrollment provisioning never reactivates an existing revoked account or erases its revocation metadata.

To revoke access, a trusted administrator sets `access/{uid}.active` to `false`. To invalidate existing sign-ins while leaving an account enrolled, set its `authNotBefore` to the current Unix time in seconds and revoke its Firebase refresh tokens using the Admin SDK. The rules require a new `auth_time` strictly after that cutoff. Do not confuse removing a public allowlist hash with server revocation. Do not remove local flights or notebook data as part of revocation.

Reverting the frontend must not remove the owner pin or weaken the deployed record rules. The rules remain compatible with the prior v26 uploader. Keep the pinned Google client/callback unchanged.

## Browser hardening

The self-hosted Firebase bundle uses the existing persistence stores without the unused popup/redirect resolver. The CSP blocks inline scripts, inline event handlers, plugins, base-URL changes, HTML form submissions and connections outside the named services. Inline styles remain required by the UI. Referrers are suppressed. Report HTML is escaped and previewed in a sandbox; temporary report URLs are revoked on navigation or loss of access.

The CSP is a meta policy because GitHub Pages does not provide custom response headers. It does not provide `frame-ancestors` protection. Public source, browser extensions, compromised hosting and device malware are outside this protection.

## Verification and remaining work

`node tools/test.cjs` covers admission, offline behavior, data preservation, UI and updates. `npm run test:rules` uses only loopback emulators and tests authorization plus the actual Firebase SDK in Node and a disposable browser. The browser test upgrades the default SDK persistence to the constrained initializer and blocks network access for offline restoration. Browser/device emulation is not a real installed iOS/Samsung acceptance test.

Google passkey/2-Step Verification enrollment is a user-controlled account action. Its status must be confirmed separately; this release does not claim app-enforced MFA. No paid Identity Platform upgrade was made. Independent cloud backups/PITR are not enabled; immutable revisions do not replace backups against privileged deletion. Keep full local JSON exports, particularly for private notes/drafts.

References: [Firebase session revocation](https://firebase.google.com/docs/auth/admin/manage-sessions), [Firebase Auth dependencies](https://firebase.google.com/docs/auth/web/custom-dependencies), [Google OIDC validation](https://developers.google.com/identity/openid-connect/openid-connect).
