import {
  portableJson,
  readVersionedProject,
  validateProject,
} from './project-file';
import type { Project } from './project';

const DATABASE = 'msp-azure-blueprint';
const STORE = 'projects';

export interface SavedProject {
  project: Project;
  revision: number;
}

export class ProjectStorageError extends Error {}

export interface ProjectRepository {
  list(): Promise<SavedProject[]>;
  get(id: string): Promise<SavedProject | undefined>;
  add(project: Project): Promise<SavedProject>;
  update(
    id: string,
    revision: number,
    change: (current: Project) => Project,
  ): Promise<SavedProject>;
  delete(id: string, revision: number): Promise<void>;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE, 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, {
        keyPath: 'project.metadata.id',
      });
    };
    request.onblocked = () => {
      blocked = true;
      reject(
        new ProjectStorageError(
          'Close other open Blueprint tabs and try again.',
        ),
      );
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      if (blocked) db.close();
      else resolve(db);
    };
  });
}

function resultOf<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transact<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => Promise<T>,
): Promise<T> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(STORE, mode);
    const completed = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () =>
        reject(
          transaction.error ??
            new Error('The storage transaction was aborted.'),
        );
    });
    const work = operation(transaction.objectStore(STORE)).catch(
      (error: unknown) => {
        try {
          transaction.abort();
        } catch {
          // A failed IndexedDB request may already have aborted the transaction.
        }
        throw error;
      },
    );
    const [value] = await Promise.all([work, completed]);
    return value;
  } finally {
    db.close();
  }
}

function decode(saved: SavedProject): SavedProject {
  return {
    project: readVersionedProject(saved.project),
    revision: saved.revision,
  };
}

async function checkRevision(
  store: IDBObjectStore,
  id: string,
  revision: number,
): Promise<SavedProject> {
  const saved: SavedProject | undefined = await resultOf(store.get(id));
  if (!saved)
    throw new ProjectStorageError('This project is no longer in this browser.');
  if (saved.revision !== revision) {
    throw new ProjectStorageError(
      'This project changed in another tab. Reopen it before making changes.',
    );
  }
  return decode(saved);
}

export const projectRepository: ProjectRepository = {
  list: () =>
    transact('readonly', async (store) => {
      const entries: SavedProject[] = await resultOf(store.getAll());
      return entries.map(decode).sort((a, b) => {
        return (
          Date.parse(b.project.metadata.updatedAt) -
            Date.parse(a.project.metadata.updatedAt) ||
          a.project.metadata.name.localeCompare(b.project.metadata.name)
        );
      });
    }),

  get: (id) =>
    transact('readonly', async (store) => {
      const entry: SavedProject | undefined = await resultOf(store.get(id));
      return entry && decode(entry);
    }),

  add: (project) =>
    transact('readwrite', async (store) => {
      const saved = { project: validateProject(project), revision: 1 };
      portableJson(saved.project);
      await resultOf(store.add(saved));
      return saved;
    }),

  update: (id, revision, change) =>
    transact('readwrite', async (store) => {
      const current = await checkRevision(store, id, revision);
      const project = validateProject(change(current.project));
      if (project.metadata.id !== id)
        throw new ProjectStorageError(
          'A saved project must keep its identifier.',
        );
      const saved = { project, revision: current.revision + 1 };
      portableJson(project);
      await resultOf(store.put(saved));
      return saved;
    }),

  delete: (id, revision) =>
    transact('readwrite', async (store) => {
      await checkRevision(store, id, revision);
      await resultOf(store.delete(id));
    }),
};
