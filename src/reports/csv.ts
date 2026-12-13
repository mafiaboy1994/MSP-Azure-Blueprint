import { severities } from '../analysis/analysis';
import { assessmentAreas } from '../assessment/catalogue';
import {
  actionKinds,
  actionStatuses,
  effortBands,
  priorities,
} from '../planning/planning';
import { decisionStatuses } from '../target/target';
import type { ReportSnapshot } from './report';

function quoteCell(value: string): string {
  const firstContent = value
    .normalize('NFKC')
    .replace(/^[\s\p{Cc}\p{Cf}']*/u, '');
  const beginsWithFormula = /^[=+@-]/u.test(firstContent);
  const beginsWithControl = /^[\p{Cc}\p{Cf}]/u.test(value);
  const cleaned = value.replace(/\p{Cc}/gu, (character) =>
    ['\r', '\n', '\t'].includes(character) ? character : '\uFFFD',
  );
  // A visible prefix keeps formula-like content as text in the exported cell.
  return (
    '"' +
    (beginsWithFormula || beginsWithControl ? 'Text: ' : '') +
    cleaned.replaceAll('"', '""') +
    '"'
  );
}

function serializeCsv(header: string[], rows: string[][]): string {
  return (
    '\uFEFF' +
    [header, ...rows].map((row) => row.map(quoteCell).join(',')).join('\r\n') +
    '\r\n'
  );
}

const provenanceColumns = [
  'Record type',
  'Project ID',
  'Project name',
  'Project revision',
  'Application version',
  'Schema version',
  'Catalogue version',
  'Ruleset version',
  'Evaluation date',
  'Generated at (UTC)',
];

function documentCsv(
  report: ReportSnapshot,
  kind: string,
  columns: string[],
  rows: string[][],
) {
  const { project } = report;
  const provenance = [
    project.metadata.id,
    project.metadata.name,
    String(report.revision),
    report.applicationVersion,
    project.schemaVersion,
    project.provenance.catalogueVersion,
    report.evaluation.rulesetVersion,
    report.evaluatedOn,
    report.generatedAt,
  ];
  const records = rows.length
    ? rows.map((row) => [kind, ...provenance, ...row])
    : [['Report metadata', ...provenance, ...columns.map(() => '')]];
  return serializeCsv([...provenanceColumns, ...columns], records);
}

export function remediationCsv(report: ReportSnapshot): string {
  const columns = [
    'Action ID',
    'Title',
    'Desired outcome',
    'Design area',
    'Action type',
    'Priority',
    'Suggested priority',
    'Priority basis',
    'Priority override rationale',
    'Inherited severity',
    'Linked finding confidence',
    'Effort band',
    'Owner',
    'Status',
    'Dependency IDs',
    'Related finding IDs',
    'Related requirement IDs',
    'Delivery phase',
    'Prerequisites',
    'Acceptance criteria',
    'Notes',
  ];
  return documentCsv(
    report,
    'Action',
    columns,
    report.actions.map(
      ({ action, priority, suggested, severity, confidence, designAreas }) => [
        action.id,
        action.title,
        action.outcome,
        designAreas.join('; '),
        actionKinds[action.kind],
        priority ? priorities[priority] : 'Unprioritised',
        suggested.priority ? priorities[suggested.priority] : 'Unprioritised',
        suggested.reason,
        action.priorityOverride?.rationale ?? '',
        severity ? severities[severity] : '',
        confidence.join('; '),
        effortBands[action.effort],
        action.owner,
        actionStatuses[action.status],
        action.dependencyIds.join('; '),
        action.findingIds.join('; '),
        action.requirementIds.join('; '),
        action.phase,
        action.prerequisites,
        action.acceptanceCriteria,
        action.notes,
      ],
    ),
  );
}

export function decisionsCsv(report: ReportSnapshot): string {
  const columns = [
    'Decision ID',
    'Statement',
    'Design area',
    'Status',
    'Rationale',
    'Alternatives',
    'Trade-offs',
    'Owner',
    'Decision date',
    'Affected components',
    'Affected component IDs',
    'Scope note',
    'Related requirement IDs',
    'Superseding decision ID',
  ];
  const components = new Map(
    report.project.targetState.topology.nodes.map(({ id, name }) => [id, name]),
  );
  const areas = new Map<string, string>(
    assessmentAreas.map(({ id, title }) => [id, title]),
  );
  return documentCsv(
    report,
    'Decision',
    columns,
    report.project.targetState.designDecisions.map((decision) => [
      decision.id,
      decision.statement,
      areas.get(decision.designArea) ?? '',
      decisionStatuses[decision.status],
      decision.rationale,
      decision.alternatives,
      decision.tradeOffs,
      decision.owner,
      decision.decidedOn ?? '',
      decision.scopeNodeIds.map((id) => components.get(id)).join('; '),
      decision.scopeNodeIds.join('; '),
      decision.scopeNote,
      decision.requirementIds.join('; '),
      decision.supersededById ?? '',
    ]),
  );
}
