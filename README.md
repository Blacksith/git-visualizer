# git-visualizer

![gitviz logo](logo.png)

## English

`git-visualizer` is a local-first, read-only Git DAG visualizer with CLI + web UI.

### Features (MVP)

- Starts a local server from CLI and opens browser automatically
- Branch list + focus branch filter
- Commit graph (nodes + branch/merge edges)
- Zoom (wheel), pan (drag), hover tooltip, commit select
- Search by hash/message/author (server-side endpoint)
- Commit details (hash, author, date, message, parents, changed files)
- Diff preview with truncation (`200KB` / `2000` lines by default)
- Lazy loading via paginated `/api/commits`
- Viewport-oriented canvas rendering for large histories

### Install

```bash
npm install
npm run build
npm link
```

Run:

```bash
gitviz
gitviz --port 3030
gitviz --repo ../myrepo
gitviz --since "2025-01-01"
gitviz --max-commits 10000
gitviz --branch main
```

### CLI

```bash
gitviz
  --repo path/to/repo
  --port 3030
  --since "2025-01-01"
  --max-commits 10000
  --branch main
```

### API

- `GET /api/meta`
- `GET /api/branches`
- `GET /api/commits?branch=&since=&cursor=&limit=`
- `GET /api/commit/:hash`
- `GET /api/search?q=&branch=&limit=`
- `GET /api/diff/:hash`

### Config (`gitviz.config.json`)

```json
{
  "ignoreRefs": ["origin/*"],
  "maxCommitsDefault": 10000,
  "diffMaxBytes": 200000,
  "serverPort": 3030
}
```

### Exit codes

- `0`: success
- `1`: not a git repo / read failure
- `2`: git missing or incompatible

### Tests

```bash
npm test
```

### Demo Screens

![Graph demo](docs/demo-graph.svg)
![Details demo](docs/demo-details.svg)

## Українська

`git-visualizer` — локальний read-only візуалізатор Git DAG з CLI + web UI.

### Можливості (MVP)

- Запускає локальний сервер з CLI і автоматично відкриває браузер
- Список гілок + фокус по вибраній гілці
- Граф комітів (вузли + ребра гілок/merge)
- Zoom (колесо), pan (drag), tooltip на hover, вибір коміту
- Пошук за hash/message/author (серверний endpoint)
- Деталі коміту (hash, автор, дата, message, parents, changed files)
- Diff preview з обрізанням (`200KB` / `2000` рядків за замовчуванням)
- Lazy loading через пагінований `/api/commits`
- Canvas-рендер з орієнтацією на viewport для великих історій

### Встановлення

```bash
npm install
npm run build
npm link
```

Запуск:

```bash
gitviz
gitviz --port 3030
gitviz --repo ../myrepo
gitviz --since "2025-01-01"
gitviz --max-commits 10000
gitviz --branch main
```

### Параметри CLI

```bash
gitviz
  --repo path/to/repo
  --port 3030
  --since "2025-01-01"
  --max-commits 10000
  --branch main
```

### API

- `GET /api/meta`
- `GET /api/branches`
- `GET /api/commits?branch=&since=&cursor=&limit=`
- `GET /api/commit/:hash`
- `GET /api/search?q=&branch=&limit=`
- `GET /api/diff/:hash`

### Конфіг (`gitviz.config.json`)

```json
{
  "ignoreRefs": ["origin/*"],
  "maxCommitsDefault": 10000,
  "diffMaxBytes": 200000,
  "serverPort": 3030
}
```

### Коди виходу

- `0`: успіх
- `1`: шлях не є git-репозиторієм / помилка читання
- `2`: git відсутній або несумісний

### Тести

```bash
npm test
```

### Демо-скріни

![Graph demo](docs/demo-graph.svg)
![Details demo](docs/demo-details.svg)
