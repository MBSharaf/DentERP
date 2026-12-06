namespace Denttag.Domain.Exceptions;

public sealed class TenantViolationException(string message) : Exception(message);

public sealed class DomainRuleException(string message, string code = "domain_rule_violation") : Exception(message)
{
    public string Code { get; } = code;
}

public sealed class NotFoundException(string entity, object key)
    : Exception($"{entity} '{key}' was not found.");

public sealed class ConflictException(string message, string code = "conflict") : Exception(message)
{
    public string Code { get; } = code;
}

public sealed class ForbiddenAccessException(string message, string code = "forbidden") : Exception(message) { public string Code { get; } = code; }

public sealed class TooManyAttemptsException(string message, string code = "too_many_attempts") : Exception(message)
{
    public string Code { get; } = code;
}

public sealed class UnbalancedJournalException(decimal totalDebit, decimal totalCredit)
    : Exception($"Journal entry is unbalanced: TotalDebit={totalDebit:0.#####}, TotalCredit={totalCredit:0.#####}.");
