import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { hashPassword } from './auth.js';

export const TASHKENT_DISTRICTS = [
  {
    name: 'Chilonzor tumani',
    lat: 41.2753,
    lng: 69.2036,
    mahallas: [
      'Bog\'bon MFY', 'Chilonzor-1 MFY', 'Chilonzor-2 MFY', 'Chilonzor-3 MFY', 'Chilonzor-4 MFY',
      'Chilonzor-5 MFY', 'Chilonzor-6 MFY', 'Chilonzor-7 MFY', 'Chilonzor-8 MFY', 'Chilonzor-9 MFY',
      'Chilonzor-10 MFY', 'Chilonzor-11 MFY', 'Chilonzor-12 MFY', 'Chilonzor-13 MFY', 'Chilonzor-14 MFY',
      "Do'mbirobod MFY", 'Guliston MFY', 'Hamza MFY', 'Istiqbol MFY', 'Jahon MFY',
      'Lunachar MFY', 'Lutfiy MFY', 'Mirzo Ulugbek MFY', 'Novza MFY', 'Qatortol MFY',
      'Qorasaroy MFY', 'Sarvar MFY', 'Tarona MFY', 'Yunusov MFY', 'Zafarobod MFY',
    ],
  },
  {
    name: 'Yunusobod tumani',
    lat: 41.3652,
    lng: 69.2903,
    mahallas: [
      'Bodomzor MFY', 'Furqat MFY', 'Hasanboy MFY', 'Hindiston MFY', 'Hulkar MFY',
      'Inobat MFY', 'Istiqbol MFY', 'Jannat MFY', 'Kamolot MFY', 'Marvarid MFY',
      'Minor MFY', 'Mushtariy MFY', 'Navruz MFY', 'Oltin Vodiy MFY', 'Parizod MFY',
      'Sarvar MFY', 'Shaxriobod MFY', 'Turkiston MFY', 'Yunusobod-1 MFY', 'Yunusobod-2 MFY',
      'Yunusobod-3 MFY', 'Yunusobod-4 MFY', 'Yunusobod-5 MFY', 'Yunusobod-6 MFY', 'Yunusobod-7 MFY',
      'Yunusobod-8 MFY', 'Yunusobod-9 MFY', 'Yunusobod-10 MFY', 'Zarnigor MFY', 'Zulfiya MFY',
    ],
  },
  {
    name: "Mirzo Ulug'bek tumani",
    lat: 41.3385,
    lng: 69.3345,
    mahallas: [
      'Bog\'iston MFY', "Buyuk Ipak Yo'li MFY", 'Darxon MFY', 'Dildora MFY', 'Dustlik MFY',
      'Hamid Olimjon MFY', 'Inobat MFY', 'Iskandar MFY', 'Jahongir MFY', 'Kamolot MFY',
      "Ko'kcha MFY", 'Lochinov MFY', "Mirzo Ulug'bek-1 MFY", "Mirzo Ulug'bek-2 MFY", 'Nurafshon MFY',
      'Ohangaron MFY', 'Oltoy MFY', 'Paxtakor MFY', 'Qorasuv-1 MFY', 'Qorasuv-2 MFY',
      'Qorasuv-3 MFY', 'Rashidov MFY', 'Sarvar MFY', 'Toshkentoy MFY', 'Uchtepa MFY',
      "Yalang'och MFY", 'Yangihayot MFY', 'Yangiobod MFY', 'Zarqaynar MFY', 'Ziyod MFY',
    ],
  },
  {
    name: 'Shayxontohur tumani',
    lat: 41.3210,
    lng: 69.2286,
    mahallas: [
      'Akteppa MFY', 'Baland MFY', 'Beltepa MFY', 'Bog\'cha MFY', 'Chorsu MFY',
      'Fidokor MFY', 'Gulzor MFY', 'Hamza MFY', 'Janggoh MFY', 'Kamolon MFY',
      'Kohota MFY', 'Labzak MFY', 'Murod MFY', 'Navruz MFY', 'Nurafshon MFY',
      'Obod MFY', 'Oltinchi MFY', 'Orzu MFY', 'Qorasoch MFY', 'Rang MFY',
      'Sarkor MFY', 'Shaxar MFY', 'Shayxontohur MFY', 'Toshkent MFY', 'Zarnigor MFY',
    ],
  },
  {
    name: 'Yakkasaroy tumani',
    lat: 41.2816,
    lng: 69.2615,
    mahallas: [
      'Bobur MFY', 'Boshliq MFY', 'Gulzor MFY', 'Hamza MFY', 'Istiqbol MFY',
      'Kamolot MFY', 'Madaniyat MFY', 'Mehnat MFY', 'Navruz MFY', 'Norin MFY',
      'Nurli MFY', 'Oltinchi MFY', 'Rakat MFY', 'Rang MFY', 'Sarkor MFY',
      'Shota Rustaveli MFY', 'Toshkent MFY', 'Ulugbek MFY', 'Vatan MFY', 'Yashnobod MFY',
    ],
  },
  {
    name: 'Olmazor tumani',
    lat: 41.3484,
    lng: 69.2116,
    mahallas: [
      'Aviasozlar MFY', 'Beruniy MFY', "Chig'atoy MFY", 'Fidokor MFY', 'Furqat MFY',
      'Guliston MFY', 'Hamza MFY', 'Inobat MFY', 'Istiqlol MFY', 'Kamolot MFY',
      'Milliy bog\' MFY', 'Murod MFY', 'Nurafshon MFY', 'Olmazor MFY', 'Orzu MFY',
      'Qoraqamish-1 MFY', 'Qoraqamish-2 MFY', 'Sebzor MFY', 'Toshkent MFY', 'Ulugbek MFY',
    ],
  },
  {
    name: 'Sergeli tumani',
    lat: 41.2224,
    lng: 69.2225,
    mahallas: [
      'Bog\'zor MFY', "Do'stlik MFY", 'Gulbahor MFY', 'Hamza MFY', 'Istiqlol MFY',
      'Kamolot MFY', 'Lola MFY', 'Mehnat MFY', 'Navruz MFY', 'Nurafshon MFY',
      'Paxtakor MFY', 'Qorasaroy MFY', 'Sarkor MFY', 'Sergeli-1 MFY', 'Sergeli-2 MFY',
      'Sergeli-3 MFY', 'Sergeli-4 MFY', 'Sergeli-5 MFY', 'Yangi Sergeli MFY', 'Ziyod MFY',
    ],
  },
  {
    name: 'Yashnobod tumani',
    lat: 41.2916,
    lng: 69.3375,
    mahallas: [
      'Aviasozlar MFY', 'Bog\'bon MFY', 'Fidokor MFY', 'Furqat MFY', 'Gulzor MFY',
      'Hamza MFY', 'Inobat MFY', 'Istiqlol MFY', 'Kamolot MFY', 'Lisunova MFY',
      'Mahalliy MFY', 'Mehnat MFY', 'Navruz MFY', 'Nurafshon MFY', 'Orzu MFY',
      'Qorasaroy MFY', 'Sarkor MFY', 'Tuzel MFY', 'Vatan MFY', 'Yashnobod MFY',
    ],
  },
  {
    name: 'Bektemir tumani',
    lat: 41.2572,
    lng: 69.3706,
    mahallas: [
      'Baxt MFY', 'Bektemir MFY', 'Bog\'bon MFY', 'Dustlik MFY', 'Fidokor MFY',
      'Gulzor MFY', 'Hamza MFY', 'Istiqlol MFY', 'Kamolot MFY', 'Lola MFY',
      'Mehnat MFY', 'Navruz MFY', 'Nurafshon MFY', 'Sarkor MFY', 'Vatan MFY',
    ],
  },
  {
    name: "Uchtepa tumani",
    lat: 41.3058,
    lng: 69.2033,
    mahallas: [
      'Bog\'zor MFY', 'Fidokor MFY', 'Gulbahor MFY', 'Hamza MFY', 'Inobat MFY',
      'Istiqlol MFY', 'Kamolot MFY', 'Lola MFY', 'Mehnat MFY', 'Navruz MFY',
      'Nurafshon MFY', 'Orzu MFY', 'Sarkor MFY', 'Uchtepa MFY', 'Vatan MFY',
      'Yashnobod MFY', 'Zangiotа MFY', 'Zarnigor MFY', 'Ziyod MFY', 'Zulfiya MFY',
    ],
  },
  {
    name: 'Yangihayot tumani',
    lat: 41.2228,
    lng: 69.1700,
    mahallas: [
      'Bog\'iston MFY', 'Dustlik MFY', 'Fidokor MFY', 'Gulzor MFY', 'Hamza MFY',
      'Inobat MFY', 'Istiqlol MFY', 'Kamolot MFY', 'Lola MFY', 'Mehnat MFY',
      'Navruz MFY', 'Nurafshon MFY', 'Olmazor MFY', 'Sarkor MFY', 'Vatan MFY',
      'Yangihayot MFY', 'Zarnigor MFY', 'Ziyod MFY',
    ],
  },
];

