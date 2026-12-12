export const requirementCategories = {
  business: 'Business outcome',
  regulatory: 'Regulatory or contractual constraint',
  technical: 'Technical',
  operational: 'Operational',
  delivery: 'Delivery',
};
export const requirementPriorities = {
  must: 'Must',
  should: 'Should',
  could: 'Could',
};
export const requirementStatuses = {
  proposed: 'Proposed',
  agreed: 'Agreed',
  deferred: 'Deferred',
};
export const scopeKinds = {
  inScope: 'In scope',
  exclusion: 'Out of scope',
  dependency: 'Dependency',
};

export interface Requirement {
  id: string;
  category: keyof typeof requirementCategories;
  statement: string;
  priority: keyof typeof requirementPriorities;
  source: string;
  status: keyof typeof requirementStatuses;
  acceptanceMeasure: string;
}

export interface ScopeEntry {
  id: string;
  kind: keyof typeof scopeKinds;
  statement: string;
}

export interface Assumption {
  id: string;
  statement: string;
}

export interface Stakeholder {
  id: string;
  label: string;
  role: string;
}

export interface Engagement {
  purpose: string;
  requirements: Requirement[];
  stakeholders: Stakeholder[];
  assumptions: Assumption[];
  scope: ScopeEntry[];
}
