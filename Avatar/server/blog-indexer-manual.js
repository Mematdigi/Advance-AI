// -------------------------------------------
//  Blog Content Indexer - MANUAL URL VERSION
//  Safe for production - reads from blog-urls.txt
// -------------------------------------------

import fetch from "node-fetch";
import { JSDOM } from "jsdom";
import fs from "fs/promises";
import dotenv from "dotenv";
import OpenAI from "openai";

dotenv.config();

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// Configuration
const URL_FILE = "./blog-urls.txt";
const INDEX_FILE = "./blog-index.json";
const EMBEDDINGS_FILE = "./blog-embeddings.json";
const DELAY_BETWEEN_REQUESTS = 1000; // 1 second (be nice to your server)
const BATCH_SIZE = 10; // Take a break every 10 blogs

class BlogIndexer {
  constructor() {
    this.blogs = [];
    this.embeddings = [];
    this.errors = [];
  }

  /**
   * Fetch and parse a single blog post
   */
  async fetchBlog(url) {
    try {
      console.log(`📥 Fetching: ${url}`);
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; BlogIndexer/1.0)'
        }
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const html = await response.text();
      const dom = new JSDOM(html);
      const doc = dom.window.document;

      // Extract blog content
      // ⚙️ CUSTOMIZE THESE SELECTORS FOR YOUR BLOG THEME
      const title = doc.querySelector("h1, .entry-title, .post-title")?.textContent?.trim() || "";
      const author = doc.querySelector(".author, .post-author, .entry-author")?.textContent?.trim() || "";
      const date = doc.querySelector(".date, time, .post-date, .entry-date")?.textContent?.trim() || "";
      const category = doc.querySelector(".category, .post-category")?.textContent?.trim() || "";
      
      // Tags
      const tags = Array.from(doc.querySelectorAll(".tag, .tags a, .post-tags a"))
        .map(t => t.textContent.trim())
        .filter(Boolean);

      // Main content - try multiple selectors
      const contentElement = 
        doc.querySelector("article") ||
        doc.querySelector(".post-content") ||
        doc.querySelector(".entry-content") ||
        doc.querySelector("main") ||
        doc.querySelector(".content");

      const content = contentElement?.textContent?.trim() || "";
      
      // Clean content
      const cleanContent = content
        .replace(/\s+/g, " ")
        .replace(/\n+/g, "\n")
        .slice(0, 8000); // Limit for API

      // Extract image
      const image = doc.querySelector("article img, .featured-image img, .post-image img")?.src || "";

      // Extract meta description
      const description = doc.querySelector('meta[name="description"]')?.content || 
                         doc.querySelector('meta[property="og:description"]')?.content || "";

      const blogData = {
        url,
        title,
        author,
        date,
        category,
        tags,
        description,
        content: cleanContent,
        image,
        wordCount: content.split(/\s+/).length,
        indexed: new Date().toISOString(),
      };

