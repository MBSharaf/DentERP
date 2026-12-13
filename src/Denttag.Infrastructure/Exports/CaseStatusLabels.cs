using Denttag.Domain.Entities;

namespace Denttag.Infrastructure.Exports;

/// <summary>Arabic case status names used in exported files.</summary>
internal static class CaseStatusLabels
{
    public static string Ar(CaseStatus status) => status switch
    {
        CaseStatus.Received => "مستلمة",
        CaseStatus.InProduction => "قيد التصنيع",
        CaseStatus.ReadyForDelivery => "جاهزة للتسليم",
        CaseStatus.Delivered => "تم التسليم",
        CaseStatus.Completed => "مكتملة",
        CaseStatus.OnHold => "معلقة",
        CaseStatus.Remake => "إعادة تصنيع",
        CaseStatus.Cancelled => "ملغاة",
        _ => status.ToString(),
    };
}
