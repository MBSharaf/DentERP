using Denttag.Application.Auth;
using FluentValidation;

namespace Denttag.Application.Validation;

public sealed class RegisterLabRequestValidator : AbstractValidator<RegisterLabRequest>
{
    public RegisterLabRequestValidator()
    {
        RuleFor(x => x.LabNameAr).NotEmpty().WithMessage("اسم المعمل بالعربي مطلوب.").MaximumLength(FieldLimits.CompanyName);
        RuleFor(x => x.PhonePrimary).NotEmpty().WithMessage("رقم موبايل المعمل مطلوب.").MaximumLength(FieldLimits.Phone);
        RuleFor(x => x.OwnerFullName).NotEmpty().WithMessage("اسم صاحب المعمل مطلوب.").MaximumLength(FieldLimits.PersonName);
        RuleFor(x => x.OwnerEmail).NotEmpty().WithMessage("البريد الإلكتروني مطلوب.")
            .EmailAddress().WithMessage("البريد الإلكتروني مش صحيح.").MaximumLength(FieldLimits.Email);
        RuleFor(x => x.Password).NotEmpty().WithMessage("كلمة المرور مطلوبة.");
    }
}

public sealed class LoginRequestValidator : AbstractValidator<LoginRequest>
{
    public LoginRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty().WithMessage("اكتب البريد الإلكتروني أو رقم الموبايل.").MaximumLength(FieldLimits.Email);
        RuleFor(x => x.Password).NotEmpty().WithMessage("اكتب كلمة المرور.");
    }
}

public sealed class ForgotPasswordRequestValidator : AbstractValidator<ForgotPasswordRequest>
{
    public ForgotPasswordRequestValidator() =>
        RuleFor(x => x.Email).NotEmpty().WithMessage("اكتب البريد الإلكتروني.").MaximumLength(FieldLimits.Email);
}

public sealed class ResetPasswordWithCodeRequestValidator : AbstractValidator<ResetPasswordWithCodeRequest>
{
    public ResetPasswordWithCodeRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty().WithMessage("اكتب البريد الإلكتروني.").MaximumLength(FieldLimits.Email);
        RuleFor(x => x.Code).NotEmpty().WithMessage("اكتب الكود اللي وصلك.");
        RuleFor(x => x.NewPassword).NotEmpty().WithMessage("اكتب كلمة المرور الجديدة.");
    }
}

public sealed class ChangePasswordRequestValidator : AbstractValidator<ChangePasswordRequest>
{
    public ChangePasswordRequestValidator()
    {
        RuleFor(x => x.CurrentPassword).NotEmpty().WithMessage("اكتب كلمة المرور الحالية.");
        RuleFor(x => x.NewPassword).NotEmpty().WithMessage("اكتب كلمة المرور الجديدة.");
    }
}
