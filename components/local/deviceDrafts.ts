import type { Draft } from "@/lib/document";
import type { Publication } from "./publish";

export interface DeviceDraft {
  key: string;
  owner: string;
  draft: Draft;
  publication: Publication;
  modified: number;
  token: string;
}
let database: Promise<IDBDatabase> | undefined;
function open() {
  return (database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("argentina-post-editor", 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore("drafts", {
        keyPath: "key",
      });
      store.createIndex("recent", ["owner", "modified"]);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      database = undefined;
      reject(request.error);
    };
  }));
}
export type DraftEntry = { key: string; title: string; modified: number };
export async function listDrafts(owner: string): Promise<DraftEntry[]> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = db
      .transaction("drafts")
      .objectStore("drafts")
      .index("recent")
      .openCursor(
        IDBKeyRange.bound([owner, 0], [owner, Number.MAX_SAFE_INTEGER]),
        "prev",
      );
    const entries: DraftEntry[] = [];
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return resolve(entries);
      const row = cursor.value as DeviceDraft;
      entries.push({
        key: row.key,
        title: row.draft.title,
        modified: row.modified,
      });
      cursor.continue();
    };
    req.onerror = () => reject(req.error);
  });
}
export async function storeDraft(
  record: DeviceDraft,
  previous: string | undefined,
) {
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("drafts", "readwrite");
    const store = tx.objectStore("drafts");
    const read = store.get(record.key);
    read.onsuccess = () => {
      if (read.result?.token !== previous) {
        tx.abort();
        return;
      }
      store.put(record);
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () =>
      reject(tx.error ?? Error("El borrador cambió en otra pestaña."));
  });
}

export async function readDraft(key: string): Promise<DeviceDraft | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = db.transaction("drafts").objectStore("drafts").get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
