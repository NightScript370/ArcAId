// Backup chat path for networks that block direct browser-to-browser links.
// Both players connect out to EMQX's free public MQTT broker and swap messages
// under a random topic they already share. The broker's operator could read
// these chats. This is only the small part of MQTT 3.1.1 the game needs.
const URL = 'wss://broker.emqx.io:8084/mqtt';
const ROOT = 'arcaid/imitation/v1';
const KEEPALIVE = 30; // seconds
const CONNECT = 0x10, CONNACK = 2, PUBLISH = 0x30, SUBSCRIBE = 0x82, SUBACK = 9, PING = 0xc0, DISCONNECT = 0xe0;
const encoder = new TextEncoder(), decoder = new TextDecoder();

/** MQTT strings carry a two-byte length. */
function field(s) {
  const b = encoder.encode(s);
  return [b.length >> 8, b.length & 255, ...b];
}

function packet(type, body = []) {
  const size = [];
  let n = body.length;
  do { size.push((n & 127) | (n > 127 ? 128 : 0)); n >>= 7; } while (n);
  return Uint8Array.from([type, ...size, ...body]);
}

/** Take the first whole packet off `bytes`, or null if it has not all arrived. */
function unpack(bytes) {
  let size = 0, shift = 0, at = 1;
  for (;;) {
    if (at >= bytes.length) return null;
    const b = bytes[at++];
    size |= (b & 127) << shift;
    shift += 7;
    if (b < 128) break;
  }
  if (bytes.length < at + size) return null;
  return { type: bytes[0] >> 4, body: bytes.subarray(at, at + size), rest: bytes.subarray(at + size) };
}

/** Same interface as the direct Channel: listen, send, close. */
class RelayChannel {
  constructor(id, side) {
    Object.assign(this, { queue: [], on: null, onclose: null, met: false, ended: false, buffer: new Uint8Array(0) });
    this.out = `${ROOT}/${id}/${side}`;
    this.in = `${ROOT}/${id}/${side === 'host' ? 'guest' : 'host'}`;
  }

  /** Resolves true once each side has heard the other. */
  open(ms) {
    return new Promise((resolve) => {
      this.settle = (ok) => { clearTimeout(timer); clearInterval(this.hello); resolve(ok); };
      const timer = setTimeout(() => this.finish(), ms);
      this.ws = new WebSocket(URL, 'mqtt');
      this.ws.binaryType = 'arraybuffer';
      this.ws.onopen = () => {
        // The "will" is sent for us if this browser vanishes without closing.
        const will = 0x04, clean = 0x02;
        this.ws.send(packet(CONNECT, [...field('MQTT'), 4, will | clean, 0, KEEPALIVE,
          ...field(`arcaid-${crypto.randomUUID()}`), ...field(this.out), ...field('{"relay":"bye"}')]));
      };
      this.ws.onmessage = ({ data }) => this.read(new Uint8Array(data));
      this.ws.onclose = () => this.finish();
    });
  }

  read(bytes) {
    const all = new Uint8Array(this.buffer.length + bytes.length);
    all.set(this.buffer);
    all.set(bytes, this.buffer.length);
    this.buffer = all;
    for (let p; (p = unpack(this.buffer));) {
      this.buffer = p.rest;
      if (p.type === CONNACK) {
        if (p.body[1] !== 0) { this.finish(); return; }
        this.ws.send(packet(SUBSCRIBE, [0, 1, ...field(this.in), 0]));
        this.beat = setInterval(() => this.raw(packet(PING)), KEEPALIVE * 500);
      } else if (p.type === SUBACK) {
        // Keep calling until the other side has subscribed too.
        this.send({ relay: 'hello' });
        this.hello = setInterval(() => this.send({ relay: 'hello' }), 500);
      } else if (p.type === PUBLISH >> 4) {
        const topic = p.body[0] * 256 + p.body[1];
        let m;
        try { m = JSON.parse(decoder.decode(p.body.subarray(2 + topic))); } catch { continue; }
        this.receive(m);
      }
    }
  }

  receive(m) {
    if (m?.relay === 'bye') { this.finish(); return; }
    if (m?.relay === 'hello') this.send({ relay: 'ready' });
    if (!this.met) { this.met = true; this.settle(true); }
    if (m?.relay) return;
    if (this.on) this.on(m); else this.queue.push(m);
  }

  raw(bytes) { if (this.ws.readyState === 1) this.ws.send(bytes); }
  send(m) { this.raw(packet(PUBLISH, [...field(this.out), ...encoder.encode(JSON.stringify(m))])); }
  listen(on, onclose) {
    this.on = on;
    this.onclose = onclose;
    this.queue.splice(0).forEach(on);
    if (this.ended) onclose?.();
  }

  /** The link is over, whichever side or fault ended it. */
  finish() {
    if (this.ended) return;
    this.ended = true;
    clearInterval(this.beat);
    this.settle(false);
    this.ws.close();
    this.onclose?.();
  }

  close() {
    this.onclose = null;
    this.send({ relay: 'bye' });
    this.raw(packet(DISCONNECT));
    this.finish();
  }
}

/** Meet the other player on the relay. `side` is 'host' or 'guest'. */
export async function openRelay(id, side, ms = 12000) {
  const channel = new RelayChannel(id, side);
  return await channel.open(ms) ? channel : null;
}
