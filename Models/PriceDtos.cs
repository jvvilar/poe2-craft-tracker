namespace PoeCraftTracker.Models;

public record LeagueDto(string Name, string Url, string DisplayName, bool Hardcore, bool Indexed, bool IsCurrent);

public record ExchangeRatesDto(decimal Chaos, decimal Exalted);

public record PriceItemDto(
    string Id,
    string Name,
    string Category,
    decimal Chaos,
    decimal Divine,
    decimal Exalted);

public record PriceOverviewDto(
    string League,
    DateTime FetchedAt,
    bool Stale,
    ExchangeRatesDto Rates,
    IReadOnlyList<PriceItemDto> Items);
