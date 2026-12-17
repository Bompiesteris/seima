# Šeima

Bendra šeimos programėlė telefonui (iPhone ir Android): **darbai**, **pirkiniai** ir **planai**. Visi šeimos nariai mato vieni kitų įrašus akimirksniu.

- Įdiegiama į pradžios ekraną kaip programėlė (PWA), App Store ar Google Play nereikia.
- Duomenys laikomi nemokamoje Firebase Firestore duomenų bazėje.
- Programėlė įkeliama į GitHub Pages automatiškai, kai pakeitimai patenka į `main`.

Paleidimo ir diegimo instrukcija: [INSTRUKCIJA.md](INSTRUKCIJA.md).

## Kūrėjams

```bash
npm ci
npm run build   # paruošta programėlė atsiranda aplanke dist/
```

`src/firebase-config.js` – Firebase nustatymai (jei tušti, veikia DEMO režimas).
`firestore.rules` – duomenų bazės saugumo taisyklės.
