namespace PoeCraftTracker.Services;

public class PoeNinjaOptions
{
    public const string SectionName = "PoeNinja";

    public string BaseUrl { get; set; } = "https://poe.ninja/poe2/api";
    public int CacheMinutes { get; set; } = 60;
    public string? DefaultLeague { get; set; }
    public List<EconomyCategoryOptions> EconomyCategories { get; set; } = [];
}

public class EconomyCategoryOptions
{
    public string DisplayName { get; set; } = string.Empty;
    public string ApiType { get; set; } = string.Empty;
}
