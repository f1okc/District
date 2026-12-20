/*
  The Wisp tunnel, with the ad blocker in front of it.

  Scramjet and Ultraviolet send every connection a page makes through this tunnel. It is the wisp-js server, with
  one change: before a connection to a website is opened, the ad blocker is asked, and ad servers get a "blocked" answer
  instead of a connection. Nothing else about the tunnel is different.
*/
import { WebSocketServer } from 'ws';

export function createTunnel({ wisp, packet, adblock }) {
  const wss = new WebSocketServer({ noServer: true });
  const { stream_types, close_reasons } = packet;

  class DistrictConnection extends wisp.ServerConnection {
    constructor(ws, path, opts, cid) { super(ws, path, opts); this.cid = cid; }
    create_stream(streamId, type, hostname, port) {
      if (type === stream_types.TCP && adblock.blocks(this.cid, hostname)) {
        this.send_close_packet(streamId, close_reasons.HostBlocked).catch(() => {});
        return;
      }
      return super.create_stream(streamId, type, hostname, port);
    }
  }

  /* the same steps as wisp.routeRequest, with the person's ad blocker settings passed along */
  function route(req, socket, head) {
    const opts = { wisp_version: req.headers['sec-websocket-protocol'] && wisp.options.wisp_version === 2 ? 2 : 1 };
    const cid = adblock.cidFor(req);
    wss.handleUpgrade(req, socket, head, async ws => {
      ws.binaryType = 'arraybuffer';
      try {
        if (!String(req.url).endsWith('/')) { ws.close(); return; }
        const conn = new DistrictConnection(ws, req.url, opts, cid);
        await conn.setup();
        await conn.run();
      } catch { try { ws.close(); } catch { /* already closed */ } }
    });
  }

  return { route };
}
