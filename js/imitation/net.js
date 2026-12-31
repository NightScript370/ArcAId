// Matchmaking and chat between two browsers, with no server of our own.
//
// 1. Both browsers open a WebSocket to PeerJS's free public broker, which only
//    passes small messages between named clients.
// 2. Everyone tries to register the same well-known "lobby" name. The first
//    succeeds and waits; anyone told the name is taken calls that person.
// 3. The two swap WebRTC offers through the broker, then talk directly. The
//    lobby name is released so the next pair can meet.
// 4. If their networks block a direct link, both move to the relay instead.
import { openRelay } from './relay.js';

const BROKER = 'wss://0.peerjs.com/peerjs';
const LOBBY = 'arcaid-imitation-v1-';
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }];
const DIRECT_MS = 6000; // how long to try a direct link before using the relay
const token = () => crypto.getRandomValues(new Uint32Array(2)).join('');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Resolve with the first event that `test` accepts, or null at the deadline. */
function waitFor(target, type, ms, test = (e) => e) {
  return new Promise((resolve) => {
    const done = (v) => { clearTimeout(timer); target.removeEventListener(type, on); resolve(v); };
    const on = (e) => { const v = test(e); if (v) done(v); };
    const timer = setTimeout(done, Math.max(0, ms), null);
    target.addEventListener(type, on);
  });
}

/** One named connection to the broker. `state` is 'open', 'taken' or 'error'. */
class Broker extends EventTarget {
  async open(id) {
    this.ws = new WebSocket(`${BROKER}?key=peerjs&id=${id}&token=${token()}&version=1.5.4`);
    this.ws.onmessage = ({ data }) => {
      try { this.dispatchEvent(new CustomEvent('msg', { detail: JSON.parse(data) })); } catch { /* not for us */ }
    };
    this.ws.onerror = () => this.dispatchEvent(new CustomEvent('msg', { detail: { type: 'ERROR' } }));
    const first = await waitFor(this, 'msg', 5000, (e) => e.detail.type);
    this.beat = setInterval(() => this.send({ type: 'HEARTBEAT' }), 5000);
    return first === 'OPEN' ? 'open' : first === 'ID-TAKEN' ? 'taken' : 'error';
  }
  send(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  close() { clearInterval(this.beat); this.ws.close(); }
}

/** Chat channel: on(message), onclose(), send(object), close(). */
class Channel {
  constructor(pc, dc) {
    Object.assign(this, { pc, dc, queue: [], on: null, onclose: null });
    dc.onmessage = ({ data }) => {
      let m;
      try { m = JSON.parse(data); } catch { return; }
      if (this.on) this.on(m); else this.queue.push(m);
    };
    dc.onclose = () => this.onclose?.();
  }
  listen(on, onclose) { this.on = on; this.onclose = onclose; this.queue.splice(0).forEach(on); }
  send(m) { if (this.dc.readyState === 'open') this.dc.send(JSON.stringify(m)); }
  close() { this.onclose = null; setTimeout(() => this.pc.close(), 300); }
}

/** Wait for network candidates so one message carries the whole description. */
async function describe(pc, desc) {
  await pc.setLocalDescription(desc);
  if (pc.iceGatheringState !== 'complete') {
    await waitFor(pc, 'icegatheringstatechange', 2000, () => pc.iceGatheringState === 'complete');
  }
  return { type: pc.localDescription.type, sdp: pc.localDescription.sdp };
}

// The broker validates payloads, so follow PeerJS's documented message shape.
const offerBody = (sdp, connectionId) => ({ sdp, type: 'data', connectionId, label: connectionId, reliable: true, serialization: 'json' });
const answerBody = (sdp, connectionId) => ({ sdp, type: 'data', connectionId });

/** Use the direct link if it opens in time, otherwise meet on the relay. */
async function connect(pc, incoming, id, side) {
  const giveUp = Date.now() + DIRECT_MS;
  const dc = await incoming;
  if (dc && (dc.readyState === 'open' || await waitFor(dc, 'open', giveUp - Date.now()))) return new Channel(pc, dc);
  pc.close();
  return openRelay(id, side);
}

async function answer(broker, { src, payload }) {
  const pc = new RTCPeerConnection({ iceServers: ICE });
  const { connectionId } = payload;
  await pc.setRemoteDescription(payload.sdp);
  const sdp = await describe(pc, await pc.createAnswer());
  const incoming = waitFor(pc, 'datachannel', DIRECT_MS, (e) => e.channel);
  broker.send({ type: 'ANSWER', dst: src, payload: answerBody(sdp, connectionId) });
  broker.close(); // frees the lobby name for the next pair
  return connect(pc, incoming, connectionId, 'host');
}

async function call(broker, lobby) {
  const pc = new RTCPeerConnection({ iceServers: ICE });
  const dc = pc.createDataChannel('chat'), connectionId = `dc_${token()}`;
  broker.send({ type: 'OFFER', dst: lobby, payload: offerBody(await describe(pc, await pc.createOffer()), connectionId) });
  const reply = await waitFor(broker, 'msg', 7000, (e) => e.detail.type === 'ANSWER' && e.detail.payload);
  if (!reply) { pc.close(); return null; }
  await pc.setRemoteDescription(reply.sdp);
  return connect(pc, dc, connectionId, 'guest');
}

/**
 * Look for another browser until `ms` runs out. Resolves to a Channel or null.
 * `cancelled()` lets the caller give up early.
 */
export async function findPeer({ room = '', ms = 12000, cancelled = () => false }) {
  if (!('RTCPeerConnection' in window) || !navigator.onLine) return null;
  const lobby = LOBBY + (room.toLowerCase().replace(/[^a-z0-9]/g, '') || 'open');
  const end = Date.now() + ms;
  while (Date.now() < end && !cancelled()) {
    const broker = new Broker();
    let channel = null;
    try {
      const state = await broker.open(lobby);
      if (state === 'open') {
        while (!channel && Date.now() < end && !cancelled()) {
          // Short waits so cancelling is noticed quickly.
          const offer = await waitFor(broker, 'msg', Math.min(500, end - Date.now()), (e) => e.detail.type === 'OFFER' && e.detail);
          if (offer) channel = await answer(broker, offer);
        }
      } else if (state === 'taken') {
        broker.close();
        const guest = new Broker();
        if (await guest.open(`arcaid-${token()}`) === 'open') channel = await call(guest, lobby);
        guest.close();
      }
    } catch (err) {
      console.warn('Matchmaking attempt failed:', err);
    }
    broker.close();
    if (channel && cancelled()) { channel.close(); return null; }
    if (channel) return channel;
    await sleep(400 + Math.random() * 900); // two callers must not retry in lockstep
  }
  return null;
}
