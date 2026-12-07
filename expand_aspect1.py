import json
import shutil
from pathlib import Path
from datetime import datetime

ROADMAP = Path("project-data/roadmap.json")
PROGRESS = Path("project-data/progress.json")

roadmap = json.loads(ROADMAP.read_text())
progress = json.loads(PROGRESS.read_text())

aspect = next(a for a in roadmap["aspects"] if a["id"] == "A1")
if len(aspect["children"]) != 5:
    raise SystemExit("Unexpected Aspect 1 structure.")

def task(i, title, purpose, requirements, criteria, dependencies, tests):
    return {
        "id": i, "title": title, "task": True,
        "purpose": purpose,
        "requirements": requirements,
        "acceptanceCriteria": criteria,
        "dependencies": dependencies,
        "verificationSteps": tests
    }

def subtopic(i, title, tasks):
    return {"id": i, "title": title, "children": tasks}

expanded = []
expanded.append({
    "id": "A1.1",
    "title": "Application layout and workspace panels",
    "children": [
        subtopic("A1.1.1", "Application shell and responsive layout", [
            task("A1.1.1.1", "Build application shell",
                 "Establish a stable structure for the notation editor.",
                 ["Define header, ribbon, workspace and supporting regions.",
                  "Keep the score workspace as the primary working area.",
                  "Separate application layout from score rendering."],
                 ["All primary regions render without overlap.",
                  "The score receives the available central space."],
                 ["Existing React application"],
                 ["Open the editor and inspect all primary regions.",
                  "Check the browser console for errors."]),
            task("A1.1.1.2", "Implement responsive layout",
                 "Keep the editor usable at different viewport sizes.",
                 ["Adapt panel arrangement to narrow screens.",
                  "Keep essential controls accessible.",
                  "Prevent unwanted horizontal overflow."],
                 ["Desktop and mobile layouts remain navigable.",
                  "Essential controls are not permanently clipped."],
                 ["Application shell"],
                 ["Test wide, medium and narrow viewport sizes.",
                  "Check scrolling and control accessibility."])
        ]),
        subtopic("A1.1.2", "Workspace panel regions", [
            task("A1.1.2.1", "Define panel responsibilities",
                 "Give each workspace panel a clear purpose.",
                 ["Identify score, properties and supporting tool regions.",
                  "Avoid conflicting duplicate controls.",
                  "Define panel boundaries and responsibilities."],
                 ["Every panel has a documented purpose.",
                  "Panel content does not conflict."],
                 ["Application shell"],
                 ["Inspect each panel and its controls.",
                  "Check that responsibilities are distinct."]),
            task("A1.1.2.2", "Integrate panel content",
                 "Keep workspace panels connected to shared score state.",
                 ["Use shared state for common score information.",
                  "Update panels when score data changes.",
                  "Prevent stale or duplicated data."],
                 ["Score edits update relevant panel information.",
                  "Panel switching does not lose score state."],
                 ["Score document model"],
                 ["Change score data and inspect dependent panels.",
                  "Switch panels and verify state consistency."])
        ]),
        subtopic("A1.1.3", "Panel sizing and resizing", [
            task("A1.1.3.1", "Implement adjustable panel dimensions",
                 "Let users allocate space between workspace panels.",
                 ["Provide resize handles where appropriate.",
                  "Enforce minimum usable dimensions.",
                  "Keep the score area usable."],
                 ["Panels resize without overlapping.",
                  "Minimum dimensions are respected."],
                 ["Workspace panel regions"],
                 ["Resize each adjustable panel.",
                  "Test minimum and maximum dimensions."]),
            task("A1.1.3.2", "Maintain layout stability",
                 "Prevent resizing from disrupting the editor.",
                 ["Preserve panel boundaries during score updates.",
                  "Handle viewport changes safely.",
                  "Avoid unnecessary layout jumps."],
                 ["Score rendering remains stable during resizing.",
                  "No persistent layout overflow occurs."],
                 ["Adjustable panel dimensions"],
                 ["Resize with a score open.",
                  "Change viewport size and inspect the layout."])
        ])
    ]
})
expanded.append({
    "id": "A1.2",
    "title": "Ribbon, toolbar, menus and shortcuts",
    "children": [
        subtopic("A1.2.1", "Ribbon organisation", [
            task("A1.2.1.1", "Organise ribbon tabs and groups",
                 "Make notation commands easy to discover.",
                 ["Group commands by musical workflow.",
                  "Use consistent labels and visual hierarchy.",
                  "Keep related commands together."],
                 ["Each tab has a clear purpose.",
                  "Related commands are grouped consistently."],
                 ["Command inventory"],
                 ["Inspect every ribbon tab.",
                  "Verify command grouping and labels."]),
            task("A1.2.1.2", "Connect ribbon commands",
                 "Ensure ribbon controls invoke real application actions.",
                 ["Connect commands to their action handlers.",
                  "Reflect relevant application state.",
                  "Show unavailable actions clearly."],
                 ["Available commands execute correctly.",
                  "Unavailable commands cannot trigger invalid actions."],
                 ["Existing action handlers"],
                 ["Test each implemented ribbon command.",
                  "Check enabled and disabled states."])
        ]),
        subtopic("A1.2.2", "Command system and toolbar", [
            task("A1.2.2.1", "Establish reusable command definitions",
                 "Provide a consistent foundation for application actions.",
                 ["Define stable command identifiers and labels.",
                  "Centralise command execution where practical.",
                  "Allow multiple controls to invoke shared commands."],
                 ["Commands have stable identifiers.",
                  "Equivalent controls invoke the same action."],
                 ["Existing action handlers"],
                 ["Invoke shared actions from different controls.",
                  "Check for conflicting behaviour."]),
            task("A1.2.2.2", "Implement contextual toolbar behaviour",
                 "Show useful tools for the current editing context.",
                 ["Identify context-sensitive actions.",
                  "Update controls when editing context changes.",
                  "Indicate unavailable actions."],
                 ["Toolbar reflects the active editing context.",
                  "Actions affect the intended selection."],
                 ["Reusable command definitions"],
                 ["Change editing context and inspect toolbar.",
                  "Test actions with different selections."])
        ]),
        subtopic("A1.2.3", "Menus and command discovery", [
            task("A1.2.3.1", "Organise application menus",
                 "Provide predictable access to application commands.",
                 ["Group menu items by purpose.",
                  "Use consistent command names.",
                  "Provide appropriate menu nesting."],
                 ["Menu structure is consistent and understandable.",
                  "Commands are discoverable."],
                 ["Command inventory"],
                 ["Inspect all menus.",
                  "Check command placement and labels."]),
            task("A1.2.3.2", "Implement menu interactions",
                 "Make menus reliable and accessible.",
                 ["Support opening and closing menus.",
                  "Handle outside clicks and Escape.",
                  "Prevent accidental command execution."],
                 ["Menus open and close predictably.",
                  "Menu actions execute only when selected."],
                 ["Menu structure"],
                 ["Test mouse and keyboard interactions.",
                  "Test Escape and outside-click behaviour."])
        ])
    ]
})
expanded.append({
    "id": "A1.2",
    "title": "Ribbon, toolbar, menus and shortcuts",
    "children": [
        subtopic("A1.2.4", "Keyboard shortcuts and accessibility", [
            task("A1.2.4.1", "Build keyboard shortcut management",
                 "Make frequently used commands accessible through shortcuts.",
                 ["Define a central shortcut registry.",
                  "Prevent conflicting shortcut assignments.",
                  "Support platform-appropriate modifier keys."],
                 ["Registered shortcuts invoke the correct commands.",
                  "Conflicts are detected and handled."],
                 ["Reusable command definitions"],
                 ["Test registered shortcuts.",
                  "Test conflicting shortcut assignments."]),
            task("A1.2.4.2", "Support keyboard accessibility",
                 "Allow users to operate interface controls without a mouse.",
                 ["Provide logical keyboard navigation.",
                  "Show visible focus indicators.",
                  "Support keyboard operation of menus and panels."],
                 ["Primary controls are keyboard accessible.",
                  "Focus remains visible and predictable."],
                 ["Application menus and panels"],
                 ["Navigate the interface using only a keyboard.",
                  "Test focus order and Escape behaviour."])
        ])
    ]
})

