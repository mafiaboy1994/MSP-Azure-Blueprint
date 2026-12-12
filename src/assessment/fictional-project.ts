import { newProject } from '../projects/project';
import type { Project } from '../projects/project';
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
          id: crypto.randomUUID(),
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
  };
}
