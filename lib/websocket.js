// A small RFC 6455 server. No dependencies, because the whole point is that this
// drops onto Render (or anywhere with Node) without an install step.
const crypto = require('crypto');

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_MESSAGE = 64 * 1024;          // nothing a player types is anywhere near this
const PING_EVERY = 25000;               // proxies hang up on idle sockets, so keep talking
const PATIENCE = 70000;

function frame(payload, opcode = 1) {
  const body = Buffer.from(payload);
  let header;
  if (body.length < 126) header = Buffer.from([0x80 | opcode, body.length]);
  else if (body.length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode; header[1] = 126; header.writeUInt16BE(body.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode; header[1] = 127; header.writeBigUInt64BE(BigInt(body.length), 2);
  }
  return Buffer.concat([header, body]);
}

// Attach to an http server. `onMessage(socket, parsedJson)` and `onClose(socket)`.
function serve(server, { onMessage, onClose }) {
  server.on('upgrade', (request, socket) => {
    const key = request.headers['sec-websocket-key'];
    if (request.headers.upgrade !== 'websocket' || !key) return socket.destroy();

    socket.setNoDelay(true);
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
      'Sec-WebSocket-Accept: ' + crypto.createHash('sha1').update(key + GUID).digest('base64') + '\r\n\r\n');

    socket.id = crypto.randomUUID();
    socket.send = (type, data) => { if (!socket.destroyed) socket.write(frame(JSON.stringify({ type, data }))); };

    let buffer = Buffer.alloc(0), fragments = [], seenAt = Date.now();
    const heartbeat = setInterval(() => {
      if (Date.now() - seenAt > PATIENCE) return shutdown();
      if (!socket.destroyed) socket.write(frame('', 9));
    }, PING_EVERY);

    let closed = false;
    function shutdown() {
      if (closed) return;
      closed = true;
      clearInterval(heartbeat);
      socket.destroy();
      onClose(socket);
    }

    socket.on('data', chunk => {
      seenAt = Date.now();
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 2) {
        const final = (buffer[0] & 0x80) !== 0, opcode = buffer[0] & 0x0f;
        const masked = (buffer[1] & 0x80) !== 0;
        let length = buffer[1] & 0x7f, offset = 2;
        if (length === 126) {
          if (buffer.length < 4) return;
          length = buffer.readUInt16BE(2); offset = 4;
        } else if (length === 127) {
          if (buffer.length < 10) return;
          length = Number(buffer.readBigUInt64BE(2)); offset = 10;
        }
        const total = offset + (masked ? 4 : 0) + length;
        if (length > MAX_MESSAGE || total > MAX_MESSAGE) return shutdown();
        if (buffer.length < total) return;

        let body = buffer.subarray(offset + (masked ? 4 : 0), total);
        if (masked) {
          const mask = buffer.subarray(offset, offset + 4);
          body = Buffer.from(body);
          for (let i = 0; i < body.length; i++) body[i] ^= mask[i % 4];
        }
        buffer = buffer.subarray(total);

        if (opcode === 8) return shutdown();
        if (opcode === 9) { socket.write(frame(body, 10)); continue; }   // ping -> pong
        if (opcode === 10) continue;                                     // pong, already noted above
        fragments.push(body);
        if (!final) continue;
        const message = Buffer.concat(fragments).toString('utf8');
        fragments = [];
        try { onMessage(socket, JSON.parse(message)); } catch { /* a malformed frame is not worth dropping a player over */ }
      }
    });

    socket.on('close', shutdown);
    socket.on('error', shutdown);
  });
}

module.exports = { serve };
