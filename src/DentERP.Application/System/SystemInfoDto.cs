namespace DentERP.Application.System;

public sealed record SystemInfoDto(
    string Product,
    string Version,
    string Environment,
    string DatabaseStatus,
    DateTimeOffset UtcNow);
