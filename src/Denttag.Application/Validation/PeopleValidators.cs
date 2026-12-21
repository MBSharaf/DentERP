using Denttag.Application.Doctors;
using Denttag.Application.Staff;
using FluentValidation;

namespace Denttag.Application.Validation;

public sealed class UpsertDoctorRequestValidator : AbstractValidator<UpsertDoctorRequest>
{
    public UpsertDoctorRequestValidator()
    {
        RuleFor(x => x.FullNameAr).NotEmpty().When(x => string.IsNullOrWhiteSpace(x.FullNameEn)).WithMessage("اسم الدكتور مطلوب.");
        RuleFor(x => x.FullNameAr).MaximumLength(FieldLimits.PersonName);
        RuleFor(x => x.FullNameEn).MaximumLength(FieldLimits.PersonName);
        RuleFor(x => x.Phone).MaximumLength(FieldLimits.Phone);
        RuleFor(x => x.WhatsApp).MaximumLength(FieldLimits.Phone);
        RuleFor(x => x.Email).EmailAddress().When(x => !string.IsNullOrWhiteSpace(x.Email)).WithMessage("البريد الإلكتروني مش صحيح.")
            .MaximumLength(FieldLimits.Email);
        RuleFor(x => x.Code).MaximumLength(FieldLimits.DoctorCode).WithMessage("كود الدكتور يجب ألا يتجاوز 32 حرفاً.");
        RuleFor(x => x.DefaultDiscountPercent).InclusiveBetween(0m, FieldLimits.MaxPercent).WithMessage("نسبة الخصم لازم تكون من 0 لـ 100.");
        RuleFor(x => x.CreditLimit).GreaterThanOrEqualTo(0m).When(x => x.CreditLimit.HasValue).WithMessage("حد الائتمان ما ينفعش يكون بالسالب.");
        RuleFor(x => x.InitialClinicAddress).MaximumLength(FieldLimits.Address);
    }
}

public sealed class CreateStaffMemberRequestValidator : AbstractValidator<CreateStaffMemberRequest>
{
    public CreateStaffMemberRequestValidator()
    {
        RuleFor(x => x.FullName).NotEmpty().WithMessage("اسم الموظف مطلوب.").MaximumLength(FieldLimits.PersonName);
        RuleFor(x => x.Email).NotEmpty().WithMessage("البريد الإلكتروني مطلوب.")
            .EmailAddress().WithMessage("البريد الإلكتروني مش صحيح.").MaximumLength(FieldLimits.Email);
        RuleFor(x => x.Phone).MaximumLength(FieldLimits.Phone);
        RuleFor(x => x.Password).NotEmpty().WithMessage("كلمة المرور مطلوبة.");
        RuleFor(x => x.Role).NotEmpty().WithMessage("اختار الوظيفة.");
        RuleFor(x => x.SpecialtyLabel).MaximumLength(FieldLimits.Specialty);
    }
}

public sealed class UpdateStaffMemberRequestValidator : AbstractValidator<UpdateStaffMemberRequest>
{
    public UpdateStaffMemberRequestValidator()
    {
        RuleFor(x => x.FullName).NotEmpty().WithMessage("اسم الموظف مطلوب.").MaximumLength(FieldLimits.PersonName);
        RuleFor(x => x.Phone).MaximumLength(FieldLimits.Phone);
        RuleFor(x => x.Role).NotEmpty().WithMessage("اختار الوظيفة.");
        RuleFor(x => x.SpecialtyLabel).MaximumLength(FieldLimits.Specialty);
    }
}

public sealed class ResetStaffPasswordRequestValidator : AbstractValidator<ResetStaffPasswordRequest>
{
    public ResetStaffPasswordRequestValidator() =>
        RuleFor(x => x.NewPassword).NotEmpty().WithMessage("اكتب كلمة المرور الجديدة.");
}

public sealed class UpsertTechnicianCompensationRequestValidator : AbstractValidator<UpsertTechnicianCompensationRequest>
{
    public UpsertTechnicianCompensationRequestValidator()
    {
        RuleFor(x => x.BaseMonthlySalary).GreaterThanOrEqualTo(0m).WithMessage("القيم المالية لا يمكن أن تكون سالبة.");
        RuleFor(x => x.WeeklySalary).GreaterThanOrEqualTo(0m).WithMessage("القيم المالية لا يمكن أن تكون سالبة.");
        RuleFor(x => x.DefaultRatePerUnit).GreaterThanOrEqualTo(0m).WithMessage("القيم المالية لا يمكن أن تكون سالبة.");
        RuleFor(x => x.RemakePenaltyValue).GreaterThanOrEqualTo(0m).WithMessage("القيم المالية لا يمكن أن تكون سالبة.");
    }
}

public sealed class PostTechnicianSettlementRequestValidator : AbstractValidator<PostTechnicianSettlementRequest>
{
    public PostTechnicianSettlementRequestValidator()
    {
        RuleFor(x => x.TechnicianUserId).NotEmpty().WithMessage("اختار الموظف.");
        RuleFor(x => x.PeriodEndUtc).GreaterThanOrEqualTo(x => x.PeriodStartUtc).WithMessage("تاريخ نهاية الفترة لازم يكون بعد بدايتها.");
    }
}
