# שחק · SHAHAK

SHAHAK is an original browser arcade game. The seven flyable aircraft, desert coast, gates, cockpit, insignia and sound effects are made in code. Flight handling is fictional. Rubik is packaged under the license in `arcade/OFL.txt`.

## Play in Sortie

Tap the jet on Home to fly solo. A desktop window of at least 940 × 580 also offers **שניים על מקלדת אחת**. Both sides can choose an aircraft and press **מוכן לקרב**. The keyboard button shows the controls. The close button returns to solo selection. Neither mode needs a network connection once the app and its assets are installed and offline access is available.

Shahak shows a short, skippable Hebrew rotation cue and opens in landscape on phones even when rotation is locked. Use the circular arrow in the hangar to flip sides. The game remembers the chosen side on this device. **תפריט → הגדרות טיסה** switches sides when rotated, adjusts touch sensitivity and sets the starting camera, lighting, audio and tips. Use the phone icon for portrait until Shahak closes. Native landscape always takes over when the browser rotates.

Tap **משחק אונליין** on the flight deck or **אתגר חבר** on pause or after a solo round. The indicator marks incoming invitations. Choose a pilot to offer a live duel or start a separate 24-hour score challenge. A solo score is never sent. The return arrow steps back through the picker and the close button returns to the previous screen, including a paused solo flight. Online matches keep running while their menu is open. Use **תפריט** or M for controls and **השיאים שלי** for the six local records.

**משחק מהיר** is a local first-to-ten free-for-all with five computer pilots and a live standings table. **דו־קרב מול המחשב** is first to three against one bot. **מסלול שערים** is a timed course. The separate 24-hour friend score challenge retains its fixed score rules.

The journal and the game show one progression from Bronze I through Grandmaster III. Existing logged flight time contributes 60 XP per hour, rounded to tenths of an hour, plus 25 per brief. Journal adjustments update that component. Game activity adds XP once per completed round, excluding disconnects, forfeits and two-player shared keyboards. Private per-installation counters merge by maximum within an account. Friends see the division on the shared card. Game XP is self-reported for cosmetic rewards and is unsuitable for competitive verification.

Open **האנגר** to preview and equip aircraft and paint schemes. The F-15I and F-16I are available immediately. Higher ranks unlock five additional airframes and four additional paint schemes. Flight handling is identical across choices. The loadout is a local preference. Each live pilot sends a bounded visual selection alongside a compatible base slot.

Solo flight starts at **קרבי**. Choose **אימון** for the original handling and existing high scores, or **עילית** for the tightest course and quickest rivals. Each mode and difficulty has its own device record. Friend challenges keep fixed rules, including challenges created by older builds.

- In Combat and Elite, steer toward the cyan lead circle. It fills green when aligned. Use short bursts to avoid overheating. Rivals can turn away and use flares.
- Fly through the center of consecutive gates to build a precision streak. The narrower gold rings are worth 40 extra points. A missed gate resets the streak, costs 60 points and removes the precision bonus on that approach. Elite requires using the afterburner.
- Tap **שוב באותו מסלול** to retry the same route. The split under each gate score shows the time difference from your best attempt in this series. A negative time means you are ahead. New routes and leaving the series clear those split times.

To play from two different devices, tap the person-plus button on Home. Each player gets an editable callsign independent of their personal profile. Tap **שיתוף הזמנה לחברות** to create a single-use link and open the system share sheet on supported devices. If the picker is unavailable, canceled or needs a fresh tap after a slow connection, share or copy the prepared link. Send it directly to another enrolled pilot. The first eligible account to accept joins the sender. The link expires after 24 hours and can be revoked. Either pilot can end a friendship.

Tap a friend's name in **משחק אונליין** to invite that pilot directly. The recipient can accept or decline the named in-app alert for one minute. Keep Sortie open. **שיתוף קישור למשחק** creates a separate 24-hour single-use game invitation. Its confirmation establishes the friendship and starts the live handoff in one transaction. Keep the link screen open to join automatically. Both pilots must still signal readiness. Alternatively, fly a challenge, submit a score, and give the other pilot up to 24 hours to reply.

