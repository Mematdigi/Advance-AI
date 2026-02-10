// -------------------------------------------
//  Simple Voice Server with Manual Blog Data
//  No indexing needed - works immediately!
// -------------------------------------------

import express from "express";
import { WebSocketServer } from "ws";
import http from "http";
import cors from "cors";
import dotenv from "dotenv";
import fs from "fs/promises";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// Load blog data from JSON file
let blogsData = [];

async function loadBlogData() {
  try {
    const data = await fs.readFile("./blog-data.json", "utf-8");
    blogsData = JSON.parse(data);
    console.log(`✅ Loaded ${blogsData.length} blogs from blog-data.json`);
    return true;
  } catch (error) {
    console.log("⚠️  No blog-data.json found, using sample data");
    
    // Sample data if file doesn't exist
    blogsData = [
      {
        title: "Getting Started with AI",
        url: "/blog/ai-intro",
        excerpt: "Learn the basics of artificial intelligence",
        content: "Artificial intelligence is transforming technology...",
        category: "AI",
        tags: ["AI", "Technology"],
        date: "2024-01-15"
      },
      {
        title: "Web Development Trends",
        url: "/blog/web-dev",
        excerpt: "Latest trends in web development",
        content: "Modern web development focuses on performance...",
        category: "Web Dev",
        tags: ["Web", "Development"],
        date: "2024-01-20"
      },
    ];
    return false;
  }
}

// Simple keyword search
function searchBlogs(query, limit = 5) {
  const lowerQuery = query.toLowerCase();
  
  const results = blogsData
    .map(blog => {
      let score = 0;
      
      // Search in title (highest weight)
      if (blog.title.toLowerCase().includes(lowerQuery)) score += 10;
      
      // Search in excerpt
      if (blog.excerpt?.toLowerCase().includes(lowerQuery)) score += 5;
      
      // Search in content
      if (blog.content?.toLowerCase().includes(lowerQuery)) score += 3;
      
      // Search in category
      if (blog.category?.toLowerCase().includes(lowerQuery)) score += 4;
      
      // Search in tags
      if (blog.tags?.some(tag => tag.toLowerCase().includes(lowerQuery))) score += 4;
      
      return { ...blog, score };
    })
    .filter(blog => blog.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
  
  return results;
}

// Get recent blogs
function getRecentBlogs(limit = 5) {
  return blogsData
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, limit);
}

// Get blogs by category
function getBlogsByCategory(category) {
  return blogsData.filter(blog => 
    blog.category?.toLowerCase() === category.toLowerCase()
  );
}

// Get all categories
function getCategories() {
  const categories = [...new Set(blogsData.map(b => b.category))];
  return categories.filter(Boolean);
}

// Health Check
app.get("/", (req, res) => {
  res.json({
    status: "✅ Voice Server",
    blogs: blogsData.length,
    categories: getCategories().length,
  });
});

// Search API
app.post("/api/search", async (req, res) => {
  const { query, limit = 5 } = req.body;
  const results = searchBlogs(query, limit);
  res.json({ results });
});

// Get recent
app.get("/api/recent", (req, res) => {
  const limit = parseInt(req.query.limit) || 5;
  res.json({ results: getRecentBlogs(limit) });
});

// Get categories
app.get("/api/categories", (req, res) => {
  res.json({ categories: getCategories() });
});

// WebSocket Server
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/api/avatar/dialog" });

function detectIntent(text) {
  const lower = text.toLowerCase();
  if (/(^hi|^hello|^hey)/i.test(lower)) return "greeting";
  if (/(search|find|show|look for)/i.test(lower)) return "search_blogs";
  if (/(recent|latest|new)/i.test(lower)) return "recent_blogs";
  if (/(recommend|suggest)/i.test(lower)) return "recommend";
  if (/(categories|topics)/i.test(lower)) return "list_categories";
  if (/(scroll|move).*(down|forward)/i.test(lower)) return "scroll_down";
  if (/(scroll|move).*(up|back)/i.test(lower)) return "scroll_up";
  if (/(go|jump).*(top|start)/i.test(lower)) return "go_top";
  if (/(go|jump).*(bottom|end)/i.test(lower)) return "go_bottom";
  if (/(go|take me).*(home)/i.test(lower)) return "go_home";
  if (/(read|speak).*(page|article)/i.test(lower)) return "read_page";
  if (/(thanks|thank you)/i.test(lower)) return "thanks";
  return "question";
}

function extractSearchQuery(text) {
  return text
    .toLowerCase()
    .replace(/(search|find|show me|look for|blogs? about|articles? about|for)/gi, "")
    .replace(/(please|can you|could you)/gi, "")
    .trim() || text;
}

