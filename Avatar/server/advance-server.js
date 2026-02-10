// -------------------------------------------
//  🧠 SMART Avatar AI Server
//  Intelligent, conversational, blog-aware
// -------------------------------------------

import express from "express";
import { WebSocketServer } from "ws";
import http from "http";
import cors from "cors";
import dotenv from "dotenv";
import OpenAI from "openai";
import { getSearchEngine } from "./blog-search.js";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// --- AI Setup (Gemini or OpenAI) ---
let openai = null;
let aiEnabled = true;

if (process.env.GEMINI_API_KEY) {
  openai = new OpenAI({ 
    apiKey: process.env.GEMINI_API_KEY,
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/"
  });
  console.log("✅ Gemini API configured");
} else if (process.env.OPENAI_API_KEY) {
  openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  console.log("✅ OpenAI API configured");
} else {
  console.log("⚠️  No API key found. AI responses will use smart fallbacks.");
  aiEnabled = false;
}

const MODEL = process.env.MODEL || "gemini-2.0-flash";

// --- Blog Search Engine ---
const searchEngine = getSearchEngine();
await searchEngine.load();

// --- Health Check ---
app.get("/", (req, res) => {
  const stats = searchEngine.getStats();
  res.json({
    status: "🧠 Smart Avatar AI Server Running",
    aiEnabled,
    model: aiEnabled ? MODEL : "fallback",
    blogsIndexed: stats?.totalBlogs || 0,
    categories: stats?.categories || 0,
  });
});

// --- Blog APIs ---
app.post("/api/search", async (req, res) => {
  const { query, limit = 5 } = req.body;
  try {
    const results = await searchEngine.searchHybrid(query, limit);
    res.json({ results });
  } catch (error) {
    res.status(500).json({ error: "Search failed" });
  }
});

app.get("/api/stats", (req, res) => {
  res.json(searchEngine.getStats());
});

app.get("/api/blogs", (req, res) => {
  const blogs = searchEngine.getRecentBlogs(50);
  res.json(blogs);
});

// --- HeyGen Token Endpoint ---
app.post("/api/heygen-token", async (req, res) => {
  if (!process.env.HEYGEN_API_KEY) {
    return res.status(400).json({ error: "HEYGEN_API_KEY not configured" });
  }
  
  try {
    console.log("🔑 Requesting HeyGen token...");
    
    const response = await fetch("https://api.heygen.com/v1/streaming.create_token", {
      method: "POST",
      headers: {
        "x-api-key": process.env.HEYGEN_API_KEY,
        "Content-Type": "application/json"
      }
    });
    
    // Check if response is OK
    if (!response.ok) {
      const text = await response.text();
      console.error("❌ HeyGen API Error:", response.status, text);
      return res.status(response.status).json({ 
        error: `HeyGen API error: ${response.status}`,
        details: text.slice(0, 200)
      });
    }
    
    const data = await response.json();
    console.log("✅ HeyGen token received");
    res.json(data);
    
  } catch (error) {
    console.error("❌ HeyGen Token Error:", error);
    res.status(500).json({ error: "Failed to get streaming token: " + error.message });
  }
});
// --- HeyGen Streaming Task (Proxy to avoid CORS) ---
app.post("/api/heygen-speak", async (req, res) => {
  const { session_id, text, token } = req.body;
  
  if (!session_id || !text || !token) {
    return res.status(400).json({ error: "Missing session_id, text, or token" });
  }
  
  try {
    console.log("🗣️ HeyGen speak request:", text.slice(0, 50) + "...");
    
    const response = await fetch("https://api.heygen.com/v1/streaming.task", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        session_id: session_id,
        text: text,
        task_type: "repeat"
      })
    });
    
    const data = await response.json();
    console.log("✅ HeyGen speak response:", data.message || data.error);
    res.json(data);
    
  } catch (error) {
    console.error("❌ HeyGen Speak Error:", error);
    res.status(500).json({ error: "Failed to make avatar speak" });
  }
});

// --- HeyGen Interrupt (Proxy) ---
app.post("/api/heygen-stop", async (req, res) => {
  const { session_id, token } = req.body;
  
  try {
    const response = await fetch("https://api.heygen.com/v1/streaming.interrupt", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ session_id })
    });
    
    const data = await response.json();
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: "Failed to stop" });
  }
});

// --- WebSocket Server ---
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/api/dialog" });

