// -------------------------------------------
//  Advanced AI Avatar Server with OpenAI
//  Fast responses with GPT-4 & semantic search
// -------------------------------------------

import express from "express";
import { WebSocketServer } from "ws";
import http from "http";
import cors from "cors";
import dotenv from "dotenv";
import OpenAI from "openai";
import { getSearchEngine } from "./blog-search.js";

dotenv.config();

if (!process.env.OPENAI_API_KEY) {
  console.error("❌ OPENAI_API_KEY not found!");
  process.exit(1);
}

const app = express();
app.use(cors());
app.use(express.json());

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";

// Blog Search Engine
const searchEngine = getSearchEngine();
await searchEngine.load();

// Test OpenAI
async function testOpenAI() {
  try {
    console.log("\n🧪 Testing OpenAI API...");
    await openai.chat.completions.create({
      model: MODEL,
      messages: [{ role: "user", content: "Hi" }],
      max_tokens: 10,
    });
    console.log(`✅ OpenAI working with ${MODEL}\n`);
    return true;
  } catch (error) {
    console.error("❌ OpenAI test failed:", error.message);
    if (error.code === 'insufficient_quota') {
      console.error("💳 No credits! Add at: https://platform.openai.com/account/billing");
    }
    return false;
  }
}

// Call OpenAI
async function callOpenAI(messages, systemPrompt) {
  try {
    const response = await openai.chat.completions.create({
      model: MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        ...messages
      ],
      temperature: 0.7,
      max_tokens: 200,
    });

    return response.choices[0].message.content;
  } catch (error) {
    console.error("OpenAI error:", error.message);
    return "Sorry, I'm having trouble. Try again!";
  }
}

// Health Check
app.get("/", (req, res) => {
  const stats = searchEngine.getStats();
  res.json({
    status: "✅ Advanced Avatar AI Server",
    model: MODEL,
    blogs: stats?.totalBlogs || 0,
    categories: stats?.categories || 0,
  });
});

// Search API
app.post("/api/search", async (req, res) => {
  const { query, limit = 5 } = req.body;
  try {
    const results = await searchEngine.searchHybrid(query, limit);
    res.json({ results });
  } catch (error) {
    res.status(500).json({ error: "Search failed" });
  }
});

// Stats API
app.get("/api/stats", (req, res) => {
  res.json(searchEngine.getStats());
});

// HTTP + WebSocket
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/api/avatar/dialog" });

const getSystemPrompt = (userName = "Friend", blogContext = "") => `You are an AI avatar for a blog website.

PERSONALITY:
- Warm, helpful, enthusiastic
- Use ${userName}'s name occasionally  
- Natural, conversational
- Keep responses SHORT (2-3 sentences) - you're speaking!

YOUR ABILITIES:
- Search blog articles
- Recommend content
- Navigate the site
- Answer questions using blog content

${blogContext ? `RELEVANT BLOGS:\n${blogContext}\n` : ""}

RESPONSE RULES:
- Mention specific blog titles in quotes
- Be specific: "I found 3 articles" not "there are some"
- Suggest related content when helpful
- KEEP IT SHORT - under 3 sentences!`;

function detectIntent(text) {
  const lower = text.toLowerCase();
  if (/(search|find|show|look for|blogs? about)/i.test(lower)) return "search_blogs";
  if (/(similar|related|like this|more like)/i.test(lower)) return "find_similar";
  if (/(recommend|suggest|what should)/i.test(lower)) return "recommend";
  if (/(categories|topics|what.*cover)/i.test(lower)) return "list_categories";
  if (/(recent|latest|new|newest)/i.test(lower)) return "recent_blogs";
  return "question";
}

function extractSearchQuery(text) {
  return text
    .toLowerCase()
    .replace(/(search|find|show me|look for|blogs? about|articles? about)/gi, "")
    .replace(/(please|can you|could you)/gi, "")
    .trim() || text;
}

