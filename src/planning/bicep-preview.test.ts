import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  readFileSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import northwind from '../../docs/fixtures/northwind-implementation-plan.v1.json' with { type: 'json' };
import { validateProject } from '../projects/project-file';
import { generateBicepPreview } from './bicep-preview';
import {
  ImplementationPlanError,
  type ImplementationPlanSelection,
} from './implementation-plan';

const expected = readFileSync(
  new URL(
    '../../docs/fixtures/northwind-implementation-plan.expected.bicep',
    import.meta.url,
  ),
  'utf8',
);
const compiler = process.env.BICEP_CLI_PATH;
const resourceType = 'Microsoft.Management/managementGroups';

function setup() {
  const fixture = structuredClone(northwind);
  const project = validateProject(fixture.savedProject.project);
  const saved = { project, revision: fixture.savedProject.revision };
  const [move, shared, production] = fixture.selections as [
    ImplementationPlanSelection,
    ImplementationPlanSelection,
    ImplementationPlanSelection,
  ];
  const action = (id: string) =>
    project.remediation.actions.find((entry) => entry.id === id)!;
  const productionAction = action(production.actionId);
  const sharedAction = action(shared.actionId);
  const moveAction = action(move.actionId);
  const prerequisite = action(
    moveAction.dependencyIds.find((id) => id !== productionAction.id)!,
  );
  const approveShared = () => {
    project.analysis.findings.find(
      ({ id }) => id === sharedAction.findingIds[0],
    )!.decisionId = shared.decisionId;
  };
  const nestShared = () => {
    project.targetState.topology.relationships.find(
      ({ childId }) => childId === shared.targetNodeId,
    )!.parentId = production.targetNodeId!;
  };
  return {
    saved,
    move,
    shared,
    production,
    productionAction,
    sharedAction,
    prerequisite,
    selections: [move, shared, production],
    approveShared,
    nestShared,
  };
}

function addGroups(
  { saved, production, productionAction }: ReturnType<typeof setup>,
  count: number,
  parentFor: (previousGroupId: string, index: number) => string,
): ImplementationPlanSelection[] {
  const { targetState, architecture, remediation } = saved.project;
  const { topology, designDecisions } = targetState;
  const sourceNode = topology.nodes.find(
    ({ id }) => id === production.targetNodeId,
  )!;
  const sourceMapping = architecture.mappings.find(
    ({ targetId }) => targetId === sourceNode.id,
  )!;
  const sourceDecision = designDecisions.find(
    ({ id }) => id === production.decisionId,
  )!;
  const selections: ImplementationPlanSelection[] = [];
  const reference = (kind: number, index: number) =>
    '20000000-0000-4000-8000-' + String(kind * 1000 + index).padStart(12, '0');

  let previousGroupId = sourceNode.id;
  let decision = sourceDecision;
  for (let index = 0; index < count; index++) {
    if (index > 0 && index % 32 === 0) {
      decision = {
        ...sourceDecision,
        id: reference(5, index),
        scopeNodeIds: [],
      };
      designDecisions.push(decision);
    }
    const targetNodeId = reference(1, index);
    const actionId = reference(4, index);
    topology.nodes.push({
      ...sourceNode,
      id: targetNodeId,
      name: 'Fictional group ' + index,
    });
    topology.relationships.push({
      id: reference(2, index),
      kind: 'parent',
      parentId: parentFor(previousGroupId, index),
      childId: targetNodeId,
    });
    architecture.mappings.push({
      ...sourceMapping,
      id: reference(3, index),
      targetId: targetNodeId,
    });
    decision.scopeNodeIds.push(targetNodeId);
    remediation.actions.push({
      ...productionAction,
      id: actionId,
      title: 'Create fictional group ' + index,
      findingIds: [],
    });
    selections.push({
      ...production,
      actionId,
      targetNodeId,
      decisionId: decision.id,
    });
    previousGroupId = targetNodeId;
  }
  return selections;
}

function withDraft<T>(
  bicep: string | null,
  check: (file: string, directory: string) => T,
): T {
  if (bicep === null) throw new Error('Expected a Bicep preview to compile.');
  const directory = mkdtempSync(join(tmpdir(), 'wp13-bicep-'));
  const file = join(directory, 'draft.bicep');
  writeFileSync(file, bicep);
  try {
    return check(file, directory);
  } finally {
    unlinkSync(file);
    rmdirSync(directory);
  }
}

