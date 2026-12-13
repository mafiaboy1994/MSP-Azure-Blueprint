import { severities } from '../analysis/analysis';
import { analyseProject } from '../analysis/evaluate';
import { architectureChanges, hierarchyRows } from '../architecture/projection';
import { confidenceLevels, coverageFor } from '../assessment/assessment';
import { assessmentAreas } from '../assessment/catalogue';
import { priorities, suggestedPriority } from '../planning/planning';
import type { Finding } from '../planning/planning';
import { APPLICATION_VERSION } from '../projects/project';
import type { SavedProject } from '../projects/project-repository';

const severityOrder = [...Object.keys(severities), 'unrated'];
const priorityOrder = [...Object.keys(priorities), 'unprioritised'];

function orderedFindings(findings: Finding[]) {
  return [...findings].sort(
    (left, right) =>
      severityOrder.indexOf(left.severity ?? 'unrated') -
      severityOrder.indexOf(right.severity ?? 'unrated'),
  );
}

export function buildReport(saved: SavedProject, generatedAt: string) {
  const project = structuredClone(saved.project);
  const { revision } = saved;
  const { analysis, currentState, targetState, remediation } = project;
  const evaluatedOn = analysis.evaluatedOn ?? generatedAt.slice(0, 10);
  const evaluation = analyseProject(project, evaluatedOn);
  const responseByItem = new Map(
    currentState.assessmentResponses.map((response) => [
      response.itemId,
      response,
    ]),
  );
  const dates = currentState.assessmentResponses
    .flatMap(({ assessedOn }) => (assessedOn ? [assessedOn] : []))
    .sort();
  const startsOn = dates[0];
  const endsOn = dates.at(-1);
  const findings = orderedFindings(analysis.findings);
  const findingById = new Map(findings.map((finding) => [finding.id, finding]));
  const actions = remediation.actions
    .map((action) => {
      const suggested = suggestedPriority(action, findingById);
      const linked = orderedFindings(
        action.findingIds
          .map((id) => findingById.get(id))
          .filter((finding) => finding !== undefined),
      );
      const confidence = Object.entries(confidenceLevels)
        .filter(([key]) => linked.some((finding) => finding.confidence === key))
        .map(([, label]) => label);
      return {
        action,
        priority: action.priorityOverride?.priority ?? suggested.priority,
        suggested,
        severity: linked[0]?.severity ?? null,
        confidence,
        designAreas: assessmentAreas
          .filter(({ id }) =>
            linked.some((finding) => finding.origin.area === id),
          )
          .map(({ title }) => title),
      };
    })
    .sort(
      (a, b) =>
        priorityOrder.indexOf(a.priority ?? 'unprioritised') -
        priorityOrder.indexOf(b.priority ?? 'unprioritised'),
    );

  return {
    project,
    revision,
    generatedAt,
    applicationVersion: APPLICATION_VERSION,
    evaluatedOn,
    evaluationDateSaved: analysis.evaluatedOn !== null,
    assessmentPeriod: startsOn && endsOn ? { startsOn, endsOn } : null,
    coverage: coverageFor(currentState.assessmentResponses),
    areas: assessmentAreas.map(({ id, title, items }) => ({
      id,
      title,
      coverage: coverageFor(currentState.assessmentResponses, id),
      observations: items.map((item) => ({
        id: item.id,
        prompt: item.prompt,
        response: responseByItem.get(item.id),
      })),
    })),
    architecture: {
      current: hierarchyRows(currentState.topology),
      target: hierarchyRows(targetState.topology),
      changes: architectureChanges(
        currentState.topology,
        targetState.topology,
        project.architecture,
      ),
    },
    evaluation,
    activeResultKeys: new Set([
      ...evaluation.gaps.map(({ key }) => key),
      ...evaluation.ruleResults
        .filter(({ state }) => state !== 'clear')
        .map(({ key }) => key),
      ...analysis.manualGaps.map(({ id }) => 'manual:' + id),
    ]),
    findings,
    actions,
  };
}

export type ReportSnapshot = ReturnType<typeof buildReport>;
