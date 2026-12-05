# Test Report

- **Date tested:** 5 December 2026
- **Environment:** Windows 11 laptop, Chrome, two tabs at http://localhost:3000, room name `test-room`
- **Automated tests:** `npm test` (Node.js built-in test runner)

## Manual test cases

| ID | Test | Expected result | Actual result | Status |
|----|------|-----------------|---------------|--------|
| 1 | Two tabs join the same room | Both tabs show their own video and the other person's video; status shows Connected | Both tabs showed both videos and the status **Connected** | Pass |
| 2 | **Failure:** page refresh in one tab, then rejoin | The other tab shows that the person left; after rejoining, both tabs return to Connected | The first tab showed "The other person left. Waiting for someone to join..."; after the second tab clicked Join, both showed **Connected** | Pass |
| 3 | **Failure:** camera and microphone permission blocked | A clear error message is shown and the app does not crash; after allowing access and joining again, it works | Red message: "Camera/microphone permission was denied. Allow access in the browser address bar, then press Join again." After allowing access and clicking Join, the status showed "Connected to room test-room" | Pass |
| 4 | Camera off and on | The button text changes; the other tab's video goes black, then returns | Button changed between "Camera off" and "Camera on"; the other tab's video went black and returned | Pass |
| 5 | Mute and unmute | The button text changes and the audio track is disabled / enabled | Button changed between "Mute" and "Unmute". In the browser console, `localStream.getAudioTracks()[0].enabled` returned `false` when muted and `true` when unmuted | Pass |
| 6 | Leave releases media | Buttons are disabled, status shows Not connected, and the browser's microphone indicator disappears once all tabs have left | After Leave, the buttons were greyed out and the status showed "Not connected". The microphone icon disappeared after both tabs left | Pass |

## Automated tests (`npm test`)

| ID | Test | Expected | Actual | Status |
|----|------|----------|--------|--------|
| A1 | Second person joining notifies the first | First person receives `peer-joined` | As expected | Pass |
| A2 | An offer is relayed to the other person | Other person receives the offer | As expected | Pass |
| A3 | **Failure:** a third person tries to join a full room | Receives `room-full` | As expected | Pass |
| A4 | **Failure:** invalid (non-JSON) data is sent | Server replies with an error and keeps working | As expected | Pass |
| A5 | **Failure and recovery:** a person disconnects and rejoins | Other person is told `peer-left`, then `peer-joined` after rejoin | As expected | Pass |

Result: 5 tests, 5 passed, 0 failed.

## Evidence (screenshots in `screenshots/`)

- Test 1: `test1-tab1-connected.png`, `test1-tab2-connected.png`
- Test 2: `test2-peer-left.png`, `test2-rejoined.png`
- Test 3: `test3-permission-denied.png`, `test3-recovered.png`
- Automated tests: `automated-tests.png`

## What happened during testing and remaining limitations

All manual and automated tests passed on the first full run. Remaining limitations:

- Everything was tested on one laptop with two tabs. A test between two different devices has not been done.
- Whether sound really stops when muted was checked through the audio track state, not by ear on a second device.
- Recovery from a network failure (ICE restart when the connection state becomes Failed) is implemented but not yet tested.
- Only two participants per room are supported.
