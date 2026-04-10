import { useState, useRef, useEffect } from "react"
import { Play, Loader2, Search, FileText, MessageSquare, Zap, Square, MapPin, Building2, Users } from "lucide-react"

const LOG_STYLE = {
  success: { color: "oklch(0.70 0.20 145)", icon: "✓" },
  error:   { color: "oklch(0.65 0.22 27)",  icon: "✗" },
  warn:    { color: "oklch(0.75 0.18 80)",  icon: "⚠" },
  skip:    { color: "oklch(0.55 0.03 260)", icon: "⊘" },
  page:    { color: "oklch(0.68 0.15 280)", icon: "◈" },
  connect: { color: "oklch(0.70 0.15 220)", icon: "→" },
  done:    { color: "oklch(0.72 0.18 300)", icon: "★" },
  info:    { color: "oklch(0.55 0.03 260)", icon: "·" },
}

function Field({ label, icon, children }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
      <label style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "12px", fontWeight: 500, color: "oklch(0.75 0.02 260)" }}>
        {icon} {label}
      </label>
      {children}
    </div>
  )
}

function StyledInput({ disabled, ...props }) {
  const [focused, setFocused] = useState(false)
  return (
    <input
      {...props}
      disabled={disabled}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{
        width: "100%", padding: "9px 12px", borderRadius: "10px",
        background: "oklch(0.24 0.03 260)",
        border: `1px solid ${focused ? "oklch(0.60 0.18 260)" : "oklch(0.28 0.035 260)"}`,
        color: "oklch(0.95 0.01 260)", fontSize: "14px", outline: "none",
        boxSizing: "border-box", fontFamily: "inherit",
        boxShadow: focused ? "0 0 0 3px oklch(0.55 0.16 260 / 0.2)" : "none",
        transition: "all 0.15s", opacity: disabled ? 0.5 : 1,
      }}
    />
  )
}

function StyledTextarea({ disabled, ...props }) {
  const [focused, setFocused] = useState(false)
  return (
    <textarea
      {...props}
      disabled={disabled}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{
        width: "100%", padding: "9px 12px", borderRadius: "10px",
        background: "oklch(0.24 0.03 260)",
        border: `1px solid ${focused ? "oklch(0.60 0.18 260)" : "oklch(0.28 0.035 260)"}`,
        color: "oklch(0.95 0.01 260)", fontSize: "14px", outline: "none",
        boxSizing: "border-box", fontFamily: "inherit", resize: "none",
        boxShadow: focused ? "0 0 0 3px oklch(0.55 0.16 260 / 0.2)" : "none",
        transition: "all 0.15s", opacity: disabled ? 0.5 : 1,
      }}
    />
  )
}