## Local development preview

Use the project's installed dependencies and run `npm.cmd run preview:duel` from the Sortie checkout. The runner binds three ports on 127.0.0.1. It serves an in-memory copy of the app with synthetic profiles. There is no Google sign-in, Firebase project, image reader, notification subscription or journal sharing.

| Use | Local address |
| --- | --- |
| Split screen on a single keyboard | http://127.0.0.1:41960/ |
| First independent window, נועם | http://127.0.0.1:41961/ |
| Second independent window, דניאל | http://127.0.0.1:41962/ |

The two independent windows share a room. Each split screen has its own room. Narrow windows can switch pilots using the tabs. Widen the window to see both jets at once. The expand icon next to the keyboard guide puts both views into full screen in supporting browsers. To use different ports, run `node tools/duel-preview.cjs 42060` for ports 42060 through 42062. Stop a foreground preview with Ctrl+C.

1. Open a friend card. Press **הזמנה לדו־קרב חי** on one side and **קבלת ההזמנה** on the other. An unanswered invitation expires after a minute.
2. Choose an aircraft on each side. Press **מוכן לקרב** on both. Either pilot can change their mind while the other is still selecting.
3. First to three points wins. At 90 seconds the higher total wins and an equal score is a draw. A crash awards a point to the opponent. Simultaneous losses count on both sides. Both pilots start the next pass at full health.
4. To rematch, request another round on one screen and accept on the other. Leaving in flight forfeits the duel. A lost connection freezes both pilots and the clock for up to 15 seconds. Refreshing a pilot window can rejoin the match.

