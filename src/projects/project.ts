import appPackage from '../../package.json' with { type: 'json' };
import schema from './project.v1alpha1.schema.json' with { type: 'json' };
import { emptyAnalysis, RULESET_VERSION } from '../analysis/analysis';
import type { ProjectAnalysis } from '../analysis/analysis';
import type { ArchitectureDesign } from '../architecture/architecture';
import { CATALOGUE_VERSION } from '../assessment/catalogue';
import type { CurrentState } from '../assessment/assessment';
import type { Engagement } from '../engagement/engagement';
import type { InventoryEvidenceScope } from '../inventory/inventory-evidence';
import type { RemediationPlan } from '../planning/planning';
import type { TargetState } from '../target/target';

export const PROJECT_VERSION = 'v1alpha7';
export const APPLICATION_VERSION = appPackage.version;
export const PROJECT_SCHEMA =
  'urn:msp-azure-blueprint:project:' + PROJECT_VERSION;
export const MAX_PROJECT_NAME =
  schema.properties.metadata.properties.name.maxLength;
export const MAX_CUSTOMER_ALIAS =
  schema.properties.metadata.properties.customerAlias.maxLength;
export const MAX_DESCRIPTION =
  schema.properties.metadata.properties.description.maxLength;
const idPattern = new RegExp(schema.$defs.id.pattern);

export type ActiveProjectStatus = 'draft' | 'inReview' | 'agreed';
export type ProjectStatus = ActiveProjectStatus | 'archived';

export const statusName: Record<ProjectStatus, string> = {
  draft: 'Draft',
  inReview: 'In review',
  agreed: 'Agreed',
  archived: 'Archived',
};

export interface ProjectDetails {
  name: string;
  customerAlias?: string;
  description?: string;
  tags?: string[];
}

export interface Project {
  schema: typeof PROJECT_SCHEMA;
  schemaVersion: typeof PROJECT_VERSION;
  metadata: ProjectDetails & {
    id: string;
    status: ProjectStatus;
    archivedFrom?: ActiveProjectStatus;
    createdAt: string;
    updatedAt: string;
  };
  engagement: Engagement;
  currentState: CurrentState;
  targetState: TargetState;
  architecture: ArchitectureDesign;
  analysis: ProjectAnalysis;
  remediation: RemediationPlan;
  inventoryEvidence: InventoryEvidenceScope[];
  provenance: {
    applicationVersion: string;
    schemaVersion: typeof PROJECT_VERSION;
    catalogueVersion: typeof CATALOGUE_VERSION;
    rulesetVersion: string | null;
    originProjectId?: string;
  };
}

export function isProjectId(value: string): boolean {
  return value.length === schema.$defs.id.maxLength && idPattern.test(value);
}

