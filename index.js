const express = require("express");
const fs = require("fs");
const login = require("ws3-fca");
const handleMessage = require("./commands");

const app = express();
const PORT = process.env.PORT || 3000;
let status = "⏳ جاري الاتصال بحساب قاديرو...";

app.get("/", (req, res) => {
  res.send(`<html dir="rtl"><body style="background:#0d0d14;color:#ffd700;font-family:sans-serif;text-align:center;padding:40px;"><h2>👑 حالة بوت قاديرو</h2><p style="color:#fff;font-size:20px;">${status}</p></body></html>`);
});
app.listen(PORT, "0.0.0.0", () => console.log("🌐 Server Ready"));

process.on("unhandledRejection", (e) => console.error("⚠️", e?.error || e?.message || e));
process.on("uncaughtException", (e) => console.error("⚠️", e?.message || e));

const opts = fs.existsSync("./appstate.json")
  ? { appState: JSON.parse(fs.readFileSync("./appstate.json", "utf8")) }
  : { email: process.env.FB_EMAIL, password: process.env.FB_PASSWORD };

login(opts, (err, api) => {
  if (err) {
    status = `❌ رفض فيسبوك الدخول: ${err.error || JSON.stringify(err)}`;
    return console.error("❌ Login Error:", err);
  }
  fs.writeFileSync("./appstate.json", JSON.stringify(api.getAppState()));
  api.setOptions({ listenEvents: true, selfListen: false });
  status = "✅ قاديرو متصل وجاهز في القروبات 24/7 👑";
  console.log("✅ قاديرو متصل!");
  api.listenMqtt((err, ev) => handleMessage(api, ev));
});
