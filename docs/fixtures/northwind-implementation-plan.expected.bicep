// Draft management group preview. Review with the implementation plan.
// Saved project revision 7.
targetScope = 'tenant'

@description('ID of the existing parent management group, without its resource path. Start with a letter or digit. Use letters, digits, hyphens, underscores, periods or parentheses. End with a character other than a period.')
@minLength(1)
@maxLength(90)
param parent1GroupId string

@description('Unused ID for the new management group. Start with a letter or digit. Use letters, digits, hyphens, underscores, periods or parentheses. End with a character other than a period.')
@minLength(1)
@maxLength(90)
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
