const crypto = require("crypto");

const FB_DB = "https://aldhiya-store-default-rtdb.firebaseio.com";
const DEFAULT_URL = "https://aldhiya-store.vercel.app/";

function base64url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function loadServiceAccount() {
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || "").trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (_) {
    try {
      const dec = Buffer.from(raw, "base64").toString("utf8");
      return JSON.parse(dec);
    } catch (__) {
      return null;
    }
  }
}

async function getAccessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64url(JSON.stringify({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  }));
  const unsigned = header + "." + claim;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  const privateKey = String(sa.private_key || "").replace(/\\n/g, "\n");
  const sig = signer
    .sign(privateKey)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=" + encodeURIComponent(unsigned + "." + sig)
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || ("OAuth status " + res.status));
  }
  return data.access_token;
}

async function verifyAdminPin(pin) {
  try {
    const r = await fetch(FB_DB + "/aldhiya_store_v1/settings.json");
    const s = r.ok ? await r.json() : null;
    const expected = String((s && (s.adminPin || s.pin || s.adminCode || s.adminPass)) || "2026");
    return String(pin || "") === expected;
  } catch (_) {
    return String(pin || "") === "2026";
  }
}

async function sendSingleFcm(projectId, accessToken, token, title, body, targetUrl) {
  const res = await fetch("https://fcm.googleapis.com/v1/projects/" + encodeURIComponent(projectId) + "/messages:send", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + accessToken,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      message: {
        token: token,
        notification: {
          title: title,
          body: body
        },
        webpush: {
          headers: { Urgency: "high" },
          notification: {
            title: title,
            body: body,
            icon: DEFAULT_URL + "icon-512.png?v3",
            badge: DEFAULT_URL + "icon-512.png?v3",
            dir: "rtl",
            lang: "ar"
          },
          fcm_options: {
            link: targetUrl
          }
        },
        data: {
          title: title,
          body: body,
          url: targetUrl
        }
      }
    })
  });
  if (res.ok) return { ok: true };
  let errText = "";
  try { errText = await res.text(); } catch (_) {}
  const invalid = res.status === 404 || errText.includes("UNREGISTERED") || errText.includes("INVALID_ARGUMENT");
  return { ok: false, invalid: invalid, status: res.status, error: errText.slice(0, 180) };
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Method not allowed" });

  try {
    const sa = loadServiceAccount();
    if (!sa || !sa.client_email || !sa.private_key || !sa.project_id) {
      return res.status(500).json({
        ok: false,
        missing_env: true,
        error: "متغير FIREBASE_SERVICE_ACCOUNT غير مضبوط بعد في إعدادات Vercel"
      });
    }

    let bodyObj = req.body;
    if (typeof bodyObj === "string") {
      try { bodyObj = JSON.parse(bodyObj); } catch (_) { bodyObj = {}; }
    }
    bodyObj = bodyObj || {};

    const pinOk = await verifyAdminPin(bodyObj.adminPin);
    if (!pinOk) {
      return res.status(403).json({ ok: false, error: "رمز الإدارة غير صحيح" });
    }

    const title = String(bodyObj.title || "").trim();
    const body = String(bodyObj.body || "").trim() || "تصفّح أحدث عروض متجر الضياء الآن";
    const targetUrl = String(bodyObj.url || DEFAULT_URL).trim() || DEFAULT_URL;
    const testToken = String(bodyObj.testToken || "").trim();

    if (!title) {
      return res.status(400).json({ ok: false, error: "عنوان الإشعار مطلوب" });
    }

    let targets = [];
    if (testToken) {
      targets.push({ key: null, token: testToken });
    } else {
      const tr = await fetch(FB_DB + "/aldhiya_fcm_tokens_v1.json");
      const rawTokens = tr.ok ? await tr.json() : null;
      if (rawTokens && typeof rawTokens === "object") {
        Object.keys(rawTokens).forEach((k) => {
          const item = rawTokens[k];
          if (item && item.token) targets.push({ key: k, token: item.token });
        });
      }
    }

    if (!targets.length) {
      return res.status(200).json({ ok: true, sent: 0, failed: 0, total: 0, removed: 0 });
    }

    const accessToken = await getAccessToken(sa);
    let sent = 0;
    let failed = 0;
    let removed = 0;
    const staleKeys = [];

    for (let i = 0; i < targets.length; i += 20) {
      const batch = targets.slice(i, i + 20);
      const results = await Promise.all(
        batch.map((t) => sendSingleFcm(sa.project_id, accessToken, t.token, title, body, targetUrl))
      );
      results.forEach((r, idx) => {
        if (r.ok) {
          sent++;
        } else {
          failed++;
          if (r.invalid && batch[idx].key) staleKeys.push(batch[idx].key);
        }
      });
    }

    if (staleKeys.length) {
      await Promise.all(
        staleKeys.map((k) =>
          fetch(FB_DB + "/aldhiya_fcm_tokens_v1/" + encodeURIComponent(k) + ".json", { method: "DELETE" }).catch(() => {})
        )
      );
      removed = staleKeys.length;
    }

    return res.status(200).json({
      ok: true,
      sent: sent,
      failed: failed,
      total: targets.length,
      removed: removed
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: String(err && err.message ? err.message : err) });
  }
};
