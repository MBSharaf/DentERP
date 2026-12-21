---
name: aspnet-core-clean-code
description: Comprehensive Clean Code, Architecture, Security, and High-Performance engineering rules for ASP.NET Core backend development. Enforces strict layer separation, SOLID principles, EF Core and database optimization (including serverless PostgreSQL/Neon), async/await discipline, global error handling, and phased quality audits.
---

# ASP.NET Core Clean Code & High-Performance Backend Skill

Apply these rules strictly whenever designing, writing, refactoring, or reviewing any ASP.NET Core backend code. Every endpoint, service, query, and class MUST comply with these standards before being considered complete.

## 1. Architecture & Layer Separation

Follow a strict **Clean / Layered Architecture** where every layer has a single responsibility and dependencies point inward toward the domain.

| Layer | Responsibility | Strictly Forbidden |
| :--- | :--- | :--- |
| **API / Controllers** | HTTP routing, model binding, calling application services, returning HTTP status codes (`ActionResult<T>` / `IResult`). | Business logic, direct `DbContext` access, complex mapping, try/catch boilerplate. |
| **Application / Services** | Business rules, use-case orchestration, validation, transaction boundaries, DTO mapping. | HTTP-specific types (`HttpContext`, `IActionResult`), raw SQL formatting. |
| **Domain / Entities** | Core entities, value objects, domain enums, domain exceptions, business invariants. | Framework dependencies (EF Core attributes if avoidable, ASP.NET packages, external SDKs). |
| **Infrastructure / Data** | `DbContext`, EF Core configurations (`IEntityTypeConfiguration<T>`), repositories, caching, external API clients. | Business decisions or HTTP response shaping. |

### Recommended Project Structure

```text
src/
├── ProjectName.Api/
│   ├── Controllers/          # Thin controllers or Minimal API endpoints
│   ├── Middleware/           # Global exception handler, request logging
│   ├── Extensions/           # DI registration (AddApplication, AddInfrastructure)
│   └── Program.cs            # Clean composition root only
├── ProjectName.Application/
│   ├── Common/               # Result<T>, PagedResult<T>, interfaces
│   ├── DTOs/                 # Immutable C# records (Request / Response)
│   ├── Features/             # Or Services/ grouped by domain feature
│   └── Validators/           # FluentValidation validators
├── ProjectName.Domain/
│   ├── Entities/             # Domain models
│   ├── Enums/                # Domain constants/enums
│   └── Exceptions/           # Custom domain exceptions
└── ProjectName.Infrastructure/
    ├── Persistence/          # AppDbContext, Configurations/, Migrations/
    ├── Repositories/         # Data access implementations
    └── Services/             # Caching, Email, Storage, External HTTP clients
```

### DTO & Mapping Discipline
- **NEVER** expose EF Core database entities directly in API requests or responses (prevents over-posting attacks, circular reference errors, and leaking sensitive columns like `PasswordHash`).
- Use immutable C# `record` types for Request and Response DTOs (e.g., `public sealed record CreateOrderRequest(Guid CustomerId, IReadOnlyList<OrderItemDto> Items);`).
- Prefer explicit, compile-time-safe mapping (static extension methods or Mapperly) over reflection-heavy runtime mappers when performance is critical.

### Dependency Injection (DI) Rules
- **NEVER** instantiate services or `DbContext` manually with `new`. Always inject abstractions via constructor injection.
- Respect DI lifetimes strictly:
  - `Scoped`: `DbContext`, repositories, unit of work, request-scoped services.
  - `Transient`: Lightweight, stateless helper services.
  - `Singleton`: Thread-safe caches, configuration holders, stateless singletons.
- **NEVER** inject a `Scoped` service (like `DbContext`) into a `Singleton` service (prevents Captive Dependency bugs and memory leaks).
- Keep `Program.cs` clean by grouping registrations into extension methods (`builder.Services.AddApplicationServices()`, `builder.Services.AddInfrastructure(builder.Configuration)`).

---

## 2. Clean Code Rules (Non-Negotiable)

### Naming Conventions
- Use clear, intention-revealing names. Never use cryptic abbreviations (`x`, `d1`, `mgr`, `tmp`).
- Follow standard C# conventions:
  - `PascalCase` for classes, records, methods, properties, constants, and public members.
  - `camelCase` for local variables and method parameters.
  - `_camelCase` for private readonly fields.
  - `I` prefix for interfaces (`IOrderService`).
  - `Async` suffix for all asynchronous methods (`GetOrderByIdAsync`).
- Eliminate magic numbers and magic strings; extract them into named `const`, `enum`, or strongly typed `IOptions<T>` configuration classes.

