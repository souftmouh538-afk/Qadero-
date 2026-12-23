const fs = require("fs");
const path = require("path");
const Jimp = require("jimp");
const { GoogleGenerativeAI } = require("@google/generative-ai");

const OWNERS = ["61576502626671", "61592031057961"];
const model = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "").getGenerativeModel({ model: "gemini-1.5-flash" });

let db = { u: {}, g: {}, c: {} };
if (fs.existsSync("./db.json")) try { db = JSON.parse(fs.readFileSync("./db.json", "utf8")); } catch (e) {}
const save = () => fs.writeFileSync("./db.json", JSON.stringify(db));

const getU = (id, n = "بطل") => {
  if (!db.u[id]) db.u[id] = { id, n, w: 500, b: 0, xp: 0, lv: 1, it: [], cl: null, sp: null, fr: null, jail: 0, d: 0, wk: 0, mx: 0 };
  if (n !== "بطل") db.u[id].n = n;
  return db.u[id];
};
const getG = (id) => (db.g[id] ||= { on: false, adm: [], game: null });
const isKing = (id) => OWNERS.includes(String(id));
const hist = {}, dmWarn = new Set();

async function card(red, lines) {
  const img = new Jimp(650, 320, "#0d0d14");
  const col = Jimp.cssColorToHex(red ? "#ef4444" : "#ffd700");
  for (let x = 8; x < 642; x++) { img.setPixelColor(col, x, 8); img.setPixelColor(col, x, 311); }
  for (let y = 8; y < 312; y++) { img.setPixelColor(col, 8, y); img.setPixelColor(col, 641, y); }
  const f1 = await Jimp.loadFont(Jimp.FONT_SANS_32_WHITE), f2 = await Jimp.loadFont(Jimp.FONT_SANS_16_WHITE);
  img.print(f1, 25, 25, "KADIRO ROYAL ARENA");
  lines.forEach((l, i) => img.print(f2, 30, 85 + i * 38, String(l)));
  const p = path.join(__dirname, `c_${Date.now()}.png`);
  await img.writeAsync(p);
  return p;
}

