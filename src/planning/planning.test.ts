import { describe, expect, it } from 'vitest';
import { analyseProject } from '../analysis/evaluate';
import { fictionalProject } from '../assessment/fictional-project';
import { copyProject } from '../projects/project';
import {
  readProjectFile,
  readVersionedProject,
  serializeProject,
  validateProject,
} from '../projects/project-file';
import {
  canSuppressFinding,
  createFinding,
  findingCandidates,
  suggestedPriority,
} from './planning';
import type { RemediationAction } from './planning';

const date = '2026-12-12';

function setup() {
  const project = fictionalProject();
  const candidates = findingCandidates(project, analyseProject(project, date));
  const implementation = candidates.find(
    ({ origin }) => origin.classification === 'implementation',
  );
  const evidence = candidates.find(
    ({ origin }) => origin.classification === 'evidence',
  );
  if (!implementation || !evidence) throw new Error('Missing fictional gaps.');
  return { project, implementation, evidence };
}

function newAction(title: string): RemediationAction {
  return {
    id: crypto.randomUUID(),
    title,
    outcome: 'Record the outcome of the fictional exercise.',
    kind: 'implementation',
    findingIds: [],
    requirementIds: [],
    acceptanceCriteria: '',
    owner: '',
    priorityOverride: null,
    effort: 'unestimated',
    dependencyIds: [],
    prerequisites: '',
    phase: '',
    status: 'planned',
    notes: '',
  };
}

