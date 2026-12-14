import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import northwind from '../../docs/fixtures/northwind-implementation-plan.v1.json' with { type: 'json' };
import { validateProject } from '../projects/project-file';
import {
  generateImplementationPlan,
  ImplementationPlanError,
  type ImplementationPlanSelection,
} from './implementation-plan';

const expected = readFileSync(
  new URL(
    '../../docs/fixtures/northwind-implementation-plan.expected.md',
    import.meta.url,
  ),
  'utf8',
);

function setup() {
  const fixture = structuredClone(northwind);
  const { revision, project: data } = fixture.savedProject;
  const project = validateProject(data);
  const selections = fixture.selections as ImplementationPlanSelection[];
  const [move, conflict, create] = selections as [
    ImplementationPlanSelection,
    ImplementationPlanSelection,
    ImplementationPlanSelection,
  ];
  const action = (id: string) =>
    project.remediation.actions.find((entry) => entry.id === id)!;
  const decision = (id: string | null) =>
    project.targetState.designDecisions.find((entry) => entry.id === id)!;
  const moveAction = action(move.actionId);
  const prerequisite = action(
    moveAction.dependencyIds.find((id) => id !== create.actionId)!,
  );
  return {
    saved: { project, revision },
    selections,
    move,
    moveAction,
    moveDecision: decision(move.decisionId),
    conflict,
    conflictAction: action(conflict.actionId),
    create,
    createAction: action(create.actionId),
    prerequisite,
  };
}

function actionSection(markdown: string, title: string): string {
  const section = markdown
    .split('\n### ')
    .slice(1)
    .find((entry) => entry.split('\n')[0]?.endsWith('. ' + title));
  expect(section, title).toBeDefined();
  return section!;
}

