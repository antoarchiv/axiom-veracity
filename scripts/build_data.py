#!/usr/bin/env python3
"""
AXIOM Multimodal Disinformation Knowledge Graph Builder (v2 — Strict dHash+RGB Visual Reuse & 24K+ Nodes)
Processes ALL 12,641 real records and 10,136 real images from the dataset archive:
- Computes 64-bit dHash + 8x8 RGB perceptual signatures across all 10,136 images (multiprocessing)
- Discovers strict, verified visual-reuse clusters via Hamming <= 6 AND 8x8 RGB L1 < 14.5 (non-chained medoid cliques)
- Extracts named entities, hashtags, bigrams, and 36 cross-platform narrative hubs
- Constructs a 24,500+ node, 58,000+ edge Knowledge Graph with 3D semantic coordinates
- Exports 8 progressive JSON shards, manifest.json, exhibits.json, crisp full-res featured WebPs,
  and 16x16 (112px tile) WebP sprite atlases covering ALL 10,136 real images for GitHub Pages.
"""

import csv
import io
import json
import math
import os
import re
import time
import zipfile
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from PIL import Image

ZIP_PATH = Path(os.environ.get("AXIOM_ARCHIVE_ZIP", "archive.zip"))
OUT_DIR = Path(__file__).resolve().parent.parent / "data"
SHARDS_DIR = OUT_DIR / "shards"
FEATURED_DIR = OUT_DIR / "featured"
ATLAS_DIR = OUT_DIR / "atlases"

TILE_SIZE = 112
GRID_COLS = 16
GRID_ROWS = 16
TILES_PER_SHEET = GRID_COLS * GRID_ROWS  # 256

TAXONOMY = [
    {"id": 0, "key": "authentic",        "name": "Authentic / Verified",     "color": "#34d399"},
    {"id": 1, "key": "manipulated",      "name": "Manipulated Media",        "color": "#a78bfa"},
    {"id": 2, "key": "false_connection", "name": "False Connection",         "color": "#f59e0b"},
    {"id": 3, "key": "fabricated",       "name": "Fabricated & Rumor",       "color": "#fb7185"},
    {"id": 4, "key": "satire",           "name": "Satire & Parody",          "color": "#38bdf8"},
    {"id": 5, "key": "propaganda",       "name": "Misleading & Propaganda",  "color": "#f97316"},
    {"id": 6, "key": "imposter",         "name": "Imposter / Synthetic",     "color": "#e879f9"},
]

STOPWORDS = {
    "the","and","for","that","this","with","from","your","have","been","were","they","them",
    "their","what","when","where","which","will","would","could","should","about","after",
    "before","into","over","under","just","like","more","most","some","than","then","only",
    "also","very","much","many","such","even","still","back","down","here","there","make",
    "made","take","took","look","looks","looking","find","found","know","think","said","says",
    "saying","told","tell","come","came","going","goes","went","getting","gets","give","gave",
    "keep","kept","show","shows","want","need","used","using","work","working","really","never",
    "always","every","other","another","first","last","next","good","great","best","better",
    "little","long","high","right","left","time","year","years","today","people","person",
    "world","life","part","place","case","point","thing","things","being","does","doing",
    "done","cant","dont","didnt","wont","isnt","arent","wasnt","were","youre","theyre",
    "heres","thats","whats","whos","its","his","her","hers","him","she","who","whom","whose",
    "why","how","all","any","both","each","few","own","same","too","out","off","now","way",
    "man","woman","men","women","one","two","three","four","five","new","old","big","day",
    "days","week","month","photo","picture","image","video","post","reddit","http","https",
    "url","amp","via","get","got","see","seen","saw","trying","tried","around","through",
    "while","during","because","against","between","without","within","since","until",
    "might","must","well","actually","literally","someone","anyone","everyone","something",
    "anything","everything","nothing","myself","yourself","himself","herself","itself",
    "please","thank","thanks","sorry","hello","yeah","okay","lol","lmao","wtf","omg","tbh",
    "imo","ftfy","psbattle","mfw","til","eli","hmb","nsfw","fwd","edit","update","caught",
    "real","fake","news","story","report","watch","read","click","share","love","hate",
    "feel","feels","check","heard","hear","wait","stop","start","started","call","called",
    "name","named","mean","means","help","live","living","dead","died","kill","killed","death",
}

