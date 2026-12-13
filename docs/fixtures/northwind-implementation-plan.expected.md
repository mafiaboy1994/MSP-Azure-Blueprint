# Draft implementation plan

- **Project** Northwind Cycle Works
- **Project reference** `10000000-0000-4000-8000-000000001300`
- **Saved revision** 7
- **Project schema** `v1alpha7`
- **Plan format** `v1alpha1`

## Actions in dependency order

### 1. Create the production workloads management group

- **Action reference** `10000000-0000-4000-8000-000000001350`
- **Recorded status** Planned
- **Plan status** Included
- **Delivery path** Draft scaffold candidate
- **Owner** Northwind platform team
- **Target** Production workloads group (`10000000-0000-4000-8000-000000001323`)
- **Recorded parent** Northwind target root (`10000000-0000-4000-8000-000000001322`)
- **Decision** Create a production workloads management group in the target Northwind hierarchy. (`10000000-0000-4000-8000-000000001330`, Accepted)
- **Requirements** Establish a reviewed production workload boundary before changing the shared subscription placement. (`10000000-0000-4000-8000-000000001310`)
- **Findings** Production management group is missing from the recorded hierarchy (`10000000-0000-4000-8000-000000001340`, Accepted)
- **Dependencies** None
- **Prerequisites** Confirm the parent reference with the platform owner before delivery.
- **Outcome** A separately owned production group is recorded under the target parent.
- **Acceptance criteria** The new group and its parent match the accepted target design.

### 2. Move the shared subscription

- **Action reference** `10000000-0000-4000-8000-000000001351`
- **Recorded status** Planned
- **Plan status** Blocked
- **Delivery path** Manual
- **Owner** Northwind platform team
- **Target** Shared orders and test (`10000000-0000-4000-8000-000000001324`)
- **Recorded parent** Production workloads group (`10000000-0000-4000-8000-000000001323`)
- **Decision** Place the shared subscription under the production workloads management group after review. (`10000000-0000-4000-8000-000000001331`, Proposed)
- **Requirements** Establish a reviewed production workload boundary before changing the shared subscription placement. (`10000000-0000-4000-8000-000000001310`)
- **Findings** Subscription move window needs confirmation (`10000000-0000-4000-8000-000000001341`, Gather evidence)
- **Dependencies**
  - Create the production workloads management group (`10000000-0000-4000-8000-000000001350`, Planned, included in this plan)
  - Confirm the subscription move window (`10000000-0000-4000-8000-000000001352`, Deferred, outside this plan)
- **Prerequisites** Confirm the change window and review inherited controls.
- **Outcome** The shared subscription is placed under the agreed production group.
- **Acceptance criteria** The recorded subscription placement matches the reviewed move decision.
- **Blockers**
  - The selected decision is proposed. An accepted decision is required for implementation.
  - Confirm the subscription move window (`10000000-0000-4000-8000-000000001352`) is deferred and outside this plan.
