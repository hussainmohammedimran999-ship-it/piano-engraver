# Piano Engraver — Complete Project Handover

Last updated: 2026-12-06

## 1. Instructions for the next ChatGPT account

You are continuing an existing project called Piano Engraver.

Do not start the project again or rebuild existing functionality unnecessarily.

First read these documents:
1. HANDOVER.md
2. ROADMAP.md
3. PROGRESS.md
4. CHANGELOG.md

Then inspect the actual source code and Git status before making changes.

The goal is to develop a professional music notation application comparable in capability to Sibelius.

Work incrementally. Preserve existing functionality and uncommitted changes. Never discard, reset or overwrite work without the user's explicit approval.

## 2. Project identity

Project name: Piano Engraver

GitHub repository:
https://github.com/hussainmohammedimran999-ship-it/piano-engraver

GitHub Pages:
https://hussainmohammedimran999-ship-it.github.io/piano-engraver/

Local Termux directory:
~/piano-engraver

Acode project copy:
~/storage/shared/PianoEngraver

The user develops on Android using Termux and tests in Chrome with Desktop site enabled. They may also use Acode.

## 3. Technology

- React 19
- TypeScript
- Vite 8
- VexFlow 5
- Tone.js 15
- Tonal 6

Important source files:
- src/App.tsx
- src/engine/motifSearch.ts
- src/components/GrandStaffCanvas.tsx
- src/types/score.ts
- src/index.css
- src/App.css

## 4. Official score data model

The official score model is in src/types/score.ts.

ScoreEvent:
- id
- startTick
- durationTicks
- staffIndex: 0 | 1
- voice: 1 | 2
- notes: Pitch[]
- isRest?
- tieStart?

Measure:
- number
- timeSignature
- keySignature
- events: ScoreEvent[]

ScorePart:
- id
- name
- instrument
- staves
- measures

ScoreDocument:
- id
- title
- composer
- tempoBpm
- ppq
- parts

Current storage is:
score.parts[0].measures

Each measure contains a flat events array. Each event identifies its staff using staffIndex:
- 0 = treble
- 1 = bass

Do not use the obsolete structure score.measures[].staves[].events.

Pitch objects use scientific and midi fields, not pitch.

Current rhythmic durations:
- Whole: 3840 ticks
- Half: 1920 ticks
- Quarter: 960 ticks
- Eighth: 480 ticks

PPQ: 960

## 5. Existing implementation

The following features have been implemented to varying degrees:

### Editor and workspace
- Grand-staff notation editor
- Treble and bass staff
- Three-panel workspace
- Score Navigator
- Ribbon tabs and toolbar
- Light, dark, AMOLED and system themes
- Fixed piano keyboard dock
- Header branding and score controls

### Note entry and musical tools
- Note entry
- Basic note durations
- Rest insertion
- Virtual piano keyboard and octave controls
- Playback
- Motif Search
- Transposition recognition
- Rhythm Search
- Exact and proportional rhythm matching
- Rest-aware rhythm matching
- Matched-note highlighting

### Score management
- Official ScoreDocument model migration
- Measure operations
- Clear Bar, Delete Bar and Clear All
- Score templates and musical operations
- Undo and Redo
- Keyboard shortcuts for Undo and Redo
- Autosave to localStorage
- Quiz mode excluded from normal score autosave

### Learning tools
- Sight-reading quiz
- Chord quiz

These features are not all professionally complete. Inspect the implementation and test before deciding that an aspect is finished.

## 6. Previously tested by the user

The user tested and confirmed:
- Undo and Redo
- Clear Bar
- Delete Bar
- Clear All
- Autosave after adding a note and refreshing

The TypeScript check and production build passed on 2026-12-06.

Build commands:

./node_modules/.bin/tsc --noEmit
npm run build

A large JavaScript chunk warning appeared during the production build. The build itself succeeded. Optimisation can be addressed later.

## 7. Git and safety status

Known commits:
- 07cb66e — Improve three-panel editor workspace
- 6ec75a5 — Add master roadmap and project progress documentation

The user reported completing the push of the documentation commit to GitHub. Verify the remote state when continuing.

At the time of the latest Git inspection, these tracked files had uncommitted modifications:
- src/App.tsx
- src/engine/motifSearch.ts

There were also untracked helper scripts and backup files.

A safety copy was created outside the repository:
~/piano-engraver-safety/current-uncommitted-changes.patch

Helper script copies:
~/piano-engraver-safety/apply_undo_redo.py
~/piano-engraver-safety/fix_score_audit.py

Do not discard the uncommitted source changes.
Do not stage backup files or helper scripts.
Inspect git status before every commit.
Stage only explicitly intended files.

The patch is a safety copy, not a substitute for the current working tree.

## 8. Master development roadmap

The full 22-aspect roadmap is in ROADMAP.md.

The aspects are:

