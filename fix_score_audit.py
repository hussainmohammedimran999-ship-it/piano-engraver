from pathlib import Path

p = Path("src/App.tsx")
s = p.read_text()

start = s.index("  const applyQuizPromptToStaff =")
end = s.index("\n  };", start) + len("\n  };")

new = '''  const applyQuizPromptToStaff = (pitchesForStaff: string[]) => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const first = next.parts?.[0]?.measures?.[0];
      if (!first) return prev;

      first.events = [
        ...(first.events ?? []).filter((event: any) => event.staffIndex !== 0),
        {
          id: createEventId(),
          startTick: 0,
          durationTicks: 3840,
          staffIndex: 0,
          voice: 1,
          notes: pitchesForStaff.map((scientific) => ({
            scientific,
            midi: Note.midi(scientific) ?? 60,
          })),
        },
      ];
      return next;
    });
  };'''

s = s[:start] + new + s[end:]

old = 'if (data.score?.measures) setScore(data.score);'
assert old in s, "Save-slot reference not found"
s = s.replace(old, 'if (data.score?.parts?.[0]?.measures) setScore(data.score);', 1)

old = 'score?.measures?.length'
assert s.count(old) == 6, f"Expected 6 counters, found {s.count(old)}"
s = s.replace(old, 'score?.parts?.[0]?.measures?.length')

p.write_text(s)
print("PATCH APPLIED SUCCESSFULLY")
