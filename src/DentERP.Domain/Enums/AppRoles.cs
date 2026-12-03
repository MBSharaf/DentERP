namespace DentERP.Domain.Enums;

public static class AppRoles
{
    public const string PlatformAdmin = "PlatformAdmin";
    public const string LabOwner = "LabOwner";
    public const string LabManager = "LabManager";
    public const string Supervisor = "Supervisor";
    public const string Receptionist = "Receptionist";
    public const string Technician = "Technician";
    public const string Accountant = "Accountant";
    public const string Courier = "Courier";

    public static readonly string[] LabRoles =
    [
        LabOwner,
        LabManager,
        Supervisor,
        Receptionist,
        Technician,
        Accountant,
        Courier,
    ];

    public static bool IsValidLabRole(string role) =>
        LabRoles.Contains(role, StringComparer.Ordinal);
}

public enum SubscriptionStatus
{
    Trial = 0,
    Active = 1,
    PastDue = 2,
    Suspended = 3,
}
