const express = require("express");
const fs = require("fs");
const path = require("path");
const { createCanvas, loadImage } = require("@napi-rs/canvas");
const { GoogleGenerativeAI } = require("@google/generative-ai");
const login = require("ws3-fca");

// ==================== 1. KEEP-ALIVE SERVER ====================
const app = express();
const PORT = process.env.PORT || 3000;
app.get("/", (req, res) => res.send("👑 Kadiro Bot is Alive 24/7!"));
app.listen(PORT, () => console.log(`🌐 Server running on port ${PORT}`));

// ==================== 2. CONFIG & OWNERS ====================
const OWNER_IDS = ["61576502626671", "61592031057961"]; // Aek Aek & عبد القادر (Same King)
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");
const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

const DB_FILE = "./database.json";
let db = { users: {}, groups: {}, clans: {} };
if (fs.existsSync(DB_FILE)) {
  try { db = JSON.parse(fs.readFileSync(DB_FILE, "utf8")); } catch (e) {}
}
const saveDB = () => fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));

const getUser = (id, name = "لاعب") => {
  if (!db.users[id]) {
    db.users[id] = {
      id, name, wallet: 500, bank: 0, xp: 0, level: 1,
      items: [], clan: null, spouse: null, bestFriend: null,
      jailUntil: 0, lastDaily: 0, lastWork: 0, lastMsgXp: 0, tokens: 0, skin: "ملكي"
    };
  }
  if (name !== "لاعب") db.users[id].name = name;
  return db.users[id];
};

const getGroup = (id) => {
  if (!db.groups[id]) db.groups[id] = { id, isActive: false, admins: [], activeGame: null };
  return db.groups[id];
};

const isOwner = (id) => OWNER_IDS.includes(String(id));
const isAdmin = (id, group) => isOwner(id) || group.admins.includes(String(id));

// Memory for contextual emoji & private DM warnings
const groupHistory = {};
const dmWarned = new Set();

