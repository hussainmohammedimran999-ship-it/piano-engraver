# Piano Engraver — Master Roadmap

## Vision
Build a professional music notation application with capabilities and workflow comparable to established notation software such as Sibelius.

This roadmap describes the destination, not a strict sequence. Development follows dependencies: build the minimum foundations needed for each feature, implement it, integrate it, and test it.

## Development principles
1. Preserve working features.
2. Inspect existing code before changing it.
3. Build in small, testable milestones.
4. Maintain compatibility with the official score model.
5. Test TypeScript, production builds, and browser behaviour.
6. Record every approved milestone in PROGRESS.md and CHANGELOG.md.
7. Do not commit untested or unapproved changes.

## The 22 aspects

### 1. Application Interface and Workspace
- Application layout and workspace panels
- Ribbon, toolbar, menus and shortcuts
- Score navigation and zoom
- Themes and display preferences
- Panel customisation and workspace management

### 2. File and Score Management
- New, open, save and save as
- Score metadata and document settings
- Autosave and recovery
- Undo and redo history
- Multiple scores and score organisation

### 3. Professional Note Input System
- Note duration selection: basic, dotted and tuplet values
- Pitch entry: staff positions, ledger lines and pitch conversion
- Chord entry and chord-tone editing
- Rest entry and duration selection
- Accidental input and measure accidental rules
- Note selection, insertion and editing
- Voice management
- Mouse and touch input
- Computer keyboard input
- MIDI keyboard input
- Note rendering and input feedback
- Grand-staff and piano integration
- Musical validation and testing

### 4. Note and Rest Editing
- Selection: single, chord, multiple, range and passage
- Delete, copy, cut, paste and duplicate
- Pitch and octave editing
- Duration and rhythmic editing
- Transposition and interval operations
- Batch editing and transformations

### 5. Musical Notations and Symbols
- Accidentals and articulations
- Dynamics and expression marks
- Slurs, ties and beams
- Trills, ornaments and tremolos
- Pedal and other piano markings
- Repeats, endings and navigation symbols
- Symbol placement and collision handling

### 6. Staff, Clefs and Instrument Management
- Treble, bass and other clefs
- Staff creation and removal
- Instrument definitions and ranges
- Grand staff and multi-staff instruments
- Staff names, grouping and brackets
- Instrument changes and transposing instruments

### 7. Measures, Rhythm and Time Signatures
- Measure creation, deletion and insertion
- Time signatures and beat grouping
- Duration and rhythmic validation
- Tuplets and irregular divisions
- Pickups and incomplete measures
- Barlines, repeats and measure numbering
- Measure alignment across staves

### 8. Professional Music Engraving
- Notehead, stem and flag placement
- Beam grouping and angles
- Ledger lines and accidental placement
- Rhythmic spacing and collision avoidance
- Chord spacing and multiple voices
- Slurs, ties and articulation positioning
- Engraving rules and visual consistency

### 9. Page Layout and Score Formatting
- Page size, margins and orientation
- Staff and system spacing
- System breaks and page breaks
- Multi-system layout
- Page numbering and headers
- Layout optimisation and formatting controls

### 10. Text, Lyrics and Expression
- Titles, subtitles and composer information
- Staff and system text
- Lyrics and syllable alignment
- Tempo and rehearsal markings
- Expression text and technique instructions
- Font, alignment and text formatting

### 11. Chords and Music Theory
- Chord symbols and chord diagrams
- Chord recognition and construction
- Inversions and extensions
- Scales and key relationships
- Roman numeral and harmonic analysis
- Guitar and piano chord support

### 12. Composition and Orchestration
- Instrument combinations
- Multiple parts and ensemble writing
- Voice leading and arrangement tools
- Transposition and orchestration support
- Composition templates and workflows

### 13. Playback and Audio Engine
- Accurate score playback
- Tempo and tempo changes
- Instrument sounds and sound libraries
- Dynamics and articulation playback
- Metronome and count-in
- Playback controls and navigation
- Mixer and audio configuration

### 14. MIDI Input and Recording
- MIDI device detection and connection
- Note-on and note-off capture
- Step-time note entry
- Real-time recording
- Chord recording and overdubbing
- Quantisation and rhythmic correction
- MIDI tempo synchronisation

### 15. Properties and Inspector
- Selected-note properties
- Pitch, duration and voice properties
- Notation and symbol properties
- Staff and instrument properties
- Measure and layout properties
- Context-sensitive editing controls

### 16. Musical Analysis Tools
- Motif Search and recognition
- Rhythm Search and recognition
- Melodic and harmonic analysis
- Pattern and repetition detection
- Transposition recognition
- Musical structure analysis

### 17. Parts Extraction and Management
- Instrument parts
- Part creation and extraction
- Linked score and part updates
- Part layout and formatting
- Part-specific playback and printing

### 18. MusicXML and MIDI Import/Export
- MusicXML import
- MusicXML export
- MIDI import
- MIDI export
- Data conversion and validation
- Compatibility testing with other notation software

### 19. PDF Export and Printing
- PDF generation
- Page and part selection
- Print layout and preview
- Page scaling and margins
- High-quality notation output

### 20. Advanced Editing and Automation
- Advanced selection and filtering
- Batch operations
- Reusable notation and score templates
- Repeats and advanced navigation
- Custom shortcuts and automation
- Advanced score transformations

### 21. Collaboration and Sharing
- Score sharing
- Export and share workflows
- Collaborative editing foundations
- Version tracking
- Comments and review tools
- Cloud synchronisation

### 22. Testing, Accuracy and Reliability
- Unit and integration tests
- Musical correctness tests
- Engraving and visual regression tests
- Playback accuracy tests
- Import/export compatibility tests
- Performance and large-score tests
- Recovery and data-integrity tests
- Accessibility and usability checks

## Dependency-based development order

These are working stages, not a replacement for the 22 aspects.

### Stage 1 — Preserve and document
- Record the current implementation.
- Protect uncommitted changes.
- Maintain the roadmap, progress and changelog.

### Stage 2 — Strengthen supporting foundations
- Aspect 7: Measures, rhythm and time signatures
- Aspect 6: Staff, clefs and instruments
- Aspect 8: Engraving foundations
- Aspect 15: Properties and inspector foundations

### Stage 3 — Develop professional note input
- Aspect 3, implemented in manageable milestones.
- Build only the supporting dependencies needed by each feature.

### Stage 4 — Expand notation and editing
- Aspects 4, 5, 9, 10 and 11.
- Continue developing aspects 6, 7, 8 and 15 where needed.

### Stage 5 — Playback, composition and analysis
- Aspects 12, 13 and 16.
- Improve aspect 14 when MIDI input is ready.

### Stage 6 — Professional score workflows
- Aspects 17, 18, 19 and 20.

### Stage 7 — Collaboration and refinement
- Aspect 21.
- Complete aspect 22 throughout development and perform final comprehensive testing.
- Return to aspects 1 and 2 for professional refinement.

## Current focus
The next major development focus is Aspect 3: Professional Note Input System.

Before implementing each feature, inspect the existing code and its dependencies. Do not assume a feature is missing merely because its aspect is not complete.
