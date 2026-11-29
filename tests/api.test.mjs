import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { sendSmsOtp, SmsConfigError } from '../server/sms.js';

function createTestEnv({ smsSender } = {}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shahar-nazorati-test-'));
  const dbPath = path.join(tmpDir, 'test.db');
  const uploadsDir = path.join(tmpDir, 'uploads');
  const sentSms = [];
  const defaultMockSender = async (phone, code) => {
    sentSms.push({ phone, code });
    return { provider: 'mysms.uz', messageId: `mock-${sentSms.length}` };
  };
  const { app, db } = createApp({
    dbPath,
    uploadsDir,
    smsSender: smsSender || defaultMockSender,
  });
  return { app, db, tmpDir, sentSms };
}

async function startServer(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test('Toshkent360 end-to-end API, auth, T&C, multi-media, verification, and monitoring', async () => {
  const { app, db, tmpDir, sentSms } = createTestEnv();
  const { server, baseUrl } = await startServer(app);

  try {
    // 1. Meta & Stats (all 11 Tashkent districts)
    const metaRes = await fetch(`${baseUrl}/api/meta`);
    assert.equal(metaRes.status, 200);
    const meta = await metaRes.json();
    assert.equal(meta.appName, 'Toshkent360');
    assert.equal(meta.slogan, "Har bir muammo e'tiborda.");
    assert.equal(meta.fineAmountUzs, 500000);
    assert.equal(meta.districts.length, 11);

    // 2. Three official email+password logins (no SMS required)
    const badAdminRes = await fetch(`${baseUrl}/api/auth/hokim/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'notmeme1704@gmail.com', password: 'wrongpassword' }),
    });
    assert.equal(badAdminRes.status, 401);

    const adminLoginRes = await fetch(`${baseUrl}/api/auth/hokim/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'notmeme1704@gmail.com', password: 'Toshkent2026!' }),
    });
    assert.equal(adminLoginRes.status, 200);
    const adminData = await adminLoginRes.json();
    assert.equal(adminData.user.isSuperAdmin, true);
    const adminToken = adminData.token;

    const tumanLoginRes = await fetch(`${baseUrl}/api/auth/hokim/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'chilonzor.nazorat@toshkent360.uz', password: 'Chilonzor2026!' }),
    });
    assert.equal(tumanLoginRes.status, 200);
    const tumanData = await tumanLoginRes.json();
    const tumanToken = tumanData.token;

    const mfyLoginRes = await fetch(`${baseUrl}/api/auth/hokim/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'chilonzor1.mfy@toshkent360.uz', password: 'Mahalla2026!' }),
    });
    assert.equal(mfyLoginRes.status, 200);
    const mfyData = await mfyLoginRes.json();
    const mfyToken = mfyData.token;

    // Role-scoped effectiveness graph:
    // Mahalla sees ONLY its own mahalla; Tuman sees ALL mahallas in tuman
    const mfyEffRes = await fetch(`${baseUrl}/api/effectiveness`, {
      headers: { Authorization: `Bearer ${mfyToken}` },
    });
    assert.equal(mfyEffRes.status, 200);
    const mfyEff = await mfyEffRes.json();
    assert.equal(mfyEff.scope, 'mahalla');
    assert.equal(mfyEff.items.length, 1);
    assert.equal(mfyEff.items[0].mahalla, 'Chilonzor-1 MFY');

    const tumanEffRes = await fetch(`${baseUrl}/api/effectiveness`, {
      headers: { Authorization: `Bearer ${tumanToken}` },
    });
    assert.equal(tumanEffRes.status, 200);
    const tumanEff = await tumanEffRes.json();
    assert.equal(tumanEff.scope, 'tuman');
    assert.ok(tumanEff.items.length >= 1);

    // 3. Unknown staff cannot log in or self-register
    const unknownHokimRes = await fetch(`${baseUrl}/api/auth/hokim/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'hacker@mail.uz',
        password: '12345678',
      }),
    });
    assert.equal(unknownHokimRes.status, 401);

    // 4. Root Admin adds a new MFY Raisi
    const addHokimRes = await fetch(`${baseUrl}/api/admin/hokims`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        role: 'mahalla_hokimi',
        fullName: 'Yangi Mahalla Raisi',
        email: 'novza.hokim@shaharnazorati.uz',
        phone: '+998909998877',
        password: 'SecretPassword1',
        tuman: 'Chilonzor tumani',
        mahalla: 'Novza MFY',
      }),
    });
    assert.equal(addHokimRes.status, 201);

    // 5. New MFY Raisi logs in WITH email + password (no SMS needed)
    const hokimLoginRes = await fetch(`${baseUrl}/api/auth/hokim/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'novza.hokim@shaharnazorati.uz',
        password: 'SecretPassword1',
      }),
    });
    assert.equal(hokimLoginRes.status, 200);
    const hokimData = await hokimLoginRes.json();
    const hokimToken = hokimData.token;

    // 6. Mahalla Hokimi CANNOT add another hokim (only notmeme1704@gmail.com can)
    const forbiddenAddRes = await fetch(`${baseUrl}/api/admin/hokims`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${hokimToken}`,
      },
      body: JSON.stringify({
        role: 'mahalla_hokimi',
        fullName: 'Ruxsatsiz Hokim',
        email: 'unauth@mail.uz',
        phone: '+998901110000',
        password: 'Password123',
        tuman: 'Chilonzor tumani',
        mahalla: 'Lutfiy MFY',
      }),
    });
    assert.equal(forbiddenAddRes.status, 403);

    // 7. Aholi OTP + Login (rejects without terms, succeeds with terms)
    const aholiOtpRes = await fetch(`${baseUrl}/api/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'aholi', phone: '+998911234567' }),
    });
    assert.equal(aholiOtpRes.status, 200);
    const aholiOtp = await aholiOtpRes.json();
    assert.equal(aholiOtp.demoCode, undefined);
    const aholiSms = sentSms.filter((s) => s.phone === '+998911234567').at(-1);
    assert.ok(aholiSms && /^\d{6}$/.test(aholiSms.code));

    // Resend cooldown (60s) must block immediate second request
    const cooldownRes = await fetch(`${baseUrl}/api/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'aholi', phone: '+998911234567' }),
    });
    assert.equal(cooldownRes.status, 429);

    const aholiNoTerms = await fetch(`${baseUrl}/api/auth/aholi/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Dilmurod Rustamov',
        email: 'dilmurod@mail.uz',
        phone: '+998911234567',
        code: aholiSms.code,
        tuman: 'Chilonzor tumani',
        mahalla: 'Novza MFY',
        termsAccepted: false,
      }),
    });
    assert.equal(aholiNoTerms.status, 400);

    // Wrong OTP must be rejected
    const wrongOtpRes = await fetch(`${baseUrl}/api/auth/aholi/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Dilmurod Rustamov',
        email: 'dilmurod@mail.uz',
        phone: '+998911234567',
        code: '000000',
        tuman: 'Chilonzor tumani',
        mahalla: 'Novza MFY',
        termsAccepted: true,
      }),
    });
    assert.equal(wrongOtpRes.status, 401);

    const aholiLoginRes = await fetch(`${baseUrl}/api/auth/aholi/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Dilmurod Rustamov',
        email: 'dilmurod@mail.uz',
        phone: '+998911234567',
        code: aholiSms.code,
        tuman: 'Chilonzor tumani',
        mahalla: 'Novza MFY',
        termsAccepted: true,
      }),
    });
    assert.equal(aholiLoginRes.status, 200);
    const aholiData = await aholiLoginRes.json();
    assert.equal(aholiData.user.phoneVerified, true);
    assert.ok(aholiData.user.phoneVerifiedAt);
    const aholiToken = aholiData.token;

    // 8. Report submission WITHOUT T&C checkbox must be rejected
    const fakePhoto = new Blob([Buffer.alloc(1024, 0xff)], { type: 'image/jpeg' });
    const fakeVideo = new Blob([Buffer.alloc(2048, 0xaa)], { type: 'video/mp4' });

    const fdNoTerms = new FormData();
    fdNoTerms.append('title', "Novza ko'chasidagi yoritish muammosi");
    fdNoTerms.append('category', "Ko'cha yoritilishi");
    fdNoTerms.append('description', "Kechqurunlari chiroqlar umuman yonmayapti, yo'l qorong'i.");
    fdNoTerms.append('tuman', 'Chilonzor tumani');
    fdNoTerms.append('mahalla', 'Novza MFY');
    fdNoTerms.append('addressDetail', "Novza ko'chasi, 4-uy");
    fdNoTerms.append('latitude', '41.2891');
    fdNoTerms.append('longitude', '69.2221');
    fdNoTerms.append('isPublicProblem', 'true');
    fdNoTerms.append('termsAccepted', 'false');
    fdNoTerms.append('media', fakePhoto, 'photo1.jpg');

    const noTermsRepRes = await fetch(`${baseUrl}/api/reports`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${aholiToken}` },
      body: fdNoTerms,
    });
    assert.equal(noTermsRepRes.status, 400);
    const noTermsBody = await noTermsRepRes.json();
    assert.equal(noTermsBody.error, 'Davom etish uchun foydalanish shartlariga rozilik bildirishingiz kerak.');

    // 9. Report submission WITH T&C + multiple media (photo + video) succeeds & records DB timestamp
    const fdValid = new FormData();
    fdValid.append('title', "Novza ko'chasidagi yoritish muammosi");
    fdValid.append('category', "Ko'cha yoritilishi");
    fdValid.append('description', "Kechqurunlari chiroqlar umuman yonmayapti, yo'l qorong'i va xavfli.");
    fdValid.append('tuman', 'Chilonzor tumani');
    fdValid.append('mahalla', 'Novza MFY');
    fdValid.append('addressDetail', "Novza ko'chasi, 4-uy");
    fdValid.append('latitude', '41.2891');
    fdValid.append('longitude', '69.2221');
    fdValid.append('isPublicProblem', 'true');
    fdValid.append('termsAccepted', 'true');
    fdValid.append('media', fakePhoto, 'photo1.jpg');
    fdValid.append('media', fakeVideo, 'clip1.mp4');

    const validRepRes = await fetch(`${baseUrl}/api/reports`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${aholiToken}` },
      body: fdValid,
    });
    assert.equal(validRepRes.status, 201);
    const createdRep = (await validRepRes.json()).report;
    assert.equal(createdRep.media.length, 2);
    assert.equal(createdRep.termsAccepted, true);
    assert.ok(createdRep.termsAcceptedAt);

    // Check DB terms_acceptances table recorded both login & report_submission
    const termsRows = db
      .prepare('SELECT context, accepted_at FROM terms_acceptances WHERE user_id = ?')
      .all(aholiData.user.id);
    assert.equal(termsRows.length, 2);

    // 10. Public viewer does NOT see phone number; Hokim DOES see phone number
    const publicList = await (await fetch(`${baseUrl}/api/reports`)).json();
    const pubItem = publicList.reports.find((r) => r.id === createdRep.id);
    assert.equal(pubItem.reporterPhone, null);

    const hokimList = await (
      await fetch(`${baseUrl}/api/reports`, { headers: { Authorization: `Bearer ${hokimToken}` } })
    ).json();
    const hokimItem = hokimList.reports.find((r) => r.id === createdRep.id);
    assert.equal(hokimItem.reporterPhone, '+998911234567');

    // 11. Hokim marks solved -> Aholi verifies -> Tuman Hokimi monitors
    const solveFd = new FormData();
    solveFd.append('action', 'mark_solved');
    solveFd.append('note', "Yoritish ustunlari almashtirildi.");
    const solveRes = await fetch(`${baseUrl}/api/reports/${createdRep.id}/hokim-action`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${hokimToken}` },
      body: solveFd,
    });
    assert.equal(solveRes.status, 200);
    assert.equal((await solveRes.json()).report.status, 'aholi_tasdigi_kutilmoqda');

    const verifyFd = new FormData();
    verifyFd.append('decision', 'approve');
    verifyFd.append('note', 'Tasdiqlayman, chiroqlar yondi.');
    const verifyRes = await fetch(`${baseUrl}/api/reports/${createdRep.id}/resident-verify`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${aholiToken}` },
      body: verifyFd,
    });
    assert.equal(verifyRes.status, 200);
    assert.equal((await verifyRes.json()).report.status, 'hal_qilindi');

    // 12. Tuman Mas'ul Vakili login (no SMS) + monitoring
    const tumanLogin = await (
      await fetch(`${baseUrl}/api/auth/hokim/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'chilonzor.nazorat@toshkent360.uz',
          password: 'Chilonzor2026!',
        }),
      })
    ).json();
    const monRes = await fetch(`${baseUrl}/api/tuman/monitoring`, {
      headers: { Authorization: `Bearer ${tumanLogin.token}` },
    });
    assert.equal(monRes.status, 200);
    const monData = await monRes.json();
    const novzaRow = monData.mahallaHokimlari.find((h) => h.mahalla === 'Novza MFY');
    assert.ok(novzaRow);
    assert.equal(novzaRow.verifiedResolved, 1);

    // 13. MFY Raisi login (chilonzor1.mfy@toshkent360.uz / Mahalla2026! without SMS)
    const mahAutoRes = await fetch(`${baseUrl}/api/auth/hokim/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'chilonzor1.mfy@toshkent360.uz', password: 'Mahalla2026!' }),
    });
    assert.equal(mahAutoRes.status, 200);
    const mahAutoData = await mahAutoRes.json();
    assert.equal(mahAutoData.user.role, 'mahalla_hokimi');

    // 14. Owner aholi can delete their own report, other non-admin users cannot
    const forbiddenDelRes = await fetch(`${baseUrl}/api/reports/${createdRep.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${hokimToken}` },
    });
    assert.equal(forbiddenDelRes.status, 403);

    const ownerDelRes = await fetch(`${baseUrl}/api/reports/${createdRep.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${aholiToken}` },
    });
    assert.equal(ownerDelRes.status, 200);
  } finally {
    server.close();
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('MySMS.uz fails explicitly without MYSMS_API_KEY and never simulates delivery', async () => {
  const prevKey = process.env.MYSMS_API_KEY;
  delete process.env.MYSMS_API_KEY;
  try {
    await assert.rejects(
      () => sendSmsOtp('+998901234567', '123456'),
      (err) => err instanceof SmsConfigError
    );
  } finally {
    if (prevKey !== undefined) process.env.MYSMS_API_KEY = prevKey;
  }
});
