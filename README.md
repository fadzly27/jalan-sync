# Jalan Sync — App Travel Multi-User (Sign in with Google)

Berasaskan reka bentuk asal **Jalan** (iOS-native, tema pink `#C81E63`, 5 tab bawah), kini dengan **Sign in with Google** dan **Real-time Sync (Firebase Firestore)**.

## Ciri Utama
- **Sign in with Google** (dengan sokongan automatik fallback redirect untuk Safari iOS PWA).
- **Kongsi App vs Kongsi Trip:**
  - Butang **Share App** berkongsi pautan utama app sahaja (orang lain boleh cipta trip sendiri tanpa nampak trip anda).
  - Butang **Invite** dalam trip berkongsi **Kod Trip** atau **Link Jemputan (`?join=KOD`)** supaya kawan terus menyertai trip tersebut.
  - Host boleh **Lock Invite Code** bila semua ahli sudah masuk.
- **Data Peribadi Terkunci (`firestore.rules`):** *My spending* dan *My Bag* disimpan di bawah sub-dokumen `/trips/{tripId}/private/{userId}` yang hanya boleh dibaca/ditulis oleh akaun Google pemiliknya sahaja.
- **Itinerary Bersama, Group Fund & Auto-Settle Hutang** (siap butang salin ringkasan ke WhatsApp).

---

## Cara Aktifkan Firebase + Sign in with Google (3 Minit)

1. Buka [Firebase Console](https://console.firebase.google.com/) → tekan **Create a project** (contoh: `jalan-sync`).
2. Di menu kiri, buka **Authentication → Sign-in method** → aktifkan **Google** → Save.
   - Di tab **Settings → Authorized domains**, tambah domain GitHub Pages anda (contoh: `fadzly27.github.io`).
3. Di menu kiri, buka **Firestore Database → Create database** → pilih rantau terdekat (contoh: `asia-southeast1`) → pilih **Production mode**.
   - Buka tab **Rules**, tampal isi fail `firestore.rules` daripada projek ini → tekan **Publish**.
4. Di **Project Settings (ikon gear) → Your apps → Web (`</>`)** → daftar app dan salin 6 nilai `firebaseConfig`.
5. Salin `.env.example` kepada `.env` dan isi 6 nilai tersebut:
   ```env
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_STORAGE_BUCKET=...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   ```
6. Jalankan di PC untuk uji:
   ```powershell
   npm.cmd run dev
   ```
7. Untuk bina fail production (`dist/`) dan upload ke GitHub Pages / Vercel:
   ```powershell
   npm.cmd run build
   ```
8. Di iPhone, buka pautan app dalam **Safari → Share → Add to Home Screen**.