export const EXACT_TERMS_CHECKBOX_TEXT =
  "Men taqdim etayotgan ma'lumotlarim va fotosuratlarim haqiqatga mos ekanligini tasdiqlayman. Soxta ma'lumotlar, tahrirlangan yoki chalg'ituvchi fotosuratlarni yubormaslik majburiyatini olaman. Shuningdek, platformaning foydalanish shartlari va maxfiylik siyosatiga roziman.";

export function createDatabase(dbPath) {
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL CHECK(role IN ('aholi', 'mahalla_hokimi', 'tuman_hokimi', 'super_admin')),
      full_name TEXT NOT NULL,
      phone TEXT UNIQUE,
      email TEXT UNIQUE,
      password_hash TEXT,
      tuman TEXT,
      mahalla TEXT,
      is_super_admin INTEGER NOT NULL DEFAULT 0,
      phone_verified INTEGER NOT NULL DEFAULT 0,
      phone_verified_at TEXT,
      terms_accepted INTEGER NOT NULL DEFAULT 0,
      terms_accepted_at TEXT,
      fines_count INTEGER NOT NULL DEFAULT 0,
      fines_total_uzs INTEGER NOT NULL DEFAULT 0,
      created_by INTEGER,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS otp_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT NOT NULL,
      purpose TEXT NOT NULL CHECK(purpose IN ('aholi_login', 'hokim_login')),
      code TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      ip_address TEXT,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tracking_code TEXT UNIQUE NOT NULL,
      reporter_id INTEGER NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      tuman TEXT NOT NULL,
      mahalla TEXT NOT NULL,
      address_detail TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      is_public_problem INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'kutilmoqda' CHECK(status IN (
        'kutilmoqda',
        'jarayonda',
        'aholi_tasdigi_kutilmoqda',
        'hal_qilindi',
        'rad_etildi_qayta',
        'shaxsiy_rad_etildi',
        'yolg_on_jarima'
      )),
      assigned_hokim_id INTEGER REFERENCES users(id),
      hokim_note TEXT,
      hokim_resolved_at TEXT,
      resident_verified_by INTEGER REFERENCES users(id),
      resident_verified_at TEXT,
      resident_verification_note TEXT,
      fine_amount_uzs INTEGER NOT NULL DEFAULT 0,
      fine_reason TEXT,
      tuman_escalation_note TEXT,
      tuman_escalated_at TEXT,
      terms_accepted INTEGER NOT NULL DEFAULT 0,
      terms_accepted_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS report_media (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
      uploaded_by INTEGER NOT NULL REFERENCES users(id),
      stage TEXT NOT NULL DEFAULT 'initial' CHECK(stage IN ('initial', 'hokim_proof', 'resident_verify')),
      media_type TEXT NOT NULL CHECK(media_type IN ('image', 'video')),
      file_path TEXT NOT NULL,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS terms_acceptances (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      report_id INTEGER REFERENCES reports(id) ON DELETE SET NULL,
      context TEXT NOT NULL CHECK(context IN ('login', 'report_submission')),
      accepted_text TEXT NOT NULL,
      accepted_at TEXT NOT NULL,
      ip_address TEXT
    );
  `);

  // Safe schema migrations for existing SQLite databases
  const safeAlters = [
    'ALTER TABLE users ADD COLUMN phone_verified INTEGER NOT NULL DEFAULT 0',
    'ALTER TABLE users ADD COLUMN phone_verified_at TEXT',
    'ALTER TABLE otp_codes ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0',
    'ALTER TABLE otp_codes ADD COLUMN ip_address TEXT',
  ];
  for (const sql of safeAlters) {
    try {
      db.exec(sql);
    } catch {
      // Column already exists
    }
  }

  seedInitialData(db);
  return db;
}

function seedInitialData(db) {
  const now = new Date().toISOString();

  // Remove legacy demo/test reports if upgrading an existing database (e.g. Render)
  db.prepare(
    `DELETE FROM reports
     WHERE tracking_code IN ('SN-2026-0001', 'SN-2026-0002', 'SN-2026-0003', 'SN-2026-0004', 'SN-2026-0005')
        OR LOWER(TRIM(title)) = 'men yomonman'`
  ).run();

  // Always ensure the 3 official login accounts exist (no SMS needed — email + password)
  const ensureAccount = ({ role, fullName, email, password, tuman, mahalla, isSuperAdmin, createdBy = null }) => {
    const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(email.toLowerCase());
    const pwHash = hashPassword(password);
    if (existing) {
      db.prepare(
        `UPDATE users
         SET role = ?, full_name = ?, password_hash = ?, tuman = ?, mahalla = ?, is_super_admin = ?
         WHERE id = ?`
      ).run(role, fullName, pwHash, tuman, mahalla, isSuperAdmin ? 1 : 0, existing.id);
      return Number(existing.id);
    }
    const res = db
      .prepare(
        `INSERT INTO users (role, full_name, phone, email, password_hash, tuman, mahalla, is_super_admin, terms_accepted, terms_accepted_at, created_by, created_at)
         VALUES (?, ?, NULL, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
      )
      .run(role, fullName, email, pwHash, tuman, mahalla, isSuperAdmin ? 1 : 0, now, createdBy, now);
    return Number(res.lastInsertRowid);
  };

  // 1. Bosh Nazoratchi — Toshkent Shahar Hokimligi
  const adminId = ensureAccount({
    role: 'super_admin',
    fullName: 'Toshkent Shahar Hokimligi Raqamli Nazorat Markazi',
    email: 'notmeme1704@gmail.com',
    password: 'Toshkent2026!',
    tuman: 'Barcha tumanlar',
    mahalla: 'Shahar hokimligi',
    isSuperAdmin: true,
  });

  // 2. Tuman Hokimligi Mas'ul Vakili — Chilonzor tumani
  ensureAccount({
    role: 'tuman_hokimi',
    fullName: 'Rahimov Sherzod Baxtiyorovich',
    email: 'chilonzor.nazorat@toshkent360.uz',
    password: 'Chilonzor2026!',
    tuman: 'Chilonzor tumani',
    mahalla: 'Tuman hokimligi',
    isSuperAdmin: false,
    createdBy: adminId,
  });

  // 3. MFY Fuqarolar Yig'ini Raisi — Chilonzor-1 MFY
  ensureAccount({
    role: 'mahalla_hokimi',
    fullName: 'Tursunov Dilshod Bahodirovich',
    email: 'chilonzor1.mfy@toshkent360.uz',
    password: 'Mahalla2026!',
    tuman: 'Chilonzor tumani',
    mahalla: 'Chilonzor-1 MFY',
    isSuperAdmin: false,
    createdBy: adminId,
  });
}
