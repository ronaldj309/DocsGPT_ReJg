# DocsGPT_ReJg

Fork of **DocsGPT_ReJ** with an extra Obsidian capability:

- Optional **`Ingest`** note in the chat folder lists host file paths  
- On **Load Request**, those files are **uploaded and trained** first (equivalent to Sources → Upload New → Upload File → Train)  
- Then **Request** is loaded into the chat input as before  
- Multi-turn answers still append to Obsidian notes  

## Ports (standalone)

| Service | Port |
|---------|------|
| Frontend | **5175** |
| Backend | **7093** |
| Postgres | 5434 |
| Redis | 6381 |
| Obsidian bridge | **7097** |

## Install

```bash
git clone <your-repo-url> DocsGPT_ReJg   # or copy this folder
cd DocsGPT_ReJg
cp .env-template .env
echo "INTERNAL_KEY=$(openssl rand -hex 32)" >> .env
docker compose up -d --build    # first time
# later / after reboot:
docker compose up -d
```

Open **http://localhost:5175**

Optional Obsidian:

```bash
python3 obsidian_bridge/server.py
```

See [HOW_TO_OBSIDIAN_LINK.md](./HOW_TO_OBSIDIAN_LINK.md).

## Based on

- [DocsGPT](https://github.com/arc53/DocsGPT)  
- DocsGPT_ReJ (UI + Obsidian Request write-back)  
