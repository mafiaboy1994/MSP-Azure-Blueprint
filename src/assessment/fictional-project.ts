import { newProject } from '../projects/project';
import type { Project } from '../projects/project';
import type {
  ArchitectureDesign,
  CurrentComponent,
  CurrentTopology,
} from '../architecture/architecture';
import type { TargetNode, TargetState } from '../target/target';
import { CATALOGUE_VERSION } from './catalogue';
import type { AssessmentResponse } from './assessment';

export function fictionalProject(): Project {
  const project = newProject({
    name: 'Northwind Cycle Works',
    customerAlias: 'Northwind',
    description: 'Fictional brownfield engagement for a growing distributor.',
    tags: ['fictional'],
  });
  const evidenceId = crypto.randomUUID();
  const requirementId = crypto.randomUUID();
  const targetState = fictionalTarget(requirementId);
  const { topology, architecture } = fictionalArchitecture(
    targetState,
    evidenceId,
  );
  const separationDecision = targetState.designDecisions.find(
    (decision) => decision.designArea === 'organisation',
  );
  const loggingDecision = targetState.designDecisions.find(
    (decision) => decision.designArea === 'management',
  );
  if (!separationDecision || !loggingDecision)
    throw new Error('The fictional target needs its example decisions.');
  const reply = {
    itemVersion: CATALOGUE_VERSION,
    confidence: null,
    scope: 'Existing shared workload subscription',
    assessor: 'Sample platform reviewer',
    assessedOn: '2026-12-12',
    reviewStatus: 'draft',
    applicabilityRationale: '',
  } as const;

  const responses: AssessmentResponse[] = [
    {
      ...reply,
      id: crypto.randomUUID(),
      itemId: 'organisation.hierarchy',
      designArea: 'organisation',
      state: 'partial',
      evidenceStrength: 'reported',
      confidence: 'medium',
      note: 'The shared workload subscription has a named owner. Management group ownership remains open.',
      evidenceIds: [evidenceId],
    },
    {
      ...reply,
      id: crypto.randomUUID(),
      itemId: 'organisation.separation',
      designArea: 'organisation',
      state: 'notImplemented',
      evidenceStrength: 'reported',
      note: 'Production and test use the same subscription today.',
      evidenceIds: [evidenceId],
    },
    {
      ...reply,
      id: crypto.randomUUID(),
      itemId: 'management.logging',
      designArea: 'management',
      state: 'unknown',
      evidenceStrength: 'none',
      note: 'Confirm the log destination and retention with the platform owner.',
      evidenceIds: [],
    },
    {
      ...reply,
      id: crypto.randomUUID(),
      itemId: 'identity.workload',
      designArea: 'identity',
      state: 'notApplicable',
      evidenceStrength: 'none',
      applicabilityRationale:
        'Application-level workload identities are outside this platform review.',
      note: '',
      evidenceIds: [],
    },
  ];
  return {
    ...project,
    engagement: {
      ...project.engagement,
      purpose:
        'Review the existing Azure platform before onboarding a second fictional application team.',
      requirements: [
        {
          id: requirementId,
          category: 'business' as const,
          statement:
            'Separate production and test workloads into different subscriptions.',
          priority: 'must' as const,
          source: 'Fictional kickoff workshop',
          status: 'agreed' as const,
          acceptanceMeasure:
            'An owner and subscription boundary are agreed for each environment.',
        },
      ],
      scope: [
        {
          id: crypto.randomUUID(),
          kind: 'inScope' as const,
          statement: 'Shared platform and workload subscription boundaries.',
        },
        {
          id: crypto.randomUUID(),
          kind: 'exclusion' as const,
          statement: 'Application-level workload identities.',
        },
      ],
    },
    currentState: {
      ...project.currentState,
      topology,
      assessmentResponses: responses,
      evidenceReferences: [
        {
          id: evidenceId,
          type: 'workshop' as const,
          title: 'Fictional subscription workshop',
          source: 'Sample kickoff notes',
          owner: 'Sample platform owner',
          locator: '',
          observedOn: '2026-12-12',
          reviewedOn: null,
          sensitivity: 'standard' as const,
          note: 'The customer describes a single subscription containing both environments.',
        },
      ],
    },
    targetState,
    architecture,
    analysis: {
      ...project.analysis,
      comparisons: [
        {
          id: crypto.randomUUID(),
          itemId: 'organisation.separation',
          decisionId: separationDecision.id,
          method: 'implementation',
          currentValue: '',
          targetValue: '',
        },
        {
          id: crypto.randomUUID(),
          itemId: 'management.logging',
          decisionId: loggingDecision.id,
          method: 'configuration',
          currentValue: '',
          targetValue: '',
        },
      ],
    },
  };
}

