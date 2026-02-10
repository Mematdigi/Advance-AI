// server/fetch-sitemap.js
import fetch from "node-fetch";
import { JSDOM } from "jsdom";
import fs from "fs/promises";

const SITEMAP_URL = "https://flypped.com/sitemap.xml";
const OUTPUT_FILE = "./blog-urls.txt";

// Filter: Only keep URLs that contain these words
const RELEVANT_PATHS = [
    "/entertainment/",
  "/lifestyle/",
  "/travel/",
  "/sports/", 
  "/tech/",
  "/news/",
  "/fitness/",
  "/relationship/",
  "/education/",
  "/spiritual/",
  "/business/",
 
];

async function parseSitemap(url) {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Status ${response.status}`);
    const xmlText = await response.text();
    const dom = new JSDOM(xmlText, { contentType: "text/xml" });
    const locs = Array.from(dom.window.document.querySelectorAll("loc"));
    return locs.map(loc => loc.textContent.trim());
  } catch (error) {
    console.error(`   ❌ Failed to parse ${url}: ${error.message}`);
    return [];
  }
}

async function main() {
  console.log(`\n🔍 Starting Deep Sitemap Fetch...`);
  console.log(`   Target: ${SITEMAP_URL}`);

  // 1. Fetch the main index
  let urls = await parseSitemap(SITEMAP_URL);
  console.log(`   found ${urls.length} entries in main sitemap.`);

  // 2. Check for sub-sitemaps (URLs ending in .xml)
  const xmlUrls = urls.filter(u => u.endsWith(".xml"));
  let articleUrls = urls.filter(u => !u.endsWith(".xml"));

  if (xmlUrls.length > 0) {
    console.log(`   📂 Detected ${xmlUrls.length} sub-sitemaps. Digging deeper...`);
    
    for (const subMapUrl of xmlUrls) {
      process.stdout.write(`      reading ${subMapUrl.split('/').pop()}... `);
      const childUrls = await parseSitemap(subMapUrl);
      console.log(`${childUrls.length} links found.`);
      articleUrls.push(...childUrls);
    }
  }

  console.log(`\n   ∑ Total raw URLs found: ${articleUrls.length}`);

  // 3. Filter for relevant blogs
  const uniqueUrls = [...new Set(articleUrls)]; // Remove duplicates
  const finalBlogs = uniqueUrls.filter(url => {
    return RELEVANT_PATHS.some(path => url.toLowerCase().includes(path.toLowerCase()));
  });

  console.log(`   ✅ Filtered down to ${finalBlogs.length} relevant blog articles.`);

  if (finalBlogs.length === 0) {
    console.log("   ⚠️  Still 0 blogs? Printing first 5 raw URLs to debug:");
    uniqueUrls.slice(0, 5).forEach(u => console.log("      - " + u));
  } else {
    await fs.writeFile(OUTPUT_FILE, finalBlogs.join("\n"));
    console.log(`\n💾 Saved to ${OUTPUT_FILE}`);
    console.log(`🚀 Ready! Now run: node blog-indexer.js`);
  }
}

main();