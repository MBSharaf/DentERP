using System.Globalization;
using Denttag.Application.Abstractions;
using Denttag.Application.DataTransfer;
using Denttag.Domain.Enums;
using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Exports;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

/// <summary>
/// Builds the lab owner's full lab workbook. Only safe business fields are read: no password hashes,
/// tokens or storage keys, and every query is scoped to the caller's tenant.
/// </summary>
public sealed class DataTransferService(
    AppDbContext db,
    ITenantContext tenantContext,
    ICurrentUser currentUser) : IDataTransferService
{
    private static readonly IReadOnlyDictionary<CaseStatus, string> StatusAr = new Dictionary<CaseStatus, string>
    {
        [CaseStatus.Received] = "مستلمة",
        [CaseStatus.InProduction] = "قيد التصنيع",
        [CaseStatus.ReadyForDelivery] = "جاهزة للتسليم",
        [CaseStatus.Delivered] = "تم التسليم",
        [CaseStatus.Completed] = "مكتملة",
        [CaseStatus.OnHold] = "معلقة",
        [CaseStatus.Remake] = "إعادة تصنيع",
        [CaseStatus.Cancelled] = "ملغاة",
    };

    public async Task<ExportedFileResult> ExportLabWorkbookAsync(CancellationToken ct = default)
    {
        if (currentUser.Role != AppRoles.LabOwner)
            throw new ForbiddenAccessException("تحميل بيانات المعمل الكاملة متاح لصاحب المعمل فقط.", "owner_only");

        var tenantId = tenantContext.GetRequiredTenantId();
        var lab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        var doctors = await db.Doctors.AsNoTracking()
            .Where(d => d.TenantId == tenantId)
            .OrderBy(d => d.Code)
            .Select(d => new DoctorRow(
                d.Id, d.Code, d.FullNameAr, d.FullNameEn, d.Phone, d.WhatsApp, d.Email, d.Specialization,
                string.Join(" | ", d.Clinics.OrderByDescending(c => c.IsDefault).Select(c => c.Name)),
                d.OpeningBalance, d.CreditLimit, d.DefaultDiscountPercent, d.IsArchived, d.CreatedAtUtc))
            .ToListAsync(ct);
        var doctorNames = doctors.ToDictionary(d => d.Id, d => d.NameAr);

        var cases = await db.DentalCases.AsNoTracking()
            .Where(c => c.TenantId == tenantId)
            .OrderByDescending(c => c.CreatedAtUtc)
            .Select(c => new CaseRow(
                c.Id, c.CaseNumber, c.CreatedAtUtc, c.DueDateUtc, c.DeliveredAtUtc, c.DoctorId,
                c.Clinic != null ? c.Clinic.Name : null, c.PatientName,
                c.Items.Sum(i => i.UnitCount), c.Status, c.IsUrgent, c.ParentCaseId != null || c.Status == CaseStatus.Remake,
                c.CurrentStageNameAr, c.Subtotal, c.DiscountAmount, c.TotalAmount,
                c.Invoice != null ? c.Invoice.InvoiceNumber : null))
            .ToListAsync(ct);
        var caseNumbers = cases.ToDictionary(c => c.Id, c => c.CaseNumber);

        var lines = await db.CaseItems.AsNoTracking()
            .Where(i => i.TenantId == tenantId)
            .OrderBy(i => i.CaseId)
            .Select(i => new LineRow(i.CaseId, i.ServiceNameSnapshotAr, i.CategorySnapshot, i.ToothNumbersCsv, i.UnitCount, i.Shade, i.UnitPrice, i.LineTotal))
            .ToListAsync(ct);

        var generated = $"تاريخ التصدير: {DateTimeOffset.UtcNow.ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture)} UTC";
        using var wb = ExcelReport.NewWorkbook();

        ExcelReport.AddKeyValues(wb, "بيانات المعمل", lab.NameAr, generated,
        [
            ("اسم المعمل (عربي)", lab.NameAr),
            ("اسم المعمل (إنجليزي)", lab.NameEn),
            ("المحافظة", lab.Governorate),
            ("المدينة", lab.City),
            ("العنوان", lab.Address),
            ("التليفون", lab.PhonePrimary),
            ("تليفون إضافي", lab.PhoneSecondary),
            ("واتساب", lab.WhatsApp),
            ("البريد الإلكتروني", lab.Email),
            ("الموقع", lab.Website),
            ("السجل التجاري", lab.CommercialRegister),
            ("العملة", lab.CurrencyCode),
            ("عدد الدكاترة", doctors.Count.ToString(CultureInfo.InvariantCulture)),
            ("عدد الحالات", cases.Count.ToString(CultureInfo.InvariantCulture)),
            ("تاريخ إنشاء الحساب", lab.CreatedAtUtc),
        ]);

        ExcelReport.AddTable(wb, "الحالات", $"كل حالات {lab.NameAr}", generated,
        [
            new ExcelColumn<CaseRow>("رقم الحالة", c => c.CaseNumber),
            new ExcelColumn<CaseRow>("تاريخ الاستلام", c => c.ReceivedAt, ExcelColumnKind.Date),
            new ExcelColumn<CaseRow>("موعد التسليم", c => c.DueAt, ExcelColumnKind.Date),
            new ExcelColumn<CaseRow>("تاريخ التسليم الفعلي", c => c.DeliveredAt, ExcelColumnKind.Date),
            new ExcelColumn<CaseRow>("الدكتور", c => doctorNames.GetValueOrDefault(c.DoctorId)),
            new ExcelColumn<CaseRow>("العيادة / الفرع", c => c.Clinic),
            new ExcelColumn<CaseRow>("المريض", c => c.Patient),
            new ExcelColumn<CaseRow>("عدد الوحدات", c => c.Units, ExcelColumnKind.Integer, Sum: true),
            new ExcelColumn<CaseRow>("الحالة", c => StatusAr.GetValueOrDefault(c.Status, c.Status.ToString())),
            new ExcelColumn<CaseRow>("المرحلة الحالية", c => c.CurrentStage),
            new ExcelColumn<CaseRow>("مستعجلة", c => c.IsUrgent, ExcelColumnKind.YesNo),
            new ExcelColumn<CaseRow>("إعادة", c => c.IsRemake, ExcelColumnKind.YesNo),
            new ExcelColumn<CaseRow>("قبل الخصم", c => c.Subtotal, ExcelColumnKind.Money, Sum: true),
            new ExcelColumn<CaseRow>("الخصم", c => c.Discount, ExcelColumnKind.Money, Sum: true),
            new ExcelColumn<CaseRow>("الإجمالي", c => c.Total, ExcelColumnKind.Money, Sum: true),
            new ExcelColumn<CaseRow>("رقم الفاتورة", c => c.InvoiceNumber),
        ], cases);

        ExcelReport.AddTable(wb, "بنود الحالات", "تفاصيل الخدمات في كل حالة", generated,
        [
            new ExcelColumn<LineRow>("رقم الحالة", l => caseNumbers.GetValueOrDefault(l.CaseId)),
            new ExcelColumn<LineRow>("الخدمة", l => l.Service),
            new ExcelColumn<LineRow>("الخامة / الفئة", l => l.Category),
            new ExcelColumn<LineRow>("الأسنان", l => l.Teeth),
            new ExcelColumn<LineRow>("عدد الوحدات", l => l.Units, ExcelColumnKind.Integer, Sum: true),
            new ExcelColumn<LineRow>("اللون", l => l.Shade),
            new ExcelColumn<LineRow>("سعر الوحدة", l => l.UnitPrice, ExcelColumnKind.Money),
            new ExcelColumn<LineRow>("إجمالي البند", l => l.LineTotal, ExcelColumnKind.Money, Sum: true),
        ], lines);

        ExcelReport.AddTable(wb, "الدكاترة", "الدكاترة والعيادات", generated,
        [
            new ExcelColumn<DoctorRow>("الكود", d => d.Code),
            new ExcelColumn<DoctorRow>("الاسم", d => d.NameAr),
            new ExcelColumn<DoctorRow>("الاسم بالإنجليزي", d => d.NameEn),
            new ExcelColumn<DoctorRow>("التليفون", d => d.Phone),
            new ExcelColumn<DoctorRow>("واتساب", d => d.WhatsApp),
            new ExcelColumn<DoctorRow>("البريد", d => d.Email),
            new ExcelColumn<DoctorRow>("التخصص", d => d.Specialization),
            new ExcelColumn<DoctorRow>("العيادات", d => d.Clinics),
            new ExcelColumn<DoctorRow>("رصيد أول المدة", d => d.OpeningBalance, ExcelColumnKind.Money, Sum: true),
            new ExcelColumn<DoctorRow>("حد الائتمان", d => d.CreditLimit, ExcelColumnKind.Money),
            new ExcelColumn<DoctorRow>("خصم افتراضي %", d => d.DiscountPercent, ExcelColumnKind.Integer),
            new ExcelColumn<DoctorRow>("مؤرشف", d => d.IsArchived, ExcelColumnKind.YesNo),
            new ExcelColumn<DoctorRow>("تاريخ الإضافة", d => d.CreatedAt, ExcelColumnKind.Date),
        ], doctors);

        var stamp = DateTimeOffset.UtcNow.ToString("yyyyMMdd-HHmm", CultureInfo.InvariantCulture);
        return new ExportedFileResult(ExcelReport.ToBytes(wb), ExcelReport.ContentType, $"denttag-{lab.Slug}-{stamp}.xlsx");
    }

    private sealed record DoctorRow(
        Guid Id, string Code, string NameAr, string NameEn, string Phone, string? WhatsApp, string? Email, string? Specialization,
        string Clinics, decimal OpeningBalance, decimal? CreditLimit, decimal DiscountPercent, bool IsArchived, DateTimeOffset CreatedAt);

    private sealed record CaseRow(
        Guid Id, string CaseNumber, DateTimeOffset ReceivedAt, DateTimeOffset DueAt, DateTimeOffset? DeliveredAt, Guid DoctorId,
        string? Clinic, string Patient, int Units, CaseStatus Status, bool IsUrgent, bool IsRemake, string? CurrentStage,
        decimal Subtotal, decimal Discount, decimal Total, string? InvoiceNumber);

    private sealed record LineRow(Guid CaseId, string Service, string Category, string Teeth, int Units, string Shade, decimal UnitPrice, decimal LineTotal);
}
