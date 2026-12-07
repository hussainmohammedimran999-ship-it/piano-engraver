import React, { useMemo, useState } from "react";

type RibbonTab = "Home" | "Note Input" | "Notations" | "Layout" | "View" | "Playback";

interface LayoutConfig {
  scalePct: number;
  pageView: boolean;
  showGuides: boolean;
}

const DURATIONS = ["Whole", "Half", "Quarter", "Eighth", "Sixteenth"] as const;
const ACCIDENTALS = ["#", "b", "\u266e", "##", "bb"] as const;
const ARTICULATIONS = ["Staccato", "Accent", "Tenuto", "Marcato", "Fermata"] as const;
const TOTAL_BARS = 16;

export default function App() {
  const [activeTab, setActiveTab] = useState<RibbonTab>("Home");
  const [activeMeasure, setActiveMeasure] = useState<number>(0);
  const [rangeStartBar, setRangeStartBar] = useState<number>(0);
  const [goBarInput, setGoBarInput] = useState<string>("1");

  const [showNoteLabels, setShowNoteLabels] = useState<boolean>(true);
  const [activeStaff, setActiveStaff] = useState<number>(0);
  const [compactToolbar, setCompactToolbar] = useState<boolean>(false);
  const [layoutConfig, setLayoutConfig] = useState<LayoutConfig>({
    scalePct: 100,
    pageView: true,
    showGuides: true,
  });

  const [showKeypad, setShowKeypad] = useState<boolean>(true);
  const [showInspector, setShowInspector] = useState<boolean>(true);
  const [selectedDuration, setSelectedDuration] = useState<string>("Quarter");
  const [selectedAccidental, setSelectedAccidental] = useState<string>("\u266e");
  const [selectedArticulation, setSelectedArticulation] = useState<string>("Tenuto");
  const [tempoBpm, setTempoBpm] = useState<number>(96);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const clampedScale = Math.min(160, Math.max(50, layoutConfig.scalePct));
  const currentBarNumber = activeMeasure + 1;
  const bars = useMemo(() => Array.from({ length: TOTAL_BARS }, (_, i) => i), []);

  const jumpToBar = (zeroBasedIndex: number) => {
    const nextIdx = Math.max(0, Math.min(TOTAL_BARS - 1, zeroBasedIndex));
    setActiveMeasure(nextIdx);
    setRangeStartBar(nextIdx);
    setGoBarInput(String(nextIdx + 1));
  };

  const adjustZoom = (delta: number) => {
    setLayoutConfig((prev) => ({
      ...prev,
      scalePct: Math.min(160, Math.max(50, prev.scalePct + delta)),
    }));
  };

  const resetZoom = () => {
    setLayoutConfig((prev) => ({ ...prev, scalePct: 100 }));
  };

  const resetView = () => {
    setShowNoteLabels(true);
    setActiveStaff(0);
    setCompactToolbar(false);
    setLayoutConfig((prev) => ({ ...prev, scalePct: 100, pageView: true, showGuides: true }));
  };

  const handleGoBarSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(goBarInput, 10);
    if (!Number.isNaN(parsed)) jumpToBar(parsed - 1);
  };

  const tabs: RibbonTab[] = ["Home", "Note Input", "Notations", "Layout", "View", "Playback"];

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh", background: "#eef2f6", color: "#0f172a", fontFamily: "system-ui, sans-serif" }}>
      <header style={{ background: "#f8fafc", borderBottom: "1px solid #cbd5e1" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "6px 12px 0", borderBottom: "1px solid #e2e8f0" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "4px", flexWrap: "wrap" }}>
            <span style={{ fontWeight: 800, fontSize: "12px", padding: "4px 10px", marginRight: "8px", borderRadius: "4px", background: "#1e3a8a", color: "#fff" }}>
              Piano Engraver
            </span>
            {tabs.map((tab) => {
              const active = activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  style={{
                    padding: "6px 12px",
                    border: "1px solid",
                    borderColor: active ? "#cbd5e1 #cbd5e1 #ffffff" : "transparent",
                    borderTopLeftRadius: "5px",
                    borderTopRightRadius: "5px",
                    background: active ? "#ffffff" : "transparent",
                    color: active ? "#0f172a" : "#475569",
                    fontWeight: active ? 700 : 500,
                    fontSize: "12px",
                    cursor: "pointer",
                  }}
                >
                  {tab}
                </button>
              );
            })}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", paddingBottom: "4px" }}>
            <button type="button" onClick={() => setIsPlaying((p) => !p)} style={{ padding: "3px 10px", borderRadius: "4px", border: "1px solid #1d4ed8", background: "#2563eb", color: "#fff", fontWeight: 700, fontSize: "11px" }}>
              {isPlaying ? "Stop" : "Play"}
            </button>
            <span style={{ fontSize: "11px", color: "#475569", fontWeight: 600 }}>{tempoBpm} BPM</span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "stretch", gap: "12px", padding: compactToolbar ? "6px 12px" : "8px 12px", background: "#fff", overflowX: "auto" }}>
          <section aria-label="Bar Navigation" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", paddingRight: "12px", borderRight: "1px solid #cbd5e1" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
              <button type="button" onClick={() => jumpToBar(activeMeasure - 1)} style={{ padding: "2px 7px", borderRadius: "4px", border: "1px solid #94a3b8", background: "#fff", fontWeight: 700, fontSize: "11px" }}>Prev Bar</button>
              <button type="button" onClick={() => jumpToBar(activeMeasure + 1)} style={{ padding: "2px 7px", borderRadius: "4px", border: "1px solid #94a3b8", background: "#fff", fontWeight: 700, fontSize: "11px" }}>Next Bar</button>
              <button type="button" onClick={() => { setActiveMeasure(0); setRangeStartBar(0); setGoBarInput("1"); }} style={{ padding: "2px 7px", borderRadius: "4px", border: "1px solid #94a3b8", background: "#fff", fontWeight: 700, fontSize: "11px" }}>Bar 1</button>
              <button type="button" onClick={() => { const last = TOTAL_BARS - 1; setActiveMeasure(last); setRangeStartBar(last); setGoBarInput(String(TOTAL_BARS)); }} style={{ padding: "2px 7px", borderRadius: "4px", border: "1px solid #94a3b8", background: "#fff", fontWeight: 700, fontSize: "11px" }}>Last Bar</button>
              <form onSubmit={handleGoBarSubmit} style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <input aria-label="Go Bar" value={goBarInput} onChange={(e) => setGoBarInput(e.target.value)} style={{ width: "40px", padding: "2px 5px", borderRadius: "4px", border: "1px solid #94a3b8", fontSize: "11px" }} />
                <button type="submit" style={{ padding: "2px 7px", borderRadius: "4px", border: "1px solid #94a3b8", background: "#f1f5f9", fontWeight: 700, fontSize: "11px" }}>Go Bar</button>
              </form>
            </div>
            <div style={{ fontSize: "10px", color: "#64748b", fontWeight: 600, marginTop: "4px" }}>Navigation \u00b7 Bar {currentBarNumber}/{TOTAL_BARS}</div>
          </section>

          <section aria-label="Score Zoom and View" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", paddingRight: "12px", borderRight: "1px solid #cbd5e1" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
              <button type="button" onClick={() => adjustZoom(-10)} style={{ padding: "2px 7px", borderRadius: "4px", border: "1px solid #94a3b8", background: "#fff", fontWeight: 700, fontSize: "11px" }}>\u221210%</button>
              <button type="button" onClick={() => adjustZoom(10)} style={{ padding: "2px 7px", borderRadius: "4px", border: "1px solid #94a3b8", background: "#fff", fontWeight: 700, fontSize: "11px" }}>+10%</button>
              <button type="button" onClick={resetZoom} style={{ padding: "2px 7px", borderRadius: "4px", border: "1px solid #94a3b8", background: "#fff", fontWeight: 700, fontSize: "11px" }}>100%</button>
              <button type="button" onClick={resetView} style={{ padding: "2px 8px", borderRadius: "4px", border: "1px solid #2563eb", background: "#eff6ff", color: "#1d4ed8", fontWeight: 700, fontSize: "11px" }}>Reset View</button>
            </div>
            <div style={{ fontSize: "10px", color: "#64748b", fontWeight: 600, marginTop: "4px" }}>Score Zoom ({clampedScale}%) \u00b7 {activeTab}</div>
          </section>

          <section aria-label="Panels and Display" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
              <button type="button" onClick={() => setShowKeypad((k) => !k)} style={{ padding: "2px 7px", borderRadius: "4px", border: "1px solid #94a3b8", background: showKeypad ? "#dbeafe" : "#fff", fontWeight: 700, fontSize: "11px" }}>Keypad</button>
              <button type="button" onClick={() => setShowInspector((v) => !v)} style={{ padding: "2px 7px", borderRadius: "4px", border: "1px solid #94a3b8", background: showInspector ? "#dbeafe" : "#fff", fontWeight: 700, fontSize: "11px" }}>Inspector</button>
              <button type="button" onClick={() => setShowNoteLabels((n) => !n)} style={{ padding: "2px 7px", borderRadius: "4px", border: "1px solid #94a3b8", background: showNoteLabels ? "#dbeafe" : "#fff", fontWeight: 700, fontSize: "11px" }}>Note Labels</button>
              <button type="button" onClick={() => setCompactToolbar((c) => !c)} style={{ padding: "2px 7px", borderRadius: "4px", border: "1px solid #94a3b8", background: compactToolbar ? "#dbeafe" : "#fff", fontWeight: 700, fontSize: "11px" }}>Compact Ribbon</button>
            </div>
            <div style={{ fontSize: "10px", color: "#64748b", fontWeight: 600, marginTop: "4px" }}>Panels & Markings \u00b7 Staff {activeStaff === 0 ? "Treble" : "Bass"}</div>
          </section>
        </div>
      </header>

      <main style={{ display: "flex", flex: 1, gap: "12px", padding: "12px", alignItems: "flex-start" }}>
        {showKeypad && (
          <aside aria-label="Keypad" style={{ width: "205px", flexShrink: 0, background: "#fff", border: "1px solid #cbd5e1", borderRadius: "6px", padding: "10px" }}>
            <div style={{ fontWeight: 700, fontSize: "12px", marginBottom: "8px" }}>Keypad</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4px", marginBottom: "8px" }}>
              {DURATIONS.map((d) => (
                <button key={d} type="button" onClick={() => setSelectedDuration(d)} style={{ padding: "4px 6px", fontSize: "11px", borderRadius: "4px", border: "1px solid #cbd5e1", background: selectedDuration === d ? "#1d4ed8" : "#f8fafc", color: selectedDuration === d ? "#fff" : "#0f172a", fontWeight: 600 }}>{d}</button>
              ))}
            </div>
            <div style={{ display: "flex", gap: "4px", marginBottom: "8px", flexWrap: "wrap" }}>
              {ACCIDENTALS.map((acc) => (
                <button key={acc} type="button" onClick={() => setSelectedAccidental(acc)} style={{ padding: "3px 7px", fontSize: "11px", borderRadius: "4px", border: "1px solid #cbd5e1", background: selectedAccidental === acc ? "#1d4ed8" : "#f8fafc", color: selectedAccidental === acc ? "#fff" : "#0f172a", fontWeight: 700 }}>{acc}</button>
              ))}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              {ARTICULATIONS.map((art) => (
                <button key={art} type="button" onClick={() => setSelectedArticulation(art)} style={{ padding: "4px 6px", fontSize: "11px", textAlign: "left", borderRadius: "4px", border: "1px solid #cbd5e1", background: selectedArticulation === art ? "#dbeafe" : "#f8fafc", fontWeight: selectedArticulation === art ? 700 : 500 }}>{art}</button>
              ))}
            </div>
          </aside>
        )}

        <section aria-label="Score Canvas" style={{ flex: 1, background: "#e2e8f0", borderRadius: "6px", padding: "16px", overflow: "auto", display: "flex", justifyContent: "center" }}>
          <div style={{ width: "100%", maxWidth: "860px", background: "#fff", border: "1px solid #cbd5e1", borderRadius: "4px", padding: "20px", transform: `scale(${clampedScale / 100})`, transformOrigin: "top center" }}>
            <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #e2e8f0", paddingBottom: "8px", marginBottom: "14px" }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: "16px" }}>Piano Etude No. 1</div>
                <div style={{ fontSize: "11px", color: "#64748b" }}>Range Start: Bar {rangeStartBar + 1} \u00b7 Active Bar: {currentBarNumber}</div>
              </div>
              <div style={{ fontSize: "11px", color: "#475569", fontWeight: 600 }}>{selectedDuration} \u00b7 {selectedAccidental} \u00b7 {selectedArticulation}</div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(140px, 1fr))", gap: "10px" }}>
              {bars.map((barIdx) => {
                const isSelected = barIdx === activeMeasure;
                return (
                  <button key={barIdx} type="button" onClick={() => jumpToBar(barIdx)} style={{ textAlign: "left", padding: "10px", borderRadius: "4px", border: isSelected ? "2px solid #2563eb" : "1px solid #cbd5e1", background: isSelected ? "#eff6ff" : "#fff" }}>
                    <div style={{ fontSize: "10px", fontWeight: 700, color: "#475569", marginBottom: "6px" }}>Bar {barIdx + 1}</div>
                    {[0, 1].map((staffIdx) => (
                      <div key={staffIdx} style={{ padding: "4px 6px", marginBottom: staffIdx === 0 ? "4px" : 0, borderRadius: "3px", background: activeStaff === staffIdx && isSelected ? "#dbeafe" : "#f8fafc", border: "1px solid #e2e8f0", fontSize: "11px" }}>
                        {staffIdx === 0 ? "RH" : "LH"}{showNoteLabels ? ` \u00b7 C4 ${selectedDuration[0]}` : ""}
                      </div>
                    ))}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {showInspector && (
          <aside aria-label="Inspector" style={{ width: "215px", flexShrink: 0, background: "#fff", border: "1px solid #cbd5e1", borderRadius: "6px", padding: "10px" }}>
            <div style={{ fontWeight: 700, fontSize: "12px", marginBottom: "8px" }}>Inspector</div>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "11px" }}>
              <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>Active Staff</span>
                <select value={activeStaff} onChange={(e) => setActiveStaff(Number(e.target.value))} style={{ padding: "2px 4px", fontSize: "11px" }}>
                  <option value={0}>Treble (RH)</option>
                  <option value={1}>Bass (LH)</option>
                </select>
              </label>
              <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>Tempo (BPM)</span>
                <input type="number" min={40} max={240} value={tempoBpm} onChange={(e) => setTempoBpm(Number(e.target.value) || 96)} style={{ width: "58px", padding: "2px 4px", fontSize: "11px" }} />
              </label>
              <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>Layout Guides</span>
                <input type="checkbox" checked={layoutConfig.showGuides} onChange={(e) => setLayoutConfig((prev) => ({ ...prev, showGuides: e.target.checked }))} />
              </label>
            </div>
          </aside>
        )}
      </main>

      <footer style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 12px", background: "#f8fafc", borderTop: "1px solid #cbd5e1", fontSize: "11px", color: "#475569" }}>
        <div>Bar {currentBarNumber}/{TOTAL_BARS} \u00b7 {activeTab} \u00b7 {activeStaff === 0 ? "Treble Staff" : "Bass Staff"}</div>
        <div>Score Scale: {clampedScale}%</div>
      </footer>
    </div>
  );
}