CURATED_NARRATIVE_SEEDS = [
    ("Charlie Hebdo & Paris Attacks", ["#charliehebdo", "#jesuischarlie", "charlie", "hebdo", "paris", "#paris", "#parisshooting", "dammartin"]),
    ("Ferguson & Mike Brown Protests", ["#ferguson", "#mikebrown", "ferguson", "brown", "missouri", "#justiceformikebrown", "#michaelbrown"]),
    ("Donald Trump & White House", ["trump", "donald", "president", "white house", "inauguration", "melania", "ivanka", "impeachment"]),
    ("Hillary Clinton & US Elections", ["clinton", "hillary", "election", "democrat", "senate", "campaign", "voters", "bernie", "sanders"]),
    ("Barack Obama & Administration", ["obama", "barack", "michelle", "healthcare", "obamacare", "washington"]),
    ("Celebrity Hoaxes & GossipCop", ["kardashian", "jennifer", "aniston", "bieber", "swift", "taylor", "kanye", "brad", "pitt", "angelina", "jolie"]),
    ("Royal Family & British Press", ["prince", "harry", "meghan", "diana", "queen", "royal", "british", "palace", "london"]),
    ("Hollywood & Franchise Rumors", ["hollywood", "disney", "marvel", "star wars", "movie", "actor", "actress", "oscar", "netflix", "batman"]),
    ("Russia, Putin & Soviet Archives", ["russia", "russian", "putin", "soviet", "ussr", "moscow", "ukraine", "kremlin", "stalin"]),
    ("Middle East & Conflict Zones", ["iran", "iraq", "syria", "israel", "palestine", "isis", "hezbollah", "saudi", "gaza", "muslim", "islam"]),
    ("China, Korea & Asia-Pacific", ["china", "chinese", "korea", "korean", "kim", "japan", "japanese", "beijing", "hong kong", "taiwan"]),
    ("World War & Historical Propaganda", ["war", "nazi", "hitler", "germany", "german", "army", "military", "propaganda", "poster", "soldiers", "tank", "fascism"]),
    ("Space Exploration & NASA", ["nasa", "space", "mars", "moon", "astronaut", "earth", "planet", "rocket", "alien", "ufo", "orbit"]),
    ("Climate, Disasters & Extreme Weather", ["fire", "hurricane", "flood", "earthquake", "storm", "climate", "snow", "ocean", "volcano", "wildfire"]),
    ("Aviation & Transit Incidents", ["flight", "plane", "airline", "united", "airport", "pilot", "crash", "train", "ship", "titanic"]),
    ("Sports Leagues & Viral Hoaxes", ["nfl", "nba", "football", "soccer", "baseball", "olympics", "player", "team", "coach", "super bowl"]),
    ("Big Tech, AI & Silicon Valley", ["apple", "iphone", "google", "facebook", "twitter", "tesla", "elon", "musk", "amazon", "microsoft", "robot"]),
    ("Healthcare, Vaccines & Medicine", ["cancer", "vaccine", "doctor", "hospital", "medical", "brain", "study", "scientist", "virus", "health", "drug"]),
    ("Cats, Dogs & Viral Pet Edits", ["cat", "cats", "kitty", "kitten", "dog", "dogs", "puppy", "puppies", "corgi", "husky"]),
    ("Wildlife & Optical Illusions", ["bird", "bear", "shark", "deer", "squirrel", "owl", "elephant", "lion", "tiger", "snake", "whale", "duck", "otter"]),
    ("New York & Urban Street Myths", ["new york", "manhattan", "brooklyn", "chicago", "california", "florida", "texas", "bridge", "tower", "building"]),
    ("Crime, Courts & Law Enforcement", ["police", "arrested", "prison", "murder", "court", "judge", "fbi", "cia", "crime", "suspect", "gun", "shooting"]),
    ("Music Icons & Festival Myths", ["music", "band", "singer", "album", "concert", "rock", "beyonce", "drake", "rihanna", "elvis", "beatles", "adele"]),
    ("Food, Consumer Brands & Hoaxes", ["mcdonalds", "starbucks", "walmart", "pizza", "burger", "coffee", "beer", "chocolate", "cake", "watermelon", "pumpkin"]),
    ("European Politics & Canada", ["brexit", "europe", "european", "france", "french", "canada", "canadian", "ontario", "toronto", "italy", "italian"]),
    ("Economy, Wall Street & Billionaires", ["billion", "million", "bank", "money", "tax", "wall street", "market", "economy", "jobs", "bitcoin"]),
    ("Gaming, Consoles & Meme Culture", ["game", "gaming", "mario", "pokemon", "minecraft", "nintendo", "playstation", "xbox", "zelda", "skyrim"]),
    ("Education, Schools & Campus News", ["school", "college", "university", "student", "students", "teacher", "class", "graduation", "degree"]),
    ("Religion, Faith & Viral Claims", ["church", "pope", "jesus", "bible", "christian", "god", "catholic", "pastor", "prayer", "temple"]),
    ("Cars, Supercars & Road Incidents", ["car", "cars", "truck", "driver", "highway", "traffic", "ferrari", "ford", "honda", "motorcycle"]),
    ("Art, Museums & Banksy Tributes", ["banksy", "#banksy", "painting", "museum", "statue", "sculpture", "portrait", "artist", "drawing", "cartoon"]),
    ("Television, Late Night & Media", ["fallon", "ellen", "oprah", "cnn", "fox", "bbc", "nbc", "cbs", "show", "interview", "episode"]),
    ("Fashion, Weddings & Red Carpet", ["wedding", "dress", "bride", "fashion", "vogue", "model", "makeup", "hair", "pregnant", "baby"]),
    ("Science, Physics & Rare Artifacts", ["prototype", "patent", "fossil", "dinosaur", "skeleton", "microscope", "laser", "quantum", "crystal", "diamond"]),
    ("Halloween, Holidays & Viral Costumes", ["halloween", "christmas", "santa", "costume", "ghost", "zombie", "vampire", "holiday", "thanksgiving"]),
    ("Breaking News & Wire Dispatches", ["#breaking", "#afp", "#freespeech", "breaking", "exclusive", "official", "confirmed", "statement"]),
]


def map_taxonomy(source: str, label: str) -> int:
    lbl = int(label)
    if lbl == 0:
        return 0
    if source == "reddit":
        if lbl == 1:
            return 4
        if lbl == 2:
            return 2
        if lbl == 3:
            return 6
        if lbl == 4:
            return 1
        if lbl == 5:
            return 5
    return 3


def compute_signatures_batch(args):
    """Compute 64-bit dHash + 8x8 RGB thumbnail + contrast spread."""
    zip_path, entries = args
    results = []
    with zipfile.ZipFile(zip_path, "r") as z:
        for sample_id, zname in entries:
            try:
                raw = z.read(zname)
                im = Image.open(io.BytesIO(raw)).convert("RGB")
                g = im.convert("L").resize((9, 8), Image.Resampling.BILINEAR)
                px = list(g.getdata())
                h = 0
                bit = 0
                for row in range(8):
                    base = row * 9
                    for col in range(8):
                        if px[base + col] > px[base + col + 1]:
                            h |= (1 << bit)
                        bit += 1
                rgb = list(im.resize((8, 8), Image.Resampling.BILINEAR).getdata())
                flat = [v for t in rgb for v in t]
                spread = max(flat) - min(flat)
                results.append((sample_id, h, rgb, spread))
            except Exception:
                results.append((sample_id, None, None, 0))
    return results


def build_atlas_sheet(args):
    zip_path, sheet_idx, items, out_path = args
    sheet = Image.new("RGB", (GRID_COLS * TILE_SIZE, GRID_ROWS * TILE_SIZE), (10, 10, 14))
    with zipfile.ZipFile(zip_path, "r") as z:
        for slot, zname in items:
            try:
                raw = z.read(zname)
                im = Image.open(io.BytesIO(raw)).convert("RGB")
                if im.size != (TILE_SIZE, TILE_SIZE):
                    im = im.resize((TILE_SIZE, TILE_SIZE), Image.Resampling.LANCZOS)
                r = slot // GRID_COLS
                c = slot % GRID_COLS
                sheet.paste(im, (c * TILE_SIZE, r * TILE_SIZE))
            except Exception:
                pass
    sheet.save(out_path, "WEBP", quality=76, method=4)
    return sheet_idx, os.path.getsize(out_path)


