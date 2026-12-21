const express = require("express");
const fs = require("fs");
const path = require("path");
const Jimp = require("jimp");
const { GoogleGenerativeAI } = require("@google/generative-ai");
const login = require("ws3-fca");

// ==================== 1. KEEP-ALIVE & WEB SETUP PANEL ====================
const app = express();
app.use(express.urlencoded({ extended: true, limit: "5mb" }));
app.use(express.json({ limit: "5mb" }));

const PORT = process.env.PORT || 3000;
let botStatus = "⏳ في انتظار ربط حساب فيسبوك...";

app.get("/", (req, res) => {
  res.send(`
    <html dir="rtl">
    <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
    <body style="background:#0d0d14;color:#ffd700;font-family:sans-serif;text-align:center;padding:20px;">
      <h2>👑 لوحة تحكم بوت قاديرو (Kadiro)</h2>
      <p style="color:#fff;font-size:18px;">الحالة الحالية: <b>${botStatus}</b></p>
      <form method="POST" action="/save-cookie" style="max-width:500px;margin:auto;">
        <p style="color:#ccc;">الصق كود الكوكيز (AppState JSON) هنا واضغط تشغيل:</p>
        <textarea name="cookie" rows="8" style="width:100%;background:#1a1a24;color:#4ade80;border:2px solid #ffd700;border-radius:8px;padding:10px;" placeholder='[{"key":"c_user",...}]'></textarea><br><br>
        <button type="submit" style="background:#ffd700;color:#000;font-weight:bold;padding:12px 30px;border:none;border-radius:8px;font-size:18px;cursor:pointer;">🚀 حفظ وتشغيل قاديرو</button>
      </form>
    </body>
    </html>
  `);
});

app.post("/save-cookie", (req, res) => {
  try {
    const raw = req.body.cookie.trim();
    JSON.parse(raw);
    fs.writeFileSync("./appstate.json", raw);
    res.send("<h2 style='text-align:center;font-family:sans-serif;'>✅ تم حفظ الكوكيز! جاري تشغيل قاديرو الآن...</h2>");
    setTimeout(() => startBot(), 1000);
  } catch (e) {
    res.send("<h2 style='color:red;text-align:center;font-family:sans-serif;'>❌ الكود غير صحيح، تأكد من نسخه بالكامل!</h2>");
  }
});

app.listen(PORT, "0.0.0.0", () => console.log(`🌐 Server running on port ${PORT}`));

// Prevent server crash on login errors
process.on("unhandledRejection", (err) => console.error("⚠️ خطأ مؤقت:", err?.error || err?.message || err));
process.on("uncaughtException", (err) => console.error("⚠️ تنبيه:", err?.message || err));

// ==================== 2. CONFIG & OWNERS ====================
const OWNER_IDS = ["61576502626671", "61592031057961"]; // Aek Aek & عبد القادر
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");
const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

const DB_FILE = "./database.json";
let db = { users: {}, groups: {}, clans: {} };
if (fs.existsSync(DB_FILE)) {
  try { db = JSON.parse(fs.readFileSync(DB_FILE, "utf8")); } catch (e) {}
}
const saveDB = () => fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));

const getUser = (id, name = "Player") => {
  if (!db.users[id]) {
    db.users[id] = {
      id, name, wallet: 500, bank: 0, xp: 0, level: 1,
      items: [], clan: null, spouse: null, bestFriend: null,
      jailUntil: 0, lastDaily: 0, lastWork: 0, lastMsgXp: 0, tokens: 0, skin: "Royal"
    };
  }
  if (name !== "Player") db.users[id].name = name;
  return db.users[id];
};

const getGroup = (id) => {
  if (!db.groups[id]) db.groups[id] = { id, isActive: false, admins: [], activeGame: null };
  return db.groups[id];
};

const isOwner = (id) => OWNER_IDS.includes(String(id));
const groupHistory = {};
const dmWarned = new Set();

