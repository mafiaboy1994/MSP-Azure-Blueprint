import { describe, expect, it } from 'vitest';
import { analyseProject } from '../analysis/evaluate';
import { fictionalProject } from '../assessment/fictional-project';
import { createFinding, findingCandidates } from '../planning/planning';
import type { RemediationAction } from '../planning/planning';
import { editProjectSection, newProject } from '../projects/project';
import { readProjectFile, serializeProject } from '../projects/project-file';
import { decisionsCsv, remediationCsv } from './csv';
import { buildReport } from './report';

const generatedAt = '2026-12-12T19:53:00.000Z';

function action(overrides: Partial<RemediationAction> = {}): RemediationAction {
  return {
    id: crypto.randomUUID(),
    title: 'Review the fictional delivery sequence',
    outcome: 'Confirm the delivery scope.',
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
    ...overrides,
  };
}

function csvRecords(csv: string) {
  expect(csv.startsWith('\uFEFF')).toBe(true);
  const rows: string[][] = [];
  let row: string[] = [];
  let length = 1;
  for (const match of csv.matchAll(/"((?:[^"]|"")*)"([,]|\r\n)/gu)) {
    expect(match.index).toBe(length);
    length += match[0].length;
    row.push((match[1] ?? '').replaceAll('""', '"'));
    if (match[2] === '\r\n') {
      rows.push(row);
      row = [];
    }
  }
  expect(length).toBe(csv.length);
  const [header = [], ...records] = rows;
  return records.map((record) => {
    expect(record).toHaveLength(header.length);
    return Object.fromEntries(
      header.map((column, index) => [column, record[index]]),
    );
  });
}