function ConnectionPill({ value, selected, onClick, disabled }) {
  return (
    <button
      onClick={() => !disabled && onClick(value)}
      style={{
        padding: "6px 14px", borderRadius: "20px", border: "none",
        background: selected
          ? "oklch(0.60 0.18 260)"
          : "oklch(0.24 0.03 260)",
        border: selected
          ? "1px solid oklch(0.60 0.18 260)"
          : "1px solid oklch(0.28 0.035 260)",
        color: selected ? "oklch(0.98 0 0)" : "oklch(0.65 0.03 260)",
        fontSize: "13px", fontWeight: selected ? 600 : 400,
        cursor: disabled ? "not-allowed" : "pointer",
        fontFamily: "inherit", transition: "all 0.15s",
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {value || "Any"}
    </button>
  )
}

export default function App() {
  const [keywords,   setKeywords]   = useState("Asana")
  const [pages,      setPages]      = useState("1")
  const [message,    setMessage]    = useState("Hi, how are you doing?")
  const [connection, setConnection] = useState("")      // '', '1st', '2nd', '3rd+'
  const [location,   setLocation]   = useState("United States")
  const [company,    setCompany]    = useState("Asana") // auto-set from first keyword word
  const [running,    setRunning]    = useState(false)
  const [logs,       setLogs]       = useState([])
  const [stats,      setStats]      = useState({ sent: 0, skipped: 0, errors: 0 })
  const logsEndRef = useRef(null)
  const esRef      = useRef(null)
  const maxChars   = 300

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [logs])

  const addLog = (type, text) => {
    setLogs(prev => [...prev, { type, text, time: new Date().toLocaleTimeString() }])
    if (type === "success") setStats(s => ({ ...s, sent: s.sent + 1 }))
    if (type === "error")   setStats(s => ({ ...s, errors: s.errors + 1 }))
    if (type === "skip")    setStats(s => ({ ...s, skipped: s.skipped + 1 }))
  }

  const handleStart = () => {
    if (!keywords.trim() || !message.trim()) return
    setLogs([])
    setStats({ sent: 0, skipped: 0, errors: 0 })
    setRunning(true)
    const params = new URLSearchParams({ pages, message, keywords, connection, location, company })
    const es = new EventSource(`http://localhost:3001/api/run?${params}`)
    esRef.current = es
    es.onmessage = (e) => {
      const { type, text } = JSON.parse(e.data)
      addLog(type, text)
      if (type === "done") { setRunning(false); es.close() }
    }
    es.onerror = () => {
      addLog("error", "Cannot connect to server on port 3001. Is it running?")
      setRunning(false); es.close()
    }
  }

  const handleStop = async () => {
    esRef.current?.close()
    await fetch("http://localhost:3001/api/stop", { method: "POST" }).catch(() => {})
    addLog("warn", "Stopped by user.")
    setRunning(false)
  }

  const divider = (label) => (
    <div style={{ display: "flex", alignItems: "center", gap: "10px", margin: "4px 0" }}>
      <div style={{ flex: 1, height: "1px", background: "oklch(0.28 0.035 260 / 0.5)" }} />
      <span style={{ fontSize: "10px", fontWeight: 600, letterSpacing: "0.1em", textTransform: "uppercase", color: "oklch(0.45 0.03 260)" }}>{label}</span>
      <div style={{ flex: 1, height: "1px", background: "oklch(0.28 0.035 260 / 0.5)" }} />
    </div>
  )

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        body { background: oklch(0.16 0.02 260); color: oklch(0.95 0.01 260); font-family: 'Geist', system-ui, sans-serif; min-height: 100vh; display: flex; align-items: flex-start; justify-content: center; padding: 24px 16px; }
        input::placeholder, textarea::placeholder { color: oklch(0.40 0.02 260); }
        ::-webkit-scrollbar { width: 5px; } ::-webkit-scrollbar-track { background: transparent; } ::-webkit-scrollbar-thumb { background: oklch(0.30 0.03 260); border-radius: 10px; }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.3; } }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(3px); } to { opacity: 1; } }
      `}</style>

      <div style={{ width: "100%", maxWidth: "520px" }}>
        <div style={{
          borderRadius: "16px",
          border: "1px solid oklch(0.28 0.035 260 / 0.5)",
          background: "oklch(0.20 0.025 260)",
          overflow: "hidden",
        }}>
          <div style={{ padding: "28px 28px 24px", display: "flex", flexDirection: "column", gap: "20px" }}>

            {/* Header */}
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "14px", textAlign: "center" }}>
              <div style={{
                width: "58px", height: "58px", borderRadius: "15px",
                border: "1px solid oklch(0.60 0.18 260 / 0.25)",
                background: "oklch(0.60 0.18 260 / 0.1)",
                display: "flex", alignItems: "center", justifyContent: "center",
              }}>
                <Zap size={26} color="oklch(0.60 0.18 260)" />
              </div>
              <div>
                <h1 style={{ fontSize: "20px", fontWeight: 700, letterSpacing: "-0.02em", marginBottom: "5px" }}>
                  LinkedIn Connect Automation
                </h1>
                <p style={{ fontSize: "13px", color: "oklch(0.55 0.03 260)", lineHeight: 1.5 }}>
                  Search people, send connection requests with a personal note
                </p>
              </div>
            </div>

            {/* ── Search section ── */}
            {divider("Search")}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <Field label="Keywords" icon={<Search size={11} color="oklch(0.50 0.03 260)" />}>
                <StyledInput value={keywords} onChange={e => {
                    setKeywords(e.target.value);
                    const firstWord = e.target.value.trim().split(/\s+/)[0];
                    if (firstWord) setCompany(firstWord);
                  }} placeholder="e.g. Asana" disabled={running} />
              </Field>
              <Field label="Pages" icon={<FileText size={11} color="oklch(0.50 0.03 260)" />}>
                <StyledInput type="number" value={pages} min={1} max={100} onChange={e => setPages(e.target.value)} placeholder="1" disabled={running} />
              </Field>
            </div>

            {/* ── Filters section ── */}
            {divider("Filters")}

            {/* Connection degree pills */}
            <Field label="Connection Degree" icon={<Users size={11} color="oklch(0.50 0.03 260)" />}>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                {["", "1st", "2nd", "3rd+"].map(v => (
                  <ConnectionPill
                    key={v}
                    value={v === "" ? "Any" : v}
                    selected={connection === v}
                    onClick={() => setConnection(v === "Any" ? "" : v)}
                    disabled={running}
                  />
                ))}
              </div>
            </Field>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <Field label="Location" icon={<MapPin size={11} color="oklch(0.50 0.03 260)" />}>
                <StyledInput
                  value={location}
                  onChange={e => setLocation(e.target.value)}
                  placeholder="e.g. San Francisco"
                  disabled={running}
                />
              </Field>
              <Field label="Current Company" icon={<Building2 size={11} color="oklch(0.50 0.03 260)" />}>
                <StyledInput
                  value={company}
                  onChange={e => setCompany(e.target.value)}
                  placeholder="e.g. Google"
                  disabled={running}
                />
              </Field>
            </div>

            {/* ── Message section ── */}
            {divider("Message")}
            <Field label="Connection Note" icon={<MessageSquare size={11} color="oklch(0.50 0.03 260)" />}>
              <StyledTextarea
                value={message}
                onChange={e => { if (e.target.value.length <= maxChars) setMessage(e.target.value) }}
                placeholder="Write a personal note..."
                rows={3}
                disabled={running}
              />
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: "11px", color: "oklch(0.45 0.03 260)" }}>Personalize for better acceptance</span>
                <span style={{
                  fontSize: "11px", fontFamily: "'Geist Mono', monospace",
                  padding: "2px 7px", borderRadius: "5px",
                  border: `1px solid ${message.length > maxChars * 0.9 ? "oklch(0.577 0.245 27 / 0.5)" : "oklch(0.28 0.035 260)"}`,
                  color: message.length > maxChars * 0.9 ? "oklch(0.577 0.245 27)" : "oklch(0.50 0.03 260)",
                }}>{message.length}/{maxChars}</span>
              </div>
            </Field>

            {/* Buttons */}
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                onClick={handleStart}
                disabled={running || !keywords || !message}
                style={{
                  flex: 1, height: "44px", borderRadius: "10px", border: "none",
                  background: "oklch(0.60 0.18 260)",
                  color: "oklch(0.98 0 0)", fontSize: "14px", fontWeight: 600,
                  cursor: running || !keywords || !message ? "not-allowed" : "pointer",
                  opacity: !keywords || !message ? 0.4 : 1,
                  display: "flex", alignItems: "center", justifyContent: "center", gap: "8px",
                  fontFamily: "inherit", transition: "all 0.2s",
                }}
              >
                {running
                  ? <><Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} /> Running...</>
                  : <><Play size={16} /> Start Automation</>}
              </button>
              {running && (
                <button onClick={handleStop} style={{
                  width: "44px", height: "44px", borderRadius: "10px",
                  border: "1px solid oklch(0.577 0.245 27 / 0.3)",
                  background: "oklch(0.577 0.245 27 / 0.12)",
                  color: "oklch(0.65 0.22 27)", cursor: "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontFamily: "inherit",
                }}>
                  <Square size={15} />
                </button>
              )}
            </div>

            {/* Status */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "7px" }}>
              <div style={{
                width: "7px", height: "7px", borderRadius: "50%",
                background: running ? "oklch(0.70 0.20 145)" : "oklch(0.30 0.02 260)",
                animation: running ? "pulse 1.5s ease-in-out infinite" : "none",
              }} />
              <span style={{ fontSize: "12px", color: "oklch(0.50 0.03 260)" }}>
                {running ? "Automation in progress..." : "Ready to connect"}
              </span>
            </div>
          </div>

          {/* Live log */}
          {logs.length > 0 && (
            <div style={{ borderTop: "1px solid oklch(0.28 0.035 260 / 0.5)" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", borderBottom: "1px solid oklch(0.28 0.035 260 / 0.5)" }}>
                {[
                  { label: "Sent",    val: stats.sent,    color: "oklch(0.70 0.20 145)" },
                  { label: "Skipped", val: stats.skipped, color: "oklch(0.55 0.03 260)" },
                  { label: "Errors",  val: stats.errors,  color: "oklch(0.65 0.22 27)" },
                ].map(({ label, val, color }, i) => (
                  <div key={label} style={{
                    padding: "10px", textAlign: "center",
                    borderRight: i < 2 ? "1px solid oklch(0.28 0.035 260 / 0.5)" : "none",
                  }}>
                    <div style={{ fontSize: "20px", fontWeight: 700, color }}>{val}</div>
                    <div style={{ fontSize: "11px", color: "oklch(0.45 0.03 260)", marginTop: "1px" }}>{label}</div>
                  </div>
                ))}
              </div>
              <div style={{
                height: "220px", overflowY: "auto", padding: "10px 14px",
                fontFamily: "'Geist Mono', monospace", fontSize: "12px", lineHeight: "1.8",
                background: "oklch(0.16 0.02 260 / 0.6)",
              }}>
                {logs.map((log, i) => {
                  const s = LOG_STYLE[log.type] || LOG_STYLE.info
                  return (
                    <div key={i} style={{ display: "flex", gap: "10px", animation: "fadeIn 0.15s ease-out" }}>
                      <span style={{ color: "oklch(0.32 0.02 260)", minWidth: "72px", fontSize: "11px" }}>{log.time}</span>
                      <span style={{ color: s.color, minWidth: "12px" }}>{s.icon}</span>
                      <span style={{ color: s.color, wordBreak: "break-word" }}>{log.text}</span>
                    </div>
                  )
                })}
                <div ref={logsEndRef} />
              </div>
            </div>
          )}
        </div>

        <p style={{ marginTop: "14px", textAlign: "center", fontSize: "11px", color: "oklch(0.35 0.02 260)", lineHeight: 1.6 }}>
          Requires server on localhost:3001 · Credentials in .env
        </p>
      </div>
    </>
  )
}