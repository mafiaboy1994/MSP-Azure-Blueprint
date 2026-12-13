import { describe, expect, it } from 'vitest';
import { buildReport } from '../reports/report';
import {
  MAX_PROJECT_BYTES,
  readProjectFile,
  readProjectMetadata,
  serializeProject,
  validateProject,
} from './project-file';
import { createStarterProject, nextProjectStep } from './starters';
import type { CurrentComponent } from '../architecture/architecture';

const details = {
  name: 'Fictional Alderbank review',
  customerAlias: 'Sample workshop',
};

describe('starting profiles', () => {
  it('starts a blank project at engagement and a greenfield design with only proposed topology', () => {
    const blank = validateProject(createStarterProject('blank', details));
    expect(blank.targetState.topology.nodes).toHaveLength(0);
    expect(nextProjectStep(blank).section).toBe('engagement');
    const greenfield = validateProject(
      createStarterProject('greenfield', details),
    );
    expect(greenfield.metadata).toMatchObject(details);
    expect(greenfield.currentState).toEqual(blank.currentState);
    expect(greenfield.targetState.topology.nodes).toHaveLength(4);
    expect(greenfield.targetState.designDecisions[0]).toMatchObject({
      status: 'proposed',
      decidedOn: null,
      owner: '',
    });
    expect(nextProjectStep(greenfield).section).toBe('target');
  });

  it('creates independent fictional brownfield copies with traceable evidence and decisions', async () => {
    const first = validateProject(createStarterProject('brownfield', details));
    const second = validateProject(createStarterProject('brownfield', details));
    expect(first.metadata.id).not.toBe(second.metadata.id);
    expect(first.currentState.evidenceReferences[0]?.id).not.toBe(
      second.currentState.evidenceReferences[0]?.id,
    );
    expect(first.analysis.comparisons).toHaveLength(2);
    expect(first.architecture.mappings.length).toBeGreaterThan(0);
    expect(nextProjectStep(first).section).toBe('analysis');
    const reopened = await readProjectFile(new Blob([serializeProject(first)]));
    expect(reopened.project).toEqual(first);
  });
});

describe('project size and listing', () => {
  it('validates dashboard metadata without opening the project body', () => {
    const { metadata } = createStarterProject('blank', details);
    expect(readProjectMetadata(metadata)).toEqual(metadata);
    expect(() =>
      readProjectMetadata({ ...metadata, id: 'wrong-shape' }),
    ).toThrow('project details');
    expect(() =>
      readProjectMetadata({ ...metadata, updatedAt: '2000-01-01T00:00:00Z' }),
    ).toThrow('on or after');
  });

  it('round-trips a large hierarchy and rejects a valid project over the UTF-8 size limit', async () => {
    const project = createStarterProject('blank', details);
    const nodes = Array.from({ length: 240 }, (_, index): CurrentComponent => ({
      id: crypto.randomUUID(),
      kind: index === 0 ? 'tenant' : 'managementGroup',
      name: 'Fictional Alderbank group ' + index,
      purpose: 'é'.repeat(1750),
      owner: '',
      observation: 'reported',
      evidenceIds: [],
      subscriptionRole: null,
    }));
    const [root, ...groups] = nodes;
    if (!root) throw new Error('Missing fictional root.');
    project.currentState.topology = {
      nodes,
      relationships: groups.map(({ id }) => ({
        id: crypto.randomUUID(),
        kind: 'parent',
        parentId: root.id,
        childId: id,
      })),
    };
    const json = serializeProject(project);
    expect(new Blob([json]).size).toBeGreaterThan(MAX_PROJECT_BYTES * 0.8);
    const reopened = (await readProjectFile(new Blob([json]))).project;
    const report = buildReport(
      { project: reopened, revision: 1 },
      '2026-12-13T12:00:00Z',
    );
    expect(report.architecture.current).toHaveLength(240);
    project.targetState.topology.nodes = groups
      .slice(0, 60)
      .map(({ kind, name, purpose, owner, subscriptionRole }) => ({
        id: crypto.randomUUID(),
        kind,
        name,
        purpose,
        owner,
        subscriptionRole,
      }));
    expect(() => serializeProject(project)).toThrow('project exceeds 1 MiB');
  });
});
