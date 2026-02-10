// -------------------------------------------
//  Blog Semantic Search Engine
//  Find relevant blogs using vector similarity
// -------------------------------------------

import fs from "fs/promises";
import OpenAI from "openai";
import dotenv from "dotenv";

dotenv.config();

// --- FIXED: Use Gemini Configuration ---
const openai = new OpenAI({ 
  apiKey: process.env.GEMINI_API_KEY, 
  baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/"
});

class BlogSearchEngine {
  constructor() {
    this.blogs = [];
    this.embeddings = [];
    this.loaded = false;
  }

  /**
   * Load blog index and embeddings
   */
  async load() {
    try {
      // Check if files exist before reading
      try {
        await fs.access("./blog-index.json");
        await fs.access("./blog-embeddings.json");
      } catch (err) {
        console.log("ℹ️  No index files found. Using fallback demo data.");
        this.loadFallbackData();
        return true;
      }

      const indexData = await fs.readFile("./blog-index.json", "utf-8");
      this.blogs = JSON.parse(indexData);

      const embeddingsData = await fs.readFile("./blog-embeddings.json", "utf-8");
      this.embeddings = JSON.parse(embeddingsData);

      this.loaded = true;
      console.log(`✅ Loaded ${this.blogs.length} blogs for search`);
      return true;
    } catch (error) {
      console.error("❌ Could not load blog index:", error.message);
      console.log("ℹ️  Using fallback demo data instead.");
      this.loadFallbackData();
      return true;
    }
  }

  /**
   * Load fallback demo data when no index files exist
   */
  loadFallbackData() {
    this.blogs = [
      {
        url: "https://flypped.com/news/donald-trump-to-visit-india-in-2026",
        title: "Donald Trump To Visit India in 2026 Amid Ongoing Trade Negotiations",
        category: "News",
        content: "Trump announced plans to visit India in 2026 as trade discussions continue between India and the United States. The remarks came amid trade discussions after Washington's tariff move.",
        description: "Trump announced plans to visit India in 2026 amid ongoing trade negotiations.",
        tags: ["trump", "india", "trade", "politics"],
        date: "2025-11-07",
        wordCount: 150
      },
      {
        url: "https://flypped.com/entertainment/anushka-shetty-turns-44",
        title: "Baahubali Fame Anushka Shetty Turns 44, Reveals Her Fitness Secret",
        category: "Entertainment",
        content: "Anushka Shetty, the superstar from Tamil cinema, turned 44 on 7th November 2025. She shared her fitness secrets including yoga and deep breathing exercises.",
        description: "Anushka Shetty celebrates her 44th birthday and reveals fitness secrets.",
        tags: ["anushka shetty", "bollywood", "fitness", "birthday"],
        date: "2025-11-07",
        wordCount: 200
      },
      {
        url: "https://flypped.com/entertainment/salman-khan-paan-masala",
        title: "Salman Khan in Legal Trouble Over Paan Masala Ad",
        category: "Entertainment",
        content: "Salman Khan has been issued a legal notice over a paan masala advertisement by the Kota consumer court in Rajasthan.",
        description: "Salman Khan faces legal action over misleading paan masala advertisement.",
        tags: ["salman khan", "bollywood", "legal", "advertisement"],
        date: "2025-11-05",
        wordCount: 180
      },
      {
        url: "https://flypped.com/sports/ipl-auction-highlights",
        title: "IPL Auction 2024: Record-Breaking Bids and Surprises",
        category: "Sports",
        content: "The IPL auction saw unprecedented bids with Rishabh Pant going for INR 27 crore to LSG while PBKS secured Shreyas Iyer for 26.75 crore.",
        description: "IPL auction breaks records with massive player acquisitions.",
        tags: ["ipl", "cricket", "auction", "rishabh pant"],
        date: "2024-12-01",
        wordCount: 250
      },
      {
        url: "https://flypped.com/tech/best-mobile-processors-2024",
        title: "Best Mobile Processors of 2024: Complete Guide",
        category: "Tech & Gadgets",
        content: "A comprehensive guide to the best mobile processors including Apple A17 Pro, Snapdragon 8 Gen 3, and more.",
        description: "Compare the top mobile processors for gaming and performance.",
        tags: ["mobile", "processors", "tech", "smartphones"],
        date: "2024-08-08",
        wordCount: 300
      },
      {
        url: "https://flypped.com/relationship/communication-tips",
        title: "5 Communication Tips for Stronger Relationships",
        category: "Relationship",
        content: "Building strong relationships requires effective communication. Learn these 5 essential tips to improve your relationship.",
        description: "Essential communication tips for building stronger relationships.",
        tags: ["relationship", "communication", "tips", "love"],
        date: "2025-01-01",
        wordCount: 200
      },
      {
        url: "https://flypped.com/travel/best-destinations-2025",
        title: "Top 10 Travel Destinations for 2025",
        category: "Travel",
        content: "Discover the best travel destinations for 2025 including hidden gems and popular tourist spots around the world.",
        description: "Explore the top travel destinations for your next adventure.",
        tags: ["travel", "destinations", "tourism", "vacation"],
        date: "2025-01-05",
        wordCount: 280
      },
      {
        url: "https://flypped.com/health/fitness-routine-beginners",
        title: "Complete Fitness Routine for Beginners",
        category: "Health & Fitness",
        content: "Start your fitness journey with this comprehensive beginner-friendly workout routine designed for all ages.",
        description: "A complete fitness guide for beginners starting their health journey.",
        tags: ["fitness", "health", "workout", "beginners"],
        date: "2025-01-03",
        wordCount: 350
      }
    ];
    this.embeddings = []; // No embeddings for fallback data
    this.loaded = true;
    console.log(`✅ Loaded ${this.blogs.length} fallback blogs for demo`);
  }

