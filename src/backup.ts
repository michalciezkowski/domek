import { collection, getDocs } from "firebase/firestore";
import { db } from "./firebase";
import { today } from "./data";
import { buildBackupPayload } from "./backupUtils";

const EXPORT_COLLECTIONS = [
  "members",
  "settings",
  "shopping",
  "tasks",
  "deadlines",
  "notes",
  "recipes",
  "mealplan",
] as const;

export async function downloadBackupJson(uid: string): Promise<{ filename: string; totalDocs: number }> {
  const entries = await Promise.all(
    EXPORT_COLLECTIONS.map(async (name) => {
      const snap = await getDocs(collection(db, name));
      return [
        name,
        snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> })),
      ] as const;
    })
  );

  const privSnap = await getDocs(collection(db, "users", uid, "private"));
  const rawCollections: Record<string, Array<{ id: string; data: Record<string, unknown> }>> =
    Object.fromEntries(entries);
  if (!privSnap.empty) {
    rawCollections.private = privSnap.docs.map((d) => ({
      id: d.id,
      data: d.data() as Record<string, unknown>,
    }));
  }

  const payload = buildBackupPayload(rawCollections, new Date().toISOString());
  const json = JSON.stringify(payload, null, 2);
  const filename = `domek-backup-${today()}.json`;

  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);

  return { filename, totalDocs: payload.totalDocs };
}