const GAMES = {
  "!خمن": { q: "فاكهة صفراء يحبها القردة؟", a: "موز" },
  "!رتب": { q: "رتب الحروف: (ج - ا - ز - ئ - ر)", a: "جزائر" },
  "!لغز": { q: "يمشي بلا أرجل ويبكي بلا عيون؟", a: "سحاب" },
  "!ايموجي": { q: "خمن الفيلم: 🦁👑", a: "الاسد الملك" },
  "!مثل": { q: "كمل المثل: اللي فاتو وقتو...", a: "ما يطمع في وقت الناس" },
  "!سؤال": { q: "عاصمة الجزائر؟", a: "الجزائر" }
};
const SHOP = { luck: ["بطاقة الحظ", 500], shield: ["درع الحماية", 800], rod: ["سنارة ذهبية", 2500], mask: ["قناع المافيا", 4000], dragon: ["تنين ناري", 15000], castle: ["قلعة ملكية", 50000], diamond: ["ماسة ملكية", 100000] };
module.exports = async function handleMessage(api, ev) {
  if (!ev || ev.type !== "message" || !ev.body) return;
  const { threadID: tid, senderID: sid, body, messageID: mid, mentions } = ev;
  const msg = body.trim();
  if (tid === sid) { if (!dmWarn.has(sid)) { dmWarn.add(sid); api.sendMessage("انا نخدم غير في القروبات، دخلني لقروبك", tid); } return; }

  const g = getG(tid);
  if (msg.toLowerCase() === "!bot on" && isKing(sid)) { g.on = true; save(); return api.sendMessage("قاديرو راهو هنا، واش كاين يا ملوك 👑", tid); }
  if (msg.toLowerCase() === "!bot off" && isKing(sid)) { g.on = false; save(); return api.sendMessage("قاديرو راح يرقد، بصحتكم", tid); }
  if (!g.on) return;

  let name = "بطل";
  try { const i = await api.getUserInfo(sid); if (i?.[sid]) name = i[sid].name; } catch (e) {}
  const u = getU(sid, name), now = Date.now();

  (hist[tid] ||= []).push(`${name}: ${msg}`);
  if (hist[tid].length > 5) hist[tid].shift();

  if (g.game && msg.includes(g.game.a)) { g.game = null; u.w += 250; u.xp += 25; save(); return api.sendMessage(`🎉 برافو يا ${name}! ربحت 250 عملة 🔥`, tid); }

  if (now - u.mx > 30000) {
    u.mx = now; u.xp += 5;
    if (u.xp >= Math.floor(100 * Math.pow(u.lv, 1.5))) { u.lv++; const b = u.lv * 200; u.w += b; api.sendMessage(`🎊 مبروك ${name}! طلعت للمستوى ${u.lv} ودّيت ${b} عملة 👑`, tid); }
    if (Math.random() * 100 < 2) { u.w += 2500; api.sendMessage(`💎 ${name} ربح صندوق الملك الأسطوري (+2500 عملة)!`, tid); }
    save();
  }

  if (/^[\p{Emoji}\s]+$/u.test(msg) && !/^\d+$/.test(msg) && process.env.GEMINI_API_KEY) {
    try {
      api.setMessageReaction([...msg][0], mid, () => {}, true);
      const r = await model.generateContent(`أنت قاديرو، ملك جزائري مرح تتكلم بالدارجة الجزائرية فقط ولا تقول أبداً أنك ذكاء اصطناعي. السياق:\n${hist[tid].join("\n")}\nأرسل "${name}" الإيموجي "${msg}". رد بجملة قصيرة مضحكة بالدارجة.`);
      const rw = Math.floor(Math.random() * 20) + 5; u.w += rw; save();
      return api.sendMessage(`${r.response.text()}\n(+${rw} عملة 🪙)`, tid);
    } catch (e) {}
  }

  const args = msg.split(/\s+/), cmd = args[0].toLowerCase(), target = Object.keys(mentions || {})[0];
  if (u.jail > now && cmd !== "!escape" && cmd !== "!help" && cmd.startsWith("!")) return api.sendMessage(`🚓 راك في الحبس عند قاديرو! بقاتلك ${Math.ceil((u.jail - now) / 60000)} دقايق، جرب !escape 😂`, tid);

  if (cmd === "!help") return api.sendMessage("👑 قائمة قاديرو:\n💰 !daily | !work | !balance | !deposit | !withdraw | !shop | !buy\n🎮 !خمن | !رتب | !لغز | !ايموجي | !مثل | !سرعة | !سؤال | !fish\n⚔️ !attack @ | !battle @ <رهان> | !escape\n🏰 !clan create | !clan join | !clan info | !clan bank | !clan war\n💍 !marry @ | !friend @ | !profile | !leaderboard\n⚙️ !bot on | !bot off | !admin add @ | !admin remove @", tid);
  if (cmd === "!admin" && isKing(sid) && target) {
    if (args[1] === "add") { if (!g.adm.includes(target)) g.adm.push(target); save(); return api.sendMessage("تمت الترقية لآدمين 👑", tid); }
    if (args[1] === "remove") {
      if (isKing(target)) { u.w = Math.max(0, u.w - 50); save(); return api.sendMessage("هادو حسابات الملك في زوج، راك تحوس تنحي الملك؟ 😂👑 (-50 عملة)", tid); }
      g.adm = g.adm.filter(x => x !== target); save(); return api.sendMessage("تم تنحية الآدمين.", tid);
    }
  }
    if (cmd === "!daily") {
    if (now - u.d < 86400000) return api.sendMessage("ديجا ديت البونيس اليومي، أرجع غدوة 😂", tid);
    u.d = now; const a = u.it.includes("قلعة ملكية") ? 1500 : 500; u.w += a; save(); return api.sendMessage(`🎁 بصحتك! ديت ${a} عملة يومية 💰`, tid);
  }
  if (cmd === "!work") {
    if (now - u.wk < 3600000) return api.sendMessage("ريح شوية، الخدمة كل ساعة!", tid);
    u.wk = now; const e = Math.floor(Math.random() * 200) + 100; u.w += e; save(); return api.sendMessage(`🛠️ خدمت وخلصك قاديرو بـ ${e} عملة!`, tid);
  }
  if (cmd === "!balance") return api.sendMessage(`💰 محفظتك: ${u.w}\n🏦 البنك: ${u.b}`, tid);
  if (cmd === "!deposit") { const a = args[1] === "all" ? u.w : parseInt(args[1]); if (a > 0 && a <= u.w) { u.w -= a; u.b += a; save(); return api.sendMessage(`🏦 حطيت ${a} في البنك!`, tid); } }
  if (cmd === "!withdraw") { const a = args[1] === "all" ? u.b : parseInt(args[1]); if (a > 0 && a <= u.b) { u.b -= a; u.w += a; save(); return api.sendMessage(`💸 جبدت ${a} من البنك.`, tid); } }
  if (cmd === "!shop") return api.sendMessage("🛒 المتجر: luck(500) | shield(800) | rod(2500) | mask(4000) | dragon(15000) | castle(50000) | diamond(100000)\nللشراء: !buy <الاسم>", tid);
  if (cmd === "!buy") { const it = SHOP[args[1]?.toLowerCase()]; if (it && u.w >= it[1]) { u.w -= it[1]; u.it.push(it[0]); save(); return api.sendMessage(`🛍️ شريت ${it[0]}!`, tid); } }
  if (cmd === "!fish") { const v = u.it.includes("سنارة ذهبية") ? Math.floor(Math.random() * 400) + 150 : Math.floor(Math.random() * 150) + 20; u.w += v; save(); return api.sendMessage(`🎣 صيدت حوتة وبعتها بـ ${v} عملة!`, tid); }
  if (cmd === "!profile") { const p = await card(false, [`ID: ${u.id}`, `Level: ${u.lv} | XP: ${u.xp}`, `Wallet: ${u.w} | Bank: ${u.b}`, `Clan: ${u.cl || "None"}`]); return api.sendMessage({ body: `👑 بطاقة ${u.n}`, attachment: fs.createReadStream(p) }, tid, () => fs.unlinkSync(p)); }
  if (GAMES[cmd]) { g.game = GAMES[cmd]; return api.sendMessage(`🎮 تحدي: ${GAMES[cmd].q}`, tid); }
  if (cmd === "!سرعة") { const w = ["قاديرو الملك", "الجزائر بلادي", "تحيا الدارجة"][Math.floor(Math.random() * 3)]; g.game = { a: w }; return api.sendMessage(`⚡ أسرع واحد يكتب: ${w}`, tid); }
  if (cmd === "!attack" && target && target !== sid) {
    if (isKing(target)) { u.w = Math.max(0, u.w - 50); save(); return api.sendMessage("هادو حسابات الملك في زوج، راك تحوس تسرق الملك؟ 😂👑 (-50 عملة)", tid); }
    const v = getU(target);
    if (v.it.includes("درع الحماية")) { v.it = v.it.filter(x => x !== "درع الحماية"); save(); return api.sendMessage("🛡️ عندو درع حماية!", tid); }
    if (Math.random() < (u.it.includes("قناع المافيا") ? 0.25 : 0.40)) {
      const f = Math.min(u.w, 300); u.w -= f; v.w += f; u.jail = now + 600000; save();
      const p = await card(true, ["BUSTED BY OFFICER KADIRO!", `Thief: ${u.id}`, `Fine: -${f} | Jail: 10m`]);
      return api.sendMessage({ body: `🚓 حكمك الشاف قاديرو! غرامة ${f} وحبس 10 دقايق 😂`, attachment: fs.createReadStream(p) }, tid, () => fs.unlinkSync(p));
    }
    const s = Math.floor(v.w * 0.3); v.w -= s; u.w += s; save(); return api.sendMessage(`🥷 سرقت ${s} عملة وهربت!`, tid);
  }
  if (cmd === "!escape" && u.jail > now) {
    if (Math.random() < 0.45) { u.jail = 0; save(); return api.sendMessage("🏃‍♂️💨 هربت من الحبس!", tid); }
    u.jail += 300000; save(); return api.sendMessage("🚨 حكموك الحراس! زادولك 5 دقايق 😂", tid);
  }
  if (cmd === "!battle" && target) {
    const bet = parseInt(args[args.length - 1]), opp = getU(target);
    if (bet > 0 && u.w >= bet && opp.w >= bet) {
      const win = Math.random() < (u.it.includes("تنين ناري") ? 0.65 : 0.5);
      const w = win ? u : opp, l = win ? opp : u; l.w -= bet; w.w += bet; save();
      const p = await card(false, ["DUEL WINNER", `ID: ${w.id}`, `Prize: +${bet} Coins`]);
      return api.sendMessage({ body: `⚔️ الغلبة لـ ${w.n}!`, attachment: fs.createReadStream(p) }, tid, () => fs.unlinkSync(p));
    }
  }
  if (cmd === "!clan") {
    const sub = args[1]?.toLowerCase(), cn = args.slice(2).join(" ");
    if (sub === "create" && cn && u.w >= 5000 && !db.c[cn]) { u.w -= 5000; u.cl = cn; db.c[cn] = { n: cn, m: [sid], b: 0, p: 100 }; save(); return api.sendMessage(`🏰 أسست عشيرة ${cn}!`, tid); }
    if (sub === "join" && db.c[cn]) { u.cl = cn; db.c[cn].m.push(sid); db.c[cn].p += 50; save(); return api.sendMessage(`🤝 انضميت لعشيرة ${cn}!`, tid); }
    if (sub === "info" && db.c[u.cl]) { const c = db.c[u.cl]; return api.sendMessage(`🏰 ${c.n} | الأعضاء: ${c.m.length} | الخزينة: ${c.b} | القوة: ${c.p}`, tid); }
    if (sub === "bank" && db.c[u.cl]) { const a = parseInt(args[2]); if (a > 0 && u.w >= a) { u.w -= a; db.c[u.cl].b += a; save(); return api.sendMessage(`💰 تبرعت بـ ${a} للعشيرة!`, tid); } }
    if (sub === "war" && db.c[u.cl] && db.c[cn]) {
      const my = db.c[u.cl], en = db.c[cn], w = (my.p + Math.random() * 200) > (en.p + Math.random() * 200) ? my : en, l = w === my ? en : my;
      const loot = Math.floor(l.b * 0.5); l.b -= loot; w.b += loot; save(); return api.sendMessage(`🔥 انتصرت عشيرة ${w.n} وداو ${loot} عملة!`, tid);
    }
  }
  if (cmd === "!marry" && target) { const p = getU(target); u.sp = p.n; p.sp = u.n; save(); return api.sendMessage(`💍 مبروك زواج ${u.n} و ${p.n} 😂❤️`, tid); }
  if (cmd === "!friend" && target) { const f = getU(target); u.fr = f.n; f.fr = u.n; save(); return api.sendMessage(`🤝 ${u.n} و ${f.n} ولاو صحاب الروح بالروح!`, tid); }
  if (cmd === "!leaderboard") { const top = Object.values(db.u).sort((a, b) => (b.w + b.b) - (a.w + a.b)).slice(0, 5).map((x, i) => `${i + 1}. ${x.n}: ${x.w + x.b} 💰`).join("\n"); return api.sendMessage(`🏆 أغنى 5 ملوك:\n${top}`, tid); }
};
