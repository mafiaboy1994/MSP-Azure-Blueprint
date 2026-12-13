import { Validator } from '@cfworker/json-schema';
import type { Schema } from '@cfworker/json-schema';
import {
  emptyAnalysis,
  RULESET_VERSION,
  suppressibleKey,
} from '../analysis/analysis';
import { assessmentItems, CATALOGUE_VERSION } from '../assessment/catalogue';
import { architectureIssue } from '../architecture/architecture';
import { planningIssue } from '../planning/planning';
import { inventoryEvidenceIssue } from '../inventory/inventory-evidence';
import { InventoryValidationError } from '../inventory/inventory-summary';
import inventorySummarySchema from '../inventory/inventory-summary.v1alpha1.schema.json' with { type: 'json' };
import { containsMarkup } from '../plain-text';
import { targetIssue, topologyIssue } from '../target/target';
import { PROJECT_SCHEMA, PROJECT_VERSION } from './project';
import type { Project } from './project';
import legacySchema from './project.v1alpha1.schema.json' with { type: 'json' };
import assessmentSchema from './project.v1alpha2.schema.json' with { type: 'json' };
import targetSchema from './project.v1alpha3.schema.json' with { type: 'json' };
import analysisSchema from './project.v1alpha4.schema.json' with { type: 'json' };
import architectureSchema from './project.v1alpha5.schema.json' with { type: 'json' };
import planningSchema from './project.v1alpha6.schema.json' with { type: 'json' };
import schema from './project.v1alpha7.schema.json' with { type: 'json' };

export const MAX_PROJECT_BYTES = 1024 * 1024;
export const PROJECT_SIZE_LABEL = '1 MiB';
const MAX_DEPTH = 12;
const invalidKeys = new Set(['__proto__', 'constructor', 'prototype']);
const validator = new Validator(schema as Schema, '2020-12');
const legacyValidator = new Validator(legacySchema as Schema, '2020-12');
const metadataValidator = new Validator(
  {
    $ref: legacySchema.$id + '#/properties/metadata',
  } as Schema,
  '2020-12',
);
metadataValidator.addSchema(legacySchema as Schema);
const assessmentValidator = new Validator(
  assessmentSchema as Schema,
  '2020-12',
);
assessmentValidator.addSchema(legacySchema as Schema);
const targetValidator = new Validator(targetSchema as Schema, '2020-12');
targetValidator.addSchema(legacySchema as Schema);
targetValidator.addSchema(assessmentSchema as Schema);
const analysisValidator = new Validator(analysisSchema as Schema, '2020-12');
analysisValidator.addSchema(legacySchema as Schema);
analysisValidator.addSchema(assessmentSchema as Schema);
analysisValidator.addSchema(targetSchema as Schema);
const architectureValidator = new Validator(
  architectureSchema as Schema,
  '2020-12',
);
const planningValidator = new Validator(planningSchema as Schema, '2020-12');
for (const version of [
  legacySchema,
  assessmentSchema,
  targetSchema,
  analysisSchema,
]) {
  architectureValidator.addSchema(version as Schema);
  planningValidator.addSchema(version as Schema);
  validator.addSchema(version as Schema);
}
planningValidator.addSchema(architectureSchema as Schema);
validator.addSchema(architectureSchema as Schema);
validator.addSchema(planningSchema as Schema);
validator.addSchema(inventorySummarySchema as Schema);

type Document = Record<string, unknown>;
type Migration = { to: string; transform: (input: Document) => Document };