function fictionalArchitecture(
  target: TargetState,
  evidenceId: string,
): { topology: CurrentTopology; architecture: ArchitectureDesign } {
  function planned(name: string) {
    const found = target.topology.nodes.find((node) => node.name === name);
    if (!found)
      throw new Error('The fictional architecture needs ' + name + '.');
    return found;
  }
  function recorded(name: string, currentName = name): CurrentComponent {
    return {
      ...planned(name),
      id: crypto.randomUUID(),
      name: currentName,
      observation: 'reported',
      evidenceIds: [evidenceId],
    };
  }
  const root = recorded('Northwind tenant root');
  const group = recorded('Workloads', 'Existing workloads');
  const subscription = recorded(
    'Production workloads',
    'Shared orders and test',
  );
  const orders = recorded('Order processing');
  const oldLink: CurrentComponent = {
    id: crypto.randomUUID(),
    kind: 'externalConnectivity',
    name: 'Legacy workshop connection',
    purpose: 'Fictional connection scheduled for retirement.',
    owner: 'Sample platform team',
    subscriptionRole: null,
    observation: 'reported',
    evidenceIds: [evidenceId],
  };
  const unknownLink: CurrentComponent = {
    ...oldLink,
    id: crypto.randomUUID(),
    name: 'Partner handoff',
    purpose: '',
    owner: '',
    observation: 'unknown',
    evidenceIds: [],
  };
  const placements = [
    [root, group],
    [root, subscription],
    [subscription, orders],
    [subscription, oldLink],
  ] as const;
  const pairs = [
    [root, 'Northwind tenant root'],
    [group, 'Workloads'],
    [subscription, 'Production workloads'],
    [orders, 'Order processing'],
  ] as const;

  return {
    topology: {
      nodes: [root, group, subscription, orders, oldLink, unknownLink],
      relationships: placements.map(([parent, child]) => ({
        id: crypto.randomUUID(),
        kind: 'parent',
        parentId: parent.id,
        childId: child.id,
      })),
    },
    architecture: {
      mappings: [
        ...pairs.map(([before, name]) => ({
          id: crypto.randomUUID(),
          intention: 'match' as const,
          currentId: before.id,
          targetId: planned(name).id,
          note: '',
        })),
        {
          id: crypto.randomUUID(),
          intention: 'add',
          currentId: null,
          targetId: planned('Test workloads').id,
          note: 'Provision a separate home for test workloads.',
        },
        {
          id: crypto.randomUUID(),
          intention: 'retire',
          currentId: oldLink.id,
          targetId: null,
          note: 'Retire the old connection after the transition.',
        },
      ],
    },
  };
}

function fictionalTarget(requirementId: string): TargetState {
  function component(
    kind: TargetNode['kind'],
    name: string,
    role: TargetNode['subscriptionRole'] = null,
  ): TargetNode {
    return {
      id: crypto.randomUUID(),
      kind,
      name,
      subscriptionRole: role,
      purpose: '',
      owner: 'Sample platform team',
    };
  }
  const tenant = component('tenant', 'Northwind tenant root');
  const platform = component('managementGroup', 'Platform');
  const workloads = component('managementGroup', 'Workloads');
  const shared = component('subscription', 'Shared platform', 'platform');
  const prod = component('subscription', 'Production workloads', 'workload');
  const test = component('subscription', 'Test workloads', 'workload');
  const monitoring = component('platformCapability', 'Central logging');
  const orders = component('workloadLandingZone', 'Order processing');
  const decisionId = crypto.randomUUID();
  const placements = [
    [tenant, platform],
    [tenant, workloads],
    [platform, shared],
    [workloads, prod],
    [workloads, test],
    [shared, monitoring],
    [prod, orders],
  ] as const;

  return {
    topology: {
      nodes: [
        tenant,
        platform,
        workloads,
        shared,
        prod,
        test,
        monitoring,
        orders,
      ],
      relationships: placements.map(([parent, child]) => ({
        id: crypto.randomUUID(),
        kind: 'parent',
        parentId: parent.id,
        childId: child.id,
      })),
    },
    designDecisions: [
      {
        id: decisionId,
        statement:
          'Place production and test workloads in separate subscriptions.',
        designArea: 'organisation',
        rationale:
          'Each environment can have its own ownership boundary and release guardrails.',
        alternatives:
          'Keep one subscription and use resource groups to separate environments.',
        tradeOffs:
          'Separate subscriptions require onboarding and policy configuration for each environment.',
        requirementIds: [requirementId],
        scopeNodeIds: [prod.id, test.id],
        scopeNote: '',
        owner: 'Sample platform architect',
        status: 'accepted',
        decidedOn: '2026-12-12',
        supersededById: null,
        supersededFromStatus: null,
      },
      {
        id: crypto.randomUUID(),
        statement: 'Agree log retention for the shared platform.',
        designArea: 'management',
        rationale: '',
        alternatives: '',
        tradeOffs: '',
        requirementIds: [],
        scopeNodeIds: [monitoring.id],
        scopeNote: '',
        owner: 'Sample operations team',
        status: 'unresolved',
        decidedOn: null,
        supersededById: null,
        supersededFromStatus: null,
      },
    ],
    exceptions: [
      {
        id: crypto.randomUUID(),
        title: 'Temporary shared scope during transition',
        decisionId,
        scopeNodeIds: [test.id],
        scope: 'Test workloads awaiting a migration window.',
        rationale:
          'The test workload remains in the existing shared subscription until dependencies are confirmed.',
        compensatingControls:
          'Review shared-scope access during the transition.',
        residualRisk:
          'Test changes may affect resources that still share the subscription.',
        approver: 'Sample risk owner',
        approvedOn: null,
        reviewOn: '2027-01-12',
        status: 'proposed',
      },
    ],
  };
}
