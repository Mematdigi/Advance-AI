// -------------------------------------------
//  Blog Content Indexer - OPENAI VERSION
//  Fast embeddings with OpenAI API
// -------------------------------------------

import fetch from "node-fetch";
import { JSDOM } from "jsdom";
import fs from "fs/promises";
import dotenv from "dotenv";
import OpenAI from "openai";

dotenv.config();

if (!process.env.OPENAI_API_KEY) {
  console.error("❌ OPENAI_API_KEY not found in .env file!");
  console.error("Add: OPENAI_API_KEY=sk-your-key-here");
  process.exit(1);
}

console.log(`✅ API Key loaded: ${process.env.OPENAI_API_KEY.slice(0, 20)}...`);

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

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

  async testOpenAIConnection() {
    console.log("\n🧪 Testing OpenAI API...");
    try {
      const response = await openai.embeddings.create({
        model: "text-embedding-3-small",
        input: "test",
      });
      console.log("✅ OpenAI API working!\n");
      return true;
    } catch (error) {
      console.error("❌ OpenAI API failed!");
      console.error("Error:", error.message);
      if (error.code === 'insufficient_quota') {
        console.error("\n💳 No credits! Add at: https://platform.openai.com/account/billing");
      }
      return false;
    }
  }

  async fetchBlog(url) {
    try {
      console.log(`📥 Fetching: ${url}`);
      const response = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BlogIndexer/1.0)' }
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const html = await response.text();
      const dom = new JSDOM(html);
      const doc = dom.window.document;

      const title = doc.querySelector("h1, .entry-title, .post-title")?.textContent?.trim() || "";
      const author = doc.querySelector(".author, .post-author")?.textContent?.trim() || "";
      const date = doc.querySelector(".date, time, .post-date")?.textContent?.trim() || "";
      const category = doc.querySelector(".category, .post-category")?.textContent?.trim() || "";
      
      const tags = Array.from(doc.querySelectorAll(".tag, .tags a, .post-tags a"))
        .map(t => t.textContent.trim())
        .filter(Boolean);

      const contentElement = 
        doc.querySelector("article") ||
        doc.querySelector(".post-content") ||
        doc.querySelector(".entry-content") ||
        doc.querySelector("main");

      const content = contentElement?.textContent?.trim() || "";
      const cleanContent = content.replace(/\s+/g, " ").slice(0, 8000);

      const image = doc.querySelector("article img, .featured-image img")?.src || "";
      const description = doc.querySelector('meta[name="description"]')?.content || "";

      const blogData = {
        url, title, author, date, category, tags, description,
        content: cleanContent,
        image,
        wordCount: content.split(/\s+/).length,
        indexed: new Date().toISOString(),
      };

      console.log(`   ✅ "${title.slice(0, 50)}..." (${blogData.wordCount} words)`);
      return blogData;

    } catch (error) {
      console.error(`   ❌ Error: ${error.message}`);
      this.errors.push({ url, error: error.message });
      return null;
    }
  }

  async generateEmbedding(text) {
    try {
      console.log(`   🧠 Generating embedding...`);
      
      const response = await openai.embeddings.create({
        model: "text-embedding-3-small",
        input: text.slice(0, 8000),
      });
      
      const embedding = response.data[0].embedding;
      console.log(`   ✅ Embedding generated (${embedding.length} dimensions)`);
      return embedding;
      
    } catch (error) {
      console.error(`   ❌ Embedding failed: ${error.message}`);
      
      if (error.status === 429) {
        console.log(`   ⏱️  Rate limit - waiting 10s...`);
        await this.delay(10000);
        return await this.generateEmbedding(text);
      }
      
      this.embeddingErrors++;
      return null;
    }
  }

  createSearchableText(blog) {
    return `${blog.title} ${blog.description} ${blog.category} ${blog.tags.join(" ")} ${blog.content.slice(0, 2000)}`;
  }

  async readUrls() {
    try {
      console.log(`📋 Reading ${URL_FILE}...`);
      const content = await fs.readFile(URL_FILE, "utf-8");
      const urls = content
        .split("\n")
        .map(line => line.trim())
        .filter(line => line && !line.startsWith("#"));

      console.log(`✅ Found ${urls.length} URLs\n`);
      return urls;
    } catch (error) {
      console.error(`❌ Error reading ${URL_FILE}:`, error.message);
      return [];
    }
  }

  async indexAllBlogs(urls) {
    console.log(`\n📚 Indexing ${urls.length} blogs...`);
    console.log(`⏱️  Estimated: ${Math.round(urls.length * 1.5)} minutes\n`);

    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      console.log(`\n[${i + 1}/${urls.length}]`);
      
      const blog = await this.fetchBlog(url);
      if (!blog) {
        await this.delay(500);
        continue;
      }

      this.blogs.push(blog);

      const searchableText = this.createSearchableText(blog);
      const embedding = await this.generateEmbedding(searchableText);
      
      if (embedding) {
        this.embeddings.push({ url: blog.url, title: blog.title, embedding });
      }

      await this.delay(DELAY_BETWEEN_REQUESTS);

      if ((i + 1) % BATCH_SIZE === 0) {
        console.log(`\n   ☕ Break after ${i + 1} blogs...\n`);
        await this.delay(5000);
        await this.saveIndex();
        console.log(`   💾 Progress saved!\n`);
      }
    }

    console.log(`\n✅ Indexing complete!`);
    console.log(`   📊 Blogs: ${this.blogs.length}`);
    console.log(`   🧠 Embeddings: ${this.embeddings.length}`);
    console.log(`   ⚠️  Errors: ${this.errors.length}`);
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async saveIndex() {
    try {
      await fs.writeFile(INDEX_FILE, JSON.stringify(this.blogs, null, 2));
      await fs.writeFile(EMBEDDINGS_FILE, JSON.stringify(this.embeddings, null, 2));
      console.log(`   ✅ Saved to ${INDEX_FILE} & ${EMBEDDINGS_FILE}`);
    } catch (error) {
      console.error(`   ❌ Save error:`, error.message);
    }
  }

  async run() {
    console.log(`
╔════════════════════════════════════════════╗
║   Blog Indexer - OpenAI (Fast!)           ║
╚════════════════════════════════════════════╝
    `);

    const apiWorks = await this.testOpenAIConnection();
    if (!apiWorks) {
      console.error("\n❌ Fix OpenAI API first!\n");
      process.exit(1);
    }

    const urls = await this.readUrls();
    if (urls.length === 0) {
      console.error(`\n❌ No URLs in ${URL_FILE}\n`);
      return;
    }

    await this.indexAllBlogs(urls);
    await this.saveIndex();

    console.log(`
╔════════════════════════════════════════════╗
║   Done! ✅                                 ║
╚════════════════════════════════════════════╝

📊 Summary:
   • Blogs indexed: ${this.blogs.length}
   • Embeddings: ${this.embeddings.length} ✅
   • Errors: ${this.errors.length}

${this.embeddings.length === this.blogs.length ? '🎉 Perfect!' : '⚠️  Some embeddings failed'}

🚀 Next: node server.js
    `);
  }
}

const indexer = new BlogIndexer();
indexer.run().catch(error => {
  console.error("\n❌ Fatal error:", error);
  process.exit(1);
});