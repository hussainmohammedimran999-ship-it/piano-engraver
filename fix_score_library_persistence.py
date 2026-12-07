from pathlib import Path
from datetime import datetime
import shutil

path = Path("src/App.tsx")
source = path.read_text()

old_hydration = """      if (activeDocument) {
        scoreRef.current = activeDocument.score;
        setScoreState(activeDocument.score);
        setScoreTitle(activeDocument.title);
        setScoreComposer(activeDocument.composer);
        setTempoBpm(activeDocument.tempoBpm);
        setMeasureMarkings(activeDocument.measureMarkings ?? {});
        pastRef.current = [];
        futureRef.current = [];
      }
      return;"""

new_hydration = """      if (activeDocument) {
        scoreRef.current = activeDocument.score;
        setScoreState(activeDocument.score);
        setScoreTitle(activeDocument.title);
        setScoreComposer(activeDocument.composer);
        setTempoBpm(activeDocument.tempoBpm);
        setMeasureMarkings(activeDocument.measureMarkings ?? {});
        pastRef.current = [];
        futureRef.current = [];
      }

      // Persist the initial library, including a newly seeded first document.
      try {
        localStorage.setItem(
          'piano-engraver:documents:v1',
          JSON.stringify(scoreDocuments)
        );
        localStorage.setItem(
          'piano-engraver:active-document:v1',
          activeDocumentId
        );
      } catch (error) {
        console.error('Could not initialise document library:', error);
        setStatusMsg('Could not initialise document library storage.');
      }
      return;"""

old_save = """    setScoreDocuments((previous) => {
      const exists = previous.some((item) => item.id === activeDocumentId);
      return exists
        ? previous.map((item) => item.id === activeDocumentId ? updated : item)
        : [...previous, updated];
    });
    setStatusMsg(`Saved "${scoreTitle}".`);"""

new_save = """    const exists = scoreDocuments.some(
      (item) => item.id === activeDocumentId
    );
    const nextDocuments = exists
      ? scoreDocuments.map((item) =>
          item.id === activeDocumentId ? updated : item
        )
      : [...scoreDocuments, updated];

    try {
      localStorage.setItem(
        'piano-engraver:documents:v1',
        JSON.stringify(nextDocuments)
      );
      localStorage.setItem(
        'piano-engraver:active-document:v1',
        activeDocumentId
      );
      setScoreDocuments(nextDocuments);
      setStatusMsg(`Saved "${scoreTitle}".`);
    } catch (error) {
      console.error('Could not save document:', error);
      setStatusMsg('Save failed. Browser storage may be full.');
    }"""

if source.count(old_hydration) != 1:
    raise SystemExit("STOP: hydration section did not match exactly once.")
if source.count(old_save) != 1:
    raise SystemExit("STOP: Save function did not match exactly once.")

backup = path.with_name(
    f"App.tsx.before-library-persistence-{datetime.now():%Y%m%d-%H%M%S}.bak"
)
shutil.copy2(path, backup)

source = source.replace(old_hydration, new_hydration, 1)
source = source.replace(old_save, new_save, 1)
path.write_text(source)

print("Persistence fixes applied.")
print(f"Backup: {backup}")
