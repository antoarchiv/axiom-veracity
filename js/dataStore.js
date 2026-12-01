/**
 * AXIOM — Progressive Data & WebP Atlas Store
 * Handles manifest/exhibits loading, progressive 8-shard Knowledge Graph ingestion,
 * instant adjacency traversal (1-hop & 2-hop), fast ranked search, and 16x16 WebP sprite atlas mapping.
 */

export const TAXONOMY_FALLBACK = [
  { id: 0, key: 'authentic',        name: 'Authentic / Verified',    color: '#34d399' },
  { id: 1, key: 'manipulated',      name: 'Manipulated Media',       color: '#a78bfa' },
  { id: 2, key: 'false_connection', name: 'False Connection',        color: '#f59e0b' },
  { id: 3, key: 'fabricated',       name: 'Fabricated & Rumor',      color: '#fb7185' },
  { id: 4, key: 'satire',           name: 'Satire & Parody',         color: '#38bdf8' },
  { id: 5, key: 'propaganda',       name: 'Misleading & Propaganda', color: '#f97316' },
  { id: 6, key: 'imposter',         name: 'Imposter / Synthetic',    color: '#e879f9' },
];

export const SOURCE_META = [
  { code: 0, id: 'reddit',      name: 'Reddit / Fakeddit', short: 'REDDIT', color: '#e6c280' },
  { code: 1, id: 'twitter',     name: 'Twitter / PHEME',   short: 'TWITTER', color: '#38bdf8' },
  { code: 2, id: 'fakenewsnet', name: 'FakeNewsNet',       short: 'FNN',     color: '#fb7185' },
  { code: 3, id: 'cross',       name: 'Cross-Platform',    short: 'CROSS',   color: '#a78bfa' },
];

export const NODE_TYPE_META = [
  { code: 0, key: 'sample',    name: 'Archival Sample' },
  { code: 1, key: 'entity',    name: 'Extracted Entity' },
  { code: 2, key: 'visual',    name: 'Visual Reuse Cluster' },
  { code: 3, key: 'narrative', name: 'Narrative Hub' },
  { code: 4, key: 'platform',  name: 'Platform Hub' },
];

export const EDGE_TYPE_META = [
  { code: 0, key: 'entity',    name: 'Entity Link',       color: '#e6c280' },
  { code: 1, key: 'visual',    name: 'Visual Reuse',      color: '#38bdf8' },
  { code: 2, key: 'narrative', name: 'Narrative Cluster', color: '#a78bfa' },
  { code: 3, key: 'platform',  name: 'Platform Anchor',   color: '#94a3b8' },
];

const SOURCE_ID_TO_CODE = {
  reddit: 0,
  twitter: 1,
  fakenewsnet: 2,
  cross: 3,
};

