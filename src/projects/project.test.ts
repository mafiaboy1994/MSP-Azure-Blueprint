import { describe, expect, it, vi } from 'vitest';
import {
  copyProject,
  editProject,
  newProject,
  setProjectArchived,
} from './project';
import {
  MAX_PROJECT_BYTES,
  readProjectFile,
  readVersionedProject,
  serializeProject,
  validateProject,
} from './project-file';

const details = {
  name: 'Fictional Thistlewick review',
  customerAlias: 'Thistlewick',
  description: 'Review the landing zone before adding a fictional workload.',
  tags: ['fictional'],
};

describe('project lifecycle', () => {
  it('creates valid projects with independent containers and identities', () => {
    const first = newProject(details);
    const second = newProject(details);
    expect(validateProject(first)).toBe(first);
    expect(first.metadata.id).not.toBe(second.metadata.id);
    expect(first.currentState.topology).not.toBe(first.targetState.topology);
    expect(first.analysis).toEqual({
      comparisons: [],
      manualGaps: [],
      reviews: [],
      evaluatedOn: null,
      findings: [],
    });
    expect(first.provenance.rulesetVersion).toBeNull();
  });

  it('keeps creation metadata and tags when editing details', () => {
    const first = newProject(details);
    const editable = editProject(first, { name: 'Fictional design review' });
    expect(editable.metadata.name).not.toBe(first.metadata.name);
    expect(editable.metadata.id).toBe(first.metadata.id);
    expect(editable.metadata.createdAt).toBe(first.metadata.createdAt);
    expect(editable.metadata.tags).toEqual(details.tags);
  });

  it('restores the previous workflow status after archive', () => {
    const project = newProject(details);
    project.metadata.status = 'agreed';
    const archived = validateProject(setProjectArchived(project, true));
    expect(archived.metadata.status).toBe('archived');
    const restored = setProjectArchived(archived, false);
    expect(restored.metadata.status).toBe('agreed');
    expect(restored.metadata).not.toHaveProperty('archivedFrom');
  });

  it('duplicates identity and keeps the origin through repeated copies', () => {
    const project = newProject(details);
    const duplicate = copyProject(project, true);
    const reopened = copyProject(duplicate);
    expect(duplicate.metadata.name).toBe(details.name + ' (copy)');
    expect(duplicate.metadata.id).not.toBe(project.metadata.id);
    expect(reopened.metadata.id).not.toBe(duplicate.metadata.id);
    expect(reopened.provenance.originProjectId).toBe(project.metadata.id);
    expect(reopened.currentState).not.toBe(project.currentState);
  });
});

describe('portable JSON', () => {
  it('round-trips all authored and provenance fields without changes', async () => {
    const project = newProject(details);
    const archived = setProjectArchived(project, true);
    const { project: read } = await readProjectFile(
      new Blob([serializeProject(archived)]),
    );
    expect(read).toEqual(archived);
    expect(copyProject(read).metadata).toMatchObject({
      ...details,
      status: 'archived',
    });
  });

  it('rejects oversized files before reading their contents', async () => {
    const text = vi.fn();
    await expect(
      readProjectFile({ size: MAX_PROJECT_BYTES + 1, text }),
    ).rejects.toThrow('1 MiB');
    expect(text).not.toHaveBeenCalled();
  });

  it('rejects invalid JSON and unknown versions with distinct errors', async () => {
    await expect(readProjectFile(new Blob(['{']))).rejects.toThrow(
      'not valid JSON',
    );
    await expect(
      readProjectFile(new Blob(['{"schemaVersion":"v9"}'])),
    ).rejects.toThrow('unsupported schema version');
  });

  it('requires known schema, metadata, and reserved collection shapes', () => {
    const project = newProject(details);
    const invalidDocuments = [
      { ...project, schema: 'wrong' },
      { ...project, metadata: { ...project.metadata, name: '  ' } },
      {
        ...project,
        currentState: { ...project.currentState, evidenceReferences: [{}] },
      },
      { ...project, targetState: { ...project.targetState, topology: [] } },
      {
        ...project,
        provenance: { ...project.provenance, schemaVersion: 'v9' },
      },
      { ...project, metadata: { ...project.metadata, archivedFrom: 'agreed' } },
      {
        ...project,
        metadata: { ...project.metadata, tenantCredential: 'fixture' },
      },
    ];
    for (const value of invalidDocuments) {
      expect(() => readVersionedProject(value)).toThrow('schema');
    }
  });

  it('rejects impossible and reversed timestamps', () => {
    const project = newProject(details);
    const changeUpdated = (updatedAt: string) => ({
      ...project,
      metadata: { ...project.metadata, updatedAt },
    });
    expect(() =>
      validateProject(changeUpdated('2026-02-31T12:00:00Z')),
    ).toThrow();
    expect(() =>
      validateProject(changeUpdated('2000-01-01T00:00:00Z')),
    ).toThrow('on or after');
  });

  it('rejects dangerous property keys, raw markup and excessive depth', async () => {
    const sketch =
      '{"schemaVersion":"v1alpha1","metadata":{"__proto__":{"poisoned":true}}}';
    await expect(readProjectFile(new Blob([sketch]))).rejects.toThrow(
      'unsupported property',
    );
    expect(Object.hasOwn(Object.prototype, 'poisoned')).toBe(false);
    expect(() =>
      validateProject(
        newProject({ ...details, description: '<script>fixture</script>' }),
      ),
    ).toThrow('plain text');
    const nested =
      new Array<string>(14).fill('{"field":').join('') + '0' + '}'.repeat(14);
    await expect(
      readProjectFile(
        new Blob(['{"schemaVersion":"v1alpha1","value":' + nested + '}']),
      ),
    ).rejects.toThrow('too deeply');
  });
});
