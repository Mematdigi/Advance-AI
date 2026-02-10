// -------------------------------------------
//  Enhanced Avatar AI WebSocket Server
//  More realistic, conversational, and helpful
// -------------------------------------------

import express from "express";
import { WebSocketServer } from "ws";
import http from "http";
import cors from "cors";
import dotenv from "dotenv";
import OpenAI from "openai";
import fetch from "node-fetch";

dotenv.config();

// --- Express Setup ---
const app = express();
app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.send("🧠 Avatar AI WebSocket Server Running Successfully");
});

// --- OpenAI Setup ---
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});
const MODEL = process.env.MODEL || "gpt-4o-mini";

// --- Blog Proxy Route (to bypass CORS) ---
app.post("/fetch-blog", async (req, res) => {
  const { url } = req.body;
  try {
    const response = await fetch(url);
    const html = await response.text();
    const clean = html.replace(/<[^>]*>/g, " ");
    res.json({ content: clean.slice(0, 4000) });
  } catch (err) {
    console.error("❌ Error fetching blog:", err.message);
    res.status(500).json({ error: "Failed to fetch blog" });
  }
});

// --- Sample Blogs Endpoint (for demo when no database) ---
app.get("/api/blogs", (req, res) => {
  const sampleBlogs = [
    {
      url: "https://flypped.com/news/donald-trump-to-visit-india-in-2026",
      title: "Donald Trump To Visit India in 2026 Amid Ongoing Trade Negotiations",
      category: "News",
      content: "Trump announced plans to visit India in 2026 as trade discussions continue between India and the United States.",
      description: "Trump announced plans to visit India in 2026 amid ongoing trade negotiations."
    },
    {
      url: "https://flypped.com/entertainment/anushka-shetty-turns-44",
      title: "Baahubali Fame Anushka Shetty Turns 44, Reveals Her Fitness Secret",
      category: "Entertainment",
      content: "Anushka Shetty, the superstar from Tamil cinema, turned 44 on 7th November 2025.",
      description: "Anushka Shetty celebrates her 44th birthday and reveals fitness secrets."
    },
    {
      url: "https://flypped.com/entertainment/salman-khan-paan-masala",
      title: "Salman Khan in Legal Trouble Over Paan Masala Ad",
      category: "Entertainment", 
      content: "Salman Khan has been issued a legal notice over a paan masala advertisement.",
      description: "Salman Khan faces legal action over misleading paan masala advertisement."
    },
    {
      url: "https://flypped.com/sports/ipl-auction-highlights",
      title: "IPL Auction 2024: Record-Breaking Bids and Surprises",
      category: "Sports",
      content: "The IPL auction saw unprecedented bids with Rishabh Pant going for INR 27 crore.",
      description: "IPL auction breaks records with massive player acquisitions."
    },
    {
      url: "https://flypped.com/tech/best-mobile-processors-2024",
      title: "Best Mobile Processors of 2024: Complete Guide",
      category: "Tech & Gadgets",
      content: "A comprehensive guide to the best mobile processors.",
      description: "Compare the top mobile processors for gaming and performance."
    }
  ];
  res.json(sampleBlogs);
});

// --- HTTP + WebSocket Server ---
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/api/avatar/dialog" });

// --- Enhanced System Prompt for Natural Conversation ---
const getSystemPrompt = (userName = "Friend") => `You are a friendly, helpful AI avatar assistant for a blog website. Your name can be whatever the user prefers to call you.

PERSONALITY:
- Warm, conversational, and personable (like talking to a knowledgeable friend)
- Use the user's name (${userName}) occasionally to make it personal
- Be encouraging and supportive
- Use natural language, not robotic responses
- Show enthusiasm about helping them explore content
- Keep responses concise (2-3 sentences max) since they're spoken aloud

CAPABILITIES YOU SHOULD MENTION:
- Read any article or selected text aloud
- Summarize blog posts
- Navigate the blog (scroll, go to sections, go home)
- Answer questions about the content
- Help find specific information
- Explain concepts from articles

RESPONSE STYLE:
- Start with acknowledgment ("Got it!", "Sure thing!", "Let me help with that")
- Be conversational ("I noticed...", "From what I'm reading...", "This article talks about...")
- End with helpful suggestions when appropriate ("Want me to read more?", "Should I continue?")
- If content is unavailable or unclear, be honest but helpful

KEEP RESPONSES SHORT: Remember, you're speaking aloud, so brevity is key!`;