export function newProject(details: ProjectDetails): Project {
  const timestamp = new Date().toISOString();

  return {
    schema: PROJECT_SCHEMA,
    schemaVersion: PROJECT_VERSION,
    metadata: {
      ...details,
      id: crypto.randomUUID(),
      status: 'draft',
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    engagement: {
      purpose: '',
      requirements: [],
      stakeholders: [],
      assumptions: [],
      scope: [],
    },
    currentState: {
      assessmentResponses: [],
      topology: { nodes: [], relationships: [] },
      evidenceReferences: [],
    },
    targetState: {
      designDecisions: [],
      topology: { nodes: [], relationships: [] },
      exceptions: [],
    },
    analysis: emptyAnalysis(),
    architecture: { mappings: [] },
    remediation: { actions: [] },
    inventoryEvidence: [],
    provenance: {
      applicationVersion: APPLICATION_VERSION,
      schemaVersion: PROJECT_VERSION,
      catalogueVersion: CATALOGUE_VERSION,
      rulesetVersion: null,
    },
  };
}

export function copyProject(source: Project, duplicate = false): Project {
  const copy = structuredClone(source);
  const timestamp = new Date().toISOString();
  const suffix = ' (copy)';

  copy.provenance.originProjectId ??= source.metadata.id;
  copy.metadata.id = crypto.randomUUID();
  copy.metadata.createdAt = timestamp;
  copy.metadata.updatedAt = timestamp;

  const idMap = new Map<string, string>();
  const entities = [
    ...copy.engagement.requirements,
    ...copy.engagement.stakeholders,
    ...copy.engagement.assumptions,
    ...copy.engagement.scope,
    ...copy.currentState.assessmentResponses,
    ...copy.currentState.evidenceReferences,
    ...copy.currentState.topology.nodes,
    ...copy.currentState.topology.relationships,
    ...copy.targetState.topology.nodes,
    ...copy.targetState.topology.relationships,
    ...copy.targetState.designDecisions,
    ...copy.targetState.exceptions,
    ...copy.analysis.comparisons,
    ...copy.analysis.manualGaps,
    ...copy.analysis.findings,
    ...copy.remediation.actions,
    ...copy.architecture.mappings,
  ];
  for (const entity of entities) {
    const id = crypto.randomUUID();
    idMap.set(entity.id, id);
    entity.id = id;
  }
  function remap(id: string): string {
    const nextId = idMap.get(id);
    if (!nextId) throw new Error('Cannot copy a project with missing records.');
    return nextId;
  }
  function remapResultKey(key: string): string {
    const subject = key.lastIndexOf(':') + 1;
    const mapped = idMap.get(key.slice(subject));
    return mapped ? key.slice(0, subject) + mapped : key;
  }
  for (const response of copy.currentState.assessmentResponses) {
    response.evidenceIds = response.evidenceIds.map(remap);
  }
  for (const node of copy.currentState.topology.nodes) {
    node.evidenceIds = node.evidenceIds.map(remap);
  }
  for (const link of [
    ...copy.currentState.topology.relationships,
    ...copy.targetState.topology.relationships,
  ]) {
    link.parentId = remap(link.parentId);
    link.childId = remap(link.childId);
  }
  for (const decision of copy.targetState.designDecisions) {
    decision.requirementIds = decision.requirementIds.map(remap);
    decision.scopeNodeIds = decision.scopeNodeIds.map(remap);
    if (decision.supersededById)
      decision.supersededById = remap(decision.supersededById);
  }
  for (const exception of copy.targetState.exceptions) {
    exception.scopeNodeIds = exception.scopeNodeIds.map(remap);
    if (exception.decisionId)
      exception.decisionId = remap(exception.decisionId);
  }
  for (const comparison of copy.analysis.comparisons) {
    comparison.decisionId = remap(comparison.decisionId);
  }
  for (const gap of copy.analysis.manualGaps) {
    if (gap.decisionId) gap.decisionId = remap(gap.decisionId);
  }
  for (const review of copy.analysis.reviews) {
    review.key = remapResultKey(review.key);
    if (review.exceptionId) review.exceptionId = remap(review.exceptionId);
  }
  for (const finding of copy.analysis.findings) {
    finding.origin.key = remapResultKey(finding.origin.key);
    finding.scopeIds = finding.scopeIds.map(remap);
    finding.evidenceIds = finding.evidenceIds.map(remap);
    if (finding.decisionId) finding.decisionId = remap(finding.decisionId);
    if (finding.exceptionId) finding.exceptionId = remap(finding.exceptionId);
  }
  for (const action of copy.remediation.actions) {
    action.findingIds = action.findingIds.map(remap);
    action.requirementIds = action.requirementIds.map(remap);
    action.dependencyIds = action.dependencyIds.map(remap);
  }
  for (const mapping of copy.architecture.mappings) {
    if (mapping.currentId) mapping.currentId = remap(mapping.currentId);
    if (mapping.targetId) mapping.targetId = remap(mapping.targetId);
  }

  if (copy.inventoryEvidence.length > 0) {
    const liveCurrentIds = new Set(
      source.currentState.topology.nodes.map(({ id }) => id),
    );
    const missingIds = new Map<string, string>();
    function remapInventoryId(id: string): string {
      if (liveCurrentIds.has(id)) return remap(id);
      // A missing component stays stale in the copy with its own local ID.
      const mapped = missingIds.get(id) ?? crypto.randomUUID();
      missingIds.set(id, mapped);
      return mapped;
    }
    for (const scope of copy.inventoryEvidence) {
      scope.rootId = remapInventoryId(scope.rootId);
      for (const observation of scope.observations) {
        if (observation.currentId !== null) {
          observation.currentId = remapInventoryId(observation.currentId);
        }
      }
    }
  }

  if (duplicate) {
    copy.metadata.name =
      Array.from(copy.metadata.name)
        .slice(0, MAX_PROJECT_NAME - suffix.length)
        .join('') + suffix;
  }
  return copy;
}

export function editProject(
  project: Project,
  details: ProjectDetails,
): Project {
  return {
    ...project,
    metadata: {
      ...project.metadata,
      ...details,
      updatedAt: editTimestamp(project),
    },
  };
}

export function setProjectArchived(
  project: Project,
  archived: boolean,
): Project {
  const metadata = { ...project.metadata };
  if (archived && metadata.status !== 'archived') {
    metadata.archivedFrom = metadata.status;
    metadata.status = 'archived';
  } else if (!archived && metadata.status === 'archived') {
    metadata.status = metadata.archivedFrom ?? 'draft';
    delete metadata.archivedFrom;
  } else {
    return project;
  }

  metadata.updatedAt = editTimestamp(project);
  return { ...project, metadata };
}

export type EditableProjectSection =
  | 'engagement'
  | 'currentState'
  | 'targetState'
  | 'analysis'
  | 'architecture'
  | 'remediation';

export function editProjectSection<
  K extends EditableProjectSection | 'inventoryEvidence',
>(project: Project, section: K, value: Project[K]): Project {
  return {
    ...project,
    [section]: value,
    metadata: { ...project.metadata, updatedAt: editTimestamp(project) },
    provenance:
      section === 'analysis' && (value as ProjectAnalysis).evaluatedOn
        ? { ...project.provenance, rulesetVersion: RULESET_VERSION }
        : project.provenance,
  };
}

function editTimestamp(project: Project): string {
  return new Date(
    Math.max(Date.now(), Date.parse(project.metadata.updatedAt)),
  ).toISOString();
}
