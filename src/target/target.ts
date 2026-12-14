import type { AssessmentArea } from '../assessment/catalogue';

export const maxManagementGroupDepth = 6;

export const targetNodeTypes = {
  tenant: 'Tenant root',
  managementGroup: 'Management group',
  subscription: 'Subscription',
  platformCapability: 'Shared platform capability',
  workloadLandingZone: 'Workload landing zone',
  externalConnectivity: 'External connectivity',
};

export const subscriptionRoles = {
  undecided: 'Undecided',
  platform: 'Platform',
  workload: 'Workload',
};
export const decisionStatuses = {
  unresolved: 'Unresolved',
  proposed: 'Proposed',
  accepted: 'Accepted',
  rejected: 'Rejected',
  superseded: 'Superseded',
};
export const exceptionStatuses = {
  proposed: 'Proposed',
  approved: 'Approved',
  closed: 'Closed',
};

export type TargetNodeKind = keyof typeof targetNodeTypes;
export type DecisionStatus = keyof typeof decisionStatuses;
export type ActiveDecisionStatus = Exclude<DecisionStatus, 'superseded'>;

export interface TargetNode {
  id: string;
  kind: TargetNodeKind;
  name: string;
  purpose: string;
  owner: string;
  subscriptionRole: keyof typeof subscriptionRoles | null;
}

export interface ParentRelationship {
  id: string;
  kind: 'parent';
  parentId: string;
  childId: string;
}

export interface TargetTopology {
  nodes: TargetNode[];
  relationships: ParentRelationship[];
}

export interface DesignDecision {
  id: string;
  statement: string;
  designArea: AssessmentArea['id'];
  rationale: string;
  alternatives: string;
  tradeOffs: string;
  requirementIds: string[];
  scopeNodeIds: string[];
  scopeNote: string;
  owner: string;
  status: DecisionStatus;
  decidedOn: string | null;
  supersededById: string | null;
  supersededFromStatus: ActiveDecisionStatus | null;
}

export interface DesignException {
  id: string;
  title: string;
  decisionId: string | null;
  scopeNodeIds: string[];
  scope: string;
  rationale: string;
  compensatingControls: string;
  residualRisk: string;
  approver: string;
  approvedOn: string | null;
  reviewOn: string;
  status: keyof typeof exceptionStatuses;
}

export interface TargetState {
  topology: TargetTopology;
  designDecisions: DesignDecision[];
  exceptions: DesignException[];
}

export const targetGuidance: Record<AssessmentArea['id'], string> = {
  billing:
    'Decide who owns the tenant and billing relationship, and how new subscriptions will be approved and provisioned.',
  identity:
    'Define the platform and workload access responsibilities, privileged access approach, and emergency access arrangements.',
  organisation:
    'Decide how management groups and subscriptions will separate platform, production, test, and other scopes.',
  network:
    'Choose the connectivity pattern and document regional routing, name resolution, and network ownership.',
  security:
    'Define the platform security baseline, monitoring responsibilities, and how the team will respond to incidents.',
  management:
    'Decide where logs and alerts go, who owns them, and how backup and recovery will be tested.',
  governance:
    'Choose the policy scopes and document how guardrails, exemptions, and policy changes will be reviewed.',
  automation:
    'Define the infrastructure-as-code, pipeline review, and workload onboarding approach.',
};

// Logical components use a subscription as an anchor in this design model.
const parentKinds: Record<TargetNodeKind, TargetNodeKind[]> = {
  tenant: [],
  managementGroup: ['tenant', 'managementGroup'],
  subscription: ['tenant', 'managementGroup'],
  platformCapability: ['subscription'],
  workloadLandingZone: ['subscription'],
  externalConnectivity: ['subscription'],
};

function hasCycle(links: Map<string, string>): boolean {
  const visited = new Set<string>();
  for (const first of links.keys()) {
    const chain = new Set<string>();
    let item: string | undefined = first;
    while (item && !visited.has(item)) {
      if (chain.has(item)) return true;
      chain.add(item);
      item = links.get(item);
    }
    for (const id of chain) visited.add(id);
  }
  return false;
}

