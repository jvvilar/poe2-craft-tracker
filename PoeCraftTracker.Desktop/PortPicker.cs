using System.Net;
using System.Net.Sockets;

namespace PoeCraftTracker.Desktop;

internal static class PortPicker
{
    private const int PreferredPort = 5180;
    private const int RandomPortMin = 49152;
    private const int RandomPortMax = 65535;
    private const int RandomRetryCount = 10;

    public static IEnumerable<int> GetCandidatePorts()
    {
        yield return PreferredPort;

        var seen = new HashSet<int> { PreferredPort };
        for (var i = 0; i < RandomRetryCount; i++)
        {
            var port = Random.Shared.Next(RandomPortMin, RandomPortMax + 1);
            if (seen.Add(port))
                yield return port;
        }
    }

    public static bool IsPortAvailable(int port)
    {
        try
        {
            using var listener = new TcpListener(IPAddress.Loopback, port);
            listener.Start();
            listener.Stop();
            return true;
        }
        catch (SocketException)
        {
            return false;
        }
    }
}
