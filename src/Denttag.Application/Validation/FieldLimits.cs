namespace Denttag.Application.Validation;

/// <summary>Column sizes from the EF Core configuration, so a too-long value is a 400 and never a database error.</summary>
public static class FieldLimits
{
    public const int PersonName = 160;
    public const int CompanyName = 160;
    public const int Phone = 40;
    public const int Email = 200;
    public const int Address = 300;
    public const int Reference = 120;
    public const int ToothList = 200;
    public const int Shade = 24;
    public const int RemakeReason = 400;
    public const int StageName = 100;
    public const int DoctorCode = 32;
    public const int Specialty = 120;
    public const int ExpenseDescription = 320;
    public const int Notes = 500;
    public const decimal MaxPercent = 100m;
}
