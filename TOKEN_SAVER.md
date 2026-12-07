# TOKEN_SAVER.md — keep sessions short and cheap

Ved has limited agent quota and must not run out mid-task. Follow these rules in every session.

## Output
- Answer in 5 lines or fewer unless asked for more. No preambles, no recaps, no "I will now...".
- Do NOT paste code into chat. Edit the files directly and say only which files changed.
- Do NOT paste long logs or command output. Quote only the 3-5 relevant lines.
- Never explain basic Go or concepts Ved did not ask about.

## Reading
- Do NOT read whole files or list the whole repo. Open only the file and line range needed.
- Read `PROGRESS.md` first. Read `docs/` files only when the current task needs them (one section, not all).
- Do not re-read a file you already read in this session unless it changed.
- No broad web searches. Check one official doc page when needed.

## Working
- One small task per session. Finish it, test it, stop.
- Make the smallest edit that works. No refactors, renames, or "improvements" that were not asked for.
- Run one build or test command at a time, and fix the first error before running again.
- If a task needs more than about 10 steps, stop and ask Ved to split it.
- If stuck after two attempts, stop and say what you tried in 3 lines. Do not loop.

## Before stopping (always)
Update `PROGRESS.md` (see template in that file): what is done, what is next, any open problem.
Keep it under 15 lines so the next session can start from it cheaply.

## Ved's side (how to save quota)
- Start a NEW chat for each task. Long chats cost more every message.
- Begin with: "Read PROGRESS.md and TOKEN_SAVER.md. Task: <one task>."
- Use @file references instead of pasting code.
- Use a lighter or faster model for small edits, the strongest model only for hard design or debugging.
- When the agent starts rambling or looping, stop it and start a new chat.
