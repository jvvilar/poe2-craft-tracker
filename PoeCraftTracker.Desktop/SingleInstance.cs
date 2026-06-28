using System.IO.Pipes;

namespace PoeCraftTracker.Desktop;

internal sealed class SingleInstanceManager : IDisposable
{
    private const string MutexName = @"Global\PoeCraftTracker.Desktop.v1";
    private const string PipeName = "PoeCraftTracker.Desktop.Activate";

    private readonly Mutex? _mutex;
    private CancellationTokenSource? _pipeCts;
    private Task? _pipeTask;

    public bool IsFirstInstance { get; }
    public bool SignaledExistingInstance { get; private set; }

    public SingleInstanceManager(Action onActivateRequested)
    {
        _mutex = new Mutex(true, MutexName, out var createdNew);
        IsFirstInstance = createdNew;

        if (IsFirstInstance)
            StartPipeServer(onActivateRequested);
        else
            SignaledExistingInstance = SignalExistingInstance();
    }

    private void StartPipeServer(Action onActivateRequested)
    {
        _pipeCts = new CancellationTokenSource();
        var token = _pipeCts.Token;

        _pipeTask = Task.Run(async () =>
        {
            while (!token.IsCancellationRequested)
            {
                try
                {
                    await using var server = new NamedPipeServerStream(
                        PipeName,
                        PipeDirection.In,
                        NamedPipeServerStream.MaxAllowedServerInstances,
                        PipeTransmissionMode.Byte,
                        PipeOptions.Asynchronous);

                    await server.WaitForConnectionAsync(token);

                    using var reader = new StreamReader(server);
                    var message = await reader.ReadLineAsync(token);
                    if (string.Equals(message, "ACTIVATE", StringComparison.Ordinal))
                        onActivateRequested();
                }
                catch (OperationCanceledException)
                {
                    break;
                }
                catch (IOException)
                {
                    // Retry on transient pipe errors.
                }
            }
        }, token);
    }

    private static bool SignalExistingInstance()
    {
        try
        {
            using var client = new NamedPipeClientStream(".", PipeName, PipeDirection.Out);
            client.Connect(3000);
            using var writer = new StreamWriter(client) { AutoFlush = true };
            writer.WriteLine("ACTIVATE");
            return true;
        }
        catch (IOException)
        {
            return false;
        }
        catch (TimeoutException)
        {
            return false;
        }
    }

    public void Dispose()
    {
        _pipeCts?.Cancel();
        try
        {
            _pipeTask?.Wait(TimeSpan.FromSeconds(2));
        }
        catch (AggregateException)
        {
            // Ignore cancellation during shutdown.
        }

        _pipeCts?.Dispose();

        if (_mutex is not null && IsFirstInstance)
        {
            try
            {
                _mutex.ReleaseMutex();
            }
            catch (ApplicationException)
            {
                // Mutex already released.
            }
        }

        _mutex?.Dispose();
    }
}
