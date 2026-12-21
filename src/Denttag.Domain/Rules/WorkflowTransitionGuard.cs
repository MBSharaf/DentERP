using System.Text.Json;
using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;

namespace Denttag.Domain.Rules;

/// <summary>
/// Pure domain transition guard for Dynamic Workflows:
/// prevents skipping mandatory stages, enforces allowed next-stage transitions,
/// enforces manager/doctor approval gates, and controls backward returns.
/// </summary>
public static class WorkflowTransitionGuard
{
    public static IReadOnlyList<string> ParseAllowedNextCodes(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return [];
        try
        {
            var parsed = JsonSerializer.Deserialize<List<string>>(json);
            return parsed?.Where(s => !string.IsNullOrWhiteSpace(s))
                .Select(s => s.Trim())
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList() ?? [];
        }
        catch (JsonException)
        {
            return [];
        }
    }

    public static void EnsureCanComplete(CaseStage stage, bool hasApprovedDoctorDesign)
    {
        if (stage.IsOnHold || stage.Status == StageStatus.OnHold)
            throw new DomainRuleException("لا يمكن إكمال مرحلة معلّقة (On Hold) قبل فك التعليق.", "stage_on_hold");

        if (stage.RequiresManagerApproval && !stage.ApprovedByManagerId.HasValue)
            throw new DomainRuleException("هذه المرحلة تتطلب موافقة المدير قبل الإكمال أو الانتقال.", "manager_approval_required");

        if (stage.RequiresDoctorApproval && !hasApprovedDoctorDesign)
            throw new DomainRuleException("هذه المرحلة تتطلب موافقة الطبيب على التصميم قبل الانتقال للمرحلة التالية.", "doctor_approval_required");
    }

    /// <summary>A stage cannot be finished while a mandatory stage before it is still open.</summary>
    public static void EnsureEarlierMandatoryStagesDone(IReadOnlyList<CaseStage> orderedStages, CaseStage stage)
    {
        var open = orderedStages.FirstOrDefault(s =>
            s.SortOrder < stage.SortOrder && s.IsMandatory && s.Status is not (StageStatus.Completed or StageStatus.Skipped));
        if (open is not null)
            throw new DomainRuleException(
                $"لا يمكن إنهاء هذه المرحلة قبل إكمال المرحلة الإلزامية '{open.StageNameAr}'.",
                "mandatory_stage_cannot_be_skipped");
    }

    public static void EnsureCanTransferForward(
        IReadOnlyList<CaseStage> orderedStages,
        CaseStage fromStage,
        CaseStage targetStage,
        bool hasApprovedDoctorDesign)
    {
        if (targetStage.SortOrder <= fromStage.SortOrder)
            throw new DomainRuleException("الانتقال للأمام يتطلب اختيار مرحلة لاحقة.", "invalid_forward_stage");

        EnsureCanComplete(fromStage, hasApprovedDoctorDesign);
        EnsureEarlierMandatoryStagesDone(orderedStages, fromStage);

        var allowed = ParseAllowedNextCodes(fromStage.AllowedNextStageCodesJson);
        if (allowed.Count > 0 && !allowed.Contains(targetStage.StageCode, StringComparer.OrdinalIgnoreCase))
        {
            throw new DomainRuleException(
                $"لا يُسمح بالانتقال مباشرة من مرحلة '{fromStage.StageNameAr}' إلى '{targetStage.StageNameAr}'.",
                "transition_not_allowed");
        }

        // Prevent skipping any mandatory intermediate stage that is not completed
        var skippedMandatory = orderedStages
            .Where(s => s.SortOrder > fromStage.SortOrder && s.SortOrder < targetStage.SortOrder)
            .FirstOrDefault(s => s.IsMandatory && s.Status != StageStatus.Completed);

        if (skippedMandatory is not null)
        {
            throw new DomainRuleException(
                $"لا يمكن تخطي المرحلة الإلزامية '{skippedMandatory.StageNameAr}'.",
                "mandatory_stage_cannot_be_skipped");
        }
    }

    public static void EnsureCanReturnToPrevious(CaseStage currentStage, CaseStage targetStage)
    {
        if (!currentStage.AllowReturnToPrevious)
            throw new DomainRuleException(
                $"لا يُسمح بإرجاع الحالة من مرحلة '{currentStage.StageNameAr}' لمرحلة سابقة.",
                "return_to_previous_disabled");

        if (targetStage.SortOrder >= currentStage.SortOrder)
            throw new DomainRuleException("الإرجاع يتطلب اختيار مرحلة سابقة.", "invalid_previous_stage");
    }
}
