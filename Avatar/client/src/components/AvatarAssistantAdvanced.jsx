import React, { useEffect, useRef, useState } from "react";
import AvatarFace from "./AvatarFace";

export default function AvatarAssistantAdvanced({ 
  defaultLang = "en-US", 
  avatarUrl, 
  userName = "Friend" 
}) {
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [mouthOpen, setMouthOpen] = useState(0);
  const [caption, setCaption] = useState("");
  const [suggestedBlogs, setSuggestedBlogs] = useState([]);
  const [ws, setWs] = useState(null);
  const [hasGreeted, setHasGreeted] = useState(false);
  const recogRef = useRef(null);
  const greetTimeoutRef = useRef(null);

  console.log("🔍 Advanced AvatarAssistant rendered", { avatarUrl, userName });

  // --- Initial Greeting ---
  useEffect(() => {
    const greeted = sessionStorage.getItem("avatarHasGreeted");
    
    if (!greeted) {
      greetTimeoutRef.current = setTimeout(() => {
        const greetings = [
          `Hi ${userName}! I'm your blog assistant. I know every article on this site! Ask me anything or say "show me recent blogs"!`,
          `Hello ${userName}! I can help you find articles, navigate the blog, and answer questions. Try asking "what topics do you cover?"`,
          `Hey ${userName}! I'm here to guide you through our blog. Say "search for [topic]" or ask me questions about any article!`,
        ];
        const greeting = greetings[Math.floor(Math.random() * greetings.length)];
        
        speak(greeting);
        setCaption(greeting);
        sessionStorage.setItem("avatarHasGreeted", "true");
        setHasGreeted(true);
      }, 1500);
    } else {
      setHasGreeted(true);
    }

    return () => {
      if (greetTimeoutRef.current) clearTimeout(greetTimeoutRef.current);
    };
  }, [userName]);

  // --- WS with auto-reconnect ---
  useEffect(() => {
    let socket;
    let retry = 0;
    const connect = () => {
      socket = new WebSocket("ws://localhost:8090/api/avatar/dialog");
      socket.onopen = () => { 
        console.log("🟢 WS connected"); 
        retry = 0; 
      };
      socket.onerror = (e) => console.error("WS error", e);
      socket.onclose = () => {
        console.log("🔴 WS closed, retrying…");
        retry = Math.min(retry + 1, 6);
        setTimeout(connect, 500 * retry);
      };
      socket.onmessage = (ev) => {
        const msg = JSON.parse(ev.data || "{}");
        
        if (msg.reply) {
          speak(msg.reply);
          setCaption(msg.reply);
        }
        
        // Handle suggested blogs
        if (msg.suggestedBlogs && msg.suggestedBlogs.length > 0) {
          setSuggestedBlogs(msg.suggestedBlogs);
        }
        
        // Handle actions
        if (Array.isArray(msg.actions)) {
          msg.actions.forEach((a) => {
            if (a.type === "scroll") {
              window.scrollBy({ 
                top: a.direction === "down" ? 600 : -600, 
                behavior: "smooth" 
              });
            }
            if (a.type === "navigate" && a.target) {
              window.location.href = a.target;
            }
            if (a.type === "top") {
              window.scrollTo({ top: 0, behavior: "smooth" });
            }
            if (a.type === "bottom") {
              window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
            }
          });
        }
      };
      setWs(socket);
    };
    connect();
    return () => socket && socket.close();
  }, []);

  // --- Enhanced TTS ---
  const speak = (text) => {
    if (!window.speechSynthesis) {
      console.warn("Speech synthesis not supported");
      return;
    }
    window.speechSynthesis.cancel();

    const u = new SpeechSynthesisUtterance(text);
    u.lang = defaultLang;
    u.rate = 0.95;
    u.pitch = 1.05;

    let beatTimer;

    u.onstart = () => {
      setSpeaking(true);
      beatTimer = setInterval(() => {
        setMouthOpen((m) => Math.max(0.1, m * 0.6));
      }, 90);
    };

    u.onboundary = (e) => {
      setMouthOpen(0.9);
      setTimeout(() => setMouthOpen(0.2), 70);
    };

    u.onend = () => {
      setSpeaking(false);
      setMouthOpen(0);
      clearInterval(beatTimer);
    };

    window.speechSynthesis.speak(u);
  };

  // --- Enhanced STT ---
  const startListening = () => {
    console.log("🎤 Start listening clicked");
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      alert("Speech recognition not supported in this browser. Please use Chrome or Edge.");
      return;
    }
    
    const recog = new SR();
    recog.lang = defaultLang;
    recog.interimResults = true;
    recog.continuous = false;
    recogRef.current = recog;

    let finalText = "";
    
    recog.onstart = () => {
      console.log("🎤 Recognition started");
      setCaption("🎤 Listening...");
      setSuggestedBlogs([]); // Clear previous suggestions
    };

    recog.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) {
          finalText += t + " ";
        } else {
          setCaption(`🎤 ${t}...`);
        }
      }
    };

    recog.onend = () => {
      console.log("🎤 Recognition ended");
      setListening(false);
      const text = finalText.trim();
      if (!text) {
        setCaption("I didn't catch that. Try again!");
        return;
      }

      setCaption(`You said: "${text}"`);

      if (ws && ws.readyState === WebSocket.OPEN) {
        const articleText = document.querySelector("article")?.innerText?.slice(0, 4000) || "";
        const pageTitle = document.title;
        const pageUrl = window.location.href;

        ws.send(JSON.stringify({ 
          type: "user_text", 
          text, 
          pageUrl,
          pageTitle,
          pageContent: articleText,
          userName 
        }));
      } else {
        speak("I'm not connected to the server right now, but I heard you say: " + text);
      }
    };

    recog.onerror = (e) => {
      console.error("Speech recognition error:", e.error);
      setListening(false);
      if (e.error === "no-speech") {
        setCaption("No speech detected. Please try again.");
      } else {
        setCaption("Sorry, there was an error. Please try again.");
      }
    };

    setListening(true);
    recog.start();
  };

  const stopListening = () => {
    if (recogRef.current) {
      recogRef.current.stop();
    }
    setListening(false);
  };

  const readPage = () => {
    const sel = window.getSelection()?.toString();
    const text = sel || 
                 document.querySelector("article")?.innerText || 
                 document.body.innerText.slice(0, 2000);
    
    if (text.length < 10) {
      speak("There's not much to read here!");
      return;
    }
    
    speak(text);
    setCaption("Reading the page...");
  };

  const searchBlogs = () => {
    const query = prompt("What would you like to search for?");
    if (!query) return;
    
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ 
        type: "user_text", 
        text: `search for ${query}`,
        userName 
      }));
    }
  };

  const navigateToBlog = (url, title) => {
    speak(`Taking you to ${title}`);
    setTimeout(() => {
      window.location.href = url;
    }, 1000);
  };

  return (
    <>
      {/* Enhanced Assistant Controls */}
      <div 
        style={{
          position: "fixed",
          bottom: "112px",
          right: "24px",
          zIndex: 9999,
          backgroundColor: "white",
          padding: "12px 16px",
          borderRadius: "12px",
          boxShadow: "0 10px 25px rgba(0,0,0,0.1)",
          width: "320px",
          maxHeight: "500px",
          overflowY: "auto",
          border: "1px solid #e5e7eb"
        }}
      >
        <div style={{ marginBottom: "12px" }}>
          <p style={{ 
            fontSize: "12px", 
            fontWeight: "600", 
            color: "#374151",
            marginBottom: "4px",
            margin: 0
          }}>
            👋 Hi {userName}! 🧠 Blog Expert
          </p>
          <p style={{ 
            fontSize: "11px", 
            color: "#6b7280",
            lineHeight: "1.4",
            margin: 0
          }}>
            💬 Try: "Search for AI", "Show recent blogs", "What topics?"
          </p>
        </div>

        {caption && (
          <div style={{
            backgroundColor: "#eff6ff",
            border: "1px solid #bfdbfe",
            borderRadius: "8px",
            padding: "8px 12px",
            marginBottom: "12px"
          }}>
            <p style={{ 
              fontSize: "13px", 
              color: "#1f2937",
              lineHeight: "1.4",
              margin: 0
            }}>
              {caption}
            </p>
          </div>
        )}

        {/* Suggested Blogs */}
        {suggestedBlogs.length > 0 && (
          <div style={{
            backgroundColor: "#f0fdf4",
            border: "1px solid #86efac",
            borderRadius: "8px",
            padding: "8px",
            marginBottom: "12px"
          }}>
            <p style={{ 
              fontSize: "11px", 
              fontWeight: "600",
              color: "#166534",
              marginBottom: "6px",
              margin: "0 0 6px 0"
            }}>
              📚 Suggested Blogs:
            </p>
            {suggestedBlogs.map((blog, i) => (
              <button
                key={i}
                onClick={() => navigateToBlog(blog.url, blog.title)}
                style={{
                  width: "100%",
                  textAlign: "left",
                  padding: "6px 8px",
                  marginBottom: "4px",
                  backgroundColor: "white",
                  border: "1px solid #86efac",
                  borderRadius: "6px",
                  cursor: "pointer",
                  fontSize: "11px",
                  color: "#166534",
                  transition: "all 0.2s"
                }}
                onMouseOver={(e) => {
                  e.target.style.backgroundColor = "#dcfce7";
                  e.target.style.transform = "translateX(4px)";
                }}
                onMouseOut={(e) => {
                  e.target.style.backgroundColor = "white";
                  e.target.style.transform = "translateX(0)";
                }}
              >
                {i + 1}. {blog.title.slice(0, 50)}{blog.title.length > 50 ? "..." : ""}
              </button>
            ))}
          </div>
        )}

        <div style={{ 
          display: "flex", 
          flexWrap: "wrap", 
          gap: "6px",
          marginBottom: "8px"
        }}>
          <button
            onClick={listening ? stopListening : startListening}
            style={{
              flex: "1 1 100%",
              padding: "10px 12px",
              fontSize: "14px",
              borderRadius: "8px",
              fontWeight: "600",
              border: "none",
              cursor: "pointer",
              backgroundColor: listening ? "#dc2626" : "#2563eb",
              color: "white",
              transition: "background-color 0.2s"
            }}
            onMouseOver={(e) => e.target.style.backgroundColor = listening ? "#b91c1c" : "#1d4ed8"}
            onMouseOut={(e) => e.target.style.backgroundColor = listening ? "#dc2626" : "#2563eb"}
          >
            {listening ? "🛑 Stop Listening" : "🎤 Talk to Avatar"}
          </button>
          
          <button
            onClick={readPage}
            style={{
              flex: "1",
              padding: "8px 10px",
              fontSize: "12px",
              borderRadius: "6px",
              fontWeight: "500",
              border: "1px solid #d1d5db",
              cursor: "pointer",
              backgroundColor: "white",
              color: "#374151"
            }}
            onMouseOver={(e) => e.target.style.backgroundColor = "#f3f4f6"}
            onMouseOut={(e) => e.target.style.backgroundColor = "white"}
          >
            📖 Read
          </button>
          
          <button
            onClick={searchBlogs}
            style={{
              flex: "1",
              padding: "8px 10px",
              fontSize: "12px",
              borderRadius: "6px",
              fontWeight: "500",
              border: "1px solid #d1d5db",
              cursor: "pointer",
              backgroundColor: "white",
              color: "#374151"
            }}
            onMouseOver={(e) => e.target.style.backgroundColor = "#f3f4f6"}
            onMouseOut={(e) => e.target.style.backgroundColor = "white"}
          >
            🔍 Search
          </button>
        </div>

        <div style={{
          marginTop: "8px",
          paddingTop: "8px",
          borderTop: "1px solid #e5e7eb"
        }}>
          <p style={{ 
            fontSize: "11px", 
            color: "#9ca3af",
            margin: 0
          }}>
            {speaking && "🔊 Speaking..."}
            {listening && "🎤 Listening..."}
            {!speaking && !listening && "💤 Ready to help"}
          </p>
        </div>
      </div>

      {/* Animated Avatar */}
      <AvatarFace 
        speaking={speaking} 
        listening={listening} 
        mouthOpen={mouthOpen} 
        size={76} 
      />
    </>
  );
}