// ==================== 3. AAA DARK-GOLD GRAPHICS GENERATOR ====================
async function generateCard(type, data) {
  const canvas = createCanvas(1000, 560);
  const ctx = canvas.getContext("2d");

  // Dark Obsidian Background
  const bg = ctx.createLinearGradient(0, 0, 1000, 560);
  bg.addColorStop(0, "#0b0b0f");
  bg.addColorStop(0.5, "#16141c");
  bg.addColorStop(1, "#09080c");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1000, 560);

  // Gold Particles
  ctx.fillStyle = "rgba(255, 215, 0, 0.15)";
  for (let i = 0; i < 40; i++) {
    ctx.beginPath();
    ctx.arc(Math.random() * 1000, Math.random() * 560, Math.random() * 4 + 1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Royal Gold Double Border
  const goldGrad = ctx.createLinearGradient(0, 0, 1000, 560);
  goldGrad.addColorStop(0, "#bf953f");
  goldGrad.addColorStop(0.5, "#fcf6ba");
  goldGrad.addColorStop(1, "#aa771c");
  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = 8;
  ctx.strokeRect(20, 20, 960, 520);
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 32, 936, 496);

  // Header Banner
  ctx.fillStyle = "#ffd700";
  ctx.font = "bold 34px Sans";
  ctx.textAlign = "center";
  ctx.fillText("👑 KADIRO ROYAL ARENA - قاديرو 👑", 500, 80);

  if (type === "profile") {
    const u = data.user;
    ctx.fillStyle = "rgba(255, 215, 0, 0.08)";
    ctx.fillRect(60, 110, 880, 380);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 40px Sans";
    ctx.fillText(`${u.name}  [${u.skin}]`, 500, 170);

    ctx.fillStyle = "#ffd700";
    ctx.font = "bold 30px Sans";
    ctx.fillText(`⭐ Level: ${u.level}   |   ✨ XP: ${u.xp}`, 500, 230);

    ctx.fillStyle = "#4ade80";
    ctx.fillText(`💰 المحفظة: ${u.wallet}   |   🏦 البنك: ${u.bank}`, 500, 290);

    ctx.fillStyle = "#38bdf8";
    ctx.font = "26px Sans";
    ctx.fillText(`🏰 العشيرة: ${u.clan || "بدون عشيرة"}   |   💍 الشريك: ${u.spouse || "أعزب"}`, 500, 350);

    ctx.fillStyle = "#f472b6";
    ctx.fillText(`🎒 الممتلكات: ${u.items.length > 0 ? u.items.join(" • ") : "لا يوجد"}`, 500, 410);
  } else if (type === "busted") {
    // Red & Blue Police Sirens
    ctx.fillStyle = "rgba(239, 68, 68, 0.25)";
    ctx.fillRect(25, 25, 475, 510);
    ctx.fillStyle = "rgba(59, 130, 246, 0.25)";
    ctx.fillRect(500, 25, 475, 510);

    ctx.fillStyle = "#ef4444";
    ctx.font = "bold 54px Sans";
    ctx.fillText("🚨 BUSTED BY OFFICER KADIRO 🚨", 500, 190);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 36px Sans";
    ctx.fillText(`المتهم: ${data.thiefName}`, 500, 270);
    ctx.fillStyle = "#ffd700";
    ctx.fillText(`الغرامة: -${data.fine} عملة | السجن: 10 دقائق`, 500, 340);

    // 3D Steel Jail Bars
    ctx.fillStyle = "rgba(180, 190, 200, 0.55)";
    for (let x = 100; x <= 900; x += 90) {
      ctx.fillRect(x, 110, 14, 410);
    }
  } else if (type === "battle") {
    ctx.fillStyle = "#ffd700";
    ctx.font = "bold 46px Sans";
    ctx.fillText(`${data.p1}  ⚔️ VS ⚔️  ${data.p2}`, 500, 220);
    ctx.fillStyle = "#4ade80";
    ctx.font = "bold 40px Sans";
    ctx.fillText(`🏆 الفائز: ${data.winner}`, 500, 310);
    ctx.fillStyle = "#ffffff";
    ctx.font = "32px Sans";
    ctx.fillText(`الغنيمة: +${data.prize} عملة 💰`, 500, 380);
  } else if (type === "clan") {
    const c = data.clan;
    ctx.fillStyle = "#ffd700";
    ctx.font = "bold 46px Sans";
    ctx.fillText(`🏰 عشيرة: ${c.name}`, 500, 190);
    ctx.fillStyle = "#ffffff";
    ctx.font = "32px Sans";
    ctx.fillText(`👑 الزعيم: ${c.leaderName}  |  👥 الأعضاء: ${c.members.length}`, 500, 270);
    ctx.fillStyle = "#4ade80";
    ctx.fillText(`💰 خزينة العشيرة: ${c.bank} عملة  |  ⚡ القوة: ${c.power}`, 500, 350);
  }

  const filePath = path.join(__dirname, `card_${Date.now()}.png`);
  fs.writeFileSync(filePath, canvas.toBuffer("image/png"));
  return filePath;
}

// ==================== 4. WORD GAMES DATA ====================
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
const loginOptions = fs.existsSync("./appstate.json")
  ? { appState: JSON.parse(fs.readFileSync("./appstate.json", "utf8")) }
  : { email: process.env.FB_EMAIL, password: process.env.FB_PASSWORD };

