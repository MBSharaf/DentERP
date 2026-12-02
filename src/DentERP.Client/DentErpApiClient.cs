using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using DentERP.Application.Accounting;
using DentERP.Application.Auth;
using DentERP.Application.Cases;
using DentERP.Application.Common;
using DentERP.Application.Dashboard;
using DentERP.Application.Doctors;
using DentERP.Application.Eta;
using DentERP.Application.Invoices;
using DentERP.Application.LabProfile;
using DentERP.Application.Services;

namespace DentERP.Client;

public sealed class DentErpSessionStore
{
    public string? AccessToken { get; private set; }
    public string? RefreshToken { get; private set; }
    public CurrentUserDto? CurrentUser { get; private set; }
    public bool IsAuthenticated => !string.IsNullOrWhiteSpace(AccessToken) && CurrentUser is not null;

    public void SetSession(AuthResponse response)
    {
        AccessToken = response.AccessToken;
        RefreshToken = response.RefreshToken;
        CurrentUser = response.User;
    }

    public void Clear()
    {
        AccessToken = null;
        RefreshToken = null;
        CurrentUser = null;
    }
}

/// <summary>Shared typed C# SDK for Dent ERP consumed by WPF Desktop and .NET MAUI Mobile clients.</summary>
public sealed class DentErpApiClient(HttpClient http, DentErpSessionStore? session = null)
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);
    public DentErpSessionStore Session { get; } = session ?? new DentErpSessionStore();

    private void ApplyAuthHeader(HttpRequestMessage request)
    {
        if (!string.IsNullOrWhiteSpace(Session.AccessToken))
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Session.AccessToken);
    }

    private async Task<HttpResponseMessage> SendWithRefreshAsync(Func<HttpRequestMessage> factory, CancellationToken ct)
    {
        using var req = factory();
        ApplyAuthHeader(req);
        var res = await http.SendAsync(req, ct);

        if (res.StatusCode == HttpStatusCode.Unauthorized && !string.IsNullOrWhiteSpace(Session.RefreshToken))
        {
            res.Dispose();
            var refreshed = await TryRefreshAsync(ct);
            if (refreshed)
            {
                using var retry = factory();
                ApplyAuthHeader(retry);
                return await http.SendAsync(retry, ct);
            }
            using var fallback = factory();
            return await http.SendAsync(fallback, ct);
        }

        return res;
    }

    private async Task<bool> TryRefreshAsync(CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(Session.RefreshToken)) return false;
        using var res = await http.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshTokenRequest(Session.RefreshToken), JsonOpts, ct);
        if (!res.IsSuccessStatusCode)
        {
            Session.Clear();
            return false;
        }
        var auth = await res.Content.ReadFromJsonAsync<AuthResponse>(JsonOpts, ct);
        if (auth is null) return false;
        Session.SetSession(auth);
        return true;
    }

    private async Task<T> ReadJsonAsync<T>(HttpResponseMessage res, CancellationToken ct)
    {
        if (!res.IsSuccessStatusCode)
        {
            var body = await res.Content.ReadAsStringAsync(ct);
            throw new HttpRequestException($"Dent ERP API returned {(int)res.StatusCode}: {body}", null, res.StatusCode);
        }
        return (await res.Content.ReadFromJsonAsync<T>(JsonOpts, ct))!;
    }

    // ---- Auth ----

    public async Task<AuthResponse> LoginAsync(string email, string password, string? deviceInfo = "DentERP C# Client", CancellationToken ct = default)
    {
        using var res = await http.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(email, password, deviceInfo), JsonOpts, ct);
        var auth = await ReadJsonAsync<AuthResponse>(res, ct);
        Session.SetSession(auth);
        return auth;
    }

    public async Task<AuthResponse> RegisterLabAsync(RegisterLabRequest request, CancellationToken ct = default)
    {
        using var res = await http.PostAsJsonAsync("/api/v1/auth/register-lab", request, JsonOpts, ct);
        var auth = await ReadJsonAsync<AuthResponse>(res, ct);
        Session.SetSession(auth);
        return auth;
    }

    public async Task<CurrentUserDto> GetMeAsync(CancellationToken ct = default)
    {
        using var res = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Get, "/api/v1/auth/me"), ct);
        return await ReadJsonAsync<CurrentUserDto>(res, ct);
    }

    public async Task LogoutAsync(CancellationToken ct = default)
    {
        if (!string.IsNullOrWhiteSpace(Session.RefreshToken))
        {
            using var _ = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/logout")
            {
                Content = JsonContent.Create(new LogoutRequest(Session.RefreshToken), options: JsonOpts),
            }, ct);
        }
        Session.Clear();
    }

    // ---- Dashboard & Lab Profile ----

    public async Task<ExecutiveDashboardDto> GetExecutiveDashboardAsync(string period = "monthly", CancellationToken ct = default)
    {
        using var res = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Get, $"/api/v1/dashboard/executive?period={Uri.EscapeDataString(period)}"), ct);
        return await ReadJsonAsync<ExecutiveDashboardDto>(res, ct);
    }

    public async Task<LabProfileDto> GetLabProfileAsync(CancellationToken ct = default)
    {
        using var res = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Get, "/api/v1/lab/profile"), ct);
        return await ReadJsonAsync<LabProfileDto>(res, ct);
    }

    public async Task<IReadOnlyList<LabServiceDto>> GetLabServicesAsync(CancellationToken ct = default)
    {
        using var res = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Get, "/api/v1/lab/services"), ct);
        return await ReadJsonAsync<List<LabServiceDto>>(res, ct);
    }

    // ---- Doctors ----

    public async Task<PagedResult<DoctorSummaryDto>> ListDoctorsAsync(string? search = null, int pageSize = 50, CancellationToken ct = default)
    {
        var qs = $"?pageSize={pageSize}" + (string.IsNullOrWhiteSpace(search) ? "" : $"&search={Uri.EscapeDataString(search)}");
        using var res = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Get, $"/api/v1/doctors{qs}"), ct);
        return await ReadJsonAsync<PagedResult<DoctorSummaryDto>>(res, ct);
    }

    public async Task<byte[]> DownloadDoctorCasesExcelAsync(Guid doctorId, string lang = "ar", CancellationToken ct = default)
    {
        using var res = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Get, $"/api/v1/doctors/{doctorId}/cases/export-excel?lang={lang}"), ct);
        res.EnsureSuccessStatusCode();
        return await res.Content.ReadAsByteArrayAsync(ct);
    }

    // ---- Cases ----

    public async Task<PagedResult<CaseSummaryDto>> ListCasesAsync(string? q = null, int pageSize = 50, CancellationToken ct = default)
    {
        var qs = $"?pageSize={pageSize}" + (string.IsNullOrWhiteSpace(q) ? "" : $"&q={Uri.EscapeDataString(q)}");
        using var res = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Get, $"/api/v1/cases{qs}"), ct);
        return await ReadJsonAsync<PagedResult<CaseSummaryDto>>(res, ct);
    }

    public async Task<GlobalSearchResultDto> GlobalSearchAsync(string q, CancellationToken ct = default)
    {
        using var res = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Get, $"/api/v1/cases/search?q={Uri.EscapeDataString(q)}"), ct);
        return await ReadJsonAsync<GlobalSearchResultDto>(res, ct);
    }

    public async Task<CaseDetailDto> GetCaseAsync(Guid caseId, CancellationToken ct = default)
    {
        using var res = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Get, $"/api/v1/cases/{caseId}"), ct);
        return await ReadJsonAsync<CaseDetailDto>(res, ct);
    }

    public async Task<CaseDetailDto> CreateCaseAsync(CreateCaseRequest request, CancellationToken ct = default)
    {
        using var res = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Post, "/api/v1/cases")
        {
            Content = JsonContent.Create(request, options: JsonOpts),
        }, ct);
        return await ReadJsonAsync<CaseDetailDto>(res, ct);
    }

    public async Task<CaseDetailDto> UpdateCaseStageAsync(Guid caseId, Guid stageId, UpdateCaseStageRequest request, CancellationToken ct = default)
    {
        using var res = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Patch, $"/api/v1/cases/{caseId}/stages/{stageId}")
        {
            Content = JsonContent.Create(request, options: JsonOpts),
        }, ct);
        return await ReadJsonAsync<CaseDetailDto>(res, ct);
    }

    public async Task<CaseDetailDto> MarkCaseDeliveredAsync(Guid caseId, string? note = null, CancellationToken ct = default)
    {
        using var res = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Patch, $"/api/v1/cases/{caseId}/delivery")
        {
            Content = JsonContent.Create(new { note }, options: JsonOpts),
        }, ct);
        return await ReadJsonAsync<CaseDetailDto>(res, ct);
    }

    public async Task<byte[]> DownloadJobTicketPdfAsync(Guid caseId, string lang = "ar", CancellationToken ct = default)
    {
        using var res = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Get, $"/api/v1/cases/{caseId}/job-ticket.pdf?lang={lang}"), ct);
        res.EnsureSuccessStatusCode();
        return await res.Content.ReadAsByteArrayAsync(ct);
    }

    // ---- Invoices & Accounting ----

    public async Task<PagedResult<InvoiceSummaryDto>> ListInvoicesAsync(int pageSize = 50, CancellationToken ct = default)
    {
        using var res = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Get, $"/api/v1/invoices?pageSize={pageSize}"), ct);
        return await ReadJsonAsync<PagedResult<InvoiceSummaryDto>>(res, ct);
    }

    public async Task<InvoiceDetailDto> IssueSingleCaseInvoiceAsync(IssueSingleCaseInvoiceRequest request, CancellationToken ct = default)
    {
        using var res = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Post, "/api/v1/invoices/single-case")
        {
            Content = JsonContent.Create(request, options: JsonOpts),
        }, ct);
        return await ReadJsonAsync<InvoiceDetailDto>(res, ct);
    }

    public async Task<InvoiceDetailDto> IssueConsolidatedInvoiceAsync(IssueConsolidatedInvoiceRequest request, CancellationToken ct = default)
    {
        using var res = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Post, "/api/v1/invoices/consolidated")
        {
            Content = JsonContent.Create(request, options: JsonOpts),
        }, ct);
        return await ReadJsonAsync<InvoiceDetailDto>(res, ct);
    }

    public async Task<byte[]> DownloadInvoicePdfAsync(Guid invoiceId, string format = "a4", string lang = "ar", CancellationToken ct = default)
    {
        using var res = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Get, $"/api/v1/invoices/{invoiceId}/pdf?format={format}&lang={lang}"), ct);
        res.EnsureSuccessStatusCode();
        return await res.Content.ReadAsByteArrayAsync(ct);
    }

    public async Task<ProfitAndLossDto> GetProfitAndLossAsync(CancellationToken ct = default)
    {
        using var res = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Get, "/api/v1/accounting/pnl"), ct);
        return await ReadJsonAsync<ProfitAndLossDto>(res, ct);
    }

    public async Task<TrialBalanceDto> GetTrialBalanceAsync(CancellationToken ct = default)
    {
        using var res = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Get, "/api/v1/accounting/trial-balance"), ct);
        return await ReadJsonAsync<TrialBalanceDto>(res, ct);
    }

    // ---- Egypt ETA E-Invoicing (Used by WPF Windows USB e-Token Signer) ----

    public async Task<EtaPreparedCanonicalDto> PrepareEtaCanonicalAsync(Guid invoiceId, string? docType = null, CancellationToken ct = default)
    {
        var qs = string.IsNullOrWhiteSpace(docType) ? "" : $"?documentType={docType}";
        using var res = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Post, $"/api/v1/eta/invoices/{invoiceId}/prepare-canonical{qs}"), ct);
        return await ReadJsonAsync<EtaPreparedCanonicalDto>(res, ct);
    }

    public async Task<EtaDocumentDto> SubmitSignedEtaAsync(Guid invoiceId, SubmitSignedEtaRequest request, CancellationToken ct = default)
    {
        using var res = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Post, $"/api/v1/eta/invoices/{invoiceId}/submit-signed")
        {
            Content = JsonContent.Create(request, options: JsonOpts),
        }, ct);
        return await ReadJsonAsync<EtaDocumentDto>(res, ct);
    }

    public async Task<EtaDocumentDto> GetEtaDocumentStatusAsync(Guid etaDocumentId, CancellationToken ct = default)
    {
        using var res = await SendWithRefreshAsync(() => new HttpRequestMessage(HttpMethod.Get, $"/api/v1/eta/documents/{etaDocumentId}/status"), ct);
        return await ReadJsonAsync<EtaDocumentDto>(res, ct);
    }
}