describe('implementation plan Markdown', () => {
  it('matches the Northwind handover including dependency order, placements and blockers', () => {
    const { saved, selections, move, create } = setup();
    expect(move.actionId < create.actionId).toBe(true);
    expect(generateImplementationPlan(saved, selections)).toBe(expected);
    expect(generateImplementationPlan(saved, [...selections].reverse())).toBe(
      expected,
    );
  });

  it('keeps the generated handover pinned and leaves saved records untouched', () => {
    const { saved, selections, createAction } = setup();
    const original = structuredClone(saved);
    const first = generateImplementationPlan(saved, selections);
    expect(saved).toEqual(original);

    createAction.prerequisites =
      'Review the updated fictional delivery window.';
    const next = generateImplementationPlan(
      { ...saved, revision: 8 },
      selections,
    );
    expect(first).toBe(expected);
    expect(next).toContain('**Saved revision** 8');
    const revisedAction = actionSection(next, createAction.title);
    expect(revisedAction).toContain(
      '**Delivery checks** Review the updated fictional delivery window.',
    );
    expect(revisedAction).toContain('**Plan status** Included');
  });

  it('allows completed dependencies outside the selection without treating them as work to schedule', () => {
    const { saved, selections, moveAction, moveDecision, prerequisite } =
      setup();
    moveDecision.status = 'accepted';
    moveDecision.decidedOn = '2026-12-13';
    prerequisite.status = 'completed';
    const handover = generateImplementationPlan(saved, selections);
    const moving = actionSection(handover, moveAction.title);
    expect(moving).toContain('**Plan status** Included');
    expect(moving).toContain('**Delivery path** Manual');
    expect(moving).toContain('Completed, outside this plan');
    expect(moving).not.toContain('**Blockers**');
    expect(handover).not.toContain('. ' + prerequisite.title + '\n\n');
  });

  it('propagates blocked dependencies through the selected graph', () => {
    const {
      saved,
      selections,
      createAction,
      moveAction,
      moveDecision,
      prerequisite,
      conflict,
      conflictAction,
    } = setup();
    moveDecision.status = 'accepted';
    moveDecision.decidedOn = '2026-12-13';
    prerequisite.status = 'completed';
    createAction.status = 'blocked';
    conflictAction.kind = 'evidence';
    conflictAction.dependencyIds = [moveAction.id];
    const selected = selections.map((selection) =>
      selection.actionId === conflict.actionId
        ? { ...selection, operation: 'manual' as const, decisionId: null }
        : selection,
    );

    const markdown = generateImplementationPlan(saved, selected);
    const creating = actionSection(markdown, createAction.title);
    const moving = actionSection(markdown, moveAction.title);
    const following = actionSection(markdown, conflictAction.title);
    expect(creating).toContain('The action is recorded as blocked.');
    expect(moving).toContain(
      createAction.title +
        ' (\x60' +
        createAction.id +
        '\x60) is blocked in this plan.',
    );
    expect(following).toContain(
      moveAction.title +
        ' (\x60' +
        moveAction.id +
        '\x60) is blocked in this plan.',
    );
    expect(following).toContain('**Plan status** Blocked');
  });

  it('shows a completed action as historical even when its decision remains proposed', () => {
    const { saved, move, moveAction } = setup();
    moveAction.status = 'completed';
    moveAction.owner = '';
    moveAction.acceptanceCriteria = '';
    const section = actionSection(
      generateImplementationPlan(saved, [move]),
      moveAction.title,
    );
    expect(section).toContain('**Plan status** Completed');
    expect(section).toContain('**Delivery path** Manual');
    expect(section).toContain('**Owner** Unassigned');
    expect(section).not.toContain('**Blockers**');
  });

  it('keeps unsupported creation requests manual and explains the limitation', () => {
    const { saved, create, createAction } = setup();
    const matchIndex = saved.project.architecture.mappings.findIndex(
      ({ targetId }) => targetId === create.targetNodeId,
    );
    saved.project.architecture.mappings.splice(matchIndex, 1);
    const section = actionSection(
      generateImplementationPlan(saved, [create]),
      createAction.title,
    );
    expect(section).toContain('**Plan status** Included');
    expect(section).toContain('**Delivery path** Manual');
    expect(section).toContain(
      '**Delivery path reason** Draft scaffolding requires an explicit target addition',
    );
  });

  it('blocks implementation work with missing ownership, acceptance criteria, or decision scope', () => {
    const { saved, create, createAction } = setup();
    createAction.owner = '';
    createAction.acceptanceCriteria = '';
    const decision = saved.project.targetState.designDecisions.find(
      ({ id }) => id === create.decisionId,
    )!;
    decision.scopeNodeIds = [];
    const section = actionSection(
      generateImplementationPlan(saved, [create]),
      createAction.title,
    );
    expect(section).toContain('**Plan status** Blocked');
    expect(section).toContain('Record an action owner.');
    expect(section).toContain('Record acceptance criteria.');
    expect(section).toContain(
      'The selected target is outside the recorded scope of the selected decision.',
    );
  });

  it('rejects invalid selections before yielding any handover', () => {
    const { saved, create } = setup();
    const invalid: ImplementationPlanSelection[][] = [
      [],
      [create, create],
      [{ ...create, actionId: 'missing' }],
      [{ ...create, decisionId: 'missing' }],
      [{ ...create, targetNodeId: 'missing' }],
      [{ ...create, targetNodeId: null }],
      [
        {
          ...create,
          operation: 'unsupported' as ImplementationPlanSelection['operation'],
        },
      ],
    ];
    for (const selection of invalid)
      expect(() => generateImplementationPlan(saved, selection)).toThrow(
        ImplementationPlanError,
      );
    expect(() =>
      generateImplementationPlan({ ...saved, revision: -1 }, [create]),
    ).toThrow(ImplementationPlanError);
  });

  it('rejects a cyclic source project even when one action is selected', () => {
    const { saved, create, createAction, moveAction } = setup();
    createAction.dependencyIds.push(moveAction.id);
    expect(() => generateImplementationPlan(saved, [create])).toThrow(
      'dependencies cannot form a cycle',
    );
  });

  it('escapes authored Markdown and controls without emitting hidden notes', () => {
    const { saved, create, createAction } = setup();
    createAction.title = 'Review #1 [guide](https://example.test/guide)';
    createAction.prerequisites =
      'Review owner@example.test\n- **Check** www.example.test\u2028Then review < root >.';
    createAction.notes = 'Unselected review note';
    const markdown = generateImplementationPlan(saved, [create]);
    expect(markdown).toContain(
      String.raw`### 1. Review \#1 \[guide\](https&#58;//example.test/guide)`,
    );
    expect(markdown).toContain(
      '**Delivery checks** Review `owner@example.test` - ' +
        String.raw`\*\*Check\*\* www&#46;example.test Then review &#60; root &#62;.`,
    );
    expect(markdown).not.toContain('Unselected review note');
    expect(markdown).not.toContain('\u2028');
  });

  it('renders email addresses in literal code spans without absorbing punctuation', () => {
    const { saved, create, createAction } = setup();
    createAction.owner = 'Platform team (owner@example.test)';
    createAction.prerequisites =
      'Contact ops+handover@northwind.example, or use mailto:backup@example.test.';
    const markdown = generateImplementationPlan(saved, [create]);
    expect(markdown).toContain(
      '**Owner** Platform team (`owner@example.test`)',
    );
    expect(markdown).toContain(
      '**Delivery checks** Contact `ops+handover@northwind.example`, or use mailto&#58;`backup@example.test`.',
    );
  });

  it('preserves benign bearer-token prose in the handover', () => {
    const { saved, create, createAction } = setup();
    const deliveryCheck =
      'Document whether a bearer token is required and review bearer authentication.';
    createAction.prerequisites = deliveryCheck;
    expect(generateImplementationPlan(saved, [create])).toContain(
      '**Delivery checks** ' + deliveryCheck,
    );
  });

  it.each([
    'Fictional client secret: sample-placeholder',
    'Authorization: Bearer demo-7',
    'Bearer fictional-test-value01',
  ])(
    'refuses credential-shaped text in an exported field without quoting the value',
    (value) => {
      const { saved, create, createAction } = setup();
      createAction.prerequisites = value;
      expect(() => generateImplementationPlan(saved, [create])).toThrow(
        new ImplementationPlanError(
          'A field selected for the implementation plan contains a restricted credential or certificate.',
        ),
      );
    },
  );
});
