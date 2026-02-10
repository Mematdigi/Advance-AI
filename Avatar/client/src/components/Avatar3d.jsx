import React, { useState, useEffect, useRef, Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { useGLTF, OrbitControls, Environment, ContactShadows } from "@react-three/drei";

// --- INLINE ICONS ---
const IconMic = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>;
const IconMicOff = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="1" x2="23" y1="1" y2="23"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"/><path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23"/><line x1="12" x2="12" y1="19" y2="22"/></svg>;

// Error boundary for 3D model loading
function ModelErrorFallback() {
  return (
    <mesh>
      <sphereGeometry args={[0.5, 32, 32]} />
      <meshStandardMaterial color="#6366f1" />
    </mesh>
  );
}

function AvatarModel() {
  const [error, setError] = useState(false);
  
  try {
    // Using ReadyPlayerMe URL
    const { scene } = useGLTF("https://models.readyplayer.me/690c3b25d9d72e80a57a7e76.glb");
    
    if (!scene) {
      return <ModelErrorFallback />;
    }
    
    return (
      <primitive 
        object={scene} 
        position={[0, -1.6, 0]}
        scale={1.1} 
      />
    );
  } catch (e) {
    console.error("Failed to load avatar model:", e);
    return <ModelErrorFallback />;
  }
}

// Loading indicator for 3D canvas
function LoadingIndicator() {
  return (
    <mesh>
      <sphereGeometry args={[0.3, 16, 16]} />
      <meshStandardMaterial color="#94a3b8" wireframe />
    </mesh>
  );
}

export default function Avatar3D() {
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [reply, setReply] = useState("Hi! I'm your 3D AI assistant. Click 'Talk to Me' to chat!");
  const [wsConnected, setWsConnected] = useState(false);
  const wsRef = useRef(null);
  const recognitionRef = useRef(null);

  // WebSocket connection
  useEffect(() => {
    let ws;
    let reconnectAttempts = 0;
    const maxReconnects = 3;

    const connect = () => {
      try {
        ws = new WebSocket("ws://localhost:8090/api/avatar/dialog");
        
        ws.onopen = () => {
          console.log("✅ 3D Avatar connected to server");
          setWsConnected(true);
          reconnectAttempts = 0;
        };
        
        ws.onmessage = (e) => {
          try {
            const data = JSON.parse(e.data);
            if (data.reply) {
              setReply(data.reply);
              speak(data.reply);
            }
          } catch (err) {
            console.error("Error parsing message:", err);
          }
        };
        
        ws.onclose = () => {
          console.log("🔴 WebSocket closed");
          setWsConnected(false);
          
          // Reconnect logic
          if (reconnectAttempts < maxReconnects) {
            reconnectAttempts++;
            setTimeout(connect, 2000);
          }
        };
        
        ws.onerror = (err) => {
          console.error("WebSocket error:", err);
          setWsConnected(false);
        };
        
        wsRef.current = ws;
      } catch (err) {
        console.error("Failed to create WebSocket:", err);
      }
    };

    connect();
    
    return () => {
      if (ws) ws.close();
    };
  }, []);

  // Text-to-Speech
  const speak = (text) => {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.0;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    
    window.speechSynthesis.speak(utterance);
  };

  // Speech-to-Text
  const toggleListening = () => {
    if (listening) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      setListening(false);
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setReply("Speech recognition not supported in this browser.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.continuous = false;
    recognitionRef.current = recognition;

    recognition.onstart = () => {
      setListening(true);
      setReply("🎤 Listening...");
    };

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setReply(`You: "${transcript}"`);
      
      // Send to server if connected
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({
          text: transcript,
          pageUrl: window.location.href,
          pageTitle: document.title
        }));
      } else {
        // Local fallback response
        setTimeout(() => {
          const responses = [
            `I heard "${transcript}". That's interesting!`,
            `Thanks for saying "${transcript}". How can I help?`,
            `"${transcript}" - I'm processing that!`
          ];
          const response = responses[Math.floor(Math.random() * responses.length)];
          setReply(response);
          speak(response);
        }, 500);
      }
    };

    recognition.onerror = (event) => {
      console.error("Speech recognition error:", event.error);
      setListening(false);
      setReply("Couldn't hear you. Please try again!");
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognition.start();
  };

  return (
    <div className="fixed inset-0 z-50 pointer-events-none">
      
      {/* 3D Avatar Container */}
      <div className="absolute top-20 right-10 w-80 h-80 pointer-events-auto">
        <div className={`w-full h-full rounded-full border-4 shadow-2xl overflow-hidden bg-gradient-to-b from-blue-100 to-white transition-all duration-300 ${speaking ? 'border-green-400 ring-4 ring-green-200' : 'border-white'} ${listening ? 'border-red-400 ring-4 ring-red-200' : ''}`}>
          <Canvas camera={{ position: [0, 0, 1.8], fov: 50 }}>
            <ambientLight intensity={1.5} />
            <directionalLight position={[5, 5, 5]} intensity={0.5} />
            <Environment preset="city" />
            
            <Suspense fallback={<LoadingIndicator />}>
              <AvatarModel />
            </Suspense>
            
            <ContactShadows 
              opacity={0.5} 
              scale={10} 
              blur={1} 
              far={10} 
              resolution={256} 
              color="#000000" 
            />
            <OrbitControls 
              enableZoom={false} 
              enablePan={false} 
              minPolarAngle={Math.PI / 3} 
              maxPolarAngle={Math.PI / 2} 
              target={[0, 0.2, 0]}
            />
          </Canvas>
        </div>
        
        {/* Connection Status */}
        <div className={`absolute top-2 right-2 px-2 py-1 rounded-full text-xs font-bold ${wsConnected ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
          {wsConnected ? '🟢 Connected' : '🟡 Offline'}
        </div>
      </div>

      {/* Chat Bubble */}
      <div className="absolute bottom-24 right-10 w-80 pointer-events-auto">
        <div className="bg-white p-4 rounded-2xl shadow-xl border border-gray-100">
          <div className="mb-3 text-sm text-gray-600 font-medium min-h-[40px]">
            🤖 {reply}
          </div>
          
          <div className="flex gap-2">
            <button 
              onClick={toggleListening}
              className={`flex-1 py-3 rounded-xl font-bold text-white transition flex items-center justify-center gap-2 ${
                listening 
                  ? "bg-red-500 hover:bg-red-600" 
                  : "bg-blue-600 hover:bg-blue-700"
              }`}
            >
              {listening ? <><IconMicOff /> Stop</> : <><IconMic /> Talk to Me</>}
            </button>
            
            <button 
              onClick={() => {
                window.speechSynthesis.cancel();
                setSpeaking(false);
              }}
              className="px-4 py-3 rounded-xl bg-gray-200 hover:bg-gray-300 transition"
              title="Stop speaking"
            >
              ⏹
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