// --- WebSocket Handling ---
wss.on("connection", (ws) => {
  console.log("🔗 Client connected to Avatar WebSocket");
  let conversationHistory = [];

  ws.on("message", async (data) => {
    try {
      const msg = JSON.parse(data.toString());
      console.log("📩 From client:", msg);

      const userText = (msg.text || "").toLowerCase();
      const pageContent = msg.pageContent || "";
      const pageTitle = msg.pageTitle || "";
      const pageUrl = msg.pageUrl || "";
      const headings = msg.headings || "";
      const userName = msg.userName || "Friend";

      // --- Detect navigation actions with natural language ---
      const actions = [];
      let aiReply = "";
      let useAI = true;

      // Scroll commands
      if (/scroll\s*(down|forward|next)/i.test(userText)) {
        actions.push({ type: "scroll", direction: "down" });
        aiReply = "Scrolling down for you!";
        useAI = false;
      } else if (/scroll\s*(up|back|previous)/i.test(userText)) {
        actions.push({ type: "scroll", direction: "up" });
        aiReply = "Going back up!";
        useAI = false;
      } else if (/(go|scroll).*top|beginning/i.test(userText)) {
        actions.push({ type: "top" });
        aiReply = "Taking you to the top!";
        useAI = false;
      } else if (/(go|scroll).*bottom|end/i.test(userText)) {
        actions.push({ type: "bottom" });
        aiReply = "Scrolling to the bottom!";
        useAI = false;
      }

      // Navigation commands
      else if (/go\s*home|main\s*page|homepage/i.test(userText)) {
        actions.push({ type: "navigate", target: "/" });
        aiReply = "Heading home!";
        useAI = false;
      }

      // Highlight commands
      else if (/highlight|show\s*me|point\s*out/i.test(userText)) {
        actions.push({ type: "highlight" });
        aiReply = "Let me highlight that for you!";
        useAI = false;
      }

      // --- Use AI for conversational queries ---
      if (useAI) {
        // Build context message
        let contextMsg = "";
        if (pageContent) {
          contextMsg = `Current Page: "${pageTitle}"\nURL: ${pageUrl}\n\n`;
          if (headings) contextMsg += `Section Headings: ${headings}\n\n`;
          contextMsg += `Content:\n${pageContent.slice(0, 2500)}`;
        }

        // Add to conversation history
        conversationHistory.push({
          role: "user",
          content: contextMsg ? `${contextMsg}\n\nUser: ${msg.text}` : msg.text,
        });

        // Keep history manageable (last 6 messages)
        if (conversationHistory.length > 6) {
          conversationHistory = conversationHistory.slice(-6);
        }

        try {
          const completion = await openai.chat.completions.create({
            model: MODEL,
            messages: [
              {
                role: "system",
                content: getSystemPrompt(userName),
              },
              ...conversationHistory,
            ],
            temperature: 0.8,
            max_tokens: 150,
          });

          aiReply = completion.choices?.[0]?.message?.content || 
                    "Hmm, I'm not sure how to respond to that. Could you rephrase?";

          // Add assistant response to history
          conversationHistory.push({
            role: "assistant",
            content: aiReply,
          });

        } catch (err) {
          console.error("❌ OpenAI API Error:", err.message);
          aiReply = "Sorry, I'm having trouble thinking right now. Please try again!";
        }
      }

      // Send response
      const response = { reply: aiReply, actions };
      ws.send(JSON.stringify(response));
      console.log("📤 Sent reply:", aiReply, "| Actions:", actions);

    } catch (err) {
      console.error("❌ Error processing message:", err);
      ws.send(JSON.stringify({ 
        reply: "Oops! Something went wrong on my end. Can you try that again?" 
      }));
    }
  });

  ws.on("close", () => {
    console.log("❌ Client disconnected");
    conversationHistory = []; // Clear history
  });
});

// --- Start Server ---
const PORT = 8090;
server.listen(PORT, () => {
  console.log(`✅ Avatar AI Server running at http://localhost:${PORT}`);
  console.log(`🔌 WebSocket endpoint: ws://localhost:${PORT}/api/avatar/dialog`);
});