using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;
using PoeCraftTracker.Data;
using PoeCraftTracker.Models;

namespace PoeCraftTracker.Services;

public class PriceService(
    PoeNinjaClient client,
    AppDbContext db,
    IMemoryCache cache,
    IOptions<PoeNinjaOptions> options,
    ILogger<PriceService> logger)
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        WriteIndented = false
    };

    private readonly PoeNinjaOptions _options = options.Value;

    public async Task<IReadOnlyList<LeagueDto>> GetLeaguesAsync(CancellationToken cancellationToken = default)
    {
        var indexState = await client.GetIndexStateAsync(cancellationToken);
        if (indexState is null)
            return [];

        var leagues = new List<LeagueDto>();

        foreach (var league in indexState.EconomyLeagues)
        {
            leagues.Add(new LeagueDto(
                league.Name,
                league.Url,
                league.DisplayName,
                league.Hardcore,
                league.Indexed,
                league.Indexed));
        }

        foreach (var league in indexState.OldEconomyLeagues)
        {
            leagues.Add(new LeagueDto(
                league.Name,
                league.Url,
                league.DisplayName,
                league.Hardcore,
                league.Indexed,
                false));
        }

        return leagues;
    }

    public async Task<string> ResolveLeagueAsync(string? league, CancellationToken cancellationToken = default)
    {
        if (!string.IsNullOrWhiteSpace(league))
            return league.Trim();

        if (!string.IsNullOrWhiteSpace(_options.DefaultLeague))
            return _options.DefaultLeague;

        var leagues = await GetLeaguesAsync(cancellationToken);
        var current = leagues.FirstOrDefault(l => l.IsCurrent);
        if (current is not null)
            return current.Name;

        return leagues.FirstOrDefault()?.Name ?? "Standard";
    }

    public Task<PriceOverviewDto> GetPricesAsync(string? league, bool forceRefresh = false, CancellationToken cancellationToken = default) =>
        GetPricesInternalAsync(league, forceRefresh, cancellationToken);

    private async Task<PriceOverviewDto> GetPricesInternalAsync(string? league, bool forceRefresh, CancellationToken cancellationToken)
    {
        var resolvedLeague = await ResolveLeagueAsync(league, cancellationToken);
        var cacheKey = $"prices:{resolvedLeague}";

        if (!forceRefresh && cache.TryGetValue(cacheKey, out PriceOverviewDto? cached) && cached is not null)
            return cached;

        try
        {
            var overview = await FetchFromPoeNinjaAsync(resolvedLeague, cancellationToken);
            await PersistCacheAsync(resolvedLeague, overview, cancellationToken);

            cache.Set(cacheKey, overview, TimeSpan.FromMinutes(_options.CacheMinutes));
            return overview;
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Failed to fetch prices from poe.ninja for league {League}", resolvedLeague);

            var stale = await LoadStaleCacheAsync(resolvedLeague, cancellationToken);
            if (stale is not null)
            {
                cache.Set(cacheKey, stale, TimeSpan.FromMinutes(5));
                return stale;
            }

            throw;
        }
    }

    private async Task<PriceOverviewDto> FetchFromPoeNinjaAsync(string league, CancellationToken cancellationToken)
    {
        var categories = _options.EconomyCategories;
        if (categories.Count == 0)
            throw new InvalidOperationException("No economy categories configured.");

        var tasks = categories.Select(async category =>
        {
            var overview = await client.GetEconomyOverviewAsync(league, category.ApiType, cancellationToken: cancellationToken);
            return (category.DisplayName, overview);
        });

        var results = await Task.WhenAll(tasks);

        decimal chaosRate = 1;
        decimal exaltedRate = 1;
        var items = new List<PriceItemDto>();

        foreach (var (displayName, overview) in results)
        {
            if (overview?.Lines is null || overview.Lines.Count == 0)
            {
                logger.LogInformation("No price lines returned for {Category} ({ApiType})", displayName, categories.First(c => c.DisplayName == displayName).ApiType);
                continue;
            }

            if (overview.Core?.Rates is not null)
            {
                if (overview.Core.Rates.TryGetValue("chaos", out var chaos))
                    chaosRate = chaos;
                if (overview.Core.Rates.TryGetValue("exalted", out var exalted))
                    exaltedRate = exalted;
            }

            var itemLookup = overview.Items.ToDictionary(i => i.Id, i => i.Name);
            foreach (var line in overview.Lines)
            {
                if (!itemLookup.TryGetValue(line.Id, out var name) || string.IsNullOrWhiteSpace(name))
                    continue;

                var divine = line.PrimaryValue;
                items.Add(new PriceItemDto(
                    line.Id,
                    name,
                    displayName,
                    divine * chaosRate,
                    divine,
                    divine * exaltedRate));
            }
        }

        items = items
            .GroupBy(i => i.Id)
            .Select(g => g.First())
            .OrderBy(i => i.Category)
            .ThenBy(i => i.Name)
            .ToList();

        return new PriceOverviewDto(
            league,
            DateTime.UtcNow,
            false,
            new ExchangeRatesDto(chaosRate, exaltedRate),
            items);
    }

    private async Task PersistCacheAsync(string league, PriceOverviewDto overview, CancellationToken cancellationToken)
    {
        var json = JsonSerializer.Serialize(overview, JsonOptions);
        var existing = await db.PriceCaches.FirstOrDefaultAsync(c => c.League == league, cancellationToken);

        if (existing is null)
        {
            db.PriceCaches.Add(new PriceCache
            {
                League = league,
                FetchedAt = overview.FetchedAt,
                PayloadJson = json
            });
        }
        else
        {
            existing.FetchedAt = overview.FetchedAt;
            existing.PayloadJson = json;
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    private async Task<PriceOverviewDto?> LoadStaleCacheAsync(string league, CancellationToken cancellationToken)
    {
        var cached = await db.PriceCaches.AsNoTracking()
            .FirstOrDefaultAsync(c => c.League == league, cancellationToken);

        if (cached is null)
            return null;

        var overview = JsonSerializer.Deserialize<PriceOverviewDto>(cached.PayloadJson, JsonOptions);
        if (overview is null)
            return null;

        return overview with { Stale = true, FetchedAt = cached.FetchedAt };
    }
}
