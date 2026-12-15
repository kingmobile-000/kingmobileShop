// Vercel Serverless Function: Razorpay order banata hai (secret key sirf yahin rehti hai)
// Isi file me 3% advance (QR + UPI) bhi hai: body me action = create / status / close aaye to advance wala hissa chalta hai.
// Alag advance.js ki zarurat nahi. Keys wahi jo Vercel me set hain.

// Keys ek hi jagah se padhta hai (_keys.js jaisa hi, isliye alag file ki zarurat nahi)
const pick = (...names) => {
  for (const n of names) {
    let v = process.env[n];
    if (typeof v === "string") {
      v = v.trim().replace(/^["']|["']$/g, "").trim();
      if (v) return v;
    }
  }
  return "";
};
const getKeys = () => ({
  KEY_ID: pick("RAZORPAY_KEY_ID", "RAZORPAY_KEYID", "RZP_KEY_ID", "NEXT_PUBLIC_RAZORPAY_KEY_ID"),
  KEY_SECRET: pick("RAZORPAY_KEY_SECRET", "RAZORPAY_SECRET", "RZP_KEY_SECRET"),
});

const cors = (res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
};

const readBody = (req) => {
  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  return b || {};
};

// ---------- 3% ADVANCE (QR + UPI) ----------
async function advance(b, res, KEY_ID, KEY_SECRET) {
  const rz = async (path, body) => {
    const r = await fetch("https://api.razorpay.com/v1/" + path, {
      method: body ? "POST" : "GET",
      headers: { Authorization: "Basic " + Buffer.from(KEY_ID + ":" + KEY_SECRET).toString("base64"), "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = await r.json();
    if (!r.ok) throw new Error((j.error && j.error.description) || "Razorpay HTTP " + r.status);
    return j;
  };
  try {
    const okQr = /^qr_[A-Za-z0-9]+$/.test(b.qr || ""), okOid = /^order_[A-Za-z0-9]+$/.test(b.oid || "");
    if (b.action === "create") {
      const amt = Math.round(Number(b.amount) * 100);
      if (!(amt >= 100 && amt <= 10000000)) return res.status(400).json({ error: "amount galat" });
      const ref = String(b.ref || "").slice(0, 30);
      const qr = await rz("payments/qr_codes", { type: "upi_qr", name: "KING MOBILE SHOP", usage: "single_use", fixed_amount: true, payment_amount: amt, description: "Advance " + ref, notes: { ref } });
      const order = await rz("orders", { amount: amt, currency: "INR", receipt: ref, payment_capture: 1, notes: { ref } });
      return res.status(200).json({ ok: true, qr: qr.id, img: qr.image_url, oid: order.id, key: KEY_ID, amt: amt / 100 });
    }
    if (b.action === "status" && (okQr || okOid)) {
      let pid = "", via = "";
      if (okQr) {
        const p = (await rz("payments/qr_codes/" + b.qr + "/payments")).items.find((x) => x.status === "captured");
        if (p) { pid = p.id; via = "QR"; }
      }
      if (!pid && okOid) {
        const p = (await rz("orders/" + b.oid + "/payments")).items.find((x) => x.status === "captured");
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
}

module.exports = async (req, res) => {
  cors(res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });

  const { KEY_ID, KEY_SECRET } = getKeys();
  if (!KEY_ID || !KEY_SECRET) return res.status(500).json({ error: "Razorpay keys set nahi hain (server par RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET nahi mili: /api/health kholkar dekhiye)" });

  const b = readBody(req);

  // advance wala kaam (QR / status / close)
  if (b.action === "create" || b.action === "status" || b.action === "close") return advance(b, res, KEY_ID, KEY_SECRET);

  // ---------- pehle jaisa normal order (item ka online payment) ----------
  const amount = Number(b.amount);                       // rupees
  if (!isFinite(amount) || amount < 1 || amount > 200000)
    return res.status(400).json({ error: "Amount galat hai" });

  // ---- LIVE SALE: rakam kam nahi ho sakti (Google Sheet wale server se rate mila kar) ----
  try {
    const GS = process.env.GS_URL || "https://script.google.com/macros/s/AKfycby739dRs7oX_SYidOaq4mUbD7VZz660VSrk07gECF7Zd2lcvAZlDVblicIKbDadBch4/exec";
    let cfg = null;
    for (let t = 0; t < 2 && !cfg; t++) {
      try {
        const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 7000);
        const rr = await fetch(GS, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ action: "cfg" }), signal: ac.signal });
        clearTimeout(tm); const jj = await rr.json(); if (jj && jj.live) cfg = jj;
      } catch (e) {}
    }
    if (!cfg) return res.status(503).json({ error: "Server error: rate check nahi ho paya, dobara koshish kijiye" });
    const sku = String(b.sku == null ? "" : b.sku), it = String(b.item == null ? "" : b.item);
    const need = {};
    const add = (k, q) => { if (cfg.live[k] && !need[k]) need[k] = Math.max(1, Math.round(Number(q) || 1)); };
    if (Array.isArray(b.live)) b.live.slice(0, 20).forEach((l) => l && add(String(l.k), l.q));
    const mk = sku || it; add(mk, 1); add(mk + "|" + it, 1);
    let min = 0; for (const k in need) min += Number(cfg.live[k].price) * need[k];
    if (amount + 0.001 < min) return res.status(409).json({ error: "Rate badal gaya hai (kam se kam Rs " + min + "). Page refresh karke dobara Order Now dabaiye." });
  } catch (e) {
    return res.status(503).json({ error: "Server error: rate check" });
  }
  const paise = Math.round(amount * 100);
  const clean = (v, n) => String(v == null ? "" : v).slice(0, n);

  try {
    const r = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Basic " + Buffer.from(KEY_ID + ":" + KEY_SECRET).toString("base64"),
      },
      body: JSON.stringify({
        amount: paise,
        currency: "INR",
        receipt: "KM" + Date.now().toString(36).toUpperCase(),
        notes: {
          item: clean(b.item, 100),
          sku: clean(b.sku, 40),
          qty: clean(b.qty, 5),
          name: clean(b.name, 60),
          mobile: clean(b.mobile, 14),
        },
      }),
    });
    const j = await r.json();
    if (!r.ok || !j.id) return res.status(502).json({ error: (j.error && j.error.description) || "Order nahi bana" });
    return res.status(200).json({ orderId: j.id, amount: j.amount, key: KEY_ID });
  } catch (e) {
    return res.status(500).json({ error: "Server error" });
  }
};
