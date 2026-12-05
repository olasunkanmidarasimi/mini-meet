// app.js - the browser side of Mini Meet.
// Order of events: join room -> get camera/mic -> talk to the server ->
// exchange offer / answer / candidates -> live audio and video.

const roomInput = document.getElementById('roomInput');
const joinBtn = document.getElementById('joinBtn');
const leaveBtn = document.getElementById('leaveBtn');
const muteBtn = document.getElementById('muteBtn');
const camBtn = document.getElementById('camBtn');
const statusEl = document.getElementById('status');
const errorEl = document.getElementById('error');
const localVideo = document.getElementById('localVideo');
const remoteVideo = document.getElementById('remoteVideo');

// STUN server: a free Google server that helps each browser learn its public address.
const RTC_CONFIG = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

let ws = null;              // connection to our signaling server
let pc = null;              // the WebRTC connection to the other person
let localStream = null;     // our own camera and microphone
let isCaller = false;       // true if we are the one who creates the offer
let pendingCandidates = []; // routes that arrive before the offer is processed
let leavingOnPurpose = false;

function setStatus(text, cssClass) {
  statusEl.textContent = 'Status: ' + text;
  statusEl.className = cssClass || '';
}

function showError(text) {
  errorEl.textContent = text || '';
}

function setInMeeting(inMeeting) {
  joinBtn.disabled = inMeeting;
  roomInput.disabled = inMeeting;
  leaveBtn.disabled = !inMeeting;
  muteBtn.disabled = !inMeeting;
  camBtn.disabled = !inMeeting;
}

function send(msg) {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
}

// ---------- Joining ----------
async function joinRoom() {
  showError('');
  const room = roomInput.value.trim();
  if (!room) return showError('Please type a room name.');

  setStatus('Connecting... (asking for camera and microphone)', 'connecting');
  try {
    localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
  } catch (err) {
    // FAILURE SCENARIO 1: permission denied or no device. Show a clear message;
    // the person can fix it and press Join again (recovery).
    setStatus('Disconnected', 'disconnected');
    if (err.name === 'NotAllowedError') {
      showError('Camera/microphone permission was denied. Allow access in the browser address bar, then press Join again.');
    } else if (err.name === 'NotFoundError') {
      showError('No camera or microphone was found on this device.');
    } else {
      showError('Could not start camera/microphone: ' + err.message);
    }
    return;
  }
  localVideo.srcObject = localStream;
  setInMeeting(true);
  muteBtn.textContent = 'Mute';
  camBtn.textContent = 'Camera off';

  leavingOnPurpose = false;
  const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${protocol}://${location.host}`);
  ws.onopen = () => send({ type: 'join', room });
  ws.onmessage = (event) => handleServerMessage(JSON.parse(event.data));
  ws.onclose = () => {
    if (!leavingOnPurpose) {
      // FAILURE SCENARIO 2: lost connection to the server.
      showError('Lost connection to the server. Press Leave, then Join to try again.');
      setStatus('Disconnected', 'disconnected');
    }
  };
}

// ---------- Messages from the server ----------
async function handleServerMessage(msg) {
  try {
    switch (msg.type) {
      case 'joined':
        setStatus('Connected to room "' + msg.room + '". Waiting for the other person...', 'connecting');
        break;

      case 'room-full':
        showError('This room already has two people. Try another room name.');
        leave();
        break;

      case 'peer-joined': // someone arrived and WE start the call
        isCaller = true;
        createPeerConnection();
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        send({ type: 'offer', sdp: pc.localDescription });
        break;

      case 'offer': // the other person is calling us
        if (!pc) createPeerConnection();
        await pc.setRemoteDescription(msg.sdp);
        await flushPendingCandidates();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        send({ type: 'answer', sdp: pc.localDescription });
        break;

      case 'answer':
        if (pc) {
          await pc.setRemoteDescription(msg.sdp);
          await flushPendingCandidates();
        }
        break;

      case 'candidate':
        if (pc && pc.remoteDescription) await pc.addIceCandidate(msg.candidate);
        else pendingCandidates.push(msg.candidate); // too early, keep it for later
        break;

      case 'peer-left':
        closePeerConnection();
        setStatus('The other person left. Waiting for someone to join...', 'disconnected');
        break;

      case 'error':
        showError(msg.message);
        break;
    }
  } catch (err) {
    showError('Something went wrong: ' + err.message);
  }
}

async function flushPendingCandidates() {
  for (const c of pendingCandidates) await pc.addIceCandidate(c);
  pendingCandidates = [];
}

// ---------- The WebRTC connection ----------
function createPeerConnection() {
  closePeerConnection(); // never keep an old connection around
  pc = new RTCPeerConnection(RTC_CONFIG);

  // send our camera and microphone to the other person
  localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));

  // when their video arrives, show it
  pc.ontrack = (event) => { remoteVideo.srcObject = event.streams[0]; };

  // each possible network route we find is sent to the other person
  pc.onicecandidate = (event) => {
    if (event.candidate) send({ type: 'candidate', candidate: event.candidate });
  };

  // show the connection state on screen
  pc.onconnectionstatechange = () => {
    const state = pc.connectionState;
    if (state === 'connecting') setStatus('Connecting...', 'connecting');
    if (state === 'connected') { setStatus('Connected', 'connected'); showError(''); }
    if (state === 'disconnected') setStatus('Disconnected (trying to recover...)', 'disconnected');
    if (state === 'failed') {
      setStatus('Failed', 'failed');
      restartIce(); // RECOVERY: try new network routes
    }
  };
}

async function restartIce() {
  if (!isCaller || !pc) return; // only the caller makes the new offer
  try {
    const offer = await pc.createOffer({ iceRestart: true });
    await pc.setLocalDescription(offer);
    send({ type: 'offer', sdp: pc.localDescription });
  } catch (err) {
    showError('Could not recover the connection: ' + err.message);
  }
}

function closePeerConnection() {
  if (pc) {
    pc.onconnectionstatechange = null;
    pc.close();
    pc = null;
  }
  pendingCandidates = [];
  remoteVideo.srcObject = null;
}

// ---------- Controls ----------
function toggleMute() {
  const track = localStream && localStream.getAudioTracks()[0];
  if (!track) return;
  track.enabled = !track.enabled;
  muteBtn.textContent = track.enabled ? 'Mute' : 'Unmute';
}

function toggleCamera() {
  const track = localStream && localStream.getVideoTracks()[0];
  if (!track) return;
  track.enabled = !track.enabled;
  camBtn.textContent = track.enabled ? 'Camera off' : 'Camera on';
}

function leave() {
  leavingOnPurpose = true;
  send({ type: 'leave' });
  if (ws) { ws.close(); ws = null; }
  closePeerConnection();
  // release the camera and microphone so the browser light turns off
  if (localStream) {
    localStream.getTracks().forEach((track) => track.stop());
    localStream = null;
  }
  localVideo.srcObject = null;
  isCaller = false;
  setInMeeting(false);
  setStatus('Not connected', 'disconnected');
}

joinBtn.addEventListener('click', joinRoom);
leaveBtn.addEventListener('click', leave);
muteBtn.addEventListener('click', toggleMute);
camBtn.addEventListener('click', toggleCamera);
