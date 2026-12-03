# Changelog

## Unreleased
- Website: ragmap_find, ragmap_get and ragmap_install registered with WebMCP for in-browser agents, served with Chrome's WebMCP origin-trial token (expires 2027-03-29).
- Website: Google Analytics (visits, searches without the words) and tool-call counts from the hosted endpoint.

## v2.1.0 - 2026-11-28
- Hosted MCP endpoint at `https://ragmap.xyz/mcp` (streamable HTTP, stateless, no sign-in), from the same code as the npm package.
- Website at ragmap.xyz: search the list, setup, privacy, terms and support pages.
- Tools carry annotations (read-only, not destructive, idempotent, closed world) and the server has instructions.
- The MCP Registry entry lists the remote next to the npm package.

## v2.0.0 - 2026-10-31
Rewritten from scratch. The hosted API, database and web pages are gone.

- A daily GitHub Actions job takes the official MCP Registry, connects to every keyless remote server, lists its tools, and keeps the ones whose main job is free retrieval (labeled by Claude).
- The list lives in `data/servers.json` and in the README.
- The npm package is a local MCP server with three tools: `ragmap_find`, `ragmap_get`, `ragmap_install`. It reads the latest list from GitHub and falls back to its bundled copy.
- Removed: keyword `ragScore`, categories, semantic search, REST API, browse page, stats.

## v1.0.0 - 2026-03-01
Hosted subregistry with search, reachability probes, install configs and stats (discontinued).
