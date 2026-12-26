# שחק · SHAHAK

Shahak is an original browser arcade game. The seven flyable aircraft, three fictional arenas, gates, instruments, insignia and sound effects use the local renderer. Aircraft handling and cockpit layouts are artistic approximations for play. Rubik is packaged under the license in `arcade/OFL.txt`.

## Play in Sortie

Tap the jet on Home to fly solo. A desktop window of at least 940 × 580 also offers **שניים על מקלדת אחת**. Both sides can choose an aircraft and press **מוכן לקרב**. The keyboard button shows the controls. The close button returns to solo selection. Neither mode needs a network connection once the app and its assets are installed and offline access is available.

Shahak shows a skippable orientation cue and opens in landscape on phones even when rotation is locked. Native landscape takes over when available. Use the gear in the hangar or pause screen for **General**, **Display**, **Audio & radio** or **Controls**. Change language under **הגדרות → כללי → שפת המשחק**. This preference stays on the device. The journal and all pilot-entered content keep their language. The English voice channel has its own volume. Display includes rotation, preferred view, lighting and reduced motion. The phone icon toggles portrait until Shahak closes.

Tap **משחק אונליין** on the flight deck or **אתגר חבר** on pause or after a solo round. The indicator marks incoming invitations. Choose a pilot to offer a live duel or start a separate 24-hour score challenge. A solo score is never sent. The return arrow steps back through the picker and the close button returns to the previous screen, including a paused solo flight. Online matches keep running while their menu is open. Use **תפריט** or M for controls and **השיאים שלי** for the six local records.

**משחק מהיר** is a local first-to-ten free-for-all with five computer pilots and live standings. Rivals step up after 22, 44 and 72 seconds alive or after two, four and seven consecutive kills. Losing a plane resets that pressure. **דו־קרב** is first to three against one bot. **שערים** is a timed solo course. **קבוצות** puts two simulated wingmen on your side against three opponents. **מערכה** has 36 sequential missions in six chapters. Earlier campaign progress carries forward. Each mission offers up to three stars. The map, precision requirements, equipment, lighting and survival conditions depend on the mission.

Tap the radar or press G to expand the map. Solo flight pauses. Online play stays live and the team lead can mark a formation. The last few seconds leading to a loss are held in memory for an optional replay from the opponent's cockpit. Replays are discarded on the next game. Reduced motion disables automatic playback.

### Private live matches

Open **משחק אונליין → פתיחת חדר פרטי** or **קבוצות → חדר אונליין**. Share the room link from the lobby. The invite is reusable within its room for eligible, signed-in accounts while it is open. Opening a link asks for confirmation. It creates no new friendship. Pilot slots display temporary callsigns. Direct friends can also enter a lobby from a named invitation and expand the teams.

The host chooses the arena, a format and a team size. Capture the flag supports two, three or four pilots on each side. Other formats support one to three. Each player chooses equipment and confirms readiness. A rule change clears readiness. A full side swap needs someone on the other team to accept. After takeoff there is no countdown to a draw.

| Live format | Win condition |
| --- | --- |
| דו־קרב | First side to three eliminations |
| משחק מהיר | First side to ten eliminations |
| מרוץ שערים | First pilot to clear 18 gates wins for the team |
| לכידת הדגל | First team to bring three enemy flags home |

In **Capture the flag**, enter the other team's colored zone and fly the flag home. The flag moves with the carrier. A downed or disconnected carrier returns the flag to its base. Eliminations never add points. An equal score on the same simulation tick requires another capture to break the tie. Choose **לכידת הדגל → מול המחשב** to play with AI, or **חדר אונליין** for an invitation-only room.

Reopen Sortie on each device to get the timing dial. If a returning pilot is still using pre-v45 controls, the whole room uses the previous flare rule for that round so the game never asks a player to hit an invisible target. The next ready check negotiates again. Capture the flag always requires updated players.

Simultaneous final eliminations continue until one team leads. Friendly fire does no damage. Each pilot respawns independently. When everyone votes to play again the room returns to setup. The old shared keyboard and asynchronous score challenges retain their separate rules.

