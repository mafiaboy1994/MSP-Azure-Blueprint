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
- **Target parent** Northwind target root (`10000000-0000-4000-8000-000000001322`)
- **Decision** Create a production workloads management group in the target Northwind hierarchy. (`10000000-0000-4000-8000-000000001330`, Accepted)
- **Requirements** Establish a reviewed production workload boundary before changing the shared subscription placement. (`10000000-0000-4000-8000-000000001310`)
- **Findings** Production management group is missing from the recorded hierarchy (`10000000-0000-4000-8000-000000001340`, Accepted)
- **Dependencies** None
- **Delivery checks** Confirm the parent reference with the platform owner before delivery.
- **Outcome** A separately owned production group is recorded under the target parent.
- **Acceptance criteria** The new group and its parent match the accepted target design.

### 2. Move the shared subscription

- **Action reference** `10000000-0000-4000-8000-000000001349`
- **Recorded status** Planned
- **Plan status** Blocked
- **Delivery path** Manual
- **Owner** Northwind platform team
- **Target** Shared orders and test (`10000000-0000-4000-8000-000000001324`)
- **Recorded current parent** Northwind recorded root (`10000000-0000-4000-8000-000000001320`)
- **Target parent** Production workloads group (`10000000-0000-4000-8000-000000001323`)
- **Decision** Place the shared subscription under the production workloads management group after review. (`10000000-0000-4000-8000-000000001331`, Proposed)
- **Requirements** Establish a reviewed production workload boundary before changing the shared subscription placement. (`10000000-0000-4000-8000-000000001310`)
- **Findings** Subscription move window needs confirmation (`10000000-0000-4000-8000-000000001341`, Gather evidence)
- **Dependencies**
  - Create the production workloads management group (`10000000-0000-4000-8000-000000001350`, Planned, included in this plan)
  - Confirm the subscription move window (`10000000-0000-4000-8000-000000001352`, Deferred, outside this plan)
- **Delivery checks** Confirm the change window and review inherited controls.
- **Outcome** The shared subscription is placed under the agreed production group.
- **Acceptance criteria** The recorded subscription placement matches the reviewed move decision.
- **Blockers**
  - The selected decision is proposed. An accepted decision is required for implementation.
  - Confirm the subscription move window (`10000000-0000-4000-8000-000000001352`) is deferred and outside this plan.

### 3. Create the shared operations management group

- **Action reference** `10000000-0000-4000-8000-000000001353`
- **Recorded status** Planned
- **Plan status** Blocked
- **Delivery path** Manual
- **Owner** Northwind operations team
- **Target** Shared operations group (`10000000-0000-4000-8000-000000001335`)
- **Target parent** Northwind target root (`10000000-0000-4000-8000-000000001322`)
- **Decision** Record the owner of the proposed shared operations group. (`10000000-0000-4000-8000-000000001339`, Accepted)
- **Requirements** Record the ownership and creation decisions for a shared operations group. (`10000000-0000-4000-8000-000000001311`)
- **Findings** Shared operations group creation is awaiting a decision (`10000000-0000-4000-8000-000000001342`, Open)
- **Dependencies** None
- **Delivery checks** Confirm the parent reference with the operations owner before delivery.
- **Outcome** The shared operations group has a separate ownership boundary.
- **Acceptance criteria** The shared operations group and its parent match the reviewed creation decision.
- **Blockers**
  - The linked finding refers to Create the shared operations management group. (`10000000-0000-4000-8000-000000001338`, Proposed), which conflicts with the selected decision Record the owner of the proposed shared operations group. (`10000000-0000-4000-8000-000000001339`, Accepted).
