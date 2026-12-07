from pathlib import Path
from datetime import datetime
import shutil

path = Path("src/App.tsx")
source = path.read_text()

def replace_once(old, new, label):
    global source
    count = source.count(old)
    if count != 1:
        raise SystemExit(f"STOP: {label}: expected 1 match, found {count}. No source changes made.")
    source = source.replace(old, new, 1)

backup = path.with_name(
    f"App.tsx.before-score-manager-{datetime.now().strftime('%Y%m%d-%H%M%S')}.bak"
)
shutil.copy2(path, backup)

type_block = """type ScoreLibraryDocument = {
  id: string;
  title: string;
  composer: string;
  tempoBpm: number;
  measureMarkings: Record<number, { dynamic?: string; pedal?: boolean }>;
  score: ScoreDocument;
  updatedAt: string;
};

const createDocumentId = () =>
  `score-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

"""

replace_once(
    "const PITCH_CLASSES =",
    type_block + "const PITCH_CLASSES =",
    "document type"
)

state_block = """
  const [scoreDocuments, setScoreDocuments] = useState<ScoreLibraryDocument[]>(() => {
    try {
      const raw = localStorage.getItem('piano-engraver:documents:v1');
      const parsed = raw ? JSON.parse(raw) : null;
      if (Array.isArray(parsed) && parsed.length > 0 &&
          parsed.every((item: any) =>
            typeof item.id === 'string' &&
            item.score?.parts?.[0]?.measures &&
            Array.isArray(item.score.parts[0].measures)
          )) {
        return parsed;
      }
    } catch {
      // Start with the current score if the library cannot be read.
    }

    return [{
      id: createDocumentId(),
      title: scoreTitle,
      composer: scoreComposer,
      tempoBpm,
      measureMarkings: structuredClone(measureMarkings),
      score: structuredClone(score),
      updatedAt: new Date().toISOString(),
    }];
  });

  const [activeDocumentId, setActiveDocumentId] = useState(() => {
    try {
      const savedId = localStorage.getItem('piano-engraver:active-document:v1');
      return scoreDocuments.some((item) => item.id === savedId)
        ? savedId!
        : scoreDocuments[0]?.id ?? '';
    } catch {
      return scoreDocuments[0]?.id ?? '';
    }
  });

  const [showScoreManager, setShowScoreManager] = useState(false);
  const documentHydratedRef = useRef(false);

  const activeDocument =
    scoreDocuments.find((item) => item.id === activeDocumentId) ?? null;

  useEffect(() => {
    if (!documentHydratedRef.current) {
      documentHydratedRef.current = true;
      if (activeDocument) {
        scoreRef.current = activeDocument.score;
        setScoreState(activeDocument.score);
        setScoreTitle(activeDocument.title);
        setScoreComposer(activeDocument.composer);
        setTempoBpm(activeDocument.tempoBpm);
        setMeasureMarkings(activeDocument.measureMarkings ?? {});
        pastRef.current = [];
        futureRef.current = [];
      }
      return;
    }

    const saveTimer = window.setTimeout(() => {
      const updatedAt = new Date().toISOString();

      setScoreDocuments((previous) => {
        const exists = previous.some((item) => item.id === activeDocumentId);
        const currentDocument: ScoreLibraryDocument = {
          id: activeDocumentId,
          title: scoreTitle,
          composer: scoreComposer,
          tempoBpm,
          measureMarkings: structuredClone(measureMarkings),
          score: structuredClone(score),
          updatedAt,
        };

        const next = exists
          ? previous.map((item) =>
              item.id === activeDocumentId ? currentDocument : item
            )
          : [...previous, currentDocument];

        try {
          localStorage.setItem('piano-engraver:documents:v1', JSON.stringify(next));
          localStorage.setItem('piano-engraver:active-document:v1', activeDocumentId);
        } catch (error) {
          console.error('Could not save document library:', error);
          setStatusMsg('Document autosave failed. Browser storage may be full.');
        }

        return next;
      });
    }, 400);

    return () => window.clearTimeout(saveTimer);
  }, [
    score, scoreTitle, scoreComposer, tempoBpm,
    measureMarkings, activeDocumentId
  ]);

  const saveCurrentDocument = () => {
    if (!activeDocumentId) return;

    const updated: ScoreLibraryDocument = {
      id: activeDocumentId,
      title: scoreTitle,
      composer: scoreComposer,
      tempoBpm,
      measureMarkings: structuredClone(measureMarkings),
      score: structuredClone(score),
      updatedAt: new Date().toISOString(),
    };

    setScoreDocuments((previous) => {
      const exists = previous.some((item) => item.id === activeDocumentId);
      return exists
        ? previous.map((item) => item.id === activeDocumentId ? updated : item)
        : [...previous, updated];
    });
    setStatusMsg(`Saved "${scoreTitle}".`);
  };

  const openScoreDocument = (id: string) => {
    const target = scoreDocuments.find((item) => item.id === id);
    if (!target) return;

    const current: ScoreLibraryDocument = {
      id: activeDocumentId,
      title: scoreTitle,
      composer: scoreComposer,
      tempoBpm,
      measureMarkings: structuredClone(measureMarkings),
      score: structuredClone(score),
      updatedAt: new Date().toISOString(),
    };

    setScoreDocuments((previous) =>
      previous.map((item) => item.id === activeDocumentId ? current : item)
    );

    scoreRef.current = target.score;
    setScoreState(target.score);
    setScoreTitle(target.title);
    setScoreComposer(target.composer);
    setTempoBpm(target.tempoBpm);
    setMeasureMarkings(target.measureMarkings ?? {});
    setActiveDocumentId(target.id);
    setActiveMeasure(0);
    pastRef.current = [];
    futureRef.current = [];

    try {
      localStorage.setItem('piano-engraver:active-document:v1', target.id);
    } catch {
      // The active document will still open for this session.
    }

    setStatusMsg(`Opened "${target.title}".`);
  };

  const createNewScoreDocument = () => {
    const current: ScoreLibraryDocument = {
      id: activeDocumentId,
      title: scoreTitle,
      composer: scoreComposer,
      tempoBpm,
      measureMarkings: structuredClone(measureMarkings),
      score: structuredClone(score),
      updatedAt: new Date().toISOString(),
    };

    const nextScore = structuredClone(INITIAL_SCORE);
    nextScore.id = createDocumentId();
    nextScore.title = 'Untitled Composition';
    nextScore.composer = 'Composer';
    nextScore.tempoBpm = 100;
    nextScore.parts.forEach((part) => {
      part.measures.forEach((measure) => { measure.events = []; });
    });

    const newDocument: ScoreLibraryDocument = {
      id: createDocumentId(),
      title: 'Untitled Composition',
      composer: 'Composer',
      tempoBpm: 100,
      measureMarkings: {},
      score: nextScore,
      updatedAt: new Date().toISOString(),
    };

    setScoreDocuments((previous) => [
      ...previous.map((item) => item.id === activeDocumentId ? current : item),
      newDocument,
    ]);

    scoreRef.current = nextScore;
    setScoreState(nextScore);
    setScoreTitle(newDocument.title);
    setScoreComposer(newDocument.composer);
    setTempoBpm(100);
    setMeasureMarkings({});
    setActiveDocumentId(newDocument.id);
    setActiveMeasure(0);
    pastRef.current = [];
    futureRef.current = [];
    setStatusMsg('Created a new composition.');
  };

  const renameCurrentDocument = () => {
    const proposed = window.prompt('Enter the composition title:', scoreTitle);
    if (proposed === null) return;
    const nextTitle = proposed.trim();
    if (!nextTitle) {
      setStatusMsg('A composition title cannot be empty.');
      return;
    }

    setScoreTitle(nextTitle);
    setScore((previous) => ({ ...previous, title: nextTitle }));
    setScoreDocuments((previous) =>
      previous.map((item) =>
        item.id === activeDocumentId ? { ...item, title: nextTitle } : item
      )
    );
    setStatusMsg(`Renamed composition to "${nextTitle}".`);
  };

  const deleteCurrentDocument = () => {
    if (scoreDocuments.length <= 1) {
      setStatusMsg('Keep at least one composition in the library.');
      return;
    }
    if (!window.confirm(`Delete "${scoreTitle}"? This cannot be undone.`)) return;

    const remaining = scoreDocuments.filter(
      (item) => item.id !== activeDocumentId
    );
    const next = remaining[0];

    setScoreDocuments(remaining);
    scoreRef.current = next.score;
    setScoreState(next.score);
    setScoreTitle(next.title);
    setScoreComposer(next.composer);
    setTempoBpm(next.tempoBpm);
    setMeasureMarkings(next.measureMarkings ?? {});
    setActiveDocumentId(next.id);
    setActiveMeasure(0);
    pastRef.current = [];
    futureRef.current = [];
    setStatusMsg(`Deleted composition. Opened "${next.title}".`);
  };

"""

