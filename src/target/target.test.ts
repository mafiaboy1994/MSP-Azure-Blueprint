import { describe, expect, it } from 'vitest';
import { fictionalProject } from '../assessment/fictional-project';
import { copyProject } from '../projects/project';
import {
  readProjectFile,
  readVersionedProject,
  serializeProject,
  validateProject,
} from '../projects/project-file';
import { availableParents } from './target';
import type { ParentRelationship, TargetNode } from './target';

function related(parent: TargetNode, child: TargetNode): ParentRelationship {
  return {
    id: crypto.randomUUID(),
    kind: 'parent',
    parentId: parent.id,
    childId: child.id,
  };
}

describe('target design', () => {
  it('round-trips authored target data while preserving current state and analysis', async () => {
    const project = fictionalProject();
    const { project: reopened } = await readProjectFile(
      new Blob([serializeProject(project)]),
    );
    expect(reopened).toEqual(project);
    expect(reopened.currentState.assessmentResponses).toHaveLength(4);
    expect(reopened.currentState.topology.nodes).toHaveLength(6);
    expect(reopened.targetState.topology.nodes).toHaveLength(8);
    expect(reopened.analysis).toEqual(project.analysis);
    expect(reopened.analysis.findings).toEqual([]);
  });

  it('keeps draft components unplaced and excludes descendants from parent choices', () => {
    const project = fictionalProject();
    const top = project.targetState.topology;
    const parent = top.nodes.find((node) => node.name === 'Workloads')!;
    const child: TargetNode = {
      ...parent,
      id: crypto.randomUUID(),
      name: 'Applications',
    };
    const unplaced: TargetNode = {
      ...child,
      id: crypto.randomUUID(),
      name: 'Future apps',
    };
    top.nodes.push(child, unplaced);
    top.relationships.push(related(parent, child));
    expect(validateProject(project)).toBe(project);
    expect(
      availableParents(top, 'managementGroup', parent.id).map(
        (node) => node.id,
      ),
    ).not.toContain(child.id);
    expect(
      availableParents(top, 'managementGroup', parent.id).map(
        (node) => node.id,
      ),
    ).not.toContain(parent.id);
  });

  it('rejects both extra parents and management group cycles', () => {
    const project = fictionalProject();
    const top = project.targetState.topology;
    const platform = top.nodes.find((node) => node.name === 'Platform')!;
    const workloads = top.nodes.find((node) => node.name === 'Workloads')!;
    top.relationships.push(related(platform, workloads));
    expect(() => validateProject(project)).toThrow('only one parent');
    top.relationships = top.relationships.filter(
      (link) => link.childId !== workloads.id && link.childId !== platform.id,
    );
    top.relationships.push(
      related(platform, workloads),
      related(workloads, platform),
    );
    expect(() => validateProject(project)).toThrow('descendants');
  });

  it('checks accepted decisions, linked requirements, and time-bound approval details', () => {
    const project = fictionalProject();
    const decision = project.targetState.designDecisions[0]!;
    const exception = project.targetState.exceptions[0]!;
    decision.owner = '';
    expect(() => validateProject(project)).toThrow('needs an owner');
    decision.owner = 'Sample architect';
    decision.requirementIds = [crypto.randomUUID()];
    expect(() => validateProject(project)).toThrow('missing requirement');
    decision.requirementIds = [];
    exception.status = 'approved';
    expect(() => validateProject(project)).toThrow('approval date');
    exception.approvedOn = '2027-02-12';
    expect(() => validateProject(project)).toThrow(
      'review date must be on or after',
    );
    exception.reviewOn = '2027-02-13';
    expect(validateProject(project)).toBe(project);
  });

  it('preserves superseded decisions and remaps their links in a copy', () => {
    const project = fictionalProject();
    const [previous, replacement] = project.targetState.designDecisions;
    if (!previous || !replacement)
      throw new Error('Missing decision fixtures.');
    previous.status = 'superseded';
    previous.supersededFromStatus = 'accepted';
    previous.supersededById = replacement.id;
    const copy = validateProject(copyProject(validateProject(project)));
    const [history, copiedReplacement] = copy.targetState.designDecisions;
    expect(history?.statement).toBe(previous.statement);
    expect(history?.supersededById).toBe(copiedReplacement?.id);
    expect(history?.requirementIds).toEqual([
      copy.engagement.requirements[0]?.id,
    ]);
    expect(history?.scopeNodeIds[0]).not.toBe(previous.scopeNodeIds[0]);
    expect(copy.targetState.exceptions[0]?.decisionId).toBe(history?.id);
    const [root, child] = copy.targetState.topology.nodes;
    expect(copy.targetState.topology.relationships[0]).toMatchObject({
      parentId: root?.id,
      childId: child?.id,
    });
  });

  it('rejects cycles in decision history', () => {
    const project = fictionalProject();
    const [first, second] = project.targetState.designDecisions;
    if (!first || !second) throw new Error('Missing decision fixtures.');
    first.supersededFromStatus = 'accepted';
    second.supersededFromStatus = 'unresolved';
    first.status = second.status = 'superseded';
    first.supersededById = second.id;
    second.supersededById = first.id;
    expect(() => validateProject(project)).toThrow(
      'replacements cannot form a cycle',
    );
  });

  it('migrates WP03 records with their assessment and evidence links intact', () => {
    const project = fictionalProject();
    const wp03 = {
      metadata: project.metadata,
      engagement: project.engagement,
      currentState: {
        ...project.currentState,
        topology: { nodes: [], relationships: [] },
      },
      remediation: project.remediation,
      schema: 'urn:msp-azure-blueprint:project:v1alpha2',
      schemaVersion: 'v1alpha2',
      provenance: { ...project.provenance, schemaVersion: 'v1alpha2' },
      analysis: { ruleResults: [], gaps: [], findings: [] },
      targetState: {
        topology: { nodes: [], relationships: [] },
        designDecisions: [],
        exceptions: [],
      },
    };
    const migrated = readVersionedProject(wp03);
    expect(migrated.schemaVersion).toBe('v1alpha6');
    expect(migrated.metadata).toEqual(wp03.metadata);
    expect(migrated.currentState).toEqual(wp03.currentState);
    expect(migrated.engagement).toEqual(wp03.engagement);
    expect(migrated.targetState).toEqual(wp03.targetState);
    expect(() =>
      readVersionedProject({ ...wp03, targetState: project.targetState }),
    ).toThrow('v1alpha2 schema');
  });
});
