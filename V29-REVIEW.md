# Sortie v29 review

Release for the existing Home Screen web app. Includes the instructor roster, sync timestamp and Hebrew notebook search fixes.

## Workflow

- Home and הטיסה הבאה open a new or unfinished brief directly in photo import. The new tab lists saved briefs without a time for today and later. It also links to the original notebook, which remains accessible from Settings and either form. Existing pages, folders and drafts keep their storage format.
- Returning from the camera can trigger a new membership check. Previously a Read during that check could see a temporary missing membership. A pending token could also consume the entire scan deadline. Both conditions now have explicit handling. The exact failure on the original iPhone has not been reproduced on hardware.
- A single יעדים heading covers the following list. Explicit numbered rows, continuations, adjacent section boundaries, uncertainty and unknown headings are tested. Correct or skip an unreadable span to continue. Only a reviewed draft is updated.
- שעת המראה is optional. Enter it with the flight date in the device's local time. A saved future brief moves into chronological order on Home and הטיסה הבאה. The next flight shows the instructor, goals and the three local times, including a date on a prior-day milestone. Edits, deletion and debrief update the schedule. A draft alone does not schedule a reminder.
- In מתקדם, ציון עצמי accepts 4 through 9 inclusive, with zero or one decimal digit. Both decimal separators work. Home uses the week's graded advanced debriefs, Sunday through Saturday. Trends uses the chosen filters. A missing grade carries no weight. Primary solo answers remain accessible. No new interpretation is applied to historical unassigned records.
- Existing users choose מתקדם in הגדרות. The roster and existing account assignments have not been edited. An existing brief retains its original course. Changes to the device's selected course do not reassign the instructor roster.
- The two new question definitions are additive. Saved grades and departure times are included in ordinary instructor sharing and full backups. The settings schema and migration counter stay at 4 and 5. Personal data, PINs and private review text remain out of the reminder scheduler.

## One handwritten page

These are single-page comparisons, including the two authorized new calls on the same previously supplied page. Times for both Astra calls include the input-token preflight and generation from the laptop. The historical Sol measurement covers provider generation. The phone camera, cellular upload and live Worker path are outside the new measurements.

| Model and effort | Seconds | Estimated USD | Rows | Flagged rows |
| --- | ---: | ---: | ---: | ---: |
| Earlier GPT-6.1 Sol medium | 56.6 | 0.033411 | 18 | 7 |
| GPT-6 Astra low | 19.504 | 0.0884925 | 18 | 7 |
| GPT-6.3 Astra low | 8.277 | 0.050516 | 18 | 6 |

Both Astra runs preserved five sections, four goal rows and their marks. GPT-6.3 Astra had 3,354 input tokens including 2,882 cache writes, plus 448 output tokens. Both calls together are estimated at $0.1390085 using standard [GPT-6](https://developers.openai.com/api/docs/models/gpt-6-astra) and [GPT-6.3](https://developers.openai.com/api/docs/models/gpt-6.3-astra) rates. Model counts and uncertainty flags cannot establish word accuracy. In a Chrome replay with the saved GPT-6.3 output, all four goals had the intended destination. A simulated correction of the unreadable word enabled adding them as open goals to the draft. No additional model call was made.

The v29 reader keeps the $1 UTC daily and $5 UTC monthly estimated ceilings shared by all users. It reserves $0.418 for 16,000 input tokens at up to $10/M and 5,500 output tokens at $40/M with the existing 10% margin. Unknown usage retains the reservation. Successful calls release the excess. At the measured page cost with the margin, about 11 identical sequential reads fit in a fresh day and 83 across a fresh month. This assumes no failures or concurrent reservations. The two-reader concurrency limit remains. A busy reader now has distinct copy from a quota limit. Neither the estimates nor that volume represent a verified invoice or a load test. Budget and throughput need an explicit decision before broad rollout.

## Notifications and release

An [installed iPhone web app](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) can receive Web Push on iOS 16.4 or later. Sortie keeps its continuously ticking clock inside the app. The two opt-in Lock Screen alerts are separate notifications. Delivery depends on connectivity, device permissions and OS settings. A [native Live Activity](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities) was outside the chosen scope.

- `worker/reminders.mjs` uses a SQLite Durable Object per enrolled member. Registration replaces the device's schedule. Only future times are submitted. Each object supports up to five active subscriptions with up to 64 distinct timestamps each in the next 366 days. Duplicate timestamps share a wake-up. A late alert expires after five minutes. Temporary delivery failures retry for that window. A subscription rejected as gone is removed.
- Follow [Apple's Web Push documentation](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers) and [Cloudflare alarms](https://developers.cloudflare.com/durable-objects/api/alarms/). Provision one stable P-256 ECDSA private key as a JSON Web Key in the Worker secret `REMINDER_VAPID_JWK` once. Verify the secret name exists before deploying or configuring a new environment. Use secret input over stdin. Never place a private key in the static app, command arguments, source control or logs. Keep the key stable between deployments. The public subscription key comes from the authenticated endpoint.
- Retain the existing reader secret. Deploy the Worker with the new v2 Durable Object migration and explicit `NOTEBOOK_ENABLED=true` and `REMINDERS_ENABLED=true` overrides for both services. Both checked-in flags default to false. GitHub Pages serves main. Check the Pages build, the Worker deployment and the availability of both routes separately. The app checks the reminder service before requesting permission. Actual alert delivery still needs an enrolled test device.
- The installed shell validates cached assets before use, with verified network recovery. Access config still checks the network first. An incomplete new release cannot take over a working installation. The v29 notice waits until a safe Home visit. A new installation without saved work stays quiet.

## Local verification and remaining acceptance

The automated checks include 30 suites. Separate checks cover the v28 update (15), the local workerd/SQLite runtime (14), the Worker deployment dry run and the saved-output replay. Extra browser checks covered offline deletion and reconnect, two pending briefs, long goals, three themes, 320/390/412px widths, preserving unsent Home text at departure and clearing local reminders on session end.

Run `node tools/build-release.cjs --check`, `node tools/test.cjs`, and `node tests/notebook-upgrade.cjs --v28`. The ordinary suite covers v22 rollback, v27 update, access and sync, local recovery and storage faults, course matching, reports, notebook, forms, themes, small screens, announcements, service workers, grades and reminder flows. Run `tests/notebook-worker-runtime.cjs` separately with the local x64 Node runtime on Windows ARM. It uses workerd and SQLite with mocked external services. The reminder tests verify the signature, empty payload, schedule replacement, cancellation and local notification contents with simulated delivery. No live push is sent by these tests.

Before presenting, exercise a sanctioned non-sensitive page on an installed iPhone and Android phone. Confirm handwriting with the author. Test the camera on a slow connection, switching out and back, a locked screen, both alerts, a rescheduled and a cancelled brief, and updating while a draft is open. Keep a separate full JSON backup. Review the preparatory-course source discrepancies in the existing handoff before making any official syllabus claims. Use synthetic data in demonstrations until the organization approves the actual data handling and deployment environment.
