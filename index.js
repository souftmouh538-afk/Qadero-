const express = require("express");
const fs = require("fs");
const login = require("fca-unofficial");
const handleMessage = require("./commands");

process.on("unhandledRejection", (e) => console.error("⚠️", e?.error || e?.message || e));
process.on("uncaughtException", (e) => console.error("⚠️", e?.message || e));

const app = express();
app.use(express.urlencoded({ extended: true, limit: "5mb" }));
const PORT = process.env.PORT || 3000;
let status = "⏳ جاري الاتصال بحساب قاديرو...";

app.get("/", (req, res) => {
  res.send(`<html dir="rtl"><body style="background:#0d0d14;color:#ffd700;font-family:sans-serif;text-align:center;padding:30px;"><h2>👑 لوحة تشغيل بوت قاديرو</h2><p style="color:#fff;font-size:18px;background:#1a1a24;padding:12px;border-radius:8px;">${status}</p><form method="POST" action="/cookie"><p style="color:#ccc;">الصق كود AppState JSON هنا لتشغيل البوت فوراً:</p><textarea name="c" rows="6" style="width:92%;background:#111;color:#4ade80;border:2px solid #ffd700;border-radius:8px;padding:8px;" placeholder='[{"key":"c_user",...}]'></textarea><br><br><button style="background:#ffd700;color:#000;padding:12px 30px;font-weight:bold;border:none;border-radius:8px;font-size:16px;">🚀 تشغيل قاديرو الآن</button></form></body></html>`);
});

app.post("/cookie", (req, res) => {
  try {
    const raw = req.body.c.trim();
    const parsed = JSON.parse(raw).map(c => ({ ...c, key: c.key || c.name, name: c.name || c.key }));
    fs.writeFileSync("./appstate.json", JSON.stringify(parsed));
    res.send("<html dir='rtl'><body style='background:#0d0d14;color:#4ade80;text-align:center;padding:40px;font-family:sans-serif;'><h2>✅ تم حفظ الكود! ارجع للخلف وحدّث الصفحة</h2></body></html>");
    connectFB();
  } catch (e) { res.send("<h2 style='color:red;text-align:center'>❌ الكود غير صحيح أو ناقص!</h2>"); }
});

app.listen(PORT, "0.0.0.0", () => console.log("🌐 Server Ready"));

function connectFB() {
  status = "⏳ جاري محاولة الاتصال بفيسبوك...";
  const opts = fs.existsSync("./appstate.json")
    ? { appState: JSON.parse(fs.readFileSync("./appstate.json", "utf8")) }
    : { email: process.env.FB_EMAIL, password: process.env.FB_PASSWORD, forceLogin: true };

  login(opts, (err, api) => {
    if (err) {
      status = `❌ سبب الرفض: ${err.error || JSON.stringify(err)}`;
      return console.error("❌ Login Error:", err);
    }
    fs.writeFileSync("./appstate.json", JSON.stringify(api.getAppState()));
    api.setOptions({ listenEvents: true, selfListen: false, updatePresence: true, autoMarkRead: true });
    status = "✅ قاديرو متصل وجاهز في القروبات 24/7 👑";
    api.listenMqtt((err, ev) => {
      if (err) return console.error(err);
      handleMessage(api, ev);
    });
  });
}
connectFB();
