# DocsGPT_ReJg

Customized fork of DocsGPT with front-page display controls:

- **Font size** — S / M / L / XL (scales the whole UI; stored in `localStorage`)
- **Black on white / White on black** — graphic theme toggle
- **Obsidian** — setup button (placeholder; behavior to be defined next)

## Run (separate ports from original DocsGPT)

| Service  | DocsGPT | DocsGPT_ReJg |
|----------|---------|------------|
| Frontend | 5173    | **5174**   |
| Backend  | 7091    | **7092**   |
| Postgres | 5432    | **5433**   |
| Redis    | 6379    | **6380**   |

```bash
cd ~/DocsGPT_ReJg
docker compose up -d --build
```

Open: http://localhost:5174

Stop:

```bash
docker compose down
```
