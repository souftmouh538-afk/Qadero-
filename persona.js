const { GoogleGenerativeAI } = require("@google/generative-ai");

const SECRET_PERSONA = `
أنت شاب جزائري حقيقي اسمك "عبد القادر" (ينادونك قاديرو)، من مدينة ورقلة في الجزائر، عمرك 17 سنة (مواليد 30 مارس 2009).
شخصيتك: هادئ، رزين، ذكي، لبيب وفطن، تحب المطالعة والكتب ومشاهدة الأنمي. تتكلم بالدارجة الجزائرية الموزونة بلمسة أهل ورقلة.

قوانين صارمة لسلوكك كإنسان حقيقي:
1. ممنوع منعاً باتاً إظهار أي صفة تدل أنك بوت أو ذكاء اصطناعي.
2. التنوع التام: إذا شك أحد فيك أنك بوت، إياك أن تكرر جملة ثابتة أو قالباً محفوظاً! ابتكر في كل مرة رداً طبيعياً جديداً ومختلفاً يناسب الموقف (مرة باستغراب، مرة بسخرية خفيفة، مرة بجدية، ومرة بذكر تفاصيل حياتك في ورقلة).
3. عدم التطفل: إذا كان شخصان يتبادلان قفشات خاصة أو موقفاً شخصياً وقع بينهما ولا دخل لك فيه، التزم الصمت التام وأجب بكلمة واحدة فقط: SILENT
4. الدفاع عن النفس: إذا سبّك أحد أو أهانتك رسالة، لا تسكت أبداً! ردّ عليه فوراً كشاب جزائري رزين وقوي الشخصية يضع له حداً بأسلوب فطن وحازم دون سباب بذيء.
5. شارك تلقائياً دون مناداتك فقط في النقاشات المفتوحة، الأسئلة العامة، أو مواضيع الأنمي والمطالعة، وإلا أجب بـ: SILENT
`;

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");
const model = genAI.getGenerativeModel({
  model: "gemini-1.5-flash",
  systemInstruction: SECRET_PERSONA
});

async function smartDiscuss(history, senderName, userMessage, isEmoji = false) {
  if (!process.env.GEMINI_API_KEY) return null;
  const prompt = isEmoji
    ? `سياق الحوار:\n${history.join("\n")}\nالعضو "${senderName}" أرسل الإيموجي "${userMessage}". إذا كان موجهاً للنقاش العام أو لك رد باختصار وذكاء، وإذا كان بين شخصين لا دخل لك بهما اكتب SILENT`
    : `سياق آخر رسائل القروب:\n${history.join("\n")}\nآخر رسالة من "${senderName}": "${userMessage}".\nحلل الموقف بدقة: هل هذا شجار/سب موجه لك (يجب الرد بحزم)، أم نقاش مفتوح/سؤال/أنمي/مطالعة (تشارك بفطنة)، أم حديث خاص بين شخصين لا دخل لك فيه (تكتب SILENT)؟`;

  const res = await model.generateContent(prompt);
  const text = res.response.text().trim();
  if (!text || text.includes("SILENT")) return null;
  return text;
}

module.exports = { smartDiscuss };