1. Application Interface and Workspace
2. File and Score Management
3. Professional Note Input System
4. Note and Rest Editing
5. Musical Notations and Symbols
6. Staff, Clefs and Instrument Management
7. Measures, Rhythm and Time Signatures
8. Professional Music Engraving
9. Page Layout and Score Formatting
10. Text, Lyrics and Expression
11. Chords and Music Theory
12. Composition and Orchestration
13. Playback and Audio Engine
14. MIDI Input and Recording
15. Properties and Inspector
16. Musical Analysis Tools
17. Parts Extraction and Management
18. MusicXML and MIDI Import/Export
19. PDF Export and Printing
20. Advanced Editing and Automation
21. Collaboration and Sharing
22. Testing, Accuracy and Reliability

Aspects 1 and 2 are intentionally left partially implemented for now.

Do not interpret the aspect numbers as a strict development sequence. Work according to dependencies.

## 9. Current development direction

The next major focus is:

Aspect 3 — Professional Note Input System.

Its topics include:
- Note Duration Selection
- Pitch Entry System
- Chord Entry System
- Rest Entry System
- Accidental Input System
- Note Editing System
- Voice Management
- Mouse and Touch Input
- Computer Keyboard Input
- MIDI Keyboard Input
- Note Rendering and Engraving
- Grand Staff and Piano Integration
- Musical Accuracy and Validation
- Testing and Quality Assurance

Before implementing Aspect 3, inspect supporting foundations such as:
- Aspect 7: Measures, Rhythm and Time Signatures
- Aspect 6: Staff, Clefs and Instrument Management
- Aspect 8: Professional Music Engraving
- Aspect 15: Properties and Inspector

Build only the supporting functionality required for the current feature. Do not wait for every other aspect to be complete.

The first investigation planned is Note Duration Selection:
- Available durations
- Selected-duration state
- How note entry uses the selected duration
- Dotted durations
- Tuplets

The next account should inspect the existing implementation before choosing the first coding task.

## 10. Development workflow

For every feature:

1. Identify dependencies.
2. Inspect existing code.
3. Explain the planned change.
4. Make a small, focused implementation.
5. Run TypeScript and production build checks.
6. Ask the user to test in the browser.
7. Fix problems before moving on.
8. Update PROGRESS.md.
9. Add an entry to CHANGELOG.md.
10. Commit and push only after the user approves.

Never claim a feature is complete before it has been tested.

## 11. Termux working instructions

Project directory:

cd ~/piano-engraver

Development server:
- tmux session name: piano
- Attach using: tmux attach -t piano
- If no server is running:

cd ~/piano-engraver
npm run dev -- --host 0.0.0.0

The Vite port may be 5174. Check the actual terminal output.

Build check:

./node_modules/.bin/tsc --noEmit && npm run build

Avoid npx when the local executable is available.

When providing Termux inspection commands, make output easy to copy using:
| tee /dev/tty | termux-clipboard-set

Do not ask the user to type JSX or TypeScript directly into the Bash shell.

## 12. User collaboration preferences

- The user is a beginner and prefers clear, direct instructions.
- Give a small number of practical steps at a time.
- Explain what a command does before asking them to run it.
- Prefer safe, inspectable edits.
- Preserve all existing working features.
- Do not make unnecessary assumptions about existing code.
- Do not ask for screenshots; prefer terminal output and the user's description of visual behaviour.
- The user wants a clear hierarchical roadmap: aspect, main topic, subtopic and smaller feature.
- The user wants progress recorded at every completed milestone.
- Keep ROADMAP.md, PROGRESS.md and CHANGELOG.md updated.
- The user wants to build toward Sibelius-level capabilities.

## 13. Progress tracking rules

Use these statuses in PROGRESS.md:

- COMPLETED: implemented and tested
- IN PROGRESS: currently being developed
- PARTIAL: some functionality exists
- NOT STARTED: no implementation confirmed
- NOT YET ASSESSED: inspect the code before classifying

After each approved milestone:
- Update the relevant topic and subtopic statuses.
- Record the date and changes in CHANGELOG.md.
- Update the current next task.
- Commit only the intended files after user approval.

## 14. First actions for the next account

1. Read ROADMAP.md, PROGRESS.md and CHANGELOG.md.
2. Read this HANDOVER.md.
3. Inspect Git status and latest commits.
4. Preserve the existing uncommitted modifications.
5. Confirm TypeScript and production build.
6. Inspect note-duration implementation.
7. Report what exists, what is missing and the recommended first milestone.
8. Wait for the user's approval before modifying code.

## Final instruction

Continue Piano Engraver from its existing state.

The roadmap is the destination.
The progress document is the current status.
The changelog is the development history.
This handover document explains how to continue.

Do not restart the project. Do not discard existing work. Build carefully, test thoroughly and record every approved milestone.