function runCompiler(file: string, command = 'build') {
  return spawnSync(compiler!, [command, file, '--stdout', '--no-restore'], {
    encoding: 'utf8',
    timeout: 25_000,
  });
}

describe('WP13 Bicep preview', () => {
  it('matches the Northwind Bicep draft and reports both blocked actions separately', () => {
    const { saved, selections, production, move, shared, prerequisite } =
      setup();
    const result = generateBicepPreview(saved, selections);
    expect(result).toMatchObject({
      format: 'v1alpha1',
      projectId: saved.project.metadata.id,
      savedRevision: saved.revision,
      bicep: expected,
      actions: [
        {
          actionId: production.actionId,
          decisionId: production.decisionId,
          targetNodeId: production.targetNodeId,
          status: 'previewed',
          resource: {
            symbol: 'group1',
            groupIdParameter: 'group1Id',
            displayNameParameter: 'group1DisplayName',
            parent: {
              nodeId: saved.project.targetState.topology.nodes[0]!.id,
              groupIdParameter: 'parent1GroupId',
            },
          },
        },
        {
          actionId: move.actionId,
          status: 'blocked',
          reasons: [
            expect.stringContaining('The selected decision is proposed.'),
            expect.stringContaining(
              prerequisite.id + ' is deferred and outside this plan.',
            ),
          ],
        },
        {
          actionId: shared.actionId,
          status: 'blocked',
          reasons: [
            expect.stringContaining(
              'which conflicts with the selected decision ' + shared.decisionId,
            ),
          ],
        },
      ],
    });
    expect(result.bicep).not.toContain(move.targetNodeId);
    expect(result.bicep).not.toContain(shared.targetNodeId);
  });

  it('keeps review labels in blocker descriptions and out of the generated Bicep', () => {
    const {
      saved,
      selections,
      prerequisite,
      production,
      shared,
      approveShared,
      nestShared,
    } = setup();
    const first = generateBicepPreview(saved, selections, (id) =>
      id === prerequisite.id ? prerequisite.title : undefined,
    );
    expect(first.bicep).toBe(expected);
    expect(first.actions[1]).toMatchObject({
      status: 'blocked',
      reasons: [
        expect.stringContaining('The selected decision is proposed.'),
        expect.stringContaining(
          prerequisite.title + ' (' + prerequisite.id + ') is deferred',
        ),
      ],
    });

    approveShared();
    nestShared();
    const missingParent = generateBicepPreview(saved, [shared], (id) =>
      id === production.targetNodeId ? 'Production workloads group' : undefined,
    );
    expect(missingParent.bicep).toBeNull();
    expect(missingParent.actions[0]).toMatchObject({
      status: 'blocked',
      reasons: [
        expect.stringContaining(
          'Parent Production workloads group (' +
            production.targetNodeId +
            ') needs',
        ),
      ],
    });
  });

  it('is deterministic, stays pinned to the saved revision, and leaves saved records untouched', () => {
    const { saved, selections, productionAction } = setup();
    const copy = structuredClone(saved);
    const first = generateBicepPreview(saved, selections);
    expect(generateBicepPreview(saved, [...selections].reverse())).toEqual(
      first,
    );
    expect(saved).toEqual(copy);
    productionAction.status = 'blocked';
    const next = generateBicepPreview(
      { ...saved, revision: saved.revision + 1 },
      selections,
    );
    expect(first.bicep).toBe(expected);
    expect(next.savedRevision).toBe(saved.revision + 1);
    expect(next.bicep).toBeNull();
  });

  it('omits authored labels and notes from Bicep and preview metadata', () => {
    const { saved, selections, productionAction, production } = setup();
    const authored = "Quote ' and ${group1} with a line break\nand more text";
    saved.project.metadata.name = authored;
    saved.project.targetState.topology.nodes.find(
      ({ id }) => id === production.targetNodeId,
    )!.name = authored;
    productionAction.title = authored;
    productionAction.prerequisites = authored;
    expect(generateBicepPreview(saved, selections)).toEqual(
      generateBicepPreview(setup().saved, selections),
    );
  });

  it('propagates a blocked prerequisite and accepts a completed dependency outside the selection', () => {
    const { saved, production, productionAction, prerequisite } = setup();
    productionAction.dependencyIds = [prerequisite.id];
    const manual = {
      actionId: prerequisite.id,
      operation: 'manual',
      decisionId: null,
      targetNodeId: null,
    } as const;
    const blocked = generateBicepPreview(saved, [production, manual]);
    expect(blocked.bicep).toBeNull();
    expect(blocked.actions[1]).toMatchObject({
      actionId: production.actionId,
      status: 'blocked',
      reasons: [prerequisite.id + ' is blocked in this plan.'],
    });
    prerequisite.status = 'completed';
    expect(generateBicepPreview(saved, [production]).bicep).toBe(expected);
    expect(
      generateBicepPreview(saved, [production, manual]).actions[0]?.status,
    ).toBe('completed');
  });

  it('keeps unfinished manual prerequisites visible and withholds dependent Bicep', () => {
    const { saved, production, productionAction, prerequisite } = setup();
    prerequisite.status = 'planned';
    productionAction.dependencyIds = [prerequisite.id];
    const manual = {
      actionId: prerequisite.id,
      operation: 'manual',
      decisionId: null,
      targetNodeId: null,
    } as const;
    const result = generateBicepPreview(saved, [production, manual]);
    expect(result.bicep).toBeNull();
    expect(result.actions.map(({ status }) => status)).toEqual([
      'manual',
      'blocked',
    ]);
    expect(result.actions[1]).toMatchObject({
      reasons: [expect.stringContaining(prerequisite.id)],
    });
  });

  it('keeps matched nodes and completed creation actions out of the template', () => {
    const { saved, production, productionAction, move } = setup();
    const existing = { ...production, targetNodeId: move.targetNodeId };
    saved.project.targetState.designDecisions
      .find(({ id }) => id === production.decisionId)!
      .scopeNodeIds.push(move.targetNodeId!);
    const unsupported = generateBicepPreview(saved, [existing]);
    expect(unsupported.bicep).toBeNull();
    expect(unsupported.actions[0]).toMatchObject({ status: 'manual' });
    productionAction.status = 'completed';
    const completed = generateBicepPreview(saved, [production]);
    expect(completed.bicep).toBeNull();
    expect(completed.actions[0]).toMatchObject({ status: 'completed' });
  });

  it('references a scaffolded parent and withholds children when the new parent is unavailable', () => {
    const {
      saved,
      shared,
      production,
      productionAction,
      approveShared,
      nestShared,
    } = setup();
    approveShared();
    nestShared();
    const result = generateBicepPreview(saved, [shared, production]);
    expect(result.bicep).toContain('id: group1.id');
    expect(result.bicep).not.toContain('parent2GroupId');
    expect(result.actions[1]).toMatchObject({
      actionId: shared.actionId,
      status: 'previewed',
      resource: {
        parent: { nodeId: production.targetNodeId, resourceSymbol: 'group1' },
      },
    });
    productionAction.status = 'blocked';
    for (const selections of [[shared, production], [shared]]) {
      const blocked = generateBicepPreview(saved, selections);
      expect(blocked.bicep).toBeNull();
      expect(blocked.actions.at(-1)).toMatchObject({
        actionId: shared.actionId,
        status: 'blocked',
        reasons: [expect.stringContaining(production.targetNodeId!)],
      });
    }
  });

  it('shares the external parent parameter and emits selected action dependencies', () => {
    const { saved, shared, production, sharedAction, approveShared } = setup();
    approveShared();
    sharedAction.dependencyIds = [production.actionId];
    const result = generateBicepPreview(saved, [shared, production]);
    expect(result.bicep?.match(/param parent\d+GroupId/g)).toEqual([
      'param parent1GroupId',
    ]);
    expect(result.bicep).toContain('  dependsOn: [\n    group1\n  ]');
  });

  it('withholds resources when action and hierarchy dependencies cannot be ordered together', () => {
    const {
      saved,
      shared,
      production,
      productionAction,
      approveShared,
      nestShared,
    } = setup();
    approveShared();
    nestShared();
    productionAction.dependencyIds = [shared.actionId];
    const result = generateBicepPreview(saved, [production, shared]);
    expect(result.bicep).toBeNull();
    expect(result.actions).toEqual(
      expect.arrayContaining(
        [production, shared].map(({ actionId }) =>
          expect.objectContaining({
            actionId,
            status: 'blocked',
            reasons: [
              'Cannot order the preview prerequisites. Review target parents and action dependencies.',
            ],
          }),
        ),
      ),
    );
  });

  it('withholds duplicate creation requests and rejects invalid plan selections', () => {
    const { saved, production, productionAction } = setup();
    const duplicateId = '10000000-0000-4000-8000-000000001399';
    saved.project.remediation.actions.push({
      ...productionAction,
      id: duplicateId,
    });
    const result = generateBicepPreview(saved, [
      production,
      { ...production, actionId: duplicateId },
    ]);
    expect(result.bicep).toBeNull();
    expect(result.actions.map(({ status }) => status)).toEqual([
      'blocked',
      'blocked',
    ]);
    expect(() => generateBicepPreview(saved, [production, production])).toThrow(
      ImplementationPlanError,
    );
    expect(() =>
      generateBicepPreview({ ...saved, revision: 0 }, [production]),
    ).toThrow(ImplementationPlanError);
  });

  it('previews six management-group levels and blocks deeper groups and their dependants', () => {
    const input = setup();
    const { saved, production, shared, sharedAction, approveShared } = input;
    const descendants = addGroups(input, 7, (previous) => previous);
    const levelSeven = descendants[5]!;
    approveShared();
    sharedAction.dependencyIds = [levelSeven.actionId];

    const result = generateBicepPreview(saved, [
      shared,
      ...descendants,
      production,
    ]);
    expect(
      result.actions.filter(({ status }) => status === 'previewed'),
    ).toHaveLength(6);
    expect(result.bicep?.match(/^resource /gm)).toHaveLength(6);
    expect(
      result.actions.find(
        ({ actionId }) => actionId === descendants[4]!.actionId,
      ),
    ).toMatchObject({ status: 'previewed' });
    for (const [selection, level] of [
      [levelSeven, 7],
      [descendants[6]!, 8],
    ] as const) {
      expect(
        result.actions.find(({ actionId }) => actionId === selection.actionId),
      ).toMatchObject({
        status: 'blocked',
        reasons: [
          expect.stringContaining(
            'management-group level ' + level + '. Azure allows 6',
          ),
        ],
      });
    }
    expect(
      result.actions.find(({ actionId }) => actionId === shared.actionId),
    ).toMatchObject({
      status: 'blocked',
      reasons: [expect.stringContaining(levelSeven.actionId)],
    });
  });

  it('accepts exactly 256 parameters and withholds an oversized template without losing existing blockers', () => {
    const input = setup();
    const { saved, production, shared } = input;
    const p = saved.project;
    const topology = p.targetState.topology;
    const rootId = topology.relationships.find(
      ({ childId }) => childId === production.targetNodeId,
    )!.parentId;
    const savedParent = topology.nodes.find(
      ({ id }) => id === production.targetNodeId,
    )!;
    const currentId = '20000000-0000-4000-8000-000000009001';
    const targetId = '20000000-0000-4000-8000-000000009002';
    const existing = { ...savedParent, name: 'Fictional existing parent' };
    p.currentState.topology.nodes.push({
      ...existing,
      id: currentId,
      observation: 'unknown',
      evidenceIds: [],
    });
    topology.nodes.push({ ...existing, id: targetId });
    topology.relationships.push({
      id: '20000000-0000-4000-8000-000000009003',
      kind: 'parent',
      parentId: rootId,
      childId: targetId,
    });
    p.architecture.mappings.push({
      id: '20000000-0000-4000-8000-000000009004',
      intention: 'match',
      currentId,
      targetId,
      note: '',
    });
    const groups = addGroups(input, 128, (_previous, index) =>
      index === 0 ? targetId : rootId,
    );

    const atLimit = generateBicepPreview(saved, [
      production,
      ...groups.slice(0, 126),
    ]);
    expect(atLimit.actions.every(({ status }) => status === 'previewed')).toBe(
      true,
    );
    expect(atLimit.bicep?.match(/^param /gm)).toHaveLength(256);

    const overLimit = generateBicepPreview(saved, [
      production,
      shared,
      ...groups.slice(1),
    ]);
    expect(overLimit.bicep).toBeNull();
    expect(overLimit.actions).toHaveLength(129);
    expect(
      overLimit.actions
        .filter(({ actionId }) => actionId !== shared.actionId)
        .every(
          (action) =>
            action.status === 'blocked' &&
            action.reasons[0]?.includes('needs 257 parameters'),
        ),
    ).toBe(true);
    expect(
      overLimit.actions.find(({ actionId }) => actionId === shared.actionId),
    ).toMatchObject({
      status: 'blocked',
      reasons: [
        expect.stringContaining('conflicts with the selected decision'),
      ],
    });
  });

  it('omits indirect dependencies and retains independent explicit dependencies', () => {
    const input = setup();
    const { saved, shared, production, approveShared, nestShared } = input;
    approveShared();
    nestShared();
    const root = saved.project.targetState.topology.relationships.find(
      ({ childId }) => childId === production.targetNodeId,
    )!.parentId;
    const [leaf, independent] = addGroups(input, 2, (_previous, index) =>
      index === 0 ? shared.targetNodeId! : root,
    ) as [ImplementationPlanSelection, ImplementationPlanSelection];
    saved.project.remediation.actions.find(
      ({ id }) => id === leaf.actionId,
    )!.dependencyIds = [production.actionId, independent.actionId];
    const result = generateBicepPreview(saved, [
      production,
      shared,
      leaf,
      independent,
    ]);
    expect(result.bicep?.match(/^ {2}dependsOn: \[\n[^\]]+\]/gm)).toEqual([
      '  dependsOn: [\n    group3\n  ]',
    ]);
    expect(result.bicep).toContain('id: group2.id');
    if (compiler) {
      withDraft(result.bicep, (file) => {
        const compiled = runCompiler(file);
        expect(compiled.status, compiled.stderr).toBe(0);
        expect(compiled.stderr.trim()).toBe('');
      });
    }
  });

  it.runIf(Boolean(compiler))(
    'bounds new and parent IDs in compiled parameter files',
    () => {
      const { saved, selections } = setup();
      withDraft(
        generateBicepPreview(saved, selections).bicep,
        (_file, directory) => {
          const parameters = join(directory, 'draft.bicepparam');
          try {
            for (const [parentLength, groupLength, valid] of [
              [90, 90, true],
              [91, 90, false],
              [90, 91, false],
            ] as const) {
              writeFileSync(
                parameters,
                [
                  "using './draft.bicep'",
                  "param parent1GroupId = '" + 'P'.repeat(parentLength) + "'",
                  "param group1Id = '" + 'G'.repeat(groupLength) + "'",
                  "param group1DisplayName = 'Fictional group'",
                ].join('\n'),
              );
              const result = runCompiler(parameters, 'build-params');
              if (valid) {
                expect(result.status, result.stderr).toBe(0);
                expect(result.stderr.trim()).toBe('');
              } else {
                expect(result.status).toBe(1);
                expect(result.stderr).toContain('BCP332');
              }
            }
          } finally {
            unlinkSync(parameters);
          }
        },
      );
    },
    60_000,
  );

  it.runIf(Boolean(compiler))(
    'compiles the actual Northwind and nested previews locally',
    () => {
      const {
        saved,
        selections,
        shared,
        production,
        approveShared,
        nestShared,
      } = setup();
      const compile = (bicep: string | null) =>
        withDraft(bicep, (file) => {
          const result = runCompiler(file);
          expect(result.status, result.error?.message ?? result.stderr).toBe(0);
          expect(result.stderr.trim()).toBe('');
          return JSON.parse(result.stdout) as {
            $schema: string;
            parameters: Record<
              string,
              { type: string; defaultValue?: unknown }
            >;
            resources: {
              type: string;
              apiVersion: string;
              dependsOn?: string[];
            }[];
          };
        });
      const template = compile(generateBicepPreview(saved, selections).bicep);
      expect(template.$schema).toContain('tenantDeploymentTemplate.json');
      expect(template.resources).toHaveLength(1);
      expect(template.resources[0]).toMatchObject({
        type: resourceType,
        apiVersion: '2020-05-01',
      });
      expect(Object.keys(template.parameters).sort()).toEqual([
        'group1DisplayName',
        'group1Id',
        'parent1GroupId',
      ]);
      expect(
        Object.values(template.parameters).every(
          (param) => param.type === 'string' && !('defaultValue' in param),
        ),
      ).toBe(true);

      approveShared();
      nestShared();
      const nested = compile(
        generateBicepPreview(saved, [shared, production]).bicep,
      );
      expect(nested.resources.map(({ type }) => type)).toEqual([
        resourceType,
        resourceType,
      ]);
      expect(nested.resources[1]?.dependsOn).toContain(
        "[tenantResourceId('Microsoft.Management/managementGroups', parameters('group1Id'))]",
      );
    },
    60_000,
  );
});
