// -------------------------------------------
//  Blog Content Indexer - FIXED EMBEDDINGS VERSION
//  Fixed: Better error handling for embeddings
// -------------------------------------------

import fetch from "node-fetch";
import { JSDOM } from "jsdom";
import fs from "fs/promises";
import dotenv from "dotenv";
import OpenAI from "openai";

// Load environment variables
dotenv.config();

// Verify API key is loaded
if (!process.env.GEMINI_API_KEY) {
  console.error("❌ GEMINI_API_KEY not found in .env file!");
  console.error("Please add: GEMINI_API_KEY=");
  process.exit(1);
}

console.log(`✅ API Key loaded: ${process.env.GEMINI_API_KEY.slice(0, 20)}...`);

const openai = new OpenAI({ 
  apiKey: process.env.GEMINI_API_KEY ,
  baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/"
});

// Configuration
const URL_FILE = "./blog-urls.txt";
const INDEX_FILE = "./blog-index.json";
const EMBEDDINGS_FILE = "./blog-embeddings.json";
const DELAY_BETWEEN_REQUESTS = 1000;
const BATCH_SIZE = 10;

class BlogIndexer {
  constructor() {
    this.blogs = [];
    this.embeddings = [];
    this.errors = [];
    this.embeddingErrors = 0;
  }

