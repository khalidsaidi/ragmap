# Changelog

## v3.4.0 - 2026-12-23
- Three tools to change what writes the answers, from an assistant: `ragmap_set_model`, `ragmap_add_key` and `ragmap_remove_key`. On the hosted endpoint they change the signed-in account; in the npm package they last until the server stops. A key is checked with its provider before it is saved and is never returned by any tool.

## v3.3.0 - 2026-12-23
- `ragmap_ask` takes `provider` and `model`, to write one answer with a different model. New tool `ragmap_models` lists the models you can use (the providers you have a key for, the one in use) and searches the catalogue of over 200 providers.

## v3.2.0 - 2026-12-23
- Model providers come from a catalogue: every provider reachable with one API key, and its models that support structured output, rebuilt daily from models.dev (`data/providers.json`, 235 providers today). On the account page you browse or search models, pick one and paste your key for its provider; an account keeps a key per provider. In the npm package `RAGMAP_PROVIDER` takes any provider id, and `RAGMAP_MODEL` is optional.
- Hosted accounts: ask a question on the account page and watch real progress; add a service that needs a key by picking it from a list or pasting its address; pick a single server to ask from the home page's results.
- The site is restyled, and the home page opens with a real answer and an ask box.

## v3.1.1 - 2026-12-22
- Google Gemini is confirmed end to end. It now runs at low reasoning effort: at its default it could use up the whole time a question has.

## v3.1.0 - 2026-12-22
- `ragmap_ask` runs on your choice of model provider: Anthropic (the default), OpenAI, Google Gemini or OpenRouter. Hosted: choose it on the account page with the key and model name. npm: `RAGMAP_PROVIDER`, the provider's key and `RAGMAP_MODEL`; `OPENAI_BASE_URL` points it at any server that speaks the same API. Confirmed end to end with Anthropic and OpenAI (Gemini in 3.1.1).
- The home page and account page walk through getting an API key and where to paste it.

## v3.0.1 - 2026-12-22
- The package, registry and site descriptions say what RAGMap does now: find a server, or ask and get a sourced answer. The registry entry lists `https://ragmap.xyz/ask` next to `https://ragmap.xyz/mcp`.

## v3.0.0 - 2026-12-22
- npm package: new tool `ragmap_ask`. It picks the servers that know about a question, calls their read-only search tools, and answers with a quote and a named server behind every statement; statements whose quote is not in what a server returned are dropped. Runs on your own Anthropic credentials. The hosted endpoint is unchanged and still has three tools.
- npm package: your own sources (servers that need a key or are on your network) in `~/.config/ragmap/sources.json`. Every source and passage carries its owner, checked again at each step; credentials go to their own source only.
- npm package: servers are matched to a question by meaning when `@huggingface/transformers` is installed (optional), by words otherwise. The daily job writes `data/vectors.bin` and `data/vectors.json`.
- Search words: accents are folded and other scripts are kept, so "régulation" finds "regulation" and non-Latin words are no longer dropped. English-only searches rank as before, except that ties can change order.
- `ragmap_find` adds `stale`, `ageHours` and `origin` to its result when the list is more than 36 hours old.
- `ragmap_ask` takes `scope`: `own` searches only your own sources, so the question is sent to no third-party server.
- Hosted, off until configured: `https://ragmap.xyz/ask` is the same server for a signed-in account, with `ragmap_ask` running on the account's own Anthropic key and sources (stored encrypted). RAGMap is its own OAuth server for this (open client registration, PKCE, a consent page at `/connect/…`), people sign in with Google through Firebase, and there is an account page at `/account`. It turns on when `OIDC_JWKS`, `OIDC_COOKIE_KEYS`, `ACCOUNT_SECRET` and `FIREBASE_WEB_CONFIG` are set. `https://ragmap.xyz/mcp` is unchanged and needs no sign-in.
- Hosted `/ask` matches servers to a question by meaning, with the embedding model shipped in the function; the account page lists connected assistants, each with Disconnect.
- Hosted limits: an account may ask 60 questions an hour, and one address may register 20 assistants an hour.
- Release gates: `npm run gates` (list age, retrieval on labelled questions, ranking latency), run in CI and in the daily job before it commits; `npm run check-live`, run every 6 hours and after each daily update, asks the live site, the GitHub copy and the hosted endpoint for their list.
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
