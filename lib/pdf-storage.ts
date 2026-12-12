"use client";

const DATABASE_NAME = "pdf-studio-files";
const STORE_NAME = "documents";
const CURRENT_FILE_KEY = "current";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local PDF storage."));
  });
}

export async function storeCurrentPdf(file: File): Promise<void> {
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, "readwrite");
      transaction.objectStore(STORE_NAME).put({ file, name: file.name }, CURRENT_FILE_KEY);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Could not save the PDF in this browser."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Saving the PDF was cancelled."));
    });
  } finally {
    database.close();
  }
}

export async function loadCurrentPdf(): Promise<{ file: File; name: string } | null> {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = database.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(CURRENT_FILE_KEY);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(request.error ?? new Error("Could not read the saved PDF."));
    });
  } finally {
    database.close();
  }
}