expanded.append({
    "id": "A1.3",
    "title": "Score navigation and zoom",
    "children": [
        subtopic("A1.3.1", "Score navigation", [
            task("A1.3.1.1", "Implement score navigation controls",
                 "Allow efficient movement through large scores.",
                 ["Navigate between pages and systems.",
                  "Provide previous and next navigation.",
                  "Keep navigation connected to the active score."],
                 ["Navigation reaches the intended score location.",
                  "Navigation works across multiple pages."],
                 ["Score rendering and page structure"],
                 ["Navigate short and long scores.",
                  "Test first-page and last-page boundaries."]),
            task("A1.3.1.2", "Implement location-aware navigation",
                 "Help users find specific score positions.",
                 ["Support navigation to measures.",
                  "Keep selected measure and visible score position consistent.",
                  "Handle invalid or out-of-range destinations."],
                 ["Valid destinations are reached correctly.",
                  "Invalid destinations do not break the editor."],
                 ["Measure and score-position model"],
                 ["Navigate to several measures.",
                  "Test invalid and boundary destinations."])
        ]),
        subtopic("A1.3.2", "Zoom and fit modes", [
            task("A1.3.2.1", "Implement precise zoom controls",
                 "Allow users to inspect notation at suitable magnification.",
                 ["Provide zoom in and zoom out.",
                  "Provide a readable zoom percentage.",
                  "Set sensible minimum and maximum zoom levels."],
                 ["Zoom changes are predictable.",
                  "Zoom limits are enforced."],
                 ["Score viewport"],
                 ["Test repeated zoom changes.",
                  "Check minimum and maximum limits."]),
            task("A1.3.2.2", "Implement score fit modes",
                 "Fit notation to available viewing space.",
                 ["Provide fit-page and fit-width modes.",
                  "Recalculate fit when viewport dimensions change.",
                  "Preserve readable notation proportions."],
                 ["Fit modes display the intended score area.",
                  "Resizing recalculates the fit correctly."],
                 ["Precise zoom controls"],
                 ["Test fit modes on different page sizes.",
                  "Resize the viewport and retest."])
        ])
    ]
})
expanded.append({
    "id": "A1.3",
    "title": "Score navigation and zoom",
    "children": [
        subtopic("A1.3.3", "Viewport and selection tracking", [
            task("A1.3.3.1", "Track active score position",
                 "Keep the visible score aligned with the user's editing position.",
                 ["Track the active measure and selection.",
                  "Keep relevant notation visible during editing.",
                  "Avoid unexpected viewport jumps."],
                 ["Active selections can be brought into view.",
                  "Normal editing does not cause disruptive jumps."],
                 ["Score navigation and selection state"],
                 ["Select notes near viewport boundaries.",
                  "Move between distant score locations."]),
            task("A1.3.3.2", "Coordinate viewport and selection changes",
                 "Maintain predictable navigation during score interaction.",
                 ["Coordinate scrolling with selection changes.",
                  "Keep selection and visible location consistent.",
                  "Handle score layout changes safely."],
                 ["Selection remains correctly represented after scrolling.",
                  "Layout changes do not leave stale viewport positions."],
                 ["Active score position tracking"],
                 ["Scroll while changing selections.",
                  "Edit the score and inspect viewport consistency."])
        ])
    ]
})

