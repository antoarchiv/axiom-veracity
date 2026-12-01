# AXIOM

AXIOM is a 3D multimodal disinformation knowledge graph. Five editorial acts lead into an interactive workbench for exploring connections among evidence records, entities, platforms, narratives, and reused images. Three guided forensic storylines trace breaking-news rumors, visual reuse, and political and celebrity fabrication. Open the command palette with `⌘/Ctrl+K` or `?`.

## Architecture

AXIOM is a static site built with HTML, CSS, and JavaScript. The browser loads eight progressive graph shards for a total of 21,529 nodes and 49,757 edges. A shared manifest describes the corpus, taxonomy, image atlases, and graph detail tiers. The exhibit data supplies the editorial views and guided graph steps. Node links use a `#node=<id>` URL fragment.

- [`data/manifest.json`](data/manifest.json) indexes the graph and its assets.
- [`data/exhibits.json`](data/exhibits.json) contains the curated exhibits and storylines.
- [`data/shards/`](data/shards/) contains the graph nodes and edges.
- [`data/atlases/`](data/atlases/) and [`data/featured/`](data/featured/) hold the image assets.
- [`scripts/build_data.py`](scripts/build_data.py) builds the data offline from the source archive using Python and Pillow.

## Dataset pipeline

| Source | Records | Images |
| --- | ---: | ---: |
| Reddit / Fakeddit | 9,462 | 9,462 |
| Twitter / PHEME | 2,505 | 0 |
| FakeNewsNet (PolitiFact and GossipCop) | 674 | 674 |
| **Total** | **12,641** | **10,136** |

The pipeline maps source labels into a common taxonomy, extracts entities and hashtags, and connects records to their narrative and platform nodes. All 10,136 real images are packed into 40 WebP atlases with 112 × 112 pixel thumbnails. Selected exhibits also have full-resolution WebP assets.

For visual reuse discovery, the pipeline computes a 64-bit difference hash (dHash) and an 8 × 8 RGB color signature for each image. Four 16-bit locality-sensitive hash bands identify candidate pairs, which are verified by Hamming distance ≤ 6 and mean RGB L1 difference < 14.5 to form 59 tight visual reuse clusters.

## Local preview

Run this from the repository root and open <http://localhost:8080/>.

```bash
python3 -m http.server 8080
```

## Deploy to GitHub Pages

1. On GitHub, create a public repository named `username.github.io`, replacing `username` with your GitHub login. This repository name gives the site a root URL.
2. Push the site, including the generated `data/` assets and [deployment workflow](.github/workflows/deploy-pages.yml), to the repository’s `main` branch.
3. Open **Settings → Pages** and select **GitHub Actions** as the publishing source under **Build and deployment**.
4. Open **Actions → Deploy AXIOM to GitHub Pages** and select **Run workflow** on `main` for the first deployment. Subsequent pushes to `main` deploy automatically.
5. After the deployment succeeds, visit `https://username.github.io/`. For a project repository named `axiom-veracity`, follow the same steps and visit `https://username.github.io/axiom-veracity/`.
