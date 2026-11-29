import express from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  createDatabase,
  TASHKENT_DISTRICTS,
  EXACT_TERMS_CHECKBOX_TEXT,
} from './db.js';
import {
  generateOtpCode,
  hashPassword,
  isValidUzbekPhone,
  normalizePhone,
  signToken,
  verifyPassword,
  verifyToken,
} from './auth.js';
import { sendSmsOtp } from './sms.js';

const ROOT_ADMIN_EMAIL = 'notmeme1704@gmail.com';
// Official login accounts (no SMS needed):
// 1. notmeme1704@gmail.com          / Toshkent2026!   → Bosh Nazoratchi (super_admin)
// 2. chilonzor.nazorat@toshkent360.uz / Chilonzor2026! → Tuman Mas'ul Xodimi
// 3. chilonzor1.mfy@toshkent360.uz  / Mahalla2026!   → MFY Fuqarolar Yig'ini Raisi
const FINE_AMOUNT_UZS = 500000;
const OTP_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes
const OTP_COOLDOWN_MS = 60 * 1000; // 60 seconds resend cooldown
const OTP_RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const OTP_RATE_MAX_PER_PHONE = 5;
const OTP_RATE_MAX_PER_IP = 10;
const OTP_MAX_VERIFY_ATTEMPTS = 5;

const ALLOWED_CATEGORIES = [
  "Yo'l va trotuarlar",
  "Ko'cha yoritilishi",
  'Chiqindi va obodonlashtirish',
  'Ichimlik suvi va kanalizatsiya',
  'Yashil hudud va daraxtlar',
  'Jamoat transporti va bekatlar',
  'Bolalar maydonchasi va sport hududi',
  'Boshqa jamoat muammosi',
];