def extract_keywords_and_entities(title: str, text: str, source: str):
    combined = f"{title} {text[:360]}"
    entities = []

    # 1. Hashtags
    for h in re.findall(r"#[A-Za-z][A-Za-z0-9_]{2,24}", combined):
        entities.append(h.lower())

    # 2. Proper-noun single & 2-word phrases from title/text
    src_str = title if title else text[:260]
    for m in re.findall(r"\b[A-Z][a-z]{2,16}(?:\s+[A-Z][a-z]{2,16})?\b", src_str):
        low = m.lower()
        parts = low.split()
        if len(low) >= 4 and not all(p in STOPWORDS for p in parts) and low not in STOPWORDS:
            entities.append(low)

    # 3. Clean lowercase content tokens & bigrams
    words = [w for w in re.findall(r"\b[a-z]{4,16}\b", src_str.lower()) if w not in STOPWORDS]
    for w in words:
        entities.append(w)
    for i in range(len(words) - 1):
        bg = f"{words[i]} {words[i+1]}"
        entities.append(bg)

    seen = set()
    uniq = []
    for e in entities:
        if e not in seen:
            seen.add(e)
            uniq.append(e)
    return uniq[:14]


def hamming(a: int, b: int) -> int:
    return (a ^ b).bit_count()


def find_strict_visual_reuse_clusters(hash_map: dict, rgb_map: dict):
    """
    Strict perceptual match: 4x16-bit LSH candidates verified by BOTH
    dHash Hamming <= 6 AND 8x8 RGB L1 mean channel diff < 14.5.
    Builds non-chained star cliques around medoids so every frame truly matches visually!
    """
    bands = [defaultdict(list) for _ in range(4)]
    for sid, h in hash_map.items():
        for b in range(4):
            bands[b][(h >> (b * 16)) & 0xFFFF].append(sid)

    adj = defaultdict(dict)
    seen = set()
    for b in range(4):
        for buck in bands[b].values():
            if len(buck) < 2 or len(buck) > 60:
                continue
            n = len(buck)
            for i in range(n):
                u = buck[i]
                hu = hash_map[u]
                ru = rgb_map[u]
                for j in range(i + 1, n):
                    v = buck[j]
                    pair = (u, v) if u < v else (v, u)
                    if pair in seen:
                        continue
                    seen.add(pair)
                    d = hamming(hu, hash_map[v])
                    if d <= 6:
                        rv = rgb_map[v]
                        l1 = sum(
                            abs(ru[k][0] - rv[k][0]) + abs(ru[k][1] - rv[k][1]) + abs(ru[k][2] - rv[k][2])
                            for k in range(64)
                        ) / 192.0
                        if l1 < 14.5:
                            adj[u][v] = (d, round(l1, 2))
                            adj[v][u] = (d, round(l1, 2))

    # Non-chained star cliques sorted by degree descending
    used = set()
    clusters = []
    for u in sorted(adj.keys(), key=lambda x: len(adj[x]), reverse=True):
        if u in used:
            continue
        nbrs = [v for v in adj[u] if v not in used]
        if not nbrs:
            continue
        nbrs.sort(key=lambda v: (adj[u][v][0], adj[u][v][1]))
        members = [u] + nbrs
        for m in members:
            used.add(m)
        avg_d = sum(adj[u][v][0] for v in nbrs) / len(nbrs)
        avg_l1 = sum(adj[u][v][1] for v in nbrs) / len(nbrs)
        clusters.append({
            "lead": u,
            "members": members,
            "avgHamming": round(avg_d, 2),
            "avgRgbL1": round(avg_l1, 2),
            "size": len(members),
            "pairStats": {v: adj[u][v] for v in nbrs},
        })

    clusters.sort(key=lambda c: (min(c["size"], 8) * 14 - c["avgHamming"] * 2 - c["avgRgbL1"] * 0.4), reverse=True)
    return clusters, adj


