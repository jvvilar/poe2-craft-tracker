using Microsoft.EntityFrameworkCore;

namespace PoeCraftTracker.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Craft> Crafts => Set<Craft>();
    public DbSet<CraftAttempt> CraftAttempts => Set<CraftAttempt>();
    public DbSet<CraftExpense> CraftExpenses => Set<CraftExpense>();
    public DbSet<PriceCache> PriceCaches => Set<PriceCache>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Craft>(entity =>
        {
            entity.HasKey(c => c.Id);
            entity.Property(c => c.ItemName).HasMaxLength(256);
            entity.Property(c => c.Notes).HasMaxLength(4000);
            entity.Property(c => c.DisplayCurrency).HasMaxLength(32);
            entity.HasMany(c => c.Attempts)
                .WithOne(a => a.Craft)
                .HasForeignKey(a => a.CraftId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<CraftAttempt>(entity =>
        {
            entity.HasKey(a => a.Id);
            entity.Property(a => a.Status).HasConversion<string>();
            entity.HasMany(a => a.Expenses)
                .WithOne(e => e.Attempt)
                .HasForeignKey(e => e.CraftAttemptId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<CraftExpense>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Currency).HasMaxLength(128);
            entity.Property(e => e.CustomCurrency).HasMaxLength(128);
            entity.Property(e => e.Quantity).HasPrecision(18, 4);
            entity.Property(e => e.UnitPrice).HasPrecision(18, 4);
            entity.Property(e => e.PriceSource).HasConversion<string>();
        });

        modelBuilder.Entity<PriceCache>(entity =>
        {
            entity.HasKey(c => c.Id);
            entity.Property(c => c.League).HasMaxLength(128);
            entity.HasIndex(c => c.League).IsUnique();
        });
    }
}