expanded.append({
    "id": "A1.4",
    "title": "Themes and display preferences",
    "children": [
        subtopic("A1.4.1", "Theme system", [
            task("A1.4.1.1", "Establish consistent theme tokens",
                 "Provide a maintainable foundation for application themes.",
                 ["Define shared colours and interface design tokens.",
                  "Cover backgrounds, text, borders and interactive states.",
                  "Avoid inconsistent hard-coded theme colours."],
                 ["Major interface regions use shared theme tokens.",
                  "Text and controls remain legible in each theme."],
                 ["Existing appearance settings"],
                 ["Inspect all major interface regions in each theme.",
                  "Check contrast and control visibility."]),
            task("A1.4.1.2", "Integrate theme switching",
                 "Apply theme changes consistently throughout the application.",
                 ["Support the existing theme choices.",
                  "Update all relevant interface regions.",
                  "Avoid unnecessary component state resets."],
                 ["Theme switching updates the complete interface.",
                  "Score content and editing state are preserved."],
                 ["Theme tokens"],
                 ["Switch between available themes.",
                  "Verify score state remains unchanged."])
        ]),
        subtopic("A1.4.2", "Notation display preferences", [
            task("A1.4.2.1", "Define notation display settings",
                 "Separate notation presentation preferences from score content.",
                 ["Identify configurable notation display options.",
                  "Define defaults and valid values.",
                  "Keep display preferences separate from musical data."],
                 ["Display settings have defined defaults.",
                  "Changing presentation does not alter musical events."],
                 ["Score rendering model"],
                 ["Change display settings.",
                  "Compare score data before and after."]),
            task("A1.4.2.2", "Apply notation display preferences",
                 "Make notation appearance respond to user preferences.",
                 ["Apply supported settings to score rendering.",
                  "Update the display when settings change.",
                  "Preserve correct notation spacing and readability."],
                 ["Supported settings visibly affect notation.",
                  "Musical content remains unchanged."],
                 ["Notation display settings"],
                 ["Test each supported display preference.",
                  "Check notation readability and layout."])
        ])
    ]
})
expanded.append({
    "id": "A1.4",
    "title": "Themes and display preferences",
    "children": [
        subtopic("A1.4.3", "Appearance preferences", [
            task("A1.4.3.1", "Implement persistent appearance preferences",
                 "Remember user interface appearance choices.",
                 ["Persist supported appearance preferences.",
                  "Load preferences when the application starts.",
                  "Provide sensible defaults when no preferences exist."],
                 ["Preferences survive application reloads.",
                  "Missing or invalid preferences fall back safely."],
                 ["Theme system"],
                 ["Change preferences and reload the application.",
                  "Test missing and invalid stored values."]),
            task("A1.4.3.2", "Provide display preference controls",
                 "Make appearance settings easy to discover and adjust.",
                 ["Group related appearance settings.",
                  "Use clear labels and suitable control types.",
                  "Apply changes without unnecessary reloads."],
                 ["Users can discover and change supported settings.",
                  "Changes take effect predictably."],
                 ["Appearance preference storage"],
                 ["Change each available setting.",
                  "Verify the visible result and persistence."])
        ])
    ]
})

