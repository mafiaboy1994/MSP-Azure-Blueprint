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
      const compile = (bicep: string | null) => {
        expect(bicep).not.toBeNull();
        const directory = mkdtempSync(join(tmpdir(), 'wp13-bicep-'));
        const file = join(directory, 'draft.bicep');
        try {
          writeFileSync(file, bicep!);
          const result = spawnSync(
            compiler!,
            ['build', file, '--stdout', '--no-restore'],
            {
              encoding: 'utf8',
              timeout: 25_000,
            },
          );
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
        } finally {
          unlinkSync(file);
          rmdirSync(directory);
        }
      };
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
