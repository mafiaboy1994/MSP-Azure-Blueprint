import { describe, expect, it } from 'vitest';
import { fictionalProject } from '../assessment/fictional-project';
import {
  copyProject,
  editProjectSection,
  newProject,
} from '../projects/project';
import {
  readProjectFile,
  readVersionedProject,
  serializeProject,
  validateProject,
} from '../projects/project-file';
import { architectureChanges, hierarchyRows } from './projection';
import type { CurrentComponent } from './architecture';

describe('structured architecture comparison', () => {
  it('uses authored matches to distinguish moves, additions, retirements and unresolved mappings', () => {
    const project = validateProject(fictionalProject());
    const changes = architectureChanges(
      project.currentState.topology,
      project.targetState.topology,
      project.architecture,
    );
    expect(changes.find(({ state }) => state === 'moved')).toMatchObject({
      current: {
        node: { name: 'Shared orders and test' },
        parent: { name: 'Northwind tenant root' },
      },
      target: {
        node: { name: 'Production workloads' },
        parent: { name: 'Workloads' },
      },
    });
    expect(
      changes.find(({ current }) => current?.node.name === 'Order processing')
        ?.state,
    ).toBe('unchanged');
    expect(
      changes.find(({ state }) => state === 'addition')?.target?.node.name,
    ).toBe('Test workloads');
    expect(
      changes.find(({ state }) => state === 'retirement')?.current?.node.name,
    ).toBe('Legacy workshop connection');
    expect(
      changes.find(({ current }) => current?.node.name === 'Partner handoff')
        ?.state,
    ).toBe('unmapped');
    expect(
      changes.find(({ target }) => target?.node.name === 'Central logging')
        ?.state,
    ).toBe('unmapped');
  });

  it('never infers a move from an unknown placement or unmatched parents', () => {
    const project = fictionalProject();
    const { currentState, targetState, architecture } = project;
    const subscription = currentState.topology.nodes.find(
      ({ name }) => name === 'Shared orders and test',
    );
    if (!subscription) throw new Error('Missing fictional subscription.');
    const getChange = () =>
      architectureChanges(
        currentState.topology,
        targetState.topology,
        architecture,
      ).find(({ current }) => current?.node.id === subscription.id);
    subscription.observation = 'unknown';
    expect(getChange()?.state).toBe('needsEvidence');
    subscription.observation = 'reported';
    const root = currentState.topology.nodes.find(
      ({ kind }) => kind === 'tenant',
    );
    const targetParent = targetState.topology.nodes.find(
      ({ name }) => name === 'Workloads',
    );
    architecture.mappings = architecture.mappings.filter(
      ({ currentId, targetId }) =>
        currentId !== root?.id && targetId !== targetParent?.id,
    );
    expect(getChange()).toMatchObject({
      state: 'needsEvidence',
      details: expect.arrayContaining([
        expect.stringContaining('Match the current and target parents'),
      ]),
    });
    architecture.mappings = [];
    expect(getChange()?.state).toBe('unmapped');
    expect(
      architectureChanges(
        currentState.topology,
        targetState.topology,
        architecture,
      ).every(({ state }) => state === 'unmapped'),
    ).toBe(true);
  });

  it('preserves hierarchy, evidence and mappings through export and remaps them when copied', async () => {
    const project = fictionalProject();
    const reopened = (
      await readProjectFile(new Blob([serializeProject(project)]))
    ).project;
    expect(reopened).toEqual(project);
    const copy = validateProject(copyProject(reopened));
    expect(copy.currentState.topology.nodes[0]?.id).not.toBe(
      project.currentState.topology.nodes[0]?.id,
    );
    expect(copy.currentState.topology.nodes[0]?.evidenceIds).toEqual([
      copy.currentState.evidenceReferences[0]?.id,
    ]);
    expect(copy.architecture.mappings[0]?.currentId).toBe(
      copy.currentState.topology.nodes[0]?.id,
    );
    expect(copy.architecture.mappings[0]?.targetId).toBe(
      copy.targetState.topology.nodes[0]?.id,
    );
    const moved = architectureChanges(
      copy.currentState.topology,
      copy.targetState.topology,
      copy.architecture,
    );
    expect(moved.some(({ state }) => state === 'moved')).toBe(true);
  });

  it('rejects inherited evidence claims, duplicate mappings, cross-type matches and multiple parents', () => {
    const project = fictionalProject();
    const node = project.currentState.topology.nodes[0];
    const mapping = project.architecture.mappings[0];
    const relationship = project.currentState.topology.relationships[0];
    const unrelated = project.targetState.topology.nodes.find(
      ({ kind }) => kind === 'subscription',
    );
    if (!node || !mapping || !relationship || !unrelated)
      throw new Error('Missing fixtures.');
    const evidence = node.evidenceIds;
    node.observation = 'observed';
    node.evidenceIds = [];
    expect(() => validateProject(project)).toThrow('linked evidence reference');
    node.evidenceIds = evidence;
    const originalTarget = mapping.targetId;
    mapping.targetId = unrelated.id;
    expect(() => validateProject(project)).toThrow('same type');
    mapping.targetId = originalTarget;
    project.architecture.mappings.push({ ...mapping, id: crypto.randomUUID() });
    expect(() => validateProject(project)).toThrow(
      'only have one architecture mapping',
    );
    project.architecture.mappings.pop();
    project.currentState.topology.relationships.push({
      ...relationship,
      id: crypto.randomUUID(),
    });
    expect(() => validateProject(project)).toThrow('only one parent');
  });

  it('projects the full supported hierarchy deterministically regardless of input order', () => {
    const project = newProject({ name: 'Fictional hierarchy scale' });
    const nodes = Array.from({ length: 240 }, (_, index): CurrentComponent => ({
      id: crypto.randomUUID(),
      kind: index === 0 ? 'tenant' : 'managementGroup',
      name: 'Component ' + String(index).padStart(3, '0'),
      owner: '',
      purpose: '',
      subscriptionRole: null,
      observation: 'reported',
      evidenceIds: [],
    }));
    const [root, ...branches] = nodes;
    if (!root) throw new Error('Missing root fixture.');
    const topology = {
      nodes,
      relationships: branches.map((child) => ({
        id: crypto.randomUUID(),
        kind: 'parent' as const,
        parentId: root.id,
        childId: child.id,
      })),
    };
    project.currentState.topology = topology;
    const rows = hierarchyRows(validateProject(project).currentState.topology);
    expect(rows).toHaveLength(240);
    expect(rows[0]).toMatchObject({ rooted: true, childCount: 239 });
    expect(
      hierarchyRows({
        nodes: [...nodes].reverse(),
        relationships: [...topology.relationships].reverse(),
      }),
    ).toEqual(rows);
  });

  it('migrates WP05 projects with their assessment, target and evaluated analysis intact', () => {
    const example = fictionalProject();
    const project = editProjectSection(example, 'analysis', {
      ...example.analysis,
      evaluatedOn: '2026-12-12',
    });
    const wp05 = {
      schema: 'urn:msp-azure-blueprint:project:v1alpha4',
      schemaVersion: 'v1alpha4',
      metadata: project.metadata,
      engagement: project.engagement,
      targetState: project.targetState,
      analysis: project.analysis,
      remediation: project.remediation,
      provenance: { ...project.provenance, schemaVersion: 'v1alpha4' },
      currentState: {
        ...project.currentState,
        topology: { nodes: [], relationships: [] },
      },
    };
    const migrated = readVersionedProject(wp05);
    expect(migrated.schemaVersion).toBe('v1alpha7');
    expect(migrated.currentState).toEqual(wp05.currentState);
    expect(migrated.targetState).toEqual(wp05.targetState);
    expect(migrated.analysis).toEqual(wp05.analysis);
    expect(migrated.provenance.rulesetVersion).toBe('1.0.0');
    expect(migrated.architecture.mappings).toEqual([]);
  });
});