| Action | Left seat | Right seat | Independent window or solo |
| --- | --- | --- | --- |
| Steer | W A S D | Arrows | Mouse or arrows |
| Cannon | F | Enter | Click or Enter |
| Hold to lock, release at green | G | Space | Space |
| Flare | R | Comma | F |
| Roll | T | Period | A or D |
| Boost / brake | E / Q | ] / [ | W / S |
| Cockpit | V | Slash | V |

Drag on the left to steer and hold the double chevrons on the right to boost. Releasing them stops boost. An amber pointer and a callsign show where incoming fire originates. A red warning shows the nearest threat by time to impact, with its clock bearing, range, and an approximate impact time. Turns, packet timing and changes in speed affect the estimate. The large red button fires the cannon. Hold the missile button and release on green. The star-shaped flare button and roll button can break an incoming lock. Opening the keyboard guide drops held controls for both pilots without firing a missile. The match clock keeps running.

For a presentation, use full screen or a window wider than 664 CSS pixels. Live play asks the browser to avoid WebGL drivers with a major performance caveat. If the driver is too slow, Canvas draws the same models with a smaller set of effects. Persistent stalls first reduce scene resolution, then switch to Canvas without replacing the controls, the score or the HUD. The browser can keep a held control active briefly between rendered frames. After 350 ms with no control messages the server neutralizes that seat.

## Portable presentation

Run `node tools/build-arcade.cjs` to make an offline kit under `dev/shahak-offline/`. Copy that folder to a presentation laptop. Open `index.html` for a launcher with a printable Hebrew key map. Each of the two games also works as an individual file.

- **Shahak.html** includes solo combat against five simulated pilots, an 18-gate race, three difficulty levels, aircraft selection, a cockpit view and device-local records.
- **Shahak-Duo.html** starts both players in the hangar. It runs the same two-player simulation on one machine with no network, local service or identity provider.

The integrated app initializes the renderer only when a pilot opens the game. Its service worker pre-caches assets for solo and shared-keyboard play. Rebuild the keyboard controller with `node tools/build-shared.cjs` before updating the release manifest. The loopback server and synthetic accounts are excluded from the app.

## Data boundaries

**24-hour friend challenges** use the existing Firebase adapter and a mirrored, single-round document on the two friend links. Both players get the same seed and game mode. Only an explicitly submitted result updates the game record. Declines, withdrawals and expired rounds do not change the pair's tally. This is casual play with client-reported scores. Rules enforce participants, state transitions, shape and timing. A score is not independently validated against a replay.

**Local network simulation** uses a WebSocket service bound to the loopback interface. A seat is assigned by the local port. The client supplies bounded controls, ready state and menu choices. The server advances a shared 60 Hz simulation, resolves both pilots' damage together, and sends snapshots at up to 30 Hz during flight. Frames have no real identities or journal contents. Results stay in memory. The synthetic friend cards also support an in-memory version of the 24-hour flow. Closing the server discards those rooms.

Never expose the preview ports to the internet.

**Online live duels** use the separate `sortie-shahak` Worker. Firestore stores a short invitation state on both links. The Worker checks Google identity, sign-in revocation and the requesting user's current, accepted link. A signed single-use pass allows one seat for 20 seconds on the issuing origin. The WebSocket protocol carries the pass. The game never receives a Firebase token in a URL, class list, profile, notebook or flight data. Its server owns the same simulation as the local demo. Live results stay in memory.

An accepted session lasts up to eight minutes. Both sides have to connect within 75 seconds of the first arrival. A disconnect during a match pauses both sides for up to 15 seconds. If a round ends, both pilots may ask for a rematch within the same session while time and input budgets permit. A duplicate tab cannot take an active seat. If the session has ended, close it and send a fresh invitation.

## Live service operation

- Always target `worker/shahak.jsonc`. The default configuration controls the separate notebook reader and reminders.
- The two SQLite Durable Object classes use a one-use pass registry and one private room per accepted invitation. Keep the signing key only as an encrypted Worker secret. The configuration defaults to disabled. For a specifically approved deployment, run `wrangler deploy --config shahak.jsonc --var GAME_ENABLED:true` in `worker/`. Omitting the override stops new admissions. Keep existing secrets intact.
- Check HEAD and OPTIONS on `/join` from both approved site origins. Check signed-out POST rejection and the WebSocket gate. A readiness response alone cannot confirm a full signed-in match.
- UTC day caps are 90 new rooms, 1,800 passes total, 100 passes per pilot and 22 per room, including reconnect attempts. More than one round can use the same room. The caps preserve shared service headroom. Validate actual usage, costs and capacity before expanding access.

## Verification

- `node tests/duel.cjs` exercises simulation, controls, scoring, room lifecycle and timeouts.
- `node tests/duel-browser.cjs` uses two disposable Chrome profiles, Canvas and ephemeral loopback ports. In a separate PowerShell session set `$env:SHAHAK_WEBGL='1'` for two accelerated, double-density WebGL clients. On Windows use `$env:SHAHAK_WEBGL='software'` to test that Chrome flags the Microsoft Basic Render Driver and both pilots select Canvas. The test logs input receipt separately from the browser acknowledgement.
- `node tests/duel-rooms.cjs` fills the 12-table local preview with 24 synthetic clients and tests isolation, reconnects and safe seat reuse. This is a loopback check only.
- `node tests/duel-deck.cjs` checks the shared keyboard, narrow layouts, a simultaneous hit, dual refresh, cancellation while locked and keyboard repeat.
- `node tests/arcade-offline.cjs` opens both portable games with Chrome offline. Both this and the shared-screen test also accept `$env:SHAHAK_WEBGL='1'` to enable GPU acceleration.
- `node tests/duel-shared.cjs` verifies two seats and both sets of controls inside the installed offline app.
- `node tests/shahak-runtime.cjs` runs workerd with mocked provider responses. `node tests/shahak-load.cjs` runs 24 simulated clients for 90 seconds through 12 independent local rooms, then checks results and rematches. The runtime tests require the Worker's dependencies and x64 Node on Windows ARM.
- `node tools/test.cjs`, `node tests/notebook-upgrade.cjs --v42` and `node tools/test-cloud-emulators.cjs --duels` cover app regressions, local data preservation and the Firebase emulator. Run the three commands sequentially.
