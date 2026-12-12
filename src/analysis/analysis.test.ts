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
import type { TargetNode } from '../target/target';
import { RULESET_VERSION } from './analysis';
import type { Comparison, ResultReview } from './analysis';
import { analyseProject } from './evaluate';

const asOf = '2026-12-12';

describe('gap evaluation', () => {
  it('derives distinct and traceable implementation, evidence and decision gaps', () => {
    const result = analyseProject(fictionalProject(), asOf);
    expect(result.rulesetVersion).toBe(RULESET_VERSION);
    expect(result.gaps.map(({ type }) => type).sort()).toEqual([
      'decision',
      'evidence',
      'implementation',
    ]);
    const implementation = result.gaps.find(
      ({ type }) => type === 'implementation',
    );
    expect(implementation).toMatchObject({
      currentValue: 'Not implemented',
      targetValue: 'Implemented',
    });
    expect(implementation?.references.map(({ kind }) => kind)).toEqual(
      expect.arrayContaining([
        'item',
        'response',
        'evidence',
        'requirement',
        'decision',
      ]),
    );
    expect(
      result.gaps.find(({ type }) => type === 'evidence')?.currentValue,
    ).toBe('Unknown');
  });

  it('does not report a failed implementation for disputed evidence or excluded scope', () => {
    const project = fictionalProject();
    const answer = project.currentState.assessmentResponses.find(
      ({ itemId }) => itemId === 'organisation.separation',
    );
    if (!answer)
      throw new Error('The sample needs an environment separation response.');
    answer.reviewStatus = 'disputed';
    expect(
      analyseProject(project, asOf)
        .gaps.map(({ type }) => type)
        .sort(),
    ).toEqual(['decision', 'evidence', 'evidence']);
    answer.state = 'notApplicable';
    expect(
      analyseProject(project, asOf)
        .gaps.map(({ type }) => type)
        .sort(),
    ).toEqual(['decision', 'evidence']);
  });

  it('compares explicit values only with an accepted decision and a supported answer', () => {
    const project = fictionalProject();
    const first = project.analysis.comparisons.find(
      ({ method }) => method === 'implementation',
    );
    if (!first) throw new Error('The sample needs a comparison fixture.');
    const comparison: Comparison = {
      ...first,
      method: 'configuration',
      currentValue: 'Shared subscription',
      targetValue: 'Separate subscription',
    };
    project.analysis.comparisons = [comparison];
    const gaps = () => analyseProject(project, asOf).gaps;
    expect(gaps().find(({ type }) => type === 'configuration')).toMatchObject({
      currentValue: 'Shared subscription',
      targetValue: 'Separate subscription',
    });
    comparison.targetValue = '  Shared subscription ';
    expect(gaps().some(({ type }) => type === 'configuration')).toBe(false);
    comparison.targetValue = '';
    expect(
      gaps().some(({ key }) => key.startsWith('gap:comparison-target:')),
    ).toBe(true);
    comparison.targetValue = 'Separate subscription';
    const decision = project.targetState.designDecisions.find(
      ({ id }) => id === comparison.decisionId,
    );
    if (!decision) throw new Error('The sample needs a related decision.');
    decision.status = 'proposed';
    expect(gaps().some(({ type }) => type === 'configuration')).toBe(false);
  });

  it('produces the same results with reordered inputs and without mutation', () => {
    const project = fictionalProject();
    const original = structuredClone(project);
    const expected = analyseProject(project, asOf);
    expect(project).toEqual(original);
    project.targetState.topology.nodes.reverse();
    project.targetState.topology.relationships.reverse();
    project.targetState.designDecisions.reverse();
    project.analysis.comparisons.reverse();
    project.currentState.assessmentResponses.reverse();
    expect(analyseProject(project, asOf)).toEqual(expected);
  });
});

