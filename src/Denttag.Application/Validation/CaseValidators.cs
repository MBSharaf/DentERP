using Denttag.Application.Cases;
using FluentValidation;

namespace Denttag.Application.Validation;

public sealed class CaseItemInputValidator : AbstractValidator<CaseItemInput>
{
    public CaseItemInputValidator()
    {
        RuleFor(x => x.LabServiceId).NotEmpty().WithMessage("اختار نوع التركيبة.");
        RuleFor(x => x.ToothNumbersCsv).MaximumLength(FieldLimits.ToothList).WithMessage("قائمة الأسنان طويلة جداً.");
        RuleFor(x => x.Shade).MaximumLength(FieldLimits.Shade).WithMessage("اللون طويل جداً.");
        RuleFor(x => x.ExplicitUnits).GreaterThan(0).When(x => x.ExplicitUnits.HasValue).WithMessage("عدد الوحدات لازم يكون أكبر من صفر.");
        RuleFor(x => x.ManualUnitPriceOverride).GreaterThanOrEqualTo(0m).When(x => x.ManualUnitPriceOverride.HasValue)
            .WithMessage("السعر اليدوي ما ينفعش يكون بالسالب.");
    }
}

public sealed class CreateCaseRequestValidator : AbstractValidator<CreateCaseRequest>
{
    public CreateCaseRequestValidator()
    {
        RuleFor(x => x.DoctorId).NotEmpty().WithMessage("اختار الدكتور.");
        RuleFor(x => x.PatientName).NotEmpty().WithMessage("اسم المريض مطلوب.").MaximumLength(FieldLimits.PersonName);
        RuleFor(x => x.PickupAddress).MaximumLength(FieldLimits.Address).WithMessage("العنوان طويل جداً.");
        RuleFor(x => x.DiscountAmount).GreaterThanOrEqualTo(0m).WithMessage("الخصم ما ينفعش يكون بالسالب.");
        RuleFor(x => x.AdvanceDepositAmount).GreaterThanOrEqualTo(0m).WithMessage("العربون ما ينفعش يكون بالسالب.");
        RuleFor(x => x.Items).NotEmpty().WithMessage("ضيف تركيبة واحدة على الأقل.");
        RuleForEach(x => x.Items).SetValidator(new CaseItemInputValidator());
    }
}

public sealed class UpdateCaseRequestValidator : AbstractValidator<UpdateCaseRequest>
{
    public UpdateCaseRequestValidator()
    {
        RuleFor(x => x.PatientName).NotEmpty().WithMessage("اسم المريض مطلوب.").MaximumLength(FieldLimits.PersonName);
        RuleFor(x => x.PickupAddress).MaximumLength(FieldLimits.Address).WithMessage("العنوان طويل جداً.");
        RuleFor(x => x.DiscountAmount).GreaterThanOrEqualTo(0m).WithMessage("الخصم ما ينفعش يكون بالسالب.");
        RuleFor(x => x.AdvanceDepositAmount).GreaterThanOrEqualTo(0m).When(x => x.AdvanceDepositAmount.HasValue)
            .WithMessage("العربون ما ينفعش يكون بالسالب.");
        RuleForEach(x => x.Items).SetValidator(new CaseItemInputValidator());
    }
}

public sealed class CreateRemakeRequestValidator : AbstractValidator<CreateRemakeRequest>
{
    public CreateRemakeRequestValidator() =>
        RuleFor(x => x.Reason).NotEmpty().WithMessage("اكتب سبب الإعادة.").MaximumLength(FieldLimits.RemakeReason);
}

public sealed class CreateLabProductionStageRequestValidator : AbstractValidator<CreateLabProductionStageRequest>
{
    public CreateLabProductionStageRequestValidator() =>
        RuleFor(x => x.NameAr).NotEmpty().WithMessage("اسم المرحلة مطلوب.")
            .MaximumLength(FieldLimits.StageName).WithMessage("اسم المرحلة طويل جداً (الحد الأقصى 100 حرف).");
}