const migrations = new Map<string, Migration>([
  [
    'v1alpha1',
    {
      to: 'v1alpha2',
      transform: (input) => {
        if (!legacyValidator.validate(input).valid) {
          throw new ProjectFileError(
            'The project does not match the v1alpha1 schema.',
          );
        }
        return {
          ...input,
          schema: assessmentSchema.$id,
          schemaVersion: 'v1alpha2',
          engagement: { ...(input.engagement as Document), purpose: '' },
          provenance: {
            ...(input.provenance as Document),
            schemaVersion: 'v1alpha2',
            catalogueVersion: CATALOGUE_VERSION,
          },
        };
      },
    },
  ],
  [
    'v1alpha2',
    {
      to: 'v1alpha3',
      transform: (input) => {
        if (!assessmentValidator.validate(input).valid) {
          throw new ProjectFileError(
            'The project does not match the v1alpha2 schema.',
          );
        }
        return {
          ...input,
          schema: targetSchema.$id,
          schemaVersion: 'v1alpha3',
          provenance: {
            ...(input.provenance as Document),
            schemaVersion: 'v1alpha3',
          },
        };
      },
    },
  ],
  [
    'v1alpha3',
    {
      to: 'v1alpha4',
      transform: (input) => {
        if (!targetValidator.validate(input).valid) {
          throw new ProjectFileError(
            'The project does not match the v1alpha3 schema.',
          );
        }
        return {
          ...input,
          schema: analysisSchema.$id,
          schemaVersion: 'v1alpha4',
          analysis: emptyAnalysis(),
          provenance: {
            ...(input.provenance as Document),
            schemaVersion: 'v1alpha4',
          },
        };
      },
    },
  ],
  [
    'v1alpha4',
    {
      to: 'v1alpha5',
      transform: (input) => {
        if (!analysisValidator.validate(input).valid) {
          throw new ProjectFileError(
            'The project does not match the v1alpha4 schema.',
          );
        }
        return {
          ...input,
          schema: architectureSchema.$id,
          schemaVersion: 'v1alpha5',
          architecture: { mappings: [] },
          provenance: {
            ...(input.provenance as Document),
            schemaVersion: 'v1alpha5',
          },
        };
      },
    },
  ],
  [
    'v1alpha5',
    {
      to: 'v1alpha6',
      transform: (input) => {
        if (!architectureValidator.validate(input).valid) {
          throw new ProjectFileError(
            'The project does not match the v1alpha5 schema.',
          );
        }
        return {
          ...input,
          schema: planningSchema.$id,
          schemaVersion: 'v1alpha6',
          provenance: {
            ...(input.provenance as Document),
            schemaVersion: 'v1alpha6',
          },
        };
      },
    },
  ],
  [
    'v1alpha6',
    {
      to: PROJECT_VERSION,
      transform: (input) => {
        if (!planningValidator.validate(input).valid) {
          throw new ProjectFileError(
            'The project does not match the v1alpha6 schema.',
          );
        }
        return {
          ...input,
          schema: PROJECT_SCHEMA,
          schemaVersion: PROJECT_VERSION,
          inventoryEvidence: [],
          provenance: {
            ...(input.provenance as Document),
            schemaVersion: PROJECT_VERSION,
          },
        };
      },
    },
  ],
]);

export class ProjectFileError extends Error {}

