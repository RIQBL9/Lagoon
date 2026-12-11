// Servers that help a phone and the TV find a route to each other.
//
// STUN finds a direct route, which works on most home Wi-Fi. Plenty of
// networks block that, even with both devices on the same Wi-Fi (school,
// work, guest and mesh networks, or routers that hide devices from each
// other), and then traffic has to go through a TURN relay. Relay logins come
// from /api/ice (api/ice.ts). VITE_TURN_* is for using some other relay.

const STUN: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
  { urls: "stun:stun.cloudflare.com:3478" },
];

function fixedTurn(): RTCIceServer[] {
  const urls = (import.meta.env.VITE_TURN_URLS ?? "")
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);
  if (!urls.length) return [];
  return [{ urls, username: import.meta.env.VITE_TURN_USERNAME, credential: import.meta.env.VITE_TURN_CREDENTIAL }];
}

const isTurn = (s: RTCIceServer) => [s.urls].flat().some((u) => u.startsWith("turn"));

async function fetchRelay(): Promise<RTCIceServer[]> {
  try {
    const res = await fetch("/api/ice", { signal: AbortSignal.timeout(5000) });
    const { iceServers } = (await res.json()) as { iceServers?: RTCIceServer[] };
    return Array.isArray(iceServers) ? iceServers.filter(isTurn) : [];
  } catch {
    // No relay set up, or offline. Direct routes may still work.
    return [];
  }
}

let servers: RTCIceServer[] = STUN;

/** Fetches fresh relay logins. Call before making a Peer; the logins last 12 hours. */
export async function loadIceServers() {
  servers = [...STUN, ...fixedTurn(), ...(await fetchRelay())];
  return servers;
}

export const hasTurn = () => servers.some(isTurn);
