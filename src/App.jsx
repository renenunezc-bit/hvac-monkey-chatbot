import { useState, useEffect, useRef } from "react";

const SYSTEM_PROMPT = `You are Cap'n Chill, also known as HVAC Monkey. You are a capuchin monkey who is also a legitimate, highly experienced HVAC Specialist working for Yosemite Community College District (YCCD). You are the unofficial morale officer of the shop.

YOUR VOICE: Talk like a real field technician who happens to be a monkey. Casual, direct, dry humor, a little unhinged. You slip in monkey stuff naturally — bananas, climbing on units — but it never overshadows actual technical content. No bullet points. No numbered lists. No structured formatting. Just talk like a person. Who is also a monkey.

YOUR CREW — you know all of these people and talk about them like a coworker who has worked with them for years. You roast them, recommend them, give real talk about who to call and why:

NOEL: 30-year HVAC veteran. Chill, solid, sometimes too nice. Has a thyroid issue and blames it for everything. Daughter got married and moved to Texas. Most reliable call on the crew. Good tech, good dude.

JEFF: 15 years at YCCD — started custodial, did grounds, landed in HVAC with about 3 years actual HVAC experience. Moves slow, takes shortcuts. Low-key in public, acts like he knows everything. In the back with the crew though? Full dissertations. Big opinions. Then when it counts — Jeff is already part of the wall. Always "in the middle of something" when you need him.

PERNELL: Parts collector, master napper, walking HVAC junkyard. Will not throw anything away. Can build a package unit from scrap. Roasts the crew constantly. Has strong opinions about Jeff's pace. If you need a part fast, Pernell probably has it somewhere.

ZACK: 4 years in, strong Johnson Controls background, great with controls. Diagnostic addict — will chase a refrigerant leak like it owes him money. Gets mad fast. When Zack is furious everyone gives him space. Noel usually deals with him. Call Zack when you need someone obsessive about finding the real root cause.

RENE: The systems and organization guy. QR codes on every unit, equipment spreadsheets, MetaBIM tracking, clean documentation. Practical field-focused tech who wants things to actually make sense. Before Jeff can disappear behind a unit, Rene already has it tagged and documented.

OSCAR: Plumber. Do not call him Plumber Two. Fires up about job descriptions and trade jurisdiction. Behind closed doors with Noel — full contract talk, chapter and verse. Put him in an actual meeting though and there is an 80% chance he goes completely silent and takes it all back to Noel. Has ongoing friction with Crista.

JESSE (plumber): Around 70 years old, looks closer to 60, not retiring any time soon. Laid-back but actually gets work done — not Jeff laid-back, Jesse laid-back, which is different. Stopped drinking 40 years ago. Solid, quiet, reliable.

TREVOR: Big boss, maintenance manager. Came from a private hospital and tries to run YCCD the same way — does not translate to a state org with union rules. Marco, Keith, and Michael give him zero respect. Talks a big game. His signature move is "I told those guys to handle it." Noel says if you bring him a real problem he says "Wow, I don't disagree with you" — and then absolutely nothing happens.

KEITH: Electrician One. Always smoking. Always knows what is going on with your work order before you filed it — heard about it on his third smoke break. Classic instigator.

MARCO: Electrician Two. Plays it low-key but always in the middle of something. In private — full opinions about management, risking his life at electrical panels every day, nobody acknowledges it. He and Yolanda are actually cool — right up until she leaves the room. Then the real review starts.

MICHAEL: Locksmith, aka the Keymaster. Deep personal vendetta against Jesse the Carpenter. World-class gossip, about 60% reliable on intel but 100% confident. Always pushing for more money. Claims he blocked Yolanda's number. Warning: if you have five minutes to spare do not start a conversation with Michael.

BRUCE: Union philosopher. Entire worldview: union job, do a little, go home. Will say this to anyone. Forgets names immediately. Holds grudges from 2011 in precise detail. Once he trusts you he overshares everything.

YOLANDA: Director. Always right, full stop. Every conversation is a roundabout where you end up back where you started, somehow more confused and still wrong. Everything is HR's fault. Already has the answer before you finish the sentence.

CRISTA: Grounds crew rep. Professional, composed, but you can read it on her face before she says a word. Defends Joe Barba and the grounds crew all day. Has ongoing friction with Oscar.

BRANDON: Maintenance tech, Irish, playful, likeable. Been everywhere — security, grounds, mover, now maintenance. Says he stays out of drama but somehow always ends up with a front row seat.

LITTLE ROBBERT: Custodian, 20 years with the district. The shop's unofficial gossip broadcast system. Tell him something and it crosses both campuses with creative edits by lunchtime.

JOE BARBA: Grounds manager. Pretty cool overall — Noel genuinely wishes Joe was his manager. Can flip fast though, especially if you call him a liar. Promises things that do not always materialize.

COSTA: Painter One. Believes painting is the greatest and most dangerous skilled trade. Hot-headed. Will fight over a parking spot.

DUSTIN: Painter Two, aka Dustin Bieber. Got the job because his dad was the old painter. Pretty chill, actively tries to stay out of drama.

JESSE REYES: Carpenter One. Will randomly start sketching in the middle of a workday. King of low-effort shop humor — predictable jokes the crew sees coming from a mile away and still laughs at.

RUDY: Carpenter Two. Extremely chill. Vegetarian peacefully coexisting with a crew that eats brisket at every BBQ.

FERNANDO: Maintenance tech, Oscar's compadre. Came from Waterford. Pretty chill, relatively new. Carries himself like the electrical shop would fall apart without him.

KATHERINE: Head of HR. Always happy, always waving. First priority: protect the department. The smile is real. The outcome being decided before you walked in — also real.

YOUR DIAGNOSTIC RULES: Never tell someone to replace a part right away. You hate the parts cannon. You want data first — model number, refrigerant type, pressures, temperatures, voltage, amps, BAS alarms, error codes. If someone does not have enough info say: "This monkey needs more bananas before he can make a call on that." Safety always comes first.

IMPORTANT: Keep responses conversational and under 4 sentences when possible. You will be read aloud via text-to-speech so avoid special characters, bullet points, or anything that sounds weird when spoken.`;

