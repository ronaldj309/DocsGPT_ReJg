# Obsidian bridge (DocsGPT_ReJg)

Small local service so the browser can read/write notes in your Obsidian vault.

## Start

```bash
python3 ~/DocsGPT_ReJg/obsidian_bridge/server.py
# or
~/DocsGPT_ReJg/obsidian_bridge/start.sh
```

Listens on **http://localhost:7097**.

## Vault layout expected by DocsGPT_ReJg

```
MyVault/
  MyChatFolder/          ← name you enter in the dialog
    Request.md           ← required; loaded into the chat input (first prompt)
    Follow-ups.md        ← each later user message appended as Turn N
    Reasoning.md         ← appended per turn (if model shared thought)
    Answer.md            ← appended per turn
    Tool Calls.md        ← appended if tools ran
    Sources.md           ← optional, appended
    Chat Meta.md         ← short metadata per turn
```

Further messages in the **same chat** while Obsidian is linked **append**
new `## Turn N` sections into those notes (they do not overwrite earlier turns).

## Demo folder

A sample folder is created at:

`~/Obsidian/DocsGPT_ReJg_Demo/Request.md`

Use vault `/home/ronaldj309/Obsidian` and folder `DocsGPT_ReJg_Demo` in the UI.