  /**
   * Calculate cosine similarity between two vectors
   */
  cosineSimilarity(vecA, vecB) {
    if (!vecA || !vecB) return 0;
    const dotProduct = vecA.reduce((sum, a, i) => sum + a * vecB[i], 0);
    const magnitudeA = Math.sqrt(vecA.reduce((sum, a) => sum + a * a, 0));
    const magnitudeB = Math.sqrt(vecB.reduce((sum, b) => sum + b * b, 0));
    if (magnitudeA === 0 || magnitudeB === 0) return 0;
    return dotProduct / (magnitudeA * magnitudeB);
  }

  /**
   * Generate embedding for search query
   */
  async getQueryEmbedding(query) {
    try {
      const response = await openai.embeddings.create({
        model: "text-embedding-004", // <--- FIXED: Using Google's model
        input: query,
      });
      return response.data[0].embedding;
    } catch (error) {
      console.error("❌ Error generating query embedding:", error.message);
      return null;
    }
  }

  /**
   * Search blogs by semantic similarity
   */
  async searchSemantic(query, limit = 5) {
    if (!this.loaded) {
      await this.load();
    }
    
    if (this.embeddings.length === 0) return [];

    // Generate query embedding
    const queryEmbedding = await this.getQueryEmbedding(query);
    if (!queryEmbedding) return [];

    // Calculate similarities
    const results = this.embeddings.map((item) => ({
      url: item.url,
      title: item.title,
      similarity: this.cosineSimilarity(queryEmbedding, item.embedding),
    }));

    // Sort by similarity and get top results
    results.sort((a, b) => b.similarity - a.similarity);
    const topResults = results.slice(0, limit);

    // Enrich with full blog data
    return topResults.map((result) => {
      const blog = this.blogs.find((b) => b.url === result.url);
      if (!blog) return null;
      return {
        ...blog,
        similarity: result.similarity,
        relevanceScore: Math.round(result.similarity * 100),
      };
    }).filter(Boolean);
  }

  /**
   * Search blogs by keyword (fallback/supplement)
   */
  searchKeyword(query, limit = 10) {
    if (!this.loaded) return [];

    const queryLower = query.toLowerCase();
    const keywords = queryLower.split(/\s+/);

    const results = this.blogs.map((blog) => {
      const searchText = `${blog.title} ${blog.description} ${blog.content} ${blog.tags.join(" ")}`.toLowerCase();
      
      // Count keyword matches
      const matches = keywords.filter(keyword => searchText.includes(keyword)).length;
      const score = matches / keywords.length;

      return {
        ...blog,
        keywordScore: score,
        matchedKeywords: matches,
      };
    });

    // Filter and sort by score
    return results
      .filter((r) => r.keywordScore > 0)
      .sort((a, b) => b.keywordScore - a.keywordScore)
      .slice(0, limit);
  }