// ==================== 3. FAST DARK-GOLD GRAPHICS (JIMP) ====================
async function generateCard(type, lines) {
  const img = new Jimp(800, 420, "#0d0d14");
  const gold = Jimp.cssColorToHex("#ffd700");
  const red = Jimp.cssColorToHex("#ef4444");

  for (let x = 15; x < 785; x++) {
    for (let t = 0; t < 6; t++) {
      img.setPixelColor(type === "busted" ? red : gold, x, 15 + t);
      img.setPixelColor(type === "busted" ? red : gold, x, 399 + t);
    }
  }
  for (let y = 15; y < 405; y++) {
    for (let t = 0; t < 6; t++) {
      img.setPixelColor(type === "busted" ? red : gold, 15 + t, y);
      img.setPixelColor(type === "busted" ? red : gold, 779 + t, y);
    }
  }

  const fontTitle = await Jimp.loadFont(Jimp.FONT_SANS_32_WHITE);
  const fontBody = await Jimp.loadFont(Jimp.FONT_SANS_16_WHITE);

  img.print(fontTitle, 40, 40, "KADIRO ROYAL ARENA");
  lines.forEach((line, idx) => {
    img.print(fontBody, 45, 110 + idx * 45, String(line));
  });

  const filePath = path.join(__dirname, `card_${Date.now()}.png`);
  await img.writeAsync(filePath);
  return filePath;
}

// ==================== 4. WORD GAMES & SHOP ====================
const WORD_GAMES = {
  "!خمن": { q: "فاكهة صفراء يحبها القردة؟", a: "موز" },
  "!رتب": { q: "رتب الحروف لتكوين دولة عربية: (ج - ا - ز - ئ - ر)", a: "جزائر" },
  "!لغز": { q: "شيء يمشي بلا أرجل ويبكي بلا عيون؟", a: "سحاب" },
  "!ايموجي": { q: "خمن الفيلم أو الشيء: 🦁👑", a: "الاسد الملك" },
  "!مثل": { q: "كمل المثل الجزائري: اللي فاتو وقتو...", a: "ما يطمع في وقت الناس" },
  "!سؤال": { q: "ما هي عاصمة الجزائر؟", a: "الجزائر" }
};

const SHOP_ITEMS = {
  luck: { name: "بطاقة الحظ", price: 500 },
  shield: { name: "درع الحماية", price: 800 },
  rod: { name: "سنارة ذهبية", price: 2500 },
  mask: { name: "قناع المافيا", price: 4000 },
  dragon: { name: "تنين ناري", price: 15000 },
  castle: { name: "قلعة ملكية", price: 50000 },
  diamond: { name: "ماسة ملكية", price: 100000 }
};

