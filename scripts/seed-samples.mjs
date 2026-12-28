// 🧪 Sample-data seeder for doctor-booking (database: sepehr_doctor).
// Total: 25 doctors + 10 cities + 15 articles = 50 sample records.
// Every record has isSample: true. Re-running is safe (upsert by unique key).
// Usage:
//   node --env-file=.env.local scripts/seed-samples.mjs           # insert/update samples
//   node --env-file=.env.local scripts/seed-samples.mjs --remove  # delete ALL samples
import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI is not set (use --env-file=.env.local)");
  process.exit(1);
}

const SPECIALTIES = [
  "پزشک عمومی", "داخلی", "قلب و عروق", "ریه و دستگاه تنفسی", "گوارش و کبد",
  "کلیه و مجاری ادراری", "غدد و متابولیسم", "پوست و مو", "چشم‌پزشکی", "ارتوپدی",
];
const CITIES = [
  { label: "تهران", slug: "tehran", province: "تهران" },
  { label: "مشهد", slug: "mashhad", province: "خراسان رضوی" },
  { label: "اصفهان", slug: "isfahan", province: "اصفهان" },
  { label: "شیراز", slug: "shiraz", province: "فارس" },
  { label: "تبریز", slug: "tabriz", province: "آذربایجان شرقی" },
  { label: "کرج", slug: "karaj", province: "البرز" },
  { label: "اهواز", slug: "ahvaz", province: "خوزستان" },
  { label: "قم", slug: "qom", province: "قم" },
  { label: "رشت", slug: "rasht", province: "گیلان" },
  { label: "کرمان", slug: "kerman", province: "کرمان" },
];
const FIRST = ["علی", "مریم", "حسین", "زهرا", "رضا", "نگار", "امیر", "سارا", "محمد", "فاطمه", "کاوه", "نرگس", "پیمان", "لیلا", "بهنام"];
const LAST = ["احمدی", "رضایی", "کریمی", "جعفری", "حسینی", "موسوی", "نوری", "صادقی", "شریفی", "محمدی"];

function buildDoctors() {
  return Array.from({ length: 25 }, (_, i) => {
    const city = CITIES[i % CITIES.length].label;
    return {
      name: `دکتر ${FIRST[i % FIRST.length]} ${LAST[(i * 3) % LAST.length]}`,
      specialty: SPECIALTIES[i % SPECIALTIES.length],
      experience: 5 + (i % 25),
      about: "پروفایل نمونه برای توسعه و تست.",
      medicalCode: String(100000 + i),
      address: `خیابان نمونه ${i + 1}، ${city}`,
      city,
      gender: i % 2 === 0 ? "male" : "female",
      visitFee: 300000 + (i % 5) * 50000,
      hasOnlineVisit: i % 3 === 0,
      hasInPersonVisit: true,
      acceptedInsurances: i % 2 === 0 ? ["تامین اجتماعی"] : [],
      contact: { phone: "", website: "", instagram: "" },
      schedule: [],
      reviews: [],
      isSample: true,
    };
  });
}

function buildCities() {
  return CITIES.map((c, i) => ({ ...c, order: i + 1, isSample: true }));
}

function buildArticles() {
  return Array.from({ length: 15 }, (_, i) => ({
    title: `مقاله نمونه ${i + 1}`,
    slug: `sample-article-${String(i + 1).padStart(2, "0")}`,
    content: "این متن نمونه برای تست نمایش مقالات است و داده‌ی واقعی نیست.",
    excerpt: "خلاصه‌ی نمونه برای تست.",
    coverImage: "",
    author: "تیم نمونه",
    status: "published",
    tags: ["نمونه"],
    isSample: true,
  }));
}

const client = new MongoClient(uri);
try {
  await client.connect();
  const db = client.db(); // database named in the URI (sepehr_doctor)
  console.log("database:", db.databaseName);

  if (process.argv.includes("--remove")) {
    const results = await Promise.all(
      ["doctors", "cities", "articles"].map((c) => db.collection(c).deleteMany({ isSample: true }))
    );
    const removed = results.reduce((a, r) => a + r.deletedCount, 0);
    console.log("removed sample records:", removed);
    process.exit(0);
  }

  const plans = [
    ["doctors", buildDoctors(), "medicalCode"],
    ["cities", buildCities(), "slug"],
    ["articles", buildArticles(), "slug"],
  ];
  for (const [name, docs, key] of plans) {
    const col = db.collection(name);
    await col.createIndex({ [key]: 1 }, { unique: true });
    let upserted = 0;
    for (const d of docs) {
      const now = new Date();
      const { createdAt, updatedAt, ...rest } = d; // none set; keep shape explicit
      const res = await col.updateOne(
        { [key]: d[key] },
        { $setOnInsert: { ...rest, createdAt: now, updatedAt: now } },
        { upsert: true }
      );
      if (res.upsertedCount) upserted++;
    }
    const sampleCount = await col.countDocuments({ isSample: true });
    console.log(`${name}: inserted ${upserted}, sample total ${sampleCount}`);
  }
} finally {
  await client.close();
}
