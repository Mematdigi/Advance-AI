# 🤖 Flypped AI Avatar - Fixed Version

## 🚀 Quick Start

### 1. Start the Client (Frontend)
```bash
cd client
npm install
npm run dev
```
Visit: http://localhost:5173

### 2. Start the Server (Backend)
```bash
cd server
npm install

# Copy and configure environment
cp .env.example .env
# Edit .env and add your GEMINI_API_KEY (free from Google)

# Start the ADVANCED server (recommended)
node advance-server.js
```

---

## ⚙️ Server Options

### Option A: `advance-server.js` (Recommended)
- ✅ Blog search with semantic matching
- ✅ Smart navigation ("go to Entertainment")
- ✅ AI-powered responses with Gemini
- ✅ HeyGen streaming avatar support
- ✅ Works with fallback data if no blog index

```bash
node advance-server.js
```

### Option B: `index.js` (Basic)
- Basic WebSocket server
- Simple intent detection
- Good for testing

```bash
node index.js
```

---

## 🔑 API Keys

### Gemini API (FREE - Recommended)
1. Go to https://makersuite.google.com/app/apikey
2. Create a new API key
3. Add to `.env`: `GEMINI_API_KEY=your_key_here`

### HeyGen API (Optional - for realistic avatar)
1. Go to https://app.heygen.com/settings
2. Copy your API key
3. Add to `.env`: `HEYGEN_API_KEY=your_key_here`

---

## ✅ What Was Fixed

### Issue 1: Avatar Not Showing
**Problem:** 3D mode tried to load immediately without proper error handling
**Fix:** Added "Simple" mode that works without any server or 3D libraries

### Issue 2: Tailwind CSS Not Working
**Problem:** Tailwind v4 requires different PostCSS configuration
**Fix:** Updated postcss.config.cjs with correct plugins

### Issue 3: BlogList Crashing
**Problem:** Component crashed when server wasn't available
**Fix:** Added fallback data and proper error handling

### Issue 4: Missing /api/blogs Endpoint
**Problem:** Frontend expected this endpoint but server didn't have it
**Fix:** Added endpoint to index.js

---

## 🎮 Three Avatar Modes

### ✅ Simple Mode (Default - Works Offline!)
- No server required
- Uses browser's built-in speech recognition
- Uses browser's text-to-speech
- Perfect for testing

### 🎮 3D Mode
- Requires Three.js to load properly
- Shows ReadyPlayerMe avatar
- Needs WebSocket server for full functionality

### 🎬 HeyGen Mode
- Requires HeyGen API key
- Shows realistic streaming avatar
- Most advanced but requires paid API

---

## 🔧 Environment Variables

Create `server/.env`:
```env
# For OpenAI-powered responses
OPENAI_API_KEY=sk-your-openai-key

# OR for Gemini (free!)
GEMINI_API_KEY=your-gemini-key

# For HeyGen streaming avatar
HEYGEN_API_KEY=your-heygen-key

# Port
PORT=8090
```

---

## 🐛 Troubleshooting

### "Avatar not showing"
1. Make sure you're in **Simple mode** first (default)
2. Check browser console for errors (F12)
3. Try refreshing the page

### "Tailwind styles not loading"
```bash
cd client
rm -rf node_modules
npm install
npm run dev
```

### "3D Avatar stuck loading"
- The 3D model loads from ReadyPlayerMe CDN
- Check your internet connection
- Try Simple mode instead

### "Can't talk to avatar"
- Speech recognition only works in Chrome/Edge
- Must use HTTPS in production
- Check microphone permissions

### "Server connection failed"
- Server is optional for Simple mode
- Start server: `cd server && node index.js`
- Check if port 8090 is available

---

## 📁 Project Structure

```
Avatar/
├── client/                 # Frontend (React + Vite)
│   ├── src/
│   │   ├── App.jsx        # Main app with mode toggle
│   │   ├── components/
│   │   │   ├── Avatar3d.jsx        # 3D avatar
│   │   │   ├── BlogList.jsx        # Blog display
│   │   │   ├── StreamingAvatar.jsx # HeyGen avatar
│   │   │   └── ...
│   │   └── index.css      # Tailwind imports
│   ├── package.json
│   └── vite.config.js
│
└── server/                 # Backend (Node.js + Express)
    ├── index.js           # Main server
    ├── blog-search.js     # Search engine
    └── package.json
```

---

## 🎯 Features

- ✅ Voice input (speech-to-text)
- ✅ Voice output (text-to-speech)
- ✅ Blog listing with "Listen" buttons
- ✅ 3D animated avatar
- ✅ Mode switching (Simple/3D/HeyGen)
- ✅ Works offline (Simple mode)
- ✅ Responsive design

---

## 📱 Mobile Support

The avatar works on mobile but:
- Speech recognition needs user interaction first
- 3D mode may be slower on older devices
- Simple mode recommended for mobile

---

## 🚀 Deployment

### Frontend (Vercel/Netlify)
```bash
cd client
npm run build
# Deploy the `dist` folder
```

### Backend (Railway/Render)
```bash
cd server
# Set environment variables in dashboard
# Deploy with start command: node index.js
```

---

## 💡 Tips

1. **Start with Simple mode** - It works without any setup
2. **Use Chrome** - Best speech recognition support
3. **Check console** - F12 shows helpful error messages
4. **Server is optional** - Simple mode doesn't need it

---

## 🆘 Need Help?

If something still doesn't work:
1. Check the browser console (F12 → Console tab)
2. Make sure all npm packages installed correctly
3. Try deleting node_modules and reinstalling
4. Check that ports 5173 (client) and 8090 (server) are free

Happy coding! 🎉