function getSimpleResponse(intent, context = {}) {
  const responses = {
    greeting: "Hi! I can help you search articles, navigate, and more. What would you like?",
    search_blogs: context.found ? 
      `I found ${context.count} articles. ${context.titles}.` :
      `No articles found about ${context.query}. Try another topic!`,
    recent_blogs: `Here are the latest: ${context.titles}`,
    recommend: `I recommend: ${context.titles}`,
    list_categories: `We have categories: ${context.categories}. What interests you?`,
    scroll_down: "Scrolling down!",
    scroll_up: "Going up!",
    go_top: "To the top!",
    go_bottom: "To the bottom!",
    go_home: "Going home!",
    read_page: "Reading the page now.",
    thanks: "You're welcome! Happy to help!",
    unknown: "I can help with search, navigation, and recommendations. What would you like?"
  };
  
  return responses[intent] || responses.unknown;
}

// WebSocket Handler
wss.on("connection", (ws) => {
  console.log("🔗 Voice client connected");

  ws.on("message", async (data) => {
    try {
      const msg = JSON.parse(data.toString());
      console.log("📩 Voice command:", msg.text);

      const userText = msg.text || "";
      const intent = detectIntent(userText);
      console.log("🎯 Intent:", intent);

      let aiReply = "";
      let actions = [];

      switch (intent) {
        case "greeting":
          aiReply = getSimpleResponse("greeting");
          break;

        case "search_blogs":
          const query = extractSearchQuery(userText);
          console.log("🔍 Searching:", query);
          
          const results = searchBlogs(query, 3);
          
          if (results.length > 0) {
            const titles = results.map(b => b.title).join(", ");
            aiReply = getSimpleResponse("search_blogs", { 
              found: true, 
              count: results.length, 
              titles 
            });
            
            results.forEach((blog) => {
              actions.push({ 
                type: "blog_result", 
                url: blog.url, 
                title: blog.title 
              });
            });
          } else {
            aiReply = getSimpleResponse("search_blogs", { 
              found: false, 
              query 
            });
          }
          break;

        case "recent_blogs":
          const recent = getRecentBlogs(3);
          
          if (recent.length > 0) {
            const titles = recent.map(b => b.title).join(", ");
            aiReply = getSimpleResponse("recent_blogs", { titles });
            
            recent.forEach((blog) => {
              actions.push({ 
                type: "blog_result", 
                url: blog.url, 
                title: blog.title 
              });
            });
          }
          break;

        case "recommend":
          const recommended = getRecentBlogs(2);
          if (recommended.length > 0) {
            const titles = recommended.map(b => b.title).join(", ");
            aiReply = getSimpleResponse("recommend", { titles });
            
            recommended.forEach((blog) => {
              actions.push({ 
                type: "blog_suggestion", 
                url: blog.url, 
                title: blog.title 
              });
            });
          }
          break;

        case "list_categories":
          const categories = getCategories();
          aiReply = getSimpleResponse("list_categories", { 
            categories: categories.join(", ") 
          });
          break;

        case "scroll_down":
          actions.push({ type: "scroll", direction: "down" });
          aiReply = getSimpleResponse("scroll_down");
          break;

        case "scroll_up":
          actions.push({ type: "scroll", direction: "up" });
          aiReply = getSimpleResponse("scroll_up");
          break;

        case "go_top":
          actions.push({ type: "top" });
          aiReply = getSimpleResponse("go_top");
          break;

        case "go_bottom":
          actions.push({ type: "bottom" });
          aiReply = getSimpleResponse("go_bottom");
          break;

        case "go_home":
          actions.push({ type: "navigate", target: "/" });
          aiReply = getSimpleResponse("go_home");
          break;

        case "read_page":
          actions.push({ type: "read_page" });
          aiReply = getSimpleResponse("read_page");
          break;

        case "thanks":
          aiReply = getSimpleResponse("thanks");
          break;

        default:
          aiReply = getSimpleResponse("unknown");
      }

      const response = { 
        reply: aiReply, 
        actions,
        suggestedBlogs: actions.filter(a => 
          a.type === "blog_result" || a.type === "blog_suggestion"
        )
      };
      
      ws.send(JSON.stringify(response));
      console.log("📤 Reply:", aiReply);

    } catch (err) {
      console.error("❌ Error:", err);
      ws.send(JSON.stringify({ 
        reply: "Sorry, I didn't catch that. Try again?" 
      }));
    }
  });

  ws.on("close", () => {
    console.log("❌ Voice client disconnected");
  });
});

// Start Server
const PORT = process.env.PORT || 8090;

(async () => {
  await loadBlogData();
  
  server.listen(PORT, () => {
    console.log(`\n✅ Voice Server at http://localhost:${PORT}`);
    console.log(`🔌 WebSocket: ws://localhost:${PORT}/api/avatar/dialog`);
    console.log(`📚 Blogs loaded: ${blogsData.length}`);
    console.log(`📂 Categories: ${getCategories().length}`);
    console.log(`\n🎯 Voice commands ready!`);
    console.log(`   • "Search for AI"`);
    console.log(`   • "Show recent articles"`);
    console.log(`   • "Scroll down"\n`);
  });
})();