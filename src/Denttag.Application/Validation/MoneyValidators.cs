using Denttag.Application.Accounting;
using Denttag.Application.Inventory;
using FluentValidation;

namespace Denttag.Application.Validation;

public sealed class UpsertSupplierRequestValidator : AbstractValidator<UpsertSupplierRequest>
{
    public UpsertSupplierRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().WithMessage("اسم المورد مطلوب.")
            .MaximumLength(FieldLimits.CompanyName).WithMessage("اسم المورد طويل جداً.");
        RuleFor(x => x.Phone).MaximumLength(FieldLimits.Phone);
        RuleFor(x => x.Address).MaximumLength(FieldLimits.Address);
        RuleFor(x => x.OpeningBalance).GreaterThanOrEqualTo(0m).WithMessage("الرصيد الافتتاحي ما ينفعش يكون بالسالب.");
    }
}

public sealed class MaterialPurchaseLineInputValidator : AbstractValidator<MaterialPurchaseLineInput>
{
    public MaterialPurchaseLineInputValidator()
    {
        RuleFor(x => x.ProductName).NotEmpty().WithMessage("اسم الصنف مطلوب.").MaximumLength(FieldLimits.CompanyName);
        RuleFor(x => x.Quantity).GreaterThan(0m).WithMessage("الكمية لازم تكون أكبر من صفر.");
        RuleFor(x => x.UnitPrice).GreaterThanOrEqualTo(0m).WithMessage("السعر ما ينفعش يكون بالسالب.");
    }
}

public sealed class RecordMaterialPurchaseRequestValidator : AbstractValidator<RecordMaterialPurchaseRequest>
{
    public RecordMaterialPurchaseRequestValidator()
    {
        RuleFor(x => x.SupplierName).NotEmpty().When(x => x.SupplierId is null).WithMessage("اختار المورد أو اكتب اسمه.");
        RuleFor(x => x.SupplierName).MaximumLength(FieldLimits.CompanyName);
        RuleFor(x => x.SupplierPhone).MaximumLength(FieldLimits.Phone);
        RuleFor(x => x.SupplierInvoiceRef).MaximumLength(FieldLimits.Reference);
        RuleFor(x => x.PaidAmount).GreaterThanOrEqualTo(0m).WithMessage("المبلغ المدفوع ما ينفعش يكون بالسالب.");
        RuleFor(x => x.Lines).NotEmpty().WithMessage("ضيف صنف واحد على الأقل.");
        RuleForEach(x => x.Lines).SetValidator(new MaterialPurchaseLineInputValidator());
    }
}

public sealed class RecordSupplierPaymentRequestValidator : AbstractValidator<RecordSupplierPaymentRequest>
{
    public RecordSupplierPaymentRequestValidator()
    {
        RuleFor(x => x.SupplierId).NotEmpty().WithMessage("اختار المورد.");
        RuleFor(x => x.Amount).GreaterThan(0m).WithMessage("المبلغ لازم يكون أكبر من صفر.");
        RuleFor(x => x.ReferenceNumber).MaximumLength(FieldLimits.Reference);
    }
}

public sealed class UpsertExpenseRequestValidator : AbstractValidator<UpsertExpenseRequest>
{
    public UpsertExpenseRequestValidator()
    {
        RuleFor(x => x.Amount).GreaterThan(0m).WithMessage("مبلغ المصروف لازم يكون أكبر من صفر.");
        RuleFor(x => x.VendorName).MaximumLength(FieldLimits.CompanyName);
        RuleFor(x => x.Description).MaximumLength(FieldLimits.ExpenseDescription).WithMessage("وصف المصروف طويل جداً.");
    }
}

public sealed class RecordPaymentRequestValidator : AbstractValidator<RecordPaymentRequest>
{
    public RecordPaymentRequestValidator()
    {
        RuleFor(x => x.DoctorId).NotEmpty().WithMessage("اختار الدكتور.");
        RuleFor(x => x.Amount).GreaterThan(0m).WithMessage("المبلغ لازم يكون أكبر من صفر.");
        RuleFor(x => x.ReferenceNumber).MaximumLength(FieldLimits.Reference);
        RuleFor(x => x.ChequeBankName).MaximumLength(FieldLimits.Reference);
    }
}

public sealed class UpsertPlanPriceRequestValidator : AbstractValidator<Denttag.Application.Pricing.UpsertPlanPriceRequest>
{
    private const int CurrencyLength = 3;
    private const int MaxCountryLength = 7;

    public UpsertPlanPriceRequestValidator()
    {
        RuleFor(x => x.PlanCode).NotEmpty().WithMessage("اختار الباقة.");
        RuleFor(x => x.CountryCode).NotEmpty().WithMessage("اكتب كود الدولة (EG أو SA أو DEFAULT).")
            .MaximumLength(MaxCountryLength)
            .Must(c => c.Trim().ToUpperInvariant() == "DEFAULT" || c.Trim().Length == 2).WithMessage("كود الدولة حرفين (EG) أو DEFAULT.");
        RuleFor(x => x.Currency).NotEmpty().Length(CurrencyLength).WithMessage("العملة 3 حروف (EGP، SAR، USD).")
            .Must(c => c.All(char.IsAsciiLetter)).WithMessage("العملة حروف إنجليزي بس.");
        RuleFor(x => x.Amount).GreaterThan(0m).WithMessage("السعر لازم يكون أكبر من صفر.");
    }
}
