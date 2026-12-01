import { FormEvent, useState } from "react";
import { deleteDoc, doc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "./firebase";
import { today, useCollection } from "./data";
import { email, useSession } from "./session";
import { addDays, fmtDayHeading } from "./calendarData";
import Recipes, { IngredientsToShopping, Recipe } from "./Recipes";
import { kcalPerServing, mondayOfWeek } from "./foodUtils";

export type MealPlanEntry = {
  recipeId: string;
  customTitle: string;
  updatedBy?: string;
};

type SubTab = "plan" | "recipes";

export default function Food() {
  const [sub, setSub] = useState<SubTab>("plan");
  return (
    <>
      <div className="chips" role="group" aria-label="Widok jedzenia">
        <button aria-pressed={sub === "plan"} onClick={() => setSub("plan")}>Plan tygodnia</button>
        <button aria-pressed={sub === "recipes"} onClick={() => setSub("recipes")}>Przepisy</button>
      </div>
      {sub === "recipes" ? <Recipes /> : <WeekPlan onOpenRecipes={() => setSub("recipes")} />}
    </>
  );
}

function WeekPlan({ onOpenRecipes }: { onOpenRecipes: () => void }) {
  const s = useSession();
  const plans = useCollection<MealPlanEntry>("mealplan");
  const recipes = useCollection<Recipe>("recipes");
  const todayYmd = today();

  const [weekStart, setWeekStart] = useState(() => mondayOfWeek(todayYmd));
  const [editingDay, setEditingDay] = useState<string | null>(null);
  const [selectedRecipeId, setSelectedRecipeId] = useState("");
  const [customTitle, setCustomTitle] = useState("");
  const [previewDay, setPreviewDay] = useState<string | null>(null);
  const [shopDay, setShopDay] = useState<string | null>(null);

  if (s.status !== "member") return null;
  const myId = email(s.user);

  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const weekEnd = days[6];
  const fmtShort = (ymd: string) => {
    const [, m, d] = ymd.split("-");
    return `${d}.${m}`;
  };

  function openDayPicker(ymd: string, current?: MealPlanEntry) {
    setEditingDay(ymd);
    setSelectedRecipeId(current?.recipeId ?? "");
    setCustomTitle(current?.recipeId ? "" : current?.customTitle ?? "");
  }

  function saveDay(e: FormEvent) {
    e.preventDefault();
    if (!editingDay) return;
    const rec = recipes.find((r) => r.id === selectedRecipeId);
    const fallbackTitle = rec ? rec.title : customTitle.trim();
    if (!fallbackTitle) return;
    setDoc(doc(db, "mealplan", editingDay), {
      recipeId: rec ? rec.id : "",
      customTitle: fallbackTitle,
      updatedBy: myId,
      updatedAt: serverTimestamp(),
    }).catch((err) => console.warn("Zapis planu posiłków:", err.code));
    setEditingDay(null);
  }

  function clearDay(ymd: string) {
    deleteDoc(doc(db, "mealplan", ymd));
    if (previewDay === ymd) setPreviewDay(null);
    if (shopDay === ymd) setShopDay(null);
  }

  const sortedRecipes = [...recipes].sort((a, b) => a.title.localeCompare(b.title, "pl"));

  return (
    <>
      <div className="week-nav">
        <button type="button" className="btn small" onClick={() => setWeekStart(addDays(weekStart, -7))}>
          ← Poprzedni
        </button>
        <button
          type="button"
          className="link-btn"
          title="Wróć do bieżącego tygodnia"
          onClick={() => setWeekStart(mondayOfWeek(todayYmd))}
        >
          {fmtShort(weekStart)} – {fmtShort(weekEnd)}
        </button>
        <button type="button" className="btn small" onClick={() => setWeekStart(addDays(weekStart, 7))}>
          Następny →
        </button>
      </div>

      <div className="notes-grid">
        {days.map((ymd) => {
          const entry = plans.find((p) => p.id === ymd);
          const rec = entry?.recipeId ? recipes.find((r) => r.id === entry.recipeId) : undefined;
          const mealTitle = rec?.title ?? entry?.customTitle ?? "";
          const perSrv = rec ? kcalPerServing(rec.totalKcal, rec.servings) : null;
          const isToday = ymd === todayYmd;
          const isEditing = editingDay === ymd;
          const isPreview = previewDay === ymd;

          return (
            <div key={ymd} className={"note-card meal-day" + (isToday ? " pinned" : "")}>
              <div className="sec-head">
                <span className="meal-date">{fmtDayHeading(ymd, todayYmd)}</span>
                {entry && !isEditing && (
                  <div className="dl-actions">
                    <button type="button" className="btn small" onClick={() => openDayPicker(ymd, entry)}>
                      Zmień
                    </button>
                    <button type="button" className="btn small" aria-label="Wyczyść obiad" onClick={() => clearDay(ymd)}>
                      ×
                    </button>
                  </div>
                )}
              </div>

              {isEditing ? (
                <form onSubmit={saveDay} className="form meal-form">
                  {sortedRecipes.length > 0 && (
                    <select
                      value={selectedRecipeId}
                      onChange={(e) => {
                        setSelectedRecipeId(e.target.value);
                        if (e.target.value) setCustomTitle("");
                      }}
                      aria-label="Wybierz przepis z bazy"
                    >
                      <option value="">— Wpisz własny posiłek —</option>
                      {sortedRecipes.map((r) => {
                        const k = kcalPerServing(r.totalKcal, r.servings);
                        return (
                          <option key={r.id} value={r.id}>
                            {r.title}{k ? ` (~${k} kcal/porcję)` : ""}
                          </option>
                        );
                      })}
                    </select>
                  )}
                  {!selectedRecipeId && (
                    <input
                      autoFocus
                      placeholder="Co na obiad? (np. Pierogi, Pizza na mieście)"
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                    />
                  )}
                  <div className="dl-actions">
                    <button className="btn small primary">Zapisz</button>
                    <button type="button" className="btn small" onClick={() => setEditingDay(null)}>
                      Anuluj
                    </button>
                    {sortedRecipes.length === 0 && (
                      <button type="button" className="link-btn" onClick={onOpenRecipes}>
                        Dodaj pierwszy przepis →
                      </button>
                    )}
                  </div>
                </form>
              ) : mealTitle ? (
                <div>
                  {rec ? (
                    <button
                      type="button"
                      className="recipe-toggle"
                      aria-expanded={isPreview}
                      onClick={() => setPreviewDay(isPreview ? null : ymd)}
                    >
                      <span className="dl-title">{mealTitle}</span>
                      {perSrv && <small>~{perSrv} kcal / porcję ({rec.servings} porcji)</small>}
                    </button>
                  ) : (
                    <div className="dl-title">{mealTitle}</div>
                  )}

                  {rec && isPreview && (
                    <div className="recipe-details">
                      {rec.ingredients?.length > 0 && (
                        <>
                          <ul className="ing-list">
                            {rec.ingredients.map((ing, i) => <li key={i}>{ing}</li>)}
                          </ul>
                          {shopDay === ymd ? (
                            <IngredientsToShopping
                              ingredients={rec.ingredients}
                              onDone={() => setShopDay(null)}
                            />
                          ) : (
                            <button type="button" className="btn small" onClick={() => setShopDay(ymd)}>
                              Składniki → Na zakupy
                            </button>
                          )}
                        </>
                      )}
                      {rec.steps && <p className="note-body">{rec.steps}</p>}
                    </div>
                  )}
                </div>
              ) : (
                <button type="button" className="btn small" onClick={() => openDayPicker(ymd)}>
                  + Zaplanuj obiad
                </button>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