export function availableParents(
  topology: TargetTopology,
  kind: TargetNodeKind,
  childId?: string,
): TargetNode[] {
  const excluded = new Set<string>();
  if (childId) {
    const children = new Map<string, string[]>();
    for (const link of topology.relationships) {
      const group = children.get(link.parentId) ?? [];
      group.push(link.childId);
      children.set(link.parentId, group);
    }
    const remaining = [childId];
    for (const id of remaining) {
      if (excluded.has(id)) continue;
      excluded.add(id);
      remaining.push(...(children.get(id) ?? []));
    }
  }
  return topology.nodes.filter(
    (node) => parentKinds[kind].includes(node.kind) && !excluded.has(node.id),
  );
}

export function placeComponent<T extends TargetNode>(
  topology: { nodes: T[]; relationships: ParentRelationship[] },
  node: T,
  parentId: string,
): { nodes: T[]; relationships: ParentRelationship[] } {
  const oldLink = topology.relationships.find(
    (link) => link.childId === node.id,
  );
  const relationships = topology.relationships.filter(
    (link) => link.childId !== node.id,
  );
  if (parentId)
    relationships.push({
      id: oldLink?.id ?? crypto.randomUUID(),
      kind: 'parent',
      parentId,
      childId: node.id,
    });
  return {
    nodes: topology.nodes.some(({ id }) => id === node.id)
      ? topology.nodes.map((record) => (record.id === node.id ? node : record))
      : [...topology.nodes, node],
    relationships,
  };
}

export function topologyIssue(topology: TargetTopology): string | undefined {
  const nodes = new Map(topology.nodes.map((node) => [node.id, node]));
  const parents = new Map<string, string>();

  for (const node of nodes.values()) {
    if ((node.kind === 'subscription') !== (node.subscriptionRole !== null)) {
      return 'Set a purpose for each subscription and leave subscription purpose empty on other components.';
    }
  }
  for (const link of topology.relationships) {
    const parent = nodes.get(link.parentId);
    const child = nodes.get(link.childId);
    if (!parent || !child)
      return 'A parent relationship refers to a missing component.';
    if (!parentKinds[child.kind].includes(parent.kind))
      return 'This component cannot be placed under that type of parent.';
    if (parents.has(child.id)) return 'A component can have only one parent.';
    parents.set(child.id, parent.id);
  }
  if (hasCycle(parents))
    return 'A component cannot be placed under itself or one of its descendants.';
}

export function targetIssue(
  target: TargetState,
  requirementIds: ReadonlySet<string>,
): string | undefined {
  const issue = topologyIssue(target.topology);
  if (issue) return issue;
  const nodes = new Map(target.topology.nodes.map((node) => [node.id, node]));
  const decisions = new Map(
    target.designDecisions.map((decision) => [decision.id, decision]),
  );
  const replacements = new Map<string, string>();
  for (const decision of decisions.values()) {
    if (decision.requirementIds.some((id) => !requirementIds.has(id))) {
      return 'A target decision refers to a missing requirement. Unlink it before removing the requirement.';
    }
    if (decision.scopeNodeIds.some((id) => !nodes.has(id)))
      return 'A target decision refers to a missing component.';
    if (
      decision.status === 'accepted' ||
      decision.supersededFromStatus === 'accepted'
    ) {
      if (
        !decision.owner.trim() ||
        !decision.rationale.trim() ||
        !decision.decidedOn
      ) {
        return 'An accepted decision needs an owner, rationale, and decision date.';
      }
    }
    if (decision.status === 'superseded') {
      if (
        !decision.supersededById ||
        !decisions.has(decision.supersededById) ||
        !decision.supersededFromStatus
      ) {
        return 'A superseded decision needs an existing replacement and its previous status.';
      }
      replacements.set(decision.id, decision.supersededById);
    } else if (decision.supersededById || decision.supersededFromStatus) {
      return 'Only superseded decisions can have replacement details.';
    }
  }
  if (hasCycle(replacements))
    return 'Decision replacements cannot form a cycle.';

  for (const exception of target.exceptions) {
    if (exception.decisionId && !decisions.has(exception.decisionId))
      return 'An exception refers to a missing design decision.';
    if (exception.scopeNodeIds.some((id) => !nodes.has(id)))
      return 'An exception refers to a missing target component.';
    if (!exception.scope.trim() && exception.scopeNodeIds.length === 0)
      return 'An exception needs an affected scope.';
    if (exception.status === 'approved' || exception.approvedOn) {
      if (!exception.approver.trim() || !exception.approvedOn)
        return 'An approved exception needs an approver and approval date.';
    }
    if (exception.approvedOn && exception.reviewOn < exception.approvedOn) {
      return 'The exception review date must be on or after the approval date.';
    }
  }
}
