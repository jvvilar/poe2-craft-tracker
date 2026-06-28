using System.Text.Json.Serialization;

namespace PoeCraftTracker.Services;

public class PoeNinjaIndexState
{
    [JsonPropertyName("economyLeagues")]
    public List<PoeNinjaLeague> EconomyLeagues { get; set; } = [];

    [JsonPropertyName("oldEconomyLeagues")]
    public List<PoeNinjaLeague> OldEconomyLeagues { get; set; } = [];

    [JsonPropertyName("snapshotVersions")]
    public List<PoeNinjaSnapshotVersion> SnapshotVersions { get; set; } = [];
}

public class PoeNinjaLeague
{
    [JsonPropertyName("name")]
    public string Name { get; set; } = string.Empty;

    [JsonPropertyName("url")]
    public string Url { get; set; } = string.Empty;

    [JsonPropertyName("displayName")]
    public string DisplayName { get; set; } = string.Empty;

    [JsonPropertyName("hardcore")]
    public bool Hardcore { get; set; }

    [JsonPropertyName("indexed")]
    public bool Indexed { get; set; }
}

public class PoeNinjaSnapshotVersion
{
    [JsonPropertyName("url")]
    public string Url { get; set; } = string.Empty;

    [JsonPropertyName("name")]
    public string Name { get; set; } = string.Empty;

    [JsonPropertyName("version")]
    public string Version { get; set; } = string.Empty;
}

public class PoeNinjaEconomyOverview
{
    [JsonPropertyName("core")]
    public PoeNinjaEconomyCore? Core { get; set; }

    [JsonPropertyName("items")]
    public List<PoeNinjaEconomyItem> Items { get; set; } = [];

    [JsonPropertyName("lines")]
    public List<PoeNinjaEconomyLine> Lines { get; set; } = [];
}

public class PoeNinjaEconomyCore
{
    [JsonPropertyName("primary")]
    public string? Primary { get; set; }

    [JsonPropertyName("secondary")]
    public string? Secondary { get; set; }

    [JsonPropertyName("rates")]
    public Dictionary<string, decimal> Rates { get; set; } = [];
}

public class PoeNinjaEconomyItem
{
    [JsonPropertyName("id")]
    public string Id { get; set; } = string.Empty;

    [JsonPropertyName("name")]
    public string Name { get; set; } = string.Empty;
}

public class PoeNinjaEconomyLine
{
    [JsonPropertyName("id")]
    public string Id { get; set; } = string.Empty;

    [JsonPropertyName("primaryValue")]
    public decimal PrimaryValue { get; set; }
}
