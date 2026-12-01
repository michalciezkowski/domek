// Czyste funkcje pomocnicze dla modułu Jedzenie (przepisy, plan tygodnia, Open Food Facts).

function fmtDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Zwraca poniedziałek (YYYY-MM-DD) tygodnia, w którym wypada podana data (niedziela = koniec bieżącego tygodnia).
export function mondayOfWeek(ymd: string): string {
  const d = new Date(ymd + "T12:00:00");
  const dow = d.getDay(); // 0 = Nd, 1 = Pn, ..., 6 = Sb
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  d.setDate(d.getDate() + diffToMonday);
  return fmtDate(d);
}

export function kcalPerServing(totalKcal: number | null | undefined, servings: number): number | null {
  if (typeof totalKcal !== "number" || !isFinite(totalKcal) || totalKcal <= 0) return null;
  const s = servings > 0 ? servings : 1;
  return Math.round(totalKcal / s);
}

// Wyciąga kcal / 100g z obiektu nutriments zwracanego przez Open Food Facts.
export function extractKcalPer100g(nutriments: Record<string, unknown> | undefined | null): number | null {
  if (!nutriments) return null;
  const direct = Number(nutriments["energy-kcal_100g"] ?? nutriments["energy-kcal"]);
  if (isFinite(direct) && direct > 0) return Math.round(direct);
  const kj = Number(nutriments["energy-kj_100g"] ?? nutriments["energy_100g"]);
  if (isFinite(kj) && kj > 0) return Math.round(kj / 4.184);
  return null;
}

// Rozbija linię składnika (np. "Makaron penne — 400 g") na czystą nazwę do kategoryzacji i etykietę na listę zakupów.
export function parseIngredientLine(line: string): { baseName: string; shopLabel: string } {
  const trimmed = line.trim().replace(/^[-•*]\s*/, "");
  if (!trimmed) return { baseName: "", shopLabel: "" };
  const match = trimmed.match(/^(.+?)\s*(?:—|–|\s-\s|:)\s*(.+)$/);
  if (!match) {
    return { baseName: trimmed.toLowerCase(), shopLabel: trimmed };
  }
  const name = match[1].trim();
  const amount = match[2].trim();
  return {
    baseName: name.toLowerCase(),
    shopLabel: amount ? `${name} (${amount})` : name,
  };
}
