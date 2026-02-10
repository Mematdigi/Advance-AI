import React, { useEffect, useState } from 'react';

export default function BlogList() {
  const [blogs, setBlogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [speakingUrl, setSpeakingUrl] = useState(null);
  const [error, setError] = useState(null);
  const [useHeyGen, setUseHeyGen] = useState(true);

  useEffect(() => {
    const fetchBlogs = async () => {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);
        
        const response = await fetch('http://localhost:8090/api/blogs', {
          signal: controller.signal
        });
        
        clearTimeout(timeoutId);
        if (!response.ok) throw new Error('Server error');
        
        const data = await response.json();
        setBlogs(data || []);
        setError(null);
      } catch (err) {
        console.warn("Server not available:", err.message);
        setError("Server offline");
        setBlogs([]);
      } finally {
        setLoading(false);
      }
    };
    
    fetchBlogs();
  }, []);

  // 🎬 Handle speaking - sends to HeyGen avatar or browser TTS
  const handleSpeak = (blog) => {
    // If already speaking this blog, stop
    if (speakingUrl === blog.url) {
      window.speechSynthesis.cancel();
      setSpeakingUrl(null);
      return;
    }

    // Stop any current speech
    window.speechSynthesis.cancel();

    // Get the FULL blog content to read
    const textToSpeak = blog.content || blog.description || blog.title;
    
    console.log("📰 Blog Listen clicked!");
    console.log("📰 Text to speak:", textToSpeak);
    console.log("📰 useHeyGen:", useHeyGen);
    console.log("📰 window.avatarSpeak exists:", !!window.avatarSpeak);
    
    // Set speaking state
    setSpeakingUrl(blog.url);

    if (useHeyGen && window.avatarSpeak) {
      // 🎬 Send to HeyGen Avatar using the global function
      console.log("📰 Sending to HeyGen Avatar...");
      window.avatarSpeak(textToSpeak);
      
      // Reset after estimated duration
      const duration = Math.min(textToSpeak.length * 100, 60000);
      setTimeout(() => setSpeakingUrl(null), duration);
    } else {
      // 🔊 Use browser TTS as fallback
      console.log("📰 Using browser TTS (HeyGen not available)");
      const utterance = new SpeechSynthesisUtterance(textToSpeak);
      utterance.lang = "en-US";
      utterance.rate = 1.0;
      utterance.onend = () => setSpeakingUrl(null);
      utterance.onerror = () => setSpeakingUrl(null);
      window.speechSynthesis.speak(utterance);
    }
  };

  // Styles
  const containerStyle = { maxWidth: '800px', margin: '0 auto' };

  const headerStyle = {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: '20px', flexWrap: 'wrap', gap: '12px'
  };

  const switchStyle = {
    position: 'relative', width: '44px', height: '24px',
    backgroundColor: useHeyGen ? '#8b5cf6' : '#d1d5db',
    borderRadius: '12px', cursor: 'pointer', transition: 'background-color 0.2s'
  };

  const switchKnobStyle = {
    position: 'absolute', top: '2px', left: useHeyGen ? '22px' : '2px',
    width: '20px', height: '20px', backgroundColor: 'white',
    borderRadius: '50%', transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.2)'
  };

  const cardStyle = (isSpeaking) => ({
    backgroundColor: 'white', borderRadius: '12px',
    border: isSpeaking ? '2px solid #8b5cf6' : '1px solid #e5e7eb',
    padding: '20px', marginBottom: '16px',
    boxShadow: isSpeaking ? '0 0 20px rgba(139,92,246,0.2)' : '0 2px 8px rgba(0,0,0,0.04)',
    transition: 'all 0.2s'
  });

  const speakButtonStyle = (isPlaying) => ({
    padding: '10px 20px', borderRadius: '10px', border: 'none', cursor: 'pointer',
    fontWeight: '600', fontSize: '14px', color: 'white',
    backgroundColor: isPlaying ? '#ef4444' : '#8b5cf6',
    transition: 'all 0.2s', whiteSpace: 'nowrap',
    display: 'flex', alignItems: 'center', gap: '6px'
  });

  if (loading) {
    return (
      <div style={{ padding: '40px', textAlign: 'center', color: '#6b7280' }}>
        <div style={{
          width: '32px', height: '32px', border: '4px solid #8b5cf6',
          borderTopColor: 'transparent', borderRadius: '50%',
          animation: 'spin 1s linear infinite', margin: '0 auto 16px'
        }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        <p>Loading articles...</p>
      </div>
    );
  }

  return (
    <div style={containerStyle}>
      <div style={headerStyle}>
        <h2 style={{ fontSize: '24px', fontWeight: '700', color: '#1f2937', margin: 0 }}>
          📰 Latest Articles
        </h2>
        
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {/* HeyGen Toggle */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#4b5563' }}>
            <span>Browser TTS</span>
            <div style={switchStyle} onClick={() => setUseHeyGen(!useHeyGen)}>
              <div style={switchKnobStyle} />
            </div>
            <span style={{ fontWeight: useHeyGen ? '600' : '400', color: useHeyGen ? '#8b5cf6' : '#9ca3af' }}>
              🎬 HeyGen
            </span>
          </div>
          
          {error && (
            <span style={{
              fontSize: '12px', backgroundColor: '#fef3c7', color: '#92400e',
              padding: '4px 12px', borderRadius: '20px'
            }}>
              {error}
            </span>
          )}
        </div>
      </div>

      {/* Instructions */}
      {useHeyGen && (
        <div style={{
          backgroundColor: '#faf5ff', border: '1px solid #e9d5ff', borderRadius: '12px',
          padding: '12px 16px', marginBottom: '20px', fontSize: '13px', color: '#7c3aed'
        }}>
          🎬 <strong>HeyGen Mode:</strong> Make sure the avatar is started and connected first, 
          then click "Listen" to have it read the article!
          {!window.avatarSpeak && (
            <span style={{ display: 'block', marginTop: '4px', color: '#dc2626' }}>
              ⚠️ Avatar not connected yet - click "Start Avatar" first!
            </span>
          )}
        </div>
      )}
      
      {blogs.length === 0 && (
        <div style={{ 
          textAlign: 'center', padding: '40px', backgroundColor: '#fef3c7', 
          borderRadius: '12px', color: '#92400e'
        }}>
          <p style={{ fontSize: '18px', fontWeight: '600', marginBottom: '8px' }}>
            🔌 Server Not Connected
          </p>
          <p style={{ fontSize: '14px' }}>
            Run <code style={{ backgroundColor: '#fde68a', padding: '2px 6px', borderRadius: '4px' }}>
              node advance-server.js
            </code>
          </p>
        </div>
      )}

      {blogs.map((blog) => {
        const isSpeaking = speakingUrl === blog.url;
        
        return (
          <div key={blog.url} style={cardStyle(isSpeaking)}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px' }}>
              <div style={{ flex: 1 }}>
                <a href={blog.url} target="_blank" rel="noreferrer" style={{
                  fontSize: '18px', fontWeight: '600', color: '#1e3a8a',
                  marginBottom: '8px', textDecoration: 'none', display: 'block'
                }}>
                  {blog.title}
                </a>
                <span style={{
                  display: 'inline-block', fontSize: '11px', backgroundColor: '#eff6ff',
                  color: '#1d4ed8', padding: '4px 12px', borderRadius: '20px', fontWeight: '500'
                }}>
                  {blog.category}
                </span>
              </div>

              <button onClick={() => handleSpeak(blog)} style={speakButtonStyle(isSpeaking)}>
                {isSpeaking ? <>⏹️ Stop</> : <>{useHeyGen ? '🎬' : '🔊'} Listen</>}
              </button>
            </div>

            <p style={{ color: '#4b5563', fontSize: '14px', marginTop: '12px', lineHeight: '1.6' }}>
              {blog.description || (blog.content ? blog.content.slice(0, 150) + "..." : "")}
            </p>

            {/* Speaking indicator */}
            {isSpeaking && (
              <div style={{
                marginTop: '12px', padding: '8px 12px',
                backgroundColor: useHeyGen ? '#faf5ff' : '#f0fdf4', borderRadius: '8px',
                fontSize: '12px', color: useHeyGen ? '#7c3aed' : '#166534',
                display: 'flex', alignItems: 'center', gap: '8px'
              }}>
                <span style={{ 
                  display: 'inline-block', width: '8px', height: '8px',
                  backgroundColor: useHeyGen ? '#8b5cf6' : '#22c55e',
                  borderRadius: '50%', animation: 'pulse 1s infinite'
                }} />
                <style>{`@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }`}</style>
                🎬 Avatar is reading this article...
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
