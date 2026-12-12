export async function projectStorageAvailable(
  getStorage: () => Pick<IDBFactory, 'databases'> | undefined = () =>
    window.indexedDB,
): Promise<boolean> {
  try {
    const storage = getStorage();
    if (!storage) return false;

    // Probe silently where enumeration is available. The Projects page also
    // handles errors from opening or writing to the actual database.
    if (typeof storage.databases === 'function') await storage.databases();
    return true;
  } catch {
    return false;
  }
}
