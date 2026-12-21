import { useAuth } from '../../../context/useAuth'

export interface CasePermissions {
  canAssign: boolean
  canManageInvoices: boolean
  canCreate: boolean
  canEditCase: boolean
  canDeleteCase: boolean
  /** A technician (or anyone limited to their own cases) sees only what is assigned to them. */
  isScopedTech: boolean
  canSeePrices: boolean
}

/** What the signed-in user may do on the cases screen; the server enforces the same rules. */
export function useCasePermissions(): CasePermissions {
  const { user } = useAuth()
  const isOwnerOrManager = user?.role === 'LabOwner' || user?.role === 'LabManager'
  const permissions = user?.permissions
  return {
    canAssign: isOwnerOrManager || user?.role === 'Supervisor' || Boolean(permissions?.canAssignTechnicians),
    canManageInvoices: isOwnerOrManager || user?.role === 'Accountant' || Boolean(permissions?.canManageInvoices),
    canCreate: isOwnerOrManager || user?.role === 'Supervisor' || user?.role === 'Receptionist' || Boolean(permissions?.canCreateCases),
    canEditCase: isOwnerOrManager || Boolean(permissions?.canEditCases),
    canDeleteCase: isOwnerOrManager || Boolean(permissions?.canDeleteCases),
    isScopedTech: user?.role === 'Technician' || Boolean(permissions?.onlyAssignedCases),
    canSeePrices: isOwnerOrManager || user?.role === 'Accountant' || Boolean(user?.canViewPrices || permissions?.canViewPrices),
  }
}
