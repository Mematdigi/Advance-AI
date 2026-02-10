import React, { useEffect, useRef, useState } from "react";
import RealisticAvatar from "./RealisticAvatar";

export default function AvatarAssistant({ defaultLang = "en-US", avatarUrl, userName = "Friend" }) {
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [mouthOpen, setMouthOpen] = useState(0);
  const [caption, setCaption] = useState("");
  const [ws, setWs] = useState(null);
  const [hasGreeted, setHasGreeted] = useState(false);
  const recogRef = useRef(null);
  const greetTimeoutRef = useRef(null);

  console.log("🔍 AvatarAssistant rendered", { avatarUrl, userName });

  // --- 1. [NEW] Auto-Read Logic on Page Load ---
  useEffect(() => {
    // Did we just arrive here because the AI sent us with instructions to read?
    const shouldAutoRead = sessionStorage.getItem("avatarAutoRead");
    
    if (shouldAutoRead === "true") {
      console.log("🤖 Auto-read triggered from navigation");
      sessionStorage.removeItem("avatarAutoRead"); // Clear flag
      
      // Give the page a moment to load text, then speak
      setTimeout(() => {
        readPage();
        setCaption("Reading article for you...");
      }, 1500); 
    }
  }, []);

  // --- Initial Greeting ---
  useEffect(() => {
    const greeted = sessionStorage.getItem("avatarHasGreeted");
    
    if (!greeted) {
      greetTimeoutRef.current = setTimeout(() => {
        const greetings = [
          `Hi ${userName}! I'm your AI assistant. Click "Talk" to ask me to read articles or navigate!`,
          `Hello ${userName}! I can read content aloud or find articles for you. Just ask!`,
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
    return () => clearTimeout(greetTimeoutRef.current);
  }, [userName]);

  // --- 2. [UPDATED] WS with Auto-Read Support ---
  useEffect(() => {
    let socket;
    let retry = 0;
    const connect = () => {
      socket = new WebSocket("ws://localhost:8090/api/avatar/dialog");
      
      socket.onopen = () => { 
        console.log("🟢 WS connected"); 
        retry = 0; 
      };
      
      socket.onclose = () => {
        console.log("🔴 WS closed, retrying…");
        retry = Math.min(retry + 1, 6);
        setTimeout(connect, 500 * retry);
      };

      socket.onmessage = (ev) => {
        const msg = JSON.parse(ev.data || "{}");
        
        // Speak AI reply
        if (msg.reply) {
          speak(msg.reply);
          setCaption(msg.reply);
        }
        
        // Execute Actions
        if (Array.isArray(msg.actions)) {
          msg.actions.forEach((a) => {
            
            // NAVIGATION + AUTO READ
            if (a.type === "navigate" && a.target) {
              if (a.autoRead) {
                sessionStorage.setItem("avatarAutoRead", "true");
              }
              window.location.href = a.target;
            }

            // DIRECT COMMANDS
            if (a.type === "read_page") readPage();
            if (a.type === "stop") {
              window.speechSynthesis.cancel();
              setSpeaking(false);
            }
            if (a.type === "scroll") {
              window.scrollBy({ 
                top: a.direction === "up" ? -600 : 600, 
                behavior: "smooth" 
              });
            }
            if (a.type === "top") window.scrollTo({ top: 0, behavior: "smooth" });
            if (a.type === "bottom") window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
          });
        }
      };
      setWs(socket);
    };
    connect();
    return () => socket && socket.close();
  }, []);

  // --- TTS Handling ---
  const speak = (text) => {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();

    const u = new SpeechSynthesisUtterance(text);
    u.lang = defaultLang;
    u.rate = 1.0; 

    let beatTimer;
    u.onstart = () => {
      setSpeaking(true);
      beatTimer = setInterval(() => setMouthOpen((m) => Math.max(0.1, m * 0.6)), 90);
    };
    u.onboundary = () => {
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

  // --- STT Handling ---
  const startListening = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return alert("Browser does not support speech recognition.");
    
    const recog = new SR();
    recog.lang = defaultLang;
    recog.interimResults = true;
    recogRef.current = recog;

    let finalText = "";
    
    recog.onstart = () => setCaption("🎤 Listening...");
    
    recog.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += t + " ";
        else setCaption(`🎤 ${t}...`);
      }
    };

    recog.onend = () => {
      setListening(false);
      const text = finalText.trim();
      if (!text) return;

      setCaption(`You said: "${text}"`);

      if (ws && ws.readyState === WebSocket.OPEN) {
        // Send context to server
        ws.send(JSON.stringify({ 
          type: "user_text", 
          text, 
          pageUrl: window.location.href,
          pageTitle: document.title,
          pageContent: document.querySelector("article")?.innerText?.slice(0, 3000) || "",
          userName 
        }));
      } else {
        speak("Server disconnected. I can't process that right now.");
      }
    };

    setListening(true);
    recog.start();
  };

  const stopListening = () => {
    if (recogRef.current) recogRef.current.stop();
    setListening(false);
  };

  const readPage = () => {
    const text = document.querySelector("article")?.innerText || document.body.innerText.slice(0, 2000);
    if (text.length < 10) return speak("There's nothing to read here.");
    speak(text);
    setCaption("Reading article...");
  };

  const summarizePage = () => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      const text = document.querySelector("article")?.innerText?.slice(0, 3000) || "";
      ws.send(JSON.stringify({ 
        type: "user_text", 
        text: "Summarize this page",
        pageContent: text 
      }));
    }
  };

  return (
    <>
      <div style={{
          position: "fixed", bottom: "112px", right: "24px", zIndex: 9999,
          backgroundColor: "white", padding: "12px 16px", borderRadius: "12px",
          boxShadow: "0 10px 25px rgba(0,0,0,0.1)", width: "288px", border: "1px solid #e5e7eb"
        }}>
        
        <div style={{ marginBottom: "12px" }}>
          <p style={{ fontSize: "12px", fontWeight: "600", color: "#374151" }}>👋 Hi {userName}!</p>
          <p style={{ fontSize: "12px", color: "#6b7280" }}>Try: "Read this", "Open Entertainment"</p>
        </div>

        {caption && (
          <div style={{ backgroundColor: "#eff6ff", borderRadius: "8px", padding: "8px 12px", marginBottom: "12px" }}>
            <p style={{ fontSize: "14px", color: "#1f2937", margin: 0 }}>{caption}</p>
          </div>
        )}

        <div style={{ display: "flex", gap: "8px", marginBottom: "8px" }}>
          <button onClick={listening ? stopListening : startListening} style={{ flex: "1", padding: "8px", borderRadius: "8px", background: listening ? "#dc2626" : "#2563eb", color: "white", border: "none", cursor: "pointer" }}>
            {listening ? "🛑 Stop" : "🎤 Talk"}
          </button>
          <button onClick={readPage} style={{ padding: "8px", borderRadius: "8px", border: "1px solid #d1d5db", background: "white", cursor: "pointer" }}>📖 Read</button>
          <button onClick={summarizePage} style={{ padding: "8px", borderRadius: "8px", border: "1px solid #d1d5db", background: "white", cursor: "pointer" }}>✨ Summary</button>
        </div>
      </div>

      <RealisticAvatar avatarUrl={avatarUrl} speaking={speaking} listening={listening} mouthOpen={mouthOpen} size={80} />
    </>
  );
}