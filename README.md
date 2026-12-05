# Mini Meet

A small web app where two people join the same room and talk over live audio and video using WebRTC.
Built for the Newwaves Ecosystem Application Developer technical assessment.

## What it does

- Join a meeting by typing a room name (two people per room)
- Live two-way audio and video between two browser sessions (WebRTC)
- Mute / unmute the microphone
- Turn the camera on / off
- Leave a meeting, which releases the camera and microphone
- Shows the connection state: Connecting, Connected, Disconnected, Failed
- Shows clear error messages (for example when camera or microphone permission is denied)
- Recovery: after a page refresh or a lost connection, the person can rejoin the same room

## Requirements

- Windows, macOS or Linux
- [Node.js](https://nodejs.org) (LTS version)
- A browser with camera and microphone, such as Chrome

## Setup and run

```
npm install
npm start
```

Then open http://localhost:3000 in your browser.

To try it on one computer, open the address in **two tabs**, type the same room name (for example `test-room`) in both, click **Join** and allow camera and microphone access. Use earphones or mute one tab to avoid echo.

## Run the automated tests

```
npm test
```

This runs 5 tests on the signaling server (joining, relaying messages, a full room, invalid data, leaving and rejoining).

## Project structure

```
server.js          Express web server + WebSocket signaling server
test.js            Automated tests for the signaling server
public/index.html  The page
public/app.js      Browser code: camera, WebRTC connection, controls, status
TESTS.md           Test cases, expected and actual results, evidence
screenshots/       Screenshots used as test evidence
```

## How it works (short version)

1. Each browser asks for the camera and microphone (`getUserMedia`).
2. Each browser connects to the server over a WebSocket and joins a room.
3. When the second person joins, the server tells the first person, who creates an *offer*.
4. The server only passes messages (offer, answer, network candidates) between the two browsers.
5. The browsers then connect directly with `RTCPeerConnection`. Audio and video do not pass through the server.
6. A free public STUN server (Google) helps each browser find its public address.

## Known limitations

- Only two people per room
- Tested in Chrome, with two tabs on one Windows laptop
- STUN only, no TURN server, so the call may fail on some strict networks
- No login or room passwords, so anyone who knows a room name can join it
- Served over plain HTTP on localhost. For other devices on a network, HTTPS would be required for camera access
- The reconnection after a network failure (ICE restart) is written but has not been tested
- Muting was verified by checking that the audio track is disabled, not by listening on a second device

## Use of AI tools (disclosure)

- **Claude (Anthropic)** was used throughout: to explain how WebRTC works, to write the first version of `server.js`, `test.js`, `public/index.html` and `public/app.js`, and to help plan the testing and documentation.
- I set up the project, ran the app and the automated tests, performed all of the manual tests in `TESTS.md`, and captured the screenshots myself.
- No secrets, passwords or API keys are used or stored in this repository.
- No Newwaves or Konn3ct systems, APIs or data were used.
