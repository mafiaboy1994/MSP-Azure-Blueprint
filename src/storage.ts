export async function projectStorageAvailable(
  getStorage: () => Pick<IDBFactory, 'databases'> | undefined = () =>
    window.indexedDB,
): Promise<boolean> {
  try {
    const storage = getStorage();
    if (!storage) return false;

    // Check access without creating a database before the project store is introduced.
    await storage.databases();
    return true;
  } catch {
    return false;
  }
}