// --- 🧠 Smart System Prompt ---
const getSystemPrompt = (userName, blogContext, pageContext) => `You are a friendly, intelligent AI assistant for Flypped.com - a blog website covering News, Entertainment, Sports, Tech, Travel, Health, Relationships, and Lifestyle.

YOUR PERSONALITY:
- Warm, helpful, and conversational (like a knowledgeable friend)
- Use natural language, contractions, and occasional humor
- Be enthusiastic about helping users discover content
- Keep responses SHORT (2-3 sentences max) since they're spoken aloud

USER INFO:
- Name: ${userName}
- Use their name occasionally to make it personal

${blogContext ? `RELEVANT BLOG CONTENT:\n${blogContext}\n` : ""}
${pageContext ? `CURRENT PAGE:\n${pageContext}\n` : ""}

YOUR CAPABILITIES (mention these when asked):
- Search and find blog articles on any topic
- Navigate to different sections (Entertainment, News, Sports, etc.)
- Read articles aloud
- Summarize content
- Answer questions about blog posts
- Recommend similar articles

RESPONSE RULES:
1. Be specific - mention actual article titles in quotes
2. Keep it SHORT - under 3 sentences
3. Be helpful - suggest related actions when appropriate
4. Be natural - avoid robotic language
5. If you found articles, mention how many: "I found 3 great articles about..."

EXAMPLES OF GOOD RESPONSES:
- "Found it! 'IPL Auction 2024' covers all the highlights. Want me to read it?"
- "Great question! Based on the article, the key points are..."
- "I found 2 articles about fitness. The first one covers beginner routines. Should I open it?"`;

// --- Intent Detection (Smarter) ---
function detectIntent(text) {
  const lower = text.toLowerCase();
  
  // Greetings
  if (/^(hi|hello|hey|good morning|good evening|good afternoon)[\s!.,]*$/i.test(lower) ||
      /how are you|what's up|sup\b/i.test(lower)) {
    return "greeting";
  }
  
  // Identity questions
  if (/who are you|your name|what can you do|help me/i.test(lower)) {
    return "identity";
  }
  
  // Reading commands
  if (/(read|speak|listen).*(this|it|page|article|content)/i.test(lower)) {
    return "read_page";
  }
  
  // Stop commands
  if (/^(stop|quiet|silence|shut up|hush|enough)[\s!.,]*$/i.test(lower)) {
    return "stop_speaking";
  }
  
  // Navigation
  if (/(open|go to|take me to|show me|navigate to|visit)\s+(.+)/i.test(lower)) {
    return "smart_navigate";
  }
  
  // Search
  if (/(search|find|look for|articles? about|blogs? about)/i.test(lower)) {
    return "search_blogs";
  }
  
  // Trending/Latest
  if (/(trending|popular|latest|recent|new|what's new)/i.test(lower)) {
    return "recent_blogs";
  }
  
  // Categories
  if (/(categories|topics|sections|what.*cover)/i.test(lower)) {
    return "list_categories";
  }
  
  // Scrolling
  if (/scroll\s*(down|up|forward|back)/i.test(lower)) {
    return "scroll";
  }
  
  // Home
  if (/go\s*home|main\s*page|homepage/i.test(lower)) {
    return "go_home";
  }
  
  // Thanks
  if (/(thank|thanks|thank you|thx)/i.test(lower)) {
    return "thanks";
  }
  
  // Default to AI question
  return "question";
}

// --- Extract search query ---
function extractQuery(text) {
  return text
    .replace(/(search|find|show me|look for|blogs? about|articles? about|open|go to|take me to|navigate to)/gi, "")
    .replace(/(please|can you|could you|would you|i want|i need)/gi, "")
    .trim() || text;
}

// --- Get time-based greeting ---
function getTimeGreeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  if (hour >= 17 && hour < 21) return "Good evening";
  return "Hey there, night owl";
}

