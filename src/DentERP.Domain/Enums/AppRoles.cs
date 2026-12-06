namespace DentERP.Domain.Enums;

public static class AppRoles
{
    // Platform (SaaS Owner & Internal Team — NO Sales team)
    public const string PlatformAdmin = "PlatformAdmin";       // CEO / Founder (full control)
    public const string PlatformOps = "PlatformOps";           // Operations Manager
    public const string PlatformBilling = "PlatformBilling";   // Billing & Collections Admin
    public const string PlatformSupport = "PlatformSupport";   // Technical Support Specialist

    // Dental Laboratory Tenant Roles
    public const string LabOwner = "LabOwner";
    public const string LabManager = "LabManager";
    public const string Supervisor = "Supervisor";
    public const string Receptionist = "Receptionist";
    public const string Technician = "Technician";
    public const string Accountant = "Accountant";
    public const string Courier = "Courier";
    public const string DataEntry = "DataEntry";   // Case & doctor data entry only
    public const string Milling = "Milling";       // CAD/CAM milling: block stock and case-to-block traceability

    // External: a referring dentist with read access to their own cases in one lab (doctor portal)
    public const string Doctor = "Doctor";

    public static readonly string[] PlatformRoles =
    [
        PlatformAdmin,
        PlatformOps,
        PlatformBilling,
        PlatformSupport,
    ];

    public static readonly string[] LabRoles =
    [
        LabOwner,
        LabManager,
        Supervisor,
        Receptionist,
        Technician,
        Accountant,
        Courier,
        DataEntry,
        Milling,
    ];

    public static bool IsPlatformRole(string? role) =>
        role is not null && PlatformRoles.Contains(role, StringComparer.Ordinal);

    public static bool IsValidLabRole(string role) =>
        LabRoles.Contains(role, StringComparer.Ordinal);

    /// <summary>Only the Lab Owner, Lab Manager, and Platform team may view SaaS subscription status & countdown (NEVER Supervisor or Technicians).</summary>
    public static bool CanViewSubscription(string? role) =>
        role is LabOwner or LabManager || IsPlatformRole(role);
}

public enum SubscriptionStatus
{
    Trial = 0,
    Active = 1,
    PastDue = 2,
    Suspended = 3,
}