describe('project report and exports', () => {
  it('builds from a detached revision, retaining recorded states and relationships', () => {
    const example = fictionalProject();
    const project = editProjectSection(example, 'analysis', {
      ...example.analysis,
      evaluatedOn: '2026-12-22',
    });
    const report = buildReport({ project, revision: 14 }, generatedAt);
    expect(report).toMatchObject({
      revision: 14,
      generatedAt,
      evaluatedOn: '2026-12-22',
      evaluationDateSaved: true,
      assessmentPeriod: { startsOn: '2026-12-12', endsOn: '2026-12-12' },
      coverage: { states: { notApplicable: 1, unknown: 1 } },
    });
    expect(
      report.architecture.changes.some(({ state }) => state === 'moved'),
    ).toBe(true);
    expect(
      report.areas
        .flatMap(({ observations }) => observations)
        .find(({ id }) => id === 'management.logging')?.response?.state,
    ).toBe('unknown');
    project.metadata.name = 'A later saved revision';
    expect(report.project.metadata.name).toBe('Northwind Cycle Works');
    expect(report.evaluation.rulesetVersion).toBe('1.0.0');
  });

  it('retains provenance for exports with no records and does not invent an assessment date', () => {
    const report = buildReport(
      {
        project: newProject({ name: 'Fictional empty engagement' }),
        revision: 1,
      },
      generatedAt,
    );
    expect(report.assessmentPeriod).toBeNull();
    expect(report.evaluationDateSaved).toBe(false);
    expect(report.evaluatedOn).toBe('2026-12-12');
    for (const csv of [decisionsCsv(report), remediationCsv(report)]) {
      expect(csvRecords(csv)).toEqual([
        expect.objectContaining({
          'Record type': 'Report metadata',
          'Project revision': '1',
          'Application version': report.applicationVersion,
          'Schema version': 'v1alpha6',
          'Catalogue version': '1.0.0',
          'Ruleset version': '1.0.0',
          'Evaluation date': '2026-12-12',
          'Generated at (UTC)': generatedAt,
        }),
      ]);
    }
  });

  it('exports related decisions and delivery actions with their authored links and priority basis', () => {
    const project = fictionalProject();
    const [decision] = project.targetState.designDecisions;
    const source = findingCandidates(
      project,
      analyseProject(project, '2026-12-12'),
    ).find(({ origin }) => origin.classification === 'implementation');
    if (!decision || !source) throw new Error('Missing fictional records.');
    const finding = createFinding(source);
    finding.severity = 'high';
    finding.confidence = 'medium';
    project.analysis.findings.push(finding);
    const discovery = action({ kind: 'evidence' });
    const delivery = action({
      priorityOverride: {
        priority: 'medium',
        rationale: 'Wait for the dependency inventory.',
      },
      findingIds: [finding.id],
      dependencyIds: [discovery.id],
      requirementIds: [...decision.requirementIds],
      acceptanceCriteria: 'Approve the scope.',
    });
    project.remediation.actions.push(discovery, delivery);
    const report = buildReport({ project, revision: 7 }, generatedAt);
    const [decisionRow] = csvRecords(decisionsCsv(report));
    const [firstAction, secondAction] = csvRecords(remediationCsv(report));
    expect(decisionRow).toMatchObject({
      'Decision ID': decision.id,
      'Design area': 'Resource organisation',
      Status: 'Accepted',
      'Affected components': 'Production workloads; Test workloads',
      'Related requirement IDs': decision.requirementIds.join('; '),
      'Project revision': '7',
    });
    expect(firstAction).toMatchObject({
      'Action ID': delivery.id,
      Priority: 'Medium',
      'Suggested priority': 'High',
      'Inherited severity': 'High',
      'Linked finding confidence': 'Medium',
      'Priority override rationale': 'Wait for the dependency inventory.',
      'Dependency IDs': discovery.id,
      'Related finding IDs': finding.id,
      'Acceptance criteria': 'Approve the scope.',
      'Project revision': decisionRow?.['Project revision'],
      'Generated at (UTC)': decisionRow?.['Generated at (UTC)'],
    });
    expect(secondAction).toMatchObject({
      Priority: 'Unprioritised',
      'Action type': 'Evidence gathering',
      Owner: '',
    });
  });

  it('neutralises formula-like text and retains quoted delimiters and line breaks in their cells', () => {
    const project = fictionalProject();
    const [decision] = project.targetState.designDecisions;
    if (!decision) throw new Error('Missing fictional decision.');
    decision.statement = '  ＋1';
    decision.rationale = 'A fictional note, "quoted"; next line\r\nSecond line';
    decision.alternatives = '\t=1';
    decision.tradeOffs = '\u200B-1';
    decision.owner = "'@example";
    project.remediation.actions.push(
      action({
        title: '=1+1',
        owner: '\u0000@alias',
        notes: 'First line\nSecond line, "quoted"',
      }),
    );
    const report = buildReport({ project, revision: 11 }, generatedAt);
    const decisionRows = csvRecords(decisionsCsv(report));
    const actionRows = csvRecords(remediationCsv(report));
    expect(decisionRows).toHaveLength(
      project.targetState.designDecisions.length,
    );
    expect(actionRows).toHaveLength(1);
    expect(decisionRows[0]).toMatchObject({
      Statement: 'Text:   ＋1',
      Rationale: decision.rationale,
      Alternatives: 'Text: \t=1',
      'Trade-offs': 'Text: \u200B-1',
      Owner: "Text: '@example",
    });
    expect(actionRows[0]).toMatchObject({
      Title: 'Text: =1+1',
      Owner: 'Text: \uFFFD@alias',
      Notes: 'First line\nSecond line, "quoted"',
    });
    expect(report.project.remediation.actions[0]?.title).toBe('=1+1');
  });

  it('writes portable JSON with stable object key ordering and preserves authored array order', async () => {
    const project = fictionalProject();
    const reversedKeys = {
      ...Object.fromEntries(Object.entries(project).reverse()),
      metadata: Object.fromEntries(Object.entries(project.metadata).reverse()),
    };
    const json = serializeProject(project);
    expect(serializeProject(reversedKeys as typeof project)).toBe(json);
    const reopened = await readProjectFile(new Blob([json]));
    expect(reopened.project).toEqual(project);
    expect(
      reopened.project.targetState.designDecisions.map(({ id }) => id),
    ).toEqual(project.targetState.designDecisions.map(({ id }) => id));
  });
});
