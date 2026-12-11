import type { Connect, Plugin } from "vite";
import { networkInterfaces } from "node:os";
import { fromOwnSite, relayServers } from "../api/ice.ts";

// When the TV page is opened at localhost, the QR code needs this computer's
// Wi-Fi address instead, so phones on the same network can reach it.
// Only used by the local dev server; a deployed site uses its own address.
// It also serves /api/ice locally, which Vercel runs from api/ice.ts.

function lanAddresses() {
  return Object.values(networkInterfaces())
    .flat()
    .filter((n) => n && n.family === "IPv4" && !n.internal)
    .map((n) => n!.address);
}

const hostInfo: Connect.NextHandleFunction = (_req, res) => {
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify({ addresses: lanAddresses() }));
};

/** The same relay logins as the deployed /api/ice, using TURN_KEY_* from .env.local. */
const iceInfo =
  (env: Record<string, string>): Connect.NextHandleFunction =>
  async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    let iceServers: RTCIceServer[] = [];
    const origin = req.headers.origin ?? req.headers.referer ?? null;
    if (fromOwnSite(origin, req.headers.host ?? null)) {
      try {
        iceServers = await relayServers({ id: env.TURN_KEY_ID, secret: env.TURN_KEY_API_TOKEN });
      } catch (err) {
        console.error(err);
      }
    }
    res.end(JSON.stringify({ iceServers }));
  };

export function lanAddress(env: Record<string, string>): Plugin {
  return {
    name: "lagoon-lan-address",
    configureServer(server) {
      server.middlewares.use("/api/host", hostInfo);
      server.middlewares.use("/api/ice", iceInfo(env));
    },
    configurePreviewServer(server) {
      server.middlewares.use("/api/host", hostInfo);
      server.middlewares.use("/api/ice", iceInfo(env));
    },
  };
}
