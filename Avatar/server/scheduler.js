// server/scheduler.js
import cron from "node-cron";
import shell from "shelljs";

console.log("⏰ Auto-Indexer Scheduler Running...");
console.log("   Schedule: Runs every hour at minute 0");

// Schedule: '0 * * * *' means "At minute 0 of every hour"
cron.schedule("0 * * * *", async () => {
  console.log(`\n[${new Date().toISOString()}] 🚀 Starting hourly update...`);

  // 1. Fetch new URLs from Sitemap
  console.log("   Step 1: Fetching latest URLs...");
  if (shell.exec("node fetch-sitemap.js").code !== 0) {
    console.error("   ❌ Error fetching sitemap");
    return;
  }

  // 2. Index new content (The 'Smart' indexer will skip old stuff)
  console.log("   Step 2: Indexing new content...");
  if (shell.exec("node blog-indexer.js").code !== 0) {
    console.error("   ❌ Error indexing blogs");
    return;
  }

  // 3. (Optional) Restart Server to load new memory?
  // If your server reads the JSON file only on startup, you might need 
  // to tell it to reload. See "Hot Reload" tip below.
  
  console.log("   ✅ Hourly update complete. Sleeping...");
});