describe('finding triage and remediation', () => {
  it('carries forward assessor review notes and retains a finding when its candidate is resolved', () => {
    const { project, implementation } = setup();
    project.analysis.reviews.push({
      key: implementation.origin.key,
      title: implementation.origin.title,
      disposition: 'deferred',
      reason: 'Discuss the delivery window.',
      note: 'Fictional workshop follow-up.',
      exceptionId: null,
    });
    const candidates = findingCandidates(
      project,
      analyseProject(project, date),
    );
    const candidate = candidates.find(
      ({ origin }) => origin.key === implementation.origin.key,
    );
    if (!candidate) throw new Error('Missing reviewed gap.');
    const finding = createFinding(candidate);
    finding.severity = 'high';
    finding.confidence = 'medium';
    project.analysis.findings.push(finding);
    expect(finding).toMatchObject({
      disposition: 'deferred',
      reason: 'Discuss the delivery window.',
      context: 'Fictional workshop follow-up.',
      origin: {
        classification: 'implementation',
        subject: 'Are production and test workloads separated as intended?',
        comparison: { current: 'Not implemented', target: 'Implemented' },
      },
    });
    const answer = project.currentState.assessmentResponses.find(
      ({ itemId }) => itemId === 'organisation.separation',
    );
    if (!answer) throw new Error('Missing assessed separation question.');
    answer.state = 'implemented';
    const reevaluated = analyseProject(project, date);
    expect(reevaluated.gaps.some(({ key }) => key === finding.origin.key)).toBe(
      false,
    );
    expect(validateProject(project).analysis.findings[0]).toEqual(finding);
  });

  it('requires a meaningful suppression rationale, live register links, and unique origins', () => {
    const { project, implementation } = setup();
    const finding = createFinding(implementation);
    finding.disposition = 'suppressed';
    finding.reason = ' ';
    project.analysis.findings.push(finding);
    expect(() => validateProject(project)).toThrow('documented rationale');
    finding.reason = 'Handled through the fictional transition decision.';
    finding.exceptionId = project.targetState.exceptions[0]?.id ?? null;
    expect(validateProject(project).analysis.findings[0]).toEqual(finding);
    finding.evidenceIds.push(crypto.randomUUID());
    expect(() => validateProject(project)).toThrow('missing evidence');
    finding.evidenceIds.pop();
    project.analysis.findings.push(createFinding(implementation));
    expect(() => validateProject(project)).toThrow('one finding');
    project.analysis.findings.pop();
    const other = findingCandidates(
      project,
      analyseProject(project, date),
    ).find(({ origin }) => origin.rule && !canSuppressFinding(origin));
    if (!other) throw new Error('Missing validation candidate.');
    project.analysis.findings.push({
      ...createFinding(other),
      disposition: 'suppressed',
      reason: 'Attempt to dismiss a validation check.',
    });
    expect(() => validateProject(project)).toThrow('eligible finding');
  });

  it('preserves rule provenance and rejects substituted source links', async () => {
    const { project } = setup();
    const capability = project.targetState.topology.nodes.find(
      ({ kind }) => kind === 'platformCapability',
    );
    if (!capability) throw new Error('Missing platform capability.');
    capability.owner = '';
    const evaluation = analyseProject(project, date);
    const candidate = findingCandidates(project, evaluation).find(
      ({ origin }) => origin.classification === 'recommendation',
    );
    if (!candidate) throw new Error('Missing advisory recommendation.');
    const finding = createFinding(candidate);
    finding.disposition = 'suppressed';
    finding.reason = 'The assessor recorded the transition elsewhere.';
    project.analysis.findings.push(finding);
    const reopened = (
      await readProjectFile(new Blob([serializeProject(project)]))
    ).project;
    expect(reopened.analysis.findings[0]?.origin.rule).toMatchObject({
      ruleset: '1.0.0',
      evaluatedOn: date,
    });
    expect(analyseProject(reopened, date)).toEqual(evaluation);
    const source = finding.origin.rule?.sources[0];
    if (!source) throw new Error('Missing authoritative rule source.');
    source.url = 'javascript:alert(1)';
    expect(() => validateProject(project)).toThrow('schema');
  });

  it('round-trips shared actions and remaps finding, evidence, requirement and dependency links on copy', async () => {
    const { project, implementation, evidence } = setup();
    const finding = createFinding(implementation);
    finding.severity = 'blocker';
    const question = createFinding(evidence);
    question.disposition = 'evidence';
    project.analysis.findings.push(finding, question);
    const requirement = project.engagement.requirements[0];
    if (!requirement) throw new Error('Missing requirement.');
    const discovery = {
      ...newAction('Confirm log ownership'),
      kind: 'evidence' as const,
      findingIds: [question.id],
    };
    const delivery = {
      ...newAction('Prepare the target subscription'),
      findingIds: [finding.id, question.id],
      requirementIds: [requirement.id],
      dependencyIds: [discovery.id],
      priorityOverride: {
        priority: 'medium' as const,
        rationale: 'Agreed fictional delivery sequence.',
      },
    };
    project.remediation.actions.push(discovery, delivery);
    const ratings = new Map(
      project.analysis.findings.map((item) => [item.id, item]),
    );
    expect(suggestedPriority(discovery, ratings).priority).toBeNull();
    expect(suggestedPriority(delivery, ratings)).toMatchObject({
      priority: 'urgent',
      reason: expect.stringContaining('Blocker'),
    });
    const exported = (
      await readProjectFile(new Blob([serializeProject(project)]))
    ).project;
    expect(exported).toEqual(project);
    const copy = validateProject(copyProject(exported));
    const copiedFinding = copy.analysis.findings[0];
    expect(copiedFinding?.origin.key).not.toBe(finding.origin.key);
    expect(copiedFinding?.evidenceIds).toEqual([
      copy.currentState.evidenceReferences[0]?.id,
    ]);
    expect(copiedFinding?.decisionId).toBe(
      copy.targetState.designDecisions[0]?.id,
    );
    expect(copy.remediation.actions[1]).toMatchObject({
      findingIds: copy.analysis.findings.map(({ id }) => id),
      dependencyIds: [copy.remediation.actions[0]?.id],
      requirementIds: [copy.engagement.requirements[0]?.id],
      priorityOverride: delivery.priorityOverride,
    });
  });

  it('rejects cycles, missing links and undocumented priority overrides', () => {
    const { project } = setup();
    const first = newAction('Check fictional records');
    const second = newAction('Review the fictional scope');
    second.dependencyIds = [first.id];
    first.dependencyIds = [second.id];
    project.remediation.actions = [first, second];
    expect(() => validateProject(project)).toThrow('form a cycle');
    first.dependencyIds = [];
    first.findingIds = [crypto.randomUUID()];
    expect(() => validateProject(project)).toThrow('missing finding');
    first.findingIds = [];
    first.priorityOverride = { priority: 'high', rationale: ' ' };
    expect(() => validateProject(project)).toThrow(
      'rationale for the priority override',
    );
  });

  it('migrates WP06 without losing architecture or reviews, and validates the original version first', () => {
    const { project } = setup();
    const { inventoryEvidence, ...wp06 } = project;
    expect(inventoryEvidence).toEqual([]);
    const legacy = {
      ...wp06,
      schema: 'urn:msp-azure-blueprint:project:v1alpha5',
      schemaVersion: 'v1alpha5',
      provenance: { ...project.provenance, schemaVersion: 'v1alpha5' },
    };
    const migrated = readVersionedProject(legacy);
    expect(migrated.schemaVersion).toBe('v1alpha7');
    expect(migrated.architecture).toEqual(legacy.architecture);
    expect(migrated.analysis).toEqual(legacy.analysis);
    expect(migrated.remediation.actions).toEqual([]);
    expect(() =>
      readVersionedProject({
        ...legacy,
        remediation: { actions: [newAction('Unsupported in WP06')] },
      }),
    ).toThrow('v1alpha5 schema');
  });
});
