import { fictionalProject } from '../assessment/fictional-project';
import type { ProjectSection } from '../routes';
import type { TargetNode } from '../target/target';
import { newProject } from './project';
import type { Project, ProjectDetails } from './project';

export const starterProfiles = {
  blank: {
    title: 'Blank project',
    description:
      'Start with your own engagement purpose, requirements and scope.',
  },
  greenfield: {
    title: 'Greenfield design',
    description:
      'Use a fictional proposed hierarchy and a draft design decision for a new landing zone.',
  },
  brownfield: {
    title: 'Brownfield assessment',
    description:
      'Work through the fictional Northwind estate with sample evidence, a target design and comparisons.',
  },
} as const;

export type StarterProfile = keyof typeof starterProfiles;

export function createStarterProject(
  profile: StarterProfile,
  details: ProjectDetails,
): Project {
  if (profile === 'blank') return newProject(details);
  if (profile === 'brownfield') {
    const project = fictionalProject();
    return {
      ...project,
      metadata: { ...project.metadata, ...details, tags: ['fictional'] },
    };
  }

  const project = newProject({ ...details, tags: ['fictional'] });
  const requirementId = crypto.randomUUID();
  const tenant = component('tenant', 'Alderbank tenant');
  const group = component('managementGroup', 'Alderbank workloads');
  const subscription = component('subscription', 'Alderbank first workload');
  const workload = component('workloadLandingZone', 'Alderbank order intake');
  project.engagement = {
    ...project.engagement,
    purpose:
      'Design a landing zone for the first application at the fictional Alderbank Workshop.',
    requirements: [
      {
        id: requirementId,
        category: 'operational',
        statement:
          'Give the first application a clear subscription boundary and operating responsibility.',
        priority: 'must',
        source: 'Fictional design workshop',
        status: 'proposed',
        acceptanceMeasure:
          'The application team and platform team agree the boundary and responsibilities.',
      },
    ],
    scope: [
      {
        id: crypto.randomUUID(),
        kind: 'inScope',
        statement:
          'The proposed tenant, workload hierarchy and first application boundary.',
      },
    ],
  };
  project.targetState = {
    ...project.targetState,
    topology: {
      nodes: [tenant, group, subscription, workload],
      relationships: (
        [
          [tenant, group],
          [group, subscription],
          [subscription, workload],
        ] as const
      ).map(([parent, child]) => ({
        id: crypto.randomUUID(),
        kind: 'parent',
        parentId: parent.id,
        childId: child.id,
      })),
    },
    designDecisions: [
      {
        id: crypto.randomUUID(),
        statement:
          'Place the first application in a dedicated workload subscription.',
        designArea: 'organisation',
        rationale:
          'Use the subscription boundary to assign ownership and plan onboarding.',
        alternatives:
          'Use a shared subscription and document responsibility for each resource group.',
        tradeOffs:
          'A separate subscription needs onboarding, policy and an agreed operating owner.',
        requirementIds: [requirementId],
        scopeNodeIds: [subscription.id, workload.id],
        scopeNote: 'Fictional Alderbank proposal.',
        owner: '',
        status: 'proposed',
        decidedOn: null,
        supersededById: null,
        supersededFromStatus: null,
      },
    ],
  };
  return project;
}

function component(kind: TargetNode['kind'], name: string): TargetNode {
  return {
    id: crypto.randomUUID(),
    kind,
    name,
    purpose: '',
    owner: '',
    subscriptionRole: kind === 'subscription' ? 'workload' : null,
  };
}

export function nextProjectStep(project: Project): {
  section: ProjectSection;
  instruction: string;
} {
  const { engagement, currentState, targetState, analysis, remediation } =
    project;
  if (remediation.actions.length > 0)
    return {
      section: 'reports',
      instruction:
        'Review the report and exports before handing over this revision.',
    };
  if (analysis.findings.length > 0)
    return {
      section: 'remediation',
      instruction:
        'Link an implementation or evidence-gathering action to a finding.',
    };
  const hasCurrent =
    currentState.assessmentResponses.length > 0 ||
    currentState.topology.nodes.length > 0;
  if (
    targetState.topology.nodes.length > 0 ||
    targetState.designDecisions.length > 0
  ) {
    if (
      hasCurrent ||
      targetState.designDecisions.some(({ status }) => status === 'accepted')
    )
      return {
        section: 'analysis',
        instruction:
          'Review validation results and evidence gaps. Create a finding for work that needs follow-up.',
      };
    return {
      section: 'target',
      instruction:
        'Review the proposed hierarchy and agree the first design decision.',
    };
  }
  if (!engagement.purpose && engagement.scope.length === 0)
    return {
      section: 'engagement',
      instruction:
        'Record the purpose and scope to guide the assessment and design.',
    };
  if (hasCurrent)
    return {
      section: 'target',
      instruction:
        'Record the proposed hierarchy and the decisions that shape it.',
    };
  return {
    section: 'assessment',
    instruction:
      'Record what you know about the estate. Use Unknown for answers that need evidence.',
  };
}
