// test.js - automated tests for the signaling server.
// Run with: npm test   (uses Node's built-in test runner, nothing extra to install)

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const WebSocket = require('ws');
const { createServer } = require('./server');

let server;
let port;
const clients = [];

before(async () => {
  server = createServer();
  await new Promise((resolve) => server.listen(0, resolve)); // port 0 = any free port
  port = server.address().port;
});

after(() => {
  clients.forEach((c) => c.terminate());
  server.wss.clients.forEach((c) => c.terminate());
  server.close();
});

// Connects a test client and lets us wait for a message of a given type.
function connect() {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://localhost:${port}`);
    ws.queue = [];
    ws.waiters = [];
    ws.on('message', (data) => {
      const msg = JSON.parse(data);
      const i = ws.waiters.findIndex((w) => w.type === msg.type);
      if (i >= 0) ws.waiters.splice(i, 1)[0].resolve(msg);
      else ws.queue.push(msg);
    });
    ws.on('open', () => {
      clients.push(ws);
      resolve(ws);
    });
  });
}

function next(ws, type) {
  const i = ws.queue.findIndex((m) => m.type === type);
  if (i >= 0) return Promise.resolve(ws.queue.splice(i, 1)[0]);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for "${type}"`)), 2000);
    ws.waiters.push({ type, resolve: (m) => { clearTimeout(timer); resolve(m); } });
  });
}

const join = (ws, room) => ws.send(JSON.stringify({ type: 'join', room }));

test('TC1: second person joining notifies the first person', async () => {
  const a = await connect();
  const b = await connect();
  join(a, 'room-tc1');
  await next(a, 'joined');
  join(b, 'room-tc1');
  await next(b, 'joined');
  const msg = await next(a, 'peer-joined');
  assert.strictEqual(msg.type, 'peer-joined');
});

test('TC2: an offer is relayed to the other person only', async () => {
  const a = await connect();
  const b = await connect();
  join(a, 'room-tc2');
  await next(a, 'joined');
  join(b, 'room-tc2');
  await next(b, 'joined');
  await next(a, 'peer-joined');
  a.send(JSON.stringify({ type: 'offer', sdp: { type: 'offer', sdp: 'fake-sdp' } }));
  const offer = await next(b, 'offer');
  assert.strictEqual(offer.sdp.sdp, 'fake-sdp');
});

test('TC3 (failure): a third person is refused when the room is full', async () => {
  const a = await connect();
  const b = await connect();
  const c = await connect();
  join(a, 'room-tc3');
  await next(a, 'joined');
  join(b, 'room-tc3');
  await next(b, 'joined');
  join(c, 'room-tc3');
  const msg = await next(c, 'room-full');
  assert.strictEqual(msg.type, 'room-full');
});

test('TC4 (failure): invalid data does not crash the server', async () => {
  const a = await connect();
  a.send('this is not json');
  const err = await next(a, 'error');
  assert.strictEqual(err.type, 'error');
  // the server must still work afterwards
  join(a, 'room-tc4');
  const ok = await next(a, 'joined');
  assert.strictEqual(ok.room, 'room-tc4');
});

test('TC5 (failure + recovery): leaving notifies the other person and rejoining works', async () => {
  const a = await connect();
  const b = await connect();
  join(a, 'room-tc5');
  await next(a, 'joined');
  join(b, 'room-tc5');
  await next(b, 'joined');
  await next(a, 'peer-joined');
  b.close(); // simulates a page refresh or lost connection
  await next(a, 'peer-left');
  const b2 = await connect(); // the person comes back
  join(b2, 'room-tc5');
  await next(b2, 'joined');
  const msg = await next(a, 'peer-joined');
  assert.strictEqual(msg.type, 'peer-joined');
});
