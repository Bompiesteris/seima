# Šeima: paleidimo instrukcija

Programėlė jau parašyta. Liko du dalykai:

| Kas | Kas daro | Laikas |
|---|---|---|
| 1. Sukurti nemokamą Firebase duomenų bazę (kad visi matytų tuos pačius įrašus) | **Tu** (kompiuteryje) | ~10 min. |
| 2. Įkelti programėlę į internetą (GitHub Pages, nemokamai) | **Claude** | automatiškai |
| 3. Įdiegti į 4 telefonus | Kiekvienas | ~2 min. |

```
  TU                      FIREBASE (Google)               GITHUB PAGES
  ──                      ─────────────────               ────────────
  1. Sukuri projektą ───▶ 🔥 duomenų bazė   ◀──── visi 4 telefonai rašo / skaito
  2. Nusiunti Claude                                     ▲
     „firebaseConfig“ ───▶ Claude įrašo ir ─────────▶ 🌐 https://bompiesteris.github.io/seima/
                           įkelia programėlę              │
                                                          ▼
                                      📱📱 iPhone (Safari)   📱📱 Android (Chrome)
                                      „Į pradžios ekraną“    „Įdiegti programą“
```

---

## 1 žingsnis: Firebase (daroma vieną kartą)

Geriausia daryti kompiuteryje, prisijungus prie Google paskyros.

### 1.1 Sukurk projektą
1. Atidaryk **https://console.firebase.google.com**
2. Spausk **„Create a project“** (arba „Sukurti projektą“)
3. Pavadinimas: `seima` → **Continue**
4. Google Analytics: **išjunk** (nereikia) → **Create project**

### 1.2 Įjunk anoniminį prisijungimą
Taip kiekvienam telefonui nereikės slaptažodžio.
1. Kairėje: **Build → Authentication** → **Get started**
2. Skirtukas **Sign-in method** → **Anonymous** → įjunk **Enable** → **Save**

### 1.3 Sukurk duomenų bazę
1. Kairėje: **Build → Firestore Database** → **Create database**
2. Vieta (location): **`eur3 (europe-west)`** arba **`europe-west3`** → **Next**
3. Pasirink **„Start in production mode“** → **Create**
4. Atsidarius bazei, viršuje paspausk skirtuką **Rules**
5. Ištrink viską, kas ten parašyta, ir įklijuok tekstą iš failo **`firestore.rules`** (jis žemiau):

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isMember(fid) {
      return request.auth != null &&
        exists(/databases/$(database)/documents/families/$(fid)/members/$(request.auth.uid));
    }
    match /families/{fid} {
      allow get, create: if request.auth != null;
      allow update: if isMember(fid);

      match /members/{uid} {
        allow read: if isMember(fid);
        allow create, update: if request.auth != null && request.auth.uid == uid;
        allow delete: if isMember(fid);
      }
      match /{col}/{id} {
        allow read, write: if col != 'members' && isMember(fid);
      }
    }
  }
}
```
6. Spausk **Publish**

Šios taisyklės reiškia: įrašus mato ir keičia **tik tie, kurie prisijungė su jūsų šeimos kodu**.

### 1.4 Užregistruok „Web app“ ir nukopijuok nustatymus
1. Kairėje viršuje ⚙️ → **Project settings**
2. Apačioje „Your apps“ → spausk piktogramą **`</>`** (Web)
3. App nickname: `seima` → **Register app** (Firebase Hosting **nežymėk**)
4. Pamatysi tokį tekstą. **Nukopijuok jį ir atsiųsk Claude:**

```js
const firebaseConfig = {
  apiKey: "AIza...",
  authDomain: "seima-xxxx.firebaseapp.com",
  projectId: "seima-xxxx",
  storageBucket: "seima-xxxx.firebasestorage.app",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abc123"
};
```

> Šie duomenys nėra slaptažodis. Jie visada matomi programėlės kode, o apsaugą užtikrina 1.3 žingsnio taisyklės.

---

## 2 žingsnis: įkėlimas į internetą (daro Claude)

Programėlė talpinama nemokamame **GitHub Pages** ir gaus adresą, pvz.:
**https://bompiesteris.github.io/seima/**

Kiekvieną kartą, kai programėlė atnaujinama, nauja versija telefonuose atsiranda pati.

---

## 3 žingsnis: įdiegimas telefonuose

### Pirmas žmogus (tu)
```
┌──────────────────────┐   ┌──────────────────────┐   ┌──────────────────────┐
│ Atidarai nuorodą     │ → │ „Sukurti šeimą“      │ → │ Gauni kodą           │
│                      │   │ Vardas: Tadas  🔵    │   │   ABCD-1234          │
│                      │   │                      │   │ [📤 Siųsti kvietimą] │
└──────────────────────┘   └──────────────────────┘   └──────────────────────┘
```
Paspaudus **„Siųsti kvietimą“**, nuorodą su kodu gali nusiųsti per Messenger, Viber ar SMS.

### Kiti šeimos nariai
Paspaudžia gautą nuorodą. Kodas jau būna įrašytas, belieka įvesti savo vardą, pasirinkti spalvą ir paspausti **Prisijungti**.

### 🍎 iPhone: į pradžios ekraną
```
 1. Nuorodą atidaryti SAFARI          2. Apačioje „Bendrinti“ ⬆️
    (ne Messenger viduje!)
 ┌───────────────────────┐            ┌───────────────────────┐
 │  …programėlė…         │            │  Kopijuoti            │
 │                       │            │  Į skaitinių sąrašą   │
 │ ◀  ▶   ⬆️   📖   ⧉   │            │ ➕ Į pradžios ekraną  │ ← 3.
 └───────────────────────┘            └───────────────────────┘
 4. „Pridėti“ → ekrane atsiranda 🏠 „Šeima“
```
Svarbu: jei nuoroda atsidarė Messenger ar Viber viduje, paspausk **„Atidaryti Safari“** (⋯ arba kompaso piktograma).

### 🤖 Android: į pradžios ekraną
```
 1. Nuorodą atidaryti CHROME
 2. Programėlė pati pasiūlys „📲 Įdiegti“ → spausk
    (arba ⋮ viršuje dešinėje → „Įdiegti programą“ / „Pridėti prie pagrindinio ekrano“)
 3. Ekrane atsiranda 🏠 „Šeima“
```

Po to programėlė atsidaro kaip įprasta programa: per visą ekraną, be naršyklės juostų.

---

## Dažni klausimai

**Ar reikia interneto?** Programėlė atsidaro ir be jo, o įrašai, padaryti be interneto, išsiunčiami, kai ryšys atsiranda.

**Pametiau telefoną / ištryniau programėlę?** Atsidaryk nuorodą iš naujo, spausk „Prisijungti su kodu“ ir įvesk šeimos kodą. Visi įrašai išliks.

**Kur rasti šeimos kodą?** Paspausk savo spalvotą apskritimą viršuje dešinėje.

**Ar tai kainuoja?** Ne. Firebase nemokamas planas leidžia 50 000 skaitymų per dieną, o šeimai iš 4 žmonių užtenka su dideliu atsargos rezervu. GitHub Pages taip pat nemokamas.