  async generateEmbedding(text) {
    try {
      console.log(`   🧠 Generating embedding... (${text.length} chars)`);
      
      const response = await openai.embeddings.create({
        model: "text-embedding-004", // <--- CHANGED: Google's embedding model
        input: text.slice(0, 8000),
      });
      
      const embedding = response.data[0].embedding;
      console.log(`   ✅ Embedding generated (${embedding.length} dimensions)`);
      return embedding;
      
    } catch (error) {
       // ... keep existing error handling ...
    }
  }
  /**
   * Test OpenAI connection before starting
   */
  async testOpenAIConnection() {
    console.log("\n🧪 Testing Gemini API connection...");
    try {
      const response = await openai.embeddings.create({
        model: "text-embedding-004",
        input: "test",
      });
      console.log("✅ Gemini API is working!\n");
      return true;
    } catch (error) {
      console.error("❌ OpenAI API test failed!");
      console.error("Error:", error.message);
      if (error.code === 'insufficient_quota') {
        console.error("\n💳 Your OpenAI account has no credits!");
        console.error("Add credits at: https://platform.openai.com/account/billing");
      }
      return false;
    }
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
      const title = doc.querySelector("h1, .entry-title, .post-title")?.textContent?.trim() || "";
      const author = doc.querySelector(".author, .post-author, .entry-author")?.textContent?.trim() || "";
      const date = doc.querySelector(".date, time, .post-date, .entry-date")?.textContent?.trim() || "";
      const category = doc.querySelector(".category, .post-category")?.textContent?.trim() || "";
      
      const tags = Array.from(doc.querySelectorAll(".tag, .tags a, .post-tags a"))
        .map(t => t.textContent.trim())
        .filter(Boolean);

      const contentElement = 
        doc.querySelector("article") ||
        doc.querySelector(".post-content") ||
        doc.querySelector(".entry-content") ||
        doc.querySelector("main") ||
        doc.querySelector(".content");

      const content = contentElement?.textContent?.trim() || "";
      
      const cleanContent = content
        .replace(/\s+/g, " ")
        .replace(/\n+/g, "\n")
        .slice(0, 8000);

      const image = doc.querySelector("article img, .featured-image img, .post-image img")?.src || "";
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

      console.log(`   ✅ Success: "${title.slice(0, 50)}..." (${blogData.wordCount} words)`);
      return blogData;

    } catch (error) {
      console.error(`   ❌ Error: ${error.message}`);
      this.errors.push({ url, error: error.message });
      return null;
    }
  }

  /**
   * Generate embedding for semantic search - WITH BETTER ERROR HANDLING
   */
  async generateEmbedding(text) {
    try {
      console.log(`   🧠 Generating embedding... (${text.length} chars)`);
      
      const response = await openai.embeddings.create({
        model: "text-embedding-004",
        input: text.slice(0, 8000),
      });
      
      const embedding = response.data[0].embedding;
      console.log(`   ✅ Embedding generated (${embedding.length} dimensions)`);
      return embedding;
      
    } catch (error) {
      console.error(`   ❌ EMBEDDING FAILED: ${error.message}`);
      
      if (error.code === 'insufficient_quota') {
        console.error(`   💳 No OpenAI credits! Add credits at: https://platform.openai.com/account/billing`);
      } else if (error.code === 'invalid_api_key') {
        console.error(`   🔑 Invalid API key!`);
      } else if (error.status === 429) {
        console.error(`   ⏱️  Rate limit hit - waiting 10 seconds...`);
        await this.delay(10000);
        return await this.generateEmbedding(text); // Retry once
      } else {
        console.error(`   ⚠️  Error details:`, error);
      }
      
      this.embeddingErrors++;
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
        .filter(line => line && !line.startsWith("#"));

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
    //console.log(`⏱️  Estimated time: ${Math.round((urls.length * DELAY_BETWEEN_REQUESTS) / 1000 / 60)} minutes\n`);

    const existingUrls = new Set(this.blogs.map(b=>b.url));
    let newCount = 0;
    let skippedCount = 0;

    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      //console.log(`\n[${i + 1}/${urls.length}] Processing...`);

      if (existingUrls.has(url)){
        skippedCount++;
        continue;
      }
      console.log(`\n[${i + 1}/${urls.length}] New Blog found! Processing...`);
      
      // Fetch blog content
      const blog = await this.fetchBlog(url);
      if (!blog) {
        await this.delay(DELAY_BETWEEN_REQUESTS / 2);
        continue;
      }

      this.blogs.push(blog);
      newCount++;

      // Generate embedding
      const searchableText = this.createSearchableText(blog);
      const embedding = await this.generateEmbedding(searchableText);
      
      if (embedding) {
        this.embeddings.push({
          url: blog.url,
          title: blog.title,
          embedding,
        });
      } 
      await this.delay(DELAY_BETWEEN_REQUESTS);
      if (newCount > 0 && newCount % 5 ===0){
        await this.saveIndex();
      }
    }

      // Delay between requests
     

      // Take breaks
      

    console.log(`\n✅ Indexing complete!`);
    console.log(`   Previously Indexed: ${skippedCount}`);
    console.log(`   New Blogs Added:    ${newCount}`);
   
    if (newCount > 0){
      await this.saveIndex();
    }
  }

  async delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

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

  async run() {
    console.log(`
╔════════════════════════════════════════════╗
║   Blog Indexer - Fixed Embeddings Version ║
║   Safe for Production                     ║
╚════════════════════════════════════════════╝
    `);

    // Test OpenAI connection FIRST
    const apiWorks = await this.testOpenAIConnection();
    if (!apiWorks) {
      console.error("\n❌ Cannot proceed without working OpenAI API!");
      console.error("Please fix the API issue and try again.\n");
      process.exit(1);
    }

    // Read URLs from file
    const urls = await this.readUrls();
    
    if (urls.length === 0) {
      console.error(`\n❌ No URLs found. Please create ${URL_FILE} with one URL per line.\n`);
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
   • Embeddings generated: ${this.embeddings.length} ✅
   • Fetch errors: ${this.errors.length}
   • Embedding errors: ${this.embeddingErrors}
   • Files created:
     - ${INDEX_FILE}
     - ${EMBEDDINGS_FILE}

${this.embeddings.length === this.blogs.length 
  ? '🎉 Perfect! All blogs have embeddings!' 
  : '⚠️  Warning: Some embeddings failed. Semantic search may not work well.'}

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