using DentERP.Domain.Entities;
using DentERP.Domain.Exceptions;

namespace DentERP.Domain.Tests;

public sealed class CaseDesignTests
{
    private static CaseDesign Pending() => new() { Direction = DesignDirection.LabToDoctor, Status = DesignReviewStatus.PendingReview };

    [Theory]
    [InlineData("crown.html")]
    [InlineData("Bridge.HTM")]
    public void HtmlFiles_AreAccepted(string name) => Assert.Equal(name, CaseDesign.ValidateFileName(name));

    [Theory]
    [InlineData("scan.stl")]
    [InlineData("design.html.exe")]
    [InlineData("")]
    public void NonHtmlFiles_AreRejected(string name) =>
        Assert.Throws<DomainRuleException>(() => CaseDesign.ValidateFileName(name));

    [Theory]
    [InlineData(null)]
    [InlineData("  ")]
    [InlineData("no")]
    public void Reject_RequiresAReason(string? reason)
    {
        var d = Pending();
        var ex = Assert.Throws<DomainRuleException>(() => d.Reject(reason, "Dr", DateTimeOffset.UtcNow));
        Assert.Equal(DesignReviewStatus.PendingReview, d.Status);
        Assert.Contains("سبب", ex.Message);
    }

    [Fact]
    public void Reject_StoresReason_AndCannotBeReviewedTwice()
    {
        var d = Pending();
        d.Reject("  contact too tight  ", "Dr. A", DateTimeOffset.UtcNow);
        Assert.Equal(DesignReviewStatus.Rejected, d.Status);
        Assert.Equal("contact too tight", d.RejectionReason);
        Assert.Throws<DomainRuleException>(() => d.Approve("Dr. A", DateTimeOffset.UtcNow));
    }

    [Fact]
    public void DoctorSharedFile_CannotBeApproved()
    {
        var d = new CaseDesign { Direction = DesignDirection.DoctorToLab, Status = DesignReviewStatus.Shared };
        Assert.Throws<DomainRuleException>(() => d.Approve("x", DateTimeOffset.UtcNow));
    }
}
