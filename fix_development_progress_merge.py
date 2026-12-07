from pathlib import Path
from datetime import datetime
import shutil

path = Path("src/components/development/DevelopmentCenter.tsx")
source = path.read_text()

old = """      return {
        version: 1,
        tasks: { ...initialProgress.tasks, ...parsed.tasks },
      };"""

new = """      const tasks = { ...initialProgress.tasks, ...parsed.tasks };

      // These project-file updates must override older browser records.
      const updatedProjectTasks = [
        'A2.1.1', 'A2.1.2', 'A2.1.3',
        'A2.5.1', 'A2.5.2', 'A2.5.3',
      ];

      for (const id of updatedProjectTasks) {
        if (initialProgress.tasks[id]) {
          tasks[id] = initialProgress.tasks[id];
        }
      }

      return {
        version: 1,
        tasks,
      };"""

if source.count(old) != 1:
    raise SystemExit("STOP: expected progress merge code not found exactly once.")

backup = path.with_name(
    f"DevelopmentCenter.tsx.before-progress-merge-{datetime.now():%Y%m%d-%H%M%S}.bak"
)
shutil.copy2(path, backup)

path.write_text(source.replace(old, new, 1))

print("Development Center progress merge fixed.")
print(f"Backup: {backup}")
