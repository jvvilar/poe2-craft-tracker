using System.Diagnostics;
using System.Net.Http;

namespace PoeCraftTracker.Desktop;

internal sealed class ServerHost : IDisposable
{
    private static readonly string DataDir = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "PoeCraftTracker");

    private static readonly string LogPath = Path.Combine(DataDir, "launcher.log");

    private Process? _process;
    private HttpClient? _httpClient;

    public int Port { get; private set; }

    public async Task<bool> StartAsync(CancellationToken cancellationToken = default)
    {
        Directory.CreateDirectory(DataDir);

        var serverExe = Path.Combine(AppContext.BaseDirectory, "app", "PoeCraftTracker.exe");
        if (!File.Exists(serverExe))
        {
            Log($"Server executable not found: {serverExe}");
            return false;
        }

        var appDir = Path.GetDirectoryName(serverExe)!;

        foreach (var port in PortPicker.GetCandidatePorts())
        {
            if (!PortPicker.IsPortAvailable(port))
                continue;

            if (await TryStartOnPortAsync(serverExe, appDir, port, cancellationToken))
            {
                Port = port;
                return true;
            }
        }

        Log("Failed to start server on any candidate port.");
        return false;
    }

    private async Task<bool> TryStartOnPortAsync(
        string serverExe,
        string appDir,
        int port,
        CancellationToken cancellationToken)
    {
        KillProcess();

        var startInfo = new ProcessStartInfo
        {
            FileName = serverExe,
            WorkingDirectory = appDir,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true
        };

        startInfo.Environment["ASPNETCORE_URLS"] = $"http://127.0.0.1:{port}";
        startInfo.Environment["ASPNETCORE_ENVIRONMENT"] = "Production";
        startInfo.Environment["POE_CRAFT_TRACKER_DATA"] = DataDir;

        try
        {
            _process = Process.Start(startInfo);
            if (_process is null)
            {
                Log($"Process.Start returned null for port {port}.");
                return false;
            }

            _process.OutputDataReceived += (_, e) =>
            {
                if (!string.IsNullOrEmpty(e.Data))
                    Log($"[stdout] {e.Data}");
            };
            _process.ErrorDataReceived += (_, e) =>
            {
                if (!string.IsNullOrEmpty(e.Data))
                    Log($"[stderr] {e.Data}");
            };
            _process.BeginOutputReadLine();
            _process.BeginErrorReadLine();

            if (await WaitForHealthAsync(port, cancellationToken))
                return true;

            Log($"Health check failed for port {port}.");
            KillProcess();
            return false;
        }
        catch (Exception ex)
        {
            Log($"Failed to start server on port {port}: {ex.Message}");
            KillProcess();
            return false;
        }
    }

    private async Task<bool> WaitForHealthAsync(int port, CancellationToken cancellationToken)
    {
        _httpClient ??= new HttpClient { Timeout = TimeSpan.FromSeconds(2) };
        var url = $"http://127.0.0.1:{port}/";
        var deadline = DateTime.UtcNow.AddSeconds(15);

        while (DateTime.UtcNow < deadline)
        {
            cancellationToken.ThrowIfCancellationRequested();

            if (_process is { HasExited: true })
                return false;

            try
            {
                using var response = await _httpClient.GetAsync(url, cancellationToken);
                if (response.IsSuccessStatusCode)
                    return true;
            }
            catch (HttpRequestException)
            {
                // Server still starting.
            }
            catch (TaskCanceledException) when (!cancellationToken.IsCancellationRequested)
            {
                // Request timeout while polling.
            }

            await Task.Delay(500, cancellationToken);
        }

        return false;
    }

    public void KillProcess()
    {
        if (_process is null)
            return;

        try
        {
            if (!_process.HasExited)
            {
                _process.Kill(entireProcessTree: true);
                _process.WaitForExit(5000);
            }
        }
        catch (Exception ex)
        {
            Log($"Error stopping server: {ex.Message}");
        }
        finally
        {
            _process.Dispose();
            _process = null;
        }
    }

    private static void Log(string message)
    {
        try
        {
            Directory.CreateDirectory(DataDir);
            var line = $"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] {message}{Environment.NewLine}";
            File.AppendAllText(LogPath, line);
        }
        catch
        {
            // Best-effort logging only.
        }
    }

    public void Dispose()
    {
        KillProcess();
        _httpClient?.Dispose();
    }
}
