// server.js - serves the web page and acts as the "switchboard" (signaling server).
// It never touches audio or video. It only passes small text messages
// (offer, answer, candidate) between the two browsers in the same room.

const express = require('express');
const http = require('http');
const path = require('path');
const { WebSocketServer } = require('ws');

const MAX_PER_ROOM = 2; // this app is for two people only

function createServer() {
  const app = express();
  app.use(express.static(path.join(__dirname, 'public'))); // serves public/index.html

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server });
  const rooms = new Map(); // room name -> Set of connected sockets

  function send(ws, msg) {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
  }

  function otherPeer(ws) {
    const room = rooms.get(ws.room);
    if (!room) return null;
    for (const peer of room) if (peer !== ws) return peer;
    return null;
  }

  function leaveRoom(ws) {
    if (!ws.room) return;
    const room = rooms.get(ws.room);
    if (room) {
      room.delete(ws);
      room.forEach((peer) => send(peer, { type: 'peer-left' }));
      if (room.size === 0) rooms.delete(ws.room); // clean up empty rooms
    }
    ws.room = null;
  }

  wss.on('connection', (ws) => {
    ws.room = null;

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw); // bad input must never crash the server
      } catch {
        return send(ws, { type: 'error', message: 'Invalid message format' });
      }
      if (!msg || typeof msg.type !== 'string') return;

      switch (msg.type) {
        case 'join': {
          const name = String(msg.room || '').trim().slice(0, 50);
          if (!name) return send(ws, { type: 'error', message: 'Room name is required' });
          if (ws.room) leaveRoom(ws);

          const room = rooms.get(name) || new Set();
          if (room.size >= MAX_PER_ROOM) return send(ws, { type: 'room-full' });

          const waiting = [...room]; // people already in the room
          room.add(ws);
          rooms.set(name, room);
          ws.room = name;

          send(ws, { type: 'joined', room: name });
          // Tell the person who was already waiting that someone arrived.
          // That person will start the call by creating the "offer".
          waiting.forEach((peer) => send(peer, { type: 'peer-joined' }));
          break;
        }
        case 'offer':
        case 'answer':
        case 'candidate': {
          const peer = otherPeer(ws);
          if (peer) send(peer, { type: msg.type, sdp: msg.sdp, candidate: msg.candidate });
          break;
        }
        case 'leave':
          leaveRoom(ws);
          break;
      }
    });

    ws.on('close', () => leaveRoom(ws));
    ws.on('error', () => leaveRoom(ws));
  });

  server.wss = wss;
  return server;
}

module.exports = { createServer };

// Start listening only when run directly with: node server.js
if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  createServer().listen(PORT, () => {
    console.log(`Mini Meet running at http://localhost:${PORT}`);
  });
}
