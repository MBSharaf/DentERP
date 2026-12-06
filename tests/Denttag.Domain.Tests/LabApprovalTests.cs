using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Denttag.Domain.Exceptions;

namespace Denttag.Domain.Tests;

public sealed class LabApprovalTests
{
    private static readonly DateTimeOffset Registered = new(2026, 12, 1, 9, 0, 0, TimeSpan.Zero);
    private static readonly DateTimeOffset Approved = new(2026, 12, 4, 15, 30, 0, TimeSpan.Zero);

    private static Laboratory PendingLab()
    {
        var lab = new Laboratory { CreatedAtUtc = Registered, TrialStartedAtUtc = Registered, SubscriptionEndsAtUtc = Registered.AddDays(30) };
        lab.MarkPendingApproval();
        return lab;
    }

    [Fact]
    public void LabsCreatedByThePlatform_AreApprovedByDefault()
    {
        Assert.Equal(LabApprovalStatus.Approved, new Laboratory().ApprovalStatus);
    }

    [Fact]
    public void Approve_StartsTheTrialAtApprovalTime()
    {
        var lab = PendingLab();

        lab.Approve("Ops", "called the owner", Approved);

        Assert.Equal(LabApprovalStatus.Approved, lab.ApprovalStatus);
        Assert.Equal(Approved, lab.TrialStartedAtUtc);
        Assert.Equal(Approved.AddDays(Laboratory.TrialDays), lab.SubscriptionEndsAtUtc);
        Assert.Equal(SubscriptionStatus.Trial, lab.SubscriptionStatus);
        Assert.Equal("Ops", lab.ApprovalReviewedByName);
        Assert.Equal(Approved, lab.ApprovalReviewedAtUtc);
        Assert.Equal("called the owner", lab.ApprovalNotes);
    }

    [Fact]
    public void Reject_NeedsAReason_AndKeepsIt()
    {
        var lab = PendingLab();

        Assert.Throws<DomainRuleException>(() => lab.Reject("  ", "Ops", Approved));
        lab.Reject("Could not verify the lab", "Ops", Approved);

        Assert.Equal(LabApprovalStatus.Rejected, lab.ApprovalStatus);
        Assert.Equal("Could not verify the lab", lab.ApprovalRejectionReason);
    }

    [Fact]
    public void ARejectedLab_CanStillBeApprovedLater()
    {
        var lab = PendingLab();
        lab.Reject("No answer on the phone", "Ops", Registered.AddDays(1));

        lab.Approve("Ops", null, Approved);

        Assert.Equal(LabApprovalStatus.Approved, lab.ApprovalStatus);
        Assert.Null(lab.ApprovalRejectionReason);
    }

    [Fact]
    public void AnApprovedLab_CannotBeApprovedOrRejectedAgain()
    {
        var lab = PendingLab();
        lab.Approve("Ops", null, Approved);

        Assert.Throws<DomainRuleException>(() => lab.Approve("Ops", null, Approved));
        Assert.Throws<DomainRuleException>(() => lab.Reject("late change of mind", "Ops", Approved));
    }
}