// --- Smart fallback responses ---
function getSmartFallback(intent, query, searchResults) {
  const greetings = [
    `${getTimeGreeting()}! I'm your AI assistant for Flypped.com. I can help you find articles, read content, or navigate the site. What interests you today?`,
    `Hey there! Welcome to Flypped.com! I'm here to help you explore. Try asking me to find articles or read something aloud!`,
    `Hi! I'm your friendly Flypped assistant. Ask me anything about our articles on News, Entertainment, Sports, and more!`
  ];
  
  const identityResponses = [
    "I'm your AI assistant for Flypped.com! I can search articles, read content aloud, navigate the site, and answer questions. Just talk to me naturally!",
    "I'm here to help you explore Flypped.com! I know all about our articles on Entertainment, News, Sports, Tech, and more. What would you like to explore?"
  ];
  
  const thanksResponses = [
    "You're welcome! Happy to help! 😊",
    "Anytime! Let me know if you need anything else!",
    "Glad I could help! What else would you like to explore?"
  ];

  switch (intent) {
    case "greeting":
      return greetings[Math.floor(Math.random() * greetings.length)];
    case "identity":
      return identityResponses[Math.floor(Math.random() * identityResponses.length)];
    case "thanks":
      return thanksResponses[Math.floor(Math.random() * thanksResponses.length)];
    default:
      if (searchResults && searchResults.length > 0) {
        return `I found ${searchResults.length} article(s) about "${query}". The top result is "${searchResults[0].title}". Would you like me to open it?`;
      }
      return `I'd love to help with "${query}"! Try asking me to search for articles or navigate to a section like Entertainment or Sports.`;
  }
}