The journal and the game show one progression from Bronze I through Grandmaster III. Existing logged flight time contributes 60 XP per hour, rounded to tenths of an hour, plus 25 per brief. Journal adjustments update that component. Game activity adds XP once per completed round, excluding disconnects, forfeits and two-player shared keyboards. Private per-installation counters merge by maximum within an account. Friends see the division on the shared card. Game XP is self-reported for cosmetic rewards and is unsuitable for competitive verification.

Open **האנגר** to preview and equip aircraft and paint schemes. The F-15I and F-16I are available immediately. Higher ranks unlock five additional airframes and four additional paint schemes. In solo play and new live rooms, aircraft differ in pace, turn rate, acceleration and afterburner reserve. Open **חימוש ומפה** to allocate up to six points across missiles, reserve and cannon rounds. Standard flight continues after the afterburner runs dry. Campaign stars, arena, formation and per-aircraft loadouts are local preferences scoped to the current pilot. Private game XP retains the existing account sync.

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

This runner exercises the earlier two-pilot protocol and its timed rounds. Use the team browser tests below for the new room protocol. The two independent windows share a room. Each split screen has its own room. Narrow windows can switch pilots using the tabs. Widen the window to see both jets at once. The expand icon next to the keyboard guide puts both views into full screen in supporting browsers. To use different ports, run `node tools/duel-preview.cjs 42060` for ports 42060 through 42062. Stop a foreground preview with Ctrl+C.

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

Drag on the left to steer. Release to hold bank and pitch, then steer the other way to level out. Holding full pitch continues into a loop. Double-tap empty sky on the left or right to look 90° in that direction. Double-tap again to face forward. On a single-player keyboard, Q and E do the same. Hold the blue afterburner on the right for boost or the amber airbrake beside it to slow down.

Tap the gun to fire. Hold the missile and release when locked. An amber arc shows incoming fire. A red arc, distance and flight-time estimate identify the next inbound missile. Tap the flare fan or the dial when its pointer enters the green sector. Each missile has a new target window. A mistimed release takes a hit. Solo flight slows down during a warning, while live and shared-keyboard players stay on a common clock. Opening the keyboard guide drops both sets of controls without launching a missile.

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

**Online live duels** use the separate `sortie-shahak` Worker. Firestore stores a short invitation state on both links. The Worker checks Google identity, sign-in revocation and the requesting user's current, accepted link. A signed single-use pass allows one seat for 20 seconds on the issuing origin. The WebSocket protocol carries the pass. The game never receives a Firebase token in a URL, class list, profile, notebook or flight data. The server controls damage, progress and results. Only positions and control response are predicted on the player's device. The client draws the other aircraft between timestamped updates. Live results stay in memory.

A direct invitation needs both pilots to connect within 75 seconds of the first arrival. The team lobby allows up to four minutes to join. Links and initial admission expire after eight minutes. During play the server can renew its allocation without extending the invitation. A lost connection releases the controls while remaining players keep flying. The same verified account has a 15-second window to reclaim its seat, even if the link has expired. Losing an entire side ends the round by forfeit. Mixed-version direct invitations and the local shared keyboard keep their legacy protocol. For the untimed choices, both friends must be on v44 or later.

## Live service operation

- Always target `worker/shahak.jsonc`. The default configuration controls the separate notebook reader and reminders.
- The two SQLite Durable Object classes use a one-use pass registry and one private room per accepted invitation. Keep the signing key only as an encrypted Worker secret. The configuration defaults to disabled. For a specifically approved deployment, run `wrangler deploy --config shahak.jsonc --var GAME_ENABLED:true` in `worker/`. Omitting the override stops new admissions. Keep existing secrets intact.
- Check HEAD and OPTIONS on `/join` and `/team` from both approved site origins. Check signed-out POST rejection and the WebSocket gate. A readiness response alone cannot confirm a full signed-in match.
- The shared cap is 90 two-pilot room allocations per UTC day. Larger rooms reserve an allocation per pair. Long matches draw another allocation per pair when the session or input budget needs renewal. Hitting the limit closes the room without awarding a draw. Other UTC day limits are 1,800 passes total, 100 passes per pilot and 22 per room, including reconnect attempts. More than one round can use the same room. The caps preserve shared service headroom. Validate actual usage, costs and capacity before expanding access.

