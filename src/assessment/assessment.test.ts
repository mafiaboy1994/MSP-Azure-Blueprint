import { describe, expect, it } from 'vitest';
import legacy from '../../e2e/fixtures/wp02-project.json' with { type: 'json' };
import { copyProject } from '../projects/project';
import {
  readProjectFile,
  readVersionedProject,
  serializeProject,
  validateProject,
} from '../projects/project-file';
import { coverageFor } from './assessment';
import {
  assessmentAreas,
  assessmentItems,
  CATALOGUE_VERSION,
} from './catalogue';
import { fictionalProject } from './fictional-project';

describe('assessment catalogue and coverage', () => {
  it('contains reproducibly identified questions in each of the eight design areas', () => {
    expect(assessmentAreas).toHaveLength(8);
    expect(assessmentItems).toHaveLength(16);
    expect(new Set(assessmentItems.map((item) => item.id)).size).toBe(16);
  });

  it('counts unknown as considered and excludes not applicable from coverage and evidence', () => {
    const project = fictionalProject();
    const counts = coverageFor(project.currentState.assessmentResponses);
    expect(counts).toEqual({
      states: {
        notAssessed: 12,
        unknown: 1,
        notImplemented: 1,
        partial: 1,
        implemented: 0,
        notApplicable: 1,
      },
      evidence: { none: 1, reported: 2, documented: 0, observed: 0 },
      applicable: 15,
      assessed: 3,
    });
    expect(
      coverageFor(project.currentState.assessmentResponses, 'identity'),
    ).toMatchObject({ applicable: 1, assessed: 0 });
    expect(coverageFor([], 'identity')).toMatchObject({
      applicable: 2,
      assessed: 0,
    });
  });

  it('validates the sample and preserves its authored records in a JSON round-trip', async () => {
    const project = fictionalProject();
    const result = await readProjectFile(new Blob([serializeProject(project)]));
    expect(result.project).toEqual(project);
    expect(result.migratedFrom).toBeUndefined();
    expect(result.project.currentState.topology.nodes).toHaveLength(6);
    expect(result.project.targetState.designDecisions).toHaveLength(2);
    expect(result.project.analysis.findings).toEqual([]);
  });

  it('regenerates record identifiers and reconnects linked evidence in copies', () => {
    const original = validateProject(fictionalProject());
    const copy = validateProject(copyProject(original, true));
    const evidence = original.currentState.evidenceReferences[0];
    const copiedEvidence = copy.currentState.evidenceReferences[0];
    expect(copiedEvidence?.id).not.toBe(evidence?.id);
    expect(copy.currentState.assessmentResponses[0]?.evidenceIds).toEqual([
      copiedEvidence?.id,
    ]);
    expect(copy.currentState.assessmentResponses[0]?.itemId).toBe(
      original.currentState.assessmentResponses[0]?.itemId,
    );
    expect(copy.engagement.requirements[0]?.id).not.toBe(
      original.engagement.requirements[0]?.id,
    );
    expect(copy.engagement.requirements[0]?.statement).toBe(
      original.engagement.requirements[0]?.statement,
    );
  });

  it('requires meaningful not-applicable rationale and intact evidence links', () => {
    const project = fictionalProject();
    const response = project.currentState.assessmentResponses.find(
      (answer) => answer.state === 'notApplicable',
    );
    if (!response) throw new Error('Missing not-applicable fixture.');
    response.applicabilityRationale = '   ';
    expect(() => validateProject(project)).toThrow('schema');
    response.applicabilityRationale = 'Outside the agreed scope.';
    project.currentState.evidenceReferences = [];
    expect(() => validateProject(project)).toThrow('missing evidence');
  });

  it('rejects duplicate or mismatched catalogue answers', () => {
    const project = fictionalProject();
    const first = project.currentState.assessmentResponses[0];
    if (!first) throw new Error('Missing answer fixture.');
    project.currentState.assessmentResponses.push({
      ...first,
      id: crypto.randomUUID(),
    });
    expect(() => validateProject(project)).toThrow('one answer');
    project.currentState.assessmentResponses.pop();
    first.designArea = 'billing';
    expect(() => validateProject(project)).toThrow('catalogue item');
  });

  it('validates evidence reference dates and link protocols', () => {
    const project = fictionalProject();
    const evidence = project.currentState.evidenceReferences[0];
    if (!evidence) throw new Error('Missing evidence fixture.');
    evidence.reviewedOn = '2026-12-11';
    expect(() => validateProject(project)).toThrow('review date');
    evidence.reviewedOn = null;
    evidence.type = 'url';
    evidence.locator = 'javascript:fixture';
    expect(() => validateProject(project)).toThrow('HTTP');
    evidence.locator = 'https://example.invalid/fictional';
    expect(validateProject(project)).toBe(project);
  });
});

describe('migration from WP02', () => {
  it('keeps the existing project identity, metadata, dates, and provenance', async () => {
    const migrated = await readProjectFile(new Blob([JSON.stringify(legacy)]));
    expect(migrated.migratedFrom).toBe('v1alpha1');
    expect(migrated.project.schemaVersion).toBe('v1alpha6');
    expect(migrated.project.metadata).toEqual(legacy.metadata);
    expect(migrated.project.engagement).toEqual({
      ...legacy.engagement,
      purpose: '',
    });
    expect(migrated.project.currentState).toEqual(legacy.currentState);
    expect(migrated.project.provenance).toEqual({
      ...legacy.provenance,
      schemaVersion: 'v1alpha6',
      catalogueVersion: CATALOGUE_VERSION,
    });
    expect(legacy.schemaVersion).toBe('v1alpha1');
  });

  it('rejects invalid earlier data before converting it', () => {
    expect(() =>
      readVersionedProject({
        ...legacy,
        engagement: { ...legacy.engagement, requirements: [{}] },
      }),
    ).toThrow('v1alpha1 schema');
  });
});