describe('rules and exceptions', () => {
  it('enforces the documented depth boundary and distinguishes unplaced groups', () => {
    const project = newProject({ name: 'Fictional hierarchy depth' });
    const topology = project.targetState.topology;
    const component = (kind: TargetNode['kind'], name: string): TargetNode => ({
      id: crypto.randomUUID(),
      kind,
      name,
      owner: '',
      purpose: '',
      subscriptionRole: null,
    });
    let parent = component('tenant', 'Fictional root');
    topology.nodes.push(parent, component('managementGroup', 'Unplaced group'));
    for (let index = 1; index <= 7; index++) {
      const child = component('managementGroup', 'Group ' + index);
      topology.nodes.push(child);
      topology.relationships.push({
        id: crypto.randomUUID(),
        kind: 'parent',
        parentId: parent.id,
        childId: child.id,
      });
      parent = child;
    }
    const depths = analyseProject(
      validateProject(project),
      asOf,
    ).ruleResults.filter(
      ({ ruleId }) => ruleId === 'azure.management-group-depth',
    );
    expect(
      depths.find(({ references }) => references[0]?.label === 'Group 6')
        ?.state,
    ).toBe('clear');
    expect(
      depths.find(({ references }) => references[0]?.label === 'Unplaced group')
        ?.state,
    ).toBe('unknown');
    expect(
      depths.find(({ references }) => references[0]?.label === 'Group 7'),
    ).toMatchObject({
      state: 'triggered',
      severity: 'blocker',
      classification: 'platform',
      sources: [
        {
          reviewedOn: asOf,
          url: expect.stringContaining('learn.microsoft.com'),
          label: expect.any(String),
        },
      ],
    });
  });

  it('keeps advisory outcomes visible and recognises only current, scoped exceptions', () => {
    const project = fictionalProject();
    const node = project.targetState.topology.nodes.find(
      ({ kind }) => kind === 'platformCapability',
    );
    const exception = project.targetState.exceptions[0];
    if (!node || !exception)
      throw new Error('The sample needs a capability and exception.');
    node.owner = '';
    exception.scopeNodeIds = [node.id];
    exception.status = 'approved';
    exception.approvedOn = asOf;
    exception.reviewOn = '2027-01-01';
    const advisory = (date: string) =>
      analyseProject(project, date).ruleResults.find(
        ({ ruleId }) => ruleId === 'advisory.shared-capability-owner',
      );
    expect(advisory(asOf)?.exceptionIds).toEqual([]);
    project.analysis.reviews.push({
      key: 'rule:advisory.shared-capability-owner:' + node.id,
      title: 'Assign an operating owner to shared capabilities',
      disposition: 'open',
      reason: '',
      note: '',
      exceptionId: exception.id,
    });
    expect(advisory('2026-12-11')).toMatchObject({
      state: 'triggered',
      exceptionIds: [],
    });
    expect(advisory(asOf)).toMatchObject({
      state: 'triggered',
      classification: 'recommendation',
      exceptionIds: [exception.id],
    });
    expect(advisory('2027-01-01')).toMatchObject({
      state: 'triggered',
      exceptionIds: [],
    });
    expect(
      analyseProject(project, '2027-01-01').ruleResults.find(
        ({ ruleId }) => ruleId === 'completeness.exception-review',
      )?.state,
    ).toBe('triggered');
  });

  it('reports a cross-domain inconsistency for conflicting declared placement', () => {
    const project = fictionalProject();
    const platform = project.targetState.topology.nodes.find(
      ({ subscriptionRole }) => subscriptionRole === 'platform',
    );
    if (!platform) throw new Error('The sample needs a platform subscription.');
    platform.subscriptionRole = 'workload';
    expect(
      analyseProject(project, asOf).ruleResults.find(
        ({ ruleId, state }) =>
          ruleId === 'consistency.subscription-placement' &&
          state === 'triggered',
      ),
    ).toMatchObject({ classification: 'consistency' });
  });
});

describe('authored analysis and compatibility', () => {
  it('round-trips manual gaps and reviews, then rekeys copied review links', async () => {
    const project = fictionalProject();
    const result = analyseProject(project, asOf).gaps.find(
      ({ type }) => type === 'implementation',
    );
    if (!result) throw new Error('The sample needs an implementation gap.');
    const review: ResultReview = {
      key: result.key,
      title: result.title,
      disposition: 'deferred',
      reason: 'Wait for approval.',
      note: 'Keep the stakeholder note.',
      exceptionId: null,
    };
    const authored = editProjectSection(project, 'analysis', {
      ...project.analysis,
      reviews: [review],
      manualGaps: [
        {
          id: crypto.randomUUID(),
          title: 'Fictional manual gap',
          currentValue: 'Manual review',
          targetValue: 'Agree ownership',
          rationale: 'Potential gap suggested by the workshop.',
          decisionId: null,
        },
      ],
      evaluatedOn: asOf,
    });
    const reopened = (
      await readProjectFile(new Blob([serializeProject(authored)]))
    ).project;
    expect(reopened).toEqual(authored);
    expect(reopened.provenance.rulesetVersion).toBe(RULESET_VERSION);
    const copy = validateProject(copyProject(reopened, true));
    expect(copy.analysis.reviews[0]?.key).not.toBe(review.key);
    expect(
      analyseProject(copy, asOf).gaps.some(
        ({ key }) => key === copy.analysis.reviews[0]?.key,
      ),
    ).toBe(true);
    expect(copy.analysis.reviews[0]?.note).toBe(review.note);
    expect(copy.analysis.manualGaps[0]?.id).not.toBe(
      authored.analysis.manualGaps[0]?.id,
    );
    const reconsidered = editProjectSection(reopened, 'analysis', {
      ...reopened.analysis,
      comparisons: [],
    });
    expect(
      analyseProject(reconsidered, asOf).gaps.some(
        ({ key }) => key === review.key,
      ),
    ).toBe(false);
    expect(reconsidered.analysis.reviews).toEqual([review]);
  });

  it('protects hard constraints and rejects duplicate comparison keys', () => {
    const project = fictionalProject();
    project.analysis.reviews = [
      {
        key: 'rule:azure.management-group-depth:example',
        title: 'Azure management-group hierarchy depth',
        disposition: 'suppressed',
        reason: 'Fixture',
        note: '',
        exceptionId: null,
      },
    ];
    expect(() => validateProject(project)).toThrow('Only advisory');
    project.analysis.reviews = [];
    const first = project.analysis.comparisons[0];
    if (!first) throw new Error('The sample needs a comparison.');
    project.analysis.comparisons.push({ ...first, id: crypto.randomUUID() });
    expect(() => validateProject(project)).toThrow(
      'already use that comparison method',
    );
  });

  it('migrates WP04 without inferring comparisons or dropping existing target data', () => {
    const project = fictionalProject();
    const wp04 = {
      metadata: project.metadata,
      engagement: project.engagement,
      targetState: project.targetState,
      remediation: project.remediation,
      currentState: {
        ...project.currentState,
        topology: { nodes: [], relationships: [] },
      },
      schema: 'urn:msp-azure-blueprint:project:v1alpha3',
      schemaVersion: 'v1alpha3',
      provenance: { ...project.provenance, schemaVersion: 'v1alpha3' },
      analysis: { ruleResults: [], gaps: [], findings: [] },
    };
    const migrated = readVersionedProject(wp04);
    expect(migrated.schemaVersion).toBe('v1alpha5');
    expect(migrated.targetState).toEqual(wp04.targetState);
    expect(migrated.currentState).toEqual(wp04.currentState);
    expect(migrated.analysis.comparisons).toEqual([]);
  });
});