  /**
   * Hybrid search (semantic + keyword)
   */
  async searchHybrid(query, limit = 5) {
    const semanticResults = await this.searchSemantic(query, limit * 2);
    const keywordResults = this.searchKeyword(query, limit * 2);

    // Merge and deduplicate
    const merged = new Map();

    semanticResults.forEach((result) => {
      merged.set(result.url, {
        ...result,
        combinedScore: result.similarity * 0.7, // Weight semantic more
      });
    });

    keywordResults.forEach((result) => {
      if (merged.has(result.url)) {
        const existing = merged.get(result.url);
        existing.combinedScore += result.keywordScore * 0.3;
      } else {
        merged.set(result.url, {
          ...result,
          combinedScore: result.keywordScore * 0.3,
        });
      }
    });

    // Sort by combined score
    return Array.from(merged.values())
      .sort((a, b) => b.combinedScore - a.combinedScore)
      .slice(0, limit);
  }

  /**
   * Get blogs by category
   */
  getBlogsByCategory(category, limit = 10) {
    if (!this.loaded) return [];

    return this.blogs
      .filter((b) => b.category && b.category.toLowerCase().includes(category.toLowerCase()))
      .slice(0, limit);
  }

  /**
   * Get blogs by tag
   */
  getBlogsByTag(tag, limit = 10) {
    if (!this.loaded) return [];

    return this.blogs
      .filter((b) =>
        b.tags && b.tags.some((t) => t.toLowerCase().includes(tag.toLowerCase()))
      )
      .slice(0, limit);
  }

  /**
   * Get recent blogs
   */
  getRecentBlogs(limit = 10) {
    if (!this.loaded) return [];

    return this.blogs
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, limit);
  }

  /**
   * Find similar blogs to a given blog URL
   */
  async findSimilarBlogs(blogUrl, limit = 5) {
    if (!this.loaded) await this.load();

    const blog = this.blogs.find((b) => b.url === blogUrl);
    if (!blog) return [];

    // Use blog title + description as query
    const query = `${blog.title} ${blog.description}`;
    const results = await this.searchSemantic(query, limit + 1);

    // Filter out the current blog
    return results.filter((r) => r.url !== blogUrl).slice(0, limit);
  }

  /**
   * Get blog statistics
   */
  getStats() {
    if (!this.loaded) return null;

    const categories = [...new Set(this.blogs.map((b) => b.category).filter(Boolean))];
    const tags = [...new Set(this.blogs.flatMap((b) => b.tags || []))];

    return {
      totalBlogs: this.blogs.length,
      categories: categories.length,
      uniqueTags: tags.length,
      avgWordCount: this.blogs.length ? Math.round(
        this.blogs.reduce((sum, b) => sum + (b.wordCount || 0), 0) / this.blogs.length
      ) : 0,
      categoryCounts: categories.map((cat) => ({
        category: cat,
        count: this.blogs.filter((b) => b.category === cat).length,
      })),
    };
  }

  /**
   * Get contextual answer about blogs
   */
  async getContextualInfo(query) {
    // Search for relevant blogs
    const results = await this.searchHybrid(query, 3);

    if (results.length === 0) {
      return {
        answer: "I couldn't find any blogs matching that query.",
        blogs: [],
      };
    }

    // Create context from top results
    const context = results
      .map(
        (b, i) =>
          `Blog ${i + 1}: "${b.title}"\n${b.description}\nURL: ${b.url}`
      )
      .join("\n\n");

    return {
      context,
      blogs: results,
      count: results.length,
    };
  }
}

// Singleton instance
let searchEngineInstance = null;

export function getSearchEngine() {
  if (!searchEngineInstance) {
    searchEngineInstance = new BlogSearchEngine();
  }
  return searchEngineInstance;
}

export default BlogSearchEngine;