/**
 * Read the owner's blocked days from RinseHQ, server to server, so the booking
 * calculator can grey out days (or half-days) they're not available.
 *
 * Authenticated with the same intake key as the enquiry relay — the key never
 * reaches the browser. Fail-open: any problem returns an empty map so the
 * calculator behaves exactly as before, and RinseHQ's own intake check is the
 * hard backstop that refuses a blocked booking.
 */
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const key = process.env.RINSEHQ_INTAKE_KEY;
  if (!key) return res.status(200).json({ blocked: {} });

  const intakeUrl = process.env.RINSEHQ_INTAKE_URL || 'https://www.rinsehq.co.uk/api/intake';
  const url = intakeUrl.replace(/\/api\/intake\/?$/, '/api/blocked');

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    const r = await fetch(url, { headers: { 'x-intake-key': key }, signal: ctrl.signal });
    clearTimeout(timer);
    if (!r.ok) return res.status(200).json({ blocked: {} });
    const data = await r.json();
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
    return res.status(200).json({ blocked: data.blocked || {} });
  } catch {
    return res.status(200).json({ blocked: {} });
  }
}
