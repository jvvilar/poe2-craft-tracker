using System.Net.Http.Json;
using Microsoft.Extensions.Options;

namespace PoeCraftTracker.Services;

public class PoeNinjaClient(HttpClient httpClient, IOptions<PoeNinjaOptions> options)
{
    private readonly PoeNinjaOptions _options = options.Value;

    public async Task<PoeNinjaIndexState?> GetIndexStateAsync(CancellationToken cancellationToken = default)
    {
        var url = $"{_options.BaseUrl.TrimEnd('/')}/data/index-state";
        return await httpClient.GetFromJsonAsync<PoeNinjaIndexState>(url, cancellationToken);
    }

    public async Task<PoeNinjaEconomyOverview?> GetEconomyOverviewAsync(
        string leagueDisplayName,
        string type,
        string? version = null,
        CancellationToken cancellationToken = default)
    {
        var exchangeVersion = string.IsNullOrWhiteSpace(version) ? "current" : version;
        var query = Uri.EscapeDataString(leagueDisplayName);
        var url = $"{_options.BaseUrl.TrimEnd('/')}/economy/exchange/{exchangeVersion}/overview?league={query}&type={Uri.EscapeDataString(type)}";
        return await httpClient.GetFromJsonAsync<PoeNinjaEconomyOverview>(url, cancellationToken);
    }
}
