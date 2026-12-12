import { describe, expect, it, vi } from 'vitest';
import { projectStorageAvailable } from './storage';

describe('browser storage check', () => {
  it('checks database access without writing data', async () => {
    const databases = vi.fn().mockResolvedValue([]);
    await expect(projectStorageAvailable(() => ({ databases }))).resolves.toBe(
      true,
    );
    expect(databases).toHaveBeenCalledOnce();
  });

  it('handles browsers without IndexedDB', async () => {
    await expect(projectStorageAvailable(() => undefined)).resolves.toBe(false);
  });

  it('handles a rejected database check', async () => {
    const databases = vi.fn().mockRejectedValue(new Error('Storage blocked'));
    await expect(projectStorageAvailable(() => ({ databases }))).resolves.toBe(
      false,
    );
  });

  it('handles denied access to the IndexedDB property', async () => {
    const getStorage = () => {
      throw new Error('Storage blocked');
    };
    await expect(projectStorageAvailable(getStorage)).resolves.toBe(false);
  });
});
