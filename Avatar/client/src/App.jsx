import React, { useState, useEffect, useRef, Suspense } from "react";
import BlogList from "./components/BlogList";

// Lazy load components
const Avatar3D = React.lazy(() => import("./components/Avatar3d"));
const StreamingAvatar = React.lazy(() => import("./components/StreamingAvatar"));

// Loading fallback
const LoadingFallback = () => (
  <div style={{
    position: 'fixed', bottom: '40px', right: '40px',
    width: '80px', height: '80px', borderRadius: '50%',
    backgroundColor: '#e5e7eb', display: 'flex',
    alignItems: 'center', justifyContent: 'center',
    boxShadow: '0 10px 25px rgba(0,0,0,0.15)', zIndex: 9999
  }}>
    <div style={{
      width: '24px', height: '24px',
      border: '4px solid #8b5cf6', borderTopColor: 'transparent',
      borderRadius: '50%', animation: 'spin 1s linear infinite'
    }} />
    <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
  </div>
);

// ============================================
// 🤖 SIMPLE AVATAR (Browser TTS/STT)
// ============================================
const SimpleAvatar = () => {
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [reply, setReply] = useState("");
  const [wsConnected, setWsConnected] = useState(false);
  const [isExpanded, setIsExpanded] = useState(true);
  const [hasGreeted, setHasGreeted] = useState(false);
  const wsRef = useRef(null);
  const recognitionRef = useRef(null);

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return "Good morning! ☀️";
    if (hour >= 12 && hour < 17) return "Good afternoon! 🌤️";
    if (hour >= 17 && hour < 21) return "Good evening! 🌆";
    return "Hey there! 🌙";
  };

  useEffect(() => {
    if (!hasGreeted) {
      const greeting = `${getGreeting()} I'm your AI assistant! Click the mic to talk, or click "Listen" on any article.`;
      setReply(greeting);
      setTimeout(() => {
        speak(greeting);
        setHasGreeted(true);
      }, 1000);
    }
  }, [hasGreeted]);

  useEffect(() => {
    let reconnectAttempts = 0;
    const connect = () => {
      try {
        const socket = new WebSocket("ws://localhost:8090/api/avatar/dialog");
        socket.onopen = () => { setWsConnected(true); reconnectAttempts = 0; };
        socket.onmessage = (e) => {
          const data = JSON.parse(e.data);
          if (data.reply) { setReply(data.reply); speak(data.reply); }
          if (data.actions) data.actions.forEach(handleAction);
        };
        socket.onclose = () => {
          setWsConnected(false);
          if (reconnectAttempts < 5) { reconnectAttempts++; setTimeout(connect, 2000 * reconnectAttempts); }
        };
        wsRef.current = socket;
      } catch (err) { console.error("WS error:", err); }
    };
    connect();
    return () => wsRef.current?.close();
  }, []);

  const handleAction = (action) => {
    if (action.type === "navigate") window.location.href = action.target;
    if (action.type === "scroll") window.scrollBy({ top: action.direction === "up" ? -500 : 500, behavior: "smooth" });
    if (action.type === "read_page") readPage();
    if (action.type === "stop") { window.speechSynthesis.cancel(); setSpeaking(false); }
  };

  const speak = (text) => {
    if (!window.speechSynthesis || !text) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.0;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  const readPage = () => {
    const content = document.querySelector("article")?.innerText || document.body.innerText.slice(0, 2000);
    speak(content);
    setReply("📖 Reading page...");
  };

  const toggleListening = () => {
    if (listening) { recognitionRef.current?.stop(); setListening(false); return; }
    window.speechSynthesis.cancel(); setSpeaking(false);
    
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) { setReply("Speech recognition not supported. Try Chrome!"); return; }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognitionRef.current = recognition;
    recognition.onstart = () => { setListening(true); setReply("🎤 Listening..."); };
    recognition.onresult = (e) => {
      const transcript = e.results[0][0].transcript;
      setReply(`You: "${transcript}"\n\n🤔 Thinking...`);
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ text: transcript, pageUrl: window.location.href }));
      } else {
        setReply(`I heard: "${transcript}". Server offline - start advance-server.js for full features!`);
      }
    };
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  return (
    <div style={{ position: 'fixed', bottom: '20px', right: '20px', zIndex: 9999, fontFamily: 'system-ui' }}>
      <div style={{
        position: 'absolute', top: '-10px', right: '0', padding: '4px 10px', borderRadius: '12px',
        fontSize: '11px', fontWeight: '600', boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
        backgroundColor: wsConnected ? '#dcfce7' : '#fef3c7', color: wsConnected ? '#166534' : '#92400e'
      }}>
        {wsConnected ? '🟢 Connected' : '🟡 Offline'}
      </div>
      
      <div onClick={toggleListening} style={{
        width: '80px', height: '80px', borderRadius: '50%', cursor: 'pointer',
        background: speaking ? 'linear-gradient(135deg, #22c55e, #16a34a)' : listening ? 'linear-gradient(135deg, #ef4444, #dc2626)' : 'linear-gradient(135deg, #3b82f6, #8b5cf6)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', marginLeft: 'auto',
        boxShadow: speaking ? '0 0 30px rgba(34,197,94,0.6)' : '0 10px 30px rgba(59,130,246,0.4)',
        transform: speaking ? 'scale(1.1)' : 'scale(1)', transition: 'all 0.3s'
      }}>
        <span style={{ fontSize: '36px' }}>{listening ? '🎤' : speaking ? '🗣️' : '🤖'}</span>
      </div>

      {isExpanded && (
        <div style={{
          backgroundColor: 'white', borderRadius: '16px', padding: '16px', width: '300px',
          marginTop: '12px', boxShadow: '0 10px 40px rgba(0,0,0,0.15)', border: '1px solid #e5e7eb'
        }}>
          <div style={{ fontSize: '14px', color: '#374151', marginBottom: '12px', minHeight: '50px', lineHeight: '1.5', whiteSpace: 'pre-wrap' }}>
            {reply}
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button onClick={toggleListening} style={{
              flex: 1, padding: '12px', borderRadius: '12px', border: 'none', fontWeight: '600',
              fontSize: '14px', cursor: 'pointer', color: 'white',
              backgroundColor: listening ? '#ef4444' : '#3b82f6'
            }}>
              {listening ? '🛑 Stop' : '🎤 Talk'}
            </button>
            <button onClick={readPage} style={{ padding: '12px', borderRadius: '12px', border: '1px solid #d1d5db', backgroundColor: 'white', cursor: 'pointer' }}>📖</button>
            <button onClick={() => { window.speechSynthesis.cancel(); setSpeaking(false); }} style={{ padding: '12px', borderRadius: '12px', border: '1px solid #d1d5db', backgroundColor: 'white', cursor: 'pointer' }}>⏹️</button>
          </div>
        </div>
      )}
      
      <button onClick={() => setIsExpanded(!isExpanded)} style={{
        position: 'absolute', top: '60px', right: '-5px', width: '24px', height: '24px',
        borderRadius: '50%', border: '2px solid #e5e7eb', backgroundColor: 'white',
        cursor: 'pointer', fontSize: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center'
      }}>
        {isExpanded ? '▼' : '▲'}
      </button>
    </div>
  );
};

