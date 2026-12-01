# Domek (v1.0)

Lekka aplikacja PWA do domowej logistyki (Android / Web): **Dziś · Zakupy · Zadania · Kalendarz i Terminy · Jedzenie (Plan i Przepisy) · Notatki**.
Zaprojektowana pod darmowy plan **Firebase Spark (0 zł)** oraz harmonogram w **GitHub Actions**.

## Funkcje
- **Dziś:** poranny pulpit łączący dzisiejsze i jutrzejsze wydarzenia z Kalendarza Google, zaplanowany obiad dnia, zbliżające się terminy dokumentów/umów (`≤ 30 dni`), Twoje zadania oraz skrót do niekupionych zakupów.
- **Zakupy:** dodawanie wielu pozycji naraz, automatyczna kategoryzacja polskich nazw produktów, zapamiętywanie ręcznych korekt kategorii, działanie offline w sklepie oraz powiększony *Tryb sklepu*.
- **Zadania:** przypisanie do domownika, terminy, powtarzanie cykliczne bez dryfu końca miesiąca; zamknąć zadanie może osoba przypisana, a usunąć jego autor.
- **Kalendarz i Terminy:**
  - *Wydarzenia:* 35-dniowa agenda synchronizowana z Kalendarza Google przez konto usługi (bez wygasających co godzinę tokenów OAuth na telefonach).
  - *Terminy:* ważne daty bez przechowywania plików (przeglądy aut, polisy OC/AC, dokumenty, umowy) z szybkim przedłużeniem `+1 rok` i powiadomieniami push na 14 oraz 3 dni przed wygaśnięciem.
- **Jedzenie:** tygodniowy plan obiadów (Pn–Nd), baza przepisów z kalkulatorem kalorii z polskiej bazy **Open Food Facts** (`kcal` całego dania i porcji) oraz eksport wybranych składników prosto na listę zakupów.
- **Notatki:** wspólna tablica informacyjna domu z przypinaniem ważnych wpisów i wyszukiwarką.
- **Powiadomienia Web Push + Cron:** własny Service Worker (`pwa/sw.ts`) + skrypt `scripts/reminders.mjs` uruchamiany co ~10 min w GitHub Actions (cisza nocna 22:00–07:00 Europe/Warsaw, automatyczne porządki starych wpisów).
- **Kopia zapasowa:** eksport wszystkich kolekcji domu do czytelnego pliku `domek-backup-RRRR-MM-DD.json` w Ustawieniach właściciela.

## Uruchomienie lokalne i testy
```bash
npm install
cp .env.example .env   # uzupełnij konfigurację Firebase Web SDK + VITE_FIREBASE_VAPID_KEY
npm test               # testy jednostkowe (Node.js native test runner)
npm run dev            # http://localhost:5173
```

## Wdrożenie
```bash
npm run deploy         # tsc + vite build + firebase deploy (reguły Firestore + Hosting)
```

## Prywatność (publiczne repozytorium)
- W repozytorium nie ma pliku `.env`, kluczy prywatnych, adresów e-mail domowników ani identyfikatorów prywatnych kalendarzy.
- Lista domowników (`members/{email}`), tokeny urządzeń (`devices/{email}`) i konfiguracja kalendarzy (`settings/calendar`) znajdują się wyłącznie w Firestore i są chronione regułami `firestore.rules`.
- Klucz konta usługi (`FIREBASE_SERVICE_ACCOUNT`) dla harmonogramu powiadomień i synchronizacji kalendarza przechowywany jest wyłącznie w zaszyfrowanym GitHub Actions Secrets.