replace_once(
    '  const [scoreComposer, setScoreComposer] = useState<string>("Composer");\n',
    '  const [scoreComposer, setScoreComposer] = useState<string>("Composer");\n' + state_block,
    "document state and operations"
)

button = """          <button type="button" onClick={() => setShowScoreManager((open) => !open)}
            style={{ padding: '9px 14px', borderRadius: '8px', border: '1px solid #0d9488', background: showScoreManager ? '#0d9488' : 'var(--bg)', color: showScoreManager ? '#fff' : 'var(--text)', fontWeight: 700 }}>
            Score Manager
          </button>
"""

replace_once(
    '          <button type="button" onClick={handleExportJson}\n',
    button + '          <button type="button" onClick={handleExportJson}\n',
    "Score Manager header button"
)

panel = """      {showScoreManager && (
        <section style={{
          marginBottom: '18px', padding: '16px',
          border: '1px solid var(--border)', borderRadius: '12px',
          background: 'var(--panel)', color: 'var(--text)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div>
              <h2 style={{ margin: '0 0 4px', fontSize: '18px' }}>Score Manager</h2>
              <div style={{ fontSize: '12px', color: 'var(--muted, #64748b)' }}>
                {scoreDocuments.length} composition(s) · Active: {scoreTitle}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '7px', flexWrap: 'wrap' }}>
              <button type="button" onClick={createNewScoreDocument}>+ New</button>
              <button type="button" onClick={saveCurrentDocument}>Save</button>
              <button type="button" onClick={renameCurrentDocument}>Rename</button>
              <button type="button" onClick={deleteCurrentDocument}
                disabled={scoreDocuments.length <= 1}>Delete</button>
              <button type="button" onClick={() => setShowScoreManager(false)}>Close</button>
            </div>
          </div>

          <div style={{ display: 'grid', gap: '8px', marginTop: '14px' }}>
            {scoreDocuments.map((item) => (
              <div key={item.id} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                gap: '10px', flexWrap: 'wrap', padding: '10px',
                border: '1px solid var(--border)', borderRadius: '8px',
                background: item.id === activeDocumentId ? 'var(--bg)' : 'transparent',
              }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700 }}>{item.title}</div>
                  <div style={{ fontSize: '12px', color: 'var(--muted, #64748b)' }}>
                    {item.composer} · {item.tempoBpm} BPM
                    {item.id === activeDocumentId ? ' · Current composition' : ''}
                  </div>
                </div>
                <button type="button" onClick={() => openScoreDocument(item.id)}
                  disabled={item.id === activeDocumentId}>
                  {item.id === activeDocumentId ? 'Open' : 'Open composition'}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

"""

replace_once(
    '      <div className="workspace-layout">\n',
    panel + '      <div className="workspace-layout">\n',
    "Score Manager panel"
)

path.write_text(source)
print("Score Manager implementation applied.")
print(f"Backup: {backup}")
print("Added document library, autosave, create/open/save/rename/delete, and header panel.")
