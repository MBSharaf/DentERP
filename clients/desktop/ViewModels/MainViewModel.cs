using System.Collections.ObjectModel;
using System.Net.Http;
using System.Windows;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using DentERP.Application.Cases;
using DentERP.Application.Dashboard;
using DentERP.Application.Invoices;
using DentERP.Client;
using DentERP.Desktop.Services;

namespace DentERP.Desktop.ViewModels;

public sealed partial class MainViewModel : ObservableObject
{
    private readonly DentErpApiClient _api;
    private readonly SilentPrintService _printer = new();
    private readonly OfflineDraftQueueService _offlineQueue = new();
    private readonly EtaUsbTokenSignerService _etaSigner = new();

    public MainViewModel()
    {
        var http = new HttpClient { BaseAddress = new Uri("http://localhost:5280") };
        _api = new DentErpApiClient(http);
    }

    [ObservableProperty] private string _email = "owner@nilelab.eg";
    [ObservableProperty] private string _password = "DentErp@123";
    [ObservableProperty] private bool _isAuthenticated;
    [ObservableProperty] private bool _isBusy;
    [ObservableProperty] private bool _isArabic = true;
    [ObservableProperty] private bool _isDarkTheme;
    [ObservableProperty] private string _labTitle = "Dent ERP Desktop";
    [ObservableProperty] private string _statusBanner = "جاهز لتسجيل الدخول — متصل بـ http://localhost:5280";
    [ObservableProperty] private string _searchQuery = string.Empty;
    [ObservableProperty] private int _pendingOfflineCount;
    [ObservableProperty] private int _detectedTokensCount;
    [ObservableProperty] private ExecutiveDashboardDto? _dashboard;

    public ObservableCollection<CaseSummaryDto> Cases { get; } = [];
    public ObservableCollection<InvoiceSummaryDto> Invoices { get; } = [];

    public FlowDirection CurrentFlowDirection => IsArabic ? FlowDirection.RightToLeft : FlowDirection.LeftToRight;

    [RelayCommand]
    private async Task LoginAsync()
    {
        try
        {
            IsBusy = true;
            StatusBanner = IsArabic ? "جاري تسجيل الدخول..." : "Signing in...";
            var auth = await _api.LoginAsync(Email, Password, "DentERP WPF Desktop");
            IsAuthenticated = true;
            LabTitle = IsArabic
                ? auth.User.LabNameAr ?? "معمل الأسنان"
                : auth.User.LabNameEn ?? "Dental Lab";

            DetectedTokensCount = _etaSigner.ListSigningCertificates().Count;
            await RefreshAllAsync();
        }
        catch (Exception ex)
        {
            StatusBanner = $"Error: {ex.Message}";
        }
        finally
        {
            IsBusy = false;
        }
    }

    [RelayCommand]
    private async Task RefreshAllAsync()
    {
        if (!IsAuthenticated) return;
        try
        {
            IsBusy = true;
            Dashboard = await _api.GetExecutiveDashboardAsync();

            var casesPage = await _api.ListCasesAsync(SearchQuery, pageSize: 50);
            Cases.Clear();
            foreach (var c in casesPage.Items) Cases.Add(c);

            var invPage = await _api.ListInvoicesAsync(pageSize: 50);
            Invoices.Clear();
            foreach (var i in invPage.Items) Invoices.Add(i);

            PendingOfflineCount = (await _offlineQueue.ListPendingAsync()).Count;
            StatusBanner = IsArabic
                ? $"متصل — {Cases.Count} حالة · {Invoices.Count} فاتورة · شهادات USB المتاحة: {DetectedTokensCount}"
                : $"Connected — {Cases.Count} cases · {Invoices.Count} invoices · USB Signing Certs: {DetectedTokensCount}";
        }
        catch (Exception ex)
        {
            StatusBanner = $"Sync error: {ex.Message}";
        }
        finally
        {
            IsBusy = false;
        }
    }

    [RelayCommand]
    private async Task PrintJobTicketAsync(CaseSummaryDto? c)
    {
        if (c is null) return;
        try
        {
            var pdf = await _api.DownloadJobTicketPdfAsync(c.Id, IsArabic ? "ar" : "en");
            var path = await _printer.SaveAndPrintPdfAsync(pdf, $"{c.CaseNumber}-ticket.pdf");
            StatusBanner = IsArabic ? $"تم إرسال تذكرة {c.CaseNumber} للطباعة ({path})" : $"Printed {c.CaseNumber} ({path})";
        }
        catch (Exception ex)
        {
            StatusBanner = $"Print error: {ex.Message}";
        }
    }

    [RelayCommand]
    private async Task PrintInvoiceAsync(InvoiceSummaryDto? inv)
    {
        if (inv is null) return;
        try
        {
            var pdf = await _api.DownloadInvoicePdfAsync(inv.Id, "a4", IsArabic ? "ar" : "en");
            var path = await _printer.SaveAndPrintPdfAsync(pdf, $"{inv.InvoiceNumber}.pdf");
            StatusBanner = IsArabic ? $"تم إرسال الفاتورة {inv.InvoiceNumber} للطباعة ({path})" : $"Printed {inv.InvoiceNumber}";
        }
        catch (Exception ex)
        {
            StatusBanner = $"Print error: {ex.Message}";
        }
    }

    [RelayCommand]
    private async Task SignAndSubmitEtaAsync(InvoiceSummaryDto? inv)
    {
        if (inv is null) return;
        try
        {
            IsBusy = true;
            var cert = _etaSigner.ListSigningCertificates().FirstOrDefault();
            var doc = await _etaSigner.SignAndSubmitInvoiceAsync(_api, inv.Id, cert);
            StatusBanner = IsArabic
                ? $"تم توقيع وإرسال الفاتورة {doc.InternalId} إلى ETA ({doc.SubmissionUuid})"
                : $"Signed & submitted {doc.InternalId} to ETA ({doc.SubmissionUuid})";
            await RefreshAllAsync();
        }
        catch (Exception ex)
        {
            StatusBanner = $"ETA Sign error: {ex.Message}";
        }
        finally
        {
            IsBusy = false;
        }
    }

    [RelayCommand]
    private async Task SyncOfflineQueueAsync()
    {
        try
        {
            var count = await _offlineQueue.SyncAllAsync(_api);
            PendingOfflineCount = (await _offlineQueue.ListPendingAsync()).Count;
            StatusBanner = IsArabic
                ? $"تمت مزامنة {count} حالة من قائمة الأوفلاين."
                : $"Synced {count} offline case drafts.";
            await RefreshAllAsync();
        }
        catch (Exception ex)
        {
            StatusBanner = $"Offline sync error: {ex.Message}";
        }
    }

    [RelayCommand]
    private void ToggleLanguage()
    {
        IsArabic = !IsArabic;
        OnPropertyChanged(nameof(CurrentFlowDirection));
    }

    [RelayCommand]
    private void ToggleTheme()
    {
        IsDarkTheme = !IsDarkTheme;
        App.ApplyDentErpTheme(IsDarkTheme);
    }
}
