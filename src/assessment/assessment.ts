import { assessmentItems, CATALOGUE_VERSION } from './catalogue';
import type { CurrentTopology } from '../architecture/architecture';
import type { AssessmentArea, AssessmentItem } from './catalogue';

export const assessmentStates = {
  notAssessed: 'Not assessed',
  unknown: 'Unknown',
  notImplemented: 'Not implemented',
  partial: 'Partial',
  implemented: 'Implemented',
  notApplicable: 'Not applicable',
};

export const evidenceStrengths = {
  none: 'None',
  reported: 'Reported',
  documented: 'Documented',
  observed: 'Observed',
};

export const confidenceLevels = { low: 'Low', medium: 'Medium', high: 'High' };
export const reviewStates = {
  draft: 'Draft',
  reviewed: 'Reviewed',
  agreed: 'Agreed',
  disputed: 'Disputed',
};
export const evidenceTypes = {
  note: 'Note',
  document: 'Document reference',
  url: 'URL reference',
  workshop: 'Workshop statement',
  diagram: 'Diagram reference',
  observation: 'Configuration summary',
};
export const sensitivities = { standard: 'Standard', restricted: 'Restricted' };

export interface AssessmentResponse {
  id: string;
  itemId: AssessmentItem['id'];
  itemVersion: typeof CATALOGUE_VERSION;
  designArea: AssessmentArea['id'];
  state: keyof typeof assessmentStates;
  evidenceStrength: keyof typeof evidenceStrengths;
  confidence: keyof typeof confidenceLevels | null;
  scope: string;
  note: string;
  evidenceIds: string[];
  assessor: string;
  assessedOn: string | null;
  reviewStatus: keyof typeof reviewStates;
  applicabilityRationale: string;
}

export interface EvidenceReference {
  id: string;
  type: keyof typeof evidenceTypes;
  title: string;
  source: string;
  locator: string;
  owner: string;
  observedOn: string | null;
  reviewedOn: string | null;
  sensitivity: keyof typeof sensitivities;
  note: string;
}

export interface CurrentState {
  assessmentResponses: AssessmentResponse[];
  evidenceReferences: EvidenceReference[];
  topology: CurrentTopology;
}

export function coverageFor(
  responses: AssessmentResponse[],
  area?: AssessmentArea['id'],
) {
  const items = area
    ? assessmentItems.filter((item) => item.areaId === area)
    : assessmentItems;
  const byItem = new Map(
    responses.map((response) => [response.itemId, response]),
  );
  const states = {
    notAssessed: 0,
    unknown: 0,
    notImplemented: 0,
    partial: 0,
    implemented: 0,
    notApplicable: 0,
  };
  const evidence = { none: 0, reported: 0, documented: 0, observed: 0 };

  for (const item of items) {
    const response = byItem.get(item.id);
    const state = response?.state ?? 'notAssessed';
    states[state]++;
    if (response && state !== 'notAssessed' && state !== 'notApplicable') {
      evidence[response.evidenceStrength]++;
    }
  }
  const applicable = items.length - states.notApplicable;
  return {
    states,
    evidence,
    applicable,
    assessed: applicable - states.notAssessed,
  };
}
