// Lab approval states as the API numbers them.

// Matches Denttag.Domain.Enums.LabApprovalStatus (index = numeric value)
export const APPROVAL_NAMES = ['Approved', 'PendingApproval', 'Rejected'] as const

export type ApprovalName = (typeof APPROVAL_NAMES)[number]

export const approvalValue = (name: ApprovalName) => APPROVAL_NAMES.indexOf(name)