export function createDataStore(baseUrl = '') {
  const prefix = baseUrl ? baseUrl.replace(/\/+$/, '') + '/' : '';

  let manifest = null;
  let exhibits = null;
  let corePromise = null;

  const loadedShards = new Set();
  const shardFetchPromises = new Map();
  let ingestQueue = Promise.resolve();
  let loadedMaxShard = -1;

  /** @type {Array<object>} */
  const nodes = [];
  /** @type {Map<string, object>} */
  const nodeById = new Map();
  /** @type {Array<[number, number, number]>} */
  const edges = [];
  /** @type {Map<number, Array<{ neighborIdx: number, edgeType: number }>>} */
  const adj = new Map();

  async function fetchJson(relPath) {
    const res = await fetch(prefix + relPath);
    if (!res.ok) {
      throw new Error(`Failed to fetch ${relPath} (${res.status})`);
    }
    return res.json();
  }

  async function loadCore() {
    if (manifest && exhibits) {
      return { manifest, exhibits };
    }
    if (!corePromise) {
      corePromise = Promise.all([
        fetchJson('data/manifest.json'),
        fetchJson('data/exhibits.json'),
      ])
        .then(([m, e]) => {
          manifest = m;
          exhibits = e;
          return { manifest, exhibits };
        })
        .catch((err) => {
          corePromise = null;
          throw err;
        });
    }
    return corePromise;
  }

  function fetchShardRaw(shardIdx) {
    if (shardFetchPromises.has(shardIdx)) {
      return shardFetchPromises.get(shardIdx);
    }
    const file =
      manifest?.shards?.[shardIdx]?.file || `data/shards/shard_${shardIdx}.json`;
    const p = fetchJson(file).catch((err) => {
      shardFetchPromises.delete(shardIdx);
      throw err;
    });
    shardFetchPromises.set(shardIdx, p);
    return p;
  }

  function ingestShardData(shardIdx, data) {
    if (loadedShards.has(shardIdx)) return;

    const rawNodes = data?.nodes || [];
    for (let i = 0; i < rawNodes.length; i++) {
      const r = rawNodes[i];
      const id = r[0];
      if (nodeById.has(id)) continue;

      const idx = nodes.length;
      const type = r[1] | 0;
      const src = r[2] | 0;
      const tax = r[3] | 0;
      const x = +r[4] || 0;
      const y = +r[5] || 0;
      const z = +r[6] || 0;
      const deg = r[7] | 0;
      const label = r[8] || id;
      const snippet = r[9] || '';
      const orig = r[10] || '';
      const atlasSheet = typeof r[11] === 'number' ? r[11] : -1;
      const atlasSlot = typeof r[12] === 'number' ? r[12] : -1;
      const feat = r[13] || '';

      const node = {
        idx,
        id,
        type,
        src,
        tax,
        x,
        y,
        z,
        deg,
        label,
        snippet,
        orig,
        atlasSheet,
        atlasSlot,
        feat,
        hasVisualEdge: type === 2,
        _lcLabel: label.toLowerCase(),
        _lcOrig: orig.toLowerCase(),
        _lcId: id.toLowerCase(),
        _lcSnippet: snippet.toLowerCase(),
      };

      nodes.push(node);
      nodeById.set(id, node);
      adj.set(idx, []);
    }

    const rawEdges = data?.edges || [];
    for (let i = 0; i < rawEdges.length; i++) {
      const e = rawEdges[i];
      const uNode = nodeById.get(e[0]);
      const vNode = nodeById.get(e[1]);
      if (!uNode || !vNode) continue;

      const edgeType = e[2] | 0;
      const uIdx = uNode.idx;
      const vIdx = vNode.idx;

      edges.push([uIdx, vIdx, edgeType]);
      adj.get(uIdx).push({ neighborIdx: vIdx, edgeType });
      adj.get(vIdx).push({ neighborIdx: uIdx, edgeType });

      if (edgeType === 1) {
        uNode.hasVisualEdge = true;
        vNode.hasVisualEdge = true;
      }
    }

    loadedShards.add(shardIdx);
    if (shardIdx > loadedMaxShard) {
      loadedMaxShard = shardIdx;
    }
  }

  async function loadUpToShard(maxShardIndex, onProgress) {
    if (!manifest) {
      await loadCore();
    }
    const totalShards = manifest?.shards?.length || 8;
    const targetMax = Math.max(0, Math.min(maxShardIndex | 0, totalShards - 1));

    const toFetch = [];
    for (let s = 0; s <= targetMax; s++) {
      if (!loadedShards.has(s)) {
        toFetch.push(s);
      }
    }

    if (toFetch.length === 0) {
      return {
        loadedMaxShard,
        nodeCount: nodes.length,
        edgeCount: edges.length,
      };
    }

    // Kick off all missing shard fetches in parallel
    const fetchedPairs = toFetch.map((s) => ({
      shardIdx: s,
      promise: fetchShardRaw(s),
    }));

    // Serialize ingestion in ascending shard order so edges always find lower-shard nodes
    const runIngest = ingestQueue.then(async () => {
      let done = 0;
      for (const item of fetchedPairs) {
        const data = await item.promise;
        ingestShardData(item.shardIdx, data);
        done++;
        if (typeof onProgress === 'function') {
          onProgress({
            shard: item.shardIdx,
            completed: done,
            total: fetchedPairs.length,
            nodeCount: nodes.length,
            edgeCount: edges.length,
          });
        }
      }
      return {
        loadedMaxShard,
        nodeCount: nodes.length,
        edgeCount: edges.length,
      };
    });

    ingestQueue = runIngest.catch(() => {});
    return runIngest;
  }

  function matchesFilters(node, filters) {
    if (!filters) return true;

    // Platform / Source filter
    if (filters.source && filters.source !== 'all') {
      const targetCode =
        typeof filters.source === 'number'
          ? filters.source
          : SOURCE_ID_TO_CODE[String(filters.source).toLowerCase()];
      if (targetCode !== undefined) {
        // Keep cross-platform narrative hubs only if node.src matches or explicitly unfiltered
        if (node.src !== targetCode) return false;
      }
    }

    // Veracity filter
    if (filters.veracity && filters.veracity !== 'all') {
      if (filters.veracity === 'authentic' && node.tax !== 0) return false;
      if (filters.veracity === 'disinfo' && node.tax === 0) return false;
    }

    // Taxonomy 7-class filter
    if (
      filters.taxonomy !== undefined &&
      filters.taxonomy !== null &&
      filters.taxonomy !== 'all'
    ) {
      const tid = Number(filters.taxonomy);
      if (!Number.isNaN(tid) && node.tax !== tid) return false;
    }

    // Node type filter
    const nType = filters.nodeType ?? filters.type;
    if (nType && nType !== 'all') {
      if (nType === 'samples' && node.type !== 0) return false;
      if (nType === 'entities' && node.type !== 1) return false;
      if (nType === 'visual' && node.type !== 2 && !node.hasVisualEdge) return false;
      if (nType === 'hubs' && node.type < 2) return false;
    }

    return true;
  }

  function search(query, filters = null, limit = 24) {
    const q = (query || '').trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const results = [];

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (filters && !matchesFilters(n, filters)) continue;

      let score = 0;
      if (!q) {
        // Default discovery ranking: hubs, visual clusters, high-degree entities & featured samples
        score =
          (n.type === 3 ? 600 : n.type === 2 ? 520 : n.type === 4 ? 480 : n.type === 1 ? 260 : 40) +
          Math.min(300, Math.log1p(n.deg) * 55) +
          (n.feat ? 90 : 0);
      } else {
        const lbl = n._lcLabel;
        const orig = n._lcOrig;
        const id = n._lcId;
        const snip = n._lcSnippet;

        if (lbl === q || id === q || orig === q) {
          score += 2400;
        } else if (lbl.startsWith(q) || orig.startsWith(q) || id.startsWith(q)) {
          score += 1100;
        } else if (lbl.includes(q)) {
          score += 560;
        } else if (id.includes(q) || orig.includes(q)) {
          score += 360;
        } else if (snip.includes(q)) {
          score += 160;
        } else if (tokens.length > 1) {
          let allHit = true;
          let tokScore = 0;
          for (let t = 0; t < tokens.length; t++) {
            const tk = tokens[t];
            if (lbl.includes(tk)) {
              tokScore += 180;
            } else if (orig.includes(tk) || id.includes(tk)) {
              tokScore += 110;
            } else if (snip.includes(tk)) {
              tokScore += 55;
            } else {
              allHit = false;
              break;
            }
          }
          if (!allHit) continue;
          score += tokScore;
        } else {
          continue;
        }

        // Priority weighting: entities & hubs & high degree rise cleanly
        if (n.type === 3) score += 210;
        else if (n.type === 2) score += 190;
        else if (n.type === 4) score += 170;
        else if (n.type === 1) score += 145;
        else score += 20;

        score += Math.min(240, Math.log1p(n.deg) * 38);
        if (n.feat || n.atlasSheet >= 0) score += 22;
      }

      if (results.length < limit) {
        results.push({ node: n, score });
        if (results.length === limit) {
          results.sort((a, b) => b.score - a.score);
        }
      } else if (score > results[limit - 1].score) {
        results[limit - 1] = { node: n, score };
        // Insertion bubble up to keep top-K sorted in O(K)
        let k = limit - 1;
        while (k > 0 && results[k].score > results[k - 1].score) {
          const tmp = results[k - 1];
          results[k - 1] = results[k];
          results[k] = tmp;
          k--;
        }
      }
    }

    if (results.length < limit) {
      results.sort((a, b) => b.score - a.score);
    }
    return results.map((r) => r.node);
  }

  function getAtlasStyle(node) {
    if (!node) return { mode: 'none' };

    if (node.feat) {
      return {
        mode: 'img',
        src: prefix + node.feat,
      };
    }

    if (
      typeof node.atlasSheet === 'number' &&
      node.atlasSheet >= 0 &&
      typeof node.atlasSlot === 'number' &&
      node.atlasSlot >= 0
    ) {
      const cols = manifest?.atlas?.gridCols || 16;
      const rows = manifest?.atlas?.gridRows || 16;
      const col = node.atlasSlot % cols;
      const row = Math.floor(node.atlasSlot / cols);
      const xPct = cols > 1 ? (col / (cols - 1)) * 100 : 0;
      const yPct = rows > 1 ? (row / (rows - 1)) * 100 : 0;
      const url = `${prefix}data/atlases/atlas_${node.atlasSheet}.webp`;

      return {
        mode: 'atlas',
        sheet: node.atlasSheet,
        slot: node.atlasSlot,
        col,
        row,
        url,
        backgroundImage: `url("${url}")`,
        backgroundSize: `${cols * 100}% ${rows * 100}%`,
        backgroundPosition: `${xPct.toFixed(4)}% ${yPct.toFixed(4)}%`,
        backgroundRepeat: 'no-repeat',
      };
    }

    return { mode: 'none' };
  }

  function getTaxonomy(taxId) {
    const list = manifest?.taxonomy || TAXONOMY_FALLBACK;
    return list[taxId] || TAXONOMY_FALLBACK[taxId] || TAXONOMY_FALLBACK[0];
  }

  function getSourceMeta(srcCode) {
    return SOURCE_META[srcCode] || SOURCE_META[3];
  }

  function getNodeTypeMeta(typeCode) {
    return NODE_TYPE_META[typeCode] || NODE_TYPE_META[0];
  }

  function getEdgeTypeMeta(edgeType) {
    return EDGE_TYPE_META[edgeType] || EDGE_TYPE_META[0];
  }

  function getNeighborhood(nodeIdx, max2HopEdges = 520) {
    const hop1Set = new Set();
    const hop2Set = new Set();
    const hop1Edges = [];
    const hop2Edges = [];
    const visualEdges = [];

    const direct = adj.get(nodeIdx) || [];
    for (let i = 0; i < direct.length; i++) {
      const { neighborIdx, edgeType } = direct[i];
      hop1Set.add(neighborIdx);
      if (edgeType === 1) {
        visualEdges.push([nodeIdx, neighborIdx, edgeType]);
      } else {
        hop1Edges.push([nodeIdx, neighborIdx, edgeType]);
      }
    }

    // Gather 2-hop ripples prioritizing visual & entity connections, bounded for visual clarity
    const directSorted = direct.slice().sort((a, b) => {
      if (a.edgeType === 1 && b.edgeType !== 1) return -1;
      if (b.edgeType === 1 && a.edgeType !== 1) return 1;
      return (nodes[b.neighborIdx]?.deg || 0) - (nodes[a.neighborIdx]?.deg || 0);
    });

    const maxPerHop1 = directSorted.length > 40 ? 10 : 28;
    for (let i = 0; i < directSorted.length && hop2Edges.length < max2HopEdges; i++) {
      const midIdx = directSorted[i].neighborIdx;
      const second = adj.get(midIdx) || [];
      let addedForMid = 0;
      for (let j = 0; j < second.length && addedForMid < maxPerHop1 && hop2Edges.length < max2HopEdges; j++) {
        const { neighborIdx: dstIdx, edgeType } = second[j];
        if (dstIdx === nodeIdx || hop1Set.has(dstIdx)) continue;
        hop2Set.add(dstIdx);
        hop2Edges.push([midIdx, dstIdx, edgeType]);
        addedForMid++;
      }
    }

    return {
      hop1Set,
      hop2Set,
      hop1Edges,
      hop2Edges,
      visualEdges,
    };
  }

  return {
    loadCore,
    loadUpToShard,
    search,
    matchesFilters,
    getAtlasStyle,
    getTaxonomy,
    getSourceMeta,
    getNodeTypeMeta,
    getEdgeTypeMeta,
    getNeighborhood,
    nodes,
    nodeById,
    edges,
    adj,
    get manifest() {
      return manifest;
    },
    get exhibits() {
      return exhibits;
    },
    get loadedMaxShard() {
      return loadedMaxShard;
    },
    get totalShards() {
      return manifest?.shards?.length || 8;
    },
  };
}