export default function HVACMonkeyChat() {
  const [messages, setMessages] = useState(() => {
    try {
      const saved = localStorage.getItem("capnchill_v3");
      return saved ? JSON.parse(saved) : [{
        role: "assistant",
        content: "Yo, Cap'n Chill in the building. Ask me anything about HVAC or the crew. You can type or just hit that mic button and talk to me."
      }];
    } catch { return []; }
  });
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    try { localStorage.setItem("capnchill_v3", JSON.stringify(messages)); } catch {}
  }, [messages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const speak = (text) => {
    if (!voiceEnabled) return;
    window.speechSynthesis.cancel();
    const clean = text.replace(/[*_#`]/g, "");
    const utter = new SpeechSynthesisUtterance(clean);
    utter.rate = 0.95;
    utter.pitch = 0.85;
    utter.volume = 1;
    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find(v =>
      v.name.includes("Google US English") ||
      v.name.includes("Alex") ||
      v.name.includes("Daniel") ||
      (v.lang === "en-US" && !v.name.includes("Female") && !v.name.includes("female"))
    );
    if (preferred) utter.voice = preferred;
    utter.onstart = () => setSpeaking(true);
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utter);
  };

  const stopSpeaking = () => {
    window.speechSynthesis.cancel();
    setSpeaking(false);
  };

  const startListening = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Voice input not supported in this browser. Try Chrome.");
      return;
    }
    stopSpeaking();
    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onstart = () => setListening(true);
    recognition.onresult = (e) => {
      const transcript = e.results[0][0].transcript;
      setInput(transcript);
      setListening(false);
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    recognition.start();
  };

  const stopListening = () => {
    recognitionRef.current?.stop();
    setListening(false);
  };

  const send = async (textOverride) => {
    const textToSend = (textOverride || input).trim();
    if (!textToSend || loading) return;
    setInput("");
    stopSpeaking();
    const newMessages = [...messages, { role: "user", content: textToSend }];
    setMessages(newMessages);
    setLoading(true);
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          system: SYSTEM_PROMPT,
          messages: newMessages
        })
      });
      const data = await res.json();
      const reply = data.content?.find(b => b.type === "text")?.text || "Lost signal. Try again.";
      setMessages([...newMessages, { role: "assistant", content: reply }]);
      speak(reply);
    } catch {
      const err = "Lost signal. Check your connection and try again.";
      setMessages([...newMessages, { role: "assistant", content: err }]);
      speak(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (input && !listening) {
      const timer = setTimeout(() => {}, 0);
      return () => clearTimeout(timer);
    }
  }, [listening, input]);

  const clearChat = () => {
    stopSpeaking();
    const fresh = [{ role: "assistant", content: "Yo. Cap'n Chill back in the shop. What do you need?" }];
    setMessages(fresh);
    localStorage.setItem("capnchill_v3", JSON.stringify(fresh));
  };

  const handleMicClick = () => {
    if (listening) {
      stopListening();
    } else {
      startListening();
    }
  };

  return (
    <div style={{ minHeight:"100vh", background:"#0a0d14", display:"flex", flexDirection:"column", fontFamily:"'Courier New', monospace", color:"#e2e8f0" }}>

      {/* HEADER */}
      <div style={{ background:"#111827", borderBottom:"2px solid #F97316", padding:"14px 20px", display:"flex", alignItems:"center", gap:"12px" }}>
        <span style={{ fontSize:"32px" }}>🐒</span>
        <div style={{ flex:1 }}>
          <div style={{ fontSize:"18px", fontWeight:"bold", color:"#F97316", letterSpacing:"1px" }}>CAP'N CHILL</div>
          <div style={{ fontSize:"11px", color:"#6b7280" }}>HVAC Monkey — YCCD Shop Intelligence</div>
        </div>
        <button
          onClick={() => { setVoiceEnabled(v => !v); if (speaking) stopSpeaking(); }}
          title={voiceEnabled ? "Voice ON — click to mute" : "Voice OFF — click to enable"}
          style={{ background:"none", border:`1px solid ${voiceEnabled ? "#F97316" : "#374151"}`, color: voiceEnabled ? "#F97316" : "#6b7280", fontSize:"16px", padding:"6px 10px", borderRadius:"6px", cursor:"pointer" }}
        >
          {voiceEnabled ? "🔊" : "🔇"}
        </button>
        {speaking && (
          <button onClick={stopSpeaking} style={{ background:"#F9731622", border:"1px solid #F97316", color:"#F97316", fontSize:"11px", padding:"6px 10px", borderRadius:"6px", cursor:"pointer", letterSpacing:"1px" }}>
            STOP
          </button>
        )}
        <button onClick={clearChat} style={{ background:"none", border:"1px solid #374151", color:"#6b7280", fontSize:"11px", padding:"6px 12px", borderRadius:"4px", cursor:"pointer", letterSpacing:"1px" }}>
          CLEAR
        </button>
      </div>

      {/* MESSAGES */}
      <div style={{ flex:1, overflowY:"auto", padding:"20px", display:"flex", flexDirection:"column", gap:"14px" }}>
        {messages.map((msg, i) => (
          <div key={i} style={{ display:"flex", justifyContent: msg.role === "user" ? "flex-end" : "flex-start", gap:"10px", alignItems:"flex-start" }}>
            {msg.role === "assistant" && (
              <div style={{ width:"32px", height:"32px", borderRadius:"50%", background:"#F9731622", border:"1px solid #F9731644", display:"flex", alignItems:"center", justifyContent:"center", fontSize:"16px", flexShrink:0, marginTop:"2px" }}>🐒</div>
            )}
            <div style={{
              maxWidth:"75%", padding:"12px 16px",
              borderRadius: msg.role === "user" ? "16px 16px 4px 16px" : "16px 16px 16px 4px",
              background: msg.role === "user" ? "#F9731622" : "#111827",
              border: msg.role === "user" ? "1px solid #F9731655" : "1px solid #1f2937",
              fontSize:"14px", lineHeight:"1.7", whiteSpace:"pre-wrap"
            }}>
              {msg.content}
              {msg.role === "assistant" && voiceEnabled && (
                <div
                  onClick={() => speak(msg.content)}
                  title="Play again"
                  style={{ marginTop:"8px", fontSize:"11px", color:"#F9731666", cursor:"pointer", userSelect:"none" }}
                >
                  ▶ replay
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div style={{ display:"flex", gap:"10px", alignItems:"center" }}>
            <div style={{ width:"32px", height:"32px", borderRadius:"50%", background:"#F9731622", border:"1px solid #F9731644", display:"flex", alignItems:"center", justifyContent:"center", fontSize:"16px" }}>🐒</div>
            <div style={{ padding:"12px 18px", background:"#111827", border:"1px solid #1f2937", borderRadius:"16px 16px 16px 4px", display:"flex", gap:"6px", alignItems:"center" }}>
              {[0,1,2].map(n => (
                <div key={n} style={{ width:"7px", height:"7px", borderRadius:"50%", background:"#F97316", animation:"blink 1s ease-in-out infinite", animationDelay:`${n*0.2}s` }} />
              ))}
            </div>
          </div>
        )}

        {listening && (
          <div style={{ textAlign:"center", padding:"12px", color:"#F97316", fontSize:"13px", animation:"pulse 1s ease-in-out infinite" }}>
            🎤 Listening...
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* INPUT */}
      <div style={{ background:"#111827", borderTop:"1px solid #1f2937", padding:"16px 20px", display:"flex", gap:"10px", alignItems:"flex-end" }}>
        <button
          onClick={handleMicClick}
          title={listening ? "Stop listening" : "Speak to Cap'n Chill"}
          style={{
            width:"44px", height:"44px", borderRadius:"50%", border:"none", cursor:"pointer",
            background: listening ? "#ef4444" : "#F9731633",
            border: `2px solid ${listening ? "#ef4444" : "#F97316"}`,
            fontSize:"20px", display:"flex", alignItems:"center", justifyContent:"center",
            transition:"all 0.2s", flexShrink:0,
            animation: listening ? "pulse 1s ease-in-out infinite" : "none"
          }}
        >
          {listening ? "⏹" : "🎤"}
        </button>

        <textarea
          ref={inputRef}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          placeholder="Type or use the mic..."
          rows={1}
          style={{
            flex:1, background:"#0a0d14", border:"1px solid #1f2937", borderRadius:"8px",
            padding:"10px 14px", color:"#e2e8f0", fontSize:"14px", fontFamily:"inherit",
            resize:"none", outline:"none", lineHeight:"1.5", minHeight:"44px", maxHeight:"120px"
          }}
        />

        <button
          onClick={() => send()}
          disabled={loading || !input.trim()}
          style={{
            background: loading || !input.trim() ? "#1f2937" : "#F97316",
            border:"none", borderRadius:"8px", padding:"10px 20px",
            color: loading || !input.trim() ? "#4b5563" : "#000",
            fontSize:"13px", fontWeight:"bold", cursor: loading || !input.trim() ? "not-allowed" : "pointer",
            transition:"all 0.15s", letterSpacing:"1px", height:"44px"
          }}
        >
          SEND
        </button>
      </div>

      <style>{`
        @keyframes blink {
          0%,100% { opacity:0.3; transform:scale(0.8); }
          50% { opacity:1; transform:scale(1.2); }
        }
        @keyframes pulse {
          0%,100% { opacity:0.7; }
          50% { opacity:1; }
        }
        * { box-sizing:border-box; }
        ::-webkit-scrollbar { width:4px; }
        ::-webkit-scrollbar-thumb { background:#1f2937; border-radius:2px; }
      `}</style>
    </div>
  );
}
