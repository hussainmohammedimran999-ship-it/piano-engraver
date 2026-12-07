import re, json
from pathlib import Path

source = Path("ROADMAP.md").read_text()
aspects = []
current = None
topic_number = 0

for line in source.splitlines():
    match = re.match(r"^###\s+(\d+)\.\s+(.+)", line)
    if match:
        if current:
            aspects.append(current)
        number = int(match.group(1))
        current = {
            "id": f"A{number}",
            "number": number,
            "title": match.group(2).strip(),
            "children": []
        }
        topic_number = 0
        continue

    bullet = re.match(r"^\s*-\s+(.+)", line)
    if bullet and current:
        topic_number += 1
        topic_id = f"{current['id']}.{topic_number}"
        title = bullet.group(1).strip()
        current["children"].append({
            "id": topic_id,
            "title": title,
            "children": [
                {"id": f"{topic_id}.1", "title": "Implementation", "task": True},
                {"id": f"{topic_id}.2", "title": "Integration with related features", "task": True},
                {"id": f"{topic_id}.3", "title": "Verification and regression testing", "task": True}
            ]
        })

if current:
    aspects.append(current)

if len(aspects) != 22:
    raise SystemExit(f"Expected 22 aspects, found {len(aspects)}")

tasks = {}

def collect(nodes):
    for node in nodes:
        if node.get("task"):
            tasks[node["id"]] = {
                "status": "NOT_STARTED",
                "verification": "NOT_ASSESSED",
                "notes": ""
            }
        collect(node.get("children", []))

collect(aspects)

Path("project-data/roadmap.json").write_text(json.dumps({
    "version": 1,
    "title": "Piano Engraver Master Roadmap",
    "aspects": aspects
}, indent=2) + "\n")

Path("project-data/progress.json").write_text(json.dumps({
    "version": 1,
    "tasks": tasks
}, indent=2) + "\n")

print(f"Created {len(aspects)} aspects.")
print(f"Created {sum(len(a['children']) for a in aspects)} main topics.")
print(f"Created {len(tasks)} tracked tasks.")