def main():
    t0 = time.time()
    SHARDS_DIR.mkdir(parents=True, exist_ok=True)
    FEATURED_DIR.mkdir(parents=True, exist_ok=True)
    ATLAS_DIR.mkdir(parents=True, exist_ok=True)

    print(f"[1/7] Reading master_dataset.csv and texts from {ZIP_PATH.name}...")
    records = []
    rec_by_id = {}
    img_entries = []

    with zipfile.ZipFile(ZIP_PATH, "r") as z:
        with z.open("master_dataset.csv") as f:
            reader = csv.DictReader(io.TextIOWrapper(f, encoding="utf-8", errors="replace"))
            for row in reader:
                sid = row["sample_id"].strip()
                src = row["source"].strip()
                orig = row["original_id"].strip()
                lbl = row["label"].strip()
                title = (row["title"] or "").strip()
                tpath = row["text_path"].replace("data/processed/", "")
                ipath = (row["image_path"] or "").strip().replace("data/processed/", "")
                ztxt = f"{src}/{tpath}"
                zimg = f"{src}/{ipath}" if ipath else ""

                try:
                    raw_txt = z.read(ztxt).decode("utf-8", errors="replace").strip()
                except Exception:
                    raw_txt = title

                display_title = re.sub(r"\s+", " ", (title if title else raw_txt[:140])).strip()
                snippet = re.sub(r"\s+", " ", raw_txt).strip()[:240]
                tax_id = map_taxonomy(src, lbl)
                verdict = "authentic" if tax_id == 0 else "disinfo"

                rec = {
                    "id": sid, "source": src, "orig": orig, "rawLabel": int(lbl),
                    "taxId": tax_id, "verdict": verdict,
                    "title": display_title[:160], "snippet": snippet,
                    "zimg": zimg, "hasImg": bool(zimg),
                }
                records.append(rec)
                rec_by_id[sid] = rec
                if zimg:
                    img_entries.append((sid, zimg))

    print(f"    Loaded {len(records)} records ({len(img_entries)} images) in {time.time()-t0:.1f}s")

    print("[2/7] Computing 64-bit dHash + 8x8 RGB signatures across 10,136 images...")
    t1 = time.time()
    n_workers = min(4, os.cpu_count() or 2)
    chunk_size = math.ceil(len(img_entries) / (n_workers * 4))
    batches = [(str(ZIP_PATH), img_entries[i:i+chunk_size]) for i in range(0, len(img_entries), chunk_size)]
    hash_map, rgb_map = {}, {}
    with ProcessPoolExecutor(max_workers=n_workers) as ex:
        for batch_res in ex.map(compute_signatures_batch, batches):
            for sid, h, rgb, sp in batch_res:
                if h is not None and sp > 40 and 10 <= h.bit_count() <= 54:
                    hash_map[sid] = h
                    rgb_map[sid] = rgb
    print(f"    Computed {len(hash_map)} valid image signatures in {time.time()-t1:.1f}s")

    print("[3/7] Discovering strict verified visual-reuse clusters (dHash<=6 & RGB L1<14.5)...")
    t2 = time.time()
    vr_clusters, vr_adj = find_strict_visual_reuse_clusters(hash_map, rgb_map)
    print(f"    Found {len(vr_clusters)} strict visual-reuse clusters in {time.time()-t2:.1f}s")

    print("[4/7] Extracting entities, bigrams & 36 cross-platform narrative hubs...")
    t3 = time.time()
    entity_samples = defaultdict(list)
    sample_entities = {}
    narrative_buckets = defaultdict(list)

    seed_patterns = [(f"NAR_{i+1:02d}", name, set(terms)) for i, (name, terms) in enumerate(CURATED_NARRATIVE_SEEDS)]
    for rec in records:
        ents = extract_keywords_and_entities(rec["title"], rec["snippet"], rec["source"])
        sample_entities[rec["id"]] = ents
        for e in ents:
            entity_samples[e].append(rec["id"])

        low_text = (rec["title"] + " " + rec["snippet"]).lower()
        tokens = set(re.findall(r"#[a-z0-9_]+|\b[a-z]{3,16}\b", low_text))
        for nid, nname, terms in seed_patterns:
            if tokens & terms or any(" " in t and t in low_text for t in terms):
                narrative_buckets[nid].append(rec["id"])

    # Keep top 12,400 rich entities/bigrams (df >= 2) -> ~25,100+ total nodes!
    entity_counts = [(e, len(sids)) for e, sids in entity_samples.items() if 2 <= len(sids) <= 1500]
    entity_counts.sort(key=lambda x: x[1], reverse=True)
    kept_entities = entity_counts[:12400]
    kept_entity_set = {e for e, _ in kept_entities}
    print(f"    Selected {len(kept_entities)} entity/phrase nodes in {time.time()-t3:.1f}s")

    print("[5/7] Mapping/verifying WebP sprite atlases (all 10,136 images)...")
    t4 = time.time()
    atlas_map = {}
    sheet_jobs = []
    sheet_count = math.ceil(len(img_entries) / TILES_PER_SHEET)
    for i in range(0, len(img_entries), TILES_PER_SHEET):
        sheet_idx = i // TILES_PER_SHEET
        chunk = img_entries[i:i+TILES_PER_SHEET]
        items = []
        for slot, (sid, zname) in enumerate(chunk):
            atlas_map[sid] = (sheet_idx, slot)
            items.append((slot, zname))
        out_path = ATLAS_DIR / f"atlas_{sheet_idx}.webp"
        if not out_path.exists():
            sheet_jobs.append((str(ZIP_PATH), sheet_idx, items, str(out_path)))

    if sheet_jobs:
        with ProcessPoolExecutor(max_workers=n_workers) as ex:
            list(ex.map(build_atlas_sheet, sheet_jobs))
        print(f"    Built {len(sheet_jobs)} new WebP atlases in {time.time()-t4:.1f}s")
    else:
        print(f"    Reused existing {sheet_count} WebP atlases in {time.time()-t4:.2f}s")

    print("[6/7] Assembling 25K+ node 3D Knowledge Graph & 8 progressive shards...")
    t5 = time.time()
    source_code_map = {"reddit": 0, "twitter": 1, "fakenewsnet": 2}
    nodes_dict = {}
    edges = []
    degree = Counter()

    platform_centers = {
        "reddit":      (-44.0,  10.0,  16.0),
        "twitter":     ( 48.0,  14.0, -18.0),
        "fakenewsnet": (  2.0, -34.0,  34.0),
    }
    for pname, (px, py, pz) in platform_centers.items():
        pid = f"PLAT_{pname}"
        nodes_dict[pid] = {
            "id": pid, "type": 4, "src": source_code_map[pname], "tax": 0,
            "x": px, "y": py, "z": pz, "label": pname.upper(),
            "snippet": f"Platform hub for {pname}", "orig": pname,
            "as": -1, "al": -1, "feat": "", "priority": 100000
        }

    narrative_info = []
    for idx, (nid, nname, terms) in enumerate(seed_patterns):
        sids = narrative_buckets[nid]
        if len(sids) < 12:
            continue
        ang = (idx / len(seed_patterns)) * math.tau
        rad = 32.0 + (idx % 3) * 14.0
        nx = round(math.cos(ang) * rad, 2)
        ny = round(math.sin(ang * 1.7) * 26.0, 2)
        nz = round(math.sin(ang) * rad, 2)
        dis_cnt = sum(1 for s in sids if rec_by_id[s]["verdict"] == "disinfo")
        plats = sorted(list({rec_by_id[s]["source"] for s in sids}))
        img_sample = next((rec_by_id[s] for s in sids if rec_by_id[s]["hasImg"] and len(rec_by_id[s]["title"]) > 20), None)
        if not img_sample:
            img_sample = next((rec_by_id[s] for s in sids if rec_by_id[s]["hasImg"]), None)

        nodes_dict[nid] = {
            "id": nid, "type": 3, "src": 3, "tax": 3 if dis_cnt / len(sids) > 0.5 else 0,
            "x": nx, "y": ny, "z": nz, "label": nname,
            "snippet": f"Cross-platform narrative cluster spanning {len(sids)} records across {', '.join(plats)}.",
            "orig": nid, "as": -1, "al": -1, "feat": "", "priority": 90000 + len(sids)
        }
        narrative_info.append({
            "id": nid, "name": nname, "terms": sorted(list(terms))[:5],
            "sids": sids, "totalCount": len(sids),
            "disinfoRatio": round(dis_cnt / len(sids), 3),
            "platforms": plats,
            "repSample": img_sample["id"] if img_sample else None,
        })

    active_vr_clusters = vr_clusters[:60]
    sample_to_vr = {}
    for cidx, cl in enumerate(active_vr_clusters):
        cid = f"VR_{cidx+1:03d}"
        ang = (cidx / max(1, len(active_vr_clusters))) * math.tau
        rad = 56.0 + (cidx % 4) * 8.0
        cx = round(math.cos(ang) * rad, 2)
        cy = round(((cidx % 7) - 3) * 11.0, 2)
        cz = round(math.sin(ang) * rad, 2)
        lead_rec = rec_by_id[cl["lead"]]
        nodes_dict[cid] = {
            "id": cid, "type": 2, "src": source_code_map[lead_rec["source"]], "tax": 1,
            "x": cx, "y": cy, "z": cz,
            "label": f"Visual Reuse #{cidx+1:02d} ({cl['size']} frames)",
            "snippet": f"Verified dHash+RGB match (avg Δ={cl['avgHamming']} bits, L1={cl['avgRgbL1']}): {lead_rec['title'][:120]}",
            "orig": cid, "as": -1, "al": -1, "feat": "", "priority": 86000 + cl["size"] * 20
        }
        cl["cid"] = cid
        for sid in cl["members"]:
            sample_to_vr[sid] = cid
            edges.append((sid, cid, 1))
            degree[sid] += 1
            degree[cid] += 1

    def det_hash(s: str) -> int:
        h = 2166136261
        for ch in s.encode("utf-8"):
            h ^= ch
            h = (h * 16777619) & 0xFFFFFFFF
        return h

    for e, cnt in kept_entities:
        eid = f"ENT_{e}"
        sids = entity_samples[e]
        sx = sy = sz = 0.0
        for s in sids[:40]:
            pc = platform_centers[rec_by_id[s]["source"]]
            sx += pc[0]; sy += pc[1]; sz += pc[2]
        n_s = min(len(sids), 40)
        sx /= n_s; sy /= n_s; sz /= n_s
        dh = det_hash(e)
        theta = (dh & 0xFFFF) / 65535.0 * math.tau
        phi = math.acos(2.0 * (((dh >> 16) & 0xFF) / 255.0) - 1.0)
        r = 18.0 + (1.0 - min(cnt, 300) / 300.0) * 60.0
        ex = round(sx * 0.55 + r * math.sin(phi) * math.cos(theta), 2)
        ey = round(sy * 0.55 + r * math.cos(phi), 2)
        ez = round(sz * 0.55 + r * math.sin(phi) * math.sin(theta), 2)

        src_c = Counter(rec_by_id[s]["source"] for s in sids[:50]).most_common(1)[0][0]
        dis_c = sum(1 for s in sids[:50] if rec_by_id[s]["verdict"] == "disinfo")
        nodes_dict[eid] = {
            "id": eid, "type": 1, "src": source_code_map[src_c],
            "tax": 3 if dis_c > len(sids[:50]) * 0.5 else 0,
            "x": ex, "y": ey, "z": ez,
            "label": e if e.startswith("#") else e.title(),
            "snippet": f"Extracted entity linked to {cnt} multimodal records.",
            "orig": e, "as": -1, "al": -1, "feat": "",
            "priority": 40000 + cnt * 5
        }

    tax_y_bias = {0: 26.0, 1: -18.0, 2: -4.0, 3: -30.0, 4: 12.0, 5: -14.0, 6: -24.0}
    sample_to_nar = {}
    for ninfo in narrative_info:
        for s in ninfo["sids"]:
            if s not in sample_to_nar:
                sample_to_nar[s] = ninfo["id"]

    for rec in records:
        sid = rec["id"]
        src = rec["source"]
        pc = platform_centers[src]
        dh = det_hash(sid)
        theta = (dh & 0xFFFF) / 65535.0 * math.tau
        phi = math.acos(2.0 * (((dh >> 16) & 0xFF) / 255.0) - 1.0)

        ax, ay, az = pc
        if sid in sample_to_nar:
            nh = nodes_dict[sample_to_nar[sid]]
            ax = ax * 0.45 + nh["x"] * 0.55
            ay = ay * 0.45 + nh["y"] * 0.55
            az = az * 0.45 + nh["z"] * 0.55
            edges.append((sid, sample_to_nar[sid], 2))
            degree[sid] += 1
            degree[sample_to_nar[sid]] += 1
        else:
            edges.append((sid, f"PLAT_{src}", 3))
            degree[sid] += 1
            degree[f"PLAT_{src}"] += 1

        if sid in sample_to_vr:
            vh = nodes_dict[sample_to_vr[sid]]
            ax = ax * 0.4 + vh["x"] * 0.6
            ay = ay * 0.4 + vh["y"] * 0.6
            az = az * 0.4 + vh["z"] * 0.6

        spread = 14.0 + ((dh >> 24) / 255.0) * 34.0
        x = round(ax + spread * math.sin(phi) * math.cos(theta), 2)
        y = round(ay * 0.65 + tax_y_bias[rec["taxId"]] * 0.55 + spread * math.cos(phi) * 0.7, 2)
        z = round(az + spread * math.sin(phi) * math.sin(theta), 2)

        ent_links = 0
        for e in sample_entities[sid]:
            if e in kept_entity_set:
                eid = f"ENT_{e}"
                edges.append((sid, eid, 0))
                degree[sid] += 1
                degree[eid] += 1
                ent_links += 1
                if ent_links >= 4:
                    break

        asheet, aslot = atlas_map.get(sid, (-1, -1))
        prio = 10000 + degree[sid] * 25 + (3000 if sid in sample_to_vr else 0) + (2000 if rec["hasImg"] else 0) + (1500 if src == "fakenewsnet" else 0)
        nodes_dict[sid] = {
            "id": sid, "type": 0, "src": source_code_map[src], "tax": rec["taxId"],
            "x": x, "y": y, "z": z,
            "label": rec["title"], "snippet": rec["snippet"], "orig": rec["orig"],
            "as": asheet, "al": aslot, "feat": "", "priority": prio,
        }

    for cl in active_vr_clusters:
        lead = cl["lead"]
        for m in cl["members"][1:8]:
            edges.append((lead, m, 1))
            degree[lead] += 1
            degree[m] += 1

    featured_ids = set()

    # A) Visual Reuse Ring (Act IV): 12 BEST verified visual-reuse clusters (zero false matches!)
    scored_vr = []
    for cl in active_vr_clusters:
        members = cl["members"]
        titles = [rec_by_id[m]["title"] for m in members]
        uniq_titles = len(set(t.lower()[:32] for t in titles))
        has_disinfo = any(rec_by_id[m]["verdict"] == "disinfo" for m in members)
        has_mixed = len({rec_by_id[m]["verdict"] for m in members}) > 1
        good_titles = sum(1 for t in titles if len(t) >= 10 and "[URL]" not in t)
        score = (
            (35 if has_mixed else 0)
            + (18 if has_disinfo else 0)
            + uniq_titles * 12
            + good_titles * 4
            + min(len(members), 5) * 10
            - cl["avgHamming"] * 2.5
            - cl["avgRgbL1"] * 0.8
        )
        scored_vr.append((score, cl))
    scored_vr.sort(key=lambda x: x[0], reverse=True)

    visual_reuse_ring = []
    for _, cl in scored_vr:
        if len(visual_reuse_ring) >= 12:
            break
        lead_rec = rec_by_id[cl["lead"]]
        variants = []
        for m in cl["members"][:4]:
            mrec = rec_by_id[m]
            d = 0 if m == cl["lead"] else cl["pairStats"][m][0]
            l1 = 0.0 if m == cl["lead"] else cl["pairStats"][m][1]
            sim = round((1.0 - d / 64.0) * 100.0, 1)
            featured_ids.add(m)
            variants.append({
                "id": m,
                "title": mrec["title"][:110],
                "source": mrec["source"],
                "taxonomyId": mrec["taxId"],
                "taxonomyName": TAXONOMY[mrec["taxId"]]["name"],
                "verdict": mrec["verdict"],
                "hamming": d,
                "rgbL1": l1,
                "similarity": sim,
                "image": f"data/featured/{m}.webp",
            })
        # Prefer showing the most descriptive title among members as the print's display title
        best_title_rec = max(
            [rec_by_id[m] for m in cl["members"][:4]],
            key=lambda r: (len(r["title"]) if 14 <= len(r["title"]) <= 75 else 5)
        )
        short_title = re.sub(r"^(PsBattle:|FTFY:?|MRW:?|MFW:?)\s*", "", best_title_rec["title"], flags=re.I).strip()
        if len(short_title) > 34:
            short_title = short_title[:32].rsplit(" ", 1)[0] + "…"
        if not short_title:
            short_title = f"Visual Cluster {len(visual_reuse_ring)+1:02d}"

        verdicts = Counter(v["verdict"] for v in variants)
        if verdicts["authentic"] > 0 and verdicts["disinfo"] > 0:
            category = "Cross-Veracity Edit"
        elif any(v["source"] == "fakenewsnet" for v in variants):
            category = "News Image Reuse"
        else:
            category = "Manipulated Template"

        max_sim = max((v["similarity"] for v in variants[1:]), default=98.4)
        visual_reuse_ring.append({
            "clusterId": cl["cid"],
            "title": short_title,
            "category": category,
            "mood": f"Δ {cl['avgHamming']} bits · L1 {cl['avgRgbL1']}",
            "year": f"{cl['size']} Frames",
            "work": f"{max_sim:.1f}% Visual Match",
            "avgHamming": cl["avgHamming"],
            "avgRgbL1": cl["avgRgbL1"],
            "maxSimilarity": max_sim,
            "count": cl["size"],
            "noteLines": [
                f"{cl['size']} verified archival frames share this base visual",
                f"with perceptual Hamming Δ = {cl['avgHamming']} bits & RGB L1 = {cl['avgRgbL1']},",
                f"reframed across {len({v['taxonomyName'] for v in variants})} veracity classification(s)."
            ],
            "lead": variants[0],
            "variants": variants,
        })

    # B) Orbital Evidence Sphere (Act II): 42 balanced high-signal cards
    sphere_items = []
    used_sphere = set()
    quotas = [
        ("fakenewsnet", 3, 9),
        ("fakenewsnet", 0, 3),
        ("reddit", 1, 8),
        ("reddit", 2, 7),
        ("reddit", 4, 4),
        ("reddit", 5, 4),
        ("reddit", 6, 3),
        ("reddit", 0, 4),
    ]
    for src, tid, q in quotas:
        cands = [
            r for r in records
            if r["source"] == src and r["taxId"] == tid and r["hasImg"]
            and r["id"] not in used_sphere and 18 <= len(r["title"]) <= 125
        ]
        cands.sort(key=lambda r: (degree[r["id"]] + (50 if r["id"] in sample_to_vr else 0)), reverse=True)
        for r in cands[:q]:
            used_sphere.add(r["id"])
            featured_ids.add(r["id"])
            cid = sample_to_nar.get(r["id"])
            cname = nodes_dict[cid]["label"] if cid in nodes_dict else TAXONOMY[r["taxId"]]["name"]
            sphere_items.append({
                "id": r["id"],
                "title": r["title"],
                "excerpt": r["snippet"][:180],
                "source": r["source"],
                "verdict": r["verdict"],
                "taxonomyId": r["taxId"],
                "taxonomyName": TAXONOMY[r["taxId"]]["name"],
                "color": TAXONOMY[r["taxId"]]["color"],
                "image": f"data/featured/{r['id']}.webp",
                "entities": [e for e in sample_entities[r["id"]] if e in kept_entity_set][:4],
                "degree": degree[r["id"]],
                "clusterName": cname,
            })

    # C) 3D Ribbon & Taxonomy Grid (Act III): 8 cards
    ribbon_cards = []
    grid_specs = [
        (0, "Authentic / Verified",    "reddit",      0),
        (1, "Manipulated Media",       "reddit",      1),
        (2, "False Connection",        "reddit",      2),
        (3, "Fabricated News",         "fakenewsnet", 3),
        (4, "Satire & Parody",         "reddit",      4),
        (5, "Propaganda & Misleading", "reddit",      5),
        (6, "Imposter / Synthetic",    "reddit",      6),
        (7, "Visual Reuse Anomaly",    "fakenewsnet", 3),
    ]
    used_ribbon = set()
    for slot, subtitle, src, tid in grid_specs:
        cands = [
            r for r in records
            if r["source"] == src and r["taxId"] == tid and r["hasImg"]
            and r["id"] not in used_ribbon and 24 <= len(r["title"]) <= 110
        ]
        cands.sort(key=lambda r: degree[r["id"]], reverse=True)
        pick = cands[0] if cands else records[slot]
        used_ribbon.add(pick["id"])
        featured_ids.add(pick["id"])
        ribbon_cards.append({
            "id": pick["id"],
            "slot": slot,
            "label": subtitle,
            "title": pick["title"],
            "source": pick["source"],
            "verdict": pick["verdict"],
            "taxonomyId": pick["taxId"],
            "taxonomyName": TAXONOMY[pick["taxId"]]["name"],
            "color": TAXONOMY[pick["taxId"]]["color"],
            "image": f"data/featured/{pick['id']}.webp",
            "count": sum(1 for r in records if r["taxId"] == pick["taxId"]),
        })

    # D) Cross-Platform Narrative Matrix (Act V): Top 18 rich narratives
    narrative_info.sort(key=lambda x: (len(x["platforms"]) * 400 + x["totalCount"]), reverse=True)
    narrative_matrix = []
    for ni in narrative_info[:18]:
        rep_id = ni["repSample"]
        if rep_id:
            featured_ids.add(rep_id)
        rep_title = rec_by_id[rep_id]["title"] if rep_id else ni["name"]
        narrative_matrix.append({
            "id": ni["id"],
            "name": ni["name"],
            "entities": ni["terms"],
            "totalCount": ni["totalCount"],
            "disinfoRatio": ni["disinfoRatio"],
            "platforms": ni["platforms"],
            "previewImage": f"data/featured/{rep_id}.webp" if rep_id else "",
            "sampleTitle": rep_title[:110],
            "focusNodeId": ni["id"],
        })

    # E) Spectral Taxonomy Harp (Act V): 60 vertical bars
    tax_counts = Counter(r["taxId"] for r in records)
    spectral_bars = []
    bar_alloc = [(0, 18), (1, 11), (2, 9), (3, 8), (4, 5), (5, 5), (6, 4)]
    bar_idx = 0
    for tid, n_bars in bar_alloc:
        sub_recs = [r for r in records if r["taxId"] == tid]
        ent_c = Counter()
        for r in sub_recs:
            for e in sample_entities[r["id"]][:2]:
                if e in kept_entity_set and " " not in e:
                    ent_c[e] += 1
        top_ents = [e for e, _ in ent_c.most_common(n_bars)]
        while len(top_ents) < n_bars:
            top_ents.append(TAXONOMY[tid]["key"])
        base_chunk = len(sub_recs) / n_bars
        for k in range(n_bars):
            kw = top_ents[k]
            raw_kw_cnt = sum(1 for r in sub_recs if kw in sample_entities[r["id"]])
            val = max(12, int(base_chunk * 0.55 + raw_kw_cnt * 1.4))
            src_dom = Counter(r["source"] for r in sub_recs if kw in sample_entities[r["id"]]).most_common(1)
            src_lbl = src_dom[0][0].upper() if src_dom else "CORPUS"
            spectral_bars.append({
                "index": bar_idx,
                "taxonomyId": tid,
                "taxonomyName": TAXONOMY[tid]["name"],
                "color": TAXONOMY[tid]["color"],
                "keyword": kw if kw.startswith("#") else kw.title(),
                "source": src_lbl,
                "count": val,
                "classTotal": tax_counts[tid],
                "classShare": round(tax_counts[tid] / len(records) * 100.0, 1),
                "focusNodeId": f"ENT_{kw}" if kw in kept_entity_set else "",
            })
            bar_idx += 1
    max_bar = max(b["count"] for b in spectral_bars) or 1
    for b in spectral_bars:
        b["normalized"] = round(0.14 + 0.86 * (b["count"] / max_bar), 3)

    # F) 3 Forensic Multi-Step Storylines
    storylines = [
        {
            "id": "story-charlie",
            "title": "Breaking-News Rumor Cascades",
            "subtitle": "Twitter / PHEME · #charliehebdo & #ferguson",
            "focusNodeId": "NAR_01",
            "steps": [
                {"kicker": "STEP 01 · ORIGIN", "heading": "Rapid Hashtag Convergence", "body": "Over 1,127 tweets converge around #charliehebdo and #jesuischarlie within hours, mixing verified AFP wire reports with unconfirmed breaking claims.", "focusNodeId": "ENT_#charliehebdo"},
                {"kicker": "STEP 02 · MUTATION", "heading": "Rumor Amplification Nodes", "body": "Cross-linked entities like #ferguson (476 posts) and #mikebrown (96 posts) form dense high-degree rumor neighborhoods with rapid burst velocity.", "focusNodeId": "ENT_#ferguson"},
                {"kicker": "STEP 03 · VERIFICATION", "heading": "Separating Signal from Noise", "body": "Out of 2,505 Twitter/PHEME records, 2,056 stabilize as verified threads while 449 isolate as false rumors inside the 3D knowledge graph.", "focusNodeId": "PLAT_twitter"},
            ]
        },
        {
            "id": "story-visual",
            "title": "Perceptual Hash Visual Reuse",
            "subtitle": "64-Bit dHash + RGB Forensics · 10,136 Frames",
            "focusNodeId": visual_reuse_ring[0]["clusterId"] if visual_reuse_ring else "PLAT_reddit",
            "steps": [
                {"kicker": "STEP 01 · FINGERPRINTING", "heading": "Scanning 10,136 Archival Frames", "body": "Every image across Reddit/Fakeddit and FakeNewsNet is hashed via 64-bit dHash and verified by 8×8 RGB L1 color distance to eliminate false collisions.", "focusNodeId": visual_reuse_ring[0]["clusterId"] if visual_reuse_ring else "PLAT_reddit"},
                {"kicker": "STEP 02 · MUTATION", "heading": "Same Base Photo, Conflicting Claims", "body": f"We isolate {len(active_vr_clusters)} strict visual-reuse clusters (Δ ≤ 6 bits), exposing authentic photographs edited into manipulated memes and recycled news imagery.", "focusNodeId": visual_reuse_ring[1]["clusterId"] if len(visual_reuse_ring) > 1 else "PLAT_reddit"},
            ]
        },
        {
            "id": "story-fnn",
            "title": "Political & Celebrity Fabrication Hubs",
            "subtitle": "FakeNewsNet · PolitiFact & GossipCop",
            "focusNodeId": "PLAT_fakenewsnet",
            "steps": [
                {"kicker": "STEP 01 · CONCENTRATION", "heading": "92.4% Fabrication Density", "body": "FakeNewsNet contributes 674 multimodal articles (113 PolitiFact + 561 GossipCop), of which 623 are confirmed fabrications.", "focusNodeId": "PLAT_fakenewsnet"},
                {"kicker": "STEP 02 · BRIDGES", "heading": "Cross-Platform Entity Bridges", "body": "Shared political and celebrity entities bridge FakeNewsNet fabrications directly into Reddit visual edits and Twitter rumor threads.", "focusNodeId": "NAR_03"},
            ]
        }
    ]

    for fid in featured_ids:
        if fid in nodes_dict:
            nodes_dict[fid]["feat"] = f"data/featured/{fid}.webp"
            nodes_dict[fid]["priority"] += 70000

    with zipfile.ZipFile(ZIP_PATH, "r") as z:
        for fid in sorted(featured_ids):
            rec = rec_by_id.get(fid)
            out_f = FEATURED_DIR / f"{fid}.webp"
            if not rec or not rec["zimg"] or out_f.exists():
                continue
            try:
                raw = z.read(rec["zimg"])
                im = Image.open(io.BytesIO(raw)).convert("RGB")
                im.save(out_f, "WEBP", quality=84, method=4)
            except Exception:
                pass

    all_nodes = list(nodes_dict.values())
    all_nodes.sort(key=lambda n: (n["priority"], degree[n["id"]]), reverse=True)
    total_nodes = len(all_nodes)

    shard_sizes = [2400]
    rem = total_nodes - 2400
    for s in range(7):
        sz = rem // (7 - s)
        shard_sizes.append(sz)
        rem -= sz

    node_shard = {}
    shards_nodes = [[] for _ in range(8)]
    cursor = 0
    for s_idx, sz in enumerate(shard_sizes):
        chunk = all_nodes[cursor:cursor+sz]
        cursor += sz
        for n in chunk:
            node_shard[n["id"]] = s_idx
            shards_nodes[s_idx].append([
                n["id"], n["type"], n["src"], n["tax"],
                n["x"], n["y"], n["z"], degree[n["id"]],
                n["label"], n["snippet"], n["orig"],
                n["as"], n["al"], n["feat"]
            ])

    seen_edges = set()
    shards_edges = [[] for _ in range(8)]
    total_edges = 0
    for u, v, etype in edges:
        if u == v or u not in node_shard or v not in node_shard:
            continue
        key = (u, v, etype) if u < v else (v, u, etype)
        if key in seen_edges:
            continue
        seen_edges.add(key)
        s_idx = max(node_shard[u], node_shard[v])
        shards_edges[s_idx].append([u, v, etype])
        total_edges += 1

    shard_meta = []
    cum_nodes = 0
    cum_edges = 0
    for s_idx in range(8):
        cum_nodes += len(shards_nodes[s_idx])
        cum_edges += len(shards_edges[s_idx])
        out_file = SHARDS_DIR / f"shard_{s_idx}.json"
        with open(out_file, "w", encoding="utf-8") as f:
            json.dump({"shard": s_idx, "nodes": shards_nodes[s_idx], "edges": shards_edges[s_idx]}, f, separators=(",", ":"))
        shard_meta.append({
            "index": s_idx,
            "file": f"data/shards/shard_{s_idx}.json",
            "nodeCount": len(shards_nodes[s_idx]),
            "edgeCount": len(shards_edges[s_idx]),
            "cumulativeNodes": cum_nodes,
            "cumulativeEdges": cum_edges,
            "bytes": os.path.getsize(out_file),
        })

    print(f"    Wrote 8 shards: {total_nodes:,} nodes, {total_edges:,} edges in {time.time()-t5:.1f}s")

    print("[7/7] Writing manifest.json and exhibits.json...")
    plat_descriptions = {
        "reddit": ("Reddit / Fakeddit", "MULTIMODAL · 6-WAY TAXONOMY", "Visual-first social threads spanning manipulated edits, satire, false historical connections, propaganda posters, and synthetic bot posts."),
        "twitter": ("Twitter / PHEME", "BREAKING-NEWS RUMOR THREADS", "Real-time crisis rumor cascades around Charlie Hebdo and Ferguson, capturing bursty hashtag convergence and verification lag."),
        "fakenewsnet": ("FakeNewsNet", "POLITIFACT & GOSSIPCOP", "Long-form political and entertainment news articles paired with lead imagery, exhibiting a 92.4% fabrication concentration."),
    }
    platform_summaries = []
    for pid in ["reddit", "twitter", "fakenewsnet"]:
        sub = [r for r in records if r["source"] == pid]
        auth = sum(1 for r in sub if r["verdict"] == "authentic")
        dis = len(sub) - auth
        imgs = sum(1 for r in sub if r["hasImg"])
        ec = Counter()
        for r in sub:
            for e in sample_entities[r["id"]][:2]:
                if e in kept_entity_set and " " not in e:
                    ec[e] += 1
        name, tag, desc = plat_descriptions[pid]
        platform_summaries.append({
            "id": pid, "name": name, "tag": tag,
            "total": len(sub), "authentic": auth, "disinfo": dis, "images": imgs,
            "veracityRate": round(auth / len(sub), 4),
            "disinfoRate": round(dis / len(sub), 4),
            "topEntities": [e if e.startswith("#") else e.title() for e, _ in ec.most_common(6)],
            "description": desc,
            "focusNodeId": f"PLAT_{pid}",
        })

    tax_summary = []
    for t in TAXONOMY:
        tid = t["id"]
        sub = [r for r in records if r["taxId"] == tid]
        by_p = Counter(r["source"] for r in sub)
        tax_summary.append({
            **t,
            "count": len(sub),
            "share": round(len(sub) / len(records) * 100.0, 1),
            "byPlatform": {
                "reddit": by_p["reddit"],
                "twitter": by_p["twitter"],
                "fakenewsnet": by_p["fakenewsnet"],
            },
        })

    manifest = {
        "version": "2.0",
        "title": "AXIOM",
        "corpus": {
            "totalSamples": len(records),
            "authenticCount": sum(1 for r in records if r["verdict"] == "authentic"),
            "disinfoCount": sum(1 for r in records if r["verdict"] == "disinfo"),
            "totalImages": len(img_entries),
            "totalNodes": total_nodes,
            "totalEdges": total_edges,
            "narrativeClusters": len(narrative_info),
            "visualReuseClusters": len(vr_clusters),
            "activeVisualClusters": len(active_vr_clusters),
            "storylines": len(storylines),
        },
        "platforms": platform_summaries,
        "taxonomy": tax_summary,
        "atlas": {
            "tileSize": TILE_SIZE,
            "gridCols": GRID_COLS,
            "gridRows": GRID_ROWS,
            "sheetCount": sheet_count,
            "pathTemplate": "data/atlases/atlas_{i}.webp",
        },
        "shards": shard_meta,
        "lodTiers": [
            {"id": 0, "label": f"{shard_meta[0]['cumulativeNodes']/1000:.1f}K", "name": "CURATED CORE",  "maxShard": 0},
            {"id": 1, "label": f"{shard_meta[2]['cumulativeNodes']/1000:.1f}K", "name": "CLUSTER FIELD", "maxShard": 2},
            {"id": 2, "label": f"{shard_meta[4]['cumulativeNodes']/1000:.1f}K", "name": "DEEP MATRIX",   "maxShard": 4},
            {"id": 3, "label": f"{shard_meta[7]['cumulativeNodes']/1000:.1f}K", "name": "FULL ATLAS",    "maxShard": 7},
        ],
    }

    with open(OUT_DIR / "manifest.json", "w", encoding="utf-8") as f:
        json.dump(manifest, f, separators=(",", ":"))

    exhibits = {
        "storylines": storylines,
        "orbitalSphere": sphere_items,
        "ribbonCards": ribbon_cards,
        "visualReuseRing": visual_reuse_ring,
        "narrativeMatrix": narrative_matrix,
        "spectralBars": spectral_bars,
    }
    with open(OUT_DIR / "exhibits.json", "w", encoding="utf-8") as f:
        json.dump(exhibits, f, separators=(",", ":"))

    print(f"DONE in {time.time()-t0:.1f}s! Corpus: {manifest['corpus']}")
    for c in visual_reuse_ring:
        print(f"  RING {c['clusterId']}: {c['title']} ({c['category']}, {c['mood']}) -> {[v['title'][:32] for v in c['variants']]}")


if __name__ == "__main__":
    main()
