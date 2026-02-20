const state = {
  meta: null,
  branches: [],
  branch: null,
  commits: [],
  edges: [],
  nextCursor: null,
  loading: false,
  selected: null,
  searchTerm: '',
  searchResults: [],
  zoom: 1,
  panX: 28,
  panY: 24,
  dragging: false,
  dragStart: null,
  rowHeight: 24,
  laneWidth: 18,
  indexByHash: new Map()
};

const colorPalette = ['#c45f2d', '#2f6b9a', '#5f8f3e', '#814f95', '#a25242', '#257a66', '#8e7627'];

const els = {
  meta: document.getElementById('meta'),
  branchList: document.getElementById('branchList'),
  branchFilter: document.getElementById('branchFilter'),
  reloadBranches: document.getElementById('reloadBranches'),
  loadMore: document.getElementById('loadMore'),
  countInfo: document.getElementById('countInfo'),
  details: document.getElementById('commitDetails'),
  search: document.getElementById('search'),
  results: document.getElementById('searchResults'),
  canvasWrap: document.getElementById('canvasWrap'),
  canvas: document.getElementById('graphCanvas'),
  tooltip: document.getElementById('tooltip')
};

const ctx = els.canvas.getContext('2d');

function resizeCanvas() {
  const rect = els.canvasWrap.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  els.canvas.width = Math.floor(rect.width * ratio);
  els.canvas.height = Math.floor(rect.height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  draw();
}

function laneX(lane) {
  return state.panX + lane * state.laneWidth * state.zoom;
}

function rowY(index) {
  return state.panY + index * state.rowHeight * state.zoom;
}

function getVisibleRange(paddingRows = 10) {
  const h = els.canvas.clientHeight;
  const top = Math.floor(-state.panY / (state.rowHeight * state.zoom) - paddingRows);
  const bottom = Math.ceil((h - state.panY) / (state.rowHeight * state.zoom) + paddingRows);
  const start = Math.max(0, top);
  const end = Math.min(state.commits.length - 1, Math.max(0, bottom));
  return { start, end };
}

function draw() {
  const w = els.canvas.clientWidth;
  const h = els.canvas.clientHeight;
  ctx.clearRect(0, 0, w, h);

  if (state.commits.length === 0) {
    return;
  }

  const { start, end } = getVisibleRange(12);

  for (const edge of state.edges) {
    const fromIdx = state.indexByHash.get(edge.from);
    const toIdx = state.indexByHash.get(edge.to);
    if (fromIdx === undefined || toIdx === undefined) {
      continue;
    }
    if (fromIdx < start && toIdx < start) continue;
    if (fromIdx > end && toIdx > end) continue;

    const x1 = laneX(edge.fromLane);
    const y1 = rowY(fromIdx);
    const x2 = laneX(edge.toLane);
    const y2 = rowY(toIdx);

    ctx.strokeStyle = colorPalette[Math.abs(edge.fromLane) % colorPalette.length];
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    const midY = (y1 + y2) / 2;
    ctx.bezierCurveTo(x1, midY, x2, midY, x2, y2);
    ctx.stroke();
  }

  const drawLabels = state.zoom >= 0.75;
  for (let i = start; i <= end; i += 1) {
    const commit = state.commits[i];
    if (!commit) continue;

    const x = laneX(commit.lane || 0);
    const y = rowY(i);
    const selected = state.selected?.hash === commit.hash;

    ctx.fillStyle = selected ? '#111' : colorPalette[(commit.lane || 0) % colorPalette.length];
    ctx.beginPath();
    ctx.arc(x, y, selected ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();

    if (drawLabels) {
      ctx.fillStyle = '#2a251d';
      ctx.font = `${12 * state.zoom}px IBM Plex Sans, sans-serif`;
      ctx.fillText(`${commit.shortHash} ${commit.subject}`, x + 14, y + 4);
    }
  }
}

function commitUnderCursor(clientX, clientY) {
  const rect = els.canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;

  const row = Math.round((y - state.panY) / (state.rowHeight * state.zoom));
  const start = Math.max(0, row - 6);
  const end = Math.min(state.commits.length - 1, row + 6);

  let closest = null;
  let closestDist = Infinity;

  for (let i = start; i <= end; i += 1) {
    const commit = state.commits[i];
    if (!commit) continue;

    const cx = laneX(commit.lane || 0);
    const cy = rowY(i);
    const d = Math.hypot(cx - x, cy - y);
    if (d < closestDist) {
      closestDist = d;
      closest = { commit, x: cx, y: cy, row: i };
    }
  }

  return closestDist < 10 ? closest : null;
}

function renderMeta() {
  if (!state.meta) return;
  els.meta.textContent = `Repo: ${state.meta.rootPath}\nHEAD: ${state.meta.head}\nDefault: ${state.meta.defaultBranch}`;
}

function renderBranches() {
  const filter = els.branchFilter.value.trim().toLowerCase();
  const visible = state.branches.filter((branch) => branch.name.toLowerCase().includes(filter));

  els.branchList.innerHTML = '';
  for (const branch of visible) {
    const item = document.createElement('div');
    item.className = 'branch-item';
    const active = branch.name === state.branch ? ' (focused)' : '';
    item.innerHTML = `<div><strong>${branch.name}</strong>${active}</div><div>${branch.headHash.slice(0, 10)}</div>`;
    const button = document.createElement('button');
    button.className = 'secondary';
    button.textContent = 'Focus';
    button.onclick = async () => {
      state.branch = branch.name;
      state.nextCursor = null;
      state.commits = [];
      state.edges = [];
      state.indexByHash = new Map();
      await loadCommits(true);
      await fetchSearchResults();
      renderBranches();
    };
    item.appendChild(button);
    els.branchList.appendChild(item);
  }
}

function renderSearchResults() {
  const q = state.searchTerm.trim();
  if (!q) {
    els.results.innerHTML = '';
    return;
  }

  els.results.innerHTML = '';
  for (const commit of state.searchResults) {
    const item = document.createElement('div');
    item.className = 'result-item';
    item.innerHTML = `<strong>${commit.shortHash}</strong> ${commit.subject}<br/><small>${commit.authorName}</small>`;
    item.onclick = async () => {
      await ensureCommitVisible(commit.hash);
      await selectCommit(commit.hash);
      const idx = state.commits.findIndex((c) => c.hash === commit.hash);
      if (idx >= 0) {
        state.panY = Math.max(30 - idx * state.rowHeight * state.zoom, -99999);
        draw();
      }
    };
    els.results.appendChild(item);
  }
}

function renderDetails(commit, diff = null) {
  const parentList = commit.parents.join(', ') || '(none)';
  const fileLines = (commit.files || []).map((f) => `${f.status} ${f.path}`).join('\n') || '(no files)';
  const refs = (commit.refs || []).join(', ') || '(none)';
  const diffText = diff ? `\n\nDiff:\n${diff.text}` : '';

  els.details.textContent =
    `short: ${commit.shortHash}\n` +
    `hash: ${commit.hash}\n` +
    `author: ${commit.authorName} <${commit.authorEmail}>\n` +
    `date: ${commit.dateIso}\n` +
    `refs: ${refs}\n` +
    `parents: ${parentList}\n\n` +
    `${commit.subject}\n${commit.body || ''}\n\n` +
    `Files changed:\n${fileLines}${diffText}`;

  const diffBtn = document.createElement('button');
  diffBtn.textContent = 'Load Diff Preview';
  diffBtn.onclick = async () => {
    const res = await fetch(`/api/diff/${commit.hash}`);
    const payload = await res.json();
    renderDetails(commit, payload);
  };
  els.details.prepend(diffBtn);
}

async function selectCommit(hash) {
  const res = await fetch(`/api/commit/${hash}`);
  const payload = await res.json();
  if (!payload.commit) return;
  state.selected = payload.commit;
  renderDetails(payload.commit);
  draw();
}

async function loadMeta() {
  const res = await fetch('/api/meta');
  state.meta = await res.json();
  state.branch = state.meta.defaultBranch;
  renderMeta();
}

async function loadBranches() {
  const res = await fetch('/api/branches');
  const payload = await res.json();
  state.branches = payload.branches || [];
  renderBranches();
}

async function loadCommits(reset = false) {
  if (state.loading) return;
  state.loading = true;

  const params = new URLSearchParams({ limit: '500' });
  if (state.branch) params.set('branch', state.branch);
  if (state.nextCursor && !reset) params.set('cursor', state.nextCursor);

  const res = await fetch(`/api/commits?${params.toString()}`);
  const payload = await res.json();

  const known = new Set(state.commits.map((commit) => commit.hash));
  for (const commit of payload.nodes || []) {
    if (!known.has(commit.hash)) {
      state.indexByHash.set(commit.hash, state.commits.length);
      state.commits.push(commit);
    }
  }

  const edgeKey = new Set(state.edges.map((edge) => `${edge.from}:${edge.to}`));
  for (const edge of payload.edges || []) {
    const key = `${edge.from}:${edge.to}`;
    if (!edgeKey.has(key)) state.edges.push(edge);
  }

  state.nextCursor = payload.nextCursor;
  els.countInfo.textContent = `${state.commits.length} / ${payload.total || state.commits.length}`;

  if (!state.selected && state.commits.length > 0) {
    await selectCommit(state.commits[0].hash);
  }

  state.loading = false;
  draw();
}

async function ensureCommitVisible(hash) {
  if (state.indexByHash.has(hash)) {
    return;
  }

  let safety = 0;
  while (!state.indexByHash.has(hash) && state.nextCursor && safety < 30) {
    await loadCommits(false);
    safety += 1;
  }
}

async function fetchSearchResults() {
  const q = state.searchTerm.trim();
  if (!q) {
    state.searchResults = [];
    renderSearchResults();
    return;
  }

  const params = new URLSearchParams({ q, limit: '40' });
  if (state.branch) params.set('branch', state.branch);

  const res = await fetch(`/api/search?${params.toString()}`);
  const payload = await res.json();
  state.searchResults = payload.results || [];
  renderSearchResults();
}

function setupInteractions() {
  els.canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.1 : 0.92;
    state.zoom = Math.max(0.55, Math.min(2.4, state.zoom * factor));

    if (!state.loading && state.nextCursor && event.deltaY > 0) {
      const projectedBottom = (els.canvas.clientHeight - state.panY) / (state.rowHeight * state.zoom);
      if (projectedBottom > state.commits.length - 80) {
        loadCommits(false);
      }
    }

    draw();
  });

  els.canvas.addEventListener('mousedown', (event) => {
    state.dragging = true;
    state.dragStart = { x: event.clientX, y: event.clientY, panX: state.panX, panY: state.panY };
  });

  window.addEventListener('mouseup', () => {
    state.dragging = false;
    state.dragStart = null;
  });

  window.addEventListener('mousemove', (event) => {
    if (state.dragging && state.dragStart) {
      state.panX = state.dragStart.panX + (event.clientX - state.dragStart.x);
      state.panY = state.dragStart.panY + (event.clientY - state.dragStart.y);
      draw();
      return;
    }

    const hit = commitUnderCursor(event.clientX, event.clientY);
    if (!hit) {
      els.tooltip.style.display = 'none';
      return;
    }

    els.tooltip.style.display = 'block';
    els.tooltip.style.left = `${event.clientX - els.canvas.getBoundingClientRect().left}px`;
    els.tooltip.style.top = `${event.clientY - els.canvas.getBoundingClientRect().top}px`;
    els.tooltip.textContent = `${hit.commit.subject} | ${hit.commit.authorName} | ${hit.commit.dateIso}`;
  });

  els.canvas.addEventListener('click', async (event) => {
    const hit = commitUnderCursor(event.clientX, event.clientY);
    if (hit) {
      await selectCommit(hit.commit.hash);
    }
  });
}

function debounce(fn, ms = 180) {
  let t = null;
  return (...args) => {
    if (t) clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

async function init() {
  setupInteractions();
  resizeCanvas();

  window.addEventListener('resize', resizeCanvas);
  els.loadMore.onclick = () => loadCommits(false);
  els.reloadBranches.onclick = () => loadBranches();
  els.branchFilter.addEventListener('input', () => renderBranches());
  els.search.addEventListener(
    'input',
    debounce(async (event) => {
      state.searchTerm = event.target.value;
      await fetchSearchResults();
    })
  );

  await loadMeta();
  await loadBranches();
  await loadCommits(true);
}

init();
