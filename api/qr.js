// api/qr.js  -  seedha UPI QR (keys Vercel ke Environment Variables se aati hain)
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  try {
    const b = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const auth = "Basic " + Buffer.from(process.env.RAZORPAY_KEY_ID + ":" + process.env.RAZORPAY_KEY_SECRET).toString("base64");
    const rz = async (path, body) => {
      const r = await fetch("https://api.razorpay.com/v1/payments/qr_codes" + path, {
        method: body ? "POST" : "GET",
        headers: { Authorization: auth, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const j = await r.json();
      if (!r.ok) throw new Error((j.error && j.error.description) || "Razorpay error");
      return j;
    };
    if (b.action === "status") {
      if (!/^qr_\w+$/.test(b.id || "")) throw new Error("galat QR id");
      const l = await rz("/" + b.id + "/payments");
      const p = (l.items || []).find((x) => x.status === "captured");
      return res.status(200).json({ ok: true, paid: !!p, pid: p ? p.id : "" });
    }
    const paise = Math.round(Number(b.amount) * 100);
    if (!(paise >= 100)) throw new Error("rakam galat hai");
    const q = await rz("", {
      type: "upi_qr", name: "KING MOBILE SHOP", usage: "single_use",
      fixed_amount: true, payment_amount: paise,
      description: "Order " + String(b.no || ""), notes: { order: String(b.no || "") },
    });
    return res.status(200).json({ ok: true, id: q.id, img: q.image_url });
  } catch (e) {
    return res.status(400).json({ ok: false, error: e.message });
  }
}
