from pathlib import Path
import shutil

path = Path("src/App.tsx")
source = path.read_text()

backup = Path("src/App.tsx.before-undo-redo.bak")
shutil.copy2(path, backup)

def replace_once(old, new, label):
    global source
    count = source.count(old)
    if count != 1:
        raise SystemExit(f"STOP: {label}: expected 1 match, found {count}. Original file is unchanged.")
    source = source.replace(old, new, 1)
    print(f"OK: {label}")

replace_once(
"""  const [score, setScore] = useState<ScoreDocument>((() => {""",
"""  const [score, setScoreState] = useState<ScoreDocument>((() => {""",
"Rename score state setter"
)

replace_once(
"""  const scoreMeasures = score.parts?.[0]?.measures ?? [];""",
"""  const scoreRef = useRef<ScoreDocument>(score);
  const pastRef = useRef<ScoreDocument[]>([]);
  const futureRef = useRef<ScoreDocument[]>([]);
  const quizModeRef = useRef(false);

  const setScore = (
    update: ScoreDocument | ((prev: ScoreDocument) => ScoreDocument)
  ) => {
    const current = scoreRef.current;
    const next = typeof update === 'function' ? update(current) : update;

    if (next === current) return;

    if (!quizModeRef.current) {
      pastRef.current.push(structuredClone(current));
      if (pastRef.current.length > 100) pastRef.current.shift();
      futureRef.current = [];
    }

    scoreRef.current = next;
    setScoreState(next);
  };

  const scoreMeasures = score.parts?.[0]?.measures ?? [];""",
"Add centralized score history"
)

replace_once(
"""      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
        ev.preventDefault();
        if (typeof handleUndo === 'function') handleUndo();
        return;
      }""",
"""      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
        ev.preventDefault();
        if (ev.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y') {
        ev.preventDefault();
        handleRedo();
        return;
      }""",
"Add keyboard Redo shortcuts"
)

replace_once(
"""  const handleToggleQuizMode = () => {
    if (!quizMode) {
      setSavedCompositionBackup(structuredClone(score));""",
"""  const handleToggleQuizMode = () => {
    if (!quizMode) {
      quizModeRef.current = true;
      setSavedCompositionBackup(structuredClone(score));""",
"Exclude quiz entry from history"
)

replace_once(
"""      if (savedCompositionBackup) {
        setScore(savedCompositionBackup);
        setSavedCompositionBackup(null);
      }
    }
  };""",
"""      if (savedCompositionBackup) {
        setScore(savedCompositionBackup);
        setSavedCompositionBackup(null);
      }
      quizModeRef.current = false;
    }
  };""",
"Restore normal history after quiz"
)

replace_once(
"""  const handleUndo = () => {
    setStatusMsg(null);
    setScore((prev) => {
      const next = structuredClone(prev);
      const events = next.parts[0].measures[0].events;

      let lastIndex = -1;
      for (let i = 0; i < events.length; i++) {
        if (events[i].staffIndex === activeStaff) {
          lastIndex = i;
        }
      }

      if (lastIndex !== -1) {
        events.splice(lastIndex, 1);
      }

      return next;
    });
  };""",
"""  const handleUndo = () => {
    const previous = pastRef.current.pop();
    if (!previous) return;

    futureRef.current.push(structuredClone(scoreRef.current));
    scoreRef.current = previous;
    setScoreState(previous);
    setStatusMsg('Undo');
  };

  const handleRedo = () => {
    const next = futureRef.current.pop();
    if (!next) return;

    pastRef.current.push(structuredClone(scoreRef.current));
    scoreRef.current = next;
    setScoreState(next);
    setStatusMsg('Redo');
  };""",
"Replace limited Undo and add Redo"
)

replace_once(
"""          <button type="button" onClick={handleUndo}
            style={{ padding: '9px 14px', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontWeight: 650 }}>
            ↶ Undo
          </button>""",
"""          <button type="button" onClick={handleUndo}
            disabled={pastRef.current.length === 0}
            style={{ padding: '9px 14px', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontWeight: 650, opacity: pastRef.current.length === 0 ? 0.45 : 1 }}>
            ↶ Undo
          </button>
          <button type="button" onClick={handleRedo}
            disabled={futureRef.current.length === 0}
            style={{ padding: '9px 14px', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontWeight: 650, opacity: futureRef.current.length === 0 ? 0.45 : 1 }}>
            ↷ Redo
          </button>""",
"Add Redo button"
)

path.write_text(source)
print("\\nSUCCESS: Undo/Redo patch applied.")
print("Backup:", backup)
