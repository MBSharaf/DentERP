// Case design statuses and directions as the API numbers them.

// Matches Denttag.Domain.Entities.DesignReviewStatus / DesignDirection
const DESIGN_STATUS_NAMES = ['PendingReview', 'Approved', 'Rejected', 'Shared', 'Draft', 'ModificationRequested'] as const

const DESIGN_DIRECTION_NAMES = ['LabToDoctor', 'DoctorToLab'] as const

const statusValue = (name: (typeof DESIGN_STATUS_NAMES)[number]) => DESIGN_STATUS_NAMES.indexOf(name)

const directionValue = (name: (typeof DESIGN_DIRECTION_NAMES)[number]) => DESIGN_DIRECTION_NAMES.indexOf(name)

export const DesignStatus = {
  PendingReview: statusValue('PendingReview'),
  Approved: statusValue('Approved'),
  Rejected: statusValue('Rejected'),
  Shared: statusValue('Shared'),
  Draft: statusValue('Draft'),
  ModificationRequested: statusValue('ModificationRequested'),
}

export const DesignDirection = {
  LabToDoctor: directionValue('LabToDoctor'),
  DoctorToLab: directionValue('DoctorToLab'),
}
