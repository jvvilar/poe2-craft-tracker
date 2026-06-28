using System.Diagnostics;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace PoeCraftTracker.Desktop;

internal sealed class MainForm : Form
{
    private readonly ServerHost _serverHost = new();
    private readonly Label _loadingLabel;
    private readonly WebView2 _webView;
    private readonly CancellationTokenSource _startupCts = new();

    public MainForm()
    {
        Text = "PoE Craft Tracker";
        MinimumSize = new Size(1024, 700);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(18, 18, 18);

        _loadingLabel = new Label
        {
            Text = "Starting…",
            AutoSize = true,
            ForeColor = Color.FromArgb(200, 180, 120),
            Font = new Font("Segoe UI", 12F, FontStyle.Regular, GraphicsUnit.Point),
            BackColor = Color.Transparent
        };

        _webView = new WebView2
        {
            Dock = DockStyle.Fill,
            Visible = false
        };

        Controls.Add(_webView);
        Controls.Add(_loadingLabel);

        Load += OnFormLoad;
        FormClosing += OnFormClosing;
        Resize += (_, _) => CenterLoadingLabel();
    }

    public void BringToForeground()
    {
        if (InvokeRequired)
        {
            BeginInvoke(BringToForeground);
            return;
        }

        if (WindowState == FormWindowState.Minimized)
            WindowState = FormWindowState.Normal;

        Show();
        Activate();
        TopMost = true;
        TopMost = false;
    }

    private async void OnFormLoad(object? sender, EventArgs e)
    {
        CenterLoadingLabel();

        if (!await EnsureWebView2RuntimeAsync())
        {
            Close();
            return;
        }

        try
        {
            await _webView.EnsureCoreWebView2Async();
            _webView.CoreWebView2.Settings.AreDevToolsEnabled = false;
            _webView.CoreWebView2.NavigationStarting += OnNavigationStarting;

            if (!await _serverHost.StartAsync(_startupCts.Token))
            {
                MessageBox.Show(
                    this,
                    "Could not start the application server.\r\n\r\n" +
                    "Check %LocalAppData%\\PoeCraftTracker\\launcher.log for details, " +
                    "and ensure the app\\ folder is present next to the launcher.",
                    "PoE Craft Tracker",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                Close();
                return;
            }

            _loadingLabel.Visible = false;
            _webView.Visible = true;
            _webView.Source = new Uri($"http://127.0.0.1:{_serverHost.Port}/");
        }
        catch (OperationCanceledException)
        {
            // Form closed during startup.
        }
        catch (Exception ex)
        {
            MessageBox.Show(
                this,
                $"Could not start PoE Craft Tracker:\r\n\r\n{ex.Message}",
                "PoE Craft Tracker",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error);
            Close();
        }
    }

    private static async Task<bool> EnsureWebView2RuntimeAsync()
    {
        try
        {
            var version = CoreWebView2Environment.GetAvailableBrowserVersionString();
            return !string.IsNullOrEmpty(version);
        }
        catch (WebView2RuntimeNotFoundException)
        {
            var result = MessageBox.Show(
                "Microsoft WebView2 Runtime is required but was not found.\r\n\r\n" +
                "Open the download page in your browser?",
                "PoE Craft Tracker",
                MessageBoxButtons.YesNo,
                MessageBoxIcon.Warning);

            if (result == DialogResult.Yes)
            {
                Process.Start(new ProcessStartInfo
                {
                    FileName = "https://developer.microsoft.com/microsoft-edge/webview2/",
                    UseShellExecute = true
                });
            }

            return false;
        }
    }

    private void OnNavigationStarting(object? sender, CoreWebView2NavigationStartingEventArgs e)
    {
        if (!Uri.TryCreate(e.Uri, UriKind.Absolute, out var uri))
        {
            e.Cancel = true;
            return;
        }

        if (uri.Scheme is not ("http" or "https"))
        {
            e.Cancel = true;
            return;
        }

        if (!uri.Host.Equals("127.0.0.1", StringComparison.OrdinalIgnoreCase)
            && !uri.Host.Equals("localhost", StringComparison.OrdinalIgnoreCase))
        {
            e.Cancel = true;
        }
    }

    private void OnFormClosing(object? sender, FormClosingEventArgs e)
    {
        _startupCts.Cancel();
        _serverHost.Dispose();
    }

    private void CenterLoadingLabel()
    {
        _loadingLabel.Left = Math.Max(0, (ClientSize.Width - _loadingLabel.Width) / 2);
        _loadingLabel.Top = Math.Max(0, (ClientSize.Height - _loadingLabel.Height) / 2);
        _loadingLabel.BringToFront();
    }
}