// --- WebSocket Handler ---
wss.on("connection", (ws) => {
  console.log("🔗 Client connected");
  let conversationHistory = [];

  ws.on("message", async (data) => {
    try {
      const msg = JSON.parse(data.toString());
      const userText = msg.text || "";
      const pageContent = msg.pageContent || "";
      const pageUrl = msg.pageUrl || "";
      const pageTitle = msg.pageTitle || "";
      const userName = msg.userName || "friend";

      console.log(`\n📩 User: "${userText}"`);
      
      const intent = detectIntent(userText);
      console.log(`🎯 Intent: ${intent}`);

      let aiReply = "";
      let actions = [];
      let useAI = true;

      // --- Handle Intents ---
      
      // 1. Greetings
      if (intent === "greeting") {
        aiReply = getSmartFallback("greeting");
        useAI = false;
      }
      
      // 2. Identity
      else if (intent === "identity") {
        aiReply = getSmartFallback("identity");
        useAI = false;
      }
      
      // 3. Thanks
      else if (intent === "thanks") {
        aiReply = getSmartFallback("thanks");
        useAI = false;
      }
      
      // 4. Read Page
      else if (intent === "read_page") {
        aiReply = "Sure! Reading this page for you now...";
        actions.push({ type: "read_page" });
        useAI = false;
      }
      
      // 5. Stop
      else if (intent === "stop_speaking") {
        aiReply = "Stopped!";
        actions.push({ type: "stop" });
        useAI = false;
      }
      
      // 6. Smart Navigation
      else if (intent === "smart_navigate") {
        const target = extractQuery(userText);
        console.log(`🧭 Navigating to: "${target}"`);
        
        // Check categories first
        const stats = searchEngine.getStats();
        const categoryMatch = stats?.categoryCounts?.find(c => 
          target.toLowerCase().includes(c.category.toLowerCase()) ||
          c.category.toLowerCase().includes(target.toLowerCase())
        );
        
        if (categoryMatch) {
          aiReply = `Taking you to ${categoryMatch.category}! We have ${categoryMatch.count} articles there.`;
          actions.push({ 
            type: "navigate", 
            target: `https://flypped.com/${categoryMatch.category.toLowerCase().replace(/\s+/g, '-')}` 
          });
          useAI = false;
        } else {
          // Search for specific article
          const results = await searchEngine.searchHybrid(target, 1);
          if (results.length > 0) {
            aiReply = `Found it! Opening "${results[0].title}" for you.`;
            actions.push({ 
              type: "navigate", 
              target: results[0].url,
              autoRead: /read|listen/i.test(userText)
            });
            useAI = false;
          } else {
            aiReply = `Hmm, I couldn't find "${target}". Try a category like Entertainment, News, or Sports!`;
            useAI = false;
          }
        }
      }
      
      // 7. Search
      else if (intent === "search_blogs") {
        const query = extractQuery(userText);
        const results = await searchEngine.searchHybrid(query, 3);
        
        if (results.length > 0) {
          const titles = results.map((b, i) => `${i + 1}. "${b.title}"`).join(", ");
          aiReply = `Found ${results.length} articles about "${query}": ${titles}. Which one interests you?`;
          results.forEach(blog => {
            actions.push({ type: "blog_result", url: blog.url, title: blog.title });
          });
        } else {
          aiReply = `No articles found about "${query}". Try searching for Entertainment, Sports, Tech, or News topics!`;
        }
        useAI = false;
      }
      
      // 8. Recent/Trending
      else if (intent === "recent_blogs") {
        const recent = searchEngine.getRecentBlogs(3);
        if (recent.length > 0) {
          const titles = recent.map(b => `"${b.title}"`).join(", ");
          aiReply = `Here's what's trending: ${titles}. Want me to open any of these?`;
          recent.forEach(blog => {
            actions.push({ type: "blog_result", url: blog.url, title: blog.title });
          });
        } else {
          aiReply = "I couldn't fetch the latest articles right now. Try searching for a specific topic!";
        }
        useAI = false;
      }
      
      // 9. Categories
      else if (intent === "list_categories") {
        const stats = searchEngine.getStats();
        if (stats?.categoryCounts) {
          const cats = stats.categoryCounts.slice(0, 6).map(c => `${c.category} (${c.count})`).join(", ");
          aiReply = `We cover: ${cats}. Just say "Go to [category]" to explore!`;
        } else {
          aiReply = "We cover Entertainment, News, Sports, Tech, Travel, Health, and more! What interests you?";
        }
        useAI = false;
      }
      
      // 10. Scroll
      else if (intent === "scroll") {
        const direction = /up|back/i.test(userText) ? "up" : "down";
        actions.push({ type: "scroll", direction });
        aiReply = direction === "up" ? "Going up!" : "Scrolling down!";
        useAI = false;
      }
      
      // 11. Home
      else if (intent === "go_home") {
        actions.push({ type: "navigate", target: "/" });
        aiReply = "Taking you home!";
        useAI = false;
      }

      // --- Use AI for complex questions ---
      if (useAI && aiEnabled && openai) {
        try {
          // Get relevant blog context
          const blogContext = await searchEngine.getContextualInfo(userText);
          const pageContext = pageTitle ? `Title: ${pageTitle}\nContent: ${pageContent.slice(0, 1000)}` : "";
          
          conversationHistory.push({ role: "user", content: userText });
          if (conversationHistory.length > 8) {
            conversationHistory = conversationHistory.slice(-8);
          }

          const completion = await openai.chat.completions.create({
            model: MODEL,
            messages: [
              { role: "system", content: getSystemPrompt(userName, blogContext.context, pageContext) },
              ...conversationHistory
            ],
            temperature: 0.8,
            max_tokens: 150,
          });

          aiReply = completion.choices?.[0]?.message?.content || "Hmm, let me think about that...";
          conversationHistory.push({ role: "assistant", content: aiReply });
          
          // Add any relevant blogs as suggestions
          if (blogContext.blogs?.length > 0) {
            blogContext.blogs.forEach(blog => {
              actions.push({ type: "blog_suggestion", url: blog.url, title: blog.title });
            });
          }
        } catch (err) {
          console.error("❌ AI Error:", err.message);
          const results = await searchEngine.searchHybrid(userText, 2);
          aiReply = getSmartFallback("question", userText, results);
        }
      } else if (useAI) {
        // No AI - use smart fallback
        const results = await searchEngine.searchHybrid(userText, 2);
        aiReply = getSmartFallback("question", userText, results);
        if (results.length > 0) {
          results.forEach(blog => {
            actions.push({ type: "blog_result", url: blog.url, title: blog.title });
          });
        }
      }

      // Send response
      console.log(`📤 Reply: "${aiReply}"`);
      ws.send(JSON.stringify({ 
        reply: aiReply, 
        actions,
        suggestedBlogs: actions.filter(a => a.type === "blog_result" || a.type === "blog_suggestion")
      }));

    } catch (err) {
      console.error("❌ Error:", err);
      ws.send(JSON.stringify({ reply: "Oops! Something went wrong. Please try again!" }));
    }
  });

  ws.on("close", () => console.log("❌ Client disconnected"));
});

// --- Start Server ---
const PORT = process.env.PORT || 8090;
server.listen(PORT, () => {
  const stats = searchEngine.getStats();
  console.log(`\n${"=".repeat(50)}`);
  console.log(`🧠 SMART Avatar AI Server`);
  console.log(`${"=".repeat(50)}`);
  console.log(`🌐 URL: http://localhost:${PORT}`);
  console.log(`🔌 WebSocket: ws://localhost:${PORT}/api/avatar/dialog`);
  console.log(`🤖 AI: ${aiEnabled ? MODEL : "Smart Fallbacks"}`);
  console.log(`📚 Blogs: ${stats?.totalBlogs || 0} indexed`);
  console.log(`📂 Categories: ${stats?.categories || 0}`);
  console.log(`${"=".repeat(50)}\n`);
});