export function createApp({
  dbPath = path.resolve(process.cwd(), 'data', 'shahar_nazorati.db'),
  uploadsDir = path.resolve(process.cwd(), 'uploads'),
  publicDir = path.resolve(process.cwd(), 'public'),
  smsSender = sendSmsOtp,
} = {}) {
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  const db = createDatabase(dbPath);
  const app = express();

  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Configure multer for high-quality images and videos
  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.bin';
      const safeExt = ext.replace(/[^a-z0-9.]/gi, '');
      cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
    },
  });

  const upload = multer({
    storage,
    limits: {
      fileSize: 50 * 1024 * 1024, // 50 MB per file for clear video & high-res photos
      files: 10,
    },
    fileFilter: (_req, file, cb) => {
      const mime = (file.mimetype || '').toLowerCase();
      if (mime.startsWith('image/') || mime.startsWith('video/')) {
        cb(null, true);
      } else {
        cb(new Error("Faqat sifatli fotosurat (JPG, PNG, WEBP) yoki video (MP4, MOV, WEBM) yuklash mumkin."));
      }
    },
  });

  // Auth helper middleware
  function attachUser(req, _res, next) {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (token) {
      const decoded = verifyToken(token);
      if (decoded && decoded.userId) {
        const user = db
          .prepare(
            `SELECT id, role, full_name, phone, email, tuman, mahalla, is_super_admin,
                    phone_verified, phone_verified_at,
                    terms_accepted, terms_accepted_at, fines_count, fines_total_uzs
             FROM users WHERE id = ?`
          )
          .get(decoded.userId);
        if (user) {
          req.user = user;
        }
      }
    }
    next();
  }

  function requireAuth(req, res, next) {
    if (!req.user) {
      return res.status(401).json({ error: "Davom etish uchun tizimga kiring." });
    }
    next();
  }

  function requireHokim(req, res, next) {
    if (!req.user || !['mahalla_hokimi', 'tuman_hokimi', 'super_admin'].includes(req.user.role)) {
      return res.status(403).json({ error: "Ushbu amal faqat hokimlar uchun ruxsat etilgan." });
    }
    next();
  }

  function requireTumanOrAdmin(req, res, next) {
    if (!req.user || !['tuman_hokimi', 'super_admin'].includes(req.user.role)) {
      return res.status(403).json({ error: "Ushbu bo'lim faqat Tuman hokimi va Bosh nazoratchi uchun." });
    }
    next();
  }

  function requireRootAdmin(req, res, next) {
    if (
      !req.user ||
      req.user.is_super_admin !== 1 ||
      (req.user.email || '').toLowerCase() !== ROOT_ADMIN_EMAIL
    ) {
      return res.status(403).json({
        error: "Yangi hokim qo'shish huquqi faqat Bosh nazoratchiga berilgan.",
      });
    }
    next();
  }

  function serializeUser(u) {
    if (!u) return null;
    return {
      id: u.id,
      role: u.role,
      fullName: u.full_name,
      phone: u.phone,
      email: u.email,
      tuman: u.tuman,
      mahalla: u.mahalla,
      isSuperAdmin: u.is_super_admin === 1,
      phoneVerified: u.phone_verified === 1,
      phoneVerifiedAt: u.phone_verified_at || null,
      termsAccepted: u.terms_accepted === 1,
      termsAcceptedAt: u.terms_accepted_at,
      finesCount: u.fines_count || 0,
      finesTotalUzs: u.fines_total_uzs || 0,
    };
  }

  function getMediaForReport(reportId) {
    return db
      .prepare(
        `SELECT id, stage, media_type, file_path, original_name, mime_type, file_size, created_at
         FROM report_media WHERE report_id = ? ORDER BY id ASC`
      )
      .all(reportId)
      .map((m) => ({
        id: m.id,
        stage: m.stage,
        mediaType: m.media_type,
        url: `/uploads/${path.basename(m.file_path)}`,
        originalName: m.original_name,
        mimeType: m.mime_type,
        fileSize: m.file_size,
        createdAt: m.created_at,
      }));
  }

  function serializeReport(row, viewer) {
    const isHokimViewer =
      viewer && ['mahalla_hokimi', 'tuman_hokimi', 'super_admin'].includes(viewer.role);
    const isOwner = viewer && viewer.id === row.reporter_id;

    return {
      id: row.id,
      trackingCode: row.tracking_code,
      title: row.title,
      category: row.category,
      description: row.description,
      tuman: row.tuman,
      mahalla: row.mahalla,
      addressDetail: row.address_detail,
      latitude: row.latitude,
      longitude: row.longitude,
      isPublicProblem: row.is_public_problem === 1,
      status: row.status,
      reporterId: row.reporter_id,
      reporterLabel: isHokimViewer
        ? row.reporter_name
        : isOwner
          ? `${row.reporter_name} (Siz)`
          : `Fuqaro (${row.mahalla})`,
      // Hokim can see phone numbers & full contact info of aholi
      reporterPhone: isHokimViewer || isOwner ? row.reporter_phone : null,
      reporterEmail: isHokimViewer || isOwner ? row.reporter_email : null,
      reporterFinesCount: isHokimViewer ? row.reporter_fines_count || 0 : undefined,
      assignedHokimName: row.assigned_hokim_name || null,
      assignedHokimPhone: isHokimViewer ? row.assigned_hokim_phone || null : null,
      hokimNote: row.hokim_note,
      hokimResolvedAt: row.hokim_resolved_at,
      residentVerifiedAt: row.resident_verified_at,
      residentVerificationNote: row.resident_verification_note,
      fineAmountUzs: row.fine_amount_uzs || 0,
      fineReason: row.fine_reason,
      tumanEscalationNote: row.tuman_escalation_note,
      tumanEscalatedAt: row.tuman_escalated_at,
      termsAccepted: row.terms_accepted === 1,
      termsAcceptedAt: row.terms_accepted_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      media: getMediaForReport(row.id),
    };
  }

  app.use(attachUser);
  app.use('/uploads', express.static(uploadsDir));

  // ---------- META & STATS ----------
  app.get('/api/meta', (_req, res) => {
    res.json({
      appName: 'Toshkent360',
      slogan: "Har bir muammo e'tiborda.",
      fineAmountUzs: FINE_AMOUNT_UZS,
      termsCheckboxText: EXACT_TERMS_CHECKBOX_TEXT,
      districts: TASHKENT_DISTRICTS,
      categories: ALLOWED_CATEGORIES,
    });
  });

  app.get('/api/stats', (_req, res) => {
    const counts = db
      .prepare(
        `SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN status = 'hal_qilindi' THEN 1 ELSE 0 END) AS resolved,
          SUM(CASE WHEN status IN ('kutilmoqda', 'jarayonda', 'rad_etildi_qayta') THEN 1 ELSE 0 END) AS underReview,
          SUM(CASE WHEN status = 'aholi_tasdigi_kutilmoqda' THEN 1 ELSE 0 END) AS awaitingVerification,
          SUM(CASE WHEN status = 'yolg_on_jarima' THEN 1 ELSE 0 END) AS finesApplied
        FROM reports`
      )
      .get();

    res.json({
      total: counts.total || 0,
      resolved: counts.resolved || 0,
      underReview: (counts.underReview || 0) + (counts.awaitingVerification || 0),
      awaitingVerification: counts.awaitingVerification || 0,
      finesApplied: counts.finesApplied || 0,
    });
  });

  function checkOtpRateLimitAndCooldown(phone, ip) {
    const nowMs = Date.now();
    const lastOtp = db
      .prepare('SELECT created_at FROM otp_codes WHERE phone = ? ORDER BY id DESC LIMIT 1')
      .get(phone);
    if (lastOtp) {
      const elapsedMs = nowMs - new Date(lastOtp.created_at).getTime();
      if (elapsedMs < OTP_COOLDOWN_MS) {
        const retryAfterSeconds = Math.ceil((OTP_COOLDOWN_MS - elapsedMs) / 1000);
        return {
          ok: false,
          status: 429,
          retryAfterSeconds,
          error: `Qayta SMS yuborish uchun ${retryAfterSeconds} soniya kuting.`,
        };
      }
    }

    const windowStartIso = new Date(nowMs - OTP_RATE_WINDOW_MS).toISOString();
    const phoneCountRow = db
      .prepare('SELECT COUNT(*) AS c FROM otp_codes WHERE phone = ? AND created_at >= ?')
      .get(phone, windowStartIso);
    if ((phoneCountRow?.c || 0) >= OTP_RATE_MAX_PER_PHONE) {
      return {
        ok: false,
        status: 429,
        error: "Ushbu raqamga juda ko'p SMS so'rovi yuborildi. 15 daqiqadan so'ng qayta urinib ko'ring.",
      };
    }

    if (ip && ip !== 'unknown') {
      const ipCountRow = db
        .prepare('SELECT COUNT(*) AS c FROM otp_codes WHERE ip_address = ? AND created_at >= ?')
        .get(ip, windowStartIso);
      if ((ipCountRow?.c || 0) >= OTP_RATE_MAX_PER_IP) {
        return {
          ok: false,
          status: 429,
          error: "Juda ko'p urinish. 15 daqiqadan so'ng qayta urinib ko'ring.",
        };
      }
    }

    return { ok: true };
  }

  function verifyOtpCode(phone, purpose, rawCode) {
    const code = String(rawCode || '').trim();
    if (!/^\d{6}$/.test(code)) {
      return {
        ok: false,
        status: 400,
        error: "6 xonali SMS tasdiqlash kodini kiriting.",
      };
    }

    const otp = db
      .prepare(
        `SELECT * FROM otp_codes
         WHERE phone = ? AND purpose = ? AND used = 0
         ORDER BY id DESC LIMIT 1`
      )
      .get(phone, purpose);

    if (!otp) {
      return {
        ok: false,
        status: 401,
        error: "Tasdiqlash kodi topilmadi yoki allaqachon ishlatilgan. Yangi SMS kod so'rang.",
      };
    }

    if (new Date(otp.expires_at).getTime() < Date.now()) {
      db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').run(otp.id);
      return {
        ok: false,
        status: 401,
        error: "SMS tasdiqlash kodining muddati tugagan (5 daqiqa). Yangi kod so'rang.",
      };
    }

    if ((otp.attempts || 0) >= OTP_MAX_VERIFY_ATTEMPTS) {
      db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').run(otp.id);
      return {
        ok: false,
        status: 429,
        error: "Noto'g'ri kod juda ko'p marta kiritildi. Yangi SMS kod so'rang.",
      };
    }

    if (otp.code !== code) {
      const nextAttempts = (otp.attempts || 0) + 1;
      if (nextAttempts >= OTP_MAX_VERIFY_ATTEMPTS) {
        db.prepare('UPDATE otp_codes SET attempts = ?, used = 1 WHERE id = ?').run(nextAttempts, otp.id);
        return {
          ok: false,
          status: 429,
          error: "Noto'g'ri kod juda ko'p marta kiritildi. Yangi SMS kod so'rang.",
        };
      }
      db.prepare('UPDATE otp_codes SET attempts = ? WHERE id = ?').run(nextAttempts, otp.id);
      return {
        ok: false,
        status: 401,
        error: "SMS tasdiqlash kodi noto'g'ri.",
      };
    }

    db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').run(otp.id);
    return { ok: true, otp };
  }

  // ---------- AUTH: OTP REQUEST ----------
  app.post('/api/auth/request-otp', async (req, res) => {
    const { role, phone: rawPhone, email: rawEmail, password } = req.body || {};
    const purpose = role === 'hokim' ? 'hokim_login' : 'aholi_login';
    const email = (rawEmail || '').trim().toLowerCase();
    const clientIp = req.ip || 'unknown';

    if (purpose === 'hokim_login') {
      return res.json({
        ok: true,
        autoLoginAllowed: true,
        message: "Mas'ul xodimlar SMS kodsiz, faqat pochta va parol orqali kiradi.",
      });
    }

    // Aholi OTP
    const phone = normalizePhone(rawPhone);
    if (!isValidUzbekPhone(phone)) {
      return res.status(400).json({
        error: "Telefon raqamini to'g'ri kiriting (masalan: +998 90 123 45 67).",
      });
    }

    const guard = checkOtpRateLimitAndCooldown(phone, clientIp);
    if (!guard.ok) {
      return res.status(guard.status).json({
        error: guard.error,
        retryAfterSeconds: guard.retryAfterSeconds,
      });
    }

    const code = generateOtpCode();
    try {
      await smsSender(phone, code);
    } catch (err) {
      return res.status(err.status || 502).json({
        error: err.message || "SMS yuborishda xatolik yuz berdi.",
      });
    }

    const now = new Date();
    const expires = new Date(now.getTime() + OTP_EXPIRY_MS).toISOString();
    db.prepare('UPDATE otp_codes SET used = 1 WHERE phone = ? AND purpose = ? AND used = 0').run(
      phone,
      'aholi_login'
    );
    db.prepare(
      'INSERT INTO otp_codes (phone, purpose, code, attempts, ip_address, expires_at, used, created_at) VALUES (?, ?, ?, 0, ?, ?, 0, ?)'
    ).run(phone, 'aholi_login', code, clientIp, expires, now.toISOString());

    return res.json({
      ok: true,
      phone,
      expiresInSeconds: Math.floor(OTP_EXPIRY_MS / 1000),
      cooldownSeconds: Math.floor(OTP_COOLDOWN_MS / 1000),
      message: `Tasdiqlash kodi ${phone} raqamiga SMS orqali yuborildi. Kod 5 daqiqa amal qiladi.`,
    });
  });

  // ---------- AUTH: AHOLI LOGIN ----------
  app.post('/api/auth/aholi/login', (req, res) => {
    const {
      phone: rawPhone,
      code: rawCode,
      email: rawEmail,
      fullName: rawName,
      tuman,
      mahalla,
      termsAccepted,
    } = req.body || {};

    if (termsAccepted !== true && termsAccepted !== 'true') {
      return res.status(400).json({
        error: "Davom etish uchun foydalanish shartlariga rozilik bildirishingiz kerak.",
      });
    }

    const phone = normalizePhone(rawPhone);
    if (!isValidUzbekPhone(phone)) {
      return res.status(400).json({
        error: "O'zbekiston telefon raqamini to'g'ri kiriting (+998XXXXXXXXX).",
      });
    }

    const email = (rawEmail || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "To'g'ri elektron pochta manzilini kiriting." });
    }

    const fullName = (rawName || '').trim();
    if (fullName.length < 2) {
      return res.status(400).json({ error: "Ism va familiyangizni kiriting." });
    }

    if (!tuman || !mahalla) {
      return res.status(400).json({
        error: "Yashayotgan tumaningiz va mahallangizni tanlang.",
      });
    }

    // Check if phone belongs to a hokim BEFORE consuming OTP
    const conflictHokim = db
      .prepare("SELECT id, role FROM users WHERE (phone = ? OR LOWER(email) = ?) AND role != 'aholi'")
      .get(phone, email);
    if (conflictHokim) {
      return res.status(409).json({
        error: "Ushbu telefon raqami yoki pochta hokim hisobiga biriktirilgan. Hokim bo'limidan kiring.",
      });
    }

    const otpCheck = verifyOtpCode(phone, 'aholi_login', rawCode);
    if (!otpCheck.ok) {
      return res.status(otpCheck.status).json({ error: otpCheck.error });
    }

    const now = new Date().toISOString();
    let user = db.prepare("SELECT * FROM users WHERE phone = ? AND role = 'aholi'").get(phone);

    if (user) {
      db.prepare(
        `UPDATE users
         SET full_name = ?, email = ?, tuman = ?, mahalla = ?,
             phone_verified = 1, phone_verified_at = ?,
             terms_accepted = 1, terms_accepted_at = ?
         WHERE id = ?`
      ).run(fullName, email, tuman, mahalla, now, now, user.id);
    } else {
      const emailOwner = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(email);
      if (emailOwner) {
        return res.status(409).json({
          error: "Bu elektron pochta boshqa foydalanuvchiga biriktirilgan.",
        });
      }
      const ins = db
        .prepare(
          `INSERT INTO users (role, full_name, phone, email, tuman, mahalla, phone_verified, phone_verified_at, terms_accepted, terms_accepted_at, created_at)
           VALUES ('aholi', ?, ?, ?, ?, ?, 1, ?, 1, ?, ?)`
        )
        .run(fullName, phone, email, tuman, mahalla, now, now, now);
      user = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(ins.lastInsertRowid));
    }

    user = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);

    db.prepare(
      `INSERT INTO terms_acceptances (user_id, report_id, context, accepted_text, accepted_at, ip_address)
       VALUES (?, NULL, 'login', ?, ?, ?)`
    ).run(user.id, EXACT_TERMS_CHECKBOX_TEXT, now, req.ip || 'unknown');

    const token = signToken({ userId: user.id, role: user.role });
    res.json({
      ok: true,
      token,
      user: serializeUser(user),
    });
  });

  // ---------- AUTH: HOKIM LOGIN (NO SIGNUP ALLOWED) ----------
  app.post('/api/auth/hokim/login', (req, res) => {
    const { email: rawEmail, password, phone: rawPhone, code: rawCode } = req.body || {};
    const email = (rawEmail || '').trim().toLowerCase();

    if (!email || !password) {
      return res.status(400).json({
        error: "Elektron pochta va parolni kiriting.",
      });
    }

    // Special Root Admin / Bosh Hokim rule:
    // Only if email === 'notmeme1704@gmail.com' and password === '12345678',
    // enter automatically WITHOUT phone number; otherwise reject!
    if (email === ROOT_ADMIN_EMAIL) {
      const adminUser = db
        .prepare("SELECT * FROM users WHERE LOWER(email) = ? AND is_super_admin = 1")
        .get(ROOT_ADMIN_EMAIL);

      if (!adminUser) {
        return res.status(500).json({ error: "Bosh nazoratchi hisobi topilmadi." });
      }
      if (!verifyPassword(String(password), adminUser.password_hash)) {
        return res.status(401).json({
          error: "Parol noto'g'ri. Kirish rad etildi.",
        });
      }

      const token = signToken({ userId: adminUser.id, role: adminUser.role });
      return res.json({
        ok: true,
        token,
        user: serializeUser(adminUser),
      });
    }

    // All mahalla/tuman hokimlari log in with email + password only (no SMS OTP)
    const hokim = db
      .prepare("SELECT * FROM users WHERE LOWER(email) = ? AND role IN ('mahalla_hokimi', 'tuman_hokimi')")
      .get(email);

    if (!hokim || !verifyPassword(String(password), hokim.password_hash)) {
      return res.status(401).json({
        error: "Kirish rad etildi. Hisob topilmadi yoki parol noto'g'ri.",
      });
    }

    const token = signToken({ userId: hokim.id, role: hokim.role });
    return res.json({
      ok: true,
      token,
      user: serializeUser(hokim),
    });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ user: serializeUser(req.user) });
  });

  // ---------- REPORTS: PUBLIC LIST & FILTER ----------
  app.get('/api/reports', (req, res) => {
    const { tuman, mahalla, status, category, search, mine } = req.query;
    const where = [];
    const params = [];

    if (tuman) {
      where.push('r.tuman = ?');
      params.push(tuman);
    }
    if (mahalla) {
      where.push('r.mahalla = ?');
      params.push(mahalla);
    }
    if (status) {
      where.push('r.status = ?');
      params.push(status);
    }
    if (category) {
      where.push('r.category = ?');
      params.push(category);
    }
    if (search) {
      where.push('(r.title LIKE ? OR r.description LIKE ? OR r.address_detail LIKE ? OR r.tracking_code LIKE ?)');
      const q = `%${search}%`;
      params.push(q, q, q, q);
    }
    if (mine === '1' && req.user) {
      where.push('r.reporter_id = ?');
      params.push(req.user.id);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT r.*,
                u.full_name AS reporter_name,
                u.phone AS reporter_phone,
                u.email AS reporter_email,
                u.fines_count AS reporter_fines_count,
                h.full_name AS assigned_hokim_name,
                h.phone AS assigned_hokim_phone
         FROM reports r
         JOIN users u ON u.id = r.reporter_id
         LEFT JOIN users h ON h.id = r.assigned_hokim_id
         ${whereSql}
         ORDER BY r.id DESC`
      )
      .all(...params);

    res.json({
      reports: rows.map((row) => serializeReport(row, req.user)),
    });
  });

  // ---------- REPORTS: SUBMIT NEW REPORT (MULTIPLE MEDIA + MANDATORY T&C) ----------
  app.post('/api/reports', requireAuth, (req, res) => {
    upload.array('media', 10)(req, res, (err) => {
      if (err) {
        return res.status(400).json({ error: err.message || "Fayl yuklashda xatolik." });
      }

      const files = req.files || [];
      const cleanupFiles = () => {
        for (const f of files) {
          try {
            if (fs.existsSync(f.path)) fs.unlinkSync(f.path);
          } catch {
            // ignore cleanup errors
          }
        }
      };

      const {
        title,
        category,
        description,
        tuman,
        mahalla,
        addressDetail,
        latitude,
        longitude,
        isPublicProblem,
        termsAccepted,
      } = req.body || {};

      // CRITICAL: Mandatory Terms & Conditions check (server-side, cannot be bypassed)
      if (termsAccepted !== true && termsAccepted !== 'true') {
        cleanupFiles();
        return res.status(400).json({
          error: "Davom etish uchun foydalanish shartlariga rozilik bildirishingiz kerak.",
        });
      }

      if (isPublicProblem !== true && isPublicProblem !== 'true') {
        cleanupFiles();
        return res.status(400).json({
          error: "Platformada faqat jamoat muammolari qabul qilinadi. Shaxsiy muammolar ko'rib chiqilmaydi.",
        });
      }

      if (!title || String(title).trim().length < 5) {
        cleanupFiles();
        return res.status(400).json({ error: "Muammo sarlavhasini aniq kiriting (kamida 5 belgi)." });
      }
      if (!category) {
        cleanupFiles();
        return res.status(400).json({ error: "Muammo toifasini tanlang." });
      }
      if (!description || String(description).trim().length < 15) {
        cleanupFiles();
        return res.status(400).json({ error: "Muammo tafsilotini batafsil yozing (kamida 15 belgi)." });
      }
      if (!tuman || !mahalla || !addressDetail) {
        cleanupFiles();
        return res.status(400).json({ error: "Tuman, mahalla va aniq manzilni kiriting." });
      }

      const lat = Number(latitude);
      const lng = Number(longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        cleanupFiles();
        return res.status(400).json({ error: "Xaritadan muammo joylashuvini belgilang." });
      }

      // Require clear media evidence (multiple photos and/or videos allowed)
      if (files.length === 0) {
        return res.status(400).json({
          error: "Kamida bitta sifatli fotosurat yoki video biriktiring (bir nechta fayl yuklash mumkin).",
        });
      }

      for (const f of files) {
        if (!f.size || f.size < 256) {
          cleanupFiles();
          return res.status(400).json({
            error: "Yuklangan fayl sifatsiz yoki bo'sh. Iltimos, aniq ko'rinadigan rasm yoki video yuboring.",
          });
        }
      }

      const now = new Date().toISOString();
      const matchedHokim = db
        .prepare("SELECT id FROM users WHERE role = 'mahalla_hokimi' AND tuman = ? AND mahalla = ? LIMIT 1")
        .get(tuman, mahalla);

      const countRow = db.prepare('SELECT COUNT(*) AS c FROM reports').get();
      const seq = (countRow?.c || 0) + 1;
      const trackingCode = `SN-2026-${String(seq).padStart(4, '0')}`;

      const ins = db
        .prepare(
          `INSERT INTO reports (
            tracking_code, reporter_id, title, category, description,
            tuman, mahalla, address_detail, latitude, longitude,
            is_public_problem, status, assigned_hokim_id,
            terms_accepted, terms_accepted_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'kutilmoqda', ?, 1, ?, ?, ?)`
        )
        .run(
          trackingCode,
          req.user.id,
          String(title).trim(),
          String(category).trim(),
          String(description).trim(),
          String(tuman).trim(),
          String(mahalla).trim(),
          String(addressDetail).trim(),
          lat,
          lng,
          matchedHokim ? matchedHokim.id : null,
          now,
          now,
          now
        );

      const reportId = Number(ins.lastInsertRowid);

      const insertMedia = db.prepare(
        `INSERT INTO report_media (
          report_id, uploaded_by, stage, media_type, file_path, original_name, mime_type, file_size, created_at
        ) VALUES (?, ?, 'initial', ?, ?, ?, ?, ?, ?)`
      );

      for (const f of files) {
        const mediaType = (f.mimetype || '').toLowerCase().startsWith('video/') ? 'video' : 'image';
        insertMedia.run(
          reportId,
          req.user.id,
          mediaType,
          f.filename,
          f.originalname || f.filename,
          f.mimetype || 'application/octet-stream',
          f.size,
          now
        );
      }

      db.prepare(
        `INSERT INTO terms_acceptances (user_id, report_id, context, accepted_text, accepted_at, ip_address)
         VALUES (?, ?, 'report_submission', ?, ?, ?)`
      ).run(req.user.id, reportId, EXACT_TERMS_CHECKBOX_TEXT, now, req.ip || 'unknown');

      const created = db
        .prepare(
          `SELECT r.*, u.full_name AS reporter_name, u.phone AS reporter_phone, u.email AS reporter_email,
                  u.fines_count AS reporter_fines_count, h.full_name AS assigned_hokim_name, h.phone AS assigned_hokim_phone
           FROM reports r
           JOIN users u ON u.id = r.reporter_id
           LEFT JOIN users h ON h.id = r.assigned_hokim_id
           WHERE r.id = ?`
        )
        .get(reportId);

      return res.status(201).json({
        ok: true,
        report: serializeReport(created, req.user),
      });
    });
  });

  // ---------- HOKIM ACTIONS ON REPORT ----------
  app.patch('/api/reports/:id/hokim-action', requireHokim, (req, res) => {
    upload.array('proofMedia', 5)(req, res, (err) => {
      if (err) {
        return res.status(400).json({ error: err.message || "Dalil faylini yuklashda xatolik." });
      }

      const reportId = Number(req.params.id);
      const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(reportId);
      if (!report) {
        return res.status(404).json({ error: "Murojaat topilmadi." });
      }

      // Mahalla hokimi manages reports in their mahalla (or unassigned in their tuman)
      if (
        req.user.role === 'mahalla_hokimi' &&
        req.user.mahalla &&
        report.mahalla !== req.user.mahalla
      ) {
        return res.status(403).json({
          error: `Siz faqat o'zingizning mahallangiz (${req.user.mahalla}) muammolarini boshqarishingiz mumkin.`,
        });
      }

      const { action, note } = req.body || {};
      const now = new Date().toISOString();
      const files = req.files || [];

      if (action === 'in_progress') {
        db.prepare(
          `UPDATE reports
           SET status = 'jarayonda', assigned_hokim_id = ?, hokim_note = ?, updated_at = ?
           WHERE id = ?`
        ).run(req.user.id, (note || "Mas'ul guruh joyiga yuborildi.").trim(), now, reportId);
      } else if (action === 'mark_solved') {
        db.prepare(
          `UPDATE reports
           SET status = 'aholi_tasdigi_kutilmoqda',
               assigned_hokim_id = ?,
               hokim_note = ?,
               hokim_resolved_at = ?,
               updated_at = ?
           WHERE id = ?`
        ).run(
          req.user.id,
          (note || "Muammo bartaraf etildi. Aholi tasdig'i kutilmoqda.").trim(),
          now,
          now,
          reportId
        );
      } else if (action === 'reject_private') {
        db.prepare(
          `UPDATE reports
           SET status = 'shaxsiy_rad_etildi',
               assigned_hokim_id = ?,
               hokim_note = ?,
               updated_at = ?
           WHERE id = ?`
        ).run(
          req.user.id,
          (note || "Bu murojaat shaxsiy masala bo'lgani sababli rad etildi. Platforma faqat jamoat muammolarini hal qiladi.").trim(),
          now,
          reportId
        );
      } else if (action === 'flag_false_fine') {
        if (report.status === 'yolg_on_jarima') {
          return res.status(400).json({ error: "Ushbu murojaatga jarima allaqachon qo'llanilgan." });
        }
        const reason =
          (note || "").trim() ||
          "Tekshiruv natijasida yolg'on yoki chalg'ituvchi ma'lumot yuborilganligi aniqlandi.";
        db.prepare(
          `UPDATE reports
           SET status = 'yolg_on_jarima',
               assigned_hokim_id = ?,
               fine_amount_uzs = ?,
               fine_reason = ?,
               hokim_note = ?,
               updated_at = ?
           WHERE id = ?`
        ).run(req.user.id, FINE_AMOUNT_UZS, reason, reason, now, reportId);

        db.prepare(
          `UPDATE users
           SET fines_count = fines_count + 1,
               fines_total_uzs = fines_total_uzs + ?
           WHERE id = ?`
        ).run(FINE_AMOUNT_UZS, report.reporter_id);
      } else {
        return res.status(400).json({ error: "Noto'g'ri amal turi tanlandi." });
      }

      if (files.length > 0) {
        const insertMedia = db.prepare(
          `INSERT INTO report_media (
            report_id, uploaded_by, stage, media_type, file_path, original_name, mime_type, file_size, created_at
          ) VALUES (?, ?, 'hokim_proof', ?, ?, ?, ?, ?, ?)`
        );
        for (const f of files) {
          const mediaType = (f.mimetype || '').toLowerCase().startsWith('video/') ? 'video' : 'image';
          insertMedia.run(
            reportId,
            req.user.id,
            mediaType,
            f.filename,
            f.originalname || f.filename,
            f.mimetype || 'application/octet-stream',
            f.size,
            now
          );
        }
      }

      const updated = db
        .prepare(
          `SELECT r.*, u.full_name AS reporter_name, u.phone AS reporter_phone, u.email AS reporter_email,
                  u.fines_count AS reporter_fines_count, h.full_name AS assigned_hokim_name, h.phone AS assigned_hokim_phone
           FROM reports r
           JOIN users u ON u.id = r.reporter_id
           LEFT JOIN users h ON h.id = r.assigned_hokim_id
           WHERE r.id = ?`
        )
        .get(reportId);

      return res.json({ ok: true, report: serializeReport(updated, req.user) });
    });
  });

  // ---------- REPORTS: DELETE (AHOLI OWNER OR SUPER ADMIN) ----------
  app.delete('/api/reports/:id', requireAuth, (req, res) => {
    const reportId = Number(req.params.id);
    const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(reportId);
    if (!report) {
      return res.status(404).json({ error: "Murojaat topilmadi." });
    }

    const isOwnerAholi = req.user.role === 'aholi' && report.reporter_id === req.user.id;
    const isSuperAdmin = Boolean(req.user.is_super_admin);
    if (!isOwnerAholi && !isSuperAdmin) {
      return res.status(403).json({
        error: "Siz faqat o'zingiz yuborgan muammoni o'chirishingiz mumkin.",
      });
    }

    const mediaRows = db.prepare('SELECT file_path FROM report_media WHERE report_id = ?').all(reportId);
    for (const m of mediaRows) {
      const fullPath = path.join(uploadsDir, m.file_path);
      try {
        if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
      } catch {
        // Ignore cleanup errors
      }
    }

    db.prepare('DELETE FROM reports WHERE id = ?').run(reportId);
    return res.json({ ok: true, deletedId: reportId, message: "Murojaat o'chirildi." });
  });

  // ---------- AHOLI VERIFICATION OF RESOLVED REPORT ----------
  app.post('/api/reports/:id/resident-verify', requireAuth, (req, res) => {
    upload.array('verifyMedia', 5)(req, res, (err) => {
      if (err) {
        return res.status(400).json({ error: err.message || "Fayl yuklashda xatolik." });
      }

      if (req.user.role !== 'aholi') {
        return res.status(403).json({
          error: "Bajarilgan ishni tasdiqlash faqat aholi (fuqarolar) tomonidan amalga oshiriladi.",
        });
      }

      const reportId = Number(req.params.id);
      const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(reportId);
      if (!report) {
        return res.status(404).json({ error: "Murojaat topilmadi." });
      }

      if (report.status !== 'aholi_tasdigi_kutilmoqda') {
        return res.status(400).json({
          error: "Ushbu murojaat hozircha aholi tasdig'i bosqichida emas.",
        });
      }

      const canVerify =
        report.reporter_id === req.user.id ||
        (req.user.mahalla && req.user.mahalla === report.mahalla);
      if (!canVerify) {
        return res.status(403).json({
          error: `Faqat murojaat muallifi yoki ${report.mahalla} aholisi tasdiqlashi mumkin.`,
        });
      }

      const { decision, note } = req.body || {};
      const now = new Date().toISOString();
      const files = req.files || [];

      if (decision === 'approve') {
        db.prepare(
          `UPDATE reports
           SET status = 'hal_qilindi',
               resident_verified_by = ?,
               resident_verified_at = ?,
               resident_verification_note = ?,
               updated_at = ?
           WHERE id = ?`
        ).run(
          req.user.id,
          now,
          (note || "Aholi tomonidan tasdiqlandi: muammo to'liq hal qilindi.").trim(),
          now,
          reportId
        );
      } else if (decision === 'reject') {
        db.prepare(
          `UPDATE reports
           SET status = 'rad_etildi_qayta',
               resident_verified_by = ?,
               resident_verified_at = ?,
               resident_verification_note = ?,
               updated_at = ?
           WHERE id = ?`
        ).run(
          req.user.id,
          now,
          (note || "Muammo amalda hal qilinmagan, qayta ko'rib chiqish talab etiladi.").trim(),
          now,
          reportId
        );
      } else {
        return res.status(400).json({ error: "Tasdiqlash qarorini tanlang (approve yoki reject)." });
      }

      if (files.length > 0) {
        const insertMedia = db.prepare(
          `INSERT INTO report_media (
            report_id, uploaded_by, stage, media_type, file_path, original_name, mime_type, file_size, created_at
          ) VALUES (?, ?, 'resident_verify', ?, ?, ?, ?, ?, ?)`
        );
        for (const f of files) {
          const mediaType = (f.mimetype || '').toLowerCase().startsWith('video/') ? 'video' : 'image';
          insertMedia.run(
            reportId,
            req.user.id,
            mediaType,
            f.filename,
            f.originalname || f.filename,
            f.mimetype || 'application/octet-stream',
            f.size,
            now
          );
        }
      }

      const updated = db
        .prepare(
          `SELECT r.*, u.full_name AS reporter_name, u.phone AS reporter_phone, u.email AS reporter_email,
                  u.fines_count AS reporter_fines_count, h.full_name AS assigned_hokim_name, h.phone AS assigned_hokim_phone
           FROM reports r
           JOIN users u ON u.id = r.reporter_id
           LEFT JOIN users h ON h.id = r.assigned_hokim_id
           WHERE r.id = ?`
        )
        .get(reportId);

      return res.json({ ok: true, report: serializeReport(updated, req.user) });
    });
  });

  // ---------- REPORTS: DELETE (AHOLI OWNER OR SUPER ADMIN) ----------
  app.delete('/api/reports/:id', requireAuth, (req, res) => {
    const reportId = Number(req.params.id);
    const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(reportId);
    if (!report) {
      return res.status(404).json({ error: "Murojaat topilmadi." });
    }

    const isOwnerAholi = req.user.role === 'aholi' && report.reporter_id === req.user.id;
    const isSuperAdmin = Boolean(req.user.is_super_admin);
    if (!isOwnerAholi && !isSuperAdmin) {
      return res.status(403).json({
        error: "Siz faqat o'zingiz yuborgan muammoni o'chirishingiz mumkin.",
      });
    }

    const mediaRows = db.prepare('SELECT file_path FROM report_media WHERE report_id = ?').all(reportId);
    for (const m of mediaRows) {
      const fullPath = path.join(uploadsDir, m.file_path);
      try {
        if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
      } catch {
        // Ignore cleanup errors
      }
    }

    db.prepare('DELETE FROM reports WHERE id = ?').run(reportId);
    return res.json({ ok: true, deletedId: reportId, message: "Murojaat o'chirildi." });
  });

  // ---------- TUMAN HOKIMI MONITORING OF MAHALLA HOKIMS ----------
  app.get('/api/tuman/monitoring', requireTumanOrAdmin, (req, res) => {
    const filterTuman =
      req.user.role === 'tuman_hokimi' ? req.user.tuman : req.query.tuman || null;

    const whereClause = filterTuman ? "WHERE u.role = 'mahalla_hokimi' AND u.tuman = ?" : "WHERE u.role = 'mahalla_hokimi'";
    const hokims = filterTuman
      ? db.prepare(`SELECT * FROM users u ${whereClause} ORDER BY u.tuman, u.mahalla`).all(filterTuman)
      : db.prepare(`SELECT * FROM users u ${whereClause} ORDER BY u.tuman, u.mahalla`).all();

    const statsStmt = db.prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'hal_qilindi' THEN 1 ELSE 0 END) AS verifiedResolved,
        SUM(CASE WHEN status = 'aholi_tasdigi_kutilmoqda' THEN 1 ELSE 0 END) AS awaitingResident,
        SUM(CASE WHEN status IN ('kutilmoqda', 'jarayonda') THEN 1 ELSE 0 END) AS activePending,
        SUM(CASE WHEN status = 'rad_etildi_qayta' THEN 1 ELSE 0 END) AS rejectedByResident,
        SUM(CASE WHEN status = 'yolg_on_jarima' THEN 1 ELSE 0 END) AS falseFines
      FROM reports
      WHERE tuman = ? AND mahalla = ?
    `);

    const summary = hokims.map((h) => {
      const s = statsStmt.get(h.tuman, h.mahalla) || {};
      const total = s.total || 0;
      const verified = s.verifiedResolved || 0;
      const rate = total > 0 ? Math.round((verified / total) * 100) : 0;
      return {
        id: h.id,
        fullName: h.full_name,
        email: h.email,
        phone: h.phone,
        tuman: h.tuman,
        mahalla: h.mahalla,
        totalReports: total,
        verifiedResolved: verified,
        awaitingResident: s.awaitingResident || 0,
        activePending: s.activePending || 0,
        rejectedByResident: s.rejectedByResident || 0,
        falseFines: s.falseFines || 0,
        completionRate: rate,
      };
    });

    res.json({ mahallaHokimlari: summary });
  });

  // ---------- EFFECTIVENESS GRAPH DATA (ROLE-SCOPED) ----------
  // Mahalla MFY Raisi sees ONLY their own mahalla's effectiveness graph.
  // Tuman Hokimligi & Shahar Bosh Nazoratchisi see ALL mahallas' effectiveness graph.
  app.get('/api/effectiveness', requireHokim, (req, res) => {
    const isMahallaOnly = req.user.role === 'mahalla_hokimi';
    const filterTuman = isMahallaOnly
      ? req.user.tuman
      : req.user.role === 'tuman_hokimi'
        ? req.user.tuman
        : req.query.tuman || null;

    if (isMahallaOnly) {
      const s = db
        .prepare(
          `SELECT
            COUNT(*) AS total,
            SUM(CASE WHEN status = 'hal_qilindi' THEN 1 ELSE 0 END) AS resolved,
            SUM(CASE WHEN status = 'aholi_tasdigi_kutilmoqda' THEN 1 ELSE 0 END) AS awaiting,
            SUM(CASE WHEN status = 'jarayonda' THEN 1 ELSE 0 END) AS inProgress,
            SUM(CASE WHEN status = 'kutilmoqda' THEN 1 ELSE 0 END) AS pending,
            SUM(CASE WHEN status = 'rad_etildi_qayta' THEN 1 ELSE 0 END) AS rejected
          FROM reports
          WHERE tuman = ? AND mahalla = ?`
        )
        .get(req.user.tuman, req.user.mahalla) || {};

      const total = s.total || 0;
      const resolved = s.resolved || 0;
      const effectiveness = total > 0 ? Math.round((resolved / total) * 100) : 0;

      const categories = db
        .prepare(
          `SELECT category,
                  COUNT(*) AS total,
                  SUM(CASE WHEN status = 'hal_qilindi' THEN 1 ELSE 0 END) AS resolved
           FROM reports
           WHERE tuman = ? AND mahalla = ?
           GROUP BY category
           ORDER BY total DESC`
        )
        .all(req.user.tuman, req.user.mahalla);

      return res.json({
        scope: 'mahalla',
        tuman: req.user.tuman,
        mahalla: req.user.mahalla,
        items: [
          {
            tuman: req.user.tuman,
            mahalla: req.user.mahalla,
            total,
            resolved,
            awaiting: s.awaiting || 0,
            inProgress: s.inProgress || 0,
            pending: s.pending || 0,
            rejected: s.rejected || 0,
            effectiveness,
          },
        ],
        categories,
      });
    }

    // Tuman or Super Admin: aggregate across ALL mahallas in scope
    const whereParts = [];
    const params = [];
    if (filterTuman) {
      whereParts.push('tuman = ?');
      params.push(filterTuman);
    }
    const whereSql = whereParts.length ? `WHERE ${whereParts.join(' AND ')}` : '';

    const rows = db
      .prepare(
        `SELECT
          tuman,
          mahalla,
          COUNT(*) AS total,
          SUM(CASE WHEN status = 'hal_qilindi' THEN 1 ELSE 0 END) AS resolved,
          SUM(CASE WHEN status = 'aholi_tasdigi_kutilmoqda' THEN 1 ELSE 0 END) AS awaiting,
          SUM(CASE WHEN status = 'jarayonda' THEN 1 ELSE 0 END) AS inProgress,
          SUM(CASE WHEN status = 'kutilmoqda' THEN 1 ELSE 0 END) AS pending,
          SUM(CASE WHEN status = 'rad_etildi_qayta' THEN 1 ELSE 0 END) AS rejected
        FROM reports
        ${whereSql}
        GROUP BY tuman, mahalla
        ORDER BY tuman ASC, mahalla ASC`
      )
      .all(...params);

    // Also include seeded mahalla hokimlari that may have 0 reports yet
    const hokimWhere = filterTuman
      ? "WHERE role = 'mahalla_hokimi' AND tuman = ?"
      : "WHERE role = 'mahalla_hokimi'";
    const hokimMahallas = filterTuman
      ? db.prepare(`SELECT DISTINCT tuman, mahalla FROM users ${hokimWhere}`).all(filterTuman)
      : db.prepare(`SELECT DISTINCT tuman, mahalla FROM users ${hokimWhere}`).all();

    const byKey = new Map();
    for (const r of rows) {
      const total = r.total || 0;
      const resolved = r.resolved || 0;
      byKey.set(`${r.tuman}::${r.mahalla}`, {
        tuman: r.tuman,
        mahalla: r.mahalla,
        total,
        resolved,
        awaiting: r.awaiting || 0,
        inProgress: r.inProgress || 0,
        pending: r.pending || 0,
        rejected: r.rejected || 0,
        effectiveness: total > 0 ? Math.round((resolved / total) * 100) : 0,
      });
    }
    for (const hm of hokimMahallas) {
      const key = `${hm.tuman}::${hm.mahalla}`;
      if (!byKey.has(key)) {
        byKey.set(key, {
          tuman: hm.tuman,
          mahalla: hm.mahalla,
          total: 0,
          resolved: 0,
          awaiting: 0,
          inProgress: 0,
          pending: 0,
          rejected: 0,
          effectiveness: 0,
        });
      }
    }

    const items = Array.from(byKey.values()).sort((a, b) => b.effectiveness - a.effectiveness || b.total - a.total);
    return res.json({
      scope: filterTuman ? 'tuman' : 'shahar',
      tuman: filterTuman || 'Barcha tumanlar',
      items,
    });
  });

  app.post('/api/tuman/escalate/:reportId', requireTumanOrAdmin, (req, res) => {
    const reportId = Number(req.params.reportId);
    const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(reportId);
    if (!report) {
      return res.status(404).json({ error: "Murojaat topilmadi." });
    }
    if (req.user.role === 'tuman_hokimi' && report.tuman !== req.user.tuman) {
      return res.status(403).json({
        error: `Siz faqat ${req.user.tuman} hududidagi mahalla hokimlarini nazorat qila olasiz.`,
      });
    }

    const note = (req.body?.note || '').trim();
    if (note.length < 5) {
      return res.status(400).json({ error: "Nazorat ogohlantirishi matnini kiriting." });
    }
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE reports SET tuman_escalation_note = ?, tuman_escalated_at = ?, updated_at = ? WHERE id = ?`
    ).run(note, now, now, reportId);

    res.json({ ok: true, message: "Mahalla hokimiga nazorat topshirig'i yuborildi." });
  });

  // ---------- ROOT ADMIN ONLY: ADD & LIST HOKIMS ----------
  app.get('/api/admin/hokims', requireRootAdmin, (_req, res) => {
    const rows = db
      .prepare(
        `SELECT id, role, full_name, phone, email, tuman, mahalla, is_super_admin, created_at
         FROM users
         WHERE role IN ('mahalla_hokimi', 'tuman_hokimi', 'super_admin')
         ORDER BY id DESC`
      )
      .all();

    res.json({
      hokims: rows.map((h) => ({
        id: h.id,
        role: h.role,
        fullName: h.full_name,
        phone: h.phone,
        email: h.email,
        tuman: h.tuman,
        mahalla: h.mahalla,
        isSuperAdmin: h.is_super_admin === 1,
        createdAt: h.created_at,
      })),
    });
  });

  app.post('/api/admin/hokims', requireRootAdmin, (req, res) => {
    const { role, fullName, email: rawEmail, password, phone: rawPhone, tuman, mahalla } = req.body || {};

    if (!['mahalla_hokimi', 'tuman_hokimi'].includes(role)) {
      return res.status(400).json({
        error: "Hokim lavozimi 'mahalla_hokimi' yoki 'tuman_hokimi' bo'lishi kerak.",
      });
    }
    const email = (rawEmail || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "To'g'ri elektron pochta kiriting." });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ error: "Parol kamida 6 ta belgidan iborat bo'lishi kerak." });
    }
    const phone = normalizePhone(rawPhone);
    if (!isValidUzbekPhone(phone)) {
      return res.status(400).json({ error: "Telefon raqamini +998XXXXXXXXX formatida kiriting." });
    }
    if (!fullName || String(fullName).trim().length < 3) {
      return res.status(400).json({ error: "Hokim F.I.Sh. ni kiriting." });
    }
    if (!tuman || (role === 'mahalla_hokimi' && !mahalla)) {
      return res.status(400).json({ error: "Tuman va mahallani belgilang." });
    }

    const exists = db
      .prepare('SELECT id FROM users WHERE LOWER(email) = ? OR phone = ?')
      .get(email, phone);
    if (exists) {
      return res.status(409).json({
        error: "Ushbu elektron pochta yoki telefon raqami allaqachon ro'yxatda mavjud.",
      });
    }

    const now = new Date().toISOString();
    const assignedMahalla = role === 'tuman_hokimi' ? 'Tuman hokimligi' : String(mahalla).trim();
    const ins = db
      .prepare(
        `INSERT INTO users (
          role, full_name, phone, email, password_hash, tuman, mahalla,
          is_super_admin, terms_accepted, terms_accepted_at, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?, ?)`
      )
      .run(
        role,
        String(fullName).trim(),
        phone,
        email,
        hashPassword(String(password)),
        String(tuman).trim(),
        assignedMahalla,
        now,
        req.user.id,
        now
      );

    const created = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(ins.lastInsertRowid));
    return res.status(201).json({ ok: true, hokim: serializeUser(created) });
  });

  // ---------- TERMS ACCEPTANCE LOGS ----------
  app.get('/api/terms-logs', requireAuth, (req, res) => {
    const isAdminOrTuman = ['super_admin', 'tuman_hokimi'].includes(req.user.role);
    const rows = isAdminOrTuman
      ? db
          .prepare(
            `SELECT t.*, u.full_name, u.phone, u.role
             FROM terms_acceptances t
             JOIN users u ON u.id = t.user_id
             ORDER BY t.id DESC LIMIT 100`
          )
          .all()
      : db
          .prepare(
            `SELECT t.*, u.full_name, u.phone, u.role
             FROM terms_acceptances t
             JOIN users u ON u.id = t.user_id
             WHERE t.user_id = ?
             ORDER BY t.id DESC`
          )
          .all(req.user.id);

    res.json({ logs: rows });
  });

  // Serve static website files
  app.use(express.static(publicDir));
  app.get(/^(?!\/api\/|\/uploads\/).*/, (_req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  return { app, db };
}