### Method Design & Control Flow
- **Single Responsibility:** Each method should do one thing well and stay concise (aim for under 25–30 lines).
- **DRY (Don't Repeat Yourself):** Extract repeated logic into shared helper methods, base classes, or extension methods.
- **Early Return (Guard Clauses):** Validate inputs and exit early to keep nesting shallow (maximum 2 levels of indentation).

#### Bad vs. Good Example

```csharp
// BAD: Deep nesting, DbContext in controller, exposing entity, blocking call
[HttpGet("{id}")]
public IActionResult Get(int id)
{
    if (id > 0)
    {
        var user = _context.Users.Find(id);
        if (user != null)
        {
            if (user.IsActive)
            {
                return Ok(user); // Leaks PasswordHash and internal fields
            }
        }
    }
    return NotFound();
}

// GOOD: Thin controller, async + CancellationToken, DTO response, guard clauses
[HttpGet("{id:guid}")]
[ProducesResponseType(typeof(UserResponse), StatusCodes.Status200OK)]
[ProducesResponseType(StatusCodes.Status404NotFound)]
public async Task<ActionResult<UserResponse>> GetByIdAsync(Guid id, CancellationToken ct)
{
    var user = await _userService.GetActiveByIdAsync(id, ct);
    if (user is null)
        return NotFound();

    return Ok(user);
}
```

### SOLID Principles in ASP.NET Core

| Principle | Practical ASP.NET Core Enforcement |
| :--- | :--- |
| **S — Single Responsibility** | Controllers handle HTTP only; Services handle rules; Validators validate; Repositories query data. |
| **O — Open/Closed** | Add new behaviors (e.g., new payment gateways or notification channels) via new strategy implementations instead of editing giant `switch` statements. |
| **L — Liskov Substitution** | Implementations of an interface must honor its contract without throwing unexpected `NotImplementedException` errors. |
| **I — Interface Segregation** | Prefer small, focused interfaces (`IOrderReader`, `IOrderWriter`) over bloated "God interfaces" with 20 methods. |
| **D — Dependency Inversion** | High-level services depend on interfaces defined in `Application`/`Domain`, never directly on concrete `Infrastructure` classes. |

---

## 3. High-Efficiency & Performance Optimization Rules

Write every piece of backend code for high throughput, low latency, and minimal memory allocation.

### 1. Async/Await All the Way Down
- Every I/O-bound operation (database queries, HTTP calls, file I/O, Redis/cache calls) **MUST** be `async`/`await`.
- **ALWAYS** accept and forward `CancellationToken cancellationToken` from the Controller down through Services and into EF Core (`ToListAsync(ct)`, `SaveChangesAsync(ct)`).
- **NEVER** block async code with `.Result`, `.Wait()`, or `.GetAwaiter().GetResult()` (causes thread-pool starvation and deadlocks).
- **NEVER** use `async void` (except UI event handlers, which do not apply to ASP.NET Core).

### 2. EF Core & Database Optimization (PostgreSQL / Neon / SQL Server)
- **Read-Only Queries (`AsNoTracking`):** ALWAYS chain `.AsNoTracking()` on every read-only query that will not be updated. This skips EF Core change-tracking overhead and cuts memory usage significantly.
- **Database-Level Projection (`Select`):** ALWAYS project directly into your DTO inside `.Select(...)` before materializing with `.ToListAsync(ct)` or `.FirstOrDefaultAsync(ct)` so SQL fetches only the exact columns needed.
- **Mandatory Pagination:** NEVER return an unbounded table (`_db.Orders.ToListAsync()`). Every list endpoint MUST enforce pagination (e.g., `pageNumber`, `pageSize` with a strict max cap such as `100`, or cursor/keyset pagination for large tables).
- **Zero `N+1` Queries:** NEVER execute a database query inside a `foreach` or `for` loop. Fetch related data in a single round-trip using projection, `.Include()`, or `.AsSplitQuery()` when joining multiple collection navigations to prevent Cartesian explosions.
- **Bulk Operations:** Use EF Core `.ExecuteUpdateAsync()` and `.ExecuteDeleteAsync()` for bulk updates/deletes instead of loading entities into memory first.
- **Serverless & Pooled DB Discipline (Neon / PostgreSQL):** Keep database transactions as short as possible, never hold open transactions during external HTTP calls, define proper indexes on foreign keys and frequently filtered/sorted columns via `IEntityTypeConfiguration<T>`, and enable connection resiliency where appropriate.

#### High-Performance Query Example

```csharp
public async Task<PagedResult<OrderSummaryDto>> GetPagedOrdersAsync(
    int page,
    int pageSize,
    CancellationToken ct)
{
    page = Math.Max(1, page);
    pageSize = Math.Clamp(pageSize, 1, 100);

    var baseQuery = _dbContext.Orders
        .AsNoTracking()
        .Where(o => !o.IsDeleted);

    var totalCount = await baseQuery.CountAsync(ct);

    var items = await baseQuery
        .OrderByDescending(o => o.CreatedAtUtc)
        .Skip((page - 1) * pageSize)
        .Take(pageSize)
        .Select(o => new OrderSummaryDto(
            o.Id,
            o.OrderNumber,
            o.Customer.FullName,
            o.TotalAmount,
            o.Status))
        .ToListAsync(ct);

    return new PagedResult<OrderSummaryDto>(items, totalCount, page, pageSize);
}
```

### 3. Caching Strategy
- Cache read-heavy, infrequently changing data (settings, lookups, menus, permissions) using `IMemoryCache` (single instance) or `IDistributedCache` / Redis (multi-instance).
- Always set explicit expiration policies (`AbsoluteExpirationRelativeToNow` and/or `SlidingExpiration`) and invalidate cache keys when underlying data mutates.
- Use ASP.NET Core `OutputCache` for cacheable GET endpoints where appropriate.

### 4. Memory & Resource Discipline
- **NEVER** create `new HttpClient()` per request; always use `IHttpClientFactory` (typed or named clients) to prevent socket exhaustion.
- Return `IReadOnlyList<T>` or `IEnumerable<T>` instead of mutable `List<T>` when callers should not modify the collection.
- Use `StringBuilder` when concatenating strings inside loops.
- Dispose all `IDisposable` / `IAsyncDisposable` resources via `using` / `await using`.

---

## 4. Reliability, Security & Observability

### Global Exception Handling
- Implement centralized exception handling using `IExceptionHandler` (.NET 8+) or a global exception middleware.
- Return standardized **RFC 7807 `ProblemDetails`** responses (`application/problem+json`).
- **NEVER** expose stack traces, SQL errors, or internal exception details in production responses.
- **NEVER** swallow exceptions silently with empty `catch { }` blocks. Catch specific exceptions only when you can genuinely handle or translate them.

### Validation & Security
- Validate every incoming request at the API boundary using **FluentValidation** (or DataAnnotations for simple DTOs) before executing business logic.
- **SQL Injection Prevention:** Always use EF Core LINQ or parameterized queries (`FromSqlInterpolated`); NEVER concatenate raw user input into SQL strings.
- **Auth & Secrets:** Enforce `[Authorize]` and policy-based authorization explicitly; NEVER hardcode connection strings, JWT keys, or API keys in source code (use User Secrets locally and environment variables / secret managers in production).
- **Rate Limiting & CORS:** Configure ASP.NET Core built-in Rate Limiting (`AddRateLimiter`) on public/auth endpoints and restrict CORS to explicit allowed origins in production.

### Structured Logging
- Use `ILogger<T>` with structured message templates, NOT string interpolation:
  - **GOOD:** `_logger.LogInformation("Created order {OrderId} for customer {CustomerId}", order.Id, order.CustomerId);`
  - **BAD:** `_logger.LogInformation($"Created order {order.Id}");`
- Never log passwords, tokens, credit card numbers, or sensitive PII.

---

## 5. Phased Execution & Pre-Delivery Quality Audit

When building or modifying backend features, execute work in **modular, ordered phases**:
1. **Phase 1 — Domain & Contracts:** Entities, enums, EF configurations, and Request/Response DTO records.
2. **Phase 2 — Data Access:** `DbContext` updates, migrations, indexes, and optimized query methods.
3. **Phase 3 — Application Logic:** Services, business rules, validation, and caching.
4. **Phase 4 — API Layer:** Thin controllers/endpoints, status codes, authorization, and Swagger/OpenAPI annotations.
5. **Phase 5 — Verification:** Unit tests for business logic, integration tests for endpoints, and full code review.

Review each phase for Clean Code compliance and test it before moving to the next phase.

### Mandatory Pre-Delivery Checklist

Before completing any backend task, verify every item below:

- [ ] **Thin Controllers:** Zero business logic and zero direct `DbContext` queries inside controllers.
- [ ] **DTO Isolation:** No EF Core entities are exposed in API inputs or outputs.
- [ ] **Async & Cancellation:** All I/O calls are `async`/`await` with `CancellationToken` propagated end-to-end; zero `.Result` or `.Wait()`.
- [ ] **Query Efficiency:** Read queries use `.AsNoTracking()`, project only required columns via `.Select()`, enforce pagination, and contain zero `N+1` loops.
- [ ] **Clean Structure:** Meaningful names, small single-responsibility methods, early returns, no magic numbers/strings, no duplicated logic.
- [ ] **DI & Resources:** Proper DI lifetimes (no captive dependencies), `IHttpClientFactory` used for external HTTP calls.
- [ ] **Error Handling & Security:** Input validation active, global `ProblemDetails` exception handling in place, structured logging used without leaking secrets or PII.
- [ ] **Build & Tests Pass:** Code compiles cleanly with zero warnings where possible, and unit/integration tests pass.
