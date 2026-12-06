namespace Denttag.Domain.Enums;

/// <summary>Platform review of a lab. Approved is 0 so labs that existed before this feature stay approved.</summary>
public enum LabApprovalStatus
{
    Approved = 0,
    PendingApproval = 1,
    Rejected = 2,
}
