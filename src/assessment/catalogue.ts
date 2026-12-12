export const CATALOGUE_VERSION = '1.0.0';

export const catalogueSource = {
  url: 'https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/design-areas',
  reviewedOn: '2026-12-12',
};

export const assessmentAreas = [
  {
    id: 'billing',
    title: 'Azure billing and tenant',
    items: [
      {
        id: 'billing.tenant',
        prompt: 'Are tenant boundaries and ownership documented?',
        guidance:
          'Record each in-scope tenant’s purpose and owning team using aliases. Note any separation or residency constraints.',
      },
      {
        id: 'billing.subscription',
        prompt:
          'Is the subscription creation and transfer process established?',
        guidance:
          'Identify who owns the billing relationship, who approves new subscriptions, and any transfer restrictions.',
      },
    ],
  },
  {
    id: 'identity',
    title: 'Identity and access management',
    items: [
      {
        id: 'identity.privilege',
        prompt: 'Is privileged Azure access governed and reviewed?',
        guidance:
          'Summarise role ownership, the elevation process, and emergency access for the assessed scope.',
      },
      {
        id: 'identity.workload',
        prompt: 'Is there an agreed approach to workload identities?',
        guidance:
          'Record which teams own workload identities and how their Azure access is managed.',
      },
    ],
  },
  {
    id: 'organisation',
    title: 'Resource organisation',
    items: [
      {
        id: 'organisation.hierarchy',
        prompt: 'Are Azure scopes and their owners documented?',
        guidance:
          'Summarise management groups, subscription placement, and where decisions about ownership are recorded.',
      },
      {
        id: 'organisation.separation',
        prompt: 'Are production and test workloads separated as intended?',
        guidance:
          'Record actual subscription and environment boundaries. Note where environments share a scope.',
      },
    ],
  },
  {
    id: 'network',
    title: 'Network topology and connectivity',
    items: [
      {
        id: 'network.topology',
        prompt: 'Is the current connectivity topology documented?',
        guidance:
          'Describe regional layout, shared network services, and in-scope hybrid or partner connectivity at a high level.',
      },
      {
        id: 'network.operations',
        prompt: 'Are DNS, routing, and traffic controls documented?',
        guidance:
          'Record known ownership of name resolution, segmentation, ingress, and egress. Identify gaps in the evidence.',
      },
    ],
  },
  {
    id: 'security',
    title: 'Security',
    items: [
      {
        id: 'security.visibility',
        prompt: 'Is platform security monitoring coverage known?',
        guidance:
          'Record posture and threat monitoring coverage, including who reviews alerts and where coverage is unconfirmed.',
      },
      {
        id: 'security.response',
        prompt: 'Are platform incident responsibilities agreed?',
        guidance:
          'Record who triages and escalates incidents and where the response procedure is maintained.',
      },
    ],
  },
  {
    id: 'management',
    title: 'Management',
    items: [
      {
        id: 'management.logging',
        prompt: 'Are logging and alerting arrangements established?',
        guidance:
          'Summarise log destinations, retention, alert ownership, and the scopes covered.',
      },
      {
        id: 'management.recovery',
        prompt: 'Are backup and recovery arrangements exercised?',
        guidance:
          'Record protected scope, recovery responsibilities, and available evidence of restore testing.',
      },
    ],
  },
  {
    id: 'governance',
    title: 'Governance',
    items: [
      {
        id: 'governance.policy',
        prompt: 'Are platform policies assigned and owned?',
        guidance:
          'Describe existing policy or initiative scopes, ownership, and how changes are reviewed.',
      },
      {
        id: 'governance.exceptions',
        prompt: 'Is there a process for policy exceptions?',
        guidance:
          'Record who approves exceptions, how expiry is managed, and where exceptions are reviewed.',
      },
    ],
  },
  {
    id: 'automation',
    title: 'Platform automation and DevOps',
    items: [
      {
        id: 'automation.iac',
        prompt: 'Is the Azure platform configuration managed as code?',
        guidance:
          'Summarise source control, pipeline and review coverage, and significant manual dependencies.',
      },
      {
        id: 'automation.lifecycle',
        prompt: 'Is the platform change and deployment process repeatable?',
        guidance:
          'Record onboarding, approvals, verification, rollback, and how changes made outside the pipeline are handled.',
      },
    ],
  },
] as const;

export type AssessmentArea = (typeof assessmentAreas)[number];
export type AssessmentItem = AssessmentArea['items'][number];

export const assessmentItems = assessmentAreas.flatMap((area) =>
  area.items.map((item) => ({ ...item, areaId: area.id })),
);