## Verification

- `node tests/duel.cjs` exercises simulation, controls, scoring, room lifecycle and timeouts.
- `node tests/duel-browser.cjs` uses two disposable Chrome profiles, Canvas and ephemeral loopback ports. In a separate PowerShell session set `$env:SHAHAK_WEBGL='1'` for two accelerated, double-density WebGL clients. On Windows use `$env:SHAHAK_WEBGL='software'` to test that Chrome flags the Microsoft Basic Render Driver and both pilots select Canvas. The test logs input receipt separately from the browser acknowledgement.
- `node tests/duel-rooms.cjs` fills the 12-table local preview with 24 synthetic clients and tests isolation, reconnects and safe seat reuse. This is a loopback check only.
- `node tests/duel-deck.cjs` checks the shared keyboard, narrow layouts, a simultaneous hit, dual refresh, cancellation while locked and keyboard repeat.
- `node tests/arcade-offline.cjs` opens both portable games with Chrome offline. Both this and the shared-screen test also accept `$env:SHAHAK_WEBGL='1'` to enable GPU acceleration.
- `node tests/duel-shared.cjs` verifies two seats and both sets of controls inside the installed offline app.
- `node tests/shahak-runtime.cjs` runs workerd with mocked provider responses. `node tests/shahak-load.cjs` runs 24 simulated clients for 90 seconds through 12 independent local rooms, then checks results and rematches. The runtime tests require the Worker's dependencies and x64 Node on Windows ARM.
- `node tests/arena-operations.cjs`, `node tests/arena-operations-browser.cjs` and `node tests/arena-v45-browser.cjs` check 36 missions, equipment, map and replay, phone controls, localization, audio playback and timed flares.
- `node tests/team-match.cjs` covers 12 team size and format combinations, respawns and voting. `node tests/online-motion.cjs` checks client motion at controlled latencies and frame rates.
- With workerd dependencies, run `node tests/team-runtime.cjs`, `node tests/team-runtime.cjs --lease` for shortened admission expiry, and `node tests/team-browser.cjs` for six isolated Chrome contexts. Add `--flags` to finish a full 4v4 flag match in eight isolated contexts. `node tests/team-load.cjs` runs 24 local pilots for 94 seconds across four room instances. Add `--flags` to exercise four 4v4 rooms with 32 simulated pilots. All of these use synthetic identities. On Windows ARM use x64 Node for workerd.
- `node tools/test.cjs`, `node tests/notebook-upgrade.cjs --v44.1` and `node tools/test-cloud-emulators.cjs --duels` cover app regressions, local data preservation and the Firebase emulator. Run the three commands sequentially.

### Art, sound and sources

GPT Image provided original panel art for each airframe and the 48 control glyphs in `arcade/actions.webp`, `navigation.webp` and `systems.webp`. The camera moves in 3D, and the instruments, canopy highlights and indicators respond to the current flight. Public references include the [F-15E front cockpit](https://www.af.mil/About-Us/Fact-Sheets/Display/Article/104499/f-15e-strike-eagle/viewType/Print/viewClass/f-15e-strike-eagle/) and [F-35 helmet display](https://www.jsf.mil/hmds). No cockpit is certified for instruction.

The radio uses original game dialogue informed by the [public 2025 multi-service brevity manual](https://www.alssa.mil/Portals/9/Documents/mttps/brevity_2025.pdf?ver=cm6IQtKGlwVtQPbVyTxsYg%3D%3D). Speech was synthesized offline using [Piper en_US-libritts_r-medium](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/libritts_r/medium/MODEL_CARD), then filtered, compressed, layered with carrier noise and encoded as a mono MP3. The game ships the resulting clips only. Piper's voice training corpus is [LibriTTS-R](https://www.openslr.org/141/), Yuma Koizumi et al. (2023), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). No microphone or speech service is required.
