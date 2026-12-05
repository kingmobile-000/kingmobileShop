// 3% advance: Razorpay QR + UPI order. Vercel ke "api" folder me advance.js naam se rakhiye.
// Keys: create-order.js ki tarah ./_keys.js se (wahi jo pehle se hain)
const { getKeys } = require("./_keys");
module.exports = async function (req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const K = getKeys(), key = K.KEY_ID, secret = K.KEY_SECRET;
  if (!key || !secret) return res.status(500).json({ error: "keys set nahi" });
  const rz = async (path, body) => {
    const r = await fetch("https://api.razorpay.com/v1/" + path, {
      method: body ? "POST" : "GET",
      headers: { Authorization: "Basic " + Buffer.from(key + ":" + secret).toString("base64"), "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined
    });
    const j = await r.json();
    if (!r.ok) throw new Error((j.error && j.error.description) || "Razorpay HTTP " + r.status);
    return j;
  };
  try {
    const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const okQr = /^qr_[A-Za-z0-9]+$/.test(b.qr || ""), okOid = /^order_[A-Za-z0-9]+$/.test(b.oid || "");
    if (b.action === "create") {
      const amt = Math.round(Number(b.amount) * 100);
      if (!(amt >= 100 && amt <= 10000000)) return res.status(400).json({ error: "amount galat" });
      const ref = String(b.ref || "").slice(0, 30);
      const qr = await rz("payments/qr_codes", { type: "upi_qr", name: "KING MOBILE SHOP", usage: "single_use", fixed_amount: true, payment_amount: amt, description: "Advance " + ref, notes: { ref } });
      const order = await rz("orders", { amount: amt, currency: "INR", receipt: ref, payment_capture: 1, notes: { ref } });
      return res.status(200).json({ ok: true, qr: qr.id, img: qr.image_url, oid: order.id, key, amt: amt / 100 });
    }
    if (b.action === "status" && (okQr || okOid)) {
      let pid = "", via = "";
      if (okQr) {
        const p = (await rz("payments/qr_codes/" + b.qr + "/payments")).items.find(x => x.status === "captured");
        if (p) { pid = p.id; via = "QR"; }
      }
      if (!pid && okOid) {
        const p = (await rz("orders/" + b.oid + "/payments")).items.find(x => x.status === "captured");
        if (p) { pid = p.id; via = "UPI"; if (okQr) await rz("payments/qr_codes/" + b.qr + "/close", {}).catch(() => {}); }
      }
      return res.status(200).json({ ok: true, paid: !!pid, pid, via });
    }
    if (b.action === "close" && okQr) {
      await rz("payments/qr_codes/" + b.qr + "/close", {});
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: "action galat" });
  } catch (e) {
    return res.status(502).json({ error: String((e && e.message) || e) });
  }
};
