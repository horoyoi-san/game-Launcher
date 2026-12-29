# HSR data collections

Run `npm run hsr:data:collections` from `frontend` to fetch Maze, Monster,
Odyssey and Peak from the Nanoka static data feed. Use
`-- --version=live` for the live version or `-- --collection=odyssey` for
one collection. `-- --dry-run` fetches and validates without writing files.
The full `hsr:data:update` command also updates these collections.

Each collection contains the source index, version and per-ID English,
Chinese, Japanese and Korean details. Missing language responses are stored
as null. Large integer IDs are stored as decimal strings to preserve precision.
The source is `data/nanoka_collection_<name>.json.br` and the Launcher bundle
is `public/hsr/data/nanoka_collection_<name>.json.bin` (gzip).

Use `getNanokaCollection` from the HSR data API to read a collection.
The existing Maze, Monster and Peak screens retain their converted datasets.
The Odyssey screen reads the new collection directly. Other UI languages
fall back to English for Nanoka content.

Run `npm run hsr:data:verify` to compare source and bundled data.
Run `npm run hsr:data:freshness` to compare bundled record IDs with the
current Nanoka index. This does not verify individual fields or translations.
MOC and Peak import the full index, including events missing from version maps.

The full update verifies bundles and then removes older generated Nanoka caches,
obsolete tracked bundles and legacy cache bundles accidentally exported by older
importers. Active and newer caches, source datasets and unrecognized files are
preserved. Use `-- --no-cleanup` with `npm run hsr:data:update` to skip cleanup.
Run `npm run hsr:data:cleanup` to preview cleanup or
`npm run hsr:data:cleanup -- --apply` to apply it. Cleanup stops if the active
collection versions, cache files or bundle verification do not agree.
