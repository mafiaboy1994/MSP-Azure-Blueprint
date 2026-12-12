import { assessmentItems } from '../assessment/catalogue';
import type { AssessmentArea } from '../assessment/catalogue';
import type { AssessmentResponse } from '../assessment/assessment';
import type { Project } from '../projects/project';
import { approvedOnDate } from './analysis';
import type { References } from './analysis';

export function byId<T extends { id: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export function normaliseProject(project: Project, evaluatedOn: string) {
  const nodes = byId(project.targetState.topology.nodes);
  const relationships = byId(project.targetState.topology.relationships);
  const decisions = byId(project.targetState.designDecisions);
  const exceptions = byId(project.targetState.exceptions);
  const evidence = new Map(
    project.currentState.evidenceReferences.map((item) => [item.id, item]),
  );
  const responses = new Map(
    project.currentState.assessmentResponses.map((item) => [item.itemId, item]),
  );
  const items = assessmentItems.map((item) => ({
    ...item,
    response: responses.get(item.id),
    evidence: [...(responses.get(item.id)?.evidenceIds ?? [])]
      .sort()
      .flatMap((id) => {
        const found = evidence.get(id);
        return found
          ? [
              {
                kind: 'evidence',
                entityId: id,
                label: found.title,
              } satisfies References,
            ]
          : [];
      }),
  }));

  return {
    projectId: project.metadata.id,
    evaluatedOn,
    nodes,
    relationships,
    parents: new Map(
      relationships.map((link) => [link.childId, link.parentId]),
    ),
    nodeById: new Map(nodes.map((node) => [node.id, node])),
    activeDecisions: decisions.filter(
      ({ status }) => status !== 'rejected' && status !== 'superseded',
    ),
    decisionById: new Map(decisions.map((decision) => [decision.id, decision])),
    comparisons: byId(project.analysis.comparisons),
    requirements: byId(project.engagement.requirements),
    exceptions,
    approvedExceptions: exceptions.filter((record) =>
      approvedOnDate(record, evaluatedOn),
    ),
    reviews: new Map(
      project.analysis.reviews.map((review) => [review.key, review]),
    ),
    items,
    itemById: new Map(items.map((item) => [item.id, item])),
  };
}

export type ProjectFacts = ReturnType<typeof normaliseProject>;
export type ItemFact = ProjectFacts['items'][number];

export function hasSupport(response: AssessmentResponse): boolean {
  return (
    response.reviewStatus !== 'disputed' &&
    response.evidenceStrength !== 'none' &&
    (response.evidenceIds.length > 0 || Boolean(response.note.trim()))
  );
}

export function areaReference(
  id: AssessmentArea['id'],
  label: string,
): References {
  return { kind: 'area', entityId: id, label };
}

export function itemReferences(item: ItemFact): References[] {
  return [
    { kind: 'item', entityId: item.id, label: item.prompt },
    ...(item.response
      ? [
          {
            kind: 'response',
            entityId: item.response.id,
            label: 'Saved assessment answer',
          } as const,
        ]
      : []),
    ...item.evidence,
  ];
}
