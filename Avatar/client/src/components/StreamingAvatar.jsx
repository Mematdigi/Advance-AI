import React, { useEffect, useRef, useState } from "react";

// ============================================
// 🎬 GLOBAL EVENT SYSTEM FOR BLOG READING
// ============================================
// This allows BlogList to send text to the avatar
window.avatarSpeakQueue = [];
window.avatarSpeak = null; // Will be set when avatar connects

export const speakWithAvatar = (text) => {
  console.log("📢 speakWithAvatar called:", text.slice(0, 50) + "...");
  
  if (window.avatarSpeak) {
    // Avatar is ready, speak immediately
    window.avatarSpeak(text);
  } else {
    // Queue it for when avatar connects
    console.log("⏳ Avatar not ready, queueing text...");
    window.avatarSpeakQueue.push(text);
  }
};

export default function StreamingAvatar() {
  const [status, setStatus] = useState("Idle");
  const [debugMsg, setDebugMsg] = useState("");
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [currentText, setCurrentText] = useState("");
  const avatarVideo = useRef(null);
  const peerConnection = useRef(null);
  const sessionInfo = useRef(null);
  const tokenRef = useRef(null);

  function log(msg) {
    console.log("🎬 " + msg);
    setDebugMsg(prev => {
      const lines = prev.split('\n').slice(-12);
      return [...lines, msg].join('\n');
    });
  }

  // Browser TTS fallback
  const speakWithBrowser = (text) => {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.0;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => { setSpeaking(false); setCurrentText(""); };
    window.speechSynthesis.speak(utterance);
  };

  // 🎬 MAIN FUNCTION: Make HeyGen Avatar Speak
  const makeAvatarSpeak = async (text) => {
  console.log("🎬 makeAvatarSpeak CALLED!");
  console.log("🎬 Text received:", text);
  
  if (!sessionInfo.current || !tokenRef.current) {
    console.log("⚠️ No session, using browser TTS");
    log("⚠️ No session, using browser TTS");
    speakWithBrowser(text);
    return;
  }

  // Limit text length
  const maxLength = 300;
  let textToSpeak = text.trim();
  if (textToSpeak.length > maxLength) {
    textToSpeak = textToSpeak.slice(0, maxLength) + "...";
  }
  
  try {
    setSpeaking(true);
    setCurrentText(textToSpeak.slice(0, 100) + "...");
    log(`🗣️ Reading: "${textToSpeak.slice(0, 40)}..."`);
    
    // Call through our backend to avoid CORS
    const response = await fetch("http://localhost:8090/api/heygen-speak", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        session_id: sessionInfo.current.session_id,
        text: textToSpeak,
        token: tokenRef.current
      })
    });

    const result = await response.json();
    console.log("HeyGen response:", result);
    
    if (result.error) {
      throw new Error(result.error.message || result.error);
    }
    
    log("✅ Avatar speaking!");
    
    // Reset after duration
    const duration = Math.max(textToSpeak.length * 70, 3000);
    setTimeout(() => {
      setSpeaking(false);
      setCurrentText("");
    }, Math.min(duration, 60000));
    
  } catch (err) {
    console.error("Avatar speak error:", err);
    log(`❌ Error: ${err.message}`);
    setSpeaking(false);
    setCurrentText("");
    speakWithBrowser(text);
  }
};

  // Register the speak function globally when component mounts
  useEffect(() => {
    // This makes the function available to BlogList
    window.avatarSpeak = makeAvatarSpeak;
    
    return () => {
      window.avatarSpeak = null;
    };
  }, []);

  // Re-register when session changes (important!)
  useEffect(() => {
    if (status === "Connected" && sessionInfo.current && tokenRef.current) {
      window.avatarSpeak = makeAvatarSpeak;
      log("✅ Avatar ready for blog reading!");
      
      // Process any queued text
      if (window.avatarSpeakQueue.length > 0) {
        const queuedText = window.avatarSpeakQueue.shift();
        makeAvatarSpeak(queuedText);
      }
    }
  }, [status]);

  // Stop speaking
  const stopSpeaking = async () => {
  window.speechSynthesis.cancel();
  setSpeaking(false);
  setCurrentText("");
  
  if (sessionInfo.current && tokenRef.current) {
    try {
      await fetch("http://localhost:8090/api/heygen-stop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          session_id: sessionInfo.current.session_id,
          token: tokenRef.current
        })
      });
      log("⏹️ Stopped");
    } catch (err) {
      console.error("Stop error:", err);
    }
  }
};

  // Start HeyGen session
  async function startSession() {
    setStatus("Connecting...");
    setDebugMsg("");
    log("🚀 Connecting to HeyGen...");

    try {
      // Step 1: Get token
      log("Step 1: Getting token...");
      const tokenRes = await fetch("http://localhost:8090/api/heygen-token", { 
        method: "POST",
        headers: { "Content-Type": "application/json" }
      });
      
      const tokenData = await tokenRes.json();
      if (!tokenData.data?.token) {
        throw new Error("No token received");
      }
      
      tokenRef.current = tokenData.data.token;
      log("✅ Token received!");

      // Step 2: Create session
      log("Step 2: Creating avatar session...");
      const sessionRes = await fetch("https://api.heygen.com/v1/streaming.new", {
        method: "POST",
        headers: { 
          "Authorization": `Bearer ${tokenRef.current}`, 
          "Content-Type": "application/json" 
        },
        body: JSON.stringify({
          quality: "medium",
          avatar_name: "Anna_public_3_20240108",
          voice: { voice_id: "1bd001e7e50f421d891986aad5158bc8", rate: 1.0 },
          video_encoding:"H264",
          disable_idle_timeout:true
        })
      });

      const session = await sessionRes.json();
      if (!session.data) {
        throw new Error(session.error?.message || "Session failed");
      }
      
      sessionInfo.current = session.data;
      log("✅ Session created!");
      // Step 3: Setup WebRTC
      log("Step 3: Connecting video stream...");
      peerConnection.current = new RTCPeerConnection({ 
        iceServers: session.data.ice_servers2 || [{ urls: "stun:stun.l.google.com:19302" }]
      });

      peerConnection.current.onicecandidate = (event) => {
  if (event.candidate) {
    console.log("🧊 ICE candidate:", event.candidate.type);
  }
};

peerConnection.current.oniceconnectionstatechange = () => {
  console.log("🧊 ICE state:", peerConnection.current.iceConnectionState);
  log(`ICE: ${peerConnection.current.iceConnectionState}`);
};

      peerConnection.current.ontrack = (event) => {
  console.log("🎥 Track received:", event.track.kind);
  log(`📡 Track: ${event.track.kind}`);
  
  if (avatarVideo.current) {
    // Create MediaStream if doesn't exist
    if (!avatarVideo.current.srcObject) {
      avatarVideo.current.srcObject = new MediaStream();
    }
    
    // Add EACH track (video AND audio separately)
    event.streams[0].getTracks().forEach(track => {
      console.log("➕ Adding track:", track.kind, track.id);
      avatarVideo.current.srcObject.addTrack(track);
    });
    
    // Force unmute and volume
    avatarVideo.current.muted = false;
    avatarVideo.current.volume = 1.0;
    
    // Try to play
    const playPromise = avatarVideo.current.play();
    if (playPromise) {
      playPromise.then(() => {
        console.log("✅ Video+Audio playing");
        log("🔊 Audio enabled");
      }).catch(err => {
        console.log("⚠️ Autoplay blocked:", err.message);
        log("⚠️ Click page for audio");
      });
    }
    
    setStatus("Connected");
    log("✅ Avatar Ready!");
  }
};

      const remoteDescription = new RTCSessionDescription(session.data.sdp);
      await peerConnection.current.setRemoteDescription(remoteDescription);
      
      const localDescription = await peerConnection.current.createAnswer();
      await peerConnection.current.setLocalDescription(localDescription);

      // Step 4: Start stream
      await fetch("https://api.heygen.com/v1/streaming.start", {
        method: "POST",
        headers: { 
          "Authorization": `Bearer ${tokenRef.current}`, 
          "Content-Type": "application/json" 
        },
        body: JSON.stringify({ 
          session_id: session.data.session_id, 
          sdp: localDescription 
        })
      });
      
      log("🎉 Ready! Click Listen on blogs!");

      setTimeout(async()=>{
        log("🧪 Testing avatar speech...");
        try{
          const testResponse = await fetch("http://localhost:8090/api/heygen-speak" ,{
            method : "POST",
            headers : {"Content-Type" :"application/json"},
            body:JSON.stringify({
              session_id:session.data.session_id,
              text:"Hello ! I am ready to read blogs for you. Click listen on any article!",
              token: tokenRef.current
            })
          });
          const testResult = await testResponse.json();
          console.log("🧪 Test speak result:", testResult);
          log("🧪 Test: " + (testResult.message || testResult.error));
          
        }catch(e){
          console.error("Test failed:", e);
        }
      }, 3000);

    } catch (err) {
      console.error("HeyGen Error:", err);
      setStatus("Error");
      log(`❌ ${err.message}`);
    }
  }

  // End session
  const endSession = async () => {
    window.avatarSpeak = null;
    
    if (sessionInfo.current && tokenRef.current) {
      try {
        await fetch("https://api.heygen.com/v1/streaming.stop", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${tokenRef.current}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ session_id: sessionInfo.current.session_id })
        });
      } catch (err) {}
    }
    
    peerConnection.current?.close();
    peerConnection.current = null;
    if (avatarVideo.current) avatarVideo.current.srcObject = null;
    sessionInfo.current = null;
    tokenRef.current = null;
    setStatus("Idle");
    setSpeaking(false);
    setCurrentText("");
    setDebugMsg("");
    log("Session ended");
  };

  // Voice input
  const toggleListening = () => {
    if (listening) { setListening(false); return; }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) { log("❌ Speech not supported"); return; }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.onstart = () => { setListening(true); log("🎤 Listening..."); };
    recognition.onresult = (e) => {
      const transcript = e.results[0][0].transcript;
      log(`You: "${transcript}"`);
      makeAvatarSpeak(`You said: ${transcript}. Let me help you with that!`);
    };
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  // Styles
  const panelStyle = {
    position: 'fixed', top: '80px', right: '20px', zIndex: 9999,
    backgroundColor: 'white', padding: '16px', borderRadius: '16px',
    boxShadow: '0 10px 40px rgba(0,0,0,0.15)', border: '1px solid #e5e7eb',
    width: '320px', fontFamily: 'system-ui'
  };

  const statusColors = {
    'Idle': { bg: '#f3f4f6', text: '#4b5563' },
    'Connecting...': { bg: '#fef3c7', text: '#92400e' },
    'Connected': { bg: '#dcfce7', text: '#166534' },
    'Error': { bg: '#fee2e2', text: '#991b1b' }
  };

  const btnStyle = (primary, danger) => ({
    flex: 1, padding: '10px 14px', borderRadius: '10px', border: 'none',
    fontWeight: '600', fontSize: '13px', cursor: 'pointer',
    backgroundColor: danger ? '#ef4444' : primary ? '#8b5cf6' : '#f3f4f6',
    color: primary || danger ? 'white' : '#374151', transition: 'all 0.2s'
  });

  return (
    <>
      {/* Control Panel */}
      <div style={panelStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ margin: 0, fontWeight: '700', fontSize: '16px', color: '#1f2937', display: 'flex', alignItems: 'center', gap: '8px' }}>
            🎬 HeyGen Avatar
          </h3>
          <span style={{
            fontSize: '11px', fontWeight: '600', padding: '4px 10px', borderRadius: '12px',
            backgroundColor: statusColors[status]?.bg, color: statusColors[status]?.text
          }}>
            {status}
          </span>
        </div>

        {/* Speaking indicator */}
        {speaking && currentText && (
          <div style={{
            backgroundColor: '#f0fdf4', border: '1px solid #86efac', borderRadius: '8px',
            padding: '10px 12px', marginBottom: '12px', fontSize: '12px', color: '#166534'
          }}>
            🗣️ Speaking: "{currentText}"
          </div>
        )}
        
        {/* Buttons */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
          {status !== "Connected" ? (
            <button onClick={startSession} style={btnStyle(true)} disabled={status === "Connecting..."}>
              {status === "Connecting..." ? "⏳ Connecting..." : "▶️ Start Avatar"}
            </button>
          ) : (
            <>
              <button onClick={toggleListening} style={btnStyle(false, listening)}>
                🎤 Talk
              </button>
              <button onClick={stopSpeaking} style={btnStyle(false)}>
                ⏹️ Stop
              </button>
              <button onClick={endSession} style={btnStyle(false)}>
                ⏏️ End
              </button>
            </>
          )}
        </div>

        {/* Debug Log */}
        <div style={{
          backgroundColor: '#1f2937', color: '#4ade80', padding: '10px', borderRadius: '8px',
          fontSize: '10px', fontFamily: 'monospace', height: '80px', overflow: 'auto',
          whiteSpace: 'pre-wrap', lineHeight: '1.4'
        }}>
          {debugMsg || "Click 'Start Avatar' to begin...\n\nThen click 'Listen' on any\nblog to have the avatar read it!"}
        </div>
      </div>

      
      {/* Video Avatar - Always render but control visibility */}
      <div style={{
        position: 'fixed', 
        bottom: '20px', 
        right: '20px', 
        zIndex: 10000,
        width: status === "Connected" ? '300px' : '0px', 
        height: status === "Connected" ? '300px' : '0px', 
        borderRadius: '20px', 
        overflow: 'hidden',
        border: speaking ? '4px solid #22c55e' : '4px solid white',
        boxShadow: speaking ? '0 0 30px rgba(34,197,94,0.5)' : '0 10px 40px rgba(0,0,0,0.2)',
        backgroundColor: '#1f2937', 
        transition: 'all 0.5s ease',
        opacity: status === "Connected" ? 1 : 0
      }}>
        <video 
          ref={avatarVideo} 
          autoPlay 
          playsInline
          style={{ width: '100%', height: '100%', objectFit: 'cover' , cursor:'pointer'}} 
          onClick={(e)=>{
            e.target.muted = false;
            e.target.volume =1;
            e.target.play();
            console.log("🔊 Audio unmute by click");
          }}
        />
      </div>
    </>
  
  );
}
