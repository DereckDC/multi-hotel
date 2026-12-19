import type { VercelRequest, VercelResponse } from "@vercel/node";
import { resolveShort } from "../src/mapPoint.mjs";
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (
    req.method !== "POST" ||
    !req.headers["content-type"]?.startsWith("application/json")
  )
    return res.status(405).end();
  try {
    const pin = await resolveShort(req.body?.url);
    if (pin) return res.status(200).json(pin);
  } catch {}
  return res
    .status(422)
    .json({ error: "El enlace no reveló un marcador exacto." });
}
