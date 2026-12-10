using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;

namespace Denttag.Domain.Tests;

public sealed class CaseDesignTests
{
    private static CaseDesign Pending() => new() { Direction = DesignDirection.LabToDoctor, Status = DesignReviewStatus.PendingReview };

    [Theory]
    [InlineData("crown.html")]
    [InlineData("Bridge.HTM")]
    [InlineData("scan.stl")]
    [InlineData("arch.obj")]
    [InlineData("model.ply")]
    [InlineData("plan.pdf")]
    [InlineData("preview.png")]
    [InlineData("shade.jpg")]
    public void SupportedDesignFiles_AreAccepted(string name) => Assert.Equal(name, CaseDesign.ValidateFileName(name));

    [Theory]
    [InlineData("malware.exe")]
    [InlineData("design.html.exe")]
    [InlineData("script.js")]
    [InlineData("")]
    public void UnsupportedDesignFiles_AreRejected(string name) =>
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
