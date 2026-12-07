import json
import shutil
from pathlib import Path
from datetime import datetime

path = Path("project-data/progress.json")
data = json.loads(path.read_text())
tasks = data.get("tasks", {})

updates = {
    "A2.1.1": {
        "status": "PARTIAL",
        "verification": "NOT_ASSESSED",
        "notes": "Existing JSON score import/export and save slots are available. Score Manager adds document creation and saving. Full file-management implementation remains."
    },
    "A2.1.2": {
        "status": "PARTIAL",
        "verification": "NOT_ASSESSED",
        "notes": "Score Manager integrated with score metadata, tempo, measure markings, autosave and existing editor state. Broader file-management integration remains."
    },
    "A2.1.3": {
        "status": "PARTIAL",
        "verification": "NOT_ASSESSED",
        "notes": "JSON backup round-trip and Score Manager create, save, rename, switch, reload and delete checks passed. Full file-management regression testing remains."
    },
    "A2.5.1": {
        "status": "IMPLEMENTED",
        "verification": "NOT_ASSESSED",
        "notes": "Implemented persistent multi-document Score Manager with create, save, rename, open/switch and delete operations."
    },
    "A2.5.2": {
        "status": "IMPLEMENTED",
        "verification": "NOT_ASSESSED",
        "notes": "Integrated document library with score, title, composer, tempo, measure markings, active-document persistence and undo/redo history reset on switching."
    },
    "A2.5.3": {
        "status": "TESTED",
        "verification": "PASSED",
        "notes": "Build and TypeScript checks passed. Manually tested create, rename, save, switch, reload persistence, delete and last-document deletion protection."
    }
}

missing = [task_id for task_id in updates if task_id not in tasks]
if missing:
    raise SystemExit(f"STOP: progress records missing: {missing}")

backup = path.with_name(
    f"progress.json.before-score-manager-{datetime.now():%Y%m%d-%H%M%S}.bak"
)
shutil.copy2(path, backup)

for task_id, values in updates.items():
    tasks[task_id].update(values)

path.write_text(json.dumps(data, indent=2) + "\n")

print("Score Manager progress updated successfully.")
print(f"Backup: {backup}")
for task_id in updates:
    item = tasks[task_id]
    print(
        f"{task_id}: {item['status']} | "
        f"{item['verification']}"
    )
