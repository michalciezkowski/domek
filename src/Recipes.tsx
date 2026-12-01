import { FormEvent, useEffect, useState } from "react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "./firebase";
import { useCollection } from "./data";
import { email, useSession } from "./session";
import { canDeleteTask } from "./taskRules";
import { catKey, guess } from "./categories";
import { extractKcalPer100g, kcalPerServing, parseIngredientLine } from "./foodUtils";

export type Recipe = {
  title: string;
  servings: number;
  totalKcal: number | null;
  ingredients: string[];
  steps: string;
  createdBy?: string;
};

type ShopItem = { name: string; done: boolean };
type OffHit = { code: string; name: string; brand: string; kcal100: number };

export default function Recipes() {
  const s = useSession();
  const recipes = useCollection<Recipe>("recipes");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [shopRecipeId, setShopRecipeId] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [servings, setServings] = useState("4");
  const [totalKcal, setTotalKcal] = useState("");
  const [ingText, setIngText] = useState("");
  const [steps, setSteps] = useState("");

  if (s.status !== "member") return null;
  const myId = email(s.user);

  function resetForm() {
    setTitle("");
    setServings("4");
    setTotalKcal("");
    setIngText("");
    setSteps("");
    setEditId(null);
    setOpen(false);
  }

  function startEdit(r: Recipe & { id: string }) {
    setEditId(r.id);
    setTitle(r.title);
    setServings(String(r.servings || 4));
    setTotalKcal(r.totalKcal ? String(r.totalKcal) : "");
    setIngText((r.ingredients ?? []).join("\n"));
    setSteps(r.steps || "");
    setOpen(true);
  }

  function save(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const srv = Math.max(1, Math.round(Number(servings) || 1));
    const kcalNum = Math.round(Number(totalKcal) || 0);
    const ingredients = ingText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);

    const payload = {
      title: title.trim(),
      servings: srv,
      totalKcal: kcalNum > 0 ? kcalNum : null,
      ingredients,
      steps: steps.trim(),
      updatedAt: serverTimestamp(),
    };

    if (editId) {
      updateDoc(doc(db, "recipes", editId), payload)
        .catch((err) => console.warn("Edycja przepisu:", err.code));
    } else {
      addDoc(collection(db, "recipes"), {
        ...payload,
        createdBy: myId,
        createdAt: serverTimestamp(),
      }).catch((err) => console.warn("Zapis przepisu:", err.code));
    }
    resetForm();
  }

  function remove(r: Recipe & { id: string }) {
    if (!canDeleteTask(r, myId) || !confirm(`Usunąć przepis „${r.title}”?`)) return;
    deleteDoc(doc(db, "recipes", r.id));
  }

  const previewPerServing = kcalPerServing(Number(totalKcal) || null, Math.max(1, Number(servings) || 1));
  const q = search.trim().toLowerCase();
  const sorted = recipes
    .filter((r) => !q || r.title.toLowerCase().includes(q) || (r.ingredients ?? []).some((i) => i.toLowerCase().includes(q)))
    .sort((a, b) => a.title.localeCompare(b.title, "pl"));

  return (
    <>
      {open ? (
        <form onSubmit={save} className="form card">
          <input
            autoFocus
            placeholder="Nazwa dania (np. Spaghetti Bolognese)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <div className="row-2col">
            <label className="field-lbl">
              <span>Liczba porcji</span>
              <input
                type="number"
                min={1}
                max={30}
                value={servings}
                onChange={(e) => setServings(e.target.value)}
              />
            </label>
            <label className="field-lbl">
              <span>
                Kalorie całego dania {previewPerServing ? `(~${previewPerServing}/porcję)` : ""}
              </span>
              <input
                type="number"
                min={0}
                placeholder="np. 2200"
                value={totalKcal}
                onChange={(e) => setTotalKcal(e.target.value)}
              />
            </label>
          </div>

          <OffCalculator
            onAddIngredientKcal={(line, addedKcal) => {
              setTotalKcal((prev) => String((Math.round(Number(prev) || 0)) + addedKcal));
              setIngText((prev) => (prev.trim() ? `${prev.trim()}\n${line}` : line));
            }}
          />

          <textarea
            rows={5}
            placeholder={"Składniki (po jednym w linii, np.):\nMakaron spaghetti — 400 g\nMięso mielone — 500 g\nPassata pomidorowa — 500 g"}
            value={ingText}
            onChange={(e) => setIngText(e.target.value)}
          />
          <textarea
            rows={4}
            placeholder="Sposób przygotowania (opcjonalnie)…"
            value={steps}
            onChange={(e) => setSteps(e.target.value)}
          />
          <button className="btn primary">{editId ? "Zapisz zmiany" : "Dodaj przepis"}</button>
          <button type="button" className="btn" onClick={resetForm}>Anuluj</button>
        </form>
      ) : (
        <button className="btn primary wide" onClick={() => setOpen(true)}>Nowy przepis</button>
      )}

      {recipes.length >= 3 && (
        <input
          className="search-input"
          placeholder="Szukaj przepisu lub składnika…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Szukaj przepisu"
        />
      )}

      {sorted.length === 0 ? (
        <p className="empty">
          {recipes.length === 0
            ? "Brak zapisanych przepisów. Dodaj ulubione obiady rodziny."
            : "Brak przepisów pasujących do wyszukiwania."}
        </p>
      ) : (
        <div className="notes-grid">
          {sorted.map((r) => {
            const perSrv = kcalPerServing(r.totalKcal, r.servings);
            const isExp = expandedId === r.id;
            const isShop = shopRecipeId === r.id;
            const canDel = canDeleteTask(r, myId);
            return (
              <article key={r.id} className="note-card">
                <div className="note-head">
                  <button
                    type="button"
                    className="recipe-toggle"
                    aria-expanded={isExp}
                    onClick={() => setExpandedId(isExp ? null : r.id)}
                  >
                    <span className="dl-title">{r.title}</span>
                    <small>
                      {[
                        `${r.servings || 1} porcji`,
                        perSrv ? `~${perSrv} kcal / porcję (${r.totalKcal} kcal całość)` : "",
                        r.ingredients?.length ? `${r.ingredients.length} skł.` : "",
                      ].filter(Boolean).join(" · ")}
                    </small>
                  </button>
                  <div className="dl-actions">
                    <button type="button" className="btn small" onClick={() => startEdit(r)}>
                      Edytuj
                    </button>
                    {canDel && (
                      <button type="button" className="btn small" aria-label={`Usuń ${r.title}`} onClick={() => remove(r)}>
                        ×
                      </button>
                    )}
                  </div>
                </div>

                {isExp && (
                  <div className="recipe-details">
                    {r.ingredients?.length > 0 && (
                      <>
                        <ul className="ing-list">
                          {r.ingredients.map((ing, idx) => <li key={idx}>{ing}</li>)}
                        </ul>
                        {isShop ? (
                          <IngredientsToShopping
                            ingredients={r.ingredients}
                            onDone={() => setShopRecipeId(null)}
                          />
                        ) : (
                          <button type="button" className="btn small" onClick={() => setShopRecipeId(r.id)}>
                            Składniki → Na zakupy
                          </button>
                        )}
                      </>
                    )}
                    {r.steps && <p className="note-body">{r.steps}</p>}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

function OffCalculator({ onAddIngredientKcal }: { onAddIngredientKcal: (line: string, kcal: number) => void }) {
  const [open, setOpen] = useState(false);
  const [queryText, setQueryText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [hits, setHits] = useState<OffHit[]>([]);
  const [picked, setPicked] = useState<OffHit | null>(null);
  const [grams, setGrams] = useState("100");

  async function searchOff() {
    const q = queryText.trim();
    if (!q) return;
    setBusy(true);
    setErr("");
    setPicked(null);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const url = `https://pl.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=10&fields=code,product_name,product_name_pl,brands,nutriments`;
      const res = await fetch(url, { signal: ctrl.signal });
      const data = await res.json();
      const out: OffHit[] = [];
      for (const p of data.products ?? []) {
        const kcal100 = extractKcalPer100g(p.nutriments);
        const name = String(p.product_name_pl || p.product_name || "").trim();
        if (!name || kcal100 === null) continue;
        out.push({
          code: String(p.code || out.length),
          name,
          brand: String(p.brands || "").split(",")[0].trim(),
          kcal100,
        });
      }
      setHits(out);
      if (out.length === 0) setErr("Brak produktów z podanymi kaloriami dla tego zapytania.");
    } catch {
      setErr("Nie udało się połączyć z Open Food Facts. Możesz wpisać kcal ręcznie.");
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  }

  function confirmPick() {
    if (!picked) return;
    const g = Math.max(1, Math.round(Number(grams) || 100));
    const kcal = Math.round((picked.kcal100 * g) / 100);
    onAddIngredientKcal(`${picked.name} — ${g} g`, kcal);
    setPicked(null);
    setHits([]);
    setQueryText("");
    setGrams("100");
  }

  if (!open) {
    return (
      <button type="button" className="btn small" onClick={() => setOpen(true)}>
        + Policz składnik z Open Food Facts (kcal)
      </button>
    );
  }

  return (
    <div className="off-box">
      <div className="sec-head">
        <b>Open Food Facts (kcal / 100 g)</b>
        <button type="button" className="link-btn" onClick={() => setOpen(false)}>Zamknij</button>
      </div>
      <div className="off-search">
        <input
          placeholder="Produkt (np. pierś z kurczaka, twaróg)"
          value={queryText}
          onChange={(e) => setQueryText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); searchOff(); } }}
        />
        <button type="button" className="btn small primary" disabled={busy} onClick={searchOff}>
          {busy ? "Szukam…" : "Szukaj"}
        </button>
      </div>
      {err && <p className="err">{err}</p>}

      {picked ? (
        <div className="off-pick">
          <p>
            <b>{picked.name}</b> ({picked.kcal100} kcal / 100 g)
          </p>
          <div className="off-search">
            <input
              type="number"
              min={1}
              value={grams}
              onChange={(e) => setGrams(e.target.value)}
              aria-label="Gramatura w gramach"
            />
            <span>g = <b>{Math.round((picked.kcal100 * (Number(grams) || 0)) / 100)} kcal</b></span>
            <button type="button" className="btn small primary" onClick={confirmPick}>
              Dodaj
            </button>
          </div>
        </div>
      ) : (
        hits.length > 0 && (
          <ul className="off-hits">
            {hits.slice(0, 6).map((h) => (
              <li key={h.code}>
                <button type="button" onClick={() => setPicked(h)}>
                  <span>{h.name}{h.brand ? ` (${h.brand})` : ""}</span>
                  <b>{h.kcal100} kcal/100g</b>
                </button>
              </li>
            ))}
          </ul>
        )
      )}
    </div>
  );
}

export function IngredientsToShopping({
  ingredients,
  onDone,
}: {
  ingredients: string[];
  onDone: () => void;
}) {
  const s = useSession();
  const existing = useCollection<ShopItem>("shopping");
  const [fixes, setFixes] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<Record<number, boolean>>(() =>
    Object.fromEntries(ingredients.map((_, i) => [i, true]))
  );
  const [addedMsg, setAddedMsg] = useState("");

  useEffect(
    () => onSnapshot(
      doc(db, "settings", "shopping"),
      (d) => setFixes((d.data()?.corrections ?? {}) as Record<string, string>),
      () => {}
    ),
    []
  );

  if (s.status !== "member") return null;
  const myId = email(s.user);

  function addSelected() {
    const openBaseNames = new Set(
      existing.filter((i) => !i.done).map((i) => parseIngredientLine(i.name).baseName)
    );
    const batch = writeBatch(db);
    let count = 0;

    ingredients.forEach((line, idx) => {
      if (!checked[idx]) return;
      const { baseName, shopLabel } = parseIngredientLine(line);
      if (!baseName || openBaseNames.has(baseName)) return;
      openBaseNames.add(baseName);
      batch.set(doc(collection(db, "shopping")), {
        name: shopLabel,
        category: fixes[catKey(baseName)] ?? guess(baseName),
        done: false,
        addedBy: myId,
        createdAt: serverTimestamp(),
        notified: false,
      });
      count++;
    });

    batch.commit().catch((err) => console.warn("Składniki na zakupy:", err.code));
    setAddedMsg(count > 0 ? `Dodano na listę zakupów: ${count}` : "Wszystkie zaznaczone są już na liście.");
    setTimeout(onDone, 1100);
  }

  return (
    <div className="shop-pick">
      <b>Wybierz brakujące składniki na listę zakupów:</b>
      {ingredients.map((ing, idx) => (
        <label key={idx} className="toggle compact">
          <input
            type="checkbox"
            checked={!!checked[idx]}
            onChange={(e) => setChecked({ ...checked, [idx]: e.target.checked })}
          />
          {ing}
        </label>
      ))}
      {addedMsg ? (
        <p className="ok-msg">{addedMsg}</p>
      ) : (
        <div className="dl-actions">
          <button type="button" className="btn small primary" onClick={addSelected}>
            Dodaj do zakupów
          </button>
          <button type="button" className="btn small" onClick={onDone}>
            Anuluj
          </button>
        </div>
      )}
    </div>
  );
}