expanded.append({
    "id": "A1.5",
    "title": "Panel customisation and workspace management",
    "children": [
        subtopic("A1.5.1", "Panel arrangement", [
            task("A1.5.1.1", "Implement panel visibility controls",
                 "Let users show and hide optional workspace panels.",
                 ["Provide controls to show and hide supported panels.",
                  "Keep essential editing access available.",
                  "Avoid losing panel content when hidden."],
                 ["Optional panels can be shown and hidden.",
                  "Hiding a panel does not destroy its state."],
                 ["Workspace panel regions"],
                 ["Toggle each supported panel.",
                  "Verify panel content after reopening."]),
            task("A1.5.1.2", "Implement panel arrangement",
                 "Allow users to organise the workspace.",
                 ["Support available panel positions.",
                  "Maintain valid panel dimensions.",
                  "Prevent invalid or overlapping arrangements."],
                 ["Supported arrangements render correctly.",
                  "Invalid arrangements are rejected or corrected."],
                 ["Panel sizing and visibility"],
                 ["Test supported panel arrangements.",
                  "Check layout boundaries and resizing."])
        ]),
        subtopic("A1.5.2", "Workspace presets", [
            task("A1.5.2.1", "Define workspace presets",
                 "Provide useful predefined workspace arrangements.",
                 ["Define practical workspace configurations.",
                  "Specify visible panels and arrangement settings.",
                  "Provide a reliable default preset."],
                 ["Each preset has a valid configuration.",
                  "The default workspace can always be restored."],
                 ["Panel arrangement system"],
                 ["Inspect each preset definition.",
                  "Validate the default configuration."]),
            task("A1.5.2.2", "Apply workspace presets",
                 "Let users switch between workspace arrangements.",
                 ["Provide preset selection controls.",
                  "Apply all preset settings consistently.",
                  "Avoid changing score content."],
                 ["Selecting a preset applies its arrangement.",
                  "Score content remains unchanged."],
                 ["Workspace preset definitions"],
                 ["Switch between presets.",
                  "Verify panel arrangement and score integrity."])
        ])
    ]
})
expanded.append({
    "id": "A1.5",
    "title": "Panel customisation and workspace management",
    "children": [
        subtopic("A1.5.3", "Persistence and recovery", [
            task("A1.5.3.1", "Persist workspace configuration",
                 "Restore the user's preferred workspace between sessions.",
                 ["Save panel visibility and arrangement.",
                  "Save supported workspace preferences.",
                  "Load saved settings when the application starts."],
                 ["Workspace settings survive application reloads.",
                  "Missing settings use safe defaults."],
                 ["Workspace presets and preferences"],
                 ["Change workspace settings and reload.",
                  "Verify the restored arrangement."]),
            task("A1.5.3.2", "Implement workspace reset and recovery",
                 "Recover from invalid or unwanted workspace configurations.",
                 ["Provide a reset to default workspace action.",
                  "Validate saved workspace data before applying it.",
                  "Recover safely from corrupted settings."],
                 ["Users can restore the default workspace.",
                  "Invalid settings do not prevent the editor opening."],
                 ["Workspace persistence"],
                 ["Test workspace reset.",
                  "Test missing and invalid saved configurations."])
        ])
    ]
})

