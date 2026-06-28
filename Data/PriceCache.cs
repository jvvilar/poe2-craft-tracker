namespace PoeCraftTracker.Data;

public class PriceCache
{
    public int Id { get; set; }
    public string League { get; set; } = string.Empty;
    public DateTime FetchedAt { get; set; }
    public string PayloadJson { get; set; } = string.Empty;
}
