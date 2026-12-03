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

    /// <summary>Only the Lab Owner, Lab Manager, Dispatch Supervisor, and Platform Admin may view SaaS subscription status & countdown.</summary>
    public static bool CanViewSubscription(string? role) =>
        role is LabOwner or LabManager or Supervisor or PlatformAdmin;
}

public enum SubscriptionStatus
{
    Trial = 0,
    Active = 1,
    PastDue = 2,
    Suspended = 3,
}