      console.log(` ✅ Success: "${title.slice(0, 50)}..." (${blogData.wordCount} words)`);
      return blogData;

    } catch (error) {
      console.error(`   ❌ Error: ${error.message}`);
      this.errors.push({ url, error: error.message });
      return null;
    }
  }

  /**
   * Generate embedding for semantic search
   */
  async generateEmbedding(text) {
    try {
      const response = await openai.embeddings.create({
        model: "text-embedding-3-small",
        input: text.slice(0, 8000),
      });
      return response.data[0].embedding;
    } catch (error) {
      console.error(`   ⚠️  Embedding error: ${error.message}`);
      return null;
    }
  }

  /**
   * Create searchable text from blog
   */
  createSearchableText(blog) {
    return `${blog.title} ${blog.description} ${blog.category} ${blog.tags.join(" ")} ${blog.content.slice(0, 2000)}`;
  }

  /**
   * Read URLs from file
   */
  async readUrls() {
    try {
      console.log(`📋 Reading URLs from ${URL_FILE}...`);
      const content = await fs.readFile(URL_FILE, "utf-8");
      const urls = content
        .split("\n")
        .map(line => line.trim())
        .filter(line => line && !line.startsWith("#")); // Skip empty lines and comments

      console.log(`✅ Found ${urls.length} URLs\n`);
      return urls;
    } catch (error) {
      console.error(`❌ Error reading ${URL_FILE}:`, error.message);
      console.log(`\n💡 Make sure ${URL_FILE} exists with one URL per line.`);
      return [];
    }
  }

  /**
   * Index all blogs from URL list
   */
  async indexAllBlogs(urls) {
    console.log(`\n📚 Starting to index ${urls.length} blogs...`);
    console.log(`⏱️  Estimated time: ${Math.round((urls.length * DELAY_BETWEEN_REQUESTS) / 1000 / 60)} minutes\n`);

    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      console.log(`\n[${i + 1}/${urls.length}] Processing...`);
      
      // Fetch blog content
      const blog = await this.fetchBlog(url);
      if (!blog) {
        await this.delay(DELAY_BETWEEN_REQUESTS / 2); // Shorter delay on errors
        continue;
      }

      this.blogs.push(blog);

      // Generate embedding
      console.log(`   🧠 Generating embedding...`);
      const searchableText = this.createSearchableText(blog);
      const embedding = await this.generateEmbedding(searchableText);
      
      if (embedding) {
        this.embeddings.push({
          url: blog.url,
          title: blog.title,
          embedding,
        });
        console.log(`   ✅ Embedding generated`);
      }

      // Delay between requests (be nice to your server)
      await this.delay(DELAY_BETWEEN_REQUESTS);

      // Take a longer break every BATCH_SIZE blogs
      if ((i + 1) % BATCH_SIZE === 0) {
        console.log(`\n   ☕ Taking a 5-second break after ${i + 1} blogs...\n`);
        await this.delay(5000);
        
        // Auto-save progress
        await this.saveIndex();
        console.log(`   💾 Progress saved!\n`);
      }
    }

    console.log(`\n✅ Indexing complete!`);
    console.log(`   📊 Successfully indexed: ${this.blogs.length} blogs`);
    console.log(`   ⚠️  Errors: ${this.errors.length} blogs`);
    
    if (this.errors.length > 0) {
      console.log(`\n❌ Failed URLs:`);
      this.errors.forEach(e => console.log(`   - ${e.url}: ${e.error}`));
    }
  }

  /**
   * Delay helper
   */
  async delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Save index to files
   */
  async saveIndex() {
    try {
      await fs.writeFile(INDEX_FILE, JSON.stringify(this.blogs, null, 2));
      console.log(`   ✅ Saved blog index to ${INDEX_FILE}`);
      
      await fs.writeFile(EMBEDDINGS_FILE, JSON.stringify(this.embeddings, null, 2));
      console.log(`   ✅ Saved embeddings to ${EMBEDDINGS_FILE}`);
    } catch (error) {
      console.error(`   ❌ Error saving files:`, error.message);
    }
  }

  /**
   * Load existing index (for resuming)
   */
  async loadIndex() {
    try {
      const indexData = await fs.readFile(INDEX_FILE, "utf-8");
      this.blogs = JSON.parse(indexData);
      
      const embeddingsData = await fs.readFile(EMBEDDINGS_FILE, "utf-8");
      this.embeddings = JSON.parse(embeddingsData);
      
      console.log(`✅ Loaded ${this.blogs.length} existing blogs from cache\n`);
      return true;
    } catch (error) {
      console.log(`ℹ️  No existing index found (this is normal for first run)\n`);
      return false;
    }
  }

  /**
   * Main indexing process
   */
  async run() {
    console.log(`
╔════════════════════════════════════════════╗
║   Blog Indexer - Manual URL Version       ║
║   Safe for Production                     ║
╚════════════════════════════════════════════╝
    `);

    // Read URLs from file
    const urls = await this.readUrls();
    
    if (urls.length === 0) {
      console.error(`\n❌ No URLs found. Please create ${URL_FILE} with one URL per line.\n`);
      console.log(`Example ${URL_FILE} content:`);
      console.log(`https://yourblog.com/post1`);
      console.log(`https://yourblog.com/post2`);
      console.log(`https://yourblog.com/post3`);
      return;
    }

    // Check for existing index
    const hasExisting = await this.loadIndex();
    if (hasExisting) {
      console.log(`⚠️  Found existing index. This will ADD to it.`);
      console.log(`   To start fresh, delete ${INDEX_FILE} and ${EMBEDDINGS_FILE}\n`);
    }

    // Index all blogs
    await this.indexAllBlogs(urls);

    // Final save
    await this.saveIndex();

    // Print summary
    console.log(`
╔════════════════════════════════════════════╗
║   Indexing Complete!                      ║
╚════════════════════════════════════════════╝

📊 Summary:
   • Total blogs indexed: ${this.blogs.length}
   • Embeddings generated: ${this.embeddings.length}
   • Errors: ${this.errors.length}
   • Files created:
     - ${INDEX_FILE}
     - ${EMBEDDINGS_FILE}

🚀 Next step:
   Run: node advanced-server.js

💡 Tip: You can run this script again to add more URLs.
    Just add them to ${URL_FILE}
    `);
  }
}

// Run the indexer
const indexer = new BlogIndexer();
indexer.run().catch(error => {
  console.error("\n❌ Fatal error:", error);
  process.exit(1);
});