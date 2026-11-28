# Toshkent360 — "Har bir muammo e'tiborda."

Mahalla va shahar jamoat muammolarini hal qilish, hokimlar faoliyatini nazorat qilish va bajarilgan ishlarni aholi tomonidan tasdiqlash platformasi (Veb-portal + Android ilova).

## Tuzilishi

- `server/` — Node.js + Express + `node:sqlite` backend API, fayl yuklash (`multer`), SMS OTP tekshiruvi, foydalanish shartlari auditi
- `public/` — O'zbek tilidagi (lotin yozuvi) rasmiy davlat uslubidagi veb-sayt va Toshkent xaritasi
- `android/` — Kotlin + Jetpack Compose + Material 3 asosidagi Android mobil ilova loyihasi
- `tests/` — Avtomatlashtirilgan API va biznes-mantiq testlari

## Ishga tushirish (Web + Backend)

```bash
npm install
npm start
```

Brauzerda oching: `http://localhost:3000`

Testlarni ishga tushirish:

```bash
npm test
```

## Android ilovani ochish

1. `android/` papkasini **Android Studio** da oching.
2. Emulyator uchun API manzili `http://10.0.2.2:3000` etib sozlangan (`android/app/build.gradle.kts`).
3. Gradle sinxronlashdan so'ng Run tugmasini bosing.

## Tizimga kirish ma'lumotlari (Demo)

- **Bosh nazoratchi / Tuman nazorati (Hokim qo'shish huquqiga ega hisob):**
  - Pochta: `notmeme1704@gmail.com`
  - Parol: `12345678` (telefon raqamisiz avtomatik kiradi)
- **Mahalla hokimi (tezkor kirish):**
  - Pochta: `abcdef123@gmail.com`
  - Parol: `12345678` (telefon raqamisiz avtomatik kiradi)
- **Tuman hokimi (Chilonzor tumani):**
  - Pochta: `chilonzor.tuman@shaharnazorati.uz` | Parol: `Hokim2026!` | Tel: `+998901112233`
- **Mahalla hokimi (Chilonzor-1 MFY):**
  - Pochta: `chilonzor1@shaharnazorati.uz` | Parol: `Mahalla2026!` | Tel: `+998902223344`
- **Aholi (Fuqaro):**
  - Kirish sahifasidan istalgan telefon raqami (`+998...`), SMS kod, pochta, mahalla va majburiy shartlarga rozilik orqali kiradi. (SMS kod server konsolida `[OTP] ...` ko'rinishida chiqadi; real SMS uchun Firebase Auth yoki Eskiz.uz ulash mumkin.)

## Mustaqil hosting va Hakaton taqdimoti uchun qo'llanma

### 1-variant: Render.com orqali bepul internetga chiqarish (eng oson)
1. Loyihani GitHub'ga yuklang (`git add . && git commit -m "init" && git push`).
2. [Render.com](https://render.com) saytida **New + -> Web Service** tugmasini bosing va GitHub repozitoriyani tanlang (`render.yaml` tayyor!).
3. Sozlamalar:
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Environment Variable**: `SHAHAR_SECRET` (ixtiyoriy maxfiy so'z)
4. Deploy tugagach, Render sizga `https://shahar-nazorati.onrender.com` kabi doimiy havola beradi.

### 2-variant: Taqdimotda `localhost` ni ishga tushirish (eng tez usul)
Hakaton taqdimotida kompyuterning o'zida `localhost` yaratish uchun:
1. Loyiha papkasida terminal (PowerShell yoki VS Code terminal) oching:
   `cd "d:\GitHub\Hackathon redmichilar"`
2. Agar birinchi marta bo'lsa, kutubxonalarni o'rnating: `npm install`
3. Serverni yoqing: `npm start`
4. Brauzerda (Chrome/Edge) **`http://localhost:3000`** manzilini oching — sayt darhol ishlaydi!
5. *(Ixtiyoriy)* Telefon yoki boshqa noutbukdan ham ochish uchun:
   - Bir xil Wi-Fi da bo'lsangiz: terminalda `ipconfig` yozib IPv4 manzilni ko'ring va `http://192.168.x.x:3000` orqali kiring.
   - Yoki ikkinchi terminalda `ngrok http 3000` yozib, tayyor `https://....ngrok-free.app` havolasini oling.

### 3-variant: Demo SMS tasdiqlash
Hozirgi versiyada SMS kod so'ralganda (`SMS kod yuborish`) ekranda **"Demo kod: 123456"** ko'rinishida chiqadi va taqdimotda bemalol tekshirish mumkin. Real SMS uchun [Eskiz.uz](https://eskiz.uz) yoki Firebase Auth ulash mumkin.