login(loginOptions, (err, api) => {
  if (err) return console.error("❌ خطأ في تسجيل الدخول:", err);

  fs.writeFileSync("./appstate.json", JSON.stringify(api.getAppState(), null, 2));
  api.setOptions({ listenEvents: true, selfListen: false });
  console.log("✅ قاديرو متصل وجاهز في القروبات!");

  api.listenMqtt(async (err, event) => {
    if (err || !event || event.type !== "message") return;

    const { threadID, senderID, body, messageID, mentions } = event;
    if (!body) return;
    const msg = body.trim();

    // 1. GROUP ONLY CHECK
    if (threadID === senderID) {
      if (!dmWarned.has(senderID)) {
        dmWarned.add(senderID);
        api.sendMessage("انا نخدم غير في القروبات، دخلني لقروبك", threadID);
      }
      return;
    }

    const group = getGroup(threadID);

    // 2. BOT ON / OFF CONTROL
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

    // Ignore everything if group is OFF
    if (!group.isActive) return;

    // Fetch user info
    let senderName = "بطل";
    try {
      const info = await api.getUserInfo(senderID);
      if (info && info[senderID]) senderName = info[senderID].name;
    } catch (e) {}

    const user = getUser(senderID, senderName);

    // Save last 5 messages for contextual AI
    if (!groupHistory[threadID]) groupHistory[threadID] = [];
    groupHistory[threadID].push(`${senderName}: ${msg}`);
    if (groupHistory[threadID].length > 5) groupHistory[threadID].shift();

    // Check active word game answer
    if (group.activeGame && msg.includes(group.activeGame.answer)) {
      group.activeGame = null;
      user.wallet += 250;
      user.xp += 25;
      saveDB();
      return api.sendMessage(`🎉 برافو يا ${senderName}! إجابة صحيحة، ربحت 250 عملة و +25 XP 🔥`, threadID);
    }

    // XP & Random Drops on normal messages
    const now = Date.now();
    if (now - user.lastMsgXp > 30000) {
      user.lastMsgXp = now;
      user.xp += 5;
      const reqXp = Math.floor(100 * Math.pow(user.level, 1.5));
      if (user.xp >= reqXp) {
        user.level++;
        const bonus = user.level * 200;
        user.wallet += bonus;
        api.sendMessage(`🎊 مبروك ${senderName}! طلعت للمستوى ${user.level} ودّيت ${bonus} عملة هدية من عند قاديرو 👑`, threadID);
      }
      // Luck Drops
      const roll = Math.random() * 100;
      if (roll < 2) {
        user.wallet += 2500;
        user.items.push("بطاقة الحظ");
        api.sendMessage(`💎 يا سعدك يا ${senderName}! طاحلك **صندوق الملك الأسطوري** (+2500 عملة + بطاقة حظ)!`, threadID);
      } else if (roll < 10) {
        user.tokens += 1;
      }
      saveDB();
    }

    // 3. CONTEXTUAL EMOJI AI SYSTEM
    const emojiRegex = /^[\p{Emoji}\s]+$/u;
    if (emojiRegex.test(msg) && !/^\d+$/.test(msg) && process.env.GEMINI_API_KEY) {
      try {
        const firstEmoji = [...msg][0];
        api.setMessageReaction(firstEmoji, messageID, () => {}, true);
        const prompt = `أنت قاديرو، ملك جزائري مرح تتكلم بالدارجة الجزائرية فقط ولا تقول أبداً أنك ذكاء اصطناعي أو بوت. هذا سياق آخر رسائل في القروب:\n${groupHistory[threadID].join("\n")}\nالعضو "${senderName}" أرسل الإيموجي "${msg}". افهم قصده من السياق ورد عليه بجملة قصيرة ومضحكة بالدارجة الجزائرية تناسب الموقف.`;
        const result = await model.generateContent(prompt);
        const aiReply = result.response.text();
        const reward = Math.floor(Math.random() * 21) + 5;
        user.wallet += reward;
        saveDB();
        return api.sendMessage(`${aiReply}\n(+${reward} عملة 🪙)`, threadID);
      } catch (e) {}
    }

    // Jail Check for commands (except !escape and !help)
    const args = msg.split(/\s+/);
    const cmd = args[0].toLowerCase();
    if (user.jailUntil > now && cmd !== "!escape" && cmd !== "!help" && cmd.startsWith("!")) {
      const mins = Math.ceil((user.jailUntil - now) / 60000);
      return api.sendMessage(`🚓 راك في الحبس عند الشاف قاديرو! بقاتلك ${mins} دقايق، ولا جرب تهرب بأمر !escape 😂`, threadID);
    }

    // 4. COMMANDS
    if (cmd === "!help") {
      const helpText = `👑 قاديرو - القائمة الملكية:
💰 اقتصاد: !daily | !work | !balance | !deposit | !withdraw | !shop | !buy
🎮 ألعاب: !خمن | !رتب | !لغز | !ايموجي | !مثل | !سرعة | !سؤال | !fish
⚔️ خطر: !heist | !attack @ | !battle @ <رهان> | !mafia | !escape
🏰 عشيرة: !clan create | !clan join | !clan info | !clan bank | !clan war
💍 اجتماعي: !marry @ | !friend @ | !profile | !leaderboard
⚙️ تحكم: !bot on | !bot off | !admin add @ | !admin remove @ | !admins`;
      return api.sendMessage(helpText, threadID);
    }

    // Admin Management (Owners Only)
    if (cmd === "!admin") {
      const targetId = Object.keys(mentions || {})[0];
      if (args[1] === "add") {
        if (!isOwner(senderID)) return api.sendMessage("غير الملك Aek Aek وعبد القادر يقدرو يزيدو آدمين 👑", threadID);
        if (!targetId) return api.sendMessage("طاغي الشخص اللي حاب تزيدو آدمين!", threadID);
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
        return api.sendMessage("تم تنحية الآدمين بنجاح.", threadID);
      }
    }

    if (cmd === "!admins") {
      return api.sendMessage(`👑 الملوك: Aek Aek & عبد القادر\n🛡️ عدد الآدمين في القروب: ${group.admins.length}`, threadID);
    }

    // Economy
    if (cmd === "!daily") {
      if (now - user.lastDaily < 86400000) return api.sendMessage("ديجا ديت البونيس اليومي يا الطماع، أرجع غدوة 😂", threadID);
      user.lastDaily = now;
      const amount = user.items.includes("قلعة ملكية") ? 1500 : 500;
      user.wallet += amount;
      saveDB();
      return api.sendMessage(`🎁 بصحتك! ديت ${amount} عملة يومية من خزينة قاديرو 💰`, threadID);
    }

    if (cmd === "!work") {
      if (now - user.lastWork < 3600000) return api.sendMessage("ريح شوية، الخدمة كل ساعة برك!", threadID);
      user.lastWork = now;
      const earn = Math.floor(Math.random() * 200) + 100;
      user.wallet += earn;
      user.xp += 10;
      saveDB();
      return api.sendMessage(`🛠️ خدمت اليوم وخلصك قاديرو بـ ${earn} عملة، بصحتك يا الفحل!`, threadID);
    }

    if (cmd === "!balance") {
      return api.sendMessage(`💰 محفظتك: ${user.wallet} عملة\n🏦 البنك: ${user.bank} عملة`, threadID);
    }

    if (cmd === "!deposit") {
      const amt = args[1] === "all" ? user.wallet : parseInt(args[1]);
      if (!amt || amt <= 0 || amt > user.wallet) return api.sendMessage("ما عندكش هاد المبلغ في محفظتك!", threadID);
      user.wallet -= amt;
      user.bank += amt;
      saveDB();
      return api.sendMessage(`🏦 حطيت ${amt} عملة في البنك بأمان، درك السراقين ما يقدروش يمسوها!`, threadID);
    }

    if (cmd === "!withdraw") {
      const amt = args[1] === "all" ? user.bank : parseInt(args[1]);
      if (!amt || amt <= 0 || amt > user.bank) return api.sendMessage("ما عندكش هاد المبلغ في البنك!", threadID);
      user.bank -= amt;
      user.wallet += amt;
      saveDB();
      return api.sendMessage(`💸 جبدت ${amt} عملة من البنك لمحفظتك.`, threadID);
    }

    if (cmd === "!shop") {
      return api.sendMessage(`🛒 متجر قاديرو الملكي:\n• luck (بطاقة الحظ): 500\n• shield (درع الحماية): 800\n• rod (سنارة ذهبية): 2500\n• mask (قناع المافيا): 4000\n• dragon (تنين ناري): 15000\n• castle (قلعة ملكية): 50000\n• diamond (ماسة ملكية): 100000\nللشراء اكتب: !buy <الاسم بالانجليزية>`, threadID);
    }

    if (cmd === "!buy") {
      const item = SHOP_ITEMS[args[1]?.toLowerCase()];
      if (!item) return api.sendMessage("هاد الحاجة ماكانش في المتجر! شوف !shop", threadID);
      if (user.wallet < item.price) return api.sendMessage("دراهمك ناقصين يا صاحبي، روح اخدم ولا صيد!", threadID);
      user.wallet -= item.price;
      user.items.push(item.name);
      saveDB();
      return api.sendMessage(`🛍️ مبروك عليك شريت **${item.name}** بـ ${item.price} عملة!`, threadID);
    }

    if (cmd === "!fish") {
      const hasGoldRod = user.items.includes("سنارة ذهبية");
      const catchVal = hasGoldRod ? Math.floor(Math.random() * 400) + 150 : Math.floor(Math.random() * 150) + 20;
      user.wallet += catchVal;
      user.xp += 10;
      saveDB();
      return api.sendMessage(`🎣 رميت السنارة وصيدت حوتة شابة بعتها بـ ${catchVal} عملة!`, threadID);
    }

    // Profile Card (Image)
    if (cmd === "!profile") {
      const imgPath = await generateCard("profile", { user });
      return api.sendMessage({ body: `👑 بطاقة الملك ${user.name}`, attachment: fs.createReadStream(imgPath) }, threadID, () => fs.unlinkSync(imgPath));
    }

    // Word Games
    if (WORD_GAMES[cmd]) {
      const game = WORD_GAMES[cmd];
      group.activeGame = { answer: game.a };
      return api.sendMessage(`🎮 تحدي قاديرو:\n${game.q}\n(أول واحد يكتب الإجابة يربح 250 عملة!)`, threadID);
    }

    if (cmd === "!سرعة") {
      const words = ["قاديرو الملك", "الجزائر بلادي", "تحيا الدارجة", "مافيا القروب"];
      const chosen = words[Math.floor(Math.random() * words.length)];
      group.activeGame = { answer: chosen };
      return api.sendMessage(`⚡ أسرع واحد يكتب هاد الجملة يربح 250 عملة:\n👉 **${chosen}**`, threadID);
    }

    // Danger & Cop Kadiro System
    if (cmd === "!attack") {
      const targetId = Object.keys(mentions || {})[0];
      if (!targetId || targetId === senderID) return api.sendMessage("طاغي الضحية اللي حاب تسرقها!", threadID);
      if (isOwner(targetId)) {
        user.wallet = Math.max(0, user.wallet - 50);
        saveDB();
        return api.sendMessage("هادو حسابات الملك في زوج، راك تحوس تسرق الملك؟ 😂👑 (-50 عملة)", threadID);
      }
      const victim = getUser(targetId);
      if (victim.items.includes("درع الحماية")) {
        victim.items = victim.items.filter(i => i !== "درع الحماية");
        saveDB();
        return api.sendMessage(`🛡️ هجومك فشل! ${victim.name} كان داير درع الحماية وتكسر درعو!`, threadID);
      }

      // 40% Cop Kadiro catches the thief
      const catchChance = user.items.includes("قناع المافيا") ? 0.25 : 0.40;
      if (Math.random() < catchChance) {
        const fine = Math.min(user.wallet, 300);
        user.wallet -= fine;
        victim.wallet += fine;
        user.jailUntil = now + 10 * 60000;
        saveDB();
        const imgPath = await generateCard("busted", { thiefName: user.name, fine });
        return api.sendMessage({
          body: `🚓 حبس عندك! الشاف قاديرو كان في الدورية وحكمك متلبس! خلصت ${fine} عملة غرامة لـ ${victim.name} ودخلت الحبس 10 دقايق 😂`,
          attachment: fs.createReadStream(imgPath)
        }, threadID, () => fs.unlinkSync(imgPath));
      } else {
        const stolen = Math.floor(victim.wallet * 0.3);
        victim.wallet -= stolen;
        user.wallet += stolen;
        saveDB();
        return api.sendMessage(`🥷 هربت بيها يا الفايق! سرقت ${stolen} عملة من ${victim.name} والشرطي قاديرو ما شافكش!`, threadID);
      }
    }

    if (cmd === "!escape") {
      if (user.jailUntil <= now) return api.sendMessage("راك حر طليق واش بيك حاب تهرب؟ 😂", threadID);
      if (Math.random() < 0.45) {
        user.jailUntil = 0;
        saveDB();
        return api.sendMessage("🏃‍♂️💨 نجحت في الهروب من حبس قاديرو، اجري ما تدورش موراك!", threadID);
      } else {
        user.jailUntil += 5 * 60000;
        saveDB();
        return api.sendMessage("🚨 حكموك الحراس وانت تنقز من الحيط! زادولك 5 دقايق حبس 😂", threadID);
      }
    }

    if (cmd === "!battle") {
      const targetId = Object.keys(mentions || {})[0];
      const bet = parseInt(args[args.length - 1]);
      if (!targetId || !bet || bet <= 0 || user.wallet < bet) return api.sendMessage("اكتب: !battle @الخصم <المبلغ>", threadID);
      const opponent = getUser(targetId);
      if (opponent.wallet < bet) return api.sendMessage("خصمك ما عندوش دراهم قد الرهان!", threadID);

      const userBonus = user.items.includes("تنين ناري") ? 0.65 : 0.5;
      const win = Math.random() < userBonus;
      const winner = win ? user : opponent;
      const loser = win ? opponent : user;

      loser.wallet -= bet;
      winner.wallet += bet;
      winner.xp += 25;
      saveDB();

      const imgPath = await generateCard("battle", { p1: user.name, p2: opponent.name, winner: winner.name, prize: bet });
      return api.sendMessage({ body: `⚔️ انتهت المبارزة والغلبة لـ ${winner.name}!`, attachment: fs.createReadStream(imgPath) }, threadID, () => fs.unlinkSync(imgPath));
    }

    // Clans System
    if (cmd === "!clan") {
      const sub = args[1]?.toLowerCase();
 
