# How to link DocsGPT_ReJg chat to Obsidian

## Overview

Using the purple **Obsidian** button (same link function as DocsGPT_ReJ):

1. Optionally **ingest** documents listed in an **Ingest** note (upload + train, like Sources → Upload New → Upload File → Train).
2. Load the **Request** note into the chat input.
3. After each reply, append **Answer / Reasoning / Tool Calls / Follow-ups** into the same folder.

Normal chat works without Obsidian.

---

## One-time setup

1. Docker stack for DocsGPT_ReJg:

   ```bash
   cd ~/DocsGPT_ReJg
   docker compose up -d --build   # first time only
   # later: docker compose up -d
   ```

   UI: **http://localhost:5175** · API: **http://localhost:7093**

2. Obsidian bridge (leave running):

   ```bash
   python3 ~/DocsGPT_ReJg/obsidian_bridge/server.py
   ```

   Listens on **http://localhost:7097**.

---

## Vault folder layout

```text
YourVault/
  MyChatFolder/
    Ingest.md      ← optional: host file paths to train first
    Request.md     ← required: first chat prompt
    Answer.md      ← written/appended by the app
    Reasoning.md
    Follow-ups.md
    ...
```

### Ingest.md (optional)

One **file path per line** (absolute paths recommended). Blank lines and `#` comments ignored.

```text
# Documents to train before answering
/home/you/docs/spec.pdf
/home/you/docs/notes.docx
```

Paths must be readable by the bridge (under your home directory / allowed vault roots).

### Request.md (required)

```text
What are the main risks described in the ingested documents?
```

---

## User flow

1. Open **http://localhost:5175**
2. Click purple **Obsidian**
3. Enter vault path + chat folder name
4. **Load Request into chat**

Then the app:

| Step | Behavior |
|------|----------|
| If **Ingest** exists | Read each listed path → `POST /api/upload` (same as Sources upload + train) → wait until indexing finishes → select the new source |
| Always | Load **Request** into the chat input |
| After you Send | Append Turn N notes to the folder (as in ReJ) |

If **Ingest** is missing, only **Request** is loaded (same as ReJ).

If **Ingest** lists paths that do not exist, you get an error (or only missing paths are skipped when some resolve — resolved files still ingest).

---

## Disconnect

**Disconnect Obsidian** in the dialog stops write-back. It does not remove sources already trained.

---

## Ports (standalone ReJg)

| Service | Port |
|---------|------|
| Frontend | **5175** |
| Backend | **7093** |
| Postgres | 5434 |
| Redis | 6381 |
| Obsidian bridge | **7097** |

These avoid clashing with DocsGPT (5173/7091) and DocsGPT_ReJ (5174/7092).
