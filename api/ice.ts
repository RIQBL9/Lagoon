// Vercel function: GET /api/ice gives the TV and phones relay logins, so
// phones can reach the TV even on Wi-Fi that blocks devices from talking to
// each other directly. Set TURN_KEY_ID and TURN_KEY_API_TOKEN in the Vercel
// project (see README). The key's secret stays here; browsers only get
// logins that expire. The dev server reuses this file (server/lan.ts).

interface TurnKey {
  id?: string;
  secret?: string;
}

const LOGIN_HOURS = 12;

export async function relayServers({ id, secret }: TurnKey): Promise<RTCIceServer[]> {
  if (!id || !secret) return [];
  const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(id)}/credentials/generate-ice-servers`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ttl: LOGIN_HOURS * 3600 }),
  });
  if (!res.ok) throw new Error(`Cloudflare TURN answered ${res.status}`);
  const { iceServers } = (await res.json()) as { iceServers?: RTCIceServer[] };
  return Array.isArray(iceServers) ? iceServers : [];
}

/**
 * Only hand logins to the site's own pages. It won't stop a determined
 * person, but it keeps other sites from quietly using up the relay.
 */
export function fromOwnSite(origin: string | null, host: string | null) {
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  const origin = request.headers.get("origin") ?? request.headers.get("referer");
  if (!fromOwnSite(origin, request.headers.get("host"))) {
    return Response.json({ iceServers: [] }, { status: 403, headers });
  }
  try {
    const iceServers = await relayServers({ id: process.env.TURN_KEY_ID, secret: process.env.TURN_KEY_API_TOKEN });
    return Response.json({ iceServers }, { headers });
  } catch (err) {
    console.error(err);
    return Response.json({ iceServers: [] }, { status: 502, headers });
  }
}
