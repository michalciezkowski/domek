// Czysta serializacja danych z Firestore do czytelnego eksportu JSON (zamienia Timestamp na ISO 8601).

type TimestampLike = { toDate: () => Date };

function isTimestampLike(v: unknown): v is TimestampLike {
  return typeof v === "object" && v !== null && typeof (v as TimestampLike).toDate === "function";
}

export function serializeValue(val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (isTimestampLike(val)) return val.toDate().toISOString();
  if (val instanceof Date) return val.toISOString();
  if (Array.isArray(val)) return val.map(serializeValue);
  if (typeof val === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = serializeValue(v);
    }
    return out;
  }
  return val;
}

export function buildBackupPayload(
  rawCollections: Record<string, Array<{ id: string; data: Record<string, unknown> }>>,
  exportedAtIso: string
) {
  const collections: Record<string, unknown[]> = {};
  let totalDocs = 0;
  for (const [name, docs] of Object.entries(rawCollections)) {
    const sorted = [...docs].sort((a, b) => a.id.localeCompare(b.id));
    collections[name] = sorted.map((d) => ({
      id: d.id,
      ...(serializeValue(d.data) as Record<string, unknown>),
    }));
    totalDocs += sorted.length;
  }
  return {
    app: "Domek",
    version: "1.0.0",
    exportedAt: exportedAtIso,
    totalDocs,
    collections,
  };
}