// WebSocket Handler
wss.on("connection", (ws) => {
  console.log("🔗 Client connected");
  let conversationHistory = [];

  ws.on("message", async (data) => {
    try {
      const msg = JSON.parse(data.toString());
      console.log("📩 From client:", msg.text);

      const userText = msg.text || "";
      const pageUrl = msg.pageUrl || "";
      const userName = msg.userName || "Friend";

      const intent = detectIntent(userText);
      console.log("🎯 Intent:", intent);

      let aiReply = "";
      let actions = [];
      let useAI = true;

      // Handle Blog Intents
      if (intent === "search_blogs") {
        const query = extractSearchQuery(userText);
        console.log("🔍 Searching:", query);
        
        const results = await searchEngine.searchHybrid(query, 3);
        
        if (results.length > 0) {
          const blogList = results.map((b, i) => `${i + 1}. "${b.title}"`).join(", ");
          aiReply = `I found ${results.length} articles: ${blogList}. Which interests you?`;
          
          results.forEach((blog) => {
            actions.push({ type: "blog_result", url: blog.url, title: blog.title });
          });
          
          useAI = false;
        } else {
          aiReply = `No articles found about ${query}. Try another topic!`;
          useAI = false;
        }
      }
      
      else if (intent === "find_similar" && pageUrl) {
        const similar = await searchEngine.findSimilarBlogs(pageUrl, 3);
        
        if (similar.length > 0) {
          const blogList = similar.map((b, i) => `${i + 1}. "${b.title}"`).join(", ");
          aiReply = `Similar articles: ${blogList}`;
          
          similar.forEach((blog) => {
            actions.push({ type: "blog_result", url: blog.url, title: blog.title });
          });
          
          useAI = false;
        }
      }
      
      else if (intent === "recent_blogs") {
        const recent = searchEngine.getRecentBlogs(5);
        
        if (recent.length > 0) {
          const blogList = recent.slice(0, 3).map((b, i) => `${i + 1}. "${b.title}"`).join(", ");
          aiReply = `Latest: ${blogList}. What interests you?`;
          
          recent.slice(0, 3).forEach((blog) => {
            actions.push({ type: "blog_result", url: blog.url, title: blog.title });
          });
          
          useAI = false;
        }
      }
      
      else if (intent === "list_categories") {
        const stats = searchEngine.getStats();
        
        if (stats?.categoryCounts) {
          const topCats = stats.categoryCounts
            .slice(0, 5)
            .map(c => `${c.category} (${c.count})`)
            .join(", ");
          
          aiReply = `We cover ${stats.categories} categories: ${topCats}. What interests you?`;
          useAI = false;
        }
      }

      // Navigation Commands
      else if (/scroll\s*(down|forward)/i.test(userText)) {
        actions.push({ type: "scroll", direction: "down" });
        aiReply = "Scrolling down!";
        useAI = false;
      } else if (/scroll\s*(up|back)/i.test(userText)) {
        actions.push({ type: "scroll", direction: "up" });
        aiReply = "Going up!";
        useAI = false;
      } else if (/(go|scroll).*top/i.test(userText)) {
        actions.push({ type: "top" });
        aiReply = "To the top!";
        useAI = false;
      } else if (/(go|scroll).*bottom/i.test(userText)) {
        actions.push({ type: "bottom" });
        aiReply = "To the bottom!";
        useAI = false;
      } else if (/go\s*home/i.test(userText)) {
        actions.push({ type: "navigate", target: "/" });
        aiReply = "Going home!";
        useAI = false;
      }

      // Use OpenAI for Questions
      if (useAI) {
        const blogContext = await searchEngine.getContextualInfo(userText);
        
        conversationHistory.push({
          role: "user",
          content: blogContext.context ? `Context: ${blogContext.context}\n\nUser: ${userText}` : userText,
        });

        if (conversationHistory.length > 6) {
          conversationHistory = conversationHistory.slice(-6);
        }

        aiReply = await callOpenAI(
          conversationHistory,
          getSystemPrompt(userName, blogContext.context)
        );

        conversationHistory.push({
          role: "assistant",
          content: aiReply,
        });

        if (blogContext.blogs.length > 0) {
          blogContext.blogs.forEach((blog) => {
            actions.push({
              type: "blog_suggestion",
              url: blog.url,
              title: blog.title,
            });
          });
        }
      }

      const response = { 
        reply: aiReply, 
        actions,
        suggestedBlogs: actions.filter(a => a.type === "blog_result" || a.type === "blog_suggestion")
      };
      
      ws.send(JSON.stringify(response));
      console.log("📤 Reply:", aiReply);

    } catch (err) {
      console.error("❌ Error:", err);
      ws.send(JSON.stringify({ reply: "Oops! Try again?" }));
    }
  });

  ws.on("close", () => {
    console.log("❌ Client disconnected");
    conversationHistory = [];
  });
});

// Start Server
const PORT = process.env.PORT || 8090;

(async () => {
  const ready = await testOpenAI();
  
  if (!ready) {
    console.error("\n❌ Fix OpenAI API first!");
    process.exit(1);
  }

  server.listen(PORT, () => {
    const stats = searchEngine.getStats();
    console.log(`\n✅ Advanced Avatar AI Server at http://localhost:${PORT}`);
    console.log(`🔌 WebSocket: ws://localhost:${PORT}/api/avatar/dialog`);
    console.log(`🤖 Model: ${MODEL}`);
    console.log(`📚 Blog database: ${stats?.totalBlogs || 0} articles`);
    console.log(`📂 Categories: ${stats?.categories || 0}\n`);
  });
})();