function isDocument(value: unknown): value is Document {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function inspectData(value: unknown, depth = 0): void {
  if (depth > MAX_DEPTH)
    throw new ProjectFileError('The project data is nested too deeply.');
  if (typeof value === 'string' && containsMarkup(value)) {
    throw new ProjectFileError(
      'Project text must be plain text. Remove HTML markup and try again.',
    );
  }
  if (Array.isArray(value)) {
    for (const item of value) inspectData(item, depth + 1);
  } else if (isDocument(value)) {
    for (const [key, item] of Object.entries(value)) {
      if (invalidKeys.has(key))
        throw new ProjectFileError(
          'The project contains an unsupported property name.',
        );
      inspectData(item, depth + 1);
    }
  }
}

export function validateProject(input: unknown): Project {
  inspectData(input);
  const result = validator.validate(input);
  if (!result.valid) {
    const location = result.errors[0]?.instanceLocation;
    const field = location?.match(/^#?(\/[a-zA-Z0-9/]+)$/)?.[1];
    throw new ProjectFileError(
      'The project does not match the ' +
        PROJECT_VERSION +
        ' schema' +
        (field ? ' at ' + field : '') +
        '.',
    );
  }

  const project = input as Project;
  validateMetadataDates(project.metadata);
  validateAuthoredRecords(project);
  try {
    const evidenceIssue = inventoryEvidenceIssue(project.inventoryEvidence);
    if (evidenceIssue) throw new ProjectFileError(evidenceIssue);
  } catch (error) {
    if (error instanceof InventoryValidationError) {
      const path = error.path.startsWith('#/inventoryEvidence/')
        ? ' at ' + error.path
        : '';
      throw new ProjectFileError(
        'Invalid inventory evidence' + path + '. ' + error.message,
      );
    }
    throw error;
  }
  return project;
}

export function readProjectMetadata(input: unknown): Project['metadata'] {
  inspectData(input);
  if (!metadataValidator.validate(input).valid)
    throw new ProjectFileError('The saved project details could not be read.');
  const metadata = input as Project['metadata'];
  validateMetadataDates(metadata);
  return metadata;
}

function validateMetadataDates({
  createdAt,
  updatedAt,
}: Project['metadata']): void {
  if (readTimestamp(updatedAt) < readTimestamp(createdAt)) {
    throw new ProjectFileError(
      'The updated date must be on or after the created date.',
    );
  }
}

function validateAuthoredRecords(project: Project): void {
  const { engagement, currentState, targetState, analysis, architecture } =
    project;
  const records = [
    ...engagement.requirements,
    ...engagement.stakeholders,
    ...engagement.assumptions,
    ...engagement.scope,
    ...currentState.assessmentResponses,
    ...currentState.evidenceReferences,
    ...currentState.topology.nodes,
    ...currentState.topology.relationships,
    ...targetState.topology.nodes,
    ...targetState.topology.relationships,
    ...targetState.designDecisions,
    ...targetState.exceptions,
    ...analysis.comparisons,
    ...analysis.manualGaps,
    ...analysis.findings,
    ...project.remediation.actions,
    ...architecture.mappings,
  ];
  const ids = new Set([project.metadata.id.toLowerCase()]);
  for (const { id } of records) {
    const key = id.toLowerCase();
    if (ids.has(key))
      throw new ProjectFileError(
        'Project records must have unique identifiers.',
      );
    ids.add(key);
  }

  const items = new Map(assessmentItems.map((item) => [item.id, item]));
  const seenItems = new Set<string>();
  const evidenceIds = new Set(
    currentState.evidenceReferences.map((evidence) => evidence.id),
  );
  for (const response of currentState.assessmentResponses) {
    if (items.get(response.itemId)?.areaId !== response.designArea) {
      throw new ProjectFileError(
        'An assessment answer does not match its catalogue item and area.',
      );
    }
    if (seenItems.has(response.itemId)) {
      throw new ProjectFileError(
        'Only one answer can be saved for each assessment question.',
      );
    }
    seenItems.add(response.itemId);
    if (response.evidenceIds.some((id) => !evidenceIds.has(id))) {
      throw new ProjectFileError(
        'An assessment answer refers to missing evidence.',
      );
    }
    validateDate(response.assessedOn);
  }

  for (const evidence of currentState.evidenceReferences) {
    validateDate(evidence.observedOn);
    validateDate(evidence.reviewedOn);
    if (
      evidence.observedOn &&
      evidence.reviewedOn &&
      evidence.reviewedOn < evidence.observedOn
    ) {
      throw new ProjectFileError(
        'The evidence review date must be on or after the source date.',
      );
    }
    if (evidence.type === 'url') {
      let url: URL | undefined;
      try {
        url = new URL(evidence.locator);
      } catch {
        /* Report the same error for an invalid or unsupported URL. */
      }
      if (
        !url ||
        !['https:', 'http:'].includes(url.protocol) ||
        url.username ||
        url.password
      ) {
        throw new ProjectFileError(
          'Enter an HTTP or HTTPS evidence URL without sign-in details.',
        );
      }
    }
  }

  for (const decision of targetState.designDecisions)
    validateDate(decision.decidedOn);
  for (const exception of targetState.exceptions) {
    validateDate(exception.approvedOn);
    validateDate(exception.reviewOn);
  }
  const issue = targetIssue(
    targetState,
    new Set(engagement.requirements.map(({ id }) => id)),
  );
  if (issue) throw new ProjectFileError(issue);
  const currentIssue = topologyIssue(currentState.topology);
  if (currentIssue) throw new ProjectFileError(currentIssue);
  const mappingIssue = architectureIssue(
    currentState.topology,
    targetState.topology,
    architecture,
    evidenceIds,
  );
  if (mappingIssue) throw new ProjectFileError(mappingIssue);
  validateAnalysis(project);
  const issueWithPlan = planningIssue(project);
  if (issueWithPlan) throw new ProjectFileError(issueWithPlan);
}

function validateAnalysis(project: Project): void {
  const { analysis, targetState, provenance } = project;
  validateDate(analysis.evaluatedOn);
  if (analysis.evaluatedOn && provenance.rulesetVersion !== RULESET_VERSION) {
    throw new ProjectFileError(
      'This evaluation references an unsupported ruleset.',
    );
  }
  const decisions = new Set(targetState.designDecisions.map(({ id }) => id));
  const items = new Set(assessmentItems.map(({ id }) => id));
  const pairs = new Set<string>();
  for (const comparison of analysis.comparisons) {
    if (!items.has(comparison.itemId))
      throw new ProjectFileError(
        'A comparison refers to a missing assessment question.',
      );
    if (!decisions.has(comparison.decisionId)) {
      throw new ProjectFileError(
        'A comparison refers to a missing target decision. Remove the comparison before removing that decision.',
      );
    }
    const pair = [
      comparison.itemId,
      comparison.decisionId,
      comparison.method,
    ].join(':');
    if (pairs.has(pair))
      throw new ProjectFileError(
        'This question and decision already use that comparison method.',
      );
    pairs.add(pair);
  }
  for (const gap of analysis.manualGaps) {
    if (gap.decisionId && !decisions.has(gap.decisionId))
      throw new ProjectFileError(
        'A manual gap refers to a missing target decision.',
      );
  }
  const reviewKeys = new Set<string>();
  const exceptions = new Set(targetState.exceptions.map(({ id }) => id));
  for (const review of analysis.reviews) {
    if (reviewKeys.has(review.key))
      throw new ProjectFileError('Only one review can be saved per result.');
    reviewKeys.add(review.key);
    if (
      review.exceptionId &&
      (!suppressibleKey(review.key) || !exceptions.has(review.exceptionId))
    ) {
      throw new ProjectFileError(
        'A rule review must link an existing exception to an advisory recommendation. Unlink the review before removing the exception.',
      );
    }
    if (
      review.disposition === 'suppressed' &&
      (!suppressibleKey(review.key) || !review.reason.trim())
    ) {
      throw new ProjectFileError(
        'Only advisory recommendations can be suppressed, with a rationale.',
      );
    }
  }
  for (const { origin } of analysis.findings) {
    if (!origin.rule) continue;
    validateDate(origin.rule.evaluatedOn);
    for (const source of origin.rule.sources) validateDate(source.reviewedOn);
  }
}

function validateDate(date: string | null): void {
  if (date !== null) {
    const time = Date.parse(date);
    if (
      !Number.isFinite(time) ||
      new Date(time).toISOString().slice(0, 10) !== date
    ) {
      throw new ProjectFileError(
        'The project contains an invalid calendar date.',
      );
    }
  }
}

function readTimestamp(timestamp: string): number {
  const time = Date.parse(timestamp);
  if (
    !Number.isFinite(time) ||
    new Date(time).toISOString().slice(0, 19) !== timestamp.slice(0, 19)
  ) {
    throw new ProjectFileError('The project contains an invalid timestamp.');
  }
  return time;
}

export function readVersionedProject(input: unknown): Project {
  if (
    !isDocument(input) ||
    !Object.hasOwn(input, 'schemaVersion') ||
    typeof input.schemaVersion !== 'string'
  ) {
    throw new ProjectFileError(
      'A project JSON file must declare its schema version.',
    );
  }

  let current = input;
  let version = input.schemaVersion;
  if (version === PROJECT_VERSION) return validateProject(current);

  inspectData(current);
  const visited = new Set<string>();
  while (version !== PROJECT_VERSION) {
    const migration = migrations.get(version);
    if (!migration) {
      throw new ProjectFileError(
        'This project uses an unsupported schema version. This app supports ' +
          PROJECT_VERSION +
          '.',
      );
    }
    if (visited.has(version))
      throw new ProjectFileError('The project migration could not complete.');
    visited.add(version);
    current = migration.transform(current);
    version = migration.to;
    if (current.schemaVersion !== version) {
      throw new ProjectFileError(
        'The project migration did not produce the expected schema version.',
      );
    }
  }
  return validateProject(current);
}

export async function readProjectFile(
  file: Pick<Blob, 'size' | 'text'>,
): Promise<{ project: Project; migratedFrom?: string }> {
  if (file.size > MAX_PROJECT_BYTES) {
    throw new ProjectFileError(
      'Choose a project JSON file of ' + PROJECT_SIZE_LABEL + ' or less.',
    );
  }
  let text: string;
  try {
    text = await file.text();
  } catch {
    throw new ProjectFileError(
      'The selected file could not be read. Choose it again and retry.',
    );
  }

  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    throw new ProjectFileError('The selected file is not valid JSON.');
  }
  const project = readVersionedProject(input);
  const version = (input as Document).schemaVersion as string;
  return {
    project,
    migratedFrom: version === PROJECT_VERSION ? undefined : version,
  };
}

export function serializeProject(project: Project): string {
  return portableJson(validateProject(project));
}

export function portableJson(project: Project): string {
  function sortFields(_key: string, value: unknown) {
    if (!isDocument(value)) return value;
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, value[key]]),
    );
  }

  const encoder = new TextEncoder();
  const formatted = JSON.stringify(project, sortFields, 2) + '\n';
  if (encoder.encode(formatted).length <= MAX_PROJECT_BYTES) return formatted;

  const compact = JSON.stringify(project, sortFields) + '\n';
  if (encoder.encode(compact).length > MAX_PROJECT_BYTES) {
    throw new ProjectFileError(
      'The project exceeds ' +
        PROJECT_SIZE_LABEL +
        '. Shorten long notes or remove unused records.',
    );
  }
  return compact;
}