// ==================== 5. START FACEBOOK BOT ====================
function startBot() {
  if (!fs.existsSync("./appstate.json") && !process.env.FB_COOKIE) {
    botStatus = "⚠️ يحتاج لكود الكوكيز من الصندوق بالأسفل";
    return console.log("⚠️ في انتظار وضع الكوكيز في صفحة الويب...");
  }

  let appState;
  try {
    appState = fs.existsSync("./appstate.json")
      ? JSON.parse(fs.readFileSync("./appstate.json", "utf8"))
      : JSON.parse(process.env.FB_COOKIE);
  } catch (e) {
    botStatus = "❌ خطأ في صيغة الكوكيز";
    return;
  }

  login({ appState }, (err, api) => {
    if (err) {
      botStatus = "❌ الكوكيز منتهية أو مرفوضة، ضع كوكيز جديدة بالأسفل";
      return console.error("❌ فشل الدخول بالكوكيز:", err);
    }

    fs.writeFileSync("./appstate.json", JSON.stringify(api.getAppState(), null, 2));
    api.setOptions({ listenEvents: true, selfListen: false });
    botStatus = "✅ قاديرو متصل ويعمل في القروبات 24/7 👑";
    console.log("✅ قاديرو متصل وجاهز في القروبات!");

    api.listenMqtt(async (err, event) => {
      if (err || !event || event.type !== "message") return;
      const { threadID, senderID, body, messageID, mentions } = event;
      if (!body) return;
      const msg = body.trim();

      if (threadID === senderID) {
        if (!dmWarned.has(senderID)) {
          dmWarned.add(senderID);
          api.sendMessage("انا نخدم غير في القروبات، دخلني لقروبك", threadID);
        }
        return;
      }

      const group = getGroup(threadID);

      if (msg.toLowerCase() === "!bot on") {
        if (!isOwner(senderID)) return;
        group.isActive = true;
        saveDB();
        return api.sendMessage("قاديرو راهو هنا، واش كاين يا ملوك 👑", threadID);
      }
      if (msg.toLowerCase() === "!bot off") {
        if (!isOwner(senderID)) return;
        group.isActive = false;
        saveDB();
        return api.sendMessage("قاديرو راح يرقد، بصحتكم", threadID);
      }

      if (!group.isActive) return;

      let senderName = "بطل";
      try {
        const info = await api.getUserInfo(senderID);
        if (info && info[senderID]) senderName = info[senderID].name;
      } catch (e) {}

      const user = getUser(senderID, senderName);

      if (!groupHistory[threadID]) groupHistory[threadID] = [];
      groupHistory[threadID].push(`${senderName}: ${msg}`);
      if (groupHistory[threadID].length > 5) groupHistory[threadID].shift();

      if (group.activeGame && msg.includes(group.activeGame.answer)) {
        group.activeGame = null;
        user.wallet += 250;
        user.xp += 25;
        saveDB();
        return api.sendMessage(`🎉 برافو يا ${senderName}! إجابة صحيحة، ربحت 250 عملة و +25 XP 🔥`, threadID);
      }

      const now = Date.now();
      if (now - user.lastMsgXp > 30000) {
        user.lastMsgXp = now;
        user.xp += 5;
        const reqXp = Math.floor(100 * Math.pow(user.level, 1.5));
        if (user.xp >= reqXp) {
          user.level++;
          const bonus = user.level * 200;
          user.wallet += bonus;
          api.sendMessage(`🎊 مبروك ${senderName}! طلعت للمستوى ${user.level} ودّيت ${bonus} عملة هدية 👑`, threadID);
        }
        const roll = Math.random() * 100;
        if (roll < 2) {
          user.wallet += 2500;
          user.items.push("بطاقة الحظ");
          api.sendMessage(`💎 يا سعدك يا ${senderName}! طاحلك صندوق الملك الأسطوري (+2500 عملة + بطاقة حظ)!`, threadID);
        } else if (roll < 10) {
          user.tokens += 1;
        }
        saveDB();
      }

      const emojiRegex = /^[\p{Emoji}\s]+$/u;
      if (emojiRegex.test(msg) && !/^\d+$/.test(msg) && process.env.GEMINI_API_KEY) {
        try {
          const firstEmoji = [...msg][0];
          api.setMessageReaction(firstEmoji, messageID, () => {}, true);
          const prompt = `أنت قاديرو، ملك جزائري مرح تتكلم بالدارجة الجزائرية فقط ولا تقول أبداً أنك ذكاء اصطناعي أو بوت. سياق القروب:\n${groupHistory[threadID].join("\n")}\nالعضو "${senderName}" أرسل الإيموجي "${msg}". افهم قصده ورد بجملة قصيرة ومضحكة بالدارجة.`;
          const result = await model.generateContent(prompt);
          const reward = Math.floor(Math.random() * 21) + 5;
          user.wallet += reward;
          saveDB();
          return api.sendMessage(`${result.response.text()}\n(+${reward} عملة 🪙)`, threadID);
        } catch (e) {}
      }

      const args = msg.split(/\s+/);
      const cmd = args[0].toLowerCase();
      if (user.jailUntil > now && cmd !== "!escape" && cmd !== "!help" && cmd.startsWith("!")) {
        const mins = Math.ceil((user.jailUntil - now) / 60000);
        return api.sendMessage(`🚓 راك في الحبس عند الشاف قاديرو! بقاتلك ${mins} دقايق، ولا جرب !escape 😂`, threadID);
      }

      if (cmd === "!help") {
        return api.sendMessage(`👑 قاديرو - القائمة الملكية:\n💰 اقتصاد: !daily | !work | !balance | !deposit | !withdraw | !shop | !buy\n🎮 ألعاب: !خمن | !رتب | !لغز | !ايموجي | !مثل | !سرعة | !سؤال | !fish\n⚔️ خطر: !attack @ | !battle @ <رهان> | !escape\n🏰 عشيرة: !clan create | !clan join | !clan info | !clan bank | !clan war\n💍 اجتماعي: !marry @ | !friend @ | !profile | !leaderboard\n⚙️ تحكم: !bot on | !bot off | !admin add @ | !admin remove @ | !admins`, threadID);
      }

      if (cmd === "!admin") {
        const targetId = Object.keys(mentions || {})[0];
        if (args[1] === "add") {
          if (!isOwner(senderID)) return api.sendMessage("غير الملك Aek Aek وعبد القادر يقدرو يزيدو آدمين 👑", threadID);
          if (!targetId) return api.sendMessage("طاغي الشخص!", threadID);
          if (!group.admins.includes(targetId)) group.admins.push(targetId);
          saveDB();
          return api.sendMessage("تمت ترقيته لآدمين بأمر الملك 👑", threadID);
        }
        if (args[1] === "remove") {
          if (!isOwner(senderID)) return api.sendMessage("غير الملك يقدر ينحي الآدمين 👑", threadID);
          if (isOwner(targetId)) {
            user.wallet = Math.max(0, user.wallet - 50);
            saveDB();
            return api.sendMessage("هادو حسابات الملك في زوج، راك تحوس تنحي الملك؟ 😂👑 (-50 عملة)", threadID);
          }
          group.admins = group.admins.filter(id => id !== targetId);
          saveDB();
          return api.sendMessage("تم تنحية الآدمين.", threadID);
        }
      }

      if (cmd === "!admins") return api.sendMessage(`👑 الملوك: Aek Aek & عبد القادر\n🛡️ الآدمين: ${group.admins.length}`, threadID);

      if (cmd === "!daily") {
        if (now - user.lastDaily < 86400000) return api.sendMessage("ديجا ديت البونيس اليومي، أرجع غدوة 😂", threadID);
        user.lastDaily = now;
        const amount = user.items.includes("قلعة ملكية") ? 1500 : 500;
        user.wallet += amount;
        saveDB();
        return api.sendMessage(`🎁 بصحتك! ديت ${amount} عملة يومية 💰`, threadID);
      }

      if (cmd === "!work") {
        if (now - user.lastWork < 3600000) return api.sendMessage("ريح شوية، الخدمة كل ساعة برك!", threadID);
        user.lastWork = now;
        const earn = Math.floor(Math.random() * 200) + 100;
        user.wallet += earn;
        user.xp += 10;
        saveDB();
        return api.sendMessage(`🛠️ خدمت اليوم وخلصك قاديرو بـ ${earn} عملة!`, threadID);
      }

      if (cmd === "!balance") return api.sendMessage(`💰 محفظتك: ${user.wallet} عملة\n🏦 البنك: ${user.bank} عملة`, threadID);

      if (cmd === "!deposit") {
        const amt = args[1] === "all" ? user.wallet : parseInt(args[1]);
        if (!amt || amt <= 0 || amt > user.wallet) return api.sendMessage("ما عندكش هاد المبلغ!", threadID);
        user.wallet -= amt;
        user.bank += amt;
        saveDB();
        return api.sendMessage(`🏦 حطيت ${amt} عملة في البنك بأمان!`, threadID);
      }

      if (cmd === "!withdraw") {
        const amt = args[1] === "all" ? user.bank : parseInt(args[1]);
        if (!amt || amt <= 0 || amt > user.bank) return api.sendMessage("ما عندكش هاد المبلغ في البنك!", threadID);
        user.bank -= amt;
        user.wallet += amt;
        saveDB();
        return api.sendMessage(`💸 جبدت ${amt} عملة من البنك.`, threadID);
      }

      if (cmd === "!shop") {
        return api.sendMessage(`🛒 متجر قاديرو:\n• luck: 500 | shield: 800 | rod: 2500 | mask: 4000 | dragon: 15000 | castle: 50000 | diamond: 100000\nللشراء: !buy <الاسم>`, threadID);
      }

      if (cmd === "!buy") {
        const item = SHOP_ITEMS[args[1]?.toLowerCase()];
        if (!item) return api.sendMessage("ماكانش في المتجر! شوف !shop", threadID);
        if (user.wallet < item.price) return api.sendMessage("دراهمك ناقصين!", threadID);
        user.wallet -= item.price;
        user.items.push(item.name);
        saveDB();
        return api.sendMessage(`🛍️ مبروك شريت ${item.name} بـ ${item.price} عملة!`, threadID);
      }

      if (cmd === "!fish") {
        const catchVal = user.items.includes("سنارة ذهبية") ? Math.floor(Math.random() * 400) + 150 : Math.floor(Math.random() * 150) + 20;
        user.wallet += catchVal;
        user.xp += 10;
        saveDB();
        return api.sendMessage(`🎣 صيدت حوتة وبعتها بـ ${catchVal} عملة!`, threadID);
      }

      if (cmd === "!profile") {
        const imgPath = await generateCard("profile", [
          `Player ID: ${user.id}`,
          `Level: ${user.level}  |  XP: ${user.xp}`,
          `Wallet: ${user.wallet} Coins  |  Bank: ${user.bank} Coins`,
          `Clan: ${user.clan || "None"}  |  Items: ${user.items.length}`
        ]);
        return api.sendMessage({ body: `👑 بطاقة ${user.name}`, attachment: fs.createReadStream(imgPath) }, threadID, () => fs.unlinkSync(imgPath));
      }

      if (WORD_GAMES[cmd]) {
        const game = WORD_GAMES[cmd];
        group.activeGame = { answer: game.a };
        return api.sendMessage(`🎮 تحدي قاديرو:\n${game.q}`, threadID);
      }

      if (cmd === "!سرعة") {
        const words = ["قاديرو الملك", "الجزائر بلادي", "تحيا الدارجة", "مافيا القروب"];
        const chosen = words[Math.floor(Math.random() * words.length)];
        group.activeGame = { answer: chosen };
        return api.sendMessage(`⚡ أسرع واحد يكتب: **${chosen}**`, threadID);
      }

      if (cmd === "!attack") {
        const targetId = Object.keys(mentions || {})[0];
        if (!targetId || targetId === senderID) return api.sendMessage("طاغي الضحية!", threadID);
        if (isOwner(targetId)) {
          user.wallet = Math.max(0, user.wallet - 50);
          saveDB();
          return api.sendMessage("هادو حسابات الملك في زوج، راك تحوس تسرق الملك؟ 😂👑 (-50 عملة)", threadID);
        }
        const victim = getUser(targetId);
        if (victim.items.includes("درع الحماية")) {
          victim.items = victim.items.filter(i => i !== "درع الحماية");
          saveDB();
          return api.sendMessage(`🛡️ هجومك فشل! ${victim.name} كان داير درع الحماية وتكسر!`, threadID);
        }

        const catchChance = user.items.includes("قناع المافيا") ? 0.25 : 0.40;
        if (Math.random() < catchChance) {
          const fine = Math.min(user.wallet, 300);
          user.wallet -= fine;
          victim.wallet += fine;
          user.jailUntil = now + 10 * 60000;
          saveDB();
          const imgPath = await generateCard("busted", [
            "ALERT: BUSTED BY OFFICER KADIRO!",
            `Thief ID: ${user.id}`,
            `Fine Paid: -${fine} Coins`,
            "Status: JAILED FOR 10 MINUTES"
          ]);
          return api.sendMessage({
            body: `🚓 حبس عندك! الشاف قاديرو حكمك متلبس! خلصت ${fine} عملة غرامة لـ ${victim.name} ودخلت الحبس 10 دقايق 😂`,
            attachment: fs.createReadStream(imgPath)
          }, threadID, () => fs.unlinkSync(imgPath));
        } else {
          const stolen = Math.floor(victim.wallet * 0.3);
          victim.wallet -= stolen;
          user.wallet += stolen;
          saveDB();
          return api.sendMessage(`🥷 هربت بيها! سرقت ${stolen} عملة من ${victim.name} والشرطي قاديرو ما شافكش!`, threadID);
        }
      }

      if (cmd === "!escape") {
        if (user.jailUntil <= now) return api.sendMessage("راك حر طليق 😂", threadID);
        if (Math.random() < 0.45) {
          user.jailUntil = 0;
          saveDB();
          return api.sendMessage("🏃‍♂️💨 هربت من حبس قاديرو!", threadID);
        } else {
          user.jailUntil += 5 * 60000;
          saveDB();
          return api.sendMessage("🚨 حكموك الحراس! زادولك 5 دقايق حبس 😂", threadID);
        }
      }

      if (cmd === "!battle") {
        const targetId = Object.keys(mentions || {})[0];
        const bet = parseInt(args[args.length - 1]);
        if (!targetId || !bet || bet <= 0 || user.wallet < bet) return api.sendMessage("اكتب: !battle @الخصم <المبلغ>", threadID);
        const opponent = getUser(targetId);
        if (opponent.wallet < bet) return api.sendMessage("خصمك ما عندوش دراهم!", threadID);

        const win = Math.random() < (user.items.includes("تنين ناري") ? 0.65 : 0.5);
        const winner = win ? user : opponent;
        const loser = win ? opponent : user;
        loser.wallet -= bet;
        winner.wallet += bet;
        winner.xp += 25;
        saveDB();

        const imgPath = await generateCard("battle", [
          "DUEL ARENA RESULT",
          `Winner ID: ${winner.id}`,
          `Prize Won: +${bet} Coins`
        ]);
        return api.sendMessage({ body: `⚔️ الغلبة لـ ${winner.name}!`, attachment: fs.createReadStream(imgPath) }, threadID, () => fs.unlinkSync(imgPath));
      }

      if (cmd === "!clan") {
        const sub = args[1]?.toLowerCase();
        if (sub === "create") {
          const cName = args.slice(2).join(" ");
          if (!cName || user.wallet < 5000 || db.clans[cName]) return api.sendMessage("تحتاج 5000 عملة واسم عشيرة غير مستعمل!", threadID);
          user.wallet -= 5000;
          user.clan = cName;
          db.clans[cName] = { name: cName, leader: senderID, members: [senderID], bank: 0, power: 100 };
          saveDB();
          return api.sendMessage(`🏰 مبروك أسست عشيرة ${cName}!`, threadID);
        }
        if (sub === "join") {
          const cName = args.slice(2).join(" ");
          const clan = db.clans[cName];
          if (!clan) return api.sendMessage("ماكانش عشيرة بهاد الاسم!", threadID);
          user.clan = cName;
          if (!clan.members.includes(senderID)) clan.members.push(senderID);
          clan.power += 50;
          saveDB();
          return api.sendMessage(`🤝 انضميت لعشيرة ${cName}!`, threadID);
        }
        if (sub === "info") {
          const clan = db.clans[user.clan];
          if (!clan) retu
