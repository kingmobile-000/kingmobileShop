// Recharge aur loan kist ke liye. Purani kisi file ko nahi badalta; Key _keys.js se hi leta hai.
const crypto = require("crypto");
const { getKeys } = require("./_keys");

module.exports = async (req, res) => {
  const pass = (process.env.RC_PROXY_KEY || "").trim();
  let b = req.body || {};
  if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  if (req.method !== "POST" || pass.length < 16 || b.pass !== pass) return res.status(403).json({ error: "no access" });

  const { KEY_ID, KEY_SECRET } = getKeys();
  const path = String(b.path || "");
  if (path === "keyid") return res.status(200).json({ key_id: KEY_ID });
  if (path === "sign") {
    const text = String(b.text || "");
    if (!/^order_\w+\|pay_\w+$/.test(text)) return res.status(400).json({ error: "galat text" });
    return res.status(200).json({ signature: crypto.createHmac("sha256", KEY_SECRET).update(text).digest("hex") });
  }
  const create = (path === "orders" || path === "payment_links") && b.body;
  if (!create && !/^(orders\/order_\w+|payments\/pay_\w+|payment_links\/plink_\w+)$/.test(path)) return res.status(400).json({ error: "galat path" });

  const opt = { headers: { Authorization: "Basic " + Buffer.from(KEY_ID + ":" + KEY_SECRET).toString("base64") } };
  if (create) {
    opt.method = "POST";
    opt.headers["Content-Type"] = "application/json";
    opt.body = JSON.stringify(b.body);
  }
  try {
    const r = await fetch("https://api.razorpay.com/v1/" + path, opt);
    const j = await r.json();
    if (create) j.key_id = KEY_ID;
    return res.status(r.status).json(j);
  } catch (e) {
    return res.status(502).json({ error: "Razorpay tak nahi pahunche" });
  }
};
