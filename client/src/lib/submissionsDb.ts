import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { SubmissionRecord } from "../types";

const DB_NAME = "insurance-submission-review";
const DB_VERSION = 1;
const STORE = "submissions";
const MAX_HISTORY = 20;

interface SubmissionsDb extends DBSchema {
  submissions: {
    key: string;
    value: SubmissionRecord;
    indexes: { "by-uploadedAt": string };
  };
}

let dbPromise: Promise<IDBPDatabase<SubmissionsDb>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<SubmissionsDb>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const store = db.createObjectStore(STORE, { keyPath: "id" });
        store.createIndex("by-uploadedAt", "uploadedAt");
      },
    });
  }
  return dbPromise;
}

function normalize(record: SubmissionRecord): SubmissionRecord {
  return {
    ...record,
    pages: record.pages ?? [],
    extraction: record.extraction ?? null,
    qc: record.qc ?? null,
    completeness: record.completeness ?? null,
    fieldLabels: record.fieldLabels ?? {},
  };
}

export async function listSubmissions(): Promise<SubmissionRecord[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex(STORE, "by-uploadedAt");
  return all.reverse().slice(0, MAX_HISTORY).map(normalize);
}

export async function getSubmission(
  id: string,
): Promise<SubmissionRecord | undefined> {
  const db = await getDb();
  const record = await db.get(STORE, id);
  return record ? normalize(record) : undefined;
}

export async function saveSubmission(
  record: SubmissionRecord,
): Promise<SubmissionRecord> {
  const db = await getDb();
  await db.put(STORE, record);

  const all = await db.getAllFromIndex(STORE, "by-uploadedAt");
  if (all.length > MAX_HISTORY) {
    const overflow = all.slice(0, all.length - MAX_HISTORY);
    const tx = db.transaction(STORE, "readwrite");
    await Promise.all([
      ...overflow.map((item) => tx.store.delete(item.id)),
      tx.done,
    ]);
  }

  return record;
}

export function createSubmissionId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `sub_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}