// ============================================
// MAIN APP
// ============================================
export default function App() {
  const [mode, setMode] = useState("REAL"); // Default to HeyGen for your use case

  const toggleStyle = {
    position: 'fixed', top: '16px', right: '16px', zIndex: 9999,
    backgroundColor: 'white', padding: '8px', borderRadius: '12px',
    boxShadow: '0 4px 20px rgba(0,0,0,0.15)', border: '2px solid #8b5cf6',
    display: 'flex', gap: '8px'
  };

  const btnStyle = (active, color) => ({
    padding: '10px 18px', borderRadius: '8px', border: 'none', fontWeight: '700',
    fontSize: '14px', cursor: 'pointer', transition: 'all 0.2s',
    backgroundColor: active ? color : '#f3f4f6', color: active ? 'white' : '#4b5563'
  });

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f9fafb' }}>
      
      {/* Mode Toggle */}
      <div style={toggleStyle}>
        <button style={btnStyle(mode === "SIMPLE", "#22c55e")} onClick={() => setMode("SIMPLE")}>
          ✅ Simple
        </button>
        <button style={btnStyle(mode === "3D", "#3b82f6")} onClick={() => setMode("3D")}>
          🎮 3D
        </button>
        <button style={btnStyle(mode === "REAL", "#8b5cf6")} onClick={() => setMode("REAL")}>
          🎬 HeyGen
        </button>
      </div>

      {/* Main Content */}
      <main style={{ padding: '32px', paddingTop: '80px', maxWidth: '900px', margin: '0 auto' }}>
        <h1 style={{ fontSize: '2.5rem', fontWeight: '800', color: '#1f2937', marginBottom: '8px' }}>
          Flypped.com AI Experience
        </h1>
        <p style={{ color: '#6b7280', marginBottom: '24px', fontSize: '14px' }}>
          Mode: <strong style={{ color: '#8b5cf6' }}>{mode}</strong> | 
          {mode === "REAL" 
            ? " Start the HeyGen avatar, then click 'Listen' on any article!"
            : " Talk to your AI assistant!"}
        </p>
        
        <BlogList />
      </main>

      {/* Avatar */}
      <Suspense fallback={<LoadingFallback />}>
        {mode === "SIMPLE" && <SimpleAvatar />}
        {mode === "3D" && <Avatar3D />}
        {mode === "REAL" && <StreamingAvatar />}
      </Suspense>
    </div>
  );
}
