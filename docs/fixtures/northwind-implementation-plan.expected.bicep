// Draft management group preview. Review with the implementation plan.
// Saved project revision 7.
targetScope = 'tenant'

@description('ID of the existing parent management group, without its resource path.')
@minLength(1)
param parent1GroupId string

@minLength(1)
param group1Id string

@minLength(1)
param group1DisplayName string

resource group1 'Microsoft.Management/managementGroups@2020-05-01' = {
  name: group1Id
  properties: {
    displayName: group1DisplayName
    details: {
      parent: {
        id: tenantResourceId('Microsoft.Management/managementGroups', parent1GroupId)
      }
    }
  }
}
