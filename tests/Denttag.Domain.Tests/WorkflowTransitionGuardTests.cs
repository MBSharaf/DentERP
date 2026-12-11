using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;
using Denttag.Domain.Rules;

namespace Denttag.Domain.Tests;

public sealed class WorkflowTransitionGuardTests
{
    private static CaseStage Stage(int order, string code, string ar, bool mandatory = true,
        bool mgrApproval = false, bool docApproval = false, bool allowReturn = true, string allowedNext = "[]") =>
        new()
        {
            SortOrder = order,
            StageCode = code,
            StageNameAr = ar,
            StageNameEn = code,
            IsMandatory = mandatory,
            RequiresManagerApproval = mgrApproval,
            RequiresDoctorApproval = docApproval,
            AllowReturnToPrevious = allowReturn,
            AllowedNextStageCodesJson = allowedNext,
            Status = StageStatus.NotStarted,
        };

    [Fact]
    public void FinishingALaterStage_IsBlockedWhileAnEarlierMandatoryStageIsOpen()
    {
        var s1 = Stage(1, "design", "التصميم", mandatory: true);
        var s2 = Stage(2, "milling", "التفريز", mandatory: true);
        var s3 = Stage(3, "glazing", "الجليز", mandatory: true);

        var ex = Assert.Throws<DomainRuleException>(() =>
            WorkflowTransitionGuard.EnsureEarlierMandatoryStagesDone([s1, s2, s3], s3));
        Assert.Equal("mandatory_stage_cannot_be_skipped", ex.Code);
    }

    [Fact]
    public void FinishingALaterStage_IsAllowedOnceEarlierStagesAreCompletedOrSkipped()
    {
        var s1 = Stage(1, "design", "التصميم", mandatory: true);
        var s2 = Stage(2, "tryin", "بروفة", mandatory: true);
        var s3 = Stage(3, "glazing", "الجليز", mandatory: true);
        s1.Status = StageStatus.Completed;
        s2.Status = StageStatus.Skipped;

        WorkflowTransitionGuard.EnsureEarlierMandatoryStagesDone([s1, s2, s3], s3);
    }

    [Fact]
    public void TransferForward_FromAStageWithAnOpenMandatoryStageBeforeIt_IsBlocked()
    {
        var s1 = Stage(1, "design", "التصميم", mandatory: true);
        var s2 = Stage(2, "milling", "التفريز", mandatory: true);
        var s3 = Stage(3, "glazing", "الجليز", mandatory: true);

        var ex = Assert.Throws<DomainRuleException>(() =>
            WorkflowTransitionGuard.EnsureCanTransferForward([s1, s2, s3], s2, s3, hasApprovedDoctorDesign: true));
        Assert.Equal("mandatory_stage_cannot_be_skipped", ex.Code);
    }

    [Fact]
    public void TransferForward_CannotSkipMandatoryIntermediateStage()
    {
        var s1 = Stage(1, "design", "التصميم", mandatory: true);
        var s2 = Stage(2, "milling", "التفريز", mandatory: true);
        var s3 = Stage(3, "glazing", "الجليز", mandatory: true);
        var stages = new[] { s1, s2, s3 };

        var ex = Assert.Throws<DomainRuleException>(() =>
            WorkflowTransitionGuard.EnsureCanTransferForward(stages, s1, s3, hasApprovedDoctorDesign: true));
        Assert.Equal("mandatory_stage_cannot_be_skipped", ex.Code);
    }

    [Fact]
    public void TransferForward_AllowsSkippingOptionalIntermediateStage()
    {
        var s1 = Stage(1, "design", "التصميم", mandatory: true);
        var s2 = Stage(2, "tryin", "بروفة", mandatory: false);
        var s3 = Stage(3, "glazing", "الجليز", mandatory: true);
        var stages = new[] { s1, s2, s3 };

        WorkflowTransitionGuard.EnsureCanTransferForward(stages, s1, s3, hasApprovedDoctorDesign: true);
    }

    [Fact]
    public void TransferForward_BlocksDisallowedTargetStage()
    {
        var s1 = Stage(1, "design", "التصميم", allowedNext: "[\"milling\"]");
        var s2 = Stage(2, "milling", "التفريز", mandatory: false);
        var s3 = Stage(3, "glazing", "الجليز", mandatory: true);
        var stages = new[] { s1, s2, s3 };

        var ex = Assert.Throws<DomainRuleException>(() =>
            WorkflowTransitionGuard.EnsureCanTransferForward(stages, s1, s3, hasApprovedDoctorDesign: true));
        Assert.Equal("transition_not_allowed", ex.Code);
    }

    [Fact]
    public void Complete_RequiresManagerAndDoctorApprovalsWhenConfigured()
    {
        var mgrStage = Stage(1, "qc", "الجودة", mgrApproval: true);
        var ex1 = Assert.Throws<DomainRuleException>(() =>
            WorkflowTransitionGuard.EnsureCanComplete(mgrStage, hasApprovedDoctorDesign: true));
        Assert.Equal("manager_approval_required", ex1.Code);

        mgrStage.ApprovedByManagerId = Guid.NewGuid();
        WorkflowTransitionGuard.EnsureCanComplete(mgrStage, hasApprovedDoctorDesign: true);

        var docStage = Stage(2, "doctor-approval", "موافقة الطبيب", docApproval: true);
        var ex2 = Assert.Throws<DomainRuleException>(() =>
            WorkflowTransitionGuard.EnsureCanComplete(docStage, hasApprovedDoctorDesign: false));
        Assert.Equal("doctor_approval_required", ex2.Code);

        WorkflowTransitionGuard.EnsureCanComplete(docStage, hasApprovedDoctorDesign: true);
    }

    [Fact]
    public void ReturnToPrevious_RespectsAllowReturnToPreviousFlag()
    {
        var s1 = Stage(1, "reception", "الاستقبال");
        var s2 = Stage(2, "design", "التصميم", allowReturn: false);

        var ex = Assert.Throws<DomainRuleException>(() =>
            WorkflowTransitionGuard.EnsureCanReturnToPrevious(s2, s1));
        Assert.Equal("return_to_previous_disabled", ex.Code);

        s2.AllowReturnToPrevious = true;
        WorkflowTransitionGuard.EnsureCanReturnToPrevious(s2, s1);
    }
}