# Merge repeated feature-area entries into one entry per topic.
merged = {}
for item in expanded:
    if item["id"] not in merged:
        merged[item["id"]] = item
    else:
        merged[item["id"]]["children"].extend(item["children"])

if set(merged) != {"A1.1", "A1.2", "A1.3", "A1.4", "A1.5"}:
    raise SystemExit("Feature-area validation failed.")

new_children = list(merged.values())

# Collect all actionable task records.
new_tasks = {}

def collect(nodes):
    for node in nodes:
        if node.get("task"):
            if node["id"] in new_tasks:
                raise SystemExit("Duplicate task ID: " + node["id"])
            new_tasks[node["id"]] = {
                "status": "NOT_STARTED",
                "verification": "NOT_ASSESSED",
                "notes": ""
            }
        collect(node.get("children", []))

collect(new_children)

if len(new_tasks) != 32:
    raise SystemExit(f"Expected 30 new tasks, found {len(new_tasks)}")

# Preserve other aspects and all existing progress.
aspect["children"] = new_children
for task_id, record in new_tasks.items():
    progress["tasks"].setdefault(task_id, record)

# Validate before writing.
all_ids = set()
def validate(nodes):
    for node in nodes:
        if node["id"] in all_ids:
            raise SystemExit("Duplicate roadmap ID: " + node["id"])
        all_ids.add(node["id"])
        validate(node.get("children", []))

validate(roadmap["aspects"])

tag = datetime.now().strftime("%Y%m%d-%H%M%S")
shutil.copy2(ROADMAP, f"{ROADMAP}.{tag}.bak")
shutil.copy2(PROGRESS, f"{PROGRESS}.{tag}.bak")

ROADMAP.write_text(json.dumps(roadmap, indent=2) + "\n")
PROGRESS.write_text(json.dumps(progress, indent=2) + "\n")

print("Aspect 1 expanded successfully.")
print("Feature areas:", len(new_children))
print("New actionable tasks:", len(new_tasks))
print("Total progress records:", len(progress["tasks"